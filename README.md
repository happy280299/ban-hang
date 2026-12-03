# Kho nhà

    npm install
    npm run dev          # http://localhost:3000

Chưa có file `.env.local` thì app chạy bằng dữ liệu giả.

## Nối Supabase
1. Tạo project tại supabase.com.
2. SQL Editor: dán toàn bộ `supabase/schema.sql`, bấm Run (chạy một lần).
3. Authentication > Users > Add user: tạo email và mật khẩu, chọn tự xác nhận email.
4. SQL Editor: sửa email trong `supabase/add-member.sql`, bấm Run.
5. Nên tắt đăng ký tài khoản mới (Allow new users to sign up) trong cài đặt Authentication.
6. Sao chép `.env.example` thành `.env.local`, điền Project URL và anon (publishable) key.
   Không dùng service_role / secret key.
7. `npm run dev`, đăng nhập.

## Đưa lên Vercel
Import project, khai báo hai biến trong `.env.local` ở Environment Variables, rồi Deploy.

## Kiểm tra sau khi nối
- Thêm sản phẩm có ảnh.
- Nhập hàng, lên đơn bán nợ, thu một phần, hủy đơn.
- Mở trên điện thoại, xem số tồn và nợ có khớp.

## File chính
- `supabase/schema.sql`: bảng, quyền, quy tắc cộng trừ tồn và công nợ.
- `src/lib/remote.ts`: gọi Supabase.
- `src/lib/logic.ts`: quy tắc cho chế độ dữ liệu giả.
