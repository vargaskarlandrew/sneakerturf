-- Apply once after schema.sql, add_inventory_locations.sql and add_inventory_images.sql.
-- One durable identity per physical pair. No order, stock or catalog imports.
begin;
lock table public.inventory in share row exclusive mode;

create table public.inventory_boxes (
  id uuid primary key default gen_random_uuid(),
  box_number bigint generated always as identity unique,
  inventory_id uuid not null references public.inventory(id) on delete cascade,
  sale_id uuid references public.sales(id),
  retired_at timestamptz,
  created_at timestamptz not null default now(),
  check (sale_id is null or retired_at is null)
);
create index inventory_boxes_available on public.inventory_boxes (inventory_id,box_number)
  where sale_id is null and retired_at is null;
create index inventory_boxes_sale on public.inventory_boxes(sale_id) where sale_id is not null;
alter table public.inventory_boxes enable row level security;
revoke all on public.inventory_boxes from public, anon, authenticated;
grant select on public.inventory_boxes to authenticated;
create policy "active team reads box labels" on public.inventory_boxes for select
  to authenticated using ((select public.my_role()) in ('admin','staff'));

insert into public.inventory_boxes(inventory_id)
select i.id from public.inventory i cross join lateral generate_series(1,i.quantity)
order by i.location,i.model,i.size,i.id;

-- Inventory writes hold the parent row lock. A manual correction removes the
-- highest numbered unsold boxes first. A restock always creates fresh IDs.
create function public.sync_inventory_boxes() returns trigger
language plpgsql security definer set search_path = '' as $$
declare available integer;
begin
  select count(*) into available from public.inventory_boxes
    where inventory_id=new.id and sale_id is null and retired_at is null;
  if new.quantity > available then
    insert into public.inventory_boxes(inventory_id)
      select new.id from generate_series(1,new.quantity-available);
  elsif new.quantity < available then
    update public.inventory_boxes set retired_at=now() where id in (
      select id from public.inventory_boxes where inventory_id=new.id
        and sale_id is null and retired_at is null
      order by box_number desc limit (available-new.quantity)
    );
  end if;
  return new;
end $$;
revoke all on function public.sync_inventory_boxes() from public, anon, authenticated;
create trigger inventory_box_sync after insert or update of quantity on public.inventory
  for each row execute function public.sync_inventory_boxes();

-- Keep the existing sale implementation (pricing, creator, cost snapshots and
-- decrement). Only the checked wrappers below may call it from the dashboard.
alter function public.record_sale(uuid,integer,text,numeric) rename to record_sale_core;
revoke all on function public.record_sale_core(uuid,integer,text,numeric) from public, anon, authenticated;

create function public.record_box_sale(
  p_inventory_id uuid, p_box_ids uuid[], p_expected jsonb,
  p_channel text default 'Other', p_unit_price numeric default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  item public.inventory%rowtype;
  n integer := cardinality(p_box_ids);
  touched integer;
  result uuid;
begin
  if coalesce(public.my_role(),'') not in ('staff','admin') then
    raise exception 'Active staff access required';
  end if;
  if coalesce(n,0)<1 then raise exception 'Choose a box to sell'; end if;
  select * into item from public.inventory where id=p_inventory_id for update;
  if not found then raise exception 'Inventory item not found'; end if;
  if jsonb_build_object('model',item.model,'sku',item.sku,'size',item.size,
     'location',item.location,'price',item.price) is distinct from p_expected then
    raise exception 'Shoe details changed. Reopen the box to check them.';
  end if;

  -- Reserve the exact labels inside this transaction before the stock trigger runs.
  -- A competing scan waits on the same inventory lock. Any error rolls back both.
  update public.inventory_boxes set retired_at=now()
    where inventory_id=item.id and id=any(p_box_ids) and sale_id is null and retired_at is null;
  get diagnostics touched = row_count;
  if touched <> n then raise exception 'Box already sold, removed or invalid. Check stock again.'; end if;
  result := public.record_sale_core(item.id,n,p_channel,p_unit_price);
  if result is null or not exists (select 1 from public.inventory where id=item.id and quantity=item.quantity-n)
    then raise exception 'Sale did not update stock correctly'; end if;
  update public.inventory_boxes set sale_id=result, retired_at=null
    where inventory_id=item.id and id=any(p_box_ids);
  return result;
end $$;

-- Legacy clients may sell an entire row unambiguously. A partial sale from
-- several identical pairs needs explicit box numbers in the updated client.
create function public.record_sale(p_inventory_id uuid,p_quantity integer,
  p_channel text default 'Other',p_unit_price numeric default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare item public.inventory%rowtype; ids uuid[];
begin
  if coalesce(public.my_role(),'') not in ('staff','admin') then
    raise exception 'Active staff access required';
  end if;
  select * into item from public.inventory where id=p_inventory_id for update;
  if not found or p_quantity is null or p_quantity<1 or p_quantity>item.quantity
    then raise exception 'Invalid quantity or insufficient stock'; end if;
  if p_quantity<>item.quantity then
    raise exception 'Refresh the dashboard and select the exact box numbers for this sale';
  end if;
  select array_agg(id) into ids from public.inventory_boxes where inventory_id=item.id
    and sale_id is null and retired_at is null;
  if cardinality(ids) is distinct from p_quantity then raise exception 'Check box count'; end if;
  return public.record_box_sale(item.id,ids,jsonb_build_object('model',item.model,'sku',item.sku,
    'size',item.size,'location',item.location,'price',item.price),p_channel,p_unit_price);
end $$;
revoke all on function public.record_box_sale(uuid,uuid[],jsonb,text,numeric) from public,anon;
revoke all on function public.record_sale(uuid,integer,text,numeric) from public,anon;
grant execute on function public.record_box_sale(uuid,uuid[],jsonb,text,numeric) to authenticated;
grant execute on function public.record_sale(uuid,integer,text,numeric) to authenticated;
notify pgrst, 'reload schema';
commit;
