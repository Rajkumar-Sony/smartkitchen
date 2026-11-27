create or replace function public.get_public_demo_table(p_table_public_id text)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare rid uuid; tbl public.restaurant_tables;
begin
 select id into rid from public.restaurants where is_demo order by created_at limit 1;
 if rid is null then raise exception 'public_demo_unavailable'; end if;
 select * into tbl from public.restaurant_tables where restaurant_id=rid and public_id=p_table_public_id;
 if not found then raise exception 'table_not_found'; end if;
 return jsonb_build_object(
  'menu',coalesce((select jsonb_agg(jsonb_build_object('id',m.public_id,'name',m.name,'category',m.category,'description',m.description,'price',m.price_paise/100.0,'available',m.is_available,'modifierOptions',m.modifier_options,'portion',m.portion,'spiceLevel',m.spice_level,'dietaryTags',m.dietary_tags,'allergens',m.allergens,'photoUrl',m.photo_url) order by m.category,m.name) from public.menu_items m where m.restaurant_id=rid),'[]'::jsonb),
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
