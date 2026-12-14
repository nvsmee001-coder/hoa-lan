# Hoa lan: nội bộ và đặt hàng

Repo chứa hai ứng dụng, triển khai bằng **một PostgreSQL chung**:

| Website | Mã nguồn | Cổng VPS |
| --- | --- | --- |
| `https://hoalan.smee.vn` — sale nội bộ | Gốc repo | `127.0.0.1:3102` |
| `https://dathoa.smee.vn` — khách đặt chậu | `hoa-lan-shop/` | `127.0.0.1:3202` |

**Triển khai/cập nhật: đọc [TRIEN-KHAI-HAI-DOMAIN.md](TRIEN-KHAI-HAI-DOMAIN.md). Hai app chạy PM2 bằng admin1; Compose gốc chỉ chạy PostgreSQL.** Danh mục, bảng giá và mẫu chậu dùng chung; quản trị duy nhất tại `dathoa.smee.vn/quan-tri`. Báo giá nội bộ và đơn khách vẫn tách bảng trong cùng database. Cẩm nang sale và báo giá nội bộ được quản lý tại admin chung. Nhập JSON cũ một lần, giữ lịch sử/mật khẩu, không tự chia giá cũ theo cây.

Admin chung hỗ trợ ảnh bằng link hoặc tải lên VPS, dùng cùng ảnh ở cả hai trang. Ảnh tối ưu dưới 400 KB, kho mặc định tổng 512 MB và có dọn theo trạng thái/tham chiếu. Chi tiết yêu cầu chia ba tab khách hàng, sản phẩm/ảnh và tiến trình xử lý; xem [hướng dẫn admin](hoa-lan-shop/ADMIN.md).

## Bản nội bộ khi chạy riêng để phát triển

Ứng dụng nhẹ cho sale tra cứu sản phẩm, tính giá, chọn mẫu chậu và đọc cẩm nang. Admin quản lý bảng giá, thông số, link ảnh và nội dung hướng dẫn.

- Node.js thuần, không có bước build. PostgreSQL dùng driver `pg`.
- Production hai domain dùng database chung. Khi không có `DATABASE_URL`, vẫn hỗ trợ JSON để chạy riêng và kiểm tra.
- Ảnh dùng đường link; ứng dụng không nhận tải ảnh lên.
- Mật khẩu admin lần đầu là `1111`, đổi được trong giao diện.

## Chạy trên máy

Yêu cầu Node.js từ phiên bản 20 trở lên; ưu tiên nhánh LTS còn được hỗ trợ.

```bash
npm ci
node server.js
```

Mở **http://127.0.0.1:3000**. Khi phát triển, có thể dùng `npm run dev` để tự khởi động lại máy chủ sau khi sửa code.

## Triển khai VPS và domain

Đọc [hướng dẫn hai domain/database chung](TRIEN-KHAI-HAI-DOMAIN.md). [Bàn giao JSON cũ](BAN-GIAO-TRIEN-KHAI-VPS.md) chỉ còn để tham khảo khi chạy standalone, không áp dụng thay cho kiến trúc production hiện tại.

Thư mục `data/` được tạo khi chạy và không nằm trong Git. Giữ nguyên dữ liệu đang dùng khi cập nhật code. Các file `*.seed.json` chỉ khởi tạo dữ liệu khi chưa có file tương ứng.

Hướng dẫn sử dụng chi tiết nằm trong [HUONG-DAN.txt](HUONG-DAN.txt).

## Kiểm tra

```bash
npm test
```

Các kiểm tra dùng dữ liệu tạm, không thay đổi dữ liệu đang dùng.
