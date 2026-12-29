-- Apply ONCE after add_box_labels.sql. Never replay schema.sql on existing stock.
begin;
lock table public.inventory in share row exclusive mode;
do $$ begin
 if exists(select 1 from public.inventory i where i.quantity<>(select count(*) from public.inventory_boxes b where b.inventory_id=i.id and b.retired_at is null and sale_id is null)) then
 raise exception 'Reconcile quantities and QR labels before enabling the store'; end if;
 if not exists(select 1 from pg_roles where rolname='turf_shop') then create role turf_shop nologin; end if;
end $$;
create schema shop;
revoke all on schema shop from public,anon,authenticated;
set local search_path=shop,public;
create table accounts(
 id uuid primary key default gen_random_uuid(), email text unique not null, name text not null default '',
 password text, verified boolean not null default false, member_id uuid unique references public.members(user_id) on delete cascade,
 created timestamptz default now(), check (email=lower(email))
);
create table addresses(id uuid primary key default gen_random_uuid(), account uuid not null references accounts on delete cascade, details jsonb not null);
create table sessions(id text primary key, account uuid references accounts on delete cascade, expires timestamptz not null);
create table challenges(id text primary key, account uuid not null references accounts on delete cascade, purpose text not null, expires timestamptz not null);
create table limits(key text primary key, hits int not null, expires timestamptz not null);
create table media(id uuid primary key default gen_random_uuid(), scope text not null check(scope in ('product','proof','request','payment','banner')), data bytea not null, created timestamptz default now());
create table settings(id boolean primary key default true check(id), config jsonb not null);
insert into settings(config) values ('{"open":false,"minutes":30,"reviewMinutes":1440,"threshold":2,"announcement":"Sneaker Turf PH · Dasmariñas City, Cavite","instagram":"https://www.instagram.com/sneaker_turf/","facebook":"","messenger":"","contact":"","address":"Warehouse 2, Dasmariñas City, Cavite","payments":[],"shipping":[],"pages":{}}');
create table brands(name text primary key);
create table categories(name text primary key);
insert into brands values ('Adidas'),('Nike'),('New Balance'),('Puma'),('Other');
insert into categories values ('Sneakers');
create table products(
 id uuid primary key default gen_random_uuid(), code text not null unique, title text not null, brand text references brands default 'Other',
 category text references categories default 'Sneakers', colorway text default '', description text default '',
 condition text default '', authenticity text default '', featured boolean default false, archived boolean not null default false,
 created timestamptz default now(), updated timestamptz default now()
);
create table photos(product uuid references products, url text not null, position int not null, primary key(product,position));
alter table public.inventory add column shop_product uuid references products, add column shop_online boolean not null default true;
create index inventory_shop_idx on public.inventory(shop_product);
alter table public.sales add column voided_at timestamptz;
create table movements(id bigint generated always as identity primary key, variant uuid, model text, size text, location text, delta int, balance int, reason text, actor uuid, at timestamptz default now());
create index movement_variant on movements(variant,at desc);
create table carts(id uuid primary key default gen_random_uuid(), account uuid unique references accounts, guest text unique, updated timestamptz default now(),check((account is null)<>(guest is null)));
create table cart_items(cart uuid references carts on delete cascade, variant uuid references public.inventory on delete cascade, qty int not null check(qty between 1 and 50), primary key(cart,variant));
create table wishlist(cart uuid references carts on delete cascade, product uuid references products, primary key(cart,product));
create table offers(
 id uuid primary key default gen_random_uuid(), title text not null, kind text check(kind in ('Percent','Fixed','Shipping','Banner','Drop')) not null,
 amount int not null default 0 check(amount>=0), minimum int not null default 0 check(minimum>=0), voucher text,
 max_uses int check(max_uses>0), brand text, product uuid references products, image text, starts timestamptz not null,
 ends timestamptz not null, active boolean default true, check(ends>starts), check(kind<>'Percent' or amount between 1 and 100)
);
create unique index voucher_codes on offers(upper(voucher)) where voucher is not null;
insert into offers(title,kind,amount,starts,ends,image) values ('Christmas promo','Percent',10,'2026-12-18 00:00+08','2027-01-01 00:00+08','/assets/christmas-2026.webp');
create table orders(
 id uuid primary key default gen_random_uuid(), ref text not null unique, tracking text not null unique, request_id uuid not null unique,
 cart uuid not null references carts, account uuid references accounts, address jsonb not null, delivery jsonb not null,
 method jsonb not null, subtotal bigint not null, discount bigint not null, fee bigint not null, total bigint not null,
 check(total=subtotal-discount+fee and total>=0 and fee>=0), voucher uuid references offers,
 state text not null check(state in ('Pending','Awaiting Payment','Confirmed','Preparing','Ready for Pickup','Shipped','Out for Delivery','Delivered','Completed','Cancelled','Returned')),
 payment text not null check(payment in ('Awaiting Payment','Payment Submitted','Under Review','Paid','Rejected','Refunded')),
 stock text not null check(stock in ('held','sold','released')), expires timestamptz, courier text default '', waybill text default '',
 created timestamptz default now(), updated timestamptz default now()
);
alter table media add column purchase uuid references orders, add column submitted_by text;
create index orders_expiring on orders(expires) where stock='held';
create index orders_account on orders(account,created desc);
create index orders_email on orders((address->>'email'));
create table lines(
 id bigint generated always as identity primary key, purchase uuid not null references orders, variant uuid not null references public.inventory,
 product uuid not null references products, box uuid not null references public.inventory_boxes, title text not null, sku text, size text, image text,
 price bigint not null, net bigint not null, cost bigint not null, sale uuid references public.sales, unique(purchase,box)
);
create index line_lookup on lines(variant,purchase);
create table events(id bigint generated always as identity primary key, purchase uuid references orders, label text not null, at timestamptz default now());
create table payments(id uuid primary key default gen_random_uuid(),purchase uuid references orders, reference text not null, proof uuid unique references media, status text not null, submitted timestamptz default now(), reviewed_by uuid references accounts);
create unique index payment_reference on payments(lower(reference)) where status<>'Rejected';
create table notes(email text primary key, note text not null);
create table reviews(id uuid primary key default gen_random_uuid(),product uuid references products,account uuid references accounts,rating int check(rating between 1 and 5), body text not null, approved boolean default false, created timestamptz default now(),unique(product,account));
create table requests(id uuid primary key default gen_random_uuid(), details jsonb not null, photo uuid references media, done boolean default false, created timestamptz default now());
create table restocks(id uuid primary key default gen_random_uuid(),product uuid references products, size text not null,email text not null, notified timestamptz,created timestamptz default now());
create unique index restock_pending on restocks(product,size,email) where notified is null;
create table audit(id bigint generated always as identity primary key, actor uuid, action text not null, target text, at timestamptz default now());
create table outbox(id uuid primary key default gen_random_uuid(),recipient text not null, subject text not null, body text not null, link text, attempts int default 0, retry timestamptz default now(),sent timestamptz,created timestamptz default now());
create index outbox_queue on outbox(retry) where sent is null;

-- Same normalized product key as catalog/app.js. Keep every original row, price and printed box.
create function shop.attach_product() returns trigger language plpgsql security definer set search_path='' as $$
declare k text; p uuid; label text;
begin
 k:=upper(coalesce(nullif(trim(new.sku),''),trim(new.model)));
 select id into p from shop.products where code=k;
 if p is null then
  label:=case when new.model ~* '(nike|vomero|jordan|dunk|lebron|immortality|precision|air max)' then 'Nike'
    when new.model ~* '(adidas|adizero|samba|gazelle|spezial)' then 'Adidas'
    when new.model ~* '(^NB |new balance)' then 'New Balance'
    when new.model ~* '(puma|speedcat)' then 'Puma' else 'Other' end;
  insert into shop.products(code,title,brand,created) values(k,trim(new.model),label,new.created_at)
  on conflict(code) do update set code=excluded.code returning id into p;
 end if;
 new.shop_product:=p;
 return new;
end $$;
create trigger shop_attach before insert or update of model,sku,shop_product on public.inventory for each row execute function shop.attach_product();
update public.inventory set shop_product=null;
alter table public.inventory alter column shop_product set not null;
update products p set created=(select min(created_at) from public.inventory where shop_product=p.id);
update products set featured=true where code in ('IE5836','FD0884 025','KI6918','M1906RA','BQ6817 600','KK3680','U204LSWD','403587 02');

create function shop.log_stock() returns trigger language plpgsql security definer set search_path='' as $$
declare change int; who uuid; reason text; threshold int; dest text;
begin
 who:=coalesce(nullif(current_setting('shop.actor',true),'')::uuid,auth.uid());
 reason:=coalesce(nullif(current_setting('shop.reason',true),''),'Business Hub');
 change:=new.quantity-coalesce(old.quantity,0);
 if tg_op='UPDATE' and (old.sku,old.size,old.location,old.model) is distinct from (new.sku,new.size,new.location,new.model)
 and exists(select 1 from shop.lines l join shop.orders o on o.id=l.purchase where l.variant=new.id and o.stock<>'released' and o.state<>'Completed')
 then raise exception 'Finish active orders before changing this variant'; end if;
 if change<>0 or tg_op='INSERT' or old.location<>new.location then
  insert into shop.movements(variant,model,size,location,delta,balance,reason,actor) values(new.id,new.model,new.size,new.location,change,new.quantity,reason,who);
  select (config->>'threshold')::int, config->>'alerts' into threshold,dest from shop.settings;
  if change<0 and new.quantity<=threshold and coalesce(dest,'')<>'' then
    insert into shop.outbox(recipient,subject,body,link) values(dest,'Low stock',new.model||' · US '||new.size||' · '||new.location||' · '||new.quantity||' remaining','/admin');
  end if;
 end if;
 return new;
end $$;
create trigger shop_movement after insert or update on public.inventory for each row execute function shop.log_stock();

-- Private schema is never exposed to PostgREST. Only the server role uses it.
revoke all on all functions in schema shop from public,anon,authenticated;
revoke all on all tables in schema shop from public,anon,authenticated;
grant usage on schema shop,public to turf_shop;
grant select,insert,update,delete on all tables in schema shop to turf_shop;
grant usage,select on all sequences in schema shop to turf_shop;
do $$ declare r record; begin
 for r in select tablename from pg_tables where schemaname='shop' loop
 execute format('alter table shop.%I enable row level security',r.tablename);
 execute format('create policy backend on shop.%I to turf_shop using(true) with check(true)',r.tablename);
 end loop;
end $$;
revoke update,delete on shop.audit,shop.movements,shop.events from turf_shop;
grant select on public.inventory,public.members,public.sales,public.inventory_boxes to turf_shop;
grant insert,update on public.inventory to turf_shop;
grant insert,update(voided_at) on public.sales to turf_shop;
grant update(sale_id,retired_at) on public.inventory_boxes to turf_shop;
create policy shop_members on public.members for select to turf_shop using(true);
create policy shop_inventory on public.inventory to turf_shop using(true) with check(true);
create policy shop_boxes on public.inventory_boxes to turf_shop using(true) with check(true);
create policy shop_sales on public.sales to turf_shop using(true) with check(true);
grant execute on function public.record_box_sale(uuid,uuid[],jsonb,text,numeric) to turf_shop;
notify pgrst,'reload schema';
commit;
