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

## Cập nhật luồng đặt nhanh và tư vấn (migration 7)

Khi hai domain đã proxy đúng, chỉ cần `git pull --ff-only origin main && bash deploy/start-pm2.sh`. Không chạy lại Certbot, không đổi database/volume/PM2 dự án khác. Migration 7 thêm `orders.request_kind`, `brief`, `proposal` và `customer_media`, giữ dữ liệu cũ và mật khẩu.

Ảnh khách gửi là tính năng mới; ảnh danh mục vẫn dùng link. PM2 đặt `SHOP_MEDIA_DIR` cho riêng shop là `$HOME/.local/share/hoa-lan-shop/media` (VPS hiện tại `/home/admin1/.local/share/hoa-lan-shop/media`). Thư mục được tạo khi upload đầu tiên, thuộc user chạy app, ngoài repo, không bị `npm ci/build` thay thế. Không chuyển vào `public/`, `.next/` hoặc thư mục container tạm. API phục vụ ảnh theo mã ngẫu nhiên; không cần thêm location/alias Nginx. Client tối ưu mỗi ảnh dưới 750 KB, tương thích giới hạn body Nginx 1 MB thông thường; API giới hạn body multipart 900 KB và ảnh 800 KB.

Bộ cài backup PostgreSQL và, nếu tồn tại, tạo `customer-media.tar.gz` trong cùng folder backup trước khi cập nhật. Backup định kỳ hoặc chuyển máy phải giữ **cả database và thư mục ảnh**, cùng giá trị `SHOP_MEDIA_DIR`. Không xóa ảnh đã gửi để sửa lỗi đơn. Không tự hạ code về phiên bản không hiểu `consultation`/giá `null` sau khi đã nhận yêu cầu loại mới; đối chiếu dữ liệu và backup trước.

Kiểm tra sau triển khai: chọn mẫu → Chọn mẫu này → gửi tên/điện thoại với thông tin giao để sau; gửi ảnh kèm ghi chú và chậu riêng → admin lọc loại tư vấn → xem ảnh → ghi phương án → chốt và xem lại link theo dõi. Trong admin điền điện thoại/Zalo/giờ tư vấn thực tế; code không tự bịa thông tin liên hệ.

Kho ảnh của riêng shop mặc định tối đa 1024 MB để giới hạn phần đĩa dự án sử dụng. Khi đầy, web vẫn nhận link/ý tưởng và hướng khách liên hệ; không tự xóa ảnh đã gửi. Có thể đặt `SHOP_MEDIA_LIMIT_MB` trong `.env` gốc rồi chạy bộ cài nếu đã xem xét dung lượng VPS; số cho phép 1–102400 MB. Giới hạn được kiểm tra cùng transaction/khóa chung để nhiều lượt tải không vượt mức do chạy đồng thời.
