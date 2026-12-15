-- Local Bazaar: core schema. Money is whole paise.
-- Orders are only ever written through functions, so a modified app
-- cannot invent a price or skip an order step.

create type shop_category as enum ('grocery','food','clothes','general');
create type shop_status   as enum ('pending','live','suspended');
create type order_status  as enum ('placed','accepted','out_for_delivery','delivered','rejected','cancelled');
create type payment_method as enum ('cod','upi_on_delivery');

create table admins (user_id uuid primary key references auth.users(id) on delete cascade);

create table shops (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  name text not null check (length(trim(name)) between 2 and 80),
  category shop_category not null,
  area text not null,
  status shop_status not null default 'pending',
  is_open boolean not null default false,
  delivery_fee int not null default 0 check (delivery_fee >= 0),
  min_order int not null default 0 check (min_order >= 0),
  eta_minutes int not null default 45 check (eta_minutes between 5 and 1440),
  fssai_number text check (fssai_number ~ '^[0-9]{14}$'),
  created_at timestamptz not null default now(),
  -- A food seller cannot go live without an FSSAI number on record.
  constraint food_needs_fssai check (
    status <> 'live' or category not in ('grocery','food') or fssai_number is not null)
);

create table products (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  unit text not null default '1 pc',
  price int not null check (price > 0),
  in_stock boolean not null default true
);
create index on products (shop_id);

create table orders (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id),
  customer_id uuid not null references auth.users(id),
  customer_name text not null check (length(trim(customer_name)) between 1 and 80),
  phone text not null check (phone ~ '^[6-9][0-9]{9}$'),
  address text not null check (length(trim(address)) between 8 and 300),
  payment payment_method not null,
  status order_status not null default 'placed',
  items_total int not null check (items_total > 0),
  delivery_fee int not null check (delivery_fee >= 0),
  total int generated always as (items_total + delivery_fee) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on orders (shop_id, created_at desc);
create index on orders (customer_id, created_at desc);

-- Name and price are copied so later price changes never alter old orders.
create table order_items (
  order_id uuid not null references orders(id) on delete cascade,
  product_id uuid not null,
  name text not null,
  unit text not null,
  price int not null,
  qty int not null check (qty between 1 and 50),
  primary key (order_id, product_id)
);

create function is_admin() returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from admins where user_id = auth.uid()) $$;

create function owns_shop(p_shop uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from shops where id = p_shop and owner_id = auth.uid()) $$;

create function place_order(
  p_shop uuid, p_items jsonb, p_name text, p_phone text, p_address text, p_payment payment_method
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_shop shops; v_total bigint; v_found int; v_wanted int; v_order uuid;
begin
  if auth.uid() is null then raise exception 'Please sign in first'; end if;
  select * into v_shop from shops where id = p_shop and status = 'live';
  if not found then raise exception 'Shop not found'; end if;
  if not v_shop.is_open then raise exception 'This shop is closed right now'; end if;

  create temp table _want on commit drop as
    select (e->>'product_id')::uuid as product_id, (e->>'qty')::int as qty
    from jsonb_array_elements(p_items) e;
  select count(*) into v_wanted from _want;
  if v_wanted = 0 or v_wanted > 100 then raise exception 'Cart is empty or too large'; end if;
  if exists (select 1 from _want where qty is null or qty not between 1 and 50) then
    raise exception 'Invalid quantity'; end if;

  -- Price comes from the products table, never from the app.
  select count(*), coalesce(sum(p.price::bigint * w.qty), 0) into v_found, v_total
    from _want w join products p on p.id = w.product_id
    where p.shop_id = p_shop and p.in_stock;
  if v_found <> v_wanted then raise exception 'Some items are no longer available'; end if;
  if v_total < v_shop.min_order then raise exception 'Order is below the shop minimum'; end if;

  insert into orders (shop_id, customer_id, customer_name, phone, address, payment, items_total, delivery_fee)
    values (p_shop, auth.uid(), p_name, p_phone, p_address, p_payment, v_total, v_shop.delivery_fee)
    returning id into v_order;
  insert into order_items
    select v_order, p.id, p.name, p.unit, p.price, w.qty
    from _want w join products p on p.id = w.product_id;
  drop table _want;
  return v_order;
end $$;

create function advance_order(p_order uuid, p_to order_status) returns void
language plpgsql security definer set search_path = public as $$
declare v orders; ok boolean;
begin
  select * into v from orders where id = p_order for update;
  if not found then raise exception 'Order not found'; end if;
  ok := (owns_shop(v.shop_id) and (v.status, p_to) in (
           ('placed','accepted'), ('placed','rejected'), ('accepted','out_for_delivery'),
           ('accepted','rejected'), ('out_for_delivery','delivered')))
     or (v.customer_id = auth.uid() and v.status = 'placed' and p_to = 'cancelled');
  if ok is not true then raise exception 'This change is not allowed'; end if;
  update orders set status = p_to, updated_at = now() where id = p_order;
end $$;

create function set_shop_status(p_shop uuid, p_status shop_status) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only'; end if;
  update shops set status = p_status where id = p_shop;
end $$;

alter table admins enable row level security;
alter table shops enable row level security;
alter table products enable row level security;
alter table orders enable row level security;
alter table order_items enable row level security;

create policy shops_read on shops for select using (status = 'live' or owner_id = auth.uid() or is_admin());
create policy shops_add on shops for insert to authenticated with check (owner_id = auth.uid() and status = 'pending');
create policy shops_edit on shops for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create policy products_read on products for select using (
  exists (select 1 from shops s where s.id = shop_id and (s.status = 'live' or s.owner_id = auth.uid())) or is_admin());
create policy products_write on products for all to authenticated
  using (owns_shop(shop_id)) with check (owns_shop(shop_id));

create policy orders_read on orders for select to authenticated
  using (customer_id = auth.uid() or owns_shop(shop_id) or is_admin());
create policy items_read on order_items for select to authenticated
  using (exists (select 1 from orders o where o.id = order_id));

revoke all on admins, shops, products, orders, order_items from anon, authenticated;
grant select on shops, products to anon, authenticated;
grant select on orders, order_items to authenticated;
grant insert (owner_id, name, category, area, delivery_fee, min_order, eta_minutes, fssai_number) on shops to authenticated;
-- Owners cannot change status, owner, category or FSSAI number after signup.
grant update (name, area, is_open, delivery_fee, min_order, eta_minutes) on shops to authenticated;
grant insert, update, delete on products to authenticated;
revoke execute on function place_order, advance_order, set_shop_status from public, anon;
grant execute on function place_order, advance_order, set_shop_status to authenticated;
