#Quản lý Gia phả Họ Lê Công....-


## Các chức năng chính

*   **Quản lý thành viên:** Thêm, sửa, xóa thông tin các thành viên trong gia phả.
*   **Cây gia phả trực quan:** Hiển thị cây gia phả tương tác, cho phép xem mối quan hệ, lọc theo từng đời.
*   **Sổ gia phả điện tử:** Trình bày thông tin dưới dạng sách lật trang cổ điển, sắp xếp theo đúng thứ bậc.
*   **Tin tức & Sự kiện:** Đăng tải và quản lý các thông báo, tin tức của dòng họ.
*   **Đồng bộ dữ liệu:** Hỗ trợ nhập/xuất file CSV và đồng bộ với Google Sheets.
*   **Phân quyền người dùng:** Các cấp độ truy cập khác nhau (Chủ sở hữu, Quản trị, Trưởng phái, Khách).
*   **Thống kê:** Bảng điều khiển tổng quan với các biểu đồ và số liệu.Hiển thị bảng Dashboard trước.

## Tự động đồng bộ Google Sheets trên Vercel

Vercel Cron gọi endpoint đồng bộ mỗi ngày lúc 15:00 giờ Việt Nam (08:00 UTC). Ứng dụng chỉ thực hiện sao lưu sau mỗi 7 ngày và nạp dữ liệu sau mỗi 3 ngày, tính từ lần chạy thành công gần nhất; trạng thái lịch được lưu trong MongoDB.

Trước khi triển khai, hãy thêm biến môi trường `CRON_SECRET` trong cấu hình Production của Vercel. Đây là secret dùng để bảo vệ endpoint cron; không đưa giá trị này vào mã nguồn. Ở lần cron đầu tiên, cả hai tác vụ đều đến hạn.

Kết quả mỗi lần chạy được ghi vào mục “Hoạt động gần đây” trong ứng dụng và Vercel Function Logs. Không có pop-up trên trình duyệt khi lịch chạy tự động.

Lưu ý: tác vụ nạp giữ nguyên hành vi hiện tại và thay thế toàn bộ danh sách thành viên trong database bằng dữ liệu Google Sheets. Những thay đổi chỉ có trên website có thể bị ghi đè khi tác vụ này chạy.

Việc nạp từ Google Sheets chỉ dành cho Admin/Owner. Ứng dụng kiểm tra dữ liệu mới trước khi thay thế và dùng transaction MongoDB; nếu sheet trống, có ID trùng hoặc transaction thất bại, dữ liệu thành viên hiện tại được giữ nguyên. Ghi chép nguồn/ký ức là dữ liệu riêng của website, được giữ lại theo ID thành viên; cột `records` nếu có trên sheet sẽ bị bỏ qua. MongoDB cần hỗ trợ transaction (replica set hoặc sharded cluster).

Khi đồng bộ lên Google Sheets, ứng dụng đối chiếu ID trong database với ID của hai sheet `Data` và `dData` để xác định nơi ghi, kể cả khi mã thành viên đã được đánh lại. Nếu ID thiếu, trùng hoặc không khớp, đồng bộ sẽ dừng trước khi ghi để tránh làm sai cấu trúc hay xóa dữ liệu.

Nhập CSV chỉ thêm mới/cập nhật thành viên theo ID và không xóa thành viên không có trong file. Chức năng này cũng chỉ dành cho Admin/Owner.

## Quyền truy cập gia phả

Đặt biến môi trường `JWT_SECRET` thành chuỗi bí mật ngẫu nhiên tối thiểu 32 ký tự cho từng môi trường; server không khởi động nếu thiếu hoặc quá ngắn. Không dùng khóa mẫu và không đưa secret vào Git..

Đăng ký công khai đã tắt. Admin/Owner tạo tài khoản trong **Cài đặt → Quản lý tài khoản**; tài khoản tạo từ đây được cấp quyền xem. Tài khoản viewer cũ chưa được duyệt sẽ bị chặn cho đến khi Admin/Owner bấm **Cấp quyền** trong danh sách tài khoản. Có thể thu hồi quyền bất kỳ lúc nào. Server xác thực người dùng hiện tại trên mỗi API request nên xóa tài khoản, thu hồi quyền hoặc đổi vai trò sẽ có hiệu lực ngay cả với token cũ.

Tài khoản được cấp quyền chỉnh sửa theo phái có thể thêm, sửa và tải ảnh lên cho thành viên trong đúng phái được giao. Admin/Owner có thể sửa ở mọi phái. Server kiểm tra quyền trước khi xử lý upload; quyền sửa/xóa và phái của thành viên mới cũng được xác minh ở API, không chỉ dựa vào giao diện.

Trong tab **Thành viên**, chọn **Ảnh hàng loạt** để chọn thư mục ảnh trên máy tính hoặc chọn nhiều ảnh trực tiếp trên điện thoại. Mã thành viên có trong form **Sửa thành viên** hoặc cột `id` của file CSV xuất dữ liệu. Tên mỗi file phải trùng chính xác với mã (ví dụ `M12345.jpg`). Công cụ xem trước kết quả ghép và đánh dấu file không khớp, trùng mã, quá 10 MB hoặc ngoài phạm vi quyền; thành viên đã có ảnh sẽ tự động bị bỏ qua. Chỉ ảnh JPG/PNG/WEBP khớp duy nhất, thuộc thành viên chưa có ảnh và được phép sửa mới được tải lần lượt. Ảnh cũ không bị thay trong quá trình này. Chọn thư mục phụ thuộc trình duyệt/thiết bị; nếu không nhận được file, hãy dùng lựa chọn nhiều ảnh.

Admin/Owner có thể chọn **Đánh mã 1–N** trong tab **Thành viên** để đổi ID toàn bộ thành viên theo vị trí card thực tế trên màn hình: từ trên xuống, từng hàng từ trái sang phải; thứ tự này tự thích ứng với số cột trên máy tính/điện thoại. Bộ lọc được đặt lại trước khi đánh mã và các trang tiếp theo được nối tiếp theo thứ tự card. Hệ thống cập nhật liên kết cha/mẹ/vợ/chồng trong transaction và đồng bộ lại Google Sheets nếu đã cấu hình. Nên xuất CSV sao lưu trước khi thực hiện vì các ID cũ sẽ thay đổi; thành viên mới sau đó nhận số tiếp theo.

## Lưu ảnh trên Cloudinary

Ảnh thành viên và ảnh bài viết được server upload bằng chung các biến môi trường `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` và `CLOUDINARY_API_SECRET`. Folder cấu hình lần lượt là `family-app/members` và `family-app/posts`.

URL ảnh được lưu trực tiếp trong MongoDB và website tải ảnh từ URL đó. Vì vậy, ảnh bài viết vẫn có thể hiển thị dù không còn nằm trong account Cloudinary hiện tại: URL đã lưu có thể thuộc cloud account cũ. Khi kiểm tra trên Cloudinary, hãy xem folder `posts` bên trong `family-app` và đối chiếu cloud name trong hostname URL ảnh với `CLOUDINARY_CLOUD_NAME` đang cấu hình trên môi trường deploy.

Trong cây gia phả, ảnh thành viên được hiển thị trong khung dọc cùng kích thước. Ảnh được phóng vừa khung và cắt đều phần thừa từ giữa để ảnh dọc, ngang hoặc độ phân giải khác nhau không làm thay đổi kích thước thẻ hay bị kéo méo.

## Kiểm tra tính nhất quán dữ liệu gia phả

Admin/Owner có thể mở **Cài đặt → Kiểm tra dữ liệu gia phả** để xem báo cáo các mã thành viên bị trùng hoặc thiếu, liên kết cha/mẹ/vợ/chồng không tìm thấy, quan hệ tự trỏ, vòng lặp cha/mẹ, đời không hợp lệ hoặc không theo thứ tự, ngày tháng không hợp lệ, ngày mất trước ngày sinh và trạng thái còn sống mâu thuẫn với ngày mất. Chỉ các định dạng ngày nhận diện chắc chắn mới được so sánh; ngày ghi tự do được bỏ qua. Quan hệ vợ/chồng được suy ra từ một phía của `pid`; không bắt buộc lưu liên kết hai chiều. Báo cáo chỉ đọc: không tự sửa hoặc từ chối dữ liệu hiện có.

Từ bảng kết quả có thể tải báo cáo CSV đầy đủ để rà soát. API `GET /api/members/diagnostics` và `GET /api/members/diagnostics.csv` đều yêu cầu xác thực và quyền Admin/Owner. API danh sách thành viên hiện tại vẫn giữ nguyên response.

Ngày sinh tiếp tục được hiểu theo dương lịch; ngày mất được hiểu theo âm lịch Việt Nam. Ngày giỗ sắp tới được chuyển sang ngày dương tương ứng để hiển thị trong vòng 30 ngày. Nhập ngày mất theo `DD/MM/YYYY` hoặc chỉ năm; ngày trong tháng nhuận hiện được lặp theo tháng âm lịch thường vì schema cũ không lưu cờ tháng nhuận. GEDCOM lưu ngày dương tương ứng ở trường chuẩn và giữ chuỗi ngày âm gốc trong tag `_DEATH_LUNAR`; CSV giữ nguyên dữ liệu gốc.

Mỗi thành viên có thể lưu tối đa 50 ghi chép, phân loại là nguồn tư liệu hoặc ký ức. Mỗi ghi chép gồm tiêu đề, thời điểm, nội dung và thông tin nguồn/người cung cấp; dữ liệu cũ không cần chuyển đổi. CSV xuất/nhập giữ các ghi chép này trong cột JSON `records`. Khi dùng chung gia phả, chỉ cấp tài khoản cho người thân được phép xem hoặc chỉnh sửa; không chia sẻ thông tin đăng nhập.

## Commit và đẩy mã nguồn bằng `git up`

Trên máy đã cấu hình alias Git `up`, dùng:

```bash
git up
```

Lệnh này chạy `git status`, thêm toàn bộ thay đổi bằng `git add .`, tạo commit với nội dung mặc định `cập nhật`, rồi `git push`.

Có thể tự chọn nội dung commit:

```bash
git up "Sửa lỗi nhập dữ liệu"
```

Alias Git được lưu trong cấu hình người dùng trên từng máy, không đi kèm repository; cần cấu hình riêng trên mỗi máy muốn sử dụng.
123456789