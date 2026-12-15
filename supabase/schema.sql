-- Run once in Supabase SQL Editor. Replace OWNER_EMAIL at the bottom.
create extension if not exists pgcrypto;
create table if not exists public.members (
 user_id uuid primary key references auth.users(id) on delete cascade,
 email text not null, role text not null check (role in ('admin','staff')),
 active boolean not null default true, created_at timestamptz not null default now()
);
create table if not exists public.invites (
 email text primary key, role text not null default 'staff' check (role in ('admin','staff')),
 active boolean not null default true, created_at timestamptz not null default now()
);
create table if not exists public.inventory (
 id uuid primary key default gen_random_uuid(), model text not null, sku text,
 size text not null, cost numeric(12,2) not null check(cost>=0), price numeric(12,2) not null check(price>=0),
 quantity integer not null default 1 check(quantity>=0), supplier text, notes text,
 created_by uuid references auth.users(id), created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.sales (
 id uuid primary key default gen_random_uuid(), inventory_id uuid not null references public.inventory(id),
 model text not null, size text not null, quantity integer not null check(quantity>0),
 unit_price numeric(12,2) not null, unit_cost numeric(12,2) not null,
 channel text not null default 'Other', created_by uuid references auth.users(id), sold_at timestamptz not null default now()
);
create table if not exists public.expenses (
 id uuid primary key default gen_random_uuid(), title text not null, amount numeric(12,2) not null check(amount>=0),
 spent_at date not null default current_date, created_by uuid references auth.users(id), created_at timestamptz not null default now()
);
create table if not exists public.posts (
 id uuid primary key default gen_random_uuid(), title text not null, platform text not null,
 format text not null default 'Post', scheduled_at timestamptz not null,
 status text not null default 'Planned' check(status in ('Planned','Published','Cancelled')),
 caption text, created_by uuid references auth.users(id), created_at timestamptz not null default now()
);
create index if not exists inventory_model_idx on public.inventory(model);
create index if not exists sales_sold_at_idx on public.sales(sold_at);
create index if not exists posts_scheduled_at_idx on public.posts(scheduled_at);

-- SECURITY DEFINER helper prevents recursive membership-policy checks.
create or replace function public.my_role() returns text language sql stable security definer set search_path = '' as $$
 select role from public.members where user_id = (select auth.uid()) and active = true limit 1
$$;
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
 select coalesce(public.my_role() = 'admin',false)
$$;
revoke all on function public.my_role() from public;
revoke all on function public.is_admin() from public;
grant execute on function public.my_role() to authenticated;
grant execute on function public.is_admin() to authenticated;

alter table public.members enable row level security;
alter table public.invites enable row level security;
alter table public.inventory enable row level security;
alter table public.sales enable row level security;
alter table public.expenses enable row level security;
alter table public.posts enable row level security;

create policy "members own or admin read" on public.members for select to authenticated using (user_id=(select auth.uid()) or public.is_admin());
create policy "invites admin read" on public.invites for select to authenticated using (public.is_admin());
create policy "invites admin insert" on public.invites for insert to authenticated with check (public.is_admin() and role='staff');
create policy "invites admin update" on public.invites for update to authenticated using (public.is_admin()) with check (public.is_admin() and role='staff');
create policy "invites admin delete" on public.invites for delete to authenticated using (public.is_admin());
create policy "inventory team read" on public.inventory for select to authenticated using (public.my_role() in ('admin','staff'));
create policy "inventory team insert" on public.inventory for insert to authenticated with check (public.my_role() in ('admin','staff') and created_by=(select auth.uid()));
create policy "inventory team update" on public.inventory for update to authenticated using (public.my_role() in ('admin','staff')) with check (public.my_role() in ('admin','staff'));
create policy "inventory admin delete" on public.inventory for delete to authenticated using (public.is_admin());
create policy "sales team read" on public.sales for select to authenticated using (public.my_role() in ('admin','staff'));
-- Sales inserts happen only through record_sale() RPC.
create policy "expenses admin all" on public.expenses for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "posts team read" on public.posts for select to authenticated using (public.my_role() in ('admin','staff'));
create policy "posts team insert" on public.posts for insert to authenticated with check (public.my_role() in ('admin','staff') and created_by=(select auth.uid()));
create policy "posts team update" on public.posts for update to authenticated using (public.my_role() in ('admin','staff')) with check (public.my_role() in ('admin','staff'));
create policy "posts admin delete" on public.posts for delete to authenticated using (public.is_admin());

-- A signup only becomes an active member if its email is explicitly invited.
create or replace function public.accept_invite() returns trigger language plpgsql security definer set search_path = '' as $$
begin
 insert into public.members(user_id,email,role)
 select new.id, lower(new.email), i.role from public.invites i
 where i.email=lower(new.email) and i.active=true
 on conflict(user_id) do nothing;
 return new;
end $$;
drop trigger if exists on_auth_user_created_sneakerturf on auth.users;
create trigger on_auth_user_created_sneakerturf after insert on auth.users for each row execute function public.accept_invite();

-- Atomic inventory decrement + immutable sale cost/price snapshot.
create or replace function public.record_sale(p_inventory_id uuid,p_quantity integer,p_channel text default 'Other',p_unit_price numeric default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare item public.inventory%rowtype; sale_id uuid;
begin
 if public.my_role() not in ('admin','staff') then raise exception 'Not authorized'; end if;
 if p_quantity is null or p_quantity<=0 then raise exception 'Quantity must be positive'; end if;
 update public.inventory set quantity=quantity-p_quantity, updated_at=now()
 where id=p_inventory_id and quantity>=p_quantity returning * into item;
 if not found then raise exception 'Insufficient stock'; end if;
 if p_unit_price is not null and p_unit_price<0 then raise exception 'Invalid sale price'; end if;
 insert into public.sales(inventory_id,model,size,quantity,unit_price,unit_cost,channel,created_by)
 values(item.id,item.model,item.size,p_quantity,coalesce(p_unit_price,item.price),item.cost,coalesce(nullif(p_channel,''),'Other'),auth.uid()) returning id into sale_id;
 return sale_id;
end $$;
revoke all on function public.record_sale(uuid,integer,text,numeric) from public;
grant execute on function public.record_sale(uuid,integer,text,numeric) to authenticated;

-- Admin can disable accounts; direct editing of roles is not exposed to clients.
create or replace function public.set_staff_active(p_user_id uuid,p_active boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
 if not public.is_admin() then raise exception 'Not authorized'; end if;
 update public.members set active=p_active where user_id=p_user_id and role='staff';
 if not found then raise exception 'Staff account not found'; end if;
end $$;
revoke all on function public.set_staff_active(uuid,boolean) from public;
grant execute on function public.set_staff_active(uuid,boolean) to authenticated;

-- BOOTSTRAP (after you sign up the owner in Supabase Authentication):
-- Replace OWNER_EMAIL below, uncomment, and execute separately.
-- insert into public.members(user_id,email,role)
-- select id,lower(email),'admin' from auth.users where lower(email)=lower('OWNER_EMAIL')
-- on conflict(user_id) do update set role='admin',active=true;

-- IMPORTANT: For production, remove any default broad grants and enable MFA for admin accounts.
