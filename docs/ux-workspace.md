# Không gian làm việc và trình vẽ Flow Studio

## Những quyết định thiết kế

Đối chiếu tài liệu công khai của bốn sản phẩm ngày 22/12/2026. Các nguồn mô tả cách tương tác. Những lựa chọn cho Flow Studio dựa trên quy trình thiết kế luồng PLC, API và kho tự động trong dự án này.

| Nhu cầu | Tham khảo | Áp dụng trong Flow Studio |
| --- | --- | --- |
| Nhìn qua nhiều sơ đồ và tìm lại việc đang làm | [Whimsical về lưới và danh sách](https://whimsical.com/learn/workspaces/sorting) và [phím tìm kiếm](https://whimsical.com/learn/faqs/search) | Tổng quan có ảnh thu nhỏ và mục gần đây. Chuyển sang danh sách khi cần đọc nhiều tên, sắp xếp theo tên hoặc thời điểm. Gắn sao cho cả sơ đồ và dự án. |
| Tạo sơ đồ từ ví dụ thích hợp | [Thư viện lưu đồ Miro](https://miro.com/templates/flowcharts/) | Chọn một trong năm mẫu chuyên ngành. Phóng to xem từng trang, chọn dự án và đặt tên ngay trong cùng cửa sổ. |
| Thêm nhanh khối và kết nối | [Cách thêm hình trong draw.io](https://www.drawio.com/docs/manual/shapes/quick-add-shapes/) | Nhấp đúp vùng trống, nhấn `/` hoặc kéo đường nối ra vùng trống để chọn khối tiếp theo. Bộ lọc hiểu tên tiếng Việt không dấu cùng từ khóa PLC và API. |
| Kiểm soát thay đổi trên sơ đồ phức tạp | [Lớp và lịch sử phiên bản của Lucidchart](https://lucid.co/diagram/flowchart) | Giữ nguyên mô hình sở hữu theo tài khoản. Hiện, ẩn và khóa lớp. Xem trước bản lưu theo trang và tạo một mốc an toàn trước khi khôi phục. |

## Thao tác nhanh

- Từ **Tổng quan**, nhấn `Ctrl K` hoặc `⌘ K` để tìm dự án và sơ đồ. Mục **Đã lưu trữ** giữ dự án đã kết thúc. Khôi phục dự án để thêm sơ đồ.
- Trong trình vẽ, dùng cùng phím tắt để tìm khối trên các trang theo nhãn, địa chỉ, giao thức hoặc thuộc tính. Nhập `>kiem tra` rồi Enter để chạy kiểm tra luồng. Nhấn `?` để xem phím tắt.
- Nhấn `H` để kéo vùng vẽ, `V` để chọn, `Shift 1` để vừa khung và `F` để tập trung trên màn hình rộng. Trên điện thoại, mở thư viện bên trái hoặc bảng thuộc tính bên phải khi cần.
- Nhấp đúp tên trang để đổi tên. Nút mũi tên cạnh dãy trang cho phép nhân bản, đổi vị trí hoặc xóa trang. Khi xóa trang được khối luồng con trỏ tới, ứng dụng cảnh báo và gỡ tham chiếu. Hoàn tác sẽ khôi phục cả trang lẫn liên kết.
- Chọn **Xuất → Sao chép liên kết trang** để mở lại đúng trang. Liên kết chỉ mở được bằng tài khoản sở hữu sơ đồ. Nếu trang đã bị xóa, ứng dụng mở trang đầu tiên còn lại.
- Mở **Lịch sử phiên bản**, nhập ghi chú và chọn **Lưu**. Chọn **Xem** trước khi khôi phục. Mỗi lần khôi phục thay toàn bộ các trang trong sơ đồ và giữ tên sơ đồ hiện tại.

## Tự lưu và chuyển tệp

Khi đang chỉnh sửa, ứng dụng ghi bản nháp theo tài khoản và sơ đồ trên trình duyệt rồi gửi thay đổi lên máy chủ sau khoảng 650 ms. Trạng thái **Đã lưu** cho biết nội dung đã đồng bộ. Nếu mất kết nối, giữ nguyên tab để ứng dụng thử lại khi có mạng. Nếu trình duyệt hết chỗ lưu và máy chủ chưa nhận được nội dung, hãy tải JSON trước khi rời trang.

Khi có thay đổi đồng thời, hệ thống so với bản máy chủ mà trình vẽ đã mở. Các thay đổi độc lập được gộp. Nếu cùng sửa một trường, người dùng có thể giữ cả hai bằng cách lưu bản sao hoặc tải JSON. Khi mở lại sơ đồ có bản nháp khác với máy chủ, có thể khôi phục thành sơ đồ mới. Bản nháp phụ thuộc vào dung lượng và dữ liệu của trình duyệt. Đăng nhập và tải ứng dụng lần đầu cần kết nối mạng.

| Định dạng | Phạm vi |
| --- | --- |
| JSON | Giữ các trang, lớp, hình, kết nối và thông số kỹ thuật. Nhập thành sơ đồ mới trong dự án hiện tại. Lịch sử phiên bản thuộc về sơ đồ gốc. |
| Mermaid | Nhập tệp thành một trang mới. Bảng mã trong trình vẽ chỉnh sửa trang hiện tại và cảnh báo nếu mã mới loại bỏ khối hoặc kết nối. Hỗ trợ cú pháp lưu đồ cơ bản TB, TD, LR. Một số loại khối chuyên ngành dùng chung ký hiệu Mermaid. |
| PNG và SVG | Xuất các lớp đang hiển thị của trang hiện tại. Có thể chọn nền trong suốt. |

## Kiểm thử và triển khai

Các [lệnh kiểm thử trong README](../README.md#verification) khởi chạy máy chủ với cơ sở dữ liệu tạm. Kiểm thử API bao gồm nâng cấp từ lược đồ cũ, phân quyền theo chủ sở hữu, giới hạn ảnh thu nhỏ, đánh dấu, phiên bản và xung đột. Kiểm thử Edge bao gồm phím tắt, chuyển trang, thao tác tệp, khôi phục, mô phỏng, sự cố mạng, đồng bộ qua SignalR, màn hình nhỏ và giao diện tối.

Bản nâng cấp thêm hai cột `IsStarred` mặc định tắt trên dự án và sơ đồ. Trước khi nâng cấp cần lưu bản sao SQLite nhất quán và giữ lại gói ứng dụng cũ. Chạy thử gói mới với dữ liệu tạm. Sau khi chuyển dịch vụ, kiểm tra HTML và các tệp có tên kèm mã băm, chuyển hướng đăng nhập, API yêu cầu xác thực, kiểm tra toàn vẹn SQLite và trạng thái dịch vụ. Không dùng tài khoản hay sơ đồ thật làm dữ liệu thử.
