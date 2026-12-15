# Triển khai hai domain bằng PM2, chung PostgreSQL

Tài liệu chính cho người vận hành hoặc AI tiếp nhận. Thao tác từ gốc repo `/home/admin1/apps/hoa-lan`, bằng **admin1**. Chỉ dùng sudo khi bộ cài cần Docker, Nginx hoặc cấu hình khởi động máy.

| Domain / dịch vụ | Mã nguồn | Quản lý | Địa chỉ trên VPS |
| --- | --- | --- | --- |
| hoalan.smee.vn — sale nội bộ | server.js ở gốc | PM2: hoa-lan-internal | 127.0.0.1:3102 |
| dathoa.smee.vn — khách đặt chậu | hoa-lan-shop/ | PM2: hoa-lan-shop | 127.0.0.1:3202 |
| PostgreSQL 16 | Compose gốc, service database | Docker: hoa-lan-shop-database-1 | 127.0.0.1:55436 → 5432 |

Hai app cùng namespace PM2 `hoa-lan`, mỗi app **một tiến trình fork**, không watch. Dùng daemon hiện có `/home/admin1/.pm2`; không dùng sudo pm2 hoặc PM2 của root/admin2/kiensmee.

Giữ project Compose **hoa-lan-shop**, database/user **hoa_lan_shop**, volume **hoa-lan-shop_shop_pgdata** và mật khẩu database đã tạo. Thêm cổng database trên **loopback**, không mở ra Internet. Các service app/internal trong Compose thuộc profile lịch sử `legacy-containers`; production mặc định chỉ dùng Compose cho database.

## Thông tin VPS đã đối chiếu ngày 12/12/2026

- Node 22.23.2, npm 10.9.8, PM2 7.0.1; binary /usr/bin/node và /usr/bin/pm2.
- admin1 UID/GID 1000:1000; đang có noxh-backend, noxh-frontend, smee-map, thiep-cuoi. Không thay cấu hình/dừng/restart các app đó.
- Cổng 55436 chưa có dịch vụ. 3102 là Node nội bộ chạy nohup, PID ghi ở ~/.local/state/hoa-lan/server.pid; 3202 là container shop của chính project này.
- Database đã tồn tại, chưa nhập JSON, có 0 đơn và 0 nhật ký.
- hoalan đã có vhost hoalan-app và chứng chỉ đúng domain; giữ nguyên.
- dathoa đã có chứng chỉ /etc/letsencrypt/live/dathoa.smee.vn/ và server riêng trong sites-enabled/default, nhưng location / còn phục vụ trang tĩnh Nginx.

Không dùng database của landing page `smee-hoa-lan-landing-db-1` hoặc database dự án khác. Không sửa `landalat`, file `hoalan-smee` cũ hoặc default server chung để chữa lỗi domain này.

## 1. Cập nhật code, giữ .env hiện có

```bash
cd "$HOME/apps/hoa-lan"
git status --short
git pull --ff-only origin main
```

Nếu có code sửa chưa commit, đối chiếu trước; không reset --hard/clean. .env và dữ liệu không nằm trong Git.

**VPS này đã có .env đúng database: giữ nguyên file đó**, không tạo mật khẩu mới. Bộ cài mặc định DATABASE_PORT=55436 nếu .env cũ chưa có biến này. Chỉ đối chiếu các giá trị sau khi cần:

```dotenv
INTERNAL_PORT=3102
SHOP_PORT=3202
DATABASE_PORT=55436
DB_PASSWORD=<giữ nguyên mật khẩu database hiện có>
ADMIN_INITIAL_PASSWORD=1111
APP_UID=1000
APP_GID=1000
LEGACY_DATA_DIR=/home/admin1/.local/share/hoa-lan
```

Không chép dòng placeholder vào .env thật. Biến APP_UID/GID được giữ để Compose còn đọc được cấu hình container lịch sử. PM2 tự chạy bằng quyền admin1. Mật khẩu shop khởi tạo cho phép 4–200 ký tự; thay biến khởi tạo không đổi mật khẩu tài khoản đã tồn tại. Hash mật khẩu nội bộ được nhập nguyên để lưu trữ. Sau migration 6, đăng nhập và quản trị chỉ ở dathoa bằng mật khẩu admin shop hiện có; không tự đổi/reset mật khẩu.

Máy mới cần tạo .env theo .env.compose.example; bộ cài này dành cho VPS đã có database/volume nêu trên và sẽ từ chối tự tạo kho dữ liệu thay thế nếu không thấy chúng. Không gửi nội dung .env, pm2 jlist đầy đủ hoặc dump.pm2 qua chat vì chúng chứa mật khẩu.

## 2. Chạy bộ cài PM2

```bash
cd "$HOME/apps/hoa-lan"
bash deploy/start-pm2.sh
```

Bộ cài có khóa chống chạy đồng thời và thực hiện:

1. Đối chiếu user, PM2_HOME, tên app/cwd/script/namespace, chủ sở hữu các cổng, project Docker, volume và mật khẩu database hiện tại. Tên PM2 trùng với cấu hình khác sẽ bị từ chối.
2. Kiểm tra JSON nguồn và trạng thái database trước lần nhập đầu. Nếu đích đã có đơn/chỉnh sửa/danh mục khác seed, dừng để đối chiếu.
3. Sao lưu PostgreSQL dạng custom dump, kiểm tra pg_restore --list; sao lưu .env, danh sách metadata PM2 không chứa env và dump PM2 hiện tại vào ~/backups/hoa-lan-common/<thời điểm>/, quyền riêng.
4. Cài dependency root/shop, build Next. **Lần chuyển đầu** giữ container shop và Node nohup hoạt động trong lúc build. **Cập nhật khi đã dùng PM2** tạm dừng riêng hai app lan trước npm ci/build, vì build thay file đang phục vụ; có thời gian gián đoạn, không tuyên bố zero downtime.
5. Dừng đúng container app/internal của project hoa-lan-shop; dừng đúng PID nohup sau kiểm tra user/cwd/binary/PID giữ 3102. Không kill theo tên hoặc kill -9.
6. Giữ nguyên volume, dựng lại riêng container database để thêm bind 127.0.0.1:55436, chờ healthy. Chạy migration shop qua kết nối host rồi sao lưu JSON và nhập đúng một lần.
7. Chạy hai app bằng ecosystem.config.js với DATABASE_URL giống nhau; kiểm tra **API JSON thật**, không chỉ HTTP 200. API nội bộ phải báo sharedDatabase=true.
8. Đối chiếu metadata/PID/trạng thái các PM2 khác, lưu danh sách bằng pm2 save. Dùng startup unit pm2-admin1 hiện có; nếu chưa có thì tạo bằng lệnh PM2 chuẩn cho admin1, bật khởi động cùng máy, không restart daemon. Bản dump PM2 cũ đã có backup.

Tên entry point cũ `deploy/start-common-stack.sh` được chuyển tiếp sang bộ cài PM2 để tránh AI/người tiếp nhận chạy lại app container.

Nếu lỗi, script dừng; giữ log và backup, sửa đúng lỗi rồi chạy lại. Hai app lan có thể đang tạm dừng nếu lỗi xảy ra trong bước build/chuyển. Xem log đúng app, không đổi DB_PASSWORD hay xóa volume để thử lại:

```bash
pm2 logs hoa-lan-internal --lines 60 --nostream
pm2 logs hoa-lan-shop --lines 60 --nostream
sudo docker compose logs --tail=60 database
```

Không chạy đồng thời bản nohup, systemd cũ và PM2 trên cùng cổng. Container app/internal cũ được stop, không tự khởi động lại sau reboot; không restart chúng khi PM2 đã quản lý hai app.

## 3. Sửa định tuyến dathoa, giữ chứng chỉ hiện có

Chỉ chạy sau khi bộ cài thành công:

```bash
bash deploy/configure-dathoa-http.sh
sudo nginx -t
curl -I https://hoalan.smee.vn/
curl -I https://dathoa.smee.vn/
curl --fail --silent --show-error https://dathoa.smee.vn/api/catalog -o /dev/null
```

Với cấu hình VPS đã gửi, helper sao lưu default vào /var/backups/hoa-lan-nginx/, chỉ thay location / trong **TLS server dành riêng cho dathoa** thành proxy 127.0.0.1:3202. Giữ các default server, domain khác, chứng chỉ và HTTP→HTTPS redirect. Nó kiểm tra nginx -t trước reload và phục hồi file cũ nếu lỗi. Giữ Host và các header chuyển tiếp.

**Không chạy lại Certbot:** chứng chỉ dathoa đã cấp và có lịch gia hạn. Nếu VPS khác chưa có vhost/chứng chỉ, helper chỉ tạo vhost HTTP riêng và thông báo bước Certbot cần chạy. Nếu có vhost mơ hồ/trùng nhiều domain, helper từ chối tự sửa.

## 4. Dữ liệu và kiểm tra sau chuyển

Hai app chung bảng products, settings, pot_base_rules: mã/tên/ảnh/giá, đơn vị hoa **cành**, công, tỷ lệ cộng, quy tắc chậu–đế. Giữ nguyên số tiền cũ, không tự chia giá/cây. Một cấu hình mới có một chậu; đế gộp giá không cộng hai lần. Server kiểm tra phiên bản để tránh ghi đè từ màn hình cũ.

Báo giá sale nằm ở internal_quotes, tách với đơn khách. Cẩm nang sale vẫn ở internal_documents/guides.json. **Mẫu hai web dùng chung recipes**, thêm staffPublished và internalDetails để giữ hướng dẫn/hiển thị nội bộ; published điều khiển hiển thị cho khách. Chỉ dùng tài khoản/phiên admin shop hiện tại; mật khẩu admin nội bộ cũ giữ trong bản lưu trữ, không còn đăng nhập được trên hoalan. Nhật ký chung admin_audit vẫn giữ các bản Admin nội bộ trước đây.

Importer giữ mã, giá, lịch sử báo giá và hash mật khẩu nội bộ; giữ bản gốc trong snapshot internal_imports. Vật tư/phủ mặt cũ được lưu trữ và gộp công. Marker legacy-json-v1 ngăn nhập lại/ghi đè khi restart. JSON nguồn không bị sửa/xóa; sau chuyển thành công, PostgreSQL là nguồn chính.

Kiểm tra:

```bash
pm2 list
sudo docker compose ps
curl --fail --silent http://127.0.0.1:3102/api/catalog | node -e 'let s="";process.stdin.on("data",x=>s+=x);process.stdin.on("end",()=>{const d=JSON.parse(s);console.log({sharedDatabase:d.sharedDatabase,products:d.products.length});});'
curl --fail --silent --show-error http://127.0.0.1:3202/api/catalog -o /dev/null
systemctl is-enabled pm2-admin1
```

- Hai domain phải vào đúng app, dathoa không còn Welcome to nginx hoặc /login của dự án khác.
- Nút Admin trên hoalan chuyển sang dathoa/quan-tri; dùng mật khẩu admin dathoa hiện có, không dùng mật khẩu nội bộ cũ. Kiểm tra báo giá cũ còn nguyên trong mục Báo giá nội bộ.
- Sửa một giá/tên tại admin chung, tải lại bảng nội bộ để kiểm tra, rồi đổi lại. API quản trị cũ của hoalan phải trả 410, không còn nguồn ghi thứ hai.
- Chọn cùng hoa/chậu/đế/decor và cách tính công: hai bên ra cùng giá; API khách không lộ giá vốn/tỷ lệ nội bộ.
- Các project khác vẫn online. Không reboot VPS chỉ để kiểm tra triển khai này.

## Migration 6: một admin chung, một nguồn mẫu

Bộ cài backup PostgreSQL trước khi chạy migration. Migration 6 lưu thêm snapshot recipes/internal_documents tại catalog_migration_backups/version=6, rồi hợp nhất mẫu. Nếu cùng mã nhưng khác tên/thành phần/ảnh/cách công, giữ nguyên mẫu shop và tạo bản nội bộ có hậu tố -noi-bo, ẩn với khách, giữ hiển thị cho sale và đánh dấu xung đột để admin đối chiếu. Không tự ghi đè/xóa phiên bản đã sửa; không phục hồi mẫu đã xóa rõ ràng. Hướng dẫn, lưu ý và thành phần tùy chọn được giữ lại; templates.json cũ là bản lưu trữ, không còn nguồn đọc/ghi hoạt động.

Giá mẫu + chênh lệch được dùng cho cả sale và khách qua cùng module điều chỉnh; công/chậu/đế vẫn theo cấu hình chung. Bản đã lưu giữ nguyên snapshot. Không reset database/đổi mật khẩu, không nhập lại JSON hoặc chạy lại Certbot để gom admin. Không tự hạ code trước migration 6 khi chưa đối chiếu backup vì code cũ sẽ đọc nguồn mẫu lưu trữ và mở lại admin riêng.

Kiểm tra thêm: sửa Cẩm nang sale ở admin chung → tải lại ở hoalan; bật/tắt mẫu cho từng đối tượng; chọn cùng một mẫu có giá riêng ở hai web và đối chiếu tổng; báo giá sale mới xuất hiện ở mục Báo giá nội bộ; API khách không chứa hướng dẫn/lưu ý nội bộ.

## 5. Vận hành, cập nhật và phục hồi

PM2 dùng ecosystem config đọc .env gốc. Khi sửa biến môi trường, dùng bộ cài hoặc startOrRestart ecosystem với --only đúng tên và --update-env, không chỉ restart tên rồi mong .env được đọc lại.

Restart riêng hai app khi cần:

```bash
pm2 restart hoa-lan-internal
pm2 restart hoa-lan-shop
```

Nội bộ có thể cần đăng nhập lại vì phiên giữ trong RAM. Khi cập nhật code, backup rồi git pull --ff-only và chạy lại start-pm2.sh; script cũng tự tạo backup mỗi lần, không nhập lại JSON. Nginx không cần sửa lại khi cập nhật code bình thường.

Backup dữ liệu định kỳ:

```bash
cd "$HOME/apps/hoa-lan"
mkdir -p "$HOME/backups/hoa-lan-common"
chmod 700 "$HOME/backups/hoa-lan-common"
(umask 077; sudo docker compose exec -T database pg_dump -U hoa_lan_shop -d hoa_lan_shop -Fc > "$HOME/backups/hoa-lan-common/db-$(date -u +%Y%m%dT%H%M%SZ).dump")
```

Giữ backup ngoài VPS khi vận hành thật. Thử restore vào database kiểm tra riêng, không restore thử đè dữ liệu thật. Không tự quay lại JSON sau khi PostgreSQL đã nhận chỉnh sửa/đơn mới vì hai nguồn sẽ lệch nhau. Nếu chuyển lỗi, giữ nguyên PostgreSQL và JSON, đối chiếu marker/log/backup trước; bộ cài có thể chạy lại sau sửa lỗi.

Không dùng pm2 kill/delete all/restart all/resurrect để chữa riêng hai app này; resurrect có thể thay toàn bộ danh sách user. Không dùng docker compose down -v, docker system prune hoặc Compose từ thư mục con. Không xóa container/volume dự án khác.

Ảnh danh mục vẫn là link; thông tin email/phương thức thanh toán của khách chỉ được thu thập để sale liên hệ. Không có SMTP hoặc cổng thanh toán. Từ migration 7, riêng ảnh khách gửi theo yêu cầu tư vấn được nhận trực tiếp và lưu ngoài repo; xem phần bên dưới.

## 6. Luồng đặt nhanh, ảnh ý tưởng và đồ khách cung cấp

Cập nhật bằng `git pull --ff-only origin main && bash deploy/start-pm2.sh`, giữ nguyên hai domain/cổng và PostgreSQL hiện tại. Migration 7 thêm loại yêu cầu, ý tưởng gốc, phương án tư vấn và metadata ảnh; không sửa danh mục hay snapshot đơn cũ. Đơn tư vấn chưa chốt có tổng giá `null`, được hiển thị chờ báo giá thay vì 0đ. Thông tin vận hành admin: [hoa-lan-shop/ADMIN.md](hoa-lan-shop/ADMIN.md).

PM2 của shop có `SHOP_MEDIA_DIR=$HOME/.local/share/hoa-lan-shop/media`. Đây là thư mục file ảnh **khách gửi**, thuộc admin1, tách khỏi repo và bộ JSON cũ. Ảnh có mã ngẫu nhiên, được phục vụ qua API; không tạo alias công khai trong Nginx, không cần dịch vụ lưu ảnh khác. Giữ thư mục này khi update hoặc chuyển VPS. Các file danh mục/ảnh admin vẫn là link như cũ.

Bộ cài tự backup `customer-media.tar.gz` cùng database dump trước mỗi lần cập nhật nếu thư mục tồn tại. Backup định kỳ bổ sung ảnh vào cùng đợt:

```bash
backup_stamp="$(date -u +%Y%m%dT%H%M%SZ)"
if [ -d "$HOME/.local/share/hoa-lan-shop/media" ]; then
  (umask 077; tar -czf "$HOME/backups/hoa-lan-common/customer-media-$backup_stamp.tar.gz" -C "$HOME/.local/share/hoa-lan-shop/media" .)
fi
```

Khi phục hồi/chuyển máy, đối chiếu database dump và bản ảnh cùng đợt. Code cũ chưa hỗ trợ yêu cầu tư vấn không hiểu snapshot có tổng `null`; không tự hạ code sau khi đã nhận loại yêu cầu mới. API giới hạn ảnh 400 KB, body upload khách 900 KB và admin 450 KB; trình duyệt tối ưu trước khi gửi nên không phải tăng giới hạn upload hoặc sửa vhost dự án khác.

Sau cập nhật, admin điền điện thoại/Zalo/giờ tư vấn thực tế. Kiểm tra đặt nguyên mẫu, gửi ảnh + ghi chú + chậu riêng, xem ảnh trong admin, ghi phương án và chốt giá, rồi mở link theo dõi để đối chiếu. Sale liên hệ người đặt; không tự nhắn người nhận quà hoặc gửi tin bằng dịch vụ mới.

## 7. Ảnh admin và ba tab yêu cầu (migration 8)

Tiếp tục cập nhật bằng cùng bộ cài PM2. Shop thêm kho ảnh danh mục trong `SHOP_MEDIA_DIR/catalog`, cùng thư mục backup media hiện có. Admin vẫn dán link được; upload có phiên đăng nhập và ảnh được tối ưu <400 KB. Nội bộ/admin/khách dùng cùng ảnh, không có alias/port/database mới. Ảnh đã ghi với đơn giữ theo snapshot, không tự đổi khi danh mục đổi.

Mặc định hai kho 256 MB, tổng 512 MB; cấu hình qua `CATALOG_MEDIA_LIMIT_MB`, `CUSTOMER_MEDIA_LIMIT_MB`, `SHOP_MEDIA_LIMIT_MB` nếu đã xem xét dung lượng. Dọn ảnh hàng ngày đúng chính sách ở [DEPLOY.md](hoa-lan-shop/DEPLOY.md), giữ ảnh danh mục còn dùng và ảnh trong snapshot. Cơ chế giữ hai backup triển khai mới có marker đã được chủ dự án chấp thuận; giữ bản nhập JSON và các bản chưa xác minh, không xóa dữ liệu dự án khác.

Kiểm tra sau cập nhật: tải ảnh sản phẩm/mẫu trong admin → lưu → xem cùng ảnh tại hoalan và dathoa; mở yêu cầu thấy đúng ba tab, chuyển tab không mất sửa đổi; chốt đơn và đối chiếu lịch sử tiến trình. Chi tiết thao tác ở [ADMIN.md](hoa-lan-shop/ADMIN.md).

Tài liệu công cụ: [PM2 ecosystem](https://pm2.keymetrics.io/docs/usage/application-declaration/), [PM2 startup/save](https://pm2.keymetrics.io/docs/usage/startup/).

## 8. Nạp nhiều ảnh và sản phẩm chưa hoàn thiện (migration 9)

Tiếp tục dùng `git pull --ff-only origin main && bash deploy/start-pm2.sh`; không sửa Nginx hay database dự án khác. Migration 9 thêm bảng chống tạo trùng khi nạp ảnh, cho phép tên/giá sản phẩm còn trống. Không reset dữ liệu và không tự gán giá 0 cho ảnh mới. Giữ backup database và media cùng đợt.

Kiểm tra: admin nạp nhiều file/link → mỗi ảnh có mã, nhãn thiếu thông tin và xuất hiện trong bộ đếm tổng quan → lưu từng phần vẫn chưa hiện ở hai trang → bổ sung đủ dữ liệu thì hiện → bấm ẩn rồi sửa tiếp phải giữ ẩn. Mẫu cũng dùng luồng này; thành phần thiếu dữ liệu làm mẫu chưa đủ để bán. Hướng dẫn chi tiết ở [ADMIN.md](hoa-lan-shop/ADMIN.md). Ảnh của nháp vẫn thuộc danh mục và được giữ, không bị dọn như ảnh chưa sử dụng.

## 9. Nhiều đơn vị bán, giá combo và hướng dẫn chọn

Tiếp tục cập nhật cả hai app bằng bộ cài PM2. Tính năng dùng trường JSONB tùy chọn và module tính giá chung, không thêm schema/dịch vụ. Dữ liệu cũ giữ nguyên. Admin chọn giá vốn cộng tỷ lệ hoặc giá bán cố định, đơn vị riêng và bước số lượng; mỗi quy cách là một mục riêng. Hoa chưa xác định được số cành cần chọn công trọn gói; không tự đổi kg/cây thành cành.

Kiểm tra giá combo, lượng kg lẻ và Excel; đối chiếu tổng tiền nội bộ/khách. Hướng dẫn chọn theo nhóm/sản phẩm sửa trong admin và dùng chung hai trang. Chi tiết ở [ADMIN.md](hoa-lan-shop/ADMIN.md). Backup vẫn giữ database và media cùng đợt; không dùng code cũ không hiểu giá cố định để ghi lại danh mục đã cấu hình theo chế độ mới.
