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

Trước khi triển khai, hãy thêm biến môi trường `CRON_SECRET` trong cấu hình Production của Vercel. Đây là secret dùng để bảo vệ endpoint cron; không đưa giá trị này vào mã nguồn. Ở lần cron đầu tiên, cả hai tác vụ đều đến hạn.m

Kết quả mỗi lần chạy được ghi vào mục “Hoạt động gần đây” trong ứng dụng và Vercel Function Logs. Không có pop-up trên trình duyệt khi lịch chạy tự động.

<<<<<<< HEAD
Lưu ý: tác vụ nạp giữ nguyên hành vi hiện tại và thay thế toàn bộ danh sách thành viên trong database bằng dữ liệu Google Sheets. Những thay đổi chỉ có trên website có thể bị ghi đè khi tác vụ này chạy.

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
=======
Lưu ý: tác vụ nạp giữ nguyên hành vi hiện tại và thay thế toàn bộ danh sách thành viên trong database bằng dữ liệu Google Sheets. Những thay đổi chỉ có trên website có thể bị ghi đè khi tác vụ này chạy...Ad
>>>>>>> cd235d6 (sưa AL)b
