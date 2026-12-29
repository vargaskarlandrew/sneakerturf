-- Apply once after commerce_events.sql, with the old server and scheduled tasks stopped.
begin;
set local search_path=shop,public;
lock table orders,payments in share row exclusive mode;
create function shop.business_time() returns timestamptz language sql volatile
set search_path='' as $$select clock_timestamp()$$;
revoke all on function shop.business_time() from public,anon,authenticated;
grant execute on function shop.business_time() to turf_shop;

alter table orders drop constraint orders_state_check,drop constraint orders_payment_check,
 add column revision integer not null default 0,
 add column service_fee bigint not null default 0 check(service_fee>=0 and service_fee<=fee),
 add column reason text not null default '',
 add column assistance text,
 add column assistance_at timestamptz,
 add column resolved_at timestamptz,
 add column resolution text;
alter table payments add column amount bigint check(amount>=0),add column reviewed_at timestamptz,
 add column reason text, add column submission uuid unique;
alter table events add column actor uuid, add column reason text;
drop index payment_reference;
create unique index payment_reference on payments(lower(reference)) where status not in ('Rejected','Resubmission Requested');
create unique index one_review on payments(purchase) where status='Under Review';
create index payments_history on payments(purchase,submitted desc);
create index order_cart_holds on orders(cart) where stock='held';
create index order_lines on lines(purchase);
create index box_history on lines(box);
create index events_history on events(purchase,id);

-- Protect previously accepted proofs, including unresolved legacy rejections.
update orders set state='Awaiting Payment Verification',payment='Under Review',expires=null
 where stock='held' and payment in ('Payment Submitted','Under Review');
update payments set status='Under Review' where status='Payment Submitted' and purchase in
 (select id from orders where stock='held' and payment='Under Review');
update orders set state='Awaiting Payment Verification',payment='Resubmission Requested',expires=null,
 reason='Please submit a clearer proof or contact support.' where stock='held' and payment='Rejected';
update orders set expires=created+interval '30 minutes' where stock='held' and state='Awaiting Payment';
update orders set payment='Unpaid' where payment='Awaiting Payment' and state<>'Awaiting Payment';
update settings set config=jsonb_set(config,'{minutes}','30');
alter table orders
 add constraint orders_state_check check(state in ('Pending','Awaiting Payment','Awaiting Payment Verification','Confirmed','Preparing','Ready for Pickup','Shipped','Out for Delivery','Delivered','Completed','Cancelled','Returned','Expired')),
 add constraint orders_payment_check check(payment in ('Awaiting Payment','Payment Submitted','Under Review','Resubmission Requested','Paid','Rejected','Refunded','Unpaid')),
 add constraint verification_lock check(state<>'Awaiting Payment Verification' or (expires is null and stock='held' and payment in ('Under Review','Resubmission Requested'))),
 add constraint payment_deadline check(state<>'Awaiting Payment' or (payment='Awaiting Payment' and stock='held' and expires is not null and expires=created+interval '30 minutes')),
 add constraint expired_is_released check(state<>'Expired' or (payment='Unpaid' and stock='released' and expires is null)),
 add constraint final_stock check(state not in ('Cancelled','Returned') or stock='released');
create trigger order_change after insert or update on orders for each statement execute function shop.signal_change();
-- Development credentials must not be usable by the hosted owner login.
create index sessions_by_account on sessions(account);
create index sessions_expiring on sessions(expires);
commit;
