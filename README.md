# Kho nhà

App quản lý kho và bán hàng cho hộ kinh doanh: sản phẩm, nhập hàng, lên đơn, công nợ khách và nhà cung cấp, báo cáo lãi.

    npm install
    npm run dev          # http://localhost:3000

Chưa có file `.env.local` thì app chạy bằng dữ liệu giả (lưu trong trình duyệt).

## Tính năng
- **Tổng quan**: doanh thu, lãi gộp, tiền đã thu theo ngày/tuần/tháng; hàng bán chạy; hàng sắp hết; tổng nợ.
- **Sản phẩm**: ảnh, đơn vị tính (kg, chai, lọ…), giá bán, giá vốn bình quân, ngưỡng báo sắp hết, ngừng bán / bán lại,
  xóa (chỉ khi chưa có lịch sử), điều chỉnh tồn kho có lý do (kiểm kê, hư hỏng…), xuất Excel.
- **Nhập hàng**: số lượng lẻ, giá nhập (tự tính lại giá vốn), nhà cung cấp và ghi nợ NCC, hủy phiếu nhập.
- **Lên đơn**: số lượng lẻ, giảm giá, phí giao, trả một phần / ghi nợ, mã QR chuyển khoản, xem / in / chia sẻ hóa đơn.
- **Đơn hàng**: lọc theo ngày và trạng thái, khách trả hàng một phần (tự ghi hoàn tiền), hủy đơn, xuất Excel.
- **Khách hàng, Công nợ**: thu nợ (trừ vào đơn cũ nhất trước), mã QR đúng số tiền.
- **Nhà cung cấp**: nợ NCC, ghi trả tiền, lịch sử nhập.
- **Cài đặt**: thông tin cửa hàng in trên hóa đơn, tài khoản ngân hàng cho VietQR, tải bản sao lưu.

## Nối Supabase (cài mới)
1. Tạo project tại supabase.com.
2. SQL Editor: dán toàn bộ `supabase/schema.sql`, bấm Run.
3. SQL Editor: lần lượt dán và Run `supabase/upgrade-v2.sql`, `supabase/upgrade-v3-search.sql`, `supabase/upgrade-v4-scale.sql`.
4. Authentication > Users > Add user: tạo email và mật khẩu, chọn tự xác nhận email.
5. SQL Editor: sửa email trong `supabase/add-member.sql`, bấm Run.
6. Nên tắt đăng ký tài khoản mới (Allow new users to sign up) trong cài đặt Authentication.
7. Sao chép `.env.example` thành `.env.local`, điền Project URL và anon (publishable) key.
   Không dùng service_role / secret key.
8. `npm run dev`, đăng nhập.

## Nâng cấp database đang dùng
Đã cài từ bản cũ thì chạy lần lượt trong SQL Editor (mỗi file một lần, chạy lại cũng không sao):
`supabase/upgrade-v2.sql`, rồi `supabase/upgrade-v3-search.sql` (tìm khách / sản phẩm trên server, không dấu),
rồi `supabase/upgrade-v4-scale.sql` (danh sách theo trang, tổng tiền / công nợ / lãi tính trên database).
Phải chạy SQL trước khi đưa code mới lên Netlify, nếu không app sẽ báo "Database chưa được nâng cấp".
Sản phẩm cũ sẽ có giá vốn 0 và đơn vị kg: mở từng sản phẩm để sửa đơn vị; nhập hàng có giá nhập để có giá vốn đúng
(trang Tổng quan sẽ nhắc khi còn sản phẩm chưa có giá vốn).

## Đưa lên Netlify
1. Netlify > Add new project > Import từ GitHub.
2. Project configuration > Environment variables: thêm `NEXT_PUBLIC_SUPABASE_URL` và `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   (hoặc Import from a .env file với nội dung `.env.local`).
3. Deploys > Trigger deploy > Deploy project without cache.

Biến `NEXT_PUBLIC_*` được gắn vào code lúc build: đổi biến thì phải deploy lại.
Thiếu biến thì bản trên mạng sẽ chạy dữ liệu giả.

## Kiểm tra sau khi nối
- Thêm sản phẩm có ảnh, đơn vị, ngưỡng sắp hết.
- Nhập hàng có giá nhập và nhà cung cấp (ghi nợ), rồi trả nợ NCC.
- Lên đơn có số lẻ, giảm giá, phí giao, bán nợ; xem hóa đơn; khách trả bớt hàng; thu nợ; hủy đơn.
- Mở trên điện thoại, xem số tồn, nợ và lãi ở Tổng quan có khớp.

## Lưu ý
- Mã QR chuyển khoản lấy ảnh từ dịch vụ img.vietqr.io (gửi số tài khoản, số tiền, nội dung chuyển khoản).
- Bản sao lưu JSON dùng để cất giữ / đối chiếu; app chưa có chức năng nhập lại bản sao lưu vào Supabase.

## File chính
- `supabase/schema.sql`, `supabase/upgrade-v2.sql`: bảng, quyền, quy tắc cộng trừ tồn, giá vốn, công nợ.
- `src/lib/logic.ts`: cách tính tổng đơn, lãi, công nợ (dùng chung) và quy tắc cho chế độ dữ liệu giả.
- `src/lib/remote.ts`: gọi Supabase. Lúc mở app chỉ tải sản phẩm, NCC, cài đặt; khách, đơn, thanh toán lấy theo trang.
- `src/lib/api.ts`: các truy vấn theo trang (bản Supabase và bản dữ liệu giả cho cùng kết quả).
- `src/lib/query.ts`: `useQuery` / `usePaged` (nút "Xem thêm"), tự tải lại sau mỗi lần lưu.
- `src/lib/search.ts`: ô tìm khách / sản phẩm: tối đa 20 dòng, gọi API tìm khi gõ.
- `src/lib/actions.ts`: danh sách thao tác và phần dữ liệu mỗi thao tác làm thay đổi.
