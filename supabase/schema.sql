-- Kho nhà: chạy toàn bộ file này một lần trong Supabase > SQL Editor.

create table members (user_id uuid primary key references auth.users(id) on delete cascade);

create or replace function is_member() returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from members where user_id = auth.uid()) $$;

create table products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  sku text not null unique check (btrim(sku) <> '' and sku = upper(sku)),
  unit text not null default 'kg' check (btrim(unit) <> ''),
  image text,
  price bigint not null check (price > 0),
  stock integer not null default 0 check (stock >= 0)
);
create table receipts (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id),
  qty integer not null check (qty > 0),
  date date not null,
  created_at timestamptz not null default now()
);
create table customers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  phone text not null unique check (phone ~ '^[0-9]{9,15}$')
);
create table orders (
  id uuid primary key default gen_random_uuid(),
  no integer generated always as identity,
  customer_id uuid not null references customers(id),
  date date not null,
  total bigint not null,
  status text not null default 'active' check (status in ('active', 'cancelled'))
);
create table order_lines (
  order_id uuid not null references orders(id) on delete cascade,
  product_id uuid not null references products(id),
  qty integer not null check (qty > 0),
  price bigint not null check (price > 0),
  primary key (order_id, product_id)
);
create table payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id),
  amount bigint not null check (amount > 0),
  date date not null,
  created_at timestamptz not null default now()
);
create index on orders (customer_id);
create index on payments (order_id);

-- Quyền: chỉ người có trong bảng members mới đọc, ghi được.
alter table members enable row level security;
alter table products enable row level security;
alter table receipts enable row level security;
alter table customers enable row level security;
alter table orders enable row level security;
alter table order_lines enable row level security;
alter table payments enable row level security;

revoke all on members, products, receipts, customers, orders, order_lines, payments from anon, authenticated;
grant select on products, receipts, customers, orders, order_lines, payments to authenticated;
grant insert (name, sku, unit, image, price, stock) on products to authenticated;
grant update (name, sku, unit, image, price) on products to authenticated; -- không cho sửa tay tồn kho
grant insert (name, phone), update (name, phone) on customers to authenticated;

create policy member_read on products for select to authenticated using (is_member());
create policy member_add on products for insert to authenticated with check (is_member());
create policy member_edit on products for update to authenticated using (is_member()) with check (is_member());
create policy member_read on customers for select to authenticated using (is_member());
create policy member_add on customers for insert to authenticated with check (is_member());
create policy member_edit on customers for update to authenticated using (is_member()) with check (is_member());
create policy member_read on receipts for select to authenticated using (is_member());
create policy member_read on orders for select to authenticated using (is_member());
create policy member_read on order_lines for select to authenticated using (is_member());
create policy member_read on payments for select to authenticated using (is_member());

-- Nhập hàng: ghi phiếu và cộng tồn trong cùng một giao dịch.
create or replace function receive_stock(p_product uuid, p_qty integer, p_date date) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_member() then raise exception 'Không có quyền.'; end if;
  update products set stock = stock + p_qty where id = p_product;
  if not found then raise exception 'Không tìm thấy sản phẩm.'; end if;
  insert into receipts (product_id, qty, date) values (p_product, p_qty, p_date);
end $$;

-- Lên đơn: tạo khách mới (nếu có), trừ tồn, ghi đơn và tiền đã trả. Lỗi ở đâu thì hủy hết.
create or replace function create_order(p_customer uuid, p_name text, p_phone text, p_lines jsonb, p_paid bigint, p_date date) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_customer uuid := p_customer; v_order uuid; v_total bigint := 0; l record;
begin
  if not is_member() then raise exception 'Không có quyền.'; end if;
  if coalesce(jsonb_array_length(p_lines), 0) = 0 then raise exception 'Đơn chưa có sản phẩm.'; end if;
  if v_customer is null then
    insert into customers (name, phone) values (btrim(p_name), p_phone) returning id into v_customer;
  end if;
  insert into orders (customer_id, date, total) values (v_customer, p_date, 0) returning id into v_order;
  for l in select * from jsonb_to_recordset(p_lines) as x(product_id uuid, qty integer, price bigint) order by product_id loop
    update products set stock = stock - l.qty where id = l.product_id and stock >= l.qty;
    if not found then raise exception 'Không đủ tồn kho.'; end if;
    insert into order_lines values (v_order, l.product_id, l.qty, l.price);
    v_total := v_total + l.qty * l.price;
  end loop;
  if p_paid is null or p_paid < 0 or p_paid > v_total then raise exception 'Số tiền trả không hợp lệ.'; end if;
  update orders set total = v_total where id = v_order;
  if p_paid > 0 then insert into payments (order_id, amount, date) values (v_order, p_paid, p_date); end if;
  return v_order;
end $$;

-- Hủy đơn: cộng lại tồn. Đơn đã hủy không còn tính nợ.
create or replace function cancel_order(p_order uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_customer uuid;
begin
  if not is_member() then raise exception 'Không có quyền.'; end if;
  select customer_id into v_customer from orders where id = p_order;
  perform 1 from customers where id = v_customer for update;
  update orders set status = 'cancelled' where id = p_order and status = 'active';
  if not found then raise exception 'Đơn không tồn tại hoặc đã hủy.'; end if;
  update products p set stock = p.stock + l.qty from order_lines l where l.order_id = p_order and l.product_id = p.id;
end $$;

-- Thu nợ: trừ vào đơn cũ nhất trước.
create or replace function collect_debt(p_customer uuid, p_amount bigint, p_date date) returns void
language plpgsql security definer set search_path = public as $$
declare v_left bigint := p_amount; v_part bigint; o record;
begin
  if not is_member() then raise exception 'Không có quyền.'; end if;
  perform 1 from customers where id = p_customer for update;
  if p_amount is null or p_amount <= 0 then raise exception 'Số tiền không hợp lệ.'; end if;
  for o in
    select id, total - coalesce((select sum(amount) from payments where order_id = orders.id), 0) as debt
    from orders where customer_id = p_customer and status = 'active' order by date, no
  loop
    exit when v_left = 0;
    v_part := least(v_left, o.debt);
    if v_part > 0 then
      insert into payments (order_id, amount, date) values (o.id, v_part, p_date);
      v_left := v_left - v_part;
    end if;
  end loop;
  if v_left > 0 then raise exception 'Số tiền thu nhiều hơn số còn nợ.'; end if;
end $$;

revoke execute on function receive_stock, create_order, cancel_order, collect_debt from public, anon;
grant execute on function receive_stock, create_order, cancel_order, collect_debt, is_member to authenticated;

-- Ảnh sản phẩm. Ai có đường dẫn thì xem được, chỉ thành viên được tải lên.
insert into storage.buckets (id, name, public) values ('products', 'products', true) on conflict do nothing;
create policy member_upload on storage.objects for insert to authenticated with check (bucket_id = 'products' and public.is_member());
