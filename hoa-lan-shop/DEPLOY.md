# Triển khai shop ở dathoa.smee.vn

Đọc [hướng dẫn chính](../TRIEN-KHAI-HAI-DOMAIN.md) trước khi thao tác.

Hai app chạy **PM2 bằng admin1** từ cùng repo. Compose ở gốc chỉ chạy PostgreSQL 16 hiện có, volume hoa-lan-shop_shop_pgdata; không tạo database/Compose riêng trong thư mục shop.

| App | PM2 | Địa chỉ |
| --- | --- | --- |
| Nội bộ hoalan.smee.vn | hoa-lan-internal | 127.0.0.1:3102 |
| Shop dathoa.smee.vn | hoa-lan-shop | 127.0.0.1:3202 |
| PostgreSQL chung | Docker database | 127.0.0.1:55436 |

Giữ .env gốc và mật khẩu database đang có. Không dùng sudo pm2. Chạy:

```bash
cd "$HOME/apps/hoa-lan"
git pull --ff-only origin main &&
bash deploy/start-pm2.sh &&
bash deploy/configure-dathoa-http.sh
```

Helper Nginx sửa riêng TLS server dathoa trong default, giữ chứng chỉ Certbot đã cấp và các domain khác. Không chạy lại Certbot ở VPS này. Giữ hoalan-app proxy 3102.

Bộ cài backup trước, nhập JSON nội bộ một lần, giữ tên/mã/giá/hash mật khẩu/báo giá, rồi dùng PostgreSQL chung. Cập nhật sau có thời gian tạm dừng riêng hai app trong lúc cài/build; không tác động PM2 dự án khác. Chi tiết guard, log, backup, kiểm tra và phục hồi nằm trong hướng dẫn chính.

Cập nhật gom admin vẫn dùng cùng bộ cài, không cần sửa Nginx lần nữa. Migration 6 có backup, giữ bản mẫu xung đột để đối chiếu, không nhập lại JSON. Đăng nhập duy nhất tại dathoa bằng mật khẩu admin shop hiện có; mật khẩu nội bộ cũ không còn đăng nhập được. Chi tiết quản trị: [ADMIN.md](ADMIN.md).
