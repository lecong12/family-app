# Nâng cấp Gia phả họ Lê Công – Apps Script V13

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
7. **Duyệt sửa có sao lưu**: tạo sheet `DUYET_SUA`; chỉ áp dụng dòng `APPROVED`, kiểm tra giá trị hiện tại trước khi ghi và sao lưu `Data`, `dData` trước khi áp dụng.
8. **Chuẩn hóa ID có duyệt và sao lưu**: tạo bảng `CHUAN_HOA_ID` để rà từng bản ghi; chỉ dòng đặt `APPROVED` mới được áp dụng. ID phải là số nguyên dương và duy nhất sau khi đổi. Hệ thống cập nhật các tham chiếu nội bộ `Data.fid`, `Data.mid`, `dData.pid`, đồng thời tạo bản sao đầy đủ của `Data` và `dData`. Nếu ID cũ bị trùng, dữ liệu nguồn thay đổi sau khi lập bảng, hoặc ID mới gây trùng, thao tác bị chặn. Tham chiếu nằm ngoài hai sheet không được tự cập nhật.
9. **Xuất GEDCOM/CSV/XML**: lấy giới tính từ trường `gender`, không suy luận giới tính theo ngưỡng ID; CSV có header, ngoặc kép/escape dấu phẩy và dấu ngoặc kép; CSV chuẩn giữ bộ cột tương thích và lấy `pid` phối ngẫu từ `dData`.
10. **Đồng bộ liên kết an toàn**: mục 5 điền tên phối ngẫu từ `dData` vào các ô trống của `Data.check_pid` và tô màu chữ theo giới tính phối ngẫu đầu tiên. Giá trị `check_pid` đã có sẵn và công thức được giữ nguyên; thao tác này không mở `KIEM_TOAN` và không sửa `dData.check_pid`.

## 2. Những file được thay đổi

- `Code.js`: đọc dữ liệu, đăng nhập/phiên, thêm/sửa/xóa an toàn, ánh xạ header.
- `Menutonghop.js`: menu V13, kiểm toán, duyệt sửa, xuất GEDCOM/CSV/XML.
- `javascript.html`: gửi token khi thao tác ghi; xóa dữ liệu riêng tư khỏi bộ nhớ trình duyệt khi đăng xuất.
- `xmlbalkan.js`: bỏ khai báo trùng `generateFullGiaPhaXML`; giữ hàm escape tương thích.

Các file giao diện còn lại và `.clasp.json` được giữ lại.

## 3. Cài đặt bằng clasp

**Không push thẳng lên bản đang phục vụ trước khi thử trên bản sao.**

1. Tạo bản sao Google Sheets đang dùng: `Tệp → Tạo bản sao`.
2. Mở Apps Script của bản sao, lấy ID dự án từ URL dạng `https://script.google.com/.../projects/PROJECT_ID/edit`.
3. Giải nén thư mục dự án V13 vào máy. Mở `.clasp.json` và thay `scriptId` bằng ID dự án của bản sao để thử nghiệm.
4. Mở PowerShell tại thư mục có `.clasp.json`:

```powershell
npm install -g @google/clasp
clasp login
clasp status
clasp push
```

5. Mở Apps Script của bản sao, kiểm tra danh sách file và chạy `kiemTraToanBoGiaPha_V13` lần đầu nếu cần cấp quyền. Mở lại Google Sheets, tải lại trang và chọn `🌳 Quản lý gia phả → 1. Kiểm toán toàn bộ dữ liệu`.
6. Kiểm tra sheet `KIEM_TOAN`. Bản kiểm toán không ghi vào `Data` hoặc `dData`.
7. Thử đăng nhập, thêm/sửa/xóa trên bản sao; kiểm tra cả tài khoản `SuperAdmin` và `Editor`. Thử xóa một người đang có con/phối ngẫu để xác nhận hệ thống chặn.
8. Khi thử nghiệm đạt yêu cầu, cập nhật `scriptId` về dự án chính và `clasp push` vào dự án chính.
9. Nếu đang dùng Web App deployment: Apps Script → **Deploy → Manage deployments → Edit** → chọn **New version** → Deploy. Kiểm tra lại URL Web App.

## 4. Cấu hình truy cập hiện tại

Manifest giữ nguyên `executeAs: USER_DEPLOYING` và `access: ANYONE_ANONYMOUS` để không làm thay đổi cách trang gia phả đang được công khai. Người chưa đăng nhập chỉ được đọc dữ liệu phả hệ cơ bản; mọi thao tác ghi phải có phiên hợp lệ.

Nếu muốn trang chỉ dành cho người được cấp quyền, cần đổi cấu hình triển khai Web App sang nhóm người dùng phù hợp và kiểm thử lại trước khi áp dụng. Không tự ý đổi cấu hình này trong bản V13 vì có thể làm trang hiện tại không truy cập được.

## 5. Lưu ý tài khoản

Bản V13 tiếp tục chấp nhận mật khẩu dạng văn bản thuần trong sheet `Users` để không làm mất khả năng đăng nhập hiện tại. Có thể chuyển từng mật khẩu sang dạng `sha256:<hash>`; chạy hàm `hashPasswordSha256ForMigration` trong Apps Script với mật khẩu cần chuyển để lấy chuỗi hash, sau đó cập nhật ô `Users.password`. Không gửi mật khẩu cho người khác và không đưa mật khẩu vào mã nguồn.

## 6. Chuẩn hóa ID an toàn

- Tạo bảng xem trước không ghi vào `Data` hoặc `dData`. Các ID thiếu/không hợp lệ có ID gợi ý; người dùng phải rà soát và tự đặt `APPROVED`.
- Chỉ chấp nhận ID mới là số nguyên dương an toàn. ID nguồn phải duy nhất trong cả `Data` và `dData` nếu cần đổi; ID trùng sẽ bị chặn vì không thể suy đoán an toàn các tham chiếu.
- Trước khi ghi, hệ thống xác nhận dòng nguồn chưa thay đổi, kiểm tra ID đích không trùng sau khi áp dụng, và phát hiện công thức ở các ô cần sửa để tránh ghi đè.
- Tạo bản sao đầy đủ `Data` và `dData` trước khi ghi. Không xóa các bản sao lưu; hãy thử trên bản sao workbook trước khi chạy trên dữ liệu chính.
- Chỉ cập nhật liên kết trong `Data.fid`, `Data.mid`, `dData.pid`. Các tham chiếu trong sheet khác, hình ảnh, GEDCOM đã xuất hoặc ứng dụng bên ngoài cần được rà soát riêng.
- Bảng `CHUAN_HOA_ID` được giữ lại làm lịch sử sau khi áp dụng. Đổi tên hoặc xóa bảng này sau khi hoàn tất nếu muốn tạo một lượt xem trước mới.

## 7. Giới hạn kiểm thử

Mã nguồn đã được kiểm tra cú pháp JavaScript và đối chiếu tên cột với workbook được cung cấp. Các thao tác thực tế trên Google Apps Script (quyền Drive, tạo file xuất, Web App deployment, đăng nhập và ghi sheet) cần được chạy trên bản sao Google Sheets vì môi trường hiện tại không có quyền thực thi trực tiếp vào dự án Apps Script trực tuyến.
