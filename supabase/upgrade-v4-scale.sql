-- Kho nhà v4: chạy tốt khi có nhiều khách / đơn. App không tải toàn bộ dữ liệu nữa:
-- danh sách lấy theo trang, tổng tiền / công nợ / lãi tính ngay trên database.
--
-- Chạy SAU upgrade-v2.sql và upgrade-v3-search.sql: Supabase > SQL Editor > dán toàn bộ > Run.
-- Chạy lại cũng không sao. Không thay đổi hay xóa dữ liệu.

begin;

create index if not exists orders_date_idx on orders (date);
create index if not exists orders_no_idx on orders (no);
create index if not exists payments_date_idx on payments (date);
create index if not exists receipts_date_idx on receipts (date, created_at);

-- Tóm tắt từng đơn. Cách tính khớp với src/lib/logic.ts.
-- security_invoker: view chạy với quyền người dùng, vẫn theo RLS.
create or replace view order_summaries with (security_invoker = true) as
select
  o.id, o.no, 'D' || lpad(o.no::text, 3, '0') as code, o.date, o.status, o.customer_id,
  c.name as customer_name, c.phone as customer_phone,
  o.discount, o.shipping, o.total,
  coalesce(l.subtotal, 0)::bigint as subtotal,
  coalesce(r.returned, 0)::bigint as returned,
  coalesce(p.paid, 0)::bigint as paid,
  (case when o.status = 'cancelled' then 0 else greatest(0, o.total - coalesce(p.paid, 0)) end)::bigint as debt,
  (case when o.status = 'cancelled' then 0 else greatest(0, coalesce(l.subtotal, 0) - coalesce(r.returned, 0) - o.discount) end)::bigint as revenue,
  (case when o.status = 'cancelled' then 0 else coalesce(l.cogs, 0) end)::bigint as cogs
from orders o
join customers c on c.id = o.customer_id
left join lateral (
  select sum(round(x.qty * x.price)) as subtotal,
         sum(round((x.qty - coalesce((select sum(rr.qty) from order_returns rr where rr.order_id = o.id and rr.product_id = x.product_id), 0)) * x.cost)) as cogs
  from order_lines x where x.order_id = o.id
) l on true
left join lateral (select sum(round(y.qty * y.price)) as returned from order_returns y where y.order_id = o.id) r on true
left join lateral (select sum(z.amount) as paid from payments z where z.order_id = o.id) p on true;

create or replace view customer_balances with (security_invoker = true) as
select c.id, c.name, c.phone,
  coalesce(s.debt, 0)::bigint as debt, coalesce(s.orders, 0)::integer as orders, s.last_order
from customers c
left join lateral (
  select sum(debt) as debt, count(*) filter (where status = 'active') as orders, max(date) as last_order
  from order_summaries where customer_id = c.id
) s on true;

create or replace view supplier_balances with (security_invoker = true) as
select s.id, s.name, s.phone,
  (coalesce((select sum(round(r.qty * r.cost) - r.paid) from receipts r where r.supplier_id = s.id and r.status = 'active'), 0)
   - coalesce((select sum(p.amount) from supplier_payments p where p.supplier_id = s.id), 0))::bigint as debt
from suppliers s;

grant select on order_summaries, customer_balances, supplier_balances to authenticated;
revoke all on order_summaries, customer_balances, supplier_balances from anon;

-- Danh sách khách có công nợ. p_sort: 'name' | 'debt' | 'recent'. Trả {count, sum (tổng nợ), items}.
create or replace function list_customers(p_q text, p_sort text, p_only_debt boolean, p_offset integer, p_limit integer) returns jsonb
language sql stable set search_path = public as $$
  with f as (
    select b.* from customer_balances b
    where (coalesce(btrim(p_q), '') = ''
           or public.fold(b.name) like public.like_pattern(p_q)
           or (regexp_replace(p_q, '\D', '', 'g') <> '' and b.phone like '%' || regexp_replace(p_q, '\D', '', 'g') || '%'))
      and (not coalesce(p_only_debt, false) or b.debt > 0)
  ),
  page as (
    select f.*, row_number() over (order by
      case when p_sort = 'debt' then f.debt end desc nulls last,
      case when p_sort = 'recent' then f.last_order end desc nulls last,
      f.name, f.id) as rn
    from f
  )
  select jsonb_build_object(
    'count', (select count(*) from f),
    'sum', (select coalesce(sum(debt), 0) from f),
    'items', coalesce((
      select jsonb_agg(to_jsonb(x) - 'rn' order by x.rn) from page x
      where x.rn > greatest(coalesce(p_offset, 0), 0)
        and x.rn <= greatest(coalesce(p_offset, 0), 0) + least(greatest(coalesce(p_limit, 30), 1), 1000)
    ), '[]'::jsonb)
  )
$$;

-- Danh sách đơn có lọc. p_status: 'all' | 'debt' | 'paid' | 'cancelled'. Trả {count, sum (tổng tiền đơn còn hiệu lực), items}.
create or replace function list_orders(p_q text, p_from date, p_to date, p_status text, p_customer uuid, p_offset integer, p_limit integer) returns jsonb
language sql stable set search_path = public as $$
  with f as (
    select s.* from order_summaries s
    where (p_from is null or s.date >= p_from)
      and (p_to is null or s.date <= p_to)
      and (p_customer is null or s.customer_id = p_customer)
      and (coalesce(p_status, 'all') = 'all'
           or (p_status = 'cancelled' and s.status = 'cancelled')
           or (p_status = 'debt' and s.debt > 0)
           or (p_status = 'paid' and s.status = 'active' and s.debt = 0))
      and (coalesce(btrim(p_q), '') = ''
           or public.fold(s.code) like public.like_pattern(p_q)
           or public.fold(s.customer_name) like public.like_pattern(p_q)
           or (regexp_replace(p_q, '\D', '', 'g') <> '' and s.customer_phone like '%' || regexp_replace(p_q, '\D', '', 'g') || '%'))
  ),
  page as (select f.*, row_number() over (order by f.no desc) as rn from f)
  select jsonb_build_object(
    'count', (select count(*) from f),
    'sum', (select coalesce(sum(total) filter (where status = 'active'), 0) from f),
    'items', coalesce((
      select jsonb_agg(to_jsonb(x) - 'rn' order by x.rn) from page x
      where x.rn > greatest(coalesce(p_offset, 0), 0)
        and x.rn <= greatest(coalesce(p_offset, 0), 0) + least(greatest(coalesce(p_limit, 30), 1), 1000)
    ), '[]'::jsonb)
  )
$$;

-- Số liệu trang Tổng quan cho khoảng ngày [p_from, p_to].
create or replace function dashboard(p_from date, p_to date) returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object(
    'revenue', (select coalesce(sum(revenue), 0) from order_summaries where status = 'active' and date between p_from and p_to),
    'cogs', (select coalesce(sum(cogs), 0) from order_summaries where status = 'active' and date between p_from and p_to),
    'orders', (select count(*) from orders where status = 'active' and date between p_from and p_to),
    'collected', (select coalesce(sum(amount), 0) from payments where date between p_from and p_to),
    'customer_debt', (select coalesce(sum(debt), 0) from order_summaries where status = 'active'),
    'supplier_debt', (select coalesce(sum(greatest(debt, 0)), 0) from supplier_balances),
    'stock_value', (select coalesce(sum(round(greatest(stock, 0) * cost)), 0) from products),
    'top', coalesce((
      select jsonb_agg(t order by t.value desc) from (
        select l.product_id, sum(l.q) as qty, sum(round(l.q * l.price)) as value
        from (
          select x.product_id, x.price,
                 x.qty - coalesce((select sum(rr.qty) from order_returns rr where rr.order_id = o.id and rr.product_id = x.product_id), 0) as q
          from orders o join order_lines x on x.order_id = o.id
          where o.status = 'active' and o.date between p_from and p_to
        ) l
        where l.q > 0
        group by l.product_id
        order by value desc
        limit 5
      ) t
    ), '[]'::jsonb)
  )
$$;

revoke execute on function list_customers, list_orders, dashboard from public, anon;
grant execute on function list_customers, list_orders, dashboard to authenticated;

commit;

notify pgrst, 'reload schema';
