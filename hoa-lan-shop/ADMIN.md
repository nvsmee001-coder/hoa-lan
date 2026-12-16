# Thiết lập và quản trị trang đặt chậu

Địa chỉ quản trị: `https://dathoa.smee.vn/quan-tri`. Đây là admin chung cho cả hai web; dùng mật khẩu admin dathoa hiện có. Nút Admin của `hoalan.smee.vn` chuyển sang đây; API admin cũ bị khóa sau migration 6. Bảng giá và mẫu chậu dùng chung PostgreSQL; báo giá sale và đơn khách vẫn tách bảng. Sửa tại đây, bên sale tải lại để nhận phiên bản mới. Không điều khiển landing.

## Bố cục quản trị

Sau đăng nhập mở **Tổng quan**: số yêu cầu mới/đang xử lý, thành phần sẵn sàng, mẫu có thể đặt và các việc cần rà soát. Các con số yêu cầu được đếm từ toàn bộ database; không phải doanh thu hoặc số đơn đã thanh toán.

Thanh điều hướng tách **Yêu cầu đặt chậu**, **Sản phẩm & đế**, **Mẫu chậu**, **Giá hoàn thiện**, **Mật khẩu** và **Lịch sử chỉnh sửa**. Danh mục có sáu nhóm riêng: hoa lan, chậu/bình, đế, gỗ/lũa, cây lá phụ/decor và vật tư lưu trữ. Nhấn nhóm ở thanh bên hoặc thẻ nhóm để mở đúng danh sách; thêm mới từ nhóm nào sẽ điền sẵn nhóm đó. Cây lá/decor có bộ lọc loại cây/lá, cỏ, hoa phụ, trúc…

Danh sách quản trị hiển thị tối đa **6 mục/trang**, có tìm kiếm và bộ lọc sẵn sàng/cần kiểm tra/đã ẩn. Tìm kiếm và lọc áp dụng trước khi phân trang. Mẫu và yêu cầu cũng phân trang; danh sách yêu cầu hiện tải 500 yêu cầu gần nhất, còn thống kê tổng quan vẫn đếm toàn bộ. Trên máy tính, khung biên tập dài có vùng cuộn riêng và nút lưu ở cuối khung.

Phía khách, cả mẫu chậu và danh sách thành phần đều tối đa **6 sản phẩm/trang** (3 cột × 2 hàng trên máy tính đủ rộng). Sản phẩm tiếp theo sang trang mới, không sinh hàng thứ ba. Đổi trang không bỏ các món đã chọn. Đổi nhóm, tìm kiếm, bộ lọc hoặc cách sắp xếp sẽ quay về trang đầu; bộ lọc ngân sách tìm trên toàn bộ mẫu, không chỉ trang đang xem. Hiện đây là phân trang hiển thị trên danh mục đã tải, không phải truy vấn database từng trang.

## Chuẩn bị bảng giá lần đầu

1. Vào **Giá hoàn thiện**: nhập định mức công cho một cành và/hoặc công trọn gói, chọn cách mặc định cho tự thiết kế, tỷ lệ cộng và bước làm tròn rồi lưu. Công đã bao gồm vật tư kỹ thuật, phủ mặt và phụ kiện quà tặng. Các thông số này chỉ dành cho admin.
2. Vào **Sản phẩm & đế**, lọc **Hoa lan**: kiểm tra tên/quy cách, nhập đúng giá vốn **cho một cành** và lưu từng loại. Giá theo cây cũ hiển thị riêng để đối chiếu; hệ thống không tự chia giá. Nếu tên cũ ghi số cành của cả cây, sửa tên theo hàng thực tế bán. Không suy diễn cây nào cũng có cùng số cành.
3. Kiểm tra chậu/bình, lũa: giá, đơn vị bán, tình trạng nhận đặt và link ảnh thực tế. Không dùng kích thước chậu để suy diễn sức chứa khi cửa hàng chưa cung cấp quy tắc.
4. Thêm hàng thuộc **Đế chậu** nếu thực tế có bán bộ chậu–đế. Sau đó mở chậu tương ứng, chọn đế bắt buộc và cách tính: **Đã nằm trong giá chậu/bộ** hoặc **Cộng riêng giá đế một lần**. Với cách gộp, giá chậu phải là giá vốn cả bộ; giá đế không được cộng thêm. Với cách riêng, nhập đúng giá đế rồi lưu. Chậu không có đế bắt buộc để trống trường này.
5. Thêm hàng thực tế thuộc **Cây lá phụ & decor**: chọn loại cây/lá, cỏ, hoa phụ, trúc hoặc chi tiết decor; nhập đơn vị, giá, ảnh và lưu. Danh mục khởi tạo không có hàng giả định cho nhóm này.
6. Vào **Mẫu chậu**: sửa loại hoa và số **cành**, chọn đúng một chậu số lượng 1, thêm lũa/cây lá phụ nếu cần. Đế tự theo chậu, không thêm dòng đế thủ công. Chọn cách công nội bộ, bật hiển thị rồi lưu. Mẫu hiển thị phải có thành phần hợp lệ; mẫu chưa hoàn thiện có thể lưu nháp khi tắt hiển thị.

Không còn checkbox xác nhận giá, công hay đã rà mẫu. Giá hiện lưu được dùng ngay; lưu thành công thì hiển thị thông báo trong khung biên tập. Nếu cấu hình sai, lỗi cũng hiển thị trong khung này và dữ liệu không bị lưu dở.

## Giá trọn mẫu và ảnh mẫu trong admin

Danh sách **Mẫu chậu** có ảnh thu nhỏ, vẫn tối đa 6 mục mỗi trang. Mở mẫu sẽ thấy ảnh lớn hiển thị đủ khung, không cắt chậu. Có thể **Tải ảnh lên** hoặc dán link trực tiếp/Google Drive, xem trước và bấm Lưu thay đổi. Ảnh tải lên được tối ưu dưới 400 KB, chỉ admin đã đăng nhập tải được. Ảnh thiếu/lỗi hiện thông báo chung; không tự lấy ảnh minh họa khác theo mã sản phẩm.

- **Giá bán trọn mẫu (đ)**: để trống thì tính theo thành phần/công như trước. Nhập giá riêng thì khách đặt nguyên mẫu dùng đúng số đó, không bị làm tròn lại. Giá 0 được giữ là 0, không hiểu thành ô trống.
- **Giá sau tùy chỉnh = giá bán mẫu + giá tính cấu hình mới − giá tính cấu hình gốc**. Cả hai cấu hình so sánh trên cùng bảng giá/công/làm tròn/quy tắc đế hiện tại. Đổi ngang giá giữ nguyên tổng; ưu đãi giữ theo khoản tiền, không tự giảm thêm cùng tỷ lệ cho mọi món nâng cấp.
- Ví dụ minh họa: thành phần gốc tính 2,5 triệu, giá mẫu 2 triệu; đổi hoa ngang giá vẫn 2 triệu; chậu đắt thêm 300 nghìn thì tổng 2,3 triệu. Không lấy tổng món nâng cấp rồi giảm 20% toàn bộ.
- **Phạm vi khách được tùy chỉnh**: chọn nhóm được đổi; bỏ chọn để giữ nguyên nhóm đó. Có thể đặt số cành tối thiểu/tối đa và giá tối thiểu sau tùy chỉnh. Giới hạn số cành phải chứa cấu hình gốc; giá tối thiểu không cao hơn giá gốc. Để trống các giới hạn nếu không dùng. Nên đặt giới hạn cho mẫu ưu đãi lớn.
- Khung biên tập đối chiếu giá theo công thức, giá bán mẫu và chênh lệch. Đây là đối chiếu hai giá bán, không phải báo lãi/lỗ. Không yêu cầu tích xác nhận trước khi lưu.
- Sửa giá mẫu, giới hạn hoặc ảnh được ghi vào lịch sử trước–sau. Đổi bảng giá thành phần không tự đổi giá bán trọn mẫu. Báo giá chưa gửi phải tính lại khi bảng giá/mẫu thay đổi.
- Đơn đã gửi lưu ảnh/link, cấu hình, giá mẫu, chênh lệch và phép tính tại thời điểm đặt trong snapshot. Đổi/xóa mẫu hoặc sửa giá sau đó không sửa giá và thông tin của đơn cũ. API khách chỉ trả giá mẫu/chênh lệch/tổng, không trả giá vốn, công nội bộ hoặc tỷ lệ cộng.

Mẫu hiện có không bị tự gán giá bán mới hay mức giảm. Các trường mới nằm trong JSONB của mẫu/quote/order ở PostgreSQL hiện tại; không cần database mới, không nhập lại JSON cũ.

## Cẩm nang sale, báo giá nội bộ và mẫu dùng chung

- **Cẩm nang sale**: thêm/sửa/xóa, ảnh link, chủ đề, nguồn tham khảo, nháp/hiện cho sale; tối đa 6 mục/trang. Lưu trực tiếp vào nội dung hoalan đang đọc, có kiểm tra phiên bản chống ghi đè và nhật ký trước–sau. Không trả cẩm nang này qua API cửa hàng khách.
- **Báo giá nội bộ**: tìm kiếm, phân trang 6 bản, xem snapshot giá vốn/giá bán/thành phần và xóa có nhật ký. Tạo, tính lại và xuất Excel vẫn tại hoalan. Xóa báo giá sale không xóa đơn khách.
- **Mẫu chậu**: bật riêng Hiện cho khách trên dathoa / Hiện cho sale trên hoalan. Phần Các bước thực hiện / Lưu ý nội bộ / Thành phần tùy chọn chỉ cho sale; không trả về API khách. Một nguồn recipes dùng cho cả hai web, gồm giá trọn mẫu và khoản chênh lệch khi tùy chỉnh.
- Migration giữ nguyên mẫu shop. Nếu bản nội bộ cùng mã nhưng khác nội dung, có thêm bản hậu tố -noi-bo, hiển thị cho sale và ẩn với khách, có đánh dấu cần đối chiếu. Sau đối chiếu, admin có thể chuyển thông tin cần giữ sang mẫu chính và xóa bản dư; không tự gộp mất thay đổi.
- Mật khẩu/phiên chỉ đăng nhập trên dathoa. Không chia sẻ cookie giữa các subdomain; mật khẩu nội bộ cũ giữ trong bản lưu trữ để đối chiếu, không còn dùng để quản trị. Tên ghi trong nhật ký cũ được giữ nguyên.

## Quy tắc khách nhìn thấy

- Bốn nhóm chọn: **Chậu & đế → Hoa lan → Gỗ/lũa → Cây lá phụ & decor**. Hoa tính theo cành, khách chỉ chọn một chậu/bình. Gỗ và decor có thể bỏ qua.
- Đế bắt buộc tự đi kèm một cái, khách không bỏ/thay đế riêng. Đổi chậu sẽ bỏ đế cũ và lấy quy tắc đế của chậu mới.
- Khách thấy giá bán của thành phần và tổng giá hoàn thiện dự kiến; công đã tính trong tổng, không có bước chọn công hay bảng vốn/tỷ lệ cộng.
- Nhóm lưu trữ `tt` gồm rêu/phủ mặt, vật tư và phụ kiện quà tặng cũ không trả về danh mục khách, không thêm vào mẫu hoặc báo giá mới.
- Ảnh nhập bằng link trực tiếp hoặc Google Drive công khai. Khi chưa có ảnh thật, ảnh minh họa có nhãn chỉ phục vụ xem bố cục; không có xem trước chậu tự thiết kế hoàn chỉnh.

## Xử lý yêu cầu

Trong **Yêu cầu đặt chậu**, mở yêu cầu và liên hệ khách để xác nhận hoa/chậu thực tế, cách sắp xếp, ngày giao và giá. Nhập giá hoàn thiện đã chốt, phí giao (nhập 0 nếu miễn phí), ghi nhận khách đồng ý trước khi chuyển sang **Đã chốt**. Tiếp tục cập nhật chuẩn bị/giao/hoàn tất theo tiến trình.

Form khách có email liên hệ, số điện thoại phụ, số người nhận, khung giờ mong muốn, cách liên hệ ưu tiên và phương thức thanh toán mong muốn. Các trường phụ tùy chọn; khách chọn liên hệ qua email thì phải điền email. Sale tự gọi/nhắn/email riêng. App không tự gửi tin hoặc thu tiền. Các thông tin này chỉ nằm trong phần admin, không trả lên trang tra cứu công khai. Admin sửa được thông tin liên hệ/giao hàng và ghi lịch sử thay đổi.

Trong **Giá hoàn thiện**, chọn phương thức khách được đề xuất (thống nhất riêng, chuyển khoản, thanh toán khi nhận) và ghi chú thanh toán công khai. Trong đơn, admin tự ghi nhận chưa thanh toán/đã cọc/đã đủ và ghi chú; trạng thái này không phải xác nhận từ ngân hàng.

Mặc định danh sách là **Đang xử lý**, loại trừ đơn hoàn tất/hủy. Khung đơn có các nút **Bắt đầu xử lý**, **Chốt đơn**, **Chuẩn bị chậu**, **Bắt đầu giao**. Khi đơn đã chốt và xử lý xong, bấm **Xác nhận hoàn tất đơn → Hoàn tất đơn**. App ghi thời điểm, cập nhật trang tra cứu, chuyển đơn khỏi danh sách đang xử lý sang nhóm **Hoàn tất**. Đơn vẫn được giữ để tra cứu; không bị xóa. Hoàn tất không tự đánh dấu đã nhận tiền.

**Ghi chú nội bộ** chỉ admin thấy. **Thông báo mới cho khách** được ghi vào lịch sử tra cứu. Phần định giá nội bộ trong yêu cầu lưu vốn/công/tỷ lệ tại thời điểm nhận; sửa bảng giá không sửa snapshot này. Đơn trước migration giữ đơn vị và giá cũ để đối chiếu.

Khách nhận liên kết riêng để theo dõi; không cần tạo tài khoản. Luồng hiện tại là gửi yêu cầu, chưa thu tiền hay giữ tồn kho. Nhấn **Tải lại** để lấy yêu cầu mới. Nếu hai phiên cùng sửa, server báo xung đột; tải lại và kiểm tra trước khi lưu lại.

## Thay giá và duy trì dữ liệu

Sửa giá, quy tắc đế hoặc thông số sẽ tăng phiên bản bảng giá. Báo giá khách đang xem cần cập nhật trước khi gửi; yêu cầu đã gửi giữ nguyên.

Nút **Ẩn** và **Xóa** được đặt cạnh nhau ngay trên từng dòng sản phẩm (và trong khung biên tập) để quản trị viên quyết định nhanh nên tạm ẩn hay xóa hẳn. Xóa sản phẩm/mẫu chậu chỉ cần xác nhận một lần (không yêu cầu gỡ khỏi mẫu hay bỏ liên kết đế trước): mục bị bỏ ngay khỏi danh mục khách và sale, mẫu chậu có chứa sản phẩm đó tự ẩn khỏi trang khách cho đến khi cập nhật thành phần, đế đang gắn chậu được tự gỡ liên kết; toàn bộ đơn hàng cũ (hồ sơ đã đặt) và lịch sử vẫn được giữ nguyên. Mã đã xóa không được dùng lại cho hàng mới.

## Lịch sử chỉnh sửa

Tab **Lịch sử chỉnh sửa** lưu thao tác thêm/xóa/sửa sản phẩm, đổi tên/giá/quy tắc đế, sửa mẫu, thông số, thông tin và trạng thái đơn, cùng sự kiện đổi mật khẩu. Mở một bản ghi để xem từng trường trước–sau, thời gian Việt Nam và đối tượng thực hiện. Có tìm theo tên/mã, lọc nhóm/thao tác và phân trang 20 bản ghi. Chỉ admin đã đăng nhập được xem.

Nhật ký và dữ liệu được ghi cùng transaction: lưu thất bại không sinh bản ghi thay đổi. Các bản ghi cũ giữ mô tả cũ, không tự bịa chi tiết trước–sau chưa từng lưu. Không ghi nội dung mật khẩu, hash mật khẩu hoặc token tra cứu vào lịch sử.

Đổi mật khẩu tại tab **Mật khẩu**. Mật khẩu phát triển khởi tạo là `1111`; môi trường VPS dùng mật khẩu cấu hình lần đầu theo `DEPLOY.md`. Sửa biến khởi tạo không đổi mật khẩu đã lưu.

Sao lưu PostgreSQL trước khi cập nhật code/migration theo [DEPLOY.md](DEPLOY.md). Restart không nạp đè lại danh mục. Không xóa volume hoặc reset database để sửa giá.

## Yêu cầu từ ảnh, đồ có sẵn và đặt nhanh

Trong **Giá hoàn thiện**, nhập **Điện thoại công khai**, **Số Zalo cửa hàng** và **Giờ tư vấn** để khách thấy các nút liên hệ. Để trống số Zalo thì nút Zalo không hiện. Nhân viên vẫn chủ động gọi/nhắn riêng; app không gửi tin tự động.

Trong **Yêu cầu đặt chậu**, bộ lọc **Loại yêu cầu** phân biệt đơn theo bảng giá và yêu cầu tư vấn/đồ có sẵn. Đơn đặt nhanh có thể chưa có ngày, người nhận và địa chỉ; bổ sung khi trao đổi, trước khi chốt.

Yêu cầu tư vấn có khối **Ý tưởng của khách** gồm ảnh, ghi chú từng ảnh, link, điểm muốn giữ/linh hoạt, ngân sách và đồ khách cung cấp. Nhấn ảnh để mở lớn. Ý tưởng gốc được giữ để đối chiếu. Khung **Phương án cùng khách thống nhất** là phần sale được sửa; khách xem được trên link theo dõi. Mọi thay đổi phương án được ghi lịch sử trước–sau.

Khi khách dùng đồ riêng, kiểm tra ảnh/kích thước, tình trạng và cách bàn giao. Chọn **Đồ khách cung cấp → Đã kiểm tra — phù hợp để sử dụng** sau khi đã đối chiếu thực tế. Nếu cần thay/bổ sung thì tiếp tục trao đổi; chưa chuyển đơn sang Đã chốt.

Nhập phương án hoàn thiện, thông tin giao hàng, giá chốt, phí giao và ghi nhận khách đồng ý rồi chốt đơn. Yêu cầu tư vấn chưa chốt hiện **Chờ cửa hàng tư vấn và báo giá**, không phải miễn phí. Có thể nhận việc chỉ làm hoàn thiện khi khách cung cấp toàn bộ; công do cửa hàng báo theo công việc thực tế. Không lấy giá bán lẻ của món khách có để tự trừ khỏi một mẫu đang ưu đãi.

Ảnh khách gửi thuộc từng yêu cầu, không được tự đưa vào mẫu công khai. Ảnh sản phẩm/mẫu có thể tải lên hoặc dùng link; hai kho ảnh độc lập. Sao lưu cả database và file ảnh theo [DEPLOY.md](DEPLOY.md).

## Chi tiết yêu cầu: ba tab

- **Thông tin khách**: người đặt, điện thoại/email, ưu tiên liên hệ, người nhận, địa chỉ/ngày giao và ghi chú khách.
- **Sản phẩm & ảnh**: mẫu chậu gốc nếu chọn từ mẫu; mở danh sách để xem ảnh từng thành phần và số lượng. Khách đã chỉnh mẫu thì ảnh có nhãn tham khảo, không phải ảnh xem trước chậu đã chỉnh. Yêu cầu tư vấn có ảnh khách gửi, chú thích và đồ có sẵn tại đây.
- **Tiến trình xử lý**: nút xử lý/chốt/hoàn tất, phương án đã trao đổi, giá chốt, phí giao, thanh toán, ghi chú nội bộ/công khai và lịch sử trạng thái có thời gian.

Chuyển tab giữ các trường chưa lưu; nút Lưu thay đổi lưu cả yêu cầu. Nếu trường bắt buộc ở tab khác còn thiếu/sai, biểu mẫu chuyển đến tab đó để sửa. Ảnh đơn mới giữ trong snapshot lúc gửi. Đơn cũ khôi phục ảnh từ snapshot định giá nếu đã lưu; ảnh bổ sung từ danh mục hiện tại có nhãn phân biệt, không sửa giá hay cấu hình gốc.

Trong **Giá hoàn thiện**, khối **Dung lượng ảnh trên VPS** hiển thị dung lượng/hạn mức riêng danh mục và khách. Ảnh danh mục đang dùng, ảnh trong đơn/báo giá cũ được giữ. Ảnh không còn tham chiếu có thời gian đệm 30 ngày trước khi dọn; chỉ ẩn sản phẩm không làm mất ảnh.

## Nạp nhiều ảnh, bổ sung thông tin dần

Trong **Sản phẩm & đế** hoặc **Mẫu chậu**, bấm **Nạp nhiều ảnh / link**. Chọn nhiều file hoặc dán nhiều link, mỗi dòng một link; có thể dùng cả hai trong một đợt, tối đa 50 ảnh. Với thành phần, chọn nhóm cho đợt nạp trước; vẫn đổi nhóm từng mục được sau này. Mỗi ảnh tạo một bản ghi có mã riêng, tên và giá chưa nhập được để trống, không lấy tên file làm tên sản phẩm.

Mỗi mục nạp thành công được lưu ngay vào database. Nếu một ảnh lỗi, các mục đã xong vẫn còn; có thể thử lại riêng mục lỗi. Thử lại cùng yêu cầu sau khi mất mạng không tạo mục trùng. Bấm **Bổ sung thông tin** ngay trên ảnh vừa nạp để mở biên tập, hoặc quay lại tìm theo mã/tên file nguồn. Sau khi nạp, danh sách tự lọc các mục thiếu thông tin; vẫn phân trang 6 mục.

| Loại | Thông tin tối thiểu để hiện | Có thể để trống |
| --- | --- | --- |
| Thành phần | Tên, nhóm, đơn vị bán và giá phù hợp cách tính (vốn hoặc bán cố định); nếu có đế bắt buộc thì đế cũng đủ thông tin | Ảnh, mô tả, màu, kích thước |
| Mẫu chậu | Tên, ít nhất một cành hoa chính, đúng một chậu/bình, số lượng hợp lệ và đủ dữ liệu của các thành phần/đế để tính giá | Ảnh, mô tả, dịp sử dụng, vị trí đặt, giá bán trọn mẫu |

Hoa cũ mặc định đơn vị **cành**; có thể cấu hình quy cách khác theo mục Quy cách bán bên dưới. Chậu/đế dùng **cái**. Gỗ và decor nhập đơn vị thực tế. Giá **chưa nhập** khác với **0 đồng** đã chủ động nhập. Giá trọn mẫu để trống thì tính theo thành phần và công; không tạo sản phẩm miễn phí từ một ô giá trống.

Admin vẫn lưu được khi thiếu dữ liệu tối thiểu. Nhãn **Thiếu thông tin cần thiết** liệt kê cụ thể; tổng quan có hai bộ đếm thành phần và mẫu thiếu thông tin, bấm để lọc đúng nhóm. Bộ lọc tình trạng cũng có **Thiếu thông tin cần thiết**. Dữ liệu này không lọt vào danh mục khách hoặc luồng chọn/tính giá nội bộ. Mẫu có thành phần thiếu thông tin cũng bị giữ lại, kể cả khi mẫu có giá trọn riêng.

Ảnh nạp mới mặc định bật **tự hiển thị khi đủ thông tin**. Bổ sung đủ và bấm **Lưu thay đổi** thì hiện ngay, không cần bước duyệt. Nút **Tắt tự hiển thị / Ẩn khỏi trang khách** lưu trạng thái ẩn; các lần bổ sung sau vẫn giữ ẩn cho đến khi bật lại. Mẫu có công tắc riêng cho khách và sale. Thành phần dùng công tắc nhận đặt chung hiện có, tắt sẽ ẩn ở cả hai trang.

Ảnh trong bản nháp hoặc mục tạm ẩn vẫn được giữ vì đã thuộc danh mục, không bị dọn sau 30 ngày như ảnh tải lên chưa gắn vào đâu. Nạp, bổ sung và đổi trạng thái hiển thị đều có lịch sử. Xóa mục luôn giữ nguyên đơn hàng cũ và lịch sử chỉnh sửa.

## Quy cách bán, combo và đơn vị tính

Trong mỗi thành phần, khối **Quy cách bán & cách tính giá** hỗ trợ bốn chế độ:

| Cách tính | Dữ liệu bắt buộc về giá | Khách thấy |
| --- | --- | --- |
| Giá vốn cộng tỷ lệ chung | Giá vốn cho một đơn vị bán | Giá vốn × (1 + tỷ lệ), không thấy vốn hoặc tỷ lệ |
| Giá bán cố định (1 mức giá) | Giá bán cho một đơn vị; giá vốn tùy chọn | Đúng giá bán đã nhập cho thành phần, không cộng tỷ lệ lần nữa |
| Khung giá bán (từ – đến) | Giá bán từ và giá bán đến (giá đến ≥ giá từ); giá vốn tùy chọn | Khoảng giá từ – đến; tổng chậu tự cộng dồn thành khoảng dự kiến |
| Liên hệ báo giá | Không cần nhập số tiền | Hiện công khai với nhãn **Liên hệ báo giá**; khách chọn vào được dẫn sang gửi yêu cầu tư vấn |

Với **Hoa lan**, bật **Giá bán đã bao gồm công cắm** nếu đơn giá hoa lên chậu đã tính trọn công (ví dụ 280.000 – 350.000 đ/cành) để hệ thống không cộng thêm tiền công cắm lần nữa. Với **Chậu / bình**, có thể gán **Phân hạng chậu** (Chậu nhỏ, Chậu vừa, Chậu lớn, Chậu VIP) để khách lọc nhanh. Với **Gỗ / lũa**, mặc định đơn vị **khúc**; với **Cây lá phụ & decor**, có thêm các nhóm **Phụ kiện chậu**, **Combo trang trí** và **Decor không gian / sự kiện**.

Trong **Giá hoàn thiện**, hai khối **Bảng giá sỉ hoa lan (cành trần)** và **Khung ước tính nhanh hoa lên chậu** đóng vai trò bảng gốc dùng chung: sửa giá sỉ đặt trước, phụ thu cành vàng, giá sỉ tại cửa hàng, điều kiện đặt trước (số ngày, số cành tối thiểu, % cọc) hoặc khung giá hoa lên chậu / 4 cỡ chậu / lũa / combo trang trí tại đây sẽ tự cập nhật đồng bộ sang mục **Đặt hoa sỉ**, **Ước tính nhanh** trên trang khách (`dathoa`) và tab **Tra nhanh sỉ & chậu** trên trang sale (`hoalan`). Đơn đặt hoa sỉ không bắt buộc chọn chậu và được quản lý chung trong **Yêu cầu đặt chậu**.

Ví dụ minh họa: combo decor giá bán cố định 300.000 đ/bộ thì một bộ vẫn là 300.000 đ, kể cả tỷ lệ chung là 30%. Nếu chọn **Giá vốn cộng tỷ lệ** và nhập vốn 300.000 đ thì giá thành phần là 390.000 đ. Tên “Combo 300k” không tự quyết định cách tính; admin phải nhập chế độ và giá. Công cắm vẫn được tính cho cả chậu, và giá tổng vẫn áp dụng bước làm tròn đã cài. Giá mẫu chậu trọn gói tiếp tục giữ quy tắc giá mẫu cộng/trừ phần thay đổi.

**Đơn vị bán** có gợi ý cành, cây, kg, bộ, gói, cái, bó, mét; cũng có thể gõ đơn vị riêng. Mỗi quy cách là một mục riêng có giá/ảnh/mô tả riêng, ví dụ “Hoa A — theo cành” và “Hoa A — theo cây”. Hệ thống không tự chia giá hoặc đổi đơn vị giữa hai mục. Chậu/đế vẫn dùng cái, chậu vẫn chỉ chọn đúng một.

**Bước số lượng** quy định lượng bán: 1 cho nguyên bộ/cây, 0,1 cho kg theo lạng, 0,001 nếu cần tới gram. Nút tăng/giảm trên hai trang dùng cùng bước. Server từ chối lượng không đúng bước. Có thể nhập tối đa sáu chữ số thập phân, bước nhỏ nhất 0,000001. Mục cũ chưa có thiết lập bước giữ quy tắc nhập trước đây; đổi đơn vị trong editor sẽ gợi ý bước 0,1 cho kg và 1 cho đơn vị khác, sau đó admin chỉnh lại được.

Hoa bán theo **cành** mặc định một đơn vị là một cành. Bán theo cây/bó/quy cách khác: nhập **Số cành trong một đơn vị bán** để tính công theo số cành thực tế. Nếu số cành không cố định, chẳng hạn bán hoa theo kg, bật **Chọn hoa này thì dùng công cắm trọn gói**; cấu hình có hoa này dùng mức công trọn gói trong Giá hoàn thiện. Không có cả số cành lẫn lựa chọn công trọn gói thì thành phần chưa đủ thông tin, tiếp tục giữ nháp. Mẫu có giới hạn số cành cần quy cách xác định được số cành; không tự dùng số kg như số cành.

Combo giá cố định thiếu vốn vẫn được bán; nội bộ ghi **Chưa đủ giá vốn**, chưa tính lãi. Đơn/báo giá giữ giá, đơn vị và cấu hình lúc lưu. Excel của báo giá có combo/giá mẫu/quy đổi cành giữ giá tại lúc lập, có chú thích tính lại trên web rồi xuất lại nếu muốn sửa; báo giá chỉ theo công thức cũ vẫn giữ Excel có công thức.

## Hướng dẫn chọn ngắn gọn

Trong **Giá hoàn thiện → Hướng dẫn chọn thành phần**, sửa vài câu cho từng nhóm chậu, hoa, lũa và decor; để trống để ẩn nhóm đó. Trang khách đặt lời nhắc ngay cạnh nhóm lựa chọn; trang nội bộ dùng cùng nội dung.

Trong từng sản phẩm có **Gợi ý chọn / một đơn vị gồm những gì**. Với combo, ghi rõ một bộ gồm gì; với hàng kg, ghi cách chọn khối lượng hoặc quy cách thực tế. Nội dung này hiện ở phần Gợi ý chọn/chi tiết ảnh, không phải một bước bắt buộc trước khi đặt. Không ghi giá vốn hoặc tỷ lệ nội bộ vào nội dung công khai.
