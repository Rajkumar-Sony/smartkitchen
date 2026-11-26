-- Keep security-definer RPC access explicit. Trigger execution does not require
-- callers to have EXECUTE on the trigger function itself.
revoke all on function public.current_restaurant_ids() from public, anon, authenticated;
revoke all on function public.current_restaurant_role(uuid) from public, anon, authenticated;
revoke all on function public.is_restaurant_manager(uuid) from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.accept_staff_invite(text) from public, anon, authenticated;
revoke all on function public.create_public_demo_request(text) from public, anon, authenticated;
revoke all on function public.create_restaurant_order(uuid, text, text, text, jsonb, integer, boolean, boolean) from public, anon, authenticated;
revoke all on function public.get_public_demo_table(text) from public, anon, authenticated;
revoke all on function public.record_restaurant_payment(uuid, text, text, integer, integer, text, boolean) from public, anon, authenticated;
revoke all on function public.set_restaurant_order_status(uuid, text, public.order_state) from public, anon, authenticated;
revoke all on function public.transfer_restaurant_check(uuid, text, text) from public, anon, authenticated;

grant execute on function public.current_restaurant_ids() to authenticated;
grant execute on function public.current_restaurant_role(uuid) to authenticated;
grant execute on function public.is_restaurant_manager(uuid) to authenticated;
grant execute on function public.accept_staff_invite(text) to authenticated;
grant execute on function public.create_public_demo_request(text) to anon, authenticated;
grant execute on function public.create_restaurant_order(uuid, text, text, text, jsonb, integer, boolean, boolean) to anon, authenticated;
grant execute on function public.get_public_demo_table(text) to anon, authenticated;
grant execute on function public.record_restaurant_payment(uuid, text, text, integer, integer, text, boolean) to anon, authenticated;
grant execute on function public.set_restaurant_order_status(uuid, text, public.order_state) to authenticated;
grant execute on function public.transfer_restaurant_check(uuid, text, text) to authenticated;

-- Cover every reported foreign key. The tenant-only indexes also serve the
-- application’s restaurant-scoped list and cleanup queries.
create index if not exists guest_requests_restaurant_idx on public.guest_requests(restaurant_id);
create index if not exists guest_requests_table_restaurant_idx on public.guest_requests(table_id, restaurant_id);
create index if not exists notification_reads_restaurant_idx on public.notification_reads(restaurant_id);
create index if not exists order_items_menu_restaurant_idx on public.order_items(menu_item_id, restaurant_id);
create index if not exists order_items_order_restaurant_idx on public.order_items(order_id, restaurant_id);
create index if not exists orders_table_restaurant_idx on public.orders(table_id, restaurant_id);
create index if not exists payment_allocations_item_restaurant_idx on public.payment_allocations(order_item_id, restaurant_id);
create index if not exists payment_allocations_payment_restaurant_idx on public.payment_allocations(payment_id, restaurant_id);
create index if not exists payment_allocations_restaurant_idx on public.payment_allocations(restaurant_id);
create index if not exists payments_order_restaurant_idx on public.payments(order_id, restaurant_id);
create index if not exists payments_restaurant_idx on public.payments(restaurant_id);
create index if not exists reservations_restaurant_idx on public.reservations(restaurant_id);
create index if not exists reservations_table_restaurant_idx on public.reservations(table_id, restaurant_id);
create index if not exists staff_invites_created_by_idx on public.staff_invites(created_by);
create index if not exists staff_invites_restaurant_idx on public.staff_invites(restaurant_id);
create index if not exists waitlist_entries_restaurant_idx on public.waitlist_entries(restaurant_id);

-- Split write policies by operation so SELECT uses only the dedicated read
-- policy. Keep UPDATE checks in both USING and WITH CHECK to prevent tenant
-- reassignment, and retain the kitchen status-only trigger guard.
drop policy if exists settings_manager_write on public.restaurant_settings;
create policy settings_manager_insert on public.restaurant_settings for insert to authenticated with check(public.is_restaurant_manager(restaurant_id));
create policy settings_manager_update on public.restaurant_settings for update to authenticated using(public.is_restaurant_manager(restaurant_id)) with check(public.is_restaurant_manager(restaurant_id));
create policy settings_manager_delete on public.restaurant_settings for delete to authenticated using(public.is_restaurant_manager(restaurant_id));

drop policy if exists tables_service_write on public.restaurant_tables;
create policy tables_service_insert on public.restaurant_tables for insert to authenticated with check(public.current_restaurant_role(restaurant_id) in('owner','manager','server'));
create policy tables_service_update on public.restaurant_tables for update to authenticated using(public.current_restaurant_role(restaurant_id) in('owner','manager','server')) with check(public.current_restaurant_role(restaurant_id) in('owner','manager','server'));
create policy tables_service_delete on public.restaurant_tables for delete to authenticated using(public.current_restaurant_role(restaurant_id) in('owner','manager','server'));

drop policy if exists menu_manager_write on public.menu_items;
create policy menu_manager_insert on public.menu_items for insert to authenticated with check(public.is_restaurant_manager(restaurant_id));
create policy menu_manager_update on public.menu_items for update to authenticated using(public.is_restaurant_manager(restaurant_id)) with check(public.is_restaurant_manager(restaurant_id));
create policy menu_manager_delete on public.menu_items for delete to authenticated using(public.is_restaurant_manager(restaurant_id));

drop policy if exists orders_service_write on public.orders;
drop policy if exists orders_kitchen_update on public.orders;
create policy orders_service_insert on public.orders for insert to authenticated with check(public.current_restaurant_role(restaurant_id) in('owner','manager','server'));
create policy orders_service_update on public.orders for update to authenticated using(public.current_restaurant_role(restaurant_id) in('owner','manager','server','kitchen')) with check(public.current_restaurant_role(restaurant_id) in('owner','manager','server','kitchen'));
create policy orders_service_delete on public.orders for delete to authenticated using(public.current_restaurant_role(restaurant_id) in('owner','manager','server'));

drop policy if exists order_items_service_write on public.order_items;
create policy order_items_service_insert on public.order_items for insert to authenticated with check(public.current_restaurant_role(restaurant_id) in('owner','manager','server'));
create policy order_items_service_update on public.order_items for update to authenticated using(public.current_restaurant_role(restaurant_id) in('owner','manager','server')) with check(public.current_restaurant_role(restaurant_id) in('owner','manager','server'));
create policy order_items_service_delete on public.order_items for delete to authenticated using(public.current_restaurant_role(restaurant_id) in('owner','manager','server'));

drop policy if exists payments_service_write on public.payments;
create policy payments_service_insert on public.payments for insert to authenticated with check(public.current_restaurant_role(restaurant_id) in('owner','manager','server'));
create policy payments_service_update on public.payments for update to authenticated using(public.current_restaurant_role(restaurant_id) in('owner','manager','server')) with check(public.current_restaurant_role(restaurant_id) in('owner','manager','server'));
create policy payments_service_delete on public.payments for delete to authenticated using(public.current_restaurant_role(restaurant_id) in('owner','manager','server'));

drop policy if exists allocations_service_write on public.payment_allocations;
create policy allocations_service_insert on public.payment_allocations for insert to authenticated with check(public.current_restaurant_role(restaurant_id) in('owner','manager','server'));
create policy allocations_service_update on public.payment_allocations for update to authenticated using(public.current_restaurant_role(restaurant_id) in('owner','manager','server')) with check(public.current_restaurant_role(restaurant_id) in('owner','manager','server'));
create policy allocations_service_delete on public.payment_allocations for delete to authenticated using(public.current_restaurant_role(restaurant_id) in('owner','manager','server'));

drop policy if exists requests_service_write on public.guest_requests;
create policy requests_service_insert on public.guest_requests for insert to authenticated with check(public.current_restaurant_role(restaurant_id) in('owner','manager','server'));
create policy requests_service_update on public.guest_requests for update to authenticated using(public.current_restaurant_role(restaurant_id) in('owner','manager','server')) with check(public.current_restaurant_role(restaurant_id) in('owner','manager','server'));
create policy requests_service_delete on public.guest_requests for delete to authenticated using(public.current_restaurant_role(restaurant_id) in('owner','manager','server'));

drop policy if exists reservations_service_write on public.reservations;
create policy reservations_service_insert on public.reservations for insert to authenticated with check(public.current_restaurant_role(restaurant_id) in('owner','manager','server'));
create policy reservations_service_update on public.reservations for update to authenticated using(public.current_restaurant_role(restaurant_id) in('owner','manager','server')) with check(public.current_restaurant_role(restaurant_id) in('owner','manager','server'));
create policy reservations_service_delete on public.reservations for delete to authenticated using(public.current_restaurant_role(restaurant_id) in('owner','manager','server'));

drop policy if exists waitlist_service_write on public.waitlist_entries;
create policy waitlist_service_insert on public.waitlist_entries for insert to authenticated with check(public.current_restaurant_role(restaurant_id) in('owner','manager','server'));
create policy waitlist_service_update on public.waitlist_entries for update to authenticated using(public.current_restaurant_role(restaurant_id) in('owner','manager','server')) with check(public.current_restaurant_role(restaurant_id) in('owner','manager','server'));
create policy waitlist_service_delete on public.waitlist_entries for delete to authenticated using(public.current_restaurant_role(restaurant_id) in('owner','manager','server'));

drop policy if exists profile_self_read on public.profiles;
create policy profile_self_read on public.profiles for select to authenticated using(id=(select auth.uid()));
drop policy if exists profile_self_update on public.profiles;
create policy profile_self_update on public.profiles for update to authenticated using(id=(select auth.uid())) with check(id=(select auth.uid()));
drop policy if exists reads_self_all on public.notification_reads;
create policy reads_self_all on public.notification_reads for all to authenticated using(user_id=(select auth.uid()) and restaurant_id in(select public.current_restaurant_ids())) with check(user_id=(select auth.uid()) and restaurant_id in(select public.current_restaurant_ids()));
