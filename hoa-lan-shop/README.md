# Hoa Lan Shop — bản khách hàng

Trang đặt chậu bằng Next.js + TypeScript ở `dathoa.smee.vn`: khách chọn mẫu hoặc tự thiết kế, xem giá dự kiến và gửi yêu cầu. Landing hiện có chỉ cần liên kết sang đây. Production dùng **PostgreSQL chung với bản nội bộ `hoalan.smee.vn`**; một admin chung tại `/quan-tri`, danh mục/giá/thông số/mẫu chung và dữ liệu nghiệp vụ tách bảng.

Mẫu có thể có **giá bán trọn mẫu** riêng trong admin. Khách chỉnh mẫu sẽ giữ giá mẫu và cộng/trừ phần chênh lệch đầy đủ của cấu hình (gồm công và đế); đổi ngang giá giữ tổng tiền. Mẫu chưa nhập giá riêng tiếp tục tính theo thành phần. Admin có ảnh mẫu trong danh sách/khung xem lớn, xem trước link và giới hạn tùy chỉnh theo từng mẫu. Hướng dẫn chi tiết: [ADMIN.md](ADMIN.md).

Migration 6 gom mẫu sale vào `recipes`, giữ hướng dẫn nội bộ và bản xung đột nếu có; có backup và chỉ chạy một lần sau khi nhập JSON. Cẩm nang vẫn dùng `internal_documents/guides.json`. Nút Admin của hoalan chuyển sang dathoa; đăng nhập và thao tác admin cũ trả 410 khi đã gom. Dùng mật khẩu admin hiện tại của dathoa. Chi tiết: [ADMIN.md](ADMIN.md).

## Chạy tại máy phát triển

Yêu cầu Node.js 22 hoặc 24 LTS.

```bash
npm ci
npm run dev
```

Mở **http://127.0.0.1:3202**. Trang admin: **/quan-tri**.

Máy không có `DATABASE_URL` dùng **PGlite**, một bản PostgreSQL nhúng, lưu ở `.local/database`. Mật khẩu admin khởi tạo cho chế độ phát triển là **1111**, đổi được trong admin. Đây không phải JSON/localStorage và cũng không phải cấu hình database production.

Nếu đã khai báo `DATABASE_URL`, app dùng PostgreSQL qua driver `pg`. Mật khẩu khởi tạo chỉ được đọc ở migration đầu tiên; sửa biến môi trường không ghi đè mật khẩu đã có trong database.

## Luồng đã xây

- Trang gốc là màn hình hai lựa chọn: chọn mẫu hoặc tự thiết kế, có ảnh trang trí và chuyển động nhẹ. Đây là lối vào phần đặt hàng từ website chính.
- Lọc mẫu theo giá nhập tay/khoảng giá, dịp sử dụng, vị trí đặt, màu; sắp xếp theo giá.
- Danh mục xuất phát từ 17 sản phẩm của bản nội bộ. Hoa bán theo **cành**; giá cũ theo cây giữ để đối chiếu, không tự chia giá hoặc suy diễn sức chứa chậu. Giá hiện lưu được dùng trực tiếp; admin sửa và lưu, không có ô xác nhận giá/công/mẫu.
- Đơn tính giá tự động cần một chậu và ít nhất một cành hoa; chọn chậu khác thay chậu cũ. Khách chọn dở hoặc có đồ riêng có thể gửi yêu cầu tư vấn, chưa cần đủ thành phần và chưa có tổng giá.
- Ảnh thành phần vuông lớn, bấm xem ảnh chi tiết. Bảng “Chậu lan của bạn” chia bốn tab Chậu & đế / Hoa / Lũa / Cây lá phụ & decor. Công được gộp trong tổng giá hoàn thiện; khách không chọn công hay thấy thông số định giá nội bộ.
- Chậu có thể bắt buộc đi kèm một đế do admin cấu hình. Đế tự thêm đúng một lần, không cho khách bỏ/thay riêng. Giá đế có thể đã gộp trong chậu hoặc cộng riêng một lần. Đổi chậu sẽ đổi/bỏ đế tương ứng.
- Tự thiết kế không có ảnh xem trước chậu hoàn chỉnh; ảnh từng thành phần dùng để nhận biết.
- Gửi yêu cầu, chống gửi trùng bằng idempotency key, liên kết riêng để theo dõi.
- Yêu cầu lưu email, điện thoại phụ, điện thoại người nhận, cách liên hệ, khung giờ giao và thanh toán mong muốn. Các trường phụ là tùy chọn; chọn liên hệ qua email thì cần email. Đây là thu thập thông tin để sale liên hệ riêng, không gửi mail/tin nhắn hay thu tiền tự động.
- Admin quản lý yêu cầu, giá chốt, phí giao, ghi nhận khách đồng ý, ghi chú riêng/công khai, sản phẩm, mẫu, thông số và mật khẩu.
- Admin có tổng quan, điều hướng riêng và sáu nhóm thành phần rõ ràng; lọc theo tình trạng, loại cây lá/decor và tìm kiếm. Danh sách admin tối đa 6 mục/trang; thống kê yêu cầu đếm toàn bộ database, danh sách xử lý tải 500 yêu cầu gần nhất.
- Mẫu và thành phần phía khách hiển thị tối đa 6 sản phẩm/trang (3 cột × 2 hàng trên desktop đủ rộng). Đổi trang giữ lựa chọn; đổi bộ lọc quay về trang đầu. Phân trang hiển thị trên dữ liệu đã tải; không thêm hay sửa sản phẩm thật để minh họa nhiều trang.
- Lưu snapshot giá/cấu hình và lịch sử xử lý. Đổi bảng giá không đổi yêu cầu cũ.
- Đơn có nhóm đang xử lý/hoàn tất/đã hủy; nút hoàn tất có bước xác nhận, ghi thời điểm đóng đơn và lịch sử cho khách. Thanh toán/cọc là trạng thái admin ghi nhận thủ công.
- Tab lịch sử ghi thêm/xóa/đổi giá/đổi tên/thông số/mẫu/đơn và đổi mật khẩu. Có thời gian, đối tượng, trường trước–sau; không lưu mật khẩu hay token. Xóa khỏi danh mục giữ bản lưu và snapshot đơn cũ.
- API công khai không trả giá vốn/tỷ lệ cộng; ghi chú nội bộ và thông tin liên hệ không được trả về trang tra cứu công khai.

Danh mục khởi tạo lấy nguyên từ `data/catalog.json` và mẫu lấy từ `data/templates.json` của bản nội bộ tại thời điểm chuyển. Bản sao độc lập nằm ở `lib/internal/`; không đọc dữ liệu demo đang chạy. Các mẫu gốc còn là dữ liệu tham khảo chưa được cửa hàng xác nhận. Dữ liệu `img`/`image` gốc giữ nguyên. Khi chưa có ảnh thật, lớp giao diện dùng ảnh minh họa có nhãn để duyệt bố cục; ảnh thật do admin nhập luôn được ưu tiên. Nguồn ảnh và prompt tại [public/images/ILLUSTRATIONS.md](public/images/ILLUSTRATIONS.md). Admin hỗ trợ link ảnh trực tiếp và link Google Drive công khai. Không có upload ảnh.

Danh mục nội bộ chưa có cây decor hoặc đế riêng. Không tự tạo tên, giá hay quan hệ chậu–đế cho hàng chưa được cửa hàng cung cấp. Admin thêm hàng thật vào nhóm **Cây lá phụ & decor** (cây/lá, cỏ, hoa phụ, trúc, chi tiết decor) hoặc **Đế chậu**. Nhóm `tt` cũ gồm vật tư/phủ mặt/phụ kiện quà tặng được lưu trữ, ẩn khỏi danh mục khách và không thể đưa vào báo giá mới; chi phí này nằm trong định mức công hoàn thiện.

**Thiết lập danh mục:** làm theo [ADMIN.md](ADMIN.md), sửa giá/cành và công thực tế, thêm đế/decor đúng hàng và sửa thành phần mẫu. Nhấn lưu là áp dụng; mẫu hiển thị cần cấu hình hợp lệ, không có bước tích xác nhận. Không tự đưa hàng/giá trong bài kiểm thử vào dữ liệu thật.

## Đường link từ landing

- Màn hình hai lựa chọn: `https://dathoa.smee.vn/`
- Chọn mẫu trực tiếp: `https://dathoa.smee.vn/#mau-chau`
- Tự thiết kế trực tiếp: `https://dathoa.smee.vn/#tu-thiet-ke`

Domain shop là `dathoa.smee.vn`; landing chỉ cần thêm liên kết đến trang này. Hai phía chỉ cần liên kết bằng URL.

## Database

Các bảng được tạo bởi migration có phiên bản trong `lib/db.ts`: `products`, `pot_base_rules`, `recipes`, `guides`, `settings`, `admins`, `sessions`, `quotes`, `orders`, `order_items`, `order_events`, `admin_audit`, `migrations`, `catalog_migration_backups`, `internal_documents`, `internal_quotes`, `internal_imports`. Thuộc tính danh mục lưu bằng JSONB trong PostgreSQL; liên kết chậu–đế, yêu cầu/chi tiết/lịch sử/phiên có bảng riêng và ràng buộc quan hệ.

Công thức giữ logic bản nội bộ: cộng vốn thành phần và công, nhân tỷ lệ cộng trên vốn rồi làm tròn lên. Bộ tính hiện tại ở `lib/configuration.ts`; `lib/internal/pricing.cjs` chỉ giữ bản sao gốc để đối chiếu. Công theo tổng số cành dùng `laborPerBranch`; công trọn gói dùng `laborPackage` một lần. Tự thiết kế dùng chế độ mặc định do admin đặt, mẫu dùng chế độ của mẫu. Hoa nhận số cành nguyên; chậu/đế luôn một cái; lũa và decor cho số lẻ nếu đơn vị hàng thực tế cần. Không phát sinh dòng vật tư/phủ mặt/quà tặng riêng.

Migration 2 chuyển danh mục tự đặt ở bản preview về danh mục gốc một lần, lưu bản sao trước chuyển trong `catalog_migration_backups`; giữ nguyên yêu cầu và snapshot đã gửi. Sau migration, restart không ghi đè các sửa đổi của admin.

Migration 3 lưu bản sao danh mục/thông số trước chuyển, đổi hoa sang đơn vị cành **ở trạng thái chờ xác nhận**, giữ nguyên số tiền cũ để admin đối chiếu; công cũ cũng cần xác nhận lại. Mẫu cũ cần rà lại số cành, không tự nhân số cây thành số cành. Các dòng `tt` được bỏ khỏi cấu hình mẫu mới và giữ trong bản lưu. Migration thêm liên kết chậu–đế và `orders.pricing_snapshot` dành riêng cho admin. Yêu cầu đã gửi giữ nguyên đơn vị, cấu hình và giá tại thời điểm gửi. Báo giá chưa gửi bị vô hiệu khi phiên bản danh mục đổi. Không cần reset/xóa database.

Migration 4 thay quy trình chờ xác nhận của migration 3 bằng **lưu trực tiếp**, giữ nguyên mọi số tiền đang có. Các cờ xác nhận cũ chỉ còn để tương thích dữ liệu, không khóa báo giá. Migration sao lưu danh mục/thông số, tăng phiên bản giá, thêm chi tiết nhật ký và thời điểm hoàn tất/thanh toán thủ công; dữ liệu liên hệ mới nằm trong JSONB khách của đơn. Không sửa snapshot đơn cũ. Nhật ký trước migration giữ mô tả cũ; chi tiết trước–sau được ghi từ phiên bản này, không suy diễn lịch sử chưa từng lưu.

Các thao tác ghi gồm transaction, phiên bản bảng giá, khóa chống gửi trùng và kiểm tra phiên bản khi nhân viên sửa cùng một yêu cầu. PostgreSQL production dùng pool riêng. Không trỏ vào database của landing cũ hoặc các dự án khác.

## Triển khai hai domain, PostgreSQL chung

Đọc [hướng dẫn gốc](../TRIEN-KHAI-HAI-DOMAIN.md) và [DEPLOY.md](DEPLOY.md). Hai app chạy **PM2 bằng admin1**; Compose **ở gốc repo** giữ PostgreSQL 16 hiện có, volume `hoa-lan-shop_shop_pgdata`, chỉ bind database ra `127.0.0.1:55436` cho hai app host. Không chạy Compose riêng trong thư mục shop hoặc tạo database khác.

Production yêu cầu `DATABASE_URL` và mật khẩu admin khởi tạo tối thiểu 4 ký tự. Không dùng `ALLOW_LOCAL_DB=1` trên VPS; biến này chỉ dành cho việc chạy bản build bằng database tạm khi kiểm tra tại máy.

## Kiểm tra

```bash
npm test
npm run build
node scripts/browser-check.mjs
```

Lệnh cuối cần Chrome và dùng database/máy chủ tạm riêng. Ảnh kiểm tra trong `artifacts/` được bỏ qua bởi Git. Các kiểm tra không ghi vào dữ liệu demo cũ hoặc dữ liệu đang dùng.

## Phạm vi hiện tại

Đây là luồng **gửi yêu cầu để cửa hàng xác nhận**, không thu tiền tự động và không cam kết giữ hàng khi khách bấm gửi. Nhân viên cập nhật giá, phí giao và ghi nhận khách đồng ý trước khi chuyển sang đã chốt. Chưa có tích hợp thông báo SMS/Zalo/email, quản lý tồn kho định lượng hoặc cổng thanh toán; yêu cầu mới xuất hiện trong admin khi tải danh sách.

Ảnh minh họa không thay đổi tự động theo từng lựa chọn. Giá mẫu dựa trên cấu hình mặc định hợp lệ. Khi hết kết quả lọc, hệ thống không tự nâng ngân sách hay đổi điều kiện của khách.

Migration 5 tạo bảng nội bộ và marker nhập JSON một lần. Hai app dùng chung danh mục và giá; xem hướng dẫn triển khai ở gốc repo.

## Màu hoa, bản chọn và danh sách yêu cầu

Trong admin, vào **Hoa lan → chọn sản phẩm → Màu hoa dùng để lọc** để gắn màu thực tế. Có thể chọn nhiều màu cho một cành phối màu. Màu có cấu trúc lưu trong `products.data.flowerColors`; trường mô tả `color` cũ vẫn giữ. Dữ liệu cũ chỉ được chuẩn hóa từ trường màu đã nhập rõ ràng (ví dụ `trắng`, `TRẮNG, tím`), không suy đoán từ tên hay ảnh. Các mô tả chưa xác định vẫn để chưa phân loại.

Màu của mẫu lấy từ hoa chính trong thành phần hiện tại, bỏ qua màu chậu/decor và ghi chú màu mẫu cũ. Admin xem màu mẫu tự cập nhật khi đổi hoa hoặc sửa màu sản phẩm. Khách chọn nhiều màu có hai cách lọc: **có đủ các màu** (mặc định) hoặc **có ít nhất một màu**. Mẫu chưa gắn màu vẫn hiện khi không lọc màu. Đổi màu trong cấu hình nghĩa là đổi sang sản phẩm hoa khác; nút **Đổi hoa / màu** giữ nguyên số cành và tính lại chênh lệch theo quy tắc giá mẫu.

Yêu cầu đặt chậu và mẫu được công bố phải có đúng một chậu và ít nhất một cành hoa chính. Bản đang tự thiết kế có thể chưa đủ thành phần, nhưng chưa gửi được yêu cầu. Chuyển từ mẫu sang tự thiết kế giữ thành phần đang chọn, bỏ ưu đãi riêng của mẫu và dùng công thức tự thiết kế. **Tạo chậu mới** xóa thành phần sau khi xác nhận.

Bản chọn lưu trong trình duyệt tối đa 7 ngày, gồm mã thành phần/số lượng/mẫu nguồn và bộ lọc; không lưu giá hoặc báo giá để tái sử dụng. F5 tính giá lại từ server. Thông tin liên hệ lưu riêng trong phiên tab, tối đa 24 giờ; không lưu đồng ý liên hệ. Gửi thành công sẽ xóa cả hai bản nháp. Mẫu/sản phẩm đã ngừng bán không tự bị thay bằng sản phẩm khác khi khôi phục.

Danh sách yêu cầu trong admin tìm kiếm/lọc tại database, 6 đơn mỗi trang, truy cập được cả đơn cũ ngoài 500 yêu cầu mới nhất. Đơn hoàn tất chuyển sang nhóm Hoàn tất và vẫn giữ snapshot giá/thành phần lúc gửi. Lọc ngân sách nhanh dùng mốc trên không bao gồm (ví dụ dưới 1 triệu); ô mức tối đa nhập tay bao gồm chính mức giá đó.

Bản sửa này không cần tạo database, đổi volume hoặc cấu hình lại Nginx. Cập nhật bằng bộ cài PM2 ở gốc repo như hướng dẫn triển khai hiện tại.

## Đặt nhanh, gửi ảnh và dùng đồ khách có sẵn

- Từ màn hình đầu chọn mẫu, tự phối hoặc gửi ảnh ý tưởng. Trang chi tiết có ảnh lớn, nút **Chọn mẫu này** đi thẳng đến gửi yêu cầu, và nút tùy chỉnh mở bộ chọn thành phần. Link chi tiết có dạng `/#mau/<mã-mẫu>`.
- Khách đặt nhanh có thể để cửa hàng trao đổi ngày/địa chỉ giao sau. Server vẫn kiểm tra cấu hình, phiên bản giá và chống gửi trùng. Sale phải bổ sung thông tin giao hàng khi chốt đơn.
- `/#gui-y-tuong` nhận ảnh, link, ghi chú, điểm muốn giữ/có thể linh hoạt, ngân sách, đồ khách có sẵn và các thành phần đang cân nhắc. Chỉ cần tên và điện thoại liên hệ; chưa cần chọn chậu/hoa để gửi.
- Yêu cầu tư vấn lưu cùng bảng `orders`, `request_kind='consultation'`, `snapshot.total=null`, `brief` giữ ý tưởng gốc và `proposal` giữ phương án sale trao đổi. Không giả giá 0, không tự áp dụng/trừ ưu đãi mẫu khi dùng đồ khách cung cấp. Giá hoàn thiện do sale báo và chốt sau kiểm tra.
- Đồ khách cung cấp không biến thành SKU miễn phí trong danh mục. Chậu riêng thay lựa chọn chậu cửa hàng; hoa/lũa/decor có thể dùng kết hợp. Nếu khách cung cấp toàn bộ thành phần vẫn nhận được yêu cầu làm hoàn thiện. Chỉ chốt sau khi có phương án, thông tin giao, giá, ghi nhận khách đồng ý và tình trạng đồ có sẵn phù hợp.
- Admin lọc **Loại yêu cầu**, xem ảnh/ghi chú, sửa phương án, chốt giá và cập nhật tiến trình như đơn cũ. Phương án hiển thị trên link theo dõi; vốn/công/tỷ lệ và ghi chú nội bộ vẫn riêng.
- Admin **Giá hoàn thiện** có điện thoại, số Zalo và giờ tư vấn. Nút liên hệ xuất hiện ở đầu luồng, trang mẫu, bảng lựa chọn, form và trang theo dõi; trang theo dõi có nút sao chép mã. Đây là liên kết gọi/Zalo, không tự gửi tin.

Migration 7 thêm các trường yêu cầu và bảng `customer_media` vào PostgreSQL hiện có, không đổi sản phẩm, mẫu, đơn cũ hoặc mật khẩu. Bản hiện tại (migration 8) hỗ trợ link và tải ảnh danh mục. Trình duyệt tối ưu JPEG dưới 400 KB/ảnh, khách gửi tối đa 5 ảnh/yêu cầu; API chặn trên 400 KB và chỉ phục vụ JPEG/PNG/WebP. File lưu ngoài Git/Next public qua `SHOP_MEDIA_DIR`; PM2 tự đặt `/home/admin1/.local/share/hoa-lan-shop/media` theo home của user. DB giữ mã ảnh, loại/dung lượng, quyền gắn vào yêu cầu, không lưu file nhị phân.

Ảnh có URL mã ngẫu nhiên dài, không có API liệt kê công khai, không tự vào thư viện mẫu. Ai được chia sẻ link ảnh hoặc link theo dõi có thể xem ảnh. Upload khách chưa gửi hết hạn sau 24 giờ; ảnh đơn đang xử lý được giữ, đơn hoàn tất giữ thêm 90 ngày và đơn hủy 30 ngày. Dọn định kỳ không xóa đơn hoặc ghi chú. Bản nháp tư vấn và ghi chú lưu riêng trong session tab tối đa 24 giờ. Bộ cài backup database và thư mục ảnh nếu đã có. Xem [DEPLOY.md](DEPLOY.md) trước khi cập nhật/chuyển VPS.

Các nhóm đồ có sẵn được giữ cùng bản chọn 7 ngày; khi chi tiết phiên hết hạn, hệ thống giữ nhóm và nhắc bổ sung lại mô tả/ảnh, tiếp tục chờ tư vấn. Không tự chuyển sang tính giá tự động bằng cách bỏ phần đồ khách đã có.

## Ảnh danh mục chung và chi tiết yêu cầu

Migration 8 thêm kho `catalog_media`, tách khỏi ảnh khách, mặc định 256 MB mỗi kho và 512 MB tổng. Admin sản phẩm/mẫu nhận tải lên (JPEG tối ưu <400 KB) hoặc link; API upload yêu cầu đăng nhập. Ảnh được ghi thành URL trong JSONB danh mục nên ba giao diện dùng cùng nguồn. Module `lib/shared/images.cjs` chuẩn hóa URL/Drive/đường dẫn ảnh của app; bỏ ảnh tự minh họa theo mã SKU/mẫu khi chưa có ảnh thật. Bản nội bộ dùng cùng tông xanh và khung ảnh hiển thị đủ, giữ chức năng tính giá hiện có.

Báo giá/đơn mới lưu ảnh thành phần và ảnh mẫu trong snapshot; chỉnh ảnh sau này không đổi bản đã gửi. Đơn cũ có thể khôi phục ảnh đã ghi trong snapshot định giá; admin có thể xem thêm ảnh hiện tại khi snapshot thiếu, với nhãn rõ. Giá vốn và hướng dẫn nội bộ không được trả theo API khách.

Chi tiết admin chia ba tab: thông tin khách; sản phẩm/ảnh/ý tưởng; tiến trình/báo giá/thanh toán/lịch sử. Chuyển tab giữ bản đang sửa, validation mở đúng tab khi có lỗi. Kho ảnh có dọn định kỳ và backup theo [DEPLOY.md](DEPLOY.md).

## Danh mục bổ sung dần (migration 9)

Admin nạp tối đa 50 file/link mỗi đợt, mỗi ảnh tạo ngay một thành phần hoặc mẫu có mã riêng. Tên và giá có thể chưa nhập (`price: null` khác với giá 0). Bản nháp được giữ trong PostgreSQL, có nhãn thiếu trường bắt buộc, bộ lọc và bộ đếm tổng quan. Đủ thông tin và bật công tắc thì hiện ngay; chủ động tắt thì tiếp tục giữ ẩn sau các lần sửa. Ảnh gắn vào bản nháp vẫn được giữ theo tham chiếu danh mục.

Điều kiện tối thiểu dùng chung ở `lib/shared/catalog-readiness.cjs`; shop và adapter nội bộ cùng loại nháp khỏi chọn/tính tiền. API `admin/catalog/import` yêu cầu đăng nhập, có transaction và mã chống tạo trùng, ghi lịch sử từng mục. Migration 9 thêm `catalog_imports`, không cập nhật đè danh mục/đơn cũ. Chi tiết trường bắt buộc và thao tác ở [ADMIN.md](ADMIN.md).

## Cách bán theo quy cách

Mỗi quy cách là một mục riêng có đơn vị, bước số lượng và cách tính giá. Giá vốn cộng tỷ lệ giữ hành vi cũ; giá bán cố định không bị cộng tỷ lệ lần nữa. Kg/đơn vị riêng hỗ trợ phần lẻ theo bước admin đặt. Hoa theo cây/bó cần số cành mỗi đơn vị hoặc chọn công trọn gói; không tự suy diễn quy đổi kg/cây thành cành. Giá vốn của mục bán cố định là tùy chọn, thiếu vốn không báo lãi.

Module `lib/shared/product-selling.cjs` dùng chung cho shop và nội bộ; đơn/báo giá cũ giữ snapshot. Hướng dẫn theo nhóm và sản phẩm sửa trong admin. Các trường mới nằm trong JSONB hiện có, không thêm schema/dịch vụ. Chi tiết cấu hình, ví dụ combo và xuất Excel ở [ADMIN.md](ADMIN.md).
