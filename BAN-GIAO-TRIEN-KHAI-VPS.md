# Bàn giao triển khai ứng dụng Tính giá chậu lan lên VPS và domain

> **Tài liệu lịch sử cho chế độ JSON standalone.** Production hiện dùng hai app **PM2 bằng admin1**, hai domain và **một PostgreSQL chung trong Docker**. Đọc [TRIEN-KHAI-HAI-DOMAIN.md](TRIEN-KHAI-HAI-DOMAIN.md) trước. Các giới hạn không PostgreSQL/không Docker bên dưới chỉ mô tả bản cũ, không ghi đè yêu cầu mới. Giữ bộ JSON hiện có làm nguồn nhập một lần; không xóa hoặc nạp seed đè dữ liệu.

Tài liệu dành cho người quản lý VPS/domain hoặc AI tiếp nhận mã nguồn. Có thể gửi nguyên thư mục dự án kèm file này; người triển khai không cần đọc lịch sử hội thoại.

## 1. Yêu cầu của chủ dự án — giữ đúng phạm vi

**Mục tiêu: đưa ứng dụng hiện có lên VPS, gắn domain/subdomain và HTTPS, giữ nguyên kiến trúc nhẹ.**

- Chạy **một tiến trình Node.js**, dùng Nginx hoặc reverse proxy sẵn có để nhận truy cập từ domain.
- Dữ liệu dùng chung là **file JSON trên ổ đĩa VPS**. Ảnh là **đường link** do admin quản lý; ứng dụng không nhận tải ảnh lên.
- Giữ nguyên giao diện, công thức tính giá, dữ liệu và các chức năng hiện có.
- Không chuyển sang React/Next.js hay framework khác; không thêm bước build/bundler.
- Không dựng MySQL, PostgreSQL, MongoDB, Redis, Supabase, Firebase, S3 hoặc dịch vụ lưu ảnh.
- Không thêm tài khoản dịch vụ, API key, hệ thống đăng nhập mới hay dịch vụ trả phí để triển khai bản này.
- Không dùng nhiều worker/replica cùng ghi vào một thư mục JSON. Hàng đợi ghi hiện tại chỉ bảo vệ trong một tiến trình.
- Mẫu triển khai trong tài liệu dùng **systemd**. Nếu VPS đã quản lý app bằng công cụ khác, dùng đúng **một** cách quản lý tiến trình; không chạy thêm systemd và PM2/watch song song.
- Không tự đưa ứng dụng lên nền tảng khác, đổi nhà cung cấp hay dựng Docker/Kubernetes. Nếu hạ tầng bắt buộc khác mô hình này, trình bày điểm không tương thích trước khi thay đổi kiến trúc.

Nếu đã có đầy đủ quyền truy cập, domain và lựa chọn dữ liệu, tiến hành triển khai và kiểm tra. Chỉ hỏi phần thông tin thực sự còn thiếu; không đoán domain, IP hay dữ liệu cần giữ.

## 2. Ứng dụng này đang hoạt động thế nào?

```text
Sale/admin mở https://lan.example.com
                |
          Nginx + HTTPS
                |
       http://127.0.0.1:3000
                |
       node /opt/tinh-gia-chau-lan/server.js
                |
          /var/lib/chau-lan/*.json
```

`lan.example.com` và các đường dẫn triển khai dưới đây là **ví dụ**, cần thay bằng thông tin thật.

| Phần | Hiện trạng |
| --- | --- |
| Máy chủ | `server.js`, dùng thư viện có sẵn của Node.js |
| Giao diện | HTML/CSS/JavaScript thuần; không có bước build |
| Công thức tính | `pricing.js`, dùng chung giữa trình duyệt và máy chủ |
| Xuất Excel | `excel-export.js`, tải `exceljs.min.js` khi cần xuất |
| Cẩm nang và mẫu chậu | `resources.js`, `resources.css`, `content-store.js`; tải khi cần |
| Đăng nhập admin | Mật khẩu được băm trong JSON; phiên đăng nhập giữ trong bộ nhớ máy chủ |
| Mật khẩu ban đầu | `1111`, **chỉ khi chưa có `admin.json`**; đổi được trong admin |
| Cài dependency | Không cần `npm install`/`npm ci`; dự án không có dependency máy chủ |
| Biến môi trường | `HOST`, `PORT`, `DATA_DIR`; không có cơ chế tự đọc `.env` |

Các tab: **Tính giá**, **Tra cứu sản phẩm**, **Mẫu chậu**, **Cẩm nang**, **Quản trị**.

**Đây là ứng dụng có máy chủ.** Chỉ chép `index.html` lên hosting tĩnh sẽ không có API để lưu dữ liệu chung. Mọi đường dẫn, gồm HTML, JS, CSS và `/api/*`, cần đi qua Node theo cấu hình proxy ở dưới.

Ứng dụng hiện dùng API từ gốc `/api/...`. Hãy đặt ở **gốc một domain hoặc subdomain**, ví dụ `https://lan.example.com/`. Không tự đặt dưới `https://example.com/tinhgia/`; cách đó cần điều chỉnh đường dẫn và nằm ngoài hướng dẫn triển khai nguyên trạng này.

## 3. Thông tin người tiếp nhận cần có

1. Domain/subdomain chính xác; người có quyền sửa bản ghi DNS.
2. IP công khai của VPS, hệ điều hành, quyền SSH/sudo hoặc quyền thao tác qua panel.
3. Reverse proxy/panel hiện có, các website khác và cổng đang sử dụng.
4. Bộ mã nguồn bàn giao đầy đủ.
5. Dữ liệu khởi đầu: **dùng bộ `data/` đã bàn giao**, **giữ dữ liệu đang có trên VPS**, hay **khởi tạo mới từ seed**.

Nếu chưa rõ mục 5, xác nhận với người bàn giao trước khi khởi động vào một thư mục dữ liệu mới. Không tự xóa dữ liệu để đưa về giá mẫu hoặc mật khẩu `1111`.

Không cần quyền truy cập dịch vụ ảnh: admin chỉ nhập link ảnh công khai trong giao diện.

## 4. File cần đưa lên VPS

Đưa **đầy đủ** các file sau vào cùng thư mục mã nguồn, ví dụ `/opt/tinh-gia-chau-lan`:

```text
server.js
pricing.js
content-store.js
index.html
app.js
resources.js
resources.css
excel-export.js
exceljs.min.js
catalog.seed.json
guides.seed.json
templates.seed.json
package.json
```

`test/` có thể mang theo để chạy `node --test`; không cần cho vận hành. `deploy/` có các mẫu cấu hình cơ bản để đối chiếu. `scripts/browser-smoke.js` dành cho kiểm tra giao diện trên máy phát triển, không cần cài Chrome lên VPS.

Không đưa `artifacts/`, log, hồ sơ trình duyệt kiểm tra hoặc `node_modules/` vào gói chạy. File `data/` là dữ liệu thật, xử lý theo mục 5 bên dưới, không coi là file mã nguồn để chép đè.

## 5. Giữ dữ liệu ngoài thư mục mã nguồn

Khuyến nghị dùng hai thư mục riêng:

```text
/opt/tinh-gia-chau-lan/   mã nguồn
/var/lib/chau-lan/       dữ liệu JSON dùng lâu dài
```

| File trong `DATA_DIR` | Nội dung |
| --- | --- |
| `catalog.json` | Sản phẩm, giá vốn, link ảnh, thông số tính giá, phiên bản bảng giá |
| `quotes.json` | Lịch sử báo giá, giữ dữ liệu tại thời điểm lưu |
| `admin.json` | Mật khẩu đã băm; phải giữ lại để giữ mật khẩu hiện tại |
| `guides.json` | Bài cẩm nang, nguồn tham khảo, trạng thái nháp/công bố |
| `templates.json` | Mẫu chậu, thành phần, hướng dẫn và trạng thái xác nhận của vựa |

Các file `*.seed.json` trong mã nguồn chỉ là dữ liệu khởi tạo. **Sửa seed không cập nhật dữ liệu đang dùng.**

Lần chạy đầu, Node tạo `catalog.json`, `quotes.json`, `admin.json` nếu chưa có. Hai file `guides.json`, `templates.json` được tạo khi lần đầu mở API tương ứng. Vì vậy thiếu hai file này ở một bản mới chưa mở nội dung là bình thường.

- Với bản mới hoàn toàn: để `DATA_DIR` trống và dùng seed theo lựa chọn đã thống nhất.
- Với dữ liệu bàn giao từ máy khác: dừng app đích, chép nguyên bộ JSON hiện có sang `DATA_DIR` đã chọn, rồi cấp quyền cho tài khoản chạy app. Bộ đang vận hành tối thiểu cần giữ `catalog.json`, `quotes.json`, `admin.json`; giữ cả hai file nội dung nếu đã có.
- Với VPS đang có dữ liệu: **giữ nguyên thư mục đó**, sao lưu rồi đặt `DATA_DIR` trỏ đúng vào nó. Không tạo một kho dữ liệu khác chỉ vì đổi thư mục mã nguồn.
- JSON lưu UTF-8, không BOM. Nếu chỉnh bằng tay, dừng app trước rồi khởi động lại. Ưu tiên chỉnh bằng admin.
- File JSON không được phục vụ công khai. Ảnh bên ngoài vẫn cần link hoạt động và quyền xem phù hợp; không di chuyển ảnh sang VPS trong bước triển khai.

## 6. Quy trình mẫu: Linux + systemd + Nginx

Các lệnh dưới đây phù hợp với **VPS Debian/Ubuntu thông thường**. Nếu VPS dùng aaPanel, CyberPanel hoặc panel khác, giữ nguyên mô hình Node + JSON và cấu hình bằng công cụ đang quản lý VPS. Không tạo virtual host trùng hoặc sửa đè website khác.

### 6.1. Khảo sát trước khi thay đổi

```bash
node --version
command -v node
nginx -v
sudo ss -ltnp
sudo systemctl status chau-lan --no-pager
```

Service chưa tồn tại ở lần đầu là bình thường. Nếu cổng `3000` đã được ứng dụng khác sử dụng, chọn cổng nội bộ còn trống và thay **đồng thời** ở systemd, Nginx và lệnh kiểm tra; không dừng nhầm ứng dụng khác.

Mã nguồn yêu cầu Node `>=20`; khi triển khai production, dùng nhánh LTS còn được hỗ trợ. **Node 24 LTS** là lựa chọn đã được dùng để kiểm tra dự án này. Tham khảo [trạng thái các phiên bản Node.js](https://nodejs.org/en/about/previous-releases) khi triển khai vào thời điểm khác. Có Node phù hợp rồi thì không cần cài lại.

Nếu thiếu Node/Nginx/Certbot, cài theo hệ điều hành và công cụ quản lý hiện có. Không thay bản Node dùng chung của website khác một cách tùy tiện.

### 6.2. Tạo tài khoản và thư mục cho lần triển khai mới

Kiểm tra `id chau-lan` trước. Chỉ tạo tài khoản nếu chưa có:

```bash
sudo useradd --system --user-group --home-dir /var/lib/chau-lan --no-create-home --shell /usr/sbin/nologin chau-lan
sudo install -d -m 755 /opt/tinh-gia-chau-lan
sudo install -d -o chau-lan -g chau-lan -m 700 /var/lib/chau-lan
```

Đặt mã nguồn đã kiểm tra vào `/opt/tinh-gia-chau-lan`. Các file mã nguồn cần đọc được bởi `chau-lan`; chỉ thư mục dữ liệu cần quyền ghi. Không dùng `chmod 777`.

Nếu chuyển dữ liệu bàn giao sang thư mục **mới, trống** này, chép các JSON theo mục 5 rồi đặt chủ sở hữu `chau-lan:chau-lan`, thư mục quyền `700`, file JSON quyền `600`. Không ghi đè dữ liệu VPS đang dùng bằng dữ liệu trong gói bàn giao.

Trong thư mục gói có `test/`, chạy kiểm tra trước khi đưa vào hoạt động:

```bash
node --test
```

Các kiểm tra dùng dữ liệu tạm. Không cần chạy bộ kiểm tra Chrome trên VPS.

### 6.3. Tạo service systemd

Tạo `/etc/systemd/system/chau-lan.service` với nội dung sau. **Thay `/usr/bin/node` nếu kết quả `command -v node` là đường dẫn khác**; tài khoản `chau-lan` phải chạy được binary đó. Tránh dùng đường dẫn Node nằm trong home riêng không cho tài khoản service truy cập.

```ini
[Unit]
Description=Cong cu tinh gia chau lan
After=network.target

[Service]
Type=simple
User=chau-lan
Group=chau-lan
WorkingDirectory=/opt/tinh-gia-chau-lan
Environment=NODE_ENV=production
Environment=HOST=127.0.0.1
Environment=PORT=3000
Environment=DATA_DIR=/var/lib/chau-lan
ExecStart=/usr/bin/node /opt/tinh-gia-chau-lan/server.js
UMask=0077
Restart=on-failure
RestartSec=3

[Install]
WantedBy=multi-user.target
```

Mẫu `deploy/chau-lan.service` trong gói là bản cơ bản. Nếu dùng mẫu đó, bổ sung `DATA_DIR` cho đúng lựa chọn dữ liệu ở đây; đừng vô tình dùng hai đường dẫn dữ liệu khác nhau.

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now chau-lan
sudo systemctl status chau-lan --no-pager
sudo journalctl -u chau-lan -n 50 --no-pager
```

Production chạy `node server.js` qua service này. `npm run dev`/`node --watch` dùng khi phát triển tại máy cá nhân, không chạy thêm cạnh service production.

### 6.4. Kiểm tra Node trước khi gắn domain

```bash
curl -f http://127.0.0.1:3000/api/catalog -o /dev/null
curl -f http://127.0.0.1:3000/api/guides -o /dev/null
curl -f http://127.0.0.1:3000/api/templates -o /dev/null
curl -I http://127.0.0.1:3000/resources.js
curl -I http://127.0.0.1:3000/resources.css
```

Phải nhận `200`. JS có `Content-Type: text/javascript`, CSS có `Content-Type: text/css`. API hướng dẫn/mẫu sẽ khởi tạo JSON nếu đây là lần truy cập đầu tiên.

Không có route `/health` hoặc `/api/health` trong bản này. Dùng các API ở trên để kiểm tra.

### 6.5. Trỏ DNS

Người giữ domain tạo bản ghi cho hostname đã chọn:

| Loại | Tên | Giá trị |
| --- | --- | --- |
| A | `lan` nếu dùng `lan.example.com` | IPv4 công khai của VPS |
| A | `@` nếu dùng domain gốc `example.com` | IPv4 công khai của VPS |

Chỉ cấu hình hostname thực sự được giao. Không đổi MX/TXT hoặc nameserver của toàn domain chỉ để chạy ứng dụng này. Không tự thêm `www` nếu không có nhu cầu.

Chỉ thêm/giữ bản ghi AAAA cho hostname ứng dụng khi VPS và Nginx đã được cấu hình IPv6 tương ứng. Mẫu Nginx dưới đây dùng IPv4.

Kiểm tra phân giải từ mạng ngoài VPS:

```bash
dig +short A lan.example.com
dig +short AAAA lan.example.com
```

Nếu không có `dig`, dùng `nslookup` hoặc công cụ DNS hiện có; không bắt buộc cài thêm chỉ để chạy lệnh này.

### 6.6. Nginx reverse proxy

Tạo virtual host riêng cho ứng dụng, ví dụ `/etc/nginx/sites-available/chau-lan`:

```nginx
server {
    listen 80;
    server_name lan.example.com;
    client_max_body_size 2m;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
```

- Thay `server_name` bằng hostname thật.
- `Host` cần giữ hostname người dùng đang truy cập; app kiểm tra nguồn các yêu cầu API.
- `X-Forwarded-Proto` giúp app nhận biết HTTPS và đặt cookie đăng nhập phù hợp.
- Proxy cả `/`, `/api/`, `.js`, `.css`; không thêm `try_files ... /index.html` hoặc quy tắc phục vụ file tĩnh riêng.
- Không đặt `root`/`alias` trỏ vào mã nguồn hoặc thư mục JSON. Không bật cache cho API.

Xem [tài liệu reverse proxy của Nginx](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_pass) nếu cấu hình theo panel khác.

Trên Debian/Ubuntu dùng `sites-enabled`, chỉ tạo symlink nếu chưa có:

```bash
sudo ln -s /etc/nginx/sites-available/chau-lan /etc/nginx/sites-enabled/chau-lan
sudo nginx -t
sudo systemctl reload nginx
```

Chỉ reload sau khi `nginx -t` thành công. Với panel quản lý virtual host, dùng vị trí cấu hình của panel và không chép nguyên lệnh symlink này nếu hệ thống không dùng `sites-enabled`.

Cho phép truy cập công khai cổng `80` và `443` trong firewall VPS và firewall nhà cung cấp. Node vẫn chỉ nghe `127.0.0.1`; không cần mở cổng `3000` ra Internet. Giữ nguyên quyền truy cập SSH và các quy tắc đang phục vụ website khác.

### 6.7. HTTPS và gia hạn

Khi DNS và HTTP đã hoạt động, cấp chứng chỉ cho **hostname thực tế**. Nếu dùng Certbot với plugin Nginx đã được cài đúng môi trường:

```bash
sudo certbot --nginx -d lan.example.com
sudo nginx -t
sudo systemctl reload nginx
sudo certbot renew --dry-run
```

Bật chuyển HTTP sang HTTPS theo cấu hình Certbot/panel, rồi kiểm tra cơ chế tự gia hạn hiện có. Không tạo thêm lịch gia hạn trùng nếu hệ thống đã quản lý.

HTTP-01 của Let's Encrypt cần truy cập được cổng `80` cho hostname. Nếu hạ tầng không cho phép, người quản lý domain có thể chọn DNS-01 bằng công cụ đang dùng. Tham khảo [Certbot với Nginx](https://eff-certbot.readthedocs.io/en/stable/using.html#nginx) và [các phương thức xác minh Let's Encrypt](https://letsencrypt.org/docs/challenge-types/).

Nếu có Cloudflare proxy, cấu hình chứng chỉ origin hợp lệ và chế độ **Full (strict)**; tránh Flexible vì dễ gây sai nhận biết HTTPS hoặc vòng lặp chuyển hướng. Xem [hướng dẫn Cloudflare](https://developers.cloudflare.com/ssl/origin-configuration/ssl-modes/full-strict/). Nếu panel/CDN khác quản lý HTTPS, giữ cách làm của hạ tầng đó và xác nhận Node nhận đúng hostname/giao thức.

## 7. Kiểm tra và nghiệm thu

Thay domain thật trong các lệnh:

```bash
curl -I https://lan.example.com/
curl -I https://lan.example.com/app.js
curl -I https://lan.example.com/resources.js
curl -I https://lan.example.com/resources.css
curl -f https://lan.example.com/api/catalog -o /dev/null
curl -f https://lan.example.com/api/guides -o /dev/null
curl -f https://lan.example.com/api/templates -o /dev/null
```

Các đường dẫn trên cần trả `200` và đúng loại nội dung. Kiểm tra thêm bằng trình duyệt thật trên điện thoại/máy tính:

- [ ] HTTPS hợp lệ; truy cập HTTP được chuyển sang HTTPS.
- [ ] Đủ 5 tab, không có lỗi tải `resources.js`/`resources.css` trong Console.
- [ ] Tính giá: chọn sản phẩm, sửa số lượng, công theo cây/trọn gói, lưu báo giá, xuất Excel.
- [ ] Tra cứu sản phẩm: tìm/lọc và xem link ảnh hoạt động.
- [ ] Mẫu chậu: xem thành phần, bỏ chọn phụ kiện tùy chọn, áp dụng mẫu khi chủ động chọn.
- [ ] Cẩm nang: tìm/lọc, mở bài, mở nguồn tham khảo.
- [ ] Admin: đăng nhập bằng mật khẩu hiện tại; sửa nội dung, lưu nháp/công bố và tải lại để thấy thay đổi.
- [ ] Lưu một báo giá kiểm tra có tên rõ ràng, khởi động lại service, xác nhận báo giá và cấu hình vẫn còn. Admin có thể xóa báo giá kiểm tra sau đó.
- [ ] Kiểm tra từ thiết bị/trình duyệt thứ hai để xác nhận dùng chung dữ liệu trên VPS.

Thực hiện thử nghiệm ghi trên dữ liệu kiểm tra hoặc đúng phạm vi người quản lý cho phép. Không đổi giá thật hoặc đổi mật khẩu đang dùng chỉ để kiểm tra.

Các đường dẫn sau phải **không truy cập được công khai** (với cấu hình chuẩn qua Node sẽ trả `404`):

```text
/data/catalog.json
/data/quotes.json
/data/admin.json
/data/guides.json
/data/templates.json
/server.js
/content-store.js
/catalog.seed.json
```

`/api/admin/guides` và `/api/admin/templates` khi chưa đăng nhập phải trả `401`. Các API tra cứu công khai là hành vi chủ ý, vì sale cần mở domain để dùng.

Nếu khởi tạo mới, admin mặc định là `1111`; người nhận có thể đổi trong giao diện. Nếu nhập bộ dữ liệu cũ, giữ mật khẩu trong `admin.json`. Không xóa file đó để giải quyết lỗi đăng nhập. Sau mỗi lần restart Node, cần đăng nhập admin lại vì phiên chỉ nằm trong bộ nhớ; dữ liệu JSON vẫn giữ nguyên.

## 8. Cập nhật code sau này — giữ nguyên JSON

1. Ghi lại đường dẫn mã nguồn, `DATA_DIR`, cổng nội bộ và bản code hiện tại.
2. Kiểm tra bản code mới ở thư mục staging; chạy `node --test` khi có thư mục `test/`.
3. Dừng **đúng service ứng dụng** để sao lưu bộ JSON nhất quán và thay code.
4. Sao lưu `DATA_DIR`, service, virtual host và bộ code hiện tại vào thư mục riêng.
5. Chép đè **chỉ 13 file mã nguồn/seed trong mục 4** từ gói mới vào thư mục mã nguồn. Không xóa cả thư mục dự án và không dùng đồng bộ `--delete` lên dữ liệu.
6. Giữ nguyên `DATA_DIR`, quyền sở hữu, `catalog.json`, `quotes.json`, `admin.json`, `guides.json`, `templates.json`.
7. Khởi động lại service. Chỉ chạy `daemon-reload` nếu đã đổi file service; chỉ reload Nginx nếu đã sửa cấu hình Nginx.
8. Kiểm tra lại API, JS/CSS và các chức năng chính. Dữ liệu cũ và mật khẩu hiện tại phải còn.

Ví dụ sao lưu dữ liệu, sau khi đã xác nhận đúng các đường dẫn của bản triển khai này:

```bash
sudo systemctl stop chau-lan
sudo install -d -m 700 /var/backups/chau-lan
sudo tar -czf "/var/backups/chau-lan/data-$(date -u +%Y%m%dT%H%M%SZ).tar.gz" -C /var/lib/chau-lan .
```

Sau khi sao lưu và chép code xong:

```bash
sudo systemctl start chau-lan
sudo systemctl status chau-lan --no-pager
```

Giữ backup ngoài thư mục được phục vụ web. Việc lưu backup sang nơi khác hoặc lập lịch định kỳ cần theo cách vận hành hiện có của người giữ VPS.

**Rollback code:** dừng service, đưa lại bộ code trước đó, giữ nguyên dữ liệu hiện tại rồi khởi động và kiểm tra. Chỉ phục hồi JSON cũ khi thực sự cần và đã cân nhắc các báo giá/chỉnh sửa phát sinh sau bản backup. Sao lưu dữ liệu hiện tại trước mọi lần phục hồi; không tự thay dữ liệu bằng seed.

## 9. Các lỗi dễ gặp

| Triệu chứng | Kiểm tra và xử lý đúng |
| --- | --- |
| `resources.js`/`resources.css` 404, thông báo chưa mở được Cẩm nang/Mẫu chậu | Kiểm tra đã chép đủ file, Node đang chạy đúng thư mục và đã restart sau khi cập nhật `server.js`. Tải lại trình duyệt riêng lẻ không nạp lại code máy chủ. |
| CSS/JS bị báo MIME `application/json` | Thường là Node trả JSON lỗi 404 cho đường dẫn file. Kiểm tra status và đường dẫn trực tiếp trên `127.0.0.1:3000` trước; đừng vội sửa MIME type hoặc tắt `nosniff` trong Nginx. |
| Nginx 502 | Kiểm tra service, cổng listen, đường dẫn Node và `journalctl`; đối chiếu `proxy_pass`. |
| API trả HTML hoặc JSON parse lỗi | Proxy/`try_files` đang trả `index.html` hoặc trang lỗi cho API. Sửa virtual host để chuyển nguyên request về Node. |
| Không lưu được, lỗi quyền hoặc `EACCES` | Kiểm tra `DATA_DIR` và quyền của tài khoản `chau-lan`, kể cả quyền tạo file `.tmp` và đổi tên trong thư mục. Không dùng `chmod 777`. |
| Lên VPS thấy giá mẫu/mật khẩu khác | Kiểm tra `DATA_DIR` có đang trỏ sai hoặc đã bỏ quên bộ JSON bàn giao. Giữ nguyên dữ liệu cũ và sao lưu trước khi sửa đường dẫn. |
| `EADDRINUSE` | Cổng đã có tiến trình dùng. Xác định tiến trình; không chạy thêm nhiều bản app và không dừng dịch vụ khác một cách tùy tiện. |
| Admin không lưu được qua domain, API báo nguồn không hợp lệ | Kiểm tra `Host` được giữ đúng và không bị chuyển sang domain khác trong yêu cầu API. |
| Mất đăng nhập sau restart | Bình thường; đăng nhập lại. Không xóa `admin.json`. |
| Chỉ Cẩm nang/Mẫu chậu lỗi 503 | Kiểm tra JSON nội dung tương ứng và log. Hai kho này tách biệt; không xóa bảng giá/lịch sử để xử lý. |
| Ảnh Google Drive không hiện | Kiểm tra quyền xem công khai, link, hạn mức dịch vụ; thay link trong admin nếu cần. Không dựng thêm kho ảnh trong bước triển khai. |
| Sale thấy dữ liệu cũ | Dùng Cập nhật bảng giá, Tải lại hướng dẫn/Tải lại mẫu hoặc tải lại trang. Kiểm tra cache proxy nếu có; API dùng `no-store`. |

## 10. Thông tin cần trả lại sau khi hoàn tất

Người/AI triển khai bàn giao ngắn gọn:

```text
URL chính thức:
IP VPS:
Thư mục mã nguồn:
DATA_DIR đang dùng:
Nguồn dữ liệu ban đầu: giữ VPS / nhập bộ bàn giao / khởi tạo seed
Tên service hoặc công cụ quản lý tiến trình:
Đường dẫn Node và phiên bản:
Địa chỉ/cổng Node nội bộ:
File virtual host Nginx/panel:
Cách quản lý HTTPS và tự gia hạn:
Vị trí backup:
Bản code hoặc thời điểm triển khai:
Kết quả kiểm tra các chức năng:
Điểm còn thiếu hoặc cần người quản lý xử lý:
```

Không đưa khóa SSH, token DNS hoặc mật khẩu VPS vào báo cáo công khai. Mật khẩu admin hiện tại được bàn giao trực tiếp cho người vận hành nếu cần.

**Điều kiện hoàn tất:** người dùng mở domain qua HTTPS, dùng được cả năm tab, lưu được JSON bền vững qua restart, dữ liệu đang có được bảo toàn, và người quản lý biết cách restart/cập nhật/sao lưu. Chỉ báo thành công sau khi đã kiểm tra những điểm này.
