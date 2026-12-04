-- Kho nhà v3: tìm khách hàng / sản phẩm trên server, không phân biệt dấu ("nguyen" ra "Nguyễn"),
-- mỗi lần trả tối đa vài chục dòng. Có index để vẫn nhanh khi có hàng chục nghìn khách.
--
-- Chạy SAU upgrade-v2.sql: Supabase > SQL Editor > dán toàn bộ file này > Run. Chạy lại cũng không sao.

begin;

create extension if not exists unaccent with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- unaccent không được đánh dấu immutable nên không dùng trực tiếp trong index; bọc lại để dùng được.
create or replace function public.fold(t text) returns text
language sql immutable parallel safe set search_path = public, extensions as $$
  select lower(extensions.unaccent('extensions.unaccent'::regdictionary, replace(replace(coalesce(t, ''), 'đ', 'd'), 'Đ', 'D')))
$$;

create index if not exists customers_name_fold_idx on customers using gin (public.fold(name) extensions.gin_trgm_ops);
create index if not exists customers_phone_idx on customers using gin (phone extensions.gin_trgm_ops);
create index if not exists products_text_fold_idx on products using gin (public.fold(name || ' ' || sku) extensions.gin_trgm_ops);

-- Chuỗi tìm kiếm: bỏ dấu, thoát ký tự đặc biệt của LIKE.
create or replace function public.like_pattern(q text) returns text
language sql immutable as $$
  select '%' || replace(replace(replace(public.fold(btrim(q)), '\', '\\'), '%', '\%'), '_', '\_') || '%'
$$;

-- Tìm khách theo tên (không dấu) hoặc một phần số điện thoại. Chạy với quyền người dùng nên vẫn theo RLS.
create or replace function search_customers(p_q text, p_limit integer default 21) returns setof customers
language sql stable set search_path = public as $$
  select c.* from customers c
  where public.fold(c.name) like public.like_pattern(p_q)
     or (regexp_replace(p_q, '\D', '', 'g') <> '' and c.phone like '%' || regexp_replace(p_q, '\D', '', 'g') || '%')
  order by (public.fold(c.name) like public.fold(btrim(p_q)) || '%') desc, c.name
  limit least(greatest(coalesce(p_limit, 21), 1), 100)
$$;

-- Tìm sản phẩm theo tên hoặc SKU (không dấu). p_active_only: chỉ hàng đang bán.
create or replace function search_products(p_q text, p_active_only boolean default true, p_limit integer default 21) returns setof products
language sql stable set search_path = public as $$
  select p.* from products p
  where (not coalesce(p_active_only, true) or p.active)
    and public.fold(p.name || ' ' || p.sku) like public.like_pattern(p_q)
  order by (public.fold(p.sku) = public.fold(btrim(p_q))) desc, (public.fold(p.name) like public.fold(btrim(p_q)) || '%') desc, p.name
  limit least(greatest(coalesce(p_limit, 21), 1), 100)
$$;

revoke execute on function search_customers, search_products from public, anon;
grant execute on function search_customers, search_products, public.fold, public.like_pattern to authenticated;

commit;

notify pgrst, 'reload schema';
