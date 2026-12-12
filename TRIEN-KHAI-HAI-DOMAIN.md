# Hai domain, một PostgreSQL

Tài liệu chính cho người vận hành/AI tiếp nhận repo này. Triển khai từ **gốc repo** `/home/admin1/apps/hoa-lan`, không tạo thêm repo hoặc database cho bản nội bộ.

| Domain | Code | Cổng host | Vai trò |
| --- | --- | --- | --- |
| `https://hoalan.smee.vn` | Gốc repo, `server.js` | `127.0.0.1:3102` | Sale tính giá nội bộ |
| `https://dathoa.smee.vn` | `hoa-lan-shop/` | `127.0.0.1:3202` | Khách chọn chậu, gửi yêu cầu |

Compose gốc có **một** PostgreSQL 16, hai app, một network riêng và một volume `hoa-lan-shop_shop_pgdata`. Database/user đều là `hoa_lan_shop`. PostgreSQL không publish cổng ra VPS. Hai app tự khởi động lại bằng `restart: unless-stopped`.

## Dữ liệu dùng chung và dữ liệu tách nghiệp vụ

Hai app đọc/ghi cùng bảng `products`, `settings`, `pot_base_rules`: cùng mã, tên, ảnh, giá vốn, đơn vị cành, công, tỷ lệ cộng và quy tắc chậu–đế. Sửa ở bên nào cũng tăng phiên bản chung; bên còn lại tải lại để nhận dữ liệu mới. Server kiểm tra phiên bản để chặn ghi đè từ màn hình cũ. Đế gộp giá không bị cộng hai lần; mỗi cấu hình mới có một chậu.

Báo giá nội bộ ở `internal_quotes`; cẩm nang/mẫu nội bộ/mật khẩu nội bộ ở `internal_documents`. Đơn khách, mẫu khách và tài khoản admin shop giữ các bảng hiện có. Các bảng này đều nằm trong **cùng database**, không trộn đơn khách vào danh sách báo giá. Mật khẩu admin hai giao diện vẫn riêng.

Nhật ký của cả hai ghi cùng `admin_audit`, phân biệt `Admin` và `Admin nội bộ`. Ảnh vẫn lưu bằng link. Không thêm SMTP, cổng thanh toán hoặc kho ảnh.

## Tình trạng đã kiểm tra trên VPS

- `hoalan.smee.vn` đã có Nginx `/etc/nginx/sites-enabled/hoalan-app`, proxy `3102`, chứng chỉ Certbot đúng domain. Lỗi 502 xảy ra khi tiến trình Node chạy tạm đã dừng. **Giữ nguyên vhost/chứng chỉ này.**
- `dathoa.smee.vn` đã về VPS nhưng đang vào ứng dụng mặc định và chuyển `/login`; cần vhost chính xác cho domain mới.
- Chưa có service `hoa-lan-internal`/`chau-lan`. Không chạy đồng thời bản `nohup` và container trên cùng cổng.
- Không sửa `landalat.smee.vn`, file `hoalan-smee` cũ, database/container hoặc cổng của các dự án khác.

## 1. Lấy code và cấu hình

Chạy bằng **admin1**, chỉ dùng sudo cho Docker/Nginx:

```bash
cd "$HOME/apps/hoa-lan"
git status --short
git pull --ff-only origin main
sudo docker compose version
free -h
df -h .
```

Nếu có sửa code chưa commit, giữ lại và đối chiếu; không `reset --hard`/`clean` để xóa. File `.env` và dữ liệu không vào Git.

Lần đầu:

```bash
if [ ! -f .env ]; then
  (umask 077; cp .env.compose.example .env)
fi
chmod 600 .env
id -u
id -g
openssl rand -hex 24
nano .env
```

Điền:

- `DB_PASSWORD`: chuỗi hex vừa tạo, không để placeholder.
- `ADMIN_INITIAL_PASSWORD`: mật khẩu admin **shop** lần đầu, ít nhất 4 ký tự. Không dùng giá trị có `$`, `#`, dấu cách hoặc dấu nháy nếu chưa hiểu cách quote của dotenv.
- `APP_UID`/`APP_GID`: đúng kết quả `id -u`/`id -g` của admin1, để container nội bộ đọc được JSON cũ mode 600 mà không đổi quyền file.
- `LEGACY_DATA_DIR=/home/admin1/.local/share/hoa-lan`: đúng bộ JSON đang vận hành. Không trỏ nhầm `data/` seed trong repo.
- `INTERNAL_PORT=3102`, `SHOP_PORT=3202`: giữ các cổng đã kiểm tra. Nếu cổng mới đã có dịch vụ khác dùng, đối chiếu trước, không dừng nhầm project.

`.env` đã có từ lần triển khai trước phải giữ nguyên mật khẩu database. Đổi biến môi trường không tự đổi mật khẩu trong volume PostgreSQL đã tạo. Không gửi nội dung `.env` qua chat.

## 2. Build, sao lưu, nhập JSON một lần và chạy hai app

```bash
cd "$HOME/apps/hoa-lan"
bash deploy/start-common-stack.sh
```

Script thực hiện theo thứ tự:

1. Kiểm tra Compose, build hai image khi bản Node cũ vẫn chạy.
2. Khởi động PostgreSQL + shop và chờ API `3202` sẵn sàng; migration tạo bảng.
3. Nếu chưa nhập JSON, kiểm tra đúng thư mục dữ liệu, dừng đúng PID Node cũ trong `server.pid` sau khi đối chiếu user/cwd/binary. Script không kill theo tên và không dùng `kill -9`.
4. Sao lưu nguyên JSON vào `$HOME/backups/hoa-lan-common/` rồi nhập dữ liệu qua container chỉ có quyền đọc nguồn.
5. Khởi động app nội bộ ở `3102`, kiểm tra hai API trả 200.

PID file đã được tạo khi bật lại Node bằng lệnh `echo $! > "$HOME/.local/state/hoa-lan/server.pid"`. Nếu không có PID file hoặc thông tin không khớp, script dừng để đối chiếu, không tự dừng tiến trình khác.

**Quy tắc nhập:** lấy danh mục JSON đang dùng trên VPS làm dữ liệu ban đầu chung, giữ nguyên từng số tiền và mã sản phẩm; hoa mới dùng đơn vị cành, không tự chia giá theo cây. Báo giá cũ giữ nguyên snapshot/đơn vị/số tiền, mật khẩu nội bộ giữ nguyên hash. Vật tư/phủ mặt cũ được lưu trữ và gộp công; mẫu nội bộ mới bỏ dòng vật tư đó, bản gốc được giữ trong snapshot nhập.

Nhập chỉ một lần qua marker `internal_imports/legacy-json-v1`. Restart/cập nhật không nhập lại JSON và không ghi đè chỉnh sửa admin. Nếu database đích đã có đơn, nhật ký chỉnh sửa hoặc danh mục khác seed, importer từ chối tự ghi đè; cần đối chiếu trước. JSON nguồn không bị sửa/xóa. Sau chuyển đổi, chỉnh dữ liệu bằng admin PostgreSQL, không sửa JSON để cập nhật giá.

Kiểm tra:

```bash
sudo docker compose ps
curl -I http://127.0.0.1:3102/
curl -I http://127.0.0.1:3202/
curl -I https://hoalan.smee.vn/
```

Nếu script báo lỗi, xem đúng dịch vụ:

```bash
sudo docker compose logs --tail=80 internal app database
```

Không xóa volume để thử lại. Nếu cần quay tạm về JSON sau lỗi nhập, dừng **chỉ container internal**, giữ nguyên PostgreSQL/backup và chạy lại Node với đúng `DATA_DIR`; đối chiếu trước khi sửa giá tiếp để tránh hai nguồn dữ liệu lệch nhau.

## 3. Gắn dathoa.smee.vn

Sau khi API `3202` hoạt động:

```bash
cd "$HOME/apps/hoa-lan"
bash deploy/configure-dathoa-http.sh
sudo certbot --nginx -d dathoa.smee.vn --redirect
sudo nginx -t
curl -I https://dathoa.smee.vn/
```

Script chỉ tạo `/etc/nginx/sites-available/dathoa-app` và symlink tương ứng nếu chưa có vhost/file trùng; kiểm tra `nginx -t` rồi mới reload. Không sửa `hoalan-app` hoặc default vhost của dự án khác. Nếu VPS dùng panel để quản lý TLS, dùng quy trình TLS của panel thay cho lệnh Certbot, vẫn giữ proxy `127.0.0.1:3202`.

Nếu Certbot đã gắn `dathoa` vào file `default` và trang đang hiện Welcome to nginx, script sẽ sao lưu file vào `/var/backups/hoa-lan-nginx/` rồi chỉ sửa `location /` trong TLS server dành riêng cho `dathoa`. Default/các domain khác và chứng chỉ/redirect được giữ nguyên; kiểm tra cấu hình trước khi reload, phục hồi file cũ nếu lỗi. Trường hợp này **không cần chạy lại Certbot**.

Khi phục hồi lần triển khai bị lỗi mật khẩu/nginx, dùng chuỗi có `&&` để dừng ngay ở bước lỗi:

```bash
git pull --ff-only origin main &&
bash deploy/start-common-stack.sh &&
bash deploy/configure-dathoa-http.sh
```

Mật khẩu shop khởi tạo cho phép `1111` (4–200 ký tự), không còn chốt 8 ký tự. Không xóa volume hoặc nhập lại JSON để chữa lỗi khởi tạo. Sửa biến khởi tạo không đổi mật khẩu của tài khoản đã tồn tại.

Giữ `Host`, `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Proto` như template. Không cache API, admin hoặc trang tra cứu. HTTPS phải cấu hình ở origin; chỉ có DNS Cloudflare không tự chọn được app trên VPS. Không đổi DNS `hoalan` sang dịch vụ khác để chữa lỗi tiến trình Node.

## 4. Kiểm tra sau chuyển đổi

- Hai domain vào đúng app; `dathoa` không còn sang `/login` của project khác.
- Sửa một tên/giá trong admin shop; tải lại bảng giá nội bộ thấy đúng. Sửa lại từ admin nội bộ; tải lại shop thấy đúng.
- Chọn cùng hoa/chậu/đế/decor và cùng cách công: hai bên có cùng tổng giá bán; đế gộp không cộng thêm tiền.
- Báo giá nội bộ và đơn cũ không thay giá; mật khẩu cũ của nội bộ còn dùng được. Shop có mật khẩu riêng khởi tạo từ `.env`.
- Lịch sử ở admin shop thấy thay đổi từ cả hai bên, không lộ dữ liệu nội bộ qua API khách.
- Restart **chỉ project này**: `sudo docker compose restart internal app`. Dữ liệu còn, hai API trở lại 200. Nội bộ có thể cần đăng nhập lại vì phiên đang giữ trong RAM.
- Các domain/project khác vẫn hoạt động. Không chạy `docker system prune`, không xóa container/volume toàn VPS.

## 5. Cập nhật và backup chung

Chạy từ gốc repo. Sau khi import xong, **PostgreSQL là nguồn dữ liệu chính**; backup JSON cũ chỉ phục vụ đối chiếu/rollback giai đoạn chuyển đổi.

```bash
cd "$HOME/apps/hoa-lan"
mkdir -p "$HOME/backups/hoa-lan-common"
chmod 700 "$HOME/backups/hoa-lan-common"
(umask 077; sudo docker compose exec -T database pg_dump -U hoa_lan_shop -d hoa_lan_shop -Fc > "$HOME/backups/hoa-lan-common/db-$(date -u +%Y%m%dT%H%M%SZ).dump")
```

Kiểm tra dump thành công và không rỗng. Thử phục hồi vào database kiểm tra riêng, không thử trên dữ liệu thật. Sau đó cập nhật code bằng `git pull --ff-only origin main` và `bash deploy/start-common-stack.sh`; marker khiến importer không chạy lại.

Không dùng `docker compose down -v`. Không dùng Compose từ thư mục con. Giữ `.env`, volume và backup. Mẫu systemd/JSON trong tài liệu cũ chỉ còn dành cho chạy riêng, không phải kiến trúc production hai domain hiện tại.
