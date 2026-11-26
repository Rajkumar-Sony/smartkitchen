create extension if not exists pgcrypto with schema extensions;
create type public.staff_role as enum ('owner','manager','server','kitchen');
create type public.table_state as enum ('available','occupied','reserved');
create type public.order_state as enum ('awaitingPayment','new','preparing','ready','served','pickedUp','cancelled');
create type public.payment_state as enum ('unpaid','partiallyPaid','paid');

create table public.restaurants(id uuid primary key default gen_random_uuid(),name text not null check(char_length(name) between 2 and 100),address text not null default '',city text not null default '',timezone text not null default 'Asia/Kolkata',is_demo boolean not null default false,created_at timestamptz not null default now());
create unique index restaurants_single_public_demo on public.restaurants(is_demo) where is_demo;
create table public.profiles(id uuid primary key references auth.users(id) on delete cascade,display_name text not null default '',created_at timestamptz not null default now());
create table public.memberships(id uuid primary key default gen_random_uuid(),restaurant_id uuid not null references public.restaurants(id) on delete cascade,user_id uuid not null references auth.users(id) on delete cascade,role public.staff_role not null,display_name text not null default '',is_active boolean not null default true,created_at timestamptz not null default now(),unique(restaurant_id,user_id));
create index memberships_user_active_idx on public.memberships(user_id,is_active);
create table public.restaurant_settings(restaurant_id uuid primary key references public.restaurants(id) on delete cascade,service_period text not null default 'dinner' check(service_period in('lunch','dinner','late')),currency text not null default 'INR' check(currency='INR'),updated_at timestamptz not null default now());
create table public.restaurant_tables(id uuid primary key default gen_random_uuid(),restaurant_id uuid not null references public.restaurants(id) on delete cascade,public_id text not null,seats smallint not null check(seats between 1 and 40),status public.table_state not null default 'available',guests smallint not null default 0 check(guests>=0),server_name text not null default '—',seated_at timestamptz,shape text not null default 'square' check(shape in('square','rect','round')),row_num smallint not null default 1,column_num smallint not null default 1,unique(restaurant_id,public_id),unique(id,restaurant_id));
create table public.menu_items(id uuid primary key default gen_random_uuid(),restaurant_id uuid not null references public.restaurants(id) on delete cascade,public_id text not null,name text not null check(char_length(name) between 1 and 120),category text not null check(char_length(category) between 1 and 60),description text not null default '',price_paise integer not null check(price_paise between 0 and 100000000),is_available boolean not null default true,modifier_options text[] not null default '{}',created_at timestamptz not null default now(),unique(restaurant_id,public_id),unique(id,restaurant_id));
create index menu_items_category_idx on public.menu_items(restaurant_id,category);
create table public.orders(id uuid primary key default gen_random_uuid(),restaurant_id uuid not null references public.restaurants(id) on delete cascade,public_id text not null,table_id uuid,status public.order_state not null default 'new',source text not null check(source in('counter','kiosk','qr')),fulfillment text not null check(fulfillment in('dineIn','takeaway')),server_name text not null default '—',payment_status public.payment_state not null default 'unpaid',discount_paise integer not null default 0 check(discount_paise>=0),created_at timestamptz not null default now(),unique(restaurant_id,public_id),unique(id,restaurant_id),foreign key(table_id,restaurant_id) references public.restaurant_tables(id,restaurant_id));
create index orders_restaurant_created_idx on public.orders(restaurant_id,created_at desc);
create table public.order_items(id uuid primary key default gen_random_uuid(),order_id uuid not null,restaurant_id uuid not null,menu_item_id uuid,line_number smallint not null check(line_number>0),name_snapshot text not null,quantity smallint not null check(quantity between 1 and 50),unit_price_paise integer not null check(unit_price_paise>=0),note text,modifiers text[] not null default '{}',unique(order_id,line_number),unique(id,restaurant_id),foreign key(order_id,restaurant_id) references public.orders(id,restaurant_id) on delete cascade,foreign key(menu_item_id,restaurant_id) references public.menu_items(id,restaurant_id));
create table public.payments(id uuid primary key default gen_random_uuid(),restaurant_id uuid not null references public.restaurants(id) on delete cascade,order_id uuid not null,method text not null check(method in('upi','card','cash')),outcome text not null check(outcome in('approved','declined')),amount_paise integer not null check(amount_paise>=0),tip_paise integer not null default 0 check(tip_paise>=0),created_at timestamptz not null default now(),unique(id,restaurant_id),foreign key(order_id,restaurant_id) references public.orders(id,restaurant_id) on delete cascade);
create table public.payment_allocations(payment_id uuid not null,order_item_id uuid not null,restaurant_id uuid not null references public.restaurants(id) on delete cascade,amount_paise integer not null check(amount_paise>=0),primary key(payment_id,order_item_id),foreign key(payment_id,restaurant_id) references public.payments(id,restaurant_id) on delete cascade,foreign key(order_item_id,restaurant_id) references public.order_items(id,restaurant_id) on delete cascade);
create table public.guest_requests(id uuid primary key default gen_random_uuid(),restaurant_id uuid not null references public.restaurants(id) on delete cascade,table_id uuid not null,kind text not null,status text not null default 'open' check(status in('open','done')),created_at timestamptz not null default now(),foreign key(table_id,restaurant_id) references public.restaurant_tables(id,restaurant_id));
create table public.reservations(id uuid primary key default gen_random_uuid(),restaurant_id uuid not null references public.restaurants(id) on delete cascade,guest_name text not null,party_size smallint not null check(party_size between 1 and 40),reserved_at timestamptz not null,table_id uuid,status text not null default 'booked' check(status in('booked','seated','left')),foreign key(table_id,restaurant_id) references public.restaurant_tables(id,restaurant_id));
create table public.waitlist_entries(id uuid primary key default gen_random_uuid(),restaurant_id uuid not null references public.restaurants(id) on delete cascade,guest_name text not null,party_size smallint not null check(party_size between 1 and 40),quoted_minutes smallint not null default 20,status text not null default 'waiting' check(status in('waiting','called','seated','left')),created_at timestamptz not null default now());
create table public.notification_reads(user_id uuid not null references auth.users(id) on delete cascade,restaurant_id uuid not null references public.restaurants(id) on delete cascade,notification_id text not null,read_at timestamptz not null default now(),primary key(user_id,restaurant_id,notification_id));
create table public.staff_invites(id uuid primary key default gen_random_uuid(),restaurant_id uuid not null references public.restaurants(id) on delete cascade,email text not null,role public.staff_role not null check(role in('manager','server','kitchen')),token_hash text not null unique,expires_at timestamptz not null,accepted_at timestamptz,created_by uuid not null references auth.users(id),created_at timestamptz not null default now());

create function public.current_restaurant_ids() returns setof uuid language sql stable security definer set search_path=public,pg_temp as $$ select restaurant_id from public.memberships where user_id=auth.uid() and is_active $$;
create function public.current_restaurant_role(target_restaurant uuid) returns public.staff_role language sql stable security definer set search_path=public,pg_temp as $$ select role from public.memberships where user_id=auth.uid() and restaurant_id=target_restaurant and is_active limit 1 $$;
create function public.is_restaurant_manager(target_restaurant uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$ select coalesce(public.current_restaurant_role(target_restaurant) in('owner','manager'),false) $$;

create function public.handle_new_user() returns trigger language plpgsql security definer set search_path=public,extensions,pg_temp as $$
declare rid uuid; person text; venue text; i integer;
begin
 person:=coalesce(nullif(trim(new.raw_user_meta_data->>'display_name'),''),split_part(new.email,'@',1));
 venue:=coalesce(nullif(trim(new.raw_user_meta_data->>'restaurant_name'),''),person||'''s Kitchen');
 insert into public.profiles(id,display_name) values(new.id,person);
 if coalesce(new.raw_user_meta_data->>'staff_invite_pending','false')='true' then return new; end if;
 insert into public.restaurants(name) values(venue) returning id into rid;
 insert into public.memberships(restaurant_id,user_id,role,display_name) values(rid,new.id,'owner',person);
 insert into public.restaurant_settings(restaurant_id) values(rid);
 for i in 1..19 loop
  insert into public.restaurant_tables(restaurant_id,public_id,seats,shape,row_num,column_num)
  values(rid,'T'||lpad(i::text,2,'0'),case when i<=4 then 2 when i in(10,11,13,14) then 6 else 4 end,case when i between 10 and 14 then 'round' when i between 5 and 9 then 'rect' else 'square' end,((i-1)/5)+1,((i-1)%5)+1);
 end loop;
 insert into public.menu_items(restaurant_id,public_id,name,category,description,price_paise,is_available,modifier_options) values
 (rid,'pasta','Truffle mushroom pasta','Mains','Wild mushrooms, parmesan cream, fresh herbs',42000,true,array['No parmesan','Extra herbs','Sauce on the side']),
 (rid,'paneer','Charred paneer','Mains','Tandoor paneer, green chutney, pickled onion',36000,true,array['Mild spice','Extra chutney','No onion']),
 (rid,'salad','House salad','Small plates','Seasonal greens, citrus dressing, toasted seeds',28000,true,array['Dressing on the side','No seeds']),
 (rid,'soup','Roasted tomato soup','Small plates','Slow-roasted tomato, basil oil, sourdough',24000,true,array['No sourdough','Extra basil oil']),
 (rid,'cake','Basque cheesecake','Desserts','Burnt honey crust, vanilla bean cream',32000,false,array['Add berry compote']),
 (rid,'chai','Masala chai','Drinks','Assam tea, warming spice, steamed milk',12000,true,array['Less sugar','No sugar']),
 (rid,'lemonade','House lemonade','Drinks','Fresh lemon, mint, a little sparkle',18000,true,array['Less sweet','No ice']),
 (rid,'espresso','Double espresso','Drinks','Two shots, rich and balanced',16000,true,array['Single shot']);
 return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create function public.accept_staff_invite(p_token_hash text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=auth.uid(); invite public.staff_invites; account_email text;
begin
 if uid is null then raise exception 'authentication_required' using errcode='42501'; end if;
 select lower(email) into account_email from auth.users where id=uid;
 select * into invite from public.staff_invites where token_hash=p_token_hash for update;
 if not found or invite.accepted_at is not null or invite.expires_at<=now() then raise exception 'invite_invalid_or_expired'; end if;
 if lower(invite.email)<>account_email then raise exception 'invite_email_mismatch' using errcode='42501'; end if;
 insert into public.memberships(restaurant_id,user_id,role,display_name)
 select invite.restaurant_id,uid,invite.role,profiles.display_name from public.profiles where profiles.id=uid
 on conflict(restaurant_id,user_id) do update set role=excluded.role,is_active=true;
 update public.staff_invites set accepted_at=now() where id=invite.id;
 return jsonb_build_object('restaurantId',invite.restaurant_id,'role',invite.role);
end $$;
revoke all on function public.accept_staff_invite(text) from public,anon;
grant execute on function public.accept_staff_invite(text) to authenticated;

create function public.create_restaurant_order(p_restaurant_id uuid,p_table_public_id text,p_source text,p_fulfillment text,p_items jsonb,p_discount_paise integer default 0,p_public_demo boolean default false,p_requires_payment boolean default false)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare rid uuid:=p_restaurant_id; role_name public.staff_role; tbl public.restaurant_tables; o public.orders; item jsonb; menu_row public.menu_items; idx integer:=0; number integer; subtotal bigint;
begin
 if p_public_demo then
  select id into rid from public.restaurants where is_demo order by created_at limit 1 for update;
  if rid is null or (p_restaurant_id is not null and p_restaurant_id<>rid) then raise exception 'public_demo_unavailable' using errcode='42501'; end if;
  if p_source not in('kiosk','qr') or (p_requires_payment and p_source<>'kiosk') then raise exception 'public_demo_source_rejected' using errcode='42501'; end if;
 else
  select role into role_name from public.memberships where user_id=auth.uid() and restaurant_id=rid and is_active;
  if role_name is null or role_name not in('owner','manager','server') then raise exception 'workspace_membership_required' using errcode='42501'; end if;
 end if;
 if p_source not in('counter','kiosk','qr') or p_fulfillment not in('dineIn','takeaway') then raise exception 'invalid_order_source'; end if;
 if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)<1 or jsonb_array_length(p_items)>50 or p_discount_paise<0 then raise exception 'invalid_order'; end if;
 if p_table_public_id is not null then select * into tbl from public.restaurant_tables where restaurant_id=rid and public_id=p_table_public_id for update; if not found then raise exception 'table_not_found'; end if; end if;
 select coalesce(sum(menu_item.price_paise::bigint*(entry.value->>'quantity')::bigint),0) into subtotal
 from jsonb_array_elements(p_items) entry(value) join public.menu_items menu_item on menu_item.restaurant_id=rid and menu_item.public_id=entry.value->>'menuItemId' and menu_item.is_available;
 if p_discount_paise>subtotal then raise exception 'invalid_discount'; end if;
 select coalesce(max(nullif(regexp_replace(public_id,'[^0-9]','','g'),'')::integer),1053)+1 into number from public.orders where restaurant_id=rid;
 insert into public.orders(restaurant_id,public_id,table_id,status,source,fulfillment,server_name,discount_paise)
 values(rid,'ORD-'||number,tbl.id,case when p_public_demo and p_requires_payment then 'awaitingPayment'::public.order_state else 'new'::public.order_state end,p_source,p_fulfillment,coalesce(tbl.server_name,'—'),p_discount_paise) returning * into o;
 for item in select value from jsonb_array_elements(p_items) loop
  idx:=idx+1;
  select * into menu_row from public.menu_items where restaurant_id=rid and public_id=item->>'menuItemId' and is_available for share;
  if not found then raise exception 'menu_item_unavailable'; end if;
  if coalesce((item->>'quantity')::integer,0)<1 or (item->>'quantity')::integer>50 then raise exception 'invalid_quantity'; end if;
  if jsonb_typeof(item->'modifiers')='array' and exists(select 1 from jsonb_array_elements_text(item->'modifiers') m(value) where not (m.value=any(menu_row.modifier_options))) then raise exception 'invalid_modifiers'; end if;
  insert into public.order_items(order_id,restaurant_id,menu_item_id,line_number,name_snapshot,quantity,unit_price_paise,note,modifiers)
  values(o.id,rid,menu_row.id,idx,menu_row.name,(item->>'quantity')::smallint,menu_row.price_paise,nullif(item->>'note',''),coalesce(array(select jsonb_array_elements_text(item->'modifiers')),'{}'));
 end loop;
 if tbl.id is not null then update public.restaurant_tables set status='occupied',guests=greatest(guests,2),seated_at=coalesce(seated_at,now()) where id=tbl.id; end if;
 return jsonb_build_object('id',o.public_id,'createdAt',extract(epoch from o.created_at)*1000);
end $$;

create function public.reset_demo_tenant() returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare rid uuid;
begin
 select id into rid from public.restaurants where is_demo order by created_at limit 1;
 if rid is null then return; end if;
 delete from public.notification_reads where restaurant_id=rid;
 delete from public.guest_requests where restaurant_id=rid;
 delete from public.payments where restaurant_id=rid;
 delete from public.orders where restaurant_id=rid;
 delete from public.reservations where restaurant_id=rid;
 delete from public.waitlist_entries where restaurant_id=rid;
 update public.restaurant_tables set status='available',guests=0,server_name='—',seated_at=null where restaurant_id=rid;
 update public.restaurant_settings set service_period='dinner',updated_at=now() where restaurant_id=rid;
end $$;
revoke all on function public.reset_demo_tenant() from public,anon,authenticated;

alter table public.restaurants enable row level security;
alter table public.profiles enable row level security;
alter table public.memberships enable row level security;
alter table public.restaurant_settings enable row level security;
alter table public.restaurant_tables enable row level security;
alter table public.menu_items enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.payments enable row level security;
alter table public.payment_allocations enable row level security;
alter table public.guest_requests enable row level security;
alter table public.reservations enable row level security;
alter table public.waitlist_entries enable row level security;
alter table public.notification_reads enable row level security;
alter table public.staff_invites enable row level security;

create policy restaurant_member_read on public.restaurants for select to authenticated using(id in(select public.current_restaurant_ids()));
create policy restaurant_manager_update on public.restaurants for update to authenticated using(public.is_restaurant_manager(id)) with check(public.is_restaurant_manager(id));
create policy profile_self_read on public.profiles for select to authenticated using(id=auth.uid());
create policy profile_self_update on public.profiles for update to authenticated using(id=auth.uid()) with check(id=auth.uid());
create policy membership_read on public.memberships for select to authenticated using(restaurant_id in(select public.current_restaurant_ids()));
create policy settings_read on public.restaurant_settings for select to authenticated using(restaurant_id in(select public.current_restaurant_ids()));
create policy settings_manager_write on public.restaurant_settings for all to authenticated using(public.is_restaurant_manager(restaurant_id)) with check(public.is_restaurant_manager(restaurant_id));
create policy tables_staff_read on public.restaurant_tables for select to authenticated using(restaurant_id in(select public.current_restaurant_ids()));
create policy tables_service_write on public.restaurant_tables for all to authenticated using(public.current_restaurant_role(restaurant_id) in('owner','manager','server')) with check(public.current_restaurant_role(restaurant_id) in('owner','manager','server'));
create policy menu_read on public.menu_items for select to authenticated using(restaurant_id in(select public.current_restaurant_ids()));
create policy menu_manager_write on public.menu_items for all to authenticated using(public.is_restaurant_manager(restaurant_id)) with check(public.is_restaurant_manager(restaurant_id));
create policy orders_staff_read on public.orders for select to authenticated using(restaurant_id in(select public.current_restaurant_ids()));
create policy orders_service_write on public.orders for all to authenticated using(public.current_restaurant_role(restaurant_id) in('owner','manager','server')) with check(public.current_restaurant_role(restaurant_id) in('owner','manager','server'));
create policy orders_kitchen_update on public.orders for update to authenticated using(public.current_restaurant_role(restaurant_id)='kitchen') with check(public.current_restaurant_role(restaurant_id)='kitchen');
create policy order_items_staff_read on public.order_items for select to authenticated using(restaurant_id in(select public.current_restaurant_ids()));
create policy order_items_service_write on public.order_items for all to authenticated using(public.current_restaurant_role(restaurant_id) in('owner','manager','server')) with check(public.current_restaurant_role(restaurant_id) in('owner','manager','server'));
create policy payments_service_read on public.payments for select to authenticated using(public.current_restaurant_role(restaurant_id) in('owner','manager','server'));
create policy payments_service_write on public.payments for all to authenticated using(public.current_restaurant_role(restaurant_id) in('owner','manager','server')) with check(public.current_restaurant_role(restaurant_id) in('owner','manager','server'));
create policy allocations_service_read on public.payment_allocations for select to authenticated using(public.current_restaurant_role(restaurant_id) in('owner','manager','server'));
create policy allocations_service_write on public.payment_allocations for all to authenticated using(public.current_restaurant_role(restaurant_id) in('owner','manager','server')) with check(public.current_restaurant_role(restaurant_id) in('owner','manager','server'));
create policy requests_service_read on public.guest_requests for select to authenticated using(restaurant_id in(select public.current_restaurant_ids()));
create policy requests_service_write on public.guest_requests for all to authenticated using(public.current_restaurant_role(restaurant_id) in('owner','manager','server')) with check(public.current_restaurant_role(restaurant_id) in('owner','manager','server'));
create policy reservations_service_read on public.reservations for select to authenticated using(restaurant_id in(select public.current_restaurant_ids()));
create policy reservations_service_write on public.reservations for all to authenticated using(public.current_restaurant_role(restaurant_id) in('owner','manager','server')) with check(public.current_restaurant_role(restaurant_id) in('owner','manager','server'));
create policy waitlist_service_read on public.waitlist_entries for select to authenticated using(restaurant_id in(select public.current_restaurant_ids()));
create policy waitlist_service_write on public.waitlist_entries for all to authenticated using(public.current_restaurant_role(restaurant_id) in('owner','manager','server')) with check(public.current_restaurant_role(restaurant_id) in('owner','manager','server'));
create policy reads_self_all on public.notification_reads for all to authenticated using(user_id=auth.uid() and restaurant_id in(select public.current_restaurant_ids())) with check(user_id=auth.uid() and restaurant_id in(select public.current_restaurant_ids()));
create policy invites_manager_all on public.staff_invites for all to authenticated using(public.is_restaurant_manager(restaurant_id)) with check(public.is_restaurant_manager(restaurant_id));

create function public.guard_kitchen_order_update() returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
 if public.current_restaurant_role(old.restaurant_id)='kitchen' then
  if (to_jsonb(new)-'status') is distinct from (to_jsonb(old)-'status') or new.status not in('preparing','ready','served','pickedUp','cancelled') then
   raise exception 'kitchen_status_update_only' using errcode='42501';
  end if;
 end if;
 return new;
end $$;
create trigger kitchen_order_update_guard before update on public.orders for each row execute function public.guard_kitchen_order_update();

grant usage on schema public to authenticated;
grant select,update on public.profiles,public.restaurants to authenticated;
grant select on public.memberships to authenticated;
grant select on public.orders,public.order_items,public.payments,public.payment_allocations to authenticated;
grant insert,update,delete on public.restaurant_settings,public.restaurant_tables,public.menu_items,public.guest_requests,public.reservations,public.waitlist_entries,public.notification_reads,public.staff_invites to authenticated;
revoke all on function public.create_restaurant_order(uuid,text,text,text,jsonb,integer,boolean,boolean) from public,anon,authenticated;
grant execute on function public.current_restaurant_ids(),public.current_restaurant_role(uuid),public.is_restaurant_manager(uuid) to authenticated;
grant execute on function public.create_restaurant_order(uuid,text,text,text,jsonb,integer,boolean,boolean) to anon,authenticated;



create function public.set_restaurant_order_status(p_restaurant_id uuid,p_order_public_id text,p_status public.order_state)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare role_name public.staff_role; ord public.orders;
begin
 select role into role_name from public.memberships where user_id=auth.uid() and restaurant_id=p_restaurant_id and is_active;
 if role_name is null then raise exception 'staff_access_required' using errcode='42501'; end if;
 if role_name not in('owner','manager','server','kitchen') then raise exception 'staff_access_required' using errcode='42501'; end if;
 select * into ord from public.orders where restaurant_id=p_restaurant_id and public_id=p_order_public_id for update;
 if not found then raise exception 'order_not_found'; end if;
 if (ord.status='new' and p_status='preparing') or (ord.status='preparing' and p_status='ready') or (ord.status='ready' and p_status in('served','pickedUp')) then
  if role_name='kitchen' and not ((ord.status='new' and p_status='preparing') or (ord.status='preparing' and p_status='ready')) then raise exception 'kitchen_status_update_only' using errcode='42501'; end if;
 elsif ord.status='new' and p_status='awaitingPayment' and ord.source='kiosk' and role_name<>'kitchen' then
  null;
 elsif ord.status='awaitingPayment' and p_status='new' and ord.payment_status='paid' and role_name<>'kitchen' then
  null;
 elsif p_status='cancelled' and ord.status in('awaitingPayment','new','preparing','ready') and role_name in('owner','manager','server') then
  null;
 else
  raise exception 'invalid_order_transition';
 end if;
 update public.orders set status=p_status where id=ord.id;
end $$;
revoke all on function public.set_restaurant_order_status(uuid,text,public.order_state) from public,anon;
grant execute on function public.set_restaurant_order_status(uuid,text,public.order_state) to authenticated;

create function public.record_restaurant_payment(p_restaurant_id uuid,p_order_public_id text,p_method text,p_amount_paise integer,p_tip_paise integer default 0,p_outcome text default 'approved',p_public_demo boolean default false)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare rid uuid:=p_restaurant_id; role_name public.staff_role; demo boolean; ord public.orders; pay public.payments; gross bigint; net bigint; paid bigint; due bigint; remaining bigint; line record; line_due bigint; paid_on_line bigint; line_idx integer:=0;
begin
 if p_public_demo then
  select id into rid from public.restaurants where is_demo order by created_at limit 1 for update;
  if rid is null or (p_restaurant_id is not null and p_restaurant_id<>rid) then raise exception 'public_demo_unavailable' using errcode='42501'; end if;
 else
  select role into role_name from public.memberships where user_id=auth.uid() and restaurant_id=rid and is_active;
  if rid is null or role_name not in('owner','manager','server') then raise exception 'staff_access_required' using errcode='42501'; end if;
 end if;
 select is_demo into demo from public.restaurants where id=rid;
 if p_method not in('upi','card','cash') or p_outcome not in('approved','declined') or p_amount_paise<0 or p_tip_paise<0 then raise exception 'invalid_payment'; end if;
 if p_method in('upi','card') and not coalesce(demo,false) then raise exception 'online_simulator_demo_only' using errcode='42501'; end if;
 select * into ord from public.orders where restaurant_id=rid and public_id=p_order_public_id for update;
 if not found then raise exception 'order_not_found'; end if;
 select coalesce(sum(quantity::bigint*unit_price_paise::bigint),0) into gross from public.order_items where order_id=ord.id;
 net:=greatest(gross-ord.discount_paise,0);
 select coalesce(sum(amount_paise::bigint),0) into paid from public.payments where order_id=ord.id and outcome='approved';
 due:=greatest(net-paid,0);
 if p_outcome='approved' and (p_amount_paise<1 or p_amount_paise>due) then raise exception 'payment_exceeds_balance'; end if;
 insert into public.payments(restaurant_id,order_id,method,outcome,amount_paise,tip_paise)
 values(rid,ord.id,p_method,p_outcome,p_amount_paise,p_tip_paise) returning * into pay;
 if p_outcome='approved' then
  remaining:=p_amount_paise;
  for line in select id,quantity,unit_price_paise,line_number from public.order_items where order_id=ord.id order by line_number loop
   line_idx:=line_idx+1;
   if gross=0 then line_due:=0;
   elsif line_idx=(select count(*) from public.order_items where order_id=ord.id) then line_due:=net-(select coalesce(sum(round((oi.quantity*oi.unit_price_paise)::numeric*net/gross)),0)::integer from public.order_items oi where oi.order_id=ord.id and oi.line_number<(select x.line_number from public.order_items x where x.id=line.id));
   else line_due:=round((line.quantity*line.unit_price_paise)::numeric*net/gross)::integer;
   end if;
   select coalesce(sum(pa.amount_paise::bigint),0) into paid_on_line from public.payment_allocations pa where pa.order_item_id=line.id;
   line_due:=greatest(line_due-paid_on_line,0);
   if remaining>0 and line_due>0 then
    insert into public.payment_allocations(payment_id,order_item_id,restaurant_id,amount_paise) values(pay.id,line.id,rid,least(line_due,remaining));
    remaining:=remaining-least(line_due,remaining);
   end if;
  end loop;
  update public.orders set payment_status=case when p_amount_paise+paid>=net then 'paid'::public.payment_state when p_amount_paise+paid>0 then 'partiallyPaid'::public.payment_state else 'unpaid'::public.payment_state end,
    status=case when status='awaitingPayment' and p_amount_paise+paid>=net then 'new'::public.order_state else status end where id=ord.id;
 end if;
 return jsonb_build_object('paymentId',pay.id,'amountPaise',pay.amount_paise);
end $$;
revoke all on function public.record_restaurant_payment(uuid,text,text,integer,integer,text,boolean) from public,anon,authenticated;
grant execute on function public.record_restaurant_payment(uuid,text,text,integer,integer,text,boolean) to anon,authenticated;

create function public.create_public_demo_request(p_table_public_id text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare rid uuid; tbl public.restaurant_tables; request_row public.guest_requests;
begin
 select id into rid from public.restaurants where is_demo order by created_at limit 1;
 if rid is null then raise exception 'public_demo_unavailable'; end if;
 select * into tbl from public.restaurant_tables where restaurant_id=rid and public_id=p_table_public_id;
 if not found then raise exception 'table_not_found'; end if;
 insert into public.guest_requests(restaurant_id,table_id,kind) values(rid,tbl.id,'Guest assistance') returning * into request_row;
 return jsonb_build_object('id',request_row.id,'tableId',tbl.public_id,'kind',request_row.kind,'status',request_row.status,'createdAt',extract(epoch from request_row.created_at)*1000);
end $$;
revoke all on function public.create_public_demo_request(text) from public,anon,authenticated;
grant execute on function public.create_public_demo_request(text) to anon,authenticated;

create function public.get_public_demo_table(p_table_public_id text)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare rid uuid; tbl public.restaurant_tables;
begin
 select id into rid from public.restaurants where is_demo order by created_at limit 1;
 if rid is null then raise exception 'public_demo_unavailable'; end if;
 select * into tbl from public.restaurant_tables where restaurant_id=rid and public_id=p_table_public_id;
 if not found then raise exception 'table_not_found'; end if;
 return jsonb_build_object(
  'menu',coalesce((select jsonb_agg(jsonb_build_object('id',m.public_id,'name',m.name,'category',m.category,'description',m.description,'price',m.price_paise/100.0,'available',m.is_available,'modifierOptions',m.modifier_options) order by m.category,m.name) from public.menu_items m where m.restaurant_id=rid),'[]'::jsonb),
  'orders',coalesce((
  select jsonb_agg(jsonb_build_object(
   'id',o.public_id,'tableId',tbl.public_id,'status',o.status,'source',o.source,'fulfillment',o.fulfillment,'server',o.server_name,
   'paymentStatus',o.payment_status,'discountAmount',o.discount_paise/100.0,'createdAt',extract(epoch from o.created_at)*1000,
   'items',coalesce((select jsonb_agg(jsonb_build_object('name',oi.name_snapshot,'qty',oi.quantity,'price',oi.unit_price_paise/100.0,'note',oi.note,'modifiers',oi.modifiers) order by oi.line_number) from public.order_items oi where oi.order_id=o.id),'[]'::jsonb),
   'payments',coalesce((select jsonb_agg(jsonb_build_object(
    'id',p.id,'method',p.method,'outcome',p.outcome,'amount',p.amount_paise/100.0,'tip',p.tip_paise/100.0,'createdAt',extract(epoch from p.created_at)*1000,
    'allocations',coalesce((select jsonb_agg(jsonb_build_object('orderId',o.public_id,'itemIndex',oi.line_number-1,'amount',pa.amount_paise/100.0)) from public.payment_allocations pa join public.order_items oi on oi.id=pa.order_item_id where pa.payment_id=p.id),'[]'::jsonb)
   ) order by p.created_at) from public.payments p where p.order_id=o.id),'[]'::jsonb)
  ) order by o.created_at desc)
  from public.orders o where o.restaurant_id=rid and o.table_id=tbl.id and o.status<>'cancelled'
 ),'[]'::jsonb));
end $$;
revoke all on function public.get_public_demo_table(text) from public,anon,authenticated;
grant execute on function public.get_public_demo_table(text) to anon,authenticated;

create function public.seed_demo_state(target_restaurant uuid)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare sample record; entry record; order_key uuid; table_key uuid; menu_key uuid; line_num integer;
begin
 update public.restaurants set name='Morrow House',address='12 Church Street',city='Bengaluru',timezone='Asia/Kolkata' where id=target_restaurant and is_demo;
 update public.menu_items set is_available=case public_id when 'cake' then false else true end where restaurant_id=target_restaurant;
 delete from public.notification_reads where restaurant_id=target_restaurant;
 delete from public.guest_requests where restaurant_id=target_restaurant;
 delete from public.payments where restaurant_id=target_restaurant;
 delete from public.orders where restaurant_id=target_restaurant;
 delete from public.reservations where restaurant_id=target_restaurant;
 delete from public.waitlist_entries where restaurant_id=target_restaurant;
 update public.restaurant_tables set status='available',guests=0,server_name='—',seated_at=null where restaurant_id=target_restaurant;
 for sample in select * from jsonb_to_recordset('[
  {"id":"ORD-1048","table_id":"T01","status":"preparing","server":"Marco","minutes":17,"items":[{"menu":"paneer","qty":1},{"menu":"salad","qty":1}]},
  {"id":"ORD-1049","table_id":"T02","status":"new","server":"Asha","minutes":3,"items":[{"menu":"pasta","qty":1},{"menu":"salad","qty":1}]},
  {"id":"ORD-1050","table_id":"T04","status":"preparing","server":"Sam","minutes":9,"items":[{"menu":"paneer","qty":2}]},
  {"id":"ORD-1051","table_id":"T07","status":"preparing","server":"Asha","minutes":48,"items":[{"menu":"pasta","qty":2},{"menu":"salad","qty":1}]},
  {"id":"ORD-1052","table_id":"T08","status":"preparing","server":"Asha","minutes":72,"items":[{"menu":"pasta","qty":1},{"menu":"paneer","qty":2},{"menu":"salad","qty":1},{"menu":"chai","qty":2}]},
  {"id":"ORD-1053","table_id":"T11","status":"new","server":"Marco","minutes":2,"items":[{"menu":"salad","qty":2}]}
 ]') as d(id text,table_id text,status text,server text,minutes integer,items jsonb) loop
  select id into table_key from public.restaurant_tables where restaurant_id=target_restaurant and public_id=sample.table_id;
  insert into public.orders(restaurant_id,public_id,table_id,status,source,fulfillment,server_name,created_at)
  values(target_restaurant,sample.id,table_key,sample.status::public.order_state,'counter','dineIn',sample.server,now()-make_interval(mins=>sample.minutes)) returning id into order_key;
  line_num:=0;
  for entry in select * from jsonb_to_recordset(sample.items) as d(menu text,qty integer) loop
   line_num:=line_num+1;
   select id into menu_key from public.menu_items where restaurant_id=target_restaurant and public_id=entry.menu;
   insert into public.order_items(order_id,restaurant_id,menu_item_id,line_number,name_snapshot,quantity,unit_price_paise)
   select order_key,target_restaurant,id,line_num,name,entry.qty,price_paise from public.menu_items where id=menu_key;
  end loop;
  update public.restaurant_tables set status='occupied',guests=2,server_name=sample.server,seated_at=now()-make_interval(mins=>sample.minutes)
  where id=table_key;
 end loop;
 insert into public.guest_requests(restaurant_id,table_id,kind,created_at)
 select target_restaurant,id,'Water refill',now()-interval '4 minutes' from public.restaurant_tables where restaurant_id=target_restaurant and public_id='T02';
 insert into public.guest_requests(restaurant_id,table_id,kind,created_at)
 select target_restaurant,id,'Need assistance',now()-interval '1 minute' from public.restaurant_tables where restaurant_id=target_restaurant and public_id='T08';
 insert into public.reservations(restaurant_id,guest_name,party_size,reserved_at,table_id,status) values
 (target_restaurant,'Meera Shah',4,now()+interval '25 minutes',(select id from public.restaurant_tables where restaurant_id=target_restaurant and public_id='T12'),'booked'),
 (target_restaurant,'Kabir Menon',2,now()+interval '55 minutes',(select id from public.restaurant_tables where restaurant_id=target_restaurant and public_id='T16'),'booked'),
 (target_restaurant,'Anika Rao',6,now()+interval '100 minutes',null,'booked');
 insert into public.waitlist_entries(restaurant_id,guest_name,party_size,quoted_minutes,status,created_at) values
 (target_restaurant,'Dev Patel',3,15,'waiting',now()-interval '12 minutes'),
 (target_restaurant,'Sara Iqbal',2,25,'waiting',now()-interval '6 minutes'),
 (target_restaurant,'Jon Lee',4,35,'called',now()-interval '20 minutes');
 insert into public.notification_reads(user_id,restaurant_id,notification_id)
 select m.user_id,target_restaurant,n.id from public.memberships m cross join (values('help-REQ-01'),('late-ORD-1051'),('reservation-RSV-02'),('reservation-RSV-03'),('wait-WL-02'),('wait-WL-03')) n(id) where m.restaurant_id=target_restaurant and m.is_active;
end $$;

create or replace function public.reset_demo_tenant()
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare rid uuid;
begin
 select id into rid from public.restaurants where is_demo order by created_at limit 1;
 if rid is null then return; end if;
 perform public.seed_demo_state(rid);
 update public.restaurant_settings set service_period='dinner',updated_at=now() where restaurant_id=rid;
end $$;
revoke all on function public.reset_demo_tenant() from public,anon,authenticated;
revoke all on function public.seed_demo_state(uuid) from public,anon,authenticated;
grant execute on function public.reset_demo_tenant() to service_role;
grant execute on function public.seed_demo_state(uuid) to service_role;

create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;
select cron.unschedule(jobid) from cron.job where jobname='smartkitchen-demo-reset';
select cron.schedule('smartkitchen-demo-reset','0 2 * * *','select public.reset_demo_tenant()');

create function public.transfer_restaurant_check(p_restaurant_id uuid,p_from_table text,p_to_table text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare rid uuid:=p_restaurant_id; role_name public.staff_role; source_table public.restaurant_tables; target_table public.restaurant_tables; moved_orders integer;
begin
 select role into role_name from public.memberships where user_id=auth.uid() and restaurant_id=rid and is_active;
 if rid is null or role_name not in('owner','manager','server') then raise exception 'staff_access_required' using errcode='42501'; end if;
 if p_from_table=p_to_table then raise exception 'same_table'; end if;
 select * into source_table from public.restaurant_tables where restaurant_id=rid and public_id=p_from_table for update;
 select * into target_table from public.restaurant_tables where restaurant_id=rid and public_id=p_to_table for update;
 if source_table.id is null or target_table.id is null then raise exception 'table_not_found'; end if;
 if source_table.status<>'occupied' or target_table.status<>'available' then raise exception 'table_not_available'; end if;
 update public.orders set table_id=target_table.id where restaurant_id=rid and table_id=source_table.id and status not in('served','pickedUp','cancelled');
 get diagnostics moved_orders=row_count;
 update public.guest_requests set table_id=target_table.id where restaurant_id=rid and table_id=source_table.id and status='open';
 update public.reservations set table_id=target_table.id where restaurant_id=rid and table_id=source_table.id and status='booked';
 update public.restaurant_tables set status='occupied',guests=source_table.guests,server_name=source_table.server_name,seated_at=source_table.seated_at where id=target_table.id;
 update public.restaurant_tables set status='available',guests=0,server_name='—',seated_at=null where id=source_table.id;
 return jsonb_build_object('movedOrders',moved_orders);
end $$;
revoke all on function public.transfer_restaurant_check(uuid,text,text) from public,anon;
grant execute on function public.transfer_restaurant_check(uuid,text,text) to authenticated;
