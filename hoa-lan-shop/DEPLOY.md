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

Ảnh khách gửi có từ migration 7; migration 8 thêm tải ảnh danh mục, vẫn giữ lựa chọn dán link. PM2 đặt `SHOP_MEDIA_DIR` cho riêng shop là `$HOME/.local/share/hoa-lan-shop/media` (VPS hiện tại `/home/admin1/.local/share/hoa-lan-shop/media`). Thư mục được tạo khi upload đầu tiên, thuộc user chạy app, ngoài repo, không bị `npm ci/build` thay thế. Không chuyển vào `public/`, `.next/` hoặc thư mục container tạm. API phục vụ ảnh theo mã ngẫu nhiên; không cần thêm location/alias Nginx. Client tối ưu mỗi ảnh dưới 400 KB, tương thích giới hạn body Nginx 1 MB thông thường; API giới hạn body multipart khách 900 KB, admin 450 KB và từng ảnh 400 KB.

Bộ cài backup PostgreSQL và, nếu tồn tại, tạo `customer-media.tar.gz` trong cùng folder backup trước khi cập nhật. Backup định kỳ hoặc chuyển máy phải giữ **cả database và thư mục ảnh**, cùng giá trị `SHOP_MEDIA_DIR`. Không xóa ảnh đã gửi để sửa lỗi đơn. Không tự hạ code về phiên bản không hiểu `consultation`/giá `null` sau khi đã nhận yêu cầu loại mới; đối chiếu dữ liệu và backup trước.

Kiểm tra sau triển khai: chọn mẫu → Chọn mẫu này → gửi tên/điện thoại với thông tin giao để sau; gửi ảnh kèm ghi chú và chậu riêng → admin lọc loại tư vấn → xem ảnh → ghi phương án → chốt và xem lại link theo dõi. Trong admin điền điện thoại/Zalo/giờ tư vấn thực tế; code không tự bịa thông tin liên hệ.

Kho ảnh của riêng shop mặc định tối đa 512 MB để giới hạn phần đĩa dự án sử dụng. Khi đầy, web vẫn nhận link/ý tưởng và hướng khách liên hệ; chỉ dọn ảnh theo chính sách migration 8 bên dưới. Có thể đặt `SHOP_MEDIA_LIMIT_MB` trong `.env` gốc rồi chạy bộ cài nếu đã xem xét dung lượng VPS; số cho phép 1–102400 MB. Giới hạn được kiểm tra cùng transaction/khóa chung để nhiều lượt tải không vượt mức do chạy đồng thời.

## Migration 8: ảnh admin, dung lượng và dọn định kỳ

Migration 8 thêm bảng `catalog_media` và index tiến trình đơn; vẫn dùng PostgreSQL/volume hiện tại. Admin tải ảnh sản phẩm/mẫu qua API có phiên đăng nhập, tối ưu dưới 400 KB/ảnh. Đường dẫn lưu trong danh mục là `/api/catalog-media/<mã-ngẫu-nhiên>`; Next phục vụ ảnh, bản nội bộ ghép với `SHOP_ORIGIN` để đọc đúng từ shop. Không thêm alias Nginx, dịch vụ ảnh hoặc database khác.

File admin nằm trong `SHOP_MEDIA_DIR/catalog`, ảnh khách giữ ở `SHOP_MEDIA_DIR` như trước; bản backup cả thư mục tự bao gồm hai loại. Từ bản này mặc định tổng `SHOP_MEDIA_LIMIT_MB=512`, `CATALOG_MEDIA_LIMIT_MB=256`, `CUSTOMER_MEDIA_LIMIT_MB=256` (MB). Nếu `.env` đã khai báo riêng thì giữ giá trị đó; từng kho và tổng đều được kiểm tra. Ảnh đã có không bị nén lại hay xóa để ép xuống quota; khi vượt giới hạn chỉ ngừng nhận ảnh mới, vẫn dán link được.

Mỗi tiến trình shop lên lịch dọn sau lượt API khởi động đầu tiên khoảng một phút, rồi mỗi 24 giờ, không tạo thêm PM2/systemd. Ảnh khách chưa gửi: 24 giờ; đơn hoàn tất: 90 ngày; đơn hủy: 30 ngày; đơn đang xử lý: giữ. Giữ đơn, lịch sử và chú thích ngay cả khi ảnh hết hạn. Danh mục: chỉ dọn ảnh không còn được sản phẩm/mẫu/cẩm nang hoặc snapshot đơn/báo giá tham chiếu, có đệm 30 ngày; mỗi lượt dọn tối đa 500 ảnh mỗi kho.

Theo chấp thuận của chủ dự án, sau triển khai thành công bộ cài giữ **hai backup triển khai đã xác minh mới nhất** và giữ bản có `legacy-json.tar.gz` ban đầu. Chỉ thư mục đúng mẫu timestamp bên trong `$HOME/backups/hoa-lan-common`, có `deployment-complete.json` của hoa-lan và `database.dump` mới được xoay vòng. Backup cũ chưa có marker, backup lỗi và thư mục lạ được giữ để đối chiếu; không xóa thư mục/symlink ngoài phạm vi này. Không có lệnh prune Docker hoặc PM2 dự án khác.

## Migration 9: nạp hàng loạt và danh mục chưa đủ thông tin

Cập nhật bằng cùng bộ cài PM2. Migration 9 chỉ thêm `catalog_imports` để thử lại đợt nạp không tạo trùng; không cập nhật đè sản phẩm, mẫu hoặc đơn cũ. Sản phẩm mới có thể lưu `price: null` và tên trống; đây là dữ liệu nháp hợp lệ, không phải giá 0. Không dùng code cũ không hiểu nháp để ghi lại danh mục sau khi đã nạp ảnh.

Quy tắc dữ liệu tối thiểu dùng chung ở `lib/shared/catalog-readiness.cjs`; cả API shop và adapter PostgreSQL của bản nội bộ đều chặn nháp khỏi luồng bán/tính giá. Bổ sung đủ thông tin sẽ tự hiện nếu công tắc đang bật, công tắc tắt vẫn được giữ. Xem [ADMIN.md](ADMIN.md) để biết từng trường bắt buộc.

Nạp file dùng kho ảnh, tối ưu và quota hiện tại; nạp link không tải bản sao về VPS. Ảnh gắn vào sản phẩm/mẫu chưa hoàn thiện được giữ theo tham chiếu danh mục. API nạp metadata yêu cầu đăng nhập, tối đa 50 mục/lượt, có khóa transaction, mã chống tạo trùng và lịch sử từng mục. Không thêm dịch vụ, port, volume, Nginx hoặc tài khoản mới.

## Cập nhật nhiều quy cách bán và hướng dẫn chọn

Dùng cùng bộ cài PM2 cho cả hai app. Các trường mới nằm trong JSONB sản phẩm/settings, không đổi schema, không thêm database/volume/port. Mục cũ mặc định giá vốn cộng tỷ lệ và giữ đơn vị, giá, bước nhập hiện có; không có cập nhật hàng loạt suy diễn giá hay số cành.

Thành phần mới có `pricingMode` (cost/fixed), `salePrice`, `quantityStep`, `branchesPerUnit`, `packageLabor`, `selectionGuide`; settings có `selectionGuides`. `lib/shared/product-selling.cjs` dùng chung cho công thức, bước số lượng và công cắm ở hai app. Các đường dẫn script `product-selling.js` và `selection-guidance.js` được Node phục vụ từ repo, không thêm alias Nginx. Snapshot đơn/báo giá cũ không bị sửa.

Giá bán cố định có thể thiếu giá vốn; không hạ code về bản không hiểu `pricingMode: fixed`/`price: null` để ghi lại danh mục. Backup trước cập nhật như thường lệ. Kiểm tra sau cập nhật: combo cố định 300k không thành 390k khi tỷ lệ 30%; hàng kg nhập 0,5; số lượng sai bước bị chặn; sale và khách cùng tổng tiền; Excel có giá bán thực tế; sửa hướng dẫn rồi xem ở hai trang. Cách thiết lập và công trọn gói cho hoa chưa rõ số cành nằm trong [ADMIN.md](ADMIN.md).
