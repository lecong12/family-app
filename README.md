# Family App - Quản lý gia phả họ Lê Công. Linh An

Ứng dụng web quản lý thành viên, quan hệ gia đình, cây gia phả, sổ gia phả, tin tức, sự kiện và kho tư liệu của dòng họ Lê Công.

## Chức năng

### Gia phả

- Quản lý hồ sơ thành viên, ảnh và thông tin cuộc đời.
- Quản lý quan hệ cha, mẹ, vợ/chồng và con.
- Hiển thị cây gia phả theo thế hệ.
- Tra cứu thành viên và quan hệ gia đình.
- Quản lý nội dung sổ gia phả điện tử.
### Tin tức và tư liệu 
=======
### Tin tức và tư liệu 
- Đăng tin tức và quản lý sự kiện dòng họ.
- Lưu trữ hình ảnh, văn bản, PDF và video.
- Gắn thông tin mô tả cho từng tư liệu.

### Nhập, xuất và đồng bộ...=

- Nhập và xuất dữ liệu CSV, Excel và GEDCOM.
- Đồng bộ dữ liệu với Google Sheets.
- Đồng bộ tất cả trường thành viên hai chiều với giaphatree (Render và Vercel cùng code, cùng MongoDB).
- Xuất PDF sổ gia phả, cây gia phả và phả đồ truyền thống.

### Tài khoản và trợ lý

- Đăng nhập bằng tài khoản và phân quyền người dùng.
- Quản lý hoạt động thay đổi dữ liệu thành viên.
- Tra cứu và thống kê thông tin gia phả.

### Công nghệ.

| Nhóm | Công nghệ |
|---|---|
| Runtime | Node.js 18 trở lên |
| Backend | Express |
| Cơ sở dữ liệu | MongoDB, Mongoose |
| Xác thực | JSON Web Token, bcryptjs |
| Frontend | HTML, CSS, JavaScript trong `public/` |
| Giao diện | Tabler |
| Đồ họa | D3 và các bộ hiển thị phả đồ |
| PDF | `@react-pdf/renderer`, esbuild |
| Tệp tin | Multer, Cloudinary |
| Tích hợp | Google APIs, OpenAI API |
| Kiểm thử | Node.js test runner |

## Cài đặt

### Yêu cầu

- Node.js 18 trở lên
- npm
- MongoDB local hoặc MongoDB Atlas
- Git

### Chạy local

```bash
git clone https://github.com/lecong12/family-app.git
cd family-app
npm ci
npm start
```

Mở `http://localhost:3000`. Khi cần cài lại dependencies mà không dùng lockfile:

```bash
npm install
```

### Biến môi trường

Tạo tệp `.env` ở thư mục gốc:

```dotenv
NODE_ENV=development
PORT=3000
MONGO_URI=
JWT_SECRET=

CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=

GOOGLE_SHEET_ID=
GOOGLE_CLIENT_EMAIL=
GOOGLE_PRIVATE_KEY=

OPENAI_API_KEY=
OPENAI_MODEL=

IMAGE_SYNC_SECRET=
GIAPHATREE_SYNC_URL=https://giaphatree.lecong12.workers.dev/api/member-sync
# SYNC_PEERS=https://giaphatree.lecong12.workers.dev/api/member-sync
# SYNC_INSTANCE_ID=family-app-render
```

### Đồng bộ thành viên với giaphatree

Chỉ có **hai database**: Supabase của giaphatree và MongoDB của family-app.
family-app chạy ở Render (`https://family-app-a02b.onrender.com/`) và Vercel
(`https://holecong.vercel.app/`) với **cùng code và cùng một MongoDB**, nên:

- Đặt **cùng** `IMAGE_SYNC_SECRET` và `GIAPHATREE_SYNC_URL` ở cả Render,
  Vercel và Cloudflare của giaphatree (không commit giá trị thật).
- **Không đặt peer Render ↔ Vercel**: dữ liệu đã chung một MongoDB, hai nơi
  chỉ báo về giaphatree và cùng nhận từ giaphatree. Chống trùng bằng
  `sync_event_id` + LWW vì cả hai cùng ghi một MongoDB.
- `SYNC_PEERS` (tùy chọn, các URL `/api/member-sync` cách nhau dấu phẩy)
  thay cho `GIAPHATREE_SYNC_URL` nếu cần nhiều đầu mối; với cấu trúc hiện
  tại nó chỉ chứa giaphatree. `SYNC_INSTANCE_ID` (tùy chọn, vd
  `family-app-render` / `family-app-vercel`) chỉ để nhận diện nguồn sự kiện
  trong log. Giá trị cũ của `GIAPHATREE_SYNC_URL` trỏ
  `/api/member-image-sync` được tự chuyển sang `/api/member-sync`.

Cách hoạt động:

- Thêm/sửa/xóa thành viên, đổi ảnh, sửa vị trí GPS, gộp hồ sơ và import
  GEDCOM/CSV/Google Sheets ở family-app đều tự báo sang giaphatree
  (`POST /api/member-sync`, header `x-sync-secret`); giaphatree sửa thì báo
  ngược lại cùng endpoint này ở family-app. Bên nhận không báo tiếp
  (chống vòng lặp). Lỗi đồng bộ không làm hỏng thao tác chính, chỉ ghi log
  và trả header `X-Member-Sync` / trường `memberSync`. Thêm/sửa/xóa
  một người, đổi ảnh và sửa GPS **xếp hàng bền vững vào `sync_outbox`
  trước rồi gửi nền ngay** (Vercel dùng `waitUntil`): phản hồi không
  chờ fetch sang giaphatree, header `X-Member-Sync: queued` nghĩa là
  đã xếp hàng và đang gửi nền/thử lại — không mất sửa vì mục đã nằm
  trong MongoDB trước khi trả lời; đổi ảnh trả `imageSynced: 'queued'`
  tương tự. Gửi hụt thì thử lại backoff 10 giây → tối đa 30 phút
  (hẹn thử lại ngay trong tiến trình khi còn thức, worker mỗi phút là
  lưới dự phòng), lúc gửi lại đọc bản mới nhất của người đó/bia mộ.
  Render và Vercel chung MongoDB nên chung hàng đợi; claim nguyên tử
  chống hai nơi gửi trùng. Worker không đánh thức Render: Render ngủ
  sau thời gian không có request như cũ, mục chờ được xử lý khi
  Render thức dậy hoặc ngay ở lần gửi nền của Vercel. Import/full/gộp
  vẫn gửi thẳng chờ báo cáo.
- Xung đột theo **LWW**: bản sửa mới hơn (`sync_updated_at`) thắng; bản cũ
  hơn bị bỏ qua và đếm là conflict; cùng thời gian + cùng `sync_event_id`
  là idempotent. Bản ghi cũ chưa từng đồng bộ được coi như cũ nhất.
  Riêng **ảnh** có mốc LWW riêng: entry gửi kèm `imageUpdatedAt`
  (lưu ở `Member.image_updated_at`), độc lập với `updatedAt` toàn bản
  ghi — bản ghi cũ hơn toàn cục nhưng ảnh mới hơn thì chỉ áp ảnh (không
  đổi `sync_updated_at`), bản ghi mới hơn nhưng ảnh cũ/không rõ mốc
  (`imageUpdatedAt` vắng mặt) thì áp trường khác và giữ ảnh hiện tại.
  Mốc ảnh đang lưu đã rõ thắng ảnh không rõ mốc (kể cả đã xóa ảnh thì
  không hồi sinh); bên gửi muốn ảnh của mình thắng chắc chắn phải gửi
  `imageUpdatedAt` mới hơn mốc đang lưu. Hai ca mốc không phân định
  được — mốc bằng nhau nhưng ảnh khác, và cả hai bên cùng không rõ mốc
  mà ảnh khác — dùng **tie-break tất định**: URL ảnh lớn hơn theo thứ
  tự từ điển thắng (rỗng luôn thua ảnh có link, nên xóa ảnh cần mốc
  mới hơn hẳn), mốc giữ nguyên/không bịa mốc mới; quy tắc chỉ phụ
  thuộc cặp URL nên hai phía cùng áp sẽ hội tụ về một ảnh, full sync
  lặp lại là no-op, không flip-flop và không kẹt vĩnh viễn. Đổi/xóa
  ảnh ở family-app (kể cả import khi ảnh thật sự đổi) đều đóng mốc ảnh
  mới; counts nhận đồng bộ có thêm `imageApplied`.
- Xóa chỉ áp dụng khi `confirmed: true` và mới hơn bản ghi; xóa cứng kèm
  bia mộ (`member_tombstones`) để bản upsert cũ không hồi sinh người đã xóa.
  Đồng bộ toàn bộ (`full`) thiếu người ở một bên **không** xóa người đó.
- Admin bấm **Cài đặt → Đồng bộ với giaphatree** (hoặc gọi
  `POST /api/member-sync/full` bằng JWT admin) để kéo dữ liệu từ giaphatree
  về áp dụng LWW rồi đẩy toàn bộ sang, nhận báo cáo
  khớp / chỉ-family-app / chỉ-giaphatree / applied / conflict từng đầu mối.
- File ảnh Cloudinary cũ chỉ bị xóa sau khi giaphatree đã nhận link mới
  (hoặc khi chưa cấu hình đồng bộ).
- Endpoint cũ `POST /api/member-image-sync` vẫn giữ tương thích ngược
  (không đổi `sync_updated_at`), nhưng đồng bộ mới dùng
  `/api/member-sync` (ảnh nằm trong `fields.image`, mốc ảnh ở
  `imageUpdatedAt`). Endpoint cũ nhận `imageUpdatedAt` tùy chọn và
  đóng đúng mốc đó (validate như member-sync: ISO hợp lệ, không tương
  lai quá 1 ngày); nhận lại cùng ảnh hiện tại thì không bump
  `image_updated_at`; chỉ bump = thời điểm nhận khi ảnh thật đổi mà
  không có mốc gửi kèm; mốc gửi kèm cũ hơn mốc đang lưu bị bỏ qua
  (`applied: false`), bằng mốc thì tie-break URL như trên.

Trường đồng bộ hai chiều (canonical, cùng tên ở hai phía):

| Nhóm | Trường |
|---|---|
| Hồ sơ | `full_name`, `other_names`, `gender` (`Nam`/`Nữ`), `birth_date`, `death_date`, `is_live`, `address`, `phone`, `job`, `biography`, `note`, `image` (link Cloudinary `family-app/members` hoặc rỗng) |
| Quan hệ | `fid`, `mid`, `pid` (rỗng = `null`), `sheet_source` (`Data`/`dData`), `generation`, `order`, `branch` |
| Âm lịch | `birth_calendar`, `birth_lunar_year/month/day/is_leap`, `death_calendar`, `death_lunar_year/month/day/is_leap`, `death_anniv_lunar_month/day/is_leap` |
| GPS | `latitude`, `longitude`, `gps_province`, `gps_province_code`, `gps_ward`, `gps_ward_code`, `gps_hamlet`, `gps_precision` |

Trường chỉ giaphatree có **không đồng bộ** và không bị ghi đè: `vai_tro`
(suy từ `sheet_source`), `thong_tin_chong`, `noi_cong_tac`, `hoc_vi`,
`hoc_ham`, `giai_thuong`, `ngay_gio_am`, `chua_xac_minh`, `hien_thi_in`,
`xac_nhan`, `noi_an_tang`, `link_ban_do`.

Chỉ cấu hình tích hợp đang sử dụng. Không commit `.env` hoặc secret.

## Lệnh

| Lệnh | Chức năng |
|---|---|
| `npm ci` | Cài dependencies từ lockfile |
| `npm install` | Cài hoặc cập nhật dependencies |
| `npm start` | Chạy ứng dụng |
| `npm run build` | Build các bộ xuất PDF |
| `npm test` | Chạy bộ kiểm thử |

## Kiến trúc

```text
Trình duyệt
    |
    v
public/ - giao diện và tài nguyên tĩnh
    |
    v
server.js - Express và kết nối MongoDB
    |
    +-- routes/ - API theo miền chức năng
    +-- models/ - schema Mongoose
    +-- middleware/ - xác thực và tải tệp
    +-- utils/ - xử lý nghiệp vụ và tích hợp
    |
    v
MongoDB
```

Các API có thể kết nối Cloudinary, Google Sheets và OpenAI.

## Cấu trúc thư mục

```text
family-app/
  server.js
  package.json
  package-lock.json
  routes/
  models/
  middleware/
  utils/
  scripts/
  public/
  test/
  APPSCRIPGIAPHA/
  vercel.json
  render.yaml
```

## Triển khai...

Repository có cấu hình cho Vercel và Render.

Trước khi triển khai:

1. Kiểm tra branch, commit và biến môi trường.
2. Cấu hình `MONGO_URI` và các secret bắt buộc.
3. Chạy `npm run build` và `npm test`.
4. Sao lưu MongoDB nếu thay đổi dữ liệu hoặc schema.
5. Kiểm tra endpoint `/health` và `/status`.

## Kiểm thử

```bash
npm test
npm run build
```

Bộ kiểm thử nằm trong thư mục `test/`. Thêm test cho logic hoặc luồng bị ảnh hưởng khi sửa chức năng.

## Tài liệu kỹ thuật

Xem [Land.md](./Land.md) để biết yêu cầu, nguyên tắc bảo toàn dữ liệu, tiêu chí nghiệm thu và lộ trình phát triển.
