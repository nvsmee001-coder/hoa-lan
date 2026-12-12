# Triển khai shop ở dathoa.smee.vn

**Hướng dẫn chính: [TRIEN-KHAI-HAI-DOMAIN.md](../TRIEN-KHAI-HAI-DOMAIN.md).**

Chạy từ gốc repo `/home/admin1/apps/hoa-lan`, dùng Compose và `.env` **ở gốc**. Không tạo database hay Compose riêng trong thư mục shop.

| Ứng dụng | Domain | Cổng |
| --- | --- | --- |
| Nội bộ | `hoalan.smee.vn` | `127.0.0.1:3102` |
| Shop | `dathoa.smee.vn` | `127.0.0.1:3202` |

Hai app dùng chung PostgreSQL 16 và bảng sản phẩm/giá/thông số/quy tắc chậu–đế. Báo giá nội bộ, đơn khách và mật khẩu từng app tách bảng trong cùng database. Nhập JSON từ VPS một lần; không nhập lại khi cập nhật hoặc sửa snapshot cũ.

Sau khi điền `.env` gốc đúng mật khẩu, UID/GID và thư mục JSON cũ:

```bash
cd "$HOME/apps/hoa-lan"
bash deploy/start-common-stack.sh
bash deploy/configure-dathoa-http.sh
sudo certbot --nginx -d dathoa.smee.vn --redirect
```

Nginx chỉ cấu hình lần đầu khi chưa có vhost `dathoa`. Cập nhật bình thường chỉ backup, `git pull` và chạy `start-common-stack.sh`. Giữ nguyên vhost/chứng chỉ `hoalan-app` đang proxy cổng 3102; không sửa `landalat` hoặc project khác.

Kiểm tra hai API/domain, đồng bộ giá hai chiều, mật khẩu/báo giá cũ và nhật ký trước khi xác nhận hoàn tất. Mật khẩu admin shop khởi tạo từ `.env` (ít nhất 4 ký tự); mật khẩu nội bộ nhập nguyên từ JSON cũ. Không cần SMTP hoặc cổng thanh toán.

Sau chuyển đổi, backup **PostgreSQL chung** bằng `pg_dump`, giữ `.env` và volume. Không dùng `down -v` hoặc reset database để sửa cấu hình. Chi tiết kiểm tra/rollback ở hướng dẫn gốc. Quản trị: [ADMIN.md](ADMIN.md).
