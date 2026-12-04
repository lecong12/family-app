# Nâng cấp Gia phả họ Lê Công – Apps Script V14

## 1. Phạm vi nâng cấp

Bản này nâng cấp trên chính cấu trúc dự án hiện có, giữ nguyên các trang giao diện `index.html`, `dashboard.html`, `tree.html`, `css.html` và `javascript.html`; đồng thời giữ các chức năng xem danh sách, thống kê, sơ đồ cây, đăng nhập, thêm/sửa/xóa thành viên và xuất GEDCOM/CSV/XML.

### Các thay đổi chính

1. **Đọc/ghi theo tên tiêu đề cột**, không phụ thuộc số lượng hay vị trí cố định. Cấu trúc đã đối chiếu ban đầu là `Data` 21 cột và `dData` 19 cột; sau khi xóa một cột, các chức năng tiếp tục ánh xạ theo header. Tiêu đề `death_date ` có khoảng trắng cuối được chuẩn hóa tự động.
2. **Sửa lỗi cập nhật nhầm cột** trong `updateMember()`; các trường `branch`, `generation`, `pid` được ghi đúng sheet/cột theo header. `Data` không có cột `pid`, nên không còn ghi `pid` nhầm vào `timestamp`.
3. **Bảo vệ thao tác ghi ở phía máy chủ**: thêm/sửa/xóa đều yêu cầu token phiên đăng nhập hợp lệ; không dựa riêng vào biến `isAdmin` phía trình duyệt.
4. **Giới hạn dữ liệu nhạy cảm trên trang công khai**: người chưa đăng nhập không nhận `phone`, `address`, `biography`, `user`, `timestamp`; thành viên vẫn có thể xem thông tin phả hệ cơ bản.
5. **Xóa an toàn hơn**: không cho xóa người đang được tham chiếu làm cha/mẹ/phối ngẫu; không cho sửa/xóa nếu ID bị trùng trong cùng sheet.
6. **Kiểm toán toàn bộ**: tạo sheet `KIEM_TOAN`, phân loại `LỖI`, `CẢNH BÁO`, `CẦN XÁC MINH`, `THÔNG TIN`. Bao gồm kiểm tra giới tính theo vai trò `fid`/`mid`, chênh đời của cha mẹ và con, đối chiếu `Data.mid` với `dData.pid`, đời của `dData` với người tại `pid`, tên `check_pid`, số thứ tự con trùng và khoảng trống. Chỉ báo cáo, không tự sửa dữ liệu; khác biệt dấu tiếng Việt được chuẩn hóa khi so sánh tên.
   - Chọn riêng **Tô màu dòng bất thường trên Data/dData** nếu muốn đánh dấu trực quan. Chức năng không mở hoặc sửa `KIEM_TOAN`, không ghi vào ô dữ liệu; mỗi lần chạy khôi phục màu nền ban đầu rồi chỉ tô lại dòng còn bất thường. Màu nền đồng nhất theo bảng màu kiểm toán cũ trên `Data`/`dData` được đưa về trắng trước khi đánh dấu lại.
7. **Kiểm toán một bước, tự sửa an toàn**: mục 1 tạo/cập nhật báo cáo `KIEM_TOAN` và làm mới `check_pid` từ các liên kết hiện có mà không hỏi xác nhận. Nếu thiếu cột hoặc ID trong `Data` bị trùng, hệ thống bỏ qua phần tự sửa và chỉ báo cáo. Các phát hiện cần suy luận như giới tính cha/mẹ, FID/MID, đời hoặc thứ tự không tự thay đổi.
8. **Chuẩn hóa ID tự động**: sắp xếp thành viên theo đời, phái, nhóm `fid`, rồi `order`; đánh lại ID và cập nhật các tham chiếu `Data.fid`, `Data.mid`, `dData.pid`. ID nguồn bị trùng sẽ chặn thao tác. Không còn các luồng duyệt qua sheet trung gian.
9. **Xuất GEDCOM/CSV/XML**: lấy giới tính từ trường `gender`, không suy luận giới tính theo ngưỡng ID; CSV có header, ngoặc kép/escape dấu phẩy và dấu ngoặc kép; CSV chuẩn giữ bộ cột tương thích và lấy `pid` phối ngẫu từ `dData`. Menu có thêm **Xuất GEDCOM 5.5.1 chi tiết (tree-V3)** và **Xuất CSV chuẩn hóa (tree-V3)**. CSV V3 gồm một dòng mỗi người, ID cha/mẹ và danh sách ID phối ngẫu, cùng các thông tin cá nhân và tệp UTF-8.
10. **Đồng bộ liên kết `check_pid`**: mục 5 tính lại toàn bộ `Data.check_pid` từ các phối ngẫu trong `dData`, và `dData.check_pid` từ tên người tại `dData.pid`. Mỗi lần chạy sẽ ghi đè nội dung cũ, xóa tên đã lỗi thời khi không còn liên kết và thay thế công thức trong hai cột bằng kết quả mới. Nếu ID trong `Data` bị trùng, thao tác dừng trước khi ghi để tránh điền nhầm tên. `Data.check_pid` tiếp tục tô màu chữ theo giới tính phối ngẫu đầu tiên.

## 2. Những file được thay đổi

- `Code.js`: đọc dữ liệu, đăng nhập/phiên, thêm/sửa/xóa an toàn, ánh xạ header.
- `Menutonghop.js`: menu V14, kiểm toán, chuẩn hóa ID trực tiếp, xuất GEDCOM/CSV/XML.
- `GedcomExport.js`: chức năng xuất GEDCOM 5.5.1 chi tiết theo cấu trúc tree-V3.
- `CsvExport.js`: chức năng xuất CSV chuẩn hóa theo cấu trúc tree-V3.
- `javascript.html`: gửi token khi thao tác ghi; xóa dữ liệu riêng tư khỏi bộ nhớ trình duyệt khi đăng xuất.
- `xmlbalkan.js`: bỏ khai báo trùng `generateFullGiaPhaXML`; giữ hàm escape tương thích.

Các entrypoint mang hậu tố V13 vẫn được giữ dưới dạng alias để tương thích với nút/menu cũ. Các file giao diện còn lại và `.clasp.json` được giữ lại.

## 3. Cài đặt bằng clasp

**Không push thẳng lên bản đang phục vụ trước khi thử trên bản sao.**

1. Tạo bản sao Google Sheets đang dùng: `Tệp → Tạo bản sao`.
2. Mở Apps Script của bản sao, lấy ID dự án từ URL dạng `https://script.google.com/.../projects/PROJECT_ID/edit`.
3. Giải nén thư mục dự án V14 vào máy. Mở `.clasp.json` và thay `scriptId` bằng ID dự án của bản sao để thử nghiệm.
4. Mở PowerShell tại thư mục có `.clasp.json`:

```powershell
npm install -g @google/clasp
clasp login
clasp status
clasp push
```

5. Mở Apps Script của bản sao, kiểm tra danh sách file và chạy `kiemTraVaTuSuaAnToan_V14` lần đầu nếu cần cấp quyền. Mở lại Google Sheets, tải lại trang và chọn `🌳 Quản lý gia phả V14 → 1. Kiểm toán và tự sửa an toàn`.
6. Kiểm tra sheet `KIEM_TOAN`. Bản kiểm toán không ghi vào `Data` hoặc `dData`.
7. Thử đăng nhập, thêm/sửa/xóa trên bản sao; kiểm tra cả tài khoản `SuperAdmin` và `Editor`. Thử xóa một người đang có con/phối ngẫu để xác nhận hệ thống chặn.
8. Khi thử nghiệm đạt yêu cầu, cập nhật `scriptId` về dự án chính và `clasp push` vào dự án chính.
9. Nếu đang dùng Web App deployment: Apps Script → **Deploy → Manage deployments → Edit** → chọn **New version** → Deploy. Kiểm tra lại URL Web App.

## 4. Cấu hình truy cập hiện tại

Manifest giữ nguyên `executeAs: USER_DEPLOYING` và `access: ANYONE_ANONYMOUS` để không làm thay đổi cách trang gia phả đang được công khai. Người chưa đăng nhập chỉ được đọc dữ liệu phả hệ cơ bản; mọi thao tác ghi phải có phiên hợp lệ.

Nếu muốn trang chỉ dành cho người được cấp quyền, cần đổi cấu hình triển khai Web App sang nhóm người dùng phù hợp và kiểm thử lại trước khi áp dụng. Không tự ý đổi cấu hình này trong bản V14 vì có thể làm trang hiện tại không truy cập được.

## 5. Lưu ý tài khoản

Bản V14 tiếp tục chấp nhận mật khẩu dạng văn bản thuần trong sheet `Users` để không làm mất khả năng đăng nhập hiện tại. Có thể chuyển từng mật khẩu sang dạng `sha256:<hash>`; chạy hàm `hashPasswordSha256ForMigration` trong Apps Script với mật khẩu cần chuyển để lấy chuỗi hash, sau đó cập nhật ô `Users.password`. Không gửi mật khẩu cho người khác và không đưa mật khẩu vào mã nguồn.

## 6. Chuẩn hóa ID tự động

- Chọn **Chuẩn hóa ID tự động (như bản gốc)** để sắp xếp `Data` theo `generation` tăng dần (thiếu đời xuống cuối), thứ tự phái `Đầu họ`, `Phái Nhất`, `Phái Nhì`, `Phái Ba`, `Phái Bốn` (phái khác theo ABC), nhóm `fid` tăng dần, rồi `order` tăng dần trong từng nhóm (thiếu thứ tự xuống cuối), cuối cùng dùng ID cũ để phá hòa. ID được đánh lại theo thứ tự này; các tham chiếu `fid`/`mid`/`pid` được cập nhật theo mapping mới; `dData` bắt đầu từ 5001 theo thứ tự hiện tại.
- Thao tác không tạo sheet sao lưu, không tạo bảng duyệt trung gian và không hỏi xác nhận. ID nguồn bị trùng sẽ chặn việc chạy để tránh cập nhật liên kết sai.
- Các liên kết được cập nhật là `Data.fid`, `Data.mid`, `dData.pid`. Tham chiếu nằm ngoài hai sheet, hình ảnh, GEDCOM đã xuất hoặc ứng dụng bên ngoài cần được rà soát riêng.

## 7. Giới hạn kiểm thử

Mã nguồn đã được kiểm tra cú pháp JavaScript và đối chiếu tên cột với workbook được cung cấp. Các thao tác thực tế trên Google Apps Script (quyền Drive, tạo file xuất, Web App deployment, đăng nhập và ghi sheet) cần được chạy trên bản sao Google Sheets vì môi trường hiện tại không có quyền thực thi trực tiếp vào dự án Apps Script trực tuyến.
