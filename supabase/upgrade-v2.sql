-- Kho nhà v2: giá vốn & lãi, nhà cung cấp, điều chỉnh tồn, hủy phiếu nhập, số lượng lẻ,
-- giảm giá & phí giao, trả hàng, ngừng bán / xóa sản phẩm, thông tin cửa hàng & ngân hàng.
--
-- Cách chạy: Supabase > SQL Editor > dán toàn bộ file này > Run.
-- Database đang dùng: chỉ cần chạy file này (đã chạy schema.sql từ trước).
-- Cài mới: chạy schema.sql trước, rồi chạy file này.
-- Chạy lại lần nữa cũng không sao.

begin;

-- ============ Bảng ============

-- Sản phẩm: đơn vị, giá vốn bình quân, ngưỡng sắp hết, đang bán hay ngừng bán. Tồn kho cho phép số lẻ.
alter table products add column if not exists unit text not null default 'kg' check (btrim(unit) <> '');
alter table products add column if not exists cost bigint not null default 0 check (cost >= 0);
alter table products add column if not exists min_stock numeric(14,3) not null default 0 check (min_stock >= 0);
alter table products add column if not exists active boolean not null default true;
alter table products alter column stock type numeric(14,3);

create table if not exists suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  phone text not null default '' check (phone ~ '^[0-9]{0,15}$')
);

-- Phiếu nhập: giá nhập, nhà cung cấp, đã trả NCC, trạng thái (để hủy phiếu).
alter table receipts alter column qty type numeric(14,3);
alter table receipts add column if not exists cost bigint not null default 0 check (cost >= 0);
alter table receipts add column if not exists supplier_id uuid references suppliers(id);
alter table receipts add column if not exists paid bigint not null default 0 check (paid >= 0);
alter table receipts add column if not exists status text not null default 'active' check (status in ('active', 'cancelled'));

create table if not exists adjustments (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id),
  delta numeric(14,3) not null check (delta <> 0),
  reason text not null check (btrim(reason) <> ''),
  date date not null,
  created_at timestamptz not null default now()
);

create table if not exists supplier_payments (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references suppliers(id),
  amount bigint not null check (amount > 0),
  date date not null,
  created_at timestamptz not null default now()
);

-- Đơn: giảm giá, phí giao; dòng hàng lưu giá vốn lúc bán. orders.total = tiền hàng - trả hàng - giảm giá + phí giao.
alter table orders add column if not exists discount bigint not null default 0 check (discount >= 0);
alter table orders add column if not exists shipping bigint not null default 0 check (shipping >= 0);
alter table order_lines alter column qty type numeric(14,3);
alter table order_lines add column if not exists cost bigint not null default 0 check (cost >= 0);

create table if not exists order_returns (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id),
  product_id uuid not null references products(id),
  qty numeric(14,3) not null check (qty > 0),
  price bigint not null,
  date date not null,
  created_at timestamptz not null default now()
);

-- Tiền hoàn lại cho khách (khi trả hàng) ghi bằng số âm.
alter table payments drop constraint if exists payments_amount_check;
alter table payments add constraint payments_amount_check check (amount <> 0);

create table if not exists settings (
  id integer primary key default 1 check (id = 1),
  shop_name text not null default '',
  address text not null default '',
  phone text not null default '',
  bank_bin text not null default '',
  account_no text not null default '',
  account_name text not null default ''
);
insert into settings (id) values (1) on conflict do nothing;

create index if not exists receipts_product_idx on receipts (product_id);
create index if not exists receipts_supplier_idx on receipts (supplier_id);
create index if not exists order_lines_product_idx on order_lines (product_id);
create index if not exists order_returns_order_idx on order_returns (order_id);
create index if not exists adjustments_product_idx on adjustments (product_id);
create index if not exists supplier_payments_supplier_idx on supplier_payments (supplier_id);

-- ============ Quyền ============

alter table suppliers enable row level security;
alter table adjustments enable row level security;
alter table supplier_payments enable row level security;
alter table order_returns enable row level security;
alter table settings enable row level security;

revoke all on suppliers, adjustments, supplier_payments, order_returns, settings from anon, authenticated;
grant select on suppliers, adjustments, supplier_payments, order_returns, settings to authenticated;
-- Tồn kho và giá vốn chỉ đổi qua các hàm bên dưới (trừ lúc tạo sản phẩm).
grant insert (name, sku, unit, image, price, stock, cost, min_stock, active) on products to authenticated;
grant update (name, sku, unit, image, price, min_stock, active) on products to authenticated;
-- Xóa sản phẩm: database tự chặn nếu sản phẩm đã có phiếu nhập, đơn hàng hoặc điều chỉnh.
grant delete on products to authenticated;
grant insert (name, phone), update (name, phone) on suppliers to authenticated;
grant update (shop_name, address, phone, bank_bin, account_no, account_name) on settings to authenticated;

drop policy if exists member_delete on products;
create policy member_delete on products for delete to authenticated using (is_member());
drop policy if exists member_read on suppliers;
drop policy if exists member_add on suppliers;
drop policy if exists member_edit on suppliers;
create policy member_read on suppliers for select to authenticated using (is_member());
create policy member_add on suppliers for insert to authenticated with check (is_member());
create policy member_edit on suppliers for update to authenticated using (is_member()) with check (is_member());
drop policy if exists member_read on adjustments;
create policy member_read on adjustments for select to authenticated using (is_member());
drop policy if exists member_read on supplier_payments;
create policy member_read on supplier_payments for select to authenticated using (is_member());
drop policy if exists member_read on order_returns;
create policy member_read on order_returns for select to authenticated using (is_member());
drop policy if exists member_read on settings;
drop policy if exists member_edit on settings;
create policy member_read on settings for select to authenticated using (is_member());
create policy member_edit on settings for update to authenticated using (is_member()) with check (is_member());

-- ============ Hàm nghiệp vụ ============

drop function if exists receive_stock(uuid, integer, date);
drop function if exists create_order(uuid, text, text, jsonb, bigint, date);

-- Nhập hàng: cộng tồn, tính lại giá vốn bình quân, ghi phiếu. Không chọn NCC thì coi như trả đủ.
create or replace function receive_stock(p_product uuid, p_qty numeric, p_cost bigint, p_supplier uuid, p_paid bigint, p_date date) returns void
language plpgsql security definer set search_path = public as $$
declare v_total bigint;
begin
  if not is_member() then raise exception 'Không có quyền.'; end if;
  if p_qty is null or p_qty <= 0 then raise exception 'Số lượng không hợp lệ.'; end if;
  if p_cost is null or p_cost < 0 then raise exception 'Giá nhập không hợp lệ.'; end if;
  v_total := round(p_qty * p_cost);
  if p_supplier is null then p_paid := v_total; end if;
  if p_paid is null or p_paid < 0 or p_paid > v_total then raise exception 'Số tiền trả nhà cung cấp không hợp lệ.'; end if;
  update products set
    cost = case when greatest(stock, 0) + p_qty > 0 then round((greatest(stock, 0) * cost + p_qty * p_cost) / (greatest(stock, 0) + p_qty)) else p_cost end,
    stock = stock + p_qty
  where id = p_product;
  if not found then raise exception 'Không tìm thấy sản phẩm.'; end if;
  insert into receipts (product_id, qty, cost, supplier_id, paid, date) values (p_product, p_qty, p_cost, p_supplier, p_paid, p_date);
end $$;

-- Hủy phiếu nhập: trừ lại tồn (phải còn đủ hàng), tính lại giá vốn.
create or replace function cancel_receipt(p_receipt uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if not is_member() then raise exception 'Không có quyền.'; end if;
  select * into r from receipts where id = p_receipt and status = 'active' for update;
  if not found then raise exception 'Phiếu không tồn tại hoặc đã hủy.'; end if;
  update products set
    cost = case when stock - r.qty > 0 then greatest(0, round((stock * cost - r.qty * r.cost) / (stock - r.qty))) else cost end,
    stock = stock - r.qty
  where id = r.product_id and stock >= r.qty;
  if not found then raise exception 'Không đủ tồn kho để hủy phiếu (hàng của phiếu này đã bán bớt).'; end if;
  update receipts set status = 'cancelled' where id = p_receipt;
end $$;

-- Điều chỉnh tồn kho (kiểm kê, hư hỏng...): đặt tồn mới và ghi lại chênh lệch.
create or replace function adjust_stock(p_product uuid, p_stock numeric, p_reason text, p_date date) returns void
language plpgsql security definer set search_path = public as $$
declare v_delta numeric;
begin
  if not is_member() then raise exception 'Không có quyền.'; end if;
  if p_stock is null or p_stock < 0 then raise exception 'Tồn kho mới không hợp lệ.'; end if;
  if coalesce(btrim(p_reason), '') = '' then raise exception 'Nhập lý do điều chỉnh.'; end if;
  select p_stock - stock into v_delta from products where id = p_product for update;
  if not found then raise exception 'Không tìm thấy sản phẩm.'; end if;
  if v_delta = 0 then raise exception 'Tồn kho không thay đổi.'; end if;
  update products set stock = p_stock where id = p_product;
  insert into adjustments (product_id, delta, reason, date) values (p_product, v_delta, btrim(p_reason), p_date);
end $$;

-- Lên đơn: tạo khách mới (nếu có), trừ tồn, lưu giá vốn từng dòng, ghi giảm giá, phí giao, tiền đã trả.
create or replace function create_order(p_customer uuid, p_name text, p_phone text, p_lines jsonb, p_discount bigint, p_shipping bigint, p_paid bigint, p_date date) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_customer uuid := p_customer; v_order uuid; v_sub bigint := 0; v_total bigint; v_cost bigint; l record;
begin
  if not is_member() then raise exception 'Không có quyền.'; end if;
  if coalesce(jsonb_array_length(p_lines), 0) = 0 then raise exception 'Đơn chưa có sản phẩm.'; end if;
  p_discount := coalesce(p_discount, 0);
  p_shipping := coalesce(p_shipping, 0);
  if p_discount < 0 or p_shipping < 0 then raise exception 'Giảm giá hoặc phí giao không hợp lệ.'; end if;
  if v_customer is null then
    insert into customers (name, phone) values (btrim(p_name), p_phone) returning id into v_customer;
  end if;
  insert into orders (customer_id, date, total, discount, shipping) values (v_customer, p_date, 0, p_discount, p_shipping) returning id into v_order;
  for l in select * from jsonb_to_recordset(p_lines) as x(product_id uuid, qty numeric, price bigint) order by product_id loop
    if l.qty is null or l.qty <= 0 or l.price is null or l.price <= 0 then raise exception 'Số lượng hoặc giá không hợp lệ.'; end if;
    update products set stock = stock - l.qty where id = l.product_id and active and stock >= l.qty returning cost into v_cost;
    if not found then raise exception 'Không đủ tồn kho hoặc sản phẩm đã ngừng bán.'; end if;
    insert into order_lines (order_id, product_id, qty, price, cost) values (v_order, l.product_id, l.qty, l.price, v_cost);
    v_sub := v_sub + round(l.qty * l.price);
  end loop;
  if p_discount > v_sub then raise exception 'Giảm giá lớn hơn tiền hàng.'; end if;
  v_total := v_sub - p_discount + p_shipping;
  if p_paid is null or p_paid < 0 or p_paid > v_total then raise exception 'Số tiền trả không hợp lệ.'; end if;
  update orders set total = v_total where id = v_order;
  if p_paid > 0 then insert into payments (order_id, amount, date) values (v_order, p_paid, p_date); end if;
  return v_order;
end $$;

-- Hủy đơn: cộng lại tồn phần hàng khách chưa trả lại.
create or replace function cancel_order(p_order uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_customer uuid;
begin
  if not is_member() then raise exception 'Không có quyền.'; end if;
  select customer_id into v_customer from orders where id = p_order;
  perform 1 from customers where id = v_customer for update;
  update orders set status = 'cancelled' where id = p_order and status = 'active';
  if not found then raise exception 'Đơn không tồn tại hoặc đã hủy.'; end if;
  update products p set stock = p.stock + x.qty
  from (
    select l.product_id, l.qty - coalesce((select sum(r.qty) from order_returns r where r.order_id = p_order and r.product_id = l.product_id), 0) as qty
    from order_lines l where l.order_id = p_order
  ) x
  where x.product_id = p.id and x.qty > 0;
end $$;

-- Trả hàng một phần: cộng lại tồn, giảm tổng đơn. Khách đã trả nhiều hơn tổng mới thì ghi khoản hoàn tiền (số âm).
create or replace function return_items(p_order uuid, p_lines jsonb, p_date date) returns void
language plpgsql security definer set search_path = public as $$
declare o record; l record; v_sold numeric; v_back numeric; v_price bigint; v_value bigint := 0; v_paid bigint; v_total bigint;
begin
  if not is_member() then raise exception 'Không có quyền.'; end if;
  select * into o from orders where id = p_order and status = 'active' for update;
  if not found then raise exception 'Đơn không tồn tại hoặc đã hủy.'; end if;
  if coalesce(jsonb_array_length(p_lines), 0) = 0 then raise exception 'Chưa chọn hàng trả.'; end if;
  for l in select * from jsonb_to_recordset(p_lines) as x(product_id uuid, qty numeric) loop
    if l.qty is null or l.qty <= 0 then raise exception 'Số lượng trả không hợp lệ.'; end if;
    select qty, price into v_sold, v_price from order_lines where order_id = p_order and product_id = l.product_id;
    if not found then raise exception 'Sản phẩm không có trong đơn.'; end if;
    select coalesce(sum(qty), 0) into v_back from order_returns where order_id = p_order and product_id = l.product_id;
    if l.qty > v_sold - v_back then raise exception 'Số lượng trả nhiều hơn số đã mua.'; end if;
    insert into order_returns (order_id, product_id, qty, price, date) values (p_order, l.product_id, l.qty, v_price, p_date);
    update products set stock = stock + l.qty where id = l.product_id;
    v_value := v_value + round(l.qty * v_price);
  end loop;
  v_total := greatest(0, o.total - v_value);
  update orders set total = v_total where id = p_order;
  select coalesce(sum(amount), 0) into v_paid from payments where order_id = p_order;
  if v_paid > v_total then
    insert into payments (order_id, amount, date) values (p_order, v_total - v_paid, p_date);
  end if;
end $$;

-- Trả nợ nhà cung cấp.
create or replace function pay_supplier(p_supplier uuid, p_amount bigint, p_date date) returns void
language plpgsql security definer set search_path = public as $$
declare v_debt bigint;
begin
  if not is_member() then raise exception 'Không có quyền.'; end if;
  perform 1 from suppliers where id = p_supplier for update;
  if not found then raise exception 'Không tìm thấy nhà cung cấp.'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Số tiền không hợp lệ.'; end if;
  select coalesce((select sum(round(qty * cost) - paid) from receipts where supplier_id = p_supplier and status = 'active'), 0)
       - coalesce((select sum(amount) from supplier_payments where supplier_id = p_supplier), 0)
    into v_debt;
  if p_amount > v_debt then raise exception 'Số tiền trả nhiều hơn số đang nợ nhà cung cấp.'; end if;
  insert into supplier_payments (supplier_id, amount, date) values (p_supplier, p_amount, p_date);
end $$;

revoke execute on function receive_stock, cancel_receipt, adjust_stock, create_order, cancel_order, return_items, pay_supplier from public, anon;
grant execute on function receive_stock, cancel_receipt, adjust_stock, create_order, cancel_order, return_items, pay_supplier to authenticated;

commit;

-- Bắt API của Supabase đọc lại cấu trúc bảng ngay.
notify pgrst, 'reload schema';
