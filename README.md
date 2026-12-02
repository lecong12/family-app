# Quản lý gia phả họ Lê Công - Yhoon Linh An


Ứng dụng hỗ trợ quản lý thành viên, quan hệ gia đình, tin tức và sự kiện của dòng họ.

## Chức năng chính

- **Quản lý thành viên:** Thêm, xem, sửa và xóa thông tin; có thể thêm con trực tiếp từ biểu mẫu sửa, tạo nhanh vợ/chồng trong ô quan hệ hoặc mở biểu mẫu đầy đủ để thêm vợ cho người chưa có vợ. Với thành viên nam, có thể thêm nhiều vợ; thứ tự vợ dựa theo trường `order`.
- **Giao diện quản trị:** Bố cục Tabler có sidebar thích ứng với điện thoại, dashboard thống kê và chế độ sáng/tối trong Cài đặt.
- **Cây gia phả:** Xem các mối quan hệ và lọc thành viên theo đời; có thể chuyển giữa cây D3 hiện tại và phả đồ Family Chart. Phả đồ mới chỉ đọc, dùng dữ liệu cha, mẹ, vợ/chồng và con hiện có; cây D3 vẫn được giữ làm lựa chọn dự phòng.
- **Tra cứu quan hệ:** Gõ tên hoặc chọn hai thành viên từ danh sách gợi ý trong tab **Phả hệ** để xem quan hệ theo dòng cha đã ghi nhận, tổ tiên chung và sơ đồ các thế hệ trung gian; không mở thêm nhánh mẹ khi đã có nhánh cha. Khi dữ liệu xác nhận hai người là con của hai anh em trai, ứng dụng ghi rõ quan hệ anh em con chú con bác và ông nội chung.
- **Sổ gia phả điện tử:** Trình bày gia phả theo dạng sách lật trang, sắp xếp theo thứ bậc.
- **Tin tức và sự kiện:** Đăng và quản lý thông báo, tin tức của dòng họ.
- **Nhập và đồng bộ dữ liệu:** Nhập CSV, đồng bộ với Google Sheets.
- **Phân quyền:** Hỗ trợ các vai trò Chủ sở hữu, Quản trị viên, Trưởng phái và Khách.
- **Thống kê:** Hiển thị bảng điều khiển với các biểu đồ và số liệu tổng quan.m
- **Trợ lý tra cứu gia phả:** Hỏi bằng tiếng Việt về số thành viên, thế hệ, hồ sơ thiếu ngày sinh, con cái và quan hệ đã được ghi nhận.
- **Hồ sơ cuộc đời:** Lưu tiểu sử, quá trình công tác, đóng góp và kỷ niệm của từng thành viên; nội dung được hiển thị trong hồ sơ thành viên và đồng bộ cùng dữ liệu.
- **Kho tư liệu lịch sử:** Lưu và phân loại gia phả cổ, sắc phong, văn bản, ảnh và video theo thời kỳ, đời, chi phái và thành viên liên quan.

### Xuất PDF gia phả

Trong tab **Sổ gia phả**, Admin/Owner chọn **In / PDF** để in hoặc lưu các trang đang hiển thị thành PDF; nội dung được lấy trực tiếp từ từng trang của sách lật, giữ nguyên bìa, trang lót, nền giấy, kiểu chữ và số trang. Chọn **Save as PDF / Lưu dưới dạng PDF** trong hộp thoại in của trình duyệt.

Các tùy chọn xuất PDF nhiều phần nằm tại nút **Xuất PDF** trong tab **Cây gia phả**. Sơ đồ cây mặc định được dàn trên một trang lớn khổ tự tính; có thể chuyển sang nhiều trang A4 theo đời, thêm thành viên chưa nối vào cây, thêm cây thư mục và chọn hình nền mờ Phượng/Rồng. Sơ đồ trình bày đời trước ở phía trên, đời sau xuống dưới; thứ tự anh chị em và các nhánh con bác/con chú lấy theo trường `Order`. Các phần khác gồm bìa, mục lục, phả ký, thống kê, phả hệ phân nhóm theo đời, dâu/rể, hồ sơ, ảnh, phụ lục; có thể chọn khổ giấy, mật độ sơ đồ và font tiếng Việt. Chức năng này tách biệt với bản PDF sao chép trang Sổ gia phả. PDF không chứa địa chỉ hoặc số điện thoại cá nhân.

Trong tab **In ấn**, mục **Phả đồ truyền thống** bố trí theo cây gia đình: cụm cha mẹ nằm trên các nhánh con, các nhánh được nhóm theo phái/chi và `Order`, có nhãn chi khi bắt đầu nhánh mới và một đường nối dọc từ trung điểm đường nối cha mẹ xuống thanh phân nhánh các con. Thẻ thành viên hình chữ nhật đứng, tên dài tự xuống dòng để giảm chiều rộng tổng thể. Có thể xuất một poster liên tục hoặc chia thành nhiều tờ A0 ngang có phần chồng mép để ghép. Poster liên tục vượt giới hạn kích thước PDF sẽ được thu tỷ lệ đồng đều để vẫn xuất trên một trang; bản ghép A0 giữ nguyên tỷ lệ. Các gia đình có nhiều vợ/chồng được giữ cạnh nhau. Có thể bật/tắt năm sinh/mất, đời, viền, nền hoa văn, rồng và hoành phi; tùy chọn gần nhất được lưu trên trình duyệt. Có thể chạy **Kiểm tra bố cục** để xem trước; nếu nhấn **Xuất PDF** trước, ứng dụng sẽ tự kiểm tra. Ứng dụng chặn xuất nếu ID thành viên thiếu/trùng. Chức năng này dùng bộ xuất riêng, không thay đổi các kiểu PDF hiện có.

Admin/Owner quản lý nội dung cố định tại **Cài đặt → Nội dung sổ gia phả**. Lời nói đầu, phả ký/lịch sử dòng họ, ngoại phả, phụ khảo và thông tin dòng họ được lưu trong MongoDB; nội dung được tự động lấy khi xuất PDF. Người dùng đã đăng nhập có thể đọc nội dung qua `GET /api/clan-book-content`, nhưng chỉ Admin/Owner được cập nhật bằng `PUT /api/clan-book-content`.

## Phân quyền và tài khoản.

Đặt biến môi trường `JWT_SECRET` thành chuỗi bí mật ngẫu nhiên dài ít nhất 32 ký tự cho từng môi trường. Máy chủ sẽ không khởi động nếu thiếu khóa hoặc khóa quá ngắn. Không dùng khóa mẫu và không đưa secret vào Git. 1234

Đăng ký tài khoản công khai đã tắt. Admin/Owner có thể tạo tài khoản trong **Cài đặt → Quản lý tài khoản**; tài khoản mới được cấp mật khẩu ngẫu nhiên gồm 3 chữ số (có thể bắt đầu bằng số 0) và quyền xem. Mật khẩu mới khi đặt lại cũng gồm 3 chữ số. Mật khẩu chỉ hiển thị một lần sau khi tạo hoặc đặt lại. Tài khoản viewer cũ chưa được duyệt sẽ bị chặn cho đến khi Admin/Owner chọn **Cấp quyền**. Quyền có thể bị thu hồi bất kỳ lúc nào. Máy chủ xác thực tài khoản hiện tại trên mỗi yêu cầu API, vì vậy việc xóa tài khoản, thu hồi quyền hoặc đổi vai trò có hiệu lực ngay cả khi người dùng còn token cũ.

Tài khoản được cấp quyền chỉnh sửa theo phái có thể thêm, sửa và tải ảnh lên cho thành viên thuộc phái được giao. Admin/Owner có thể chỉnh sửa ở mọi phái. Máy chủ xác minh quyền khi tải ảnh lên và khi thêm, sửa hoặc xóa thành viên; việc kiểm tra không chỉ dựa vào giao diện.

Khi dùng chung gia phả, chỉ cấp tài khoản cho người thân được phép xem hoặc chỉnh sửa. Không chia sẻ thông tin đăng nhập.

## Trợ lý tra cứu gia phả

Sau khi đăng nhập, nút **ChatGPT gia phả** xuất hiện ở góc dưới màn hình. Có thể hỏi tổng số thành viên, số đời, đời cao nhất, thống kê theo đời/phái; tìm theo đời, phái, giới tính hoặc năm sinh; danh sách người còn sống/đã mất; thành viên thiếu ngày sinh, ngày mất, ảnh, nghề nghiệp, phái hoặc liên kết cha mẹ; thông tin ngày sinh/ngày mất/tình trạng/nghề nghiệp của một người; cha mẹ, vợ/chồng, anh chị em, con, tổ tiên, hậu duệ và quan hệ giữa hai thành viên; số gia đình được ghi nhận; số nam giới có vợ hoặc có đúng một, hai, ba (hay nhiều hơn) vợ. Số đời được đánh từ tổ tiên xuống hậu duệ, nên đời thứ 1 là đời cao nhất. Quan hệ huyết thống được diễn đạt theo nhánh nội/ngoại khi liên kết cha mẹ đủ rõ, ví dụ ông/bà nội/ngoại, cụ nội/ngoại, bác/cô bên nội, cậu/dì bên ngoại và cháu. Ví dụ: “Có bao nhiêu người thuộc phái Nhì?”, “Đời cao nhất là đời nào?”, “Có bao nhiêu người có 2 vợ?”.

Đây là trợ lý tra cứu chỉ đọc, không tự thêm hoặc sửa dữ liệu. Ứng dụng trả lời bằng quy tắc và dữ liệu gia phả trước; nếu chưa hiểu câu hỏi, máy chủ có thể dùng OpenAI API (ChatGPT) để diễn giải câu hỏi và hồ sơ liên quan. Khi gọi OpenAI, ứng dụng chỉ gửi câu hỏi cùng một số hồ sơ liên quan gồm họ tên, giới tính, đời, phái và liên kết gia đình; không gửi địa chỉ, số điện thoại, nghề nghiệp, ảnh hoặc ngày sinh/ngày mất. Dữ liệu này được gửi tới dịch vụ OpenAI để xử lý theo chính sách của OpenAI. Hãy cấu hình `OPENAI_API_KEY` trong môi trường máy chủ hoặc Vercel; không đưa khóa vào mã nguồn hay trình duyệt. Mặc định dùng model `gpt-4o-mini`; có thể đổi bằng biến `OPENAI_MODEL`. Cần có API key và thanh toán OpenAI API riêng; gói ChatGPT không tự bao gồm API. Câu trả lời quan hệ và thống kê được ưu tiên tính bằng quy tắc nội bộ; AI có thể sai, nên đối chiếu câu trả lời với hồ sơ.

### Bật ChatGPT cho trợ lý gia phả

1. Đăng nhập [OpenAI Platform](https://platform.openai.com/) và mở [trang API keys](https://platform.openai.com/api-keys). Tạo một secret key trong project của bạn và sao chép ngay khi được hiển thị. Nếu project chưa bật thanh toán API, hãy thiết lập thanh toán trong OpenAI Platform; gói ChatGPT không bao gồm chi phí API.
2. Thêm key vào **biến môi trường của máy chủ đang chạy API** — không thêm vào trình duyệt, `public` hoặc Git:
   - **Render:** mở Web Service → **Environment** → **Add Environment Variable**; nhập `OPENAI_API_KEY` làm Key và secret key vừa tạo làm Value.
   - **Vercel:** mở Project → **Settings** → **Environment Variables**; thêm `OPENAI_API_KEY` làm Name, dán secret key làm Value và chọn môi trường triển khai cần dùng.
3. Lưu cấu hình và triển khai lại ứng dụng để máy chủ nhận biến mới. Nếu ứng dụng dùng `OPENAI_MODEL`, có thể thêm biến đó; mặc định là `gpt-4o-mini`.
4. Đăng nhập website, mở nút **ChatGPT gia phả** và hỏi câu cần diễn giải bằng AI. Các câu hỏi được quy tắc nội bộ trả lời sẽ không gọi ChatGPT. Nếu câu hỏi cần ChatGPT nhưng chưa cấu hình key, trợ lý sẽ báo máy chủ chưa được cấu hình.

Không gửi secret key qua chat, không chụp ảnh màn hình có lộ key và không commit key vào repository. Nếu key bị lộ, hãy thu hồi key đó trên OpenAI Platform và tạo key mới.

Thống kê gia đình đếm các cặp vợ/chồng hoặc cặp cha mẹ có liên kết được ghi nhận, còn thống kê vợ dựa vào liên kết vợ/chồng và giới tính trong hồ sơ. Cách xưng hô được suy ra từ liên kết cha mẹ; phân biệt bác/chú bên nội dùng thứ tự anh chị em nếu hồ sơ có ghi trường `order`, nếu không sẽ trả lời “bác/chú ruột” thay vì đoán. Nếu không tìm thấy liên kết, trợ lý sẽ nói rõ rằng dữ liệu có thể chưa đủ, không kết luận các thành viên không có quan hệ. Tài khoản chưa được liên kết với hồ sơ thành viên nên chưa thể trả lời “tôi thuộc đời nào”.

## Kho tư liệu lịch sử dòng họ

Mở tab **Tư liệu** để xem, tìm kiếm và lọc tài liệu theo loại. Mỗi mục có thể ghi tên, mô tả/nguồn, thời kỳ, đời, chi/phái và gắn với một thành viên trong gia phả. Hỗ trợ ảnh JPG/PNG/WEBP, PDF và video MP4/MOV, tối đa 25 MB mỗi tệp.

Tư liệu được lưu trên Cloudinary trong thư mục `family-app/archive`; MongoDB lưu thông tin phân loại và liên kết thành viên. Cần cấu hình `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` và `CLOUDINARY_API_SECRET` như phần lưu ảnh. Người xem có thể tra cứu; Admin/Owner và người được giao quản lý phái có thể thêm, sửa hoặc xóa tư liệu trong phạm vi được cấp. Liên kết thành viên và chi/phái được kiểm tra ở máy chủ.

Khi Admin/Owner đồng bộ dữ liệu lên Google Sheets, thông tin kho tư liệu cũng được ghi vào tab `Kho tư liệu lịch sử dòng họ`. Tab này được tạo tự động nếu chưa có; các cột theo schema tư liệu bao gồm mã tư liệu 4 ký tự, thông tin phân loại, liên kết tệp, thông tin Cloudinary và thời gian tạo/cập nhật. `_id` MongoDB vẫn được dùng làm khóa kỹ thuật cho thao tác sửa/xóa. Tab là bản sao lưu metadata và liên kết, không sao chép nội dung tệp từ Cloudinary.

## Đồng bộ với Google Sheets

Để sao lưu được lên Sheets, tài khoản dịch vụ trong `GOOGLE_CLIENT_EMAIL` phải được chia sẻ trực tiếp vào đúng tệp Google Sheets (`GOOGLE_SHEET_ID`) với quyền **Người chỉnh sửa (Editor)**. Quyền xem chỉ cho phép ứng dụng đọc dữ liệu, không đủ để sao lưu. Nếu đã cấp Editor mà vẫn bị từ chối, hãy kiểm tra sheet/vùng ô có đang được bảo vệ không.

### Triển khai lên Render

Có thể tạo Web Service từ Blueprint `render.yaml` ở thư mục gốc repository. Nếu tạo Web Service thủ công, chọn runtime **Node**, đặt Build Command là `npm ci` và Start Command là `npm start`; Root Directory để trống nếu repository này là thư mục gốc.

Trong **Environment** của Render, cấu hình:

- `JWT_SECRET`: chuỗi bí mật ngẫu nhiên dài ít nhất 32 ký tự. Nếu thiếu hoặc ngắn hơn, server sẽ thoát ngay khi khởi động.
- `MONGO_URI`: MongoDB connection string. Cho phép Render kết nối trong MongoDB Atlas Network Access (ví dụ `0.0.0.0/0`, nếu chính sách bảo mật của bạn cho phép).
- `OPENAI_API_KEY`: tùy chọn; chỉ cần nếu muốn dùng ChatGPT trong trợ lý gia phả.

Sau khi lưu biến môi trường, triển khai lại service. Có thể kiểm tra server bằng endpoint `/status`; endpoint `/health` sẽ báo database chưa kết nối nếu `MONGO_URI` chưa được cấu hình hoặc Atlas từ chối kết nối.

### Tự động đồng bộ trên Vercel

Vercel Cron gọi endpoint đồng bộ mỗi ngày lúc 15:00 giờ Việt Nam (08:00 UTC). Ứng dụng sao lưu sau mỗi 7 ngày và nạp dữ liệu sau mỗi 3 ngày, tính từ lần chạy thành công gần nhất. Trạng thái lịch được lưu trong MongoDB. Ở lần chạy cron đầu tiên, cả hai tác vụ đều đến hạn.

Trước khi triển khai, hãy thêm biến môi trường `CRON_SECRET` vào cấu hình Production trên Vercel. Secret này dùng để bảo vệ endpoint cron; không đưa giá trị vào mã nguồn.

Kết quả mỗi lần chạy được ghi trong mục **Hoạt động gần đây** và Vercel Function Logs. Tác vụ chạy tự động không hiển thị thông báo bật lên trên trình duyệt.

### Hiển thị phiên bản deploy trên Vercel

Footer bắt đầu ở `V 1.1.0`; mỗi deployment Production thành công tiếp theo tăng phiên bản một đơn vị, chuyển `V 1.1.9` thành `V 1.2.0`. Ứng dụng ghi nhận deployment Production hiện tại làm mốc trong MongoDB vào lần đầu tải trang sau khi bật tính năng. Tải lại trang, deployment Preview hoặc deployment thất bại không làm tăng phiên bản.

1. Tạo Vercel Access Token giới hạn trong project này tại [Account Tokens](https://vercel.com/account/tokens); sao chép token khi Vercel hiển thị.
2. Trong Vercel, mở **Project → Settings → Environment Variables** và thêm `VERCEL_ACCESS_TOKEN` với token làm giá trị. Chỉ bật cho **Production**.
3. Trong **Project → Settings → Environment Variables**, bật **Enable access to System Environment Variables** để ứng dụng nhận `VERCEL_PROJECT_ID`. `VERCEL_ENV` cũng được Vercel cung cấp để phân biệt Production với Preview.
4. Lưu cấu hình và triển khai lại Production. Không đưa token vào mã nguồn, Git hoặc trình duyệt.

### Nạp dữ liệu từ Google Sheets

Chức năng nạp chỉ dành cho Admin/Owner và thay thế toàn bộ danh sách thành viên trong database bằng dữ liệu từ Google Sheets. Thành viên còn trên Sheets nhưng đã bị xóa trực tiếp khỏi database sẽ được nạp trở lại; thay đổi chỉ có trong database cần được đồng bộ lên Sheets trước khi nạp.

Dòng không có mã thành viên lẫn họ tên sẽ được bỏ qua. Dòng có mã nhưng thiếu họ tên sẽ bị từ chối. Trước khi thay thế dữ liệu, ứng dụng kiểm tra danh sách mới và thực hiện trong transaction MongoDB. Nếu sheet trống, có ID trùng hoặc transaction thất bại, dữ liệu thành viên hiện tại được giữ nguyên. MongoDB cần hỗ trợ transaction (replica set hoặc sharded cluster).

ID trong database là mã thành viên được dùng trên website, file CSV và Google Sheets; ứng dụng không đánh lại ID theo thứ tự card. Khi đồng bộ lên Google Sheets, ứng dụng dùng ID và nguồn sheet đã lưu để xác định nơi ghi. Nếu không thể xác định sheet nguồn an toàn, thao tác sẽ dừng trước khi ghi để tránh ghi sai cấu trúc hoặc xóa nhầm dữ liệu.

Thêm, sửa và xóa thành viên trên website được đồng bộ lên Google Sheets khi đã cấu hình kết nối. Trên Vercel, thao tác thêm/sửa trả kết quả ngay sau khi lưu database và tiếp tục đồng bộ Sheets ở nền; nếu đồng bộ lỗi, máy chủ ghi lỗi để kiểm tra trong Function Logs. Trước khi nạp lại từ Sheets, hãy bảo đảm các thay đổi đã được đồng bộ. Nếu đồng bộ khi xóa thất bại, ứng dụng vẫn giữ việc xóa trong database nhưng báo lỗi đồng bộ; hãy đồng bộ database lên Sheets trước khi nạp lại từ Sheets để tránh khôi phục thành viên đã xóa.

Hồ sơ cuộc đời được lưu trong cột `biography` của CSV và Google Sheets. Trên sheet `Data`, cột này nằm ở Q ngay sau cột ảnh P; trên `dData`, cột này nằm ở P ngay sau cột ảnh O. Nếu vị trí đó đã được sử dụng, ứng dụng chèn một cột để đẩy các cột hiện có sang phải và chuyển dữ liệu biography đã có về đúng vị trí. Khi nạp từ sheet cũ chưa có cột này, hồ sơ cuộc đời đã có trong database được giữ lại cho thành viên cùng ID.

### Nhập CSV

Nhập CSV chỉ thêm mới hoặc cập nhật thành viên theo ID; thành viên không có trong file sẽ không bị xóa. Chức năng này chỉ dành cho Admin/Owner.

## Tải ảnh thành viên hàng loạt

Trong tab **Thành viên**, chọn **Ảnh hàng loạt** để chọn thư mục ảnh trên máy tính hoặc chọn nhiều ảnh trên điện thoại. Mã thành viên có trong biểu mẫu **Sửa thành viên** hoặc cột `id` của file CSV đã xuất. Tên tệp phải trùng chính xác với mã thành viên, ví dụ `M12345.jpg`.

Danh sách xem trước đánh dấu ✓ cho mã đã có ảnh trên website và ↑ cho ảnh chưa tải. Các dấu này chỉ hiển thị trên website, không thay đổi tệp gốc. Công cụ cũng đánh dấu tệp không khớp, trùng mã, lớn hơn 10 MB hoặc nằm ngoài phạm vi quyền. Thành viên đã có ảnh được tự động bỏ qua.

Chỉ ảnh JPG, PNG hoặc WEBP khớp duy nhất với mã thành viên, thuộc thành viên chưa có ảnh và được phép chỉnh sửa mới được tải lên. Ảnh cũ không bị thay trong quá trình này. Khả năng chọn thư mục phụ thuộc vào trình duyệt và thiết bị; nếu không nhận được tệp, hãy chọn nhiều ảnh thay thế.

## Lưu ảnh trên Cloudinary

Ảnh thành viên, ảnh bài viết và tư liệu lịch sử được máy chủ tải lên bằng các biến môi trường `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` và `CLOUDINARY_API_SECRET`. Các thư mục lần lượt là `family-app/members`, `family-app/posts` và `family-app/archive`.

URL ảnh được lưu trực tiếp trong MongoDB và website tải ảnh từ URL đó. Vì vậy, ảnh bài viết vẫn có thể hiển thị dù không còn nằm trong tài khoản Cloudinary hiện tại; URL đã lưu có thể thuộc tài khoản cloud cũ. Khi kiểm tra trên Cloudinary, hãy xem thư mục `posts` bên trong `family-app` và đối chiếu cloud name trong hostname của URL ảnh với `CLOUDINARY_CLOUD_NAME` đang cấu hình trên môi trường triển khai.

Trong cây gia phả, ảnh thành viên được hiển thị trong khung dọc cùng kích thước. Ảnh được phóng vừa khung và cắt phần thừa từ giữa để ảnh dọc, ngang hoặc có độ phân giải khác nhau không làm thay đổi kích thước thẻ hay bị kéo méo.

Trong nhóm vợ chồng, nếu có một vợ thì chồng hiển thị bên trái và vợ bên phải. Nếu có nhiều vợ, vợ được sắp theo `order`: vợ đầu tiên bên trái chồng, các vợ tiếp theo bên phải.

## Kiểm tra tính nhất quán dữ liệu gia phả

Admin/Owner có thể mở **Cài đặt → Kiểm tra dữ liệu gia phả** để xem các vấn đề như:

- Mã thành viên bị trùng hoặc bị thiếu.
- Không tìm thấy thành viên được liên kết làm cha, mẹ hoặc vợ/chồng.
- Quan hệ tự trỏ hoặc vòng lặp cha/mẹ.
- Đời không hợp lệ hoặc không theo thứ tự.
- Ngày tháng không hợp lệ, ngày mất trước ngày sinh hoặc trạng thái còn sống mâu thuẫn với ngày mất.

Chỉ các định dạng ngày được nhận diện chắc chắn mới được so sánh; ngày ghi tự do sẽ được bỏ qua. Quan hệ vợ/chồng được suy ra từ một phía của `pid`, không bắt buộc lưu liên kết hai chiều. Báo cáo chỉ đọc, không tự sửa hoặc từ chối dữ liệu hiện có.

Có thể tải báo cáo CSV đầy đủ từ bảng kết quả. Hai API `GET /api/members/diagnostics` và `GET /api/members/diagnostics.csv` đều yêu cầu đăng nhập và quyền Admin/Owner. Response của API danh sách thành viên không thay đổi.

Ngày sinh được hiểu theo dương lịch; ngày mất được hiểu theo âm lịch Việt Nam. Ngày giỗ sắp tới được chuyển sang ngày dương tương ứng để hiển thị trong vòng 30 ngày. Nhập ngày mất theo định dạng `DD/MM/YYYY` hoặc chỉ nhập năm. Ngày trong tháng nhuận hiện được lặp theo tháng âm lịch thường vì schema cũ không lưu cờ tháng nhuận.

GEDCOM lưu ngày dương tương ứng ở trường chuẩn và giữ chuỗi ngày âm gốc trong tag `_DEATH_LUNAR`; CSV giữ nguyên dữ liệu gốc.

## Sử dụng lệnh `git up`

Trên máy đã cấu hình alias Git `up`, chạy lệnh sau để xem trạng thái, thêm toàn bộ thay đổi, tạo commit với nội dung mặc định `cập nhật` và đẩy mã nguồn:

```bash
git up
```

Có thể chỉ định nội dung commit:

```bash
git up "Sửa lỗi nhập dữ liệu"
```

Alias Git được lưu trong cấu hình người dùng trên từng máy và không đi kèm repository. Hãy cấu hình alias riêng trên mỗi máy cần sử dụng.
Chốt để nâng cấp giao diện
