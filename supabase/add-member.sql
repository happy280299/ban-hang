-- Chạy sau khi đã tạo người dùng trong Authentication > Users. Đổi email cho đúng.
insert into members (user_id) select id from auth.users where email = 'email-cua-ban@example.com';
