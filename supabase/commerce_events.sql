-- Apply once after commerce.sql. Held QR boxes remain unavailable to older Hub clients.
begin;
alter table public.inventory_boxes add column shop_held boolean not null default false,
 add constraint held_is_unavailable check(not shop_held or (retired_at is not null and sale_id is null));
update public.inventory_boxes b set shop_held=true
 from shop.lines l join shop.orders o on o.id=l.purchase where l.box=b.id and o.stock='held';
grant update(shop_held) on public.inventory_boxes to turf_shop;
create function shop.signal_change() returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform pg_notify('turf_changes','refresh');
 return null;
end $$;
revoke all on function shop.signal_change() from public,anon,authenticated;
create trigger inventory_change after insert or update or delete on public.inventory for each statement execute function shop.signal_change();
create trigger listing_change after insert or update or delete on shop.products for each statement execute function shop.signal_change();
create trigger campaign_change after insert or update or delete on shop.offers for each statement execute function shop.signal_change();
create trigger store_change after update on shop.settings for each statement execute function shop.signal_change();
notify pgrst,'reload schema';
commit;
