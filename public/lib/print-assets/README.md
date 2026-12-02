# Thư viện tài nguyên in

Thư mục này chứa tài nguyên dùng chung cho PDF và các bản in:

- `fonts/`: font chữ
- `decorations/`: họa tiết rồng, hoa văn và hình trang trí
- `manifest.json`: danh sách tài nguyên theo đường dẫn công khai
- `*.mjs`: module runtime cho React-PDF

Đường dẫn công khai: `/lib/print-assets`.

Khi thay tài nguyên mới, ưu tiên cập nhật cả file SVG nguồn và module `.mjs` tương ứng nếu React-PDF cần đường dẫn vector nội tuyến.

PDF phả đồ truyền thống lấy vùng hoành phi, rồng chầu và họa tiết từ vùng `viewBox` `700 65 2200 500` của `dragon.svg`; nội dung chữ trong vùng này được thay bằng tiêu đề của PDF. Giữ nguyên bố cục trang trí trong vùng đó và chỉ dùng SVG làm hình nền.
