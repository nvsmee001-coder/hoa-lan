# Tính giá chậu lan

Ứng dụng nhẹ cho sale tra cứu sản phẩm, tính giá, chọn mẫu chậu và đọc cẩm nang. Admin quản lý bảng giá, thông số, link ảnh và nội dung hướng dẫn.

- Node.js thuần, không có bước build và không cần cài dependency.
- Dữ liệu dùng chung lưu bằng file JSON trên VPS.
- Ảnh dùng đường link; ứng dụng không nhận tải ảnh lên.
- Mật khẩu admin lần đầu là `1111`, đổi được trong giao diện.

## Chạy trên máy

Yêu cầu Node.js từ phiên bản 20 trở lên; ưu tiên nhánh LTS còn được hỗ trợ.

```bash
node server.js
```

Mở **http://127.0.0.1:3000**. Khi phát triển, có thể dùng `npm run dev` để tự khởi động lại máy chủ sau khi sửa code.

## Triển khai VPS và domain

Đọc [Bàn giao triển khai VPS](BAN-GIAO-TRIEN-KHAI-VPS.md) trước khi triển khai. Tài liệu dành cho cả người vận hành và AI tiếp nhận: cấu hình Node, JSON, Nginx, HTTPS, kiểm tra, cập nhật, sao lưu và rollback.

Thư mục `data/` được tạo khi chạy và không nằm trong Git. Giữ nguyên dữ liệu đang dùng khi cập nhật code. Các file `*.seed.json` chỉ khởi tạo dữ liệu khi chưa có file tương ứng.

Hướng dẫn sử dụng chi tiết nằm trong [HUONG-DAN.txt](HUONG-DAN.txt).

## Kiểm tra

```bash
node --test
```

Các kiểm tra dùng dữ liệu tạm, không thay đổi dữ liệu đang dùng.
