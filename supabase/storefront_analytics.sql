-- Apply once to the inventory Hub database. No change to inventory, QR labels or sales.
begin;
create table if not exists public.storefront_counts (
  day date not null, event text not null, item text not null default '',
  source text not null default '', device text not null default '',
  hits bigint not null default 1 check (hits > 0),
  primary key (day,event,item,source,device)
);
alter table public.storefront_counts enable row level security;
revoke all on public.storefront_counts from public, anon, authenticated;

-- Only bounded, aggregate dimensions. Never accept a date, counter, user ID, raw URL or search string.
create or replace function public.storefront_event(
  p_event text, p_item text default '', p_source text default '', p_device text default ''
) returns void language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Manila')::date;
  item_key text := upper(trim(p_item));
begin
  if p_event is null or p_source is null or p_device is null or p_item is null
    or length(p_item)>160 then return; end if;
  if p_event='page' then
    if p_source not in ('Direct','Instagram','Facebook','Google','TikTok','Other','Internal')
       or p_device not in ('Desktop','Mobile','Tablet') or p_item<>'' then return; end if;
  elsif p_source<>'' or p_device<>'' then return;
  elsif p_event='filter' then
    if item_key='' or not exists(select 1 from public.inventory where upper(trim(size))=item_key)
      then return; end if;
  elsif p_event='instagram' and item_key='' then
    null; -- A bag or a general inquiry has no single product.
  elsif p_event in ('product','wishlist','bag','instagram') then
    if item_key='' or not exists(
      select 1 from public.inventory
      where upper(coalesce(nullif(trim(sku),''),trim(model)))=item_key
    ) then return; end if;
  else return;
  end if;
  insert into public.storefront_counts(day,event,item,source,device)
    values(today,p_event,item_key,p_source,p_device)
  on conflict(day,event,item,source,device)
    do update set hits=public.storefront_counts.hits+1;
  -- Keep enough history for 30 days plus the previous period.
  if p_event='page' and random()<0.01 then
    delete from public.storefront_counts where day < today-59;
  end if;
end $$;

create or replace function public.storefront_report(p_days integer default 7)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Manila')::date;
begin
  if public.is_admin() is not true then
    raise exception 'Admin access required' using errcode='42501';
  end if;
  if p_days is null or p_days not in (1,7,30) then raise exception 'Invalid date range'; end if;
  return jsonb_build_object('today',today,'rows',coalesce((
    select jsonb_agg(c) from public.storefront_counts c
    where day between today-(p_days*2-1) and today
  ),'[]'::jsonb));
end $$;
revoke all on function public.storefront_event(text,text,text,text) from public,anon,authenticated;
revoke all on function public.storefront_report(integer) from public,anon,authenticated;
grant execute on function public.storefront_event(text,text,text,text) to anon;
grant execute on function public.storefront_report(integer) to authenticated;
commit;
