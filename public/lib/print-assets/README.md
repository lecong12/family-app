# Thư viện tài nguyên in

Thư mục này chứa tài nguyên dùng chung cho PDF và các bản in:

- `fonts/`: font chữ
- `decorations/`: họa tiết rồng, hoa văn và hình trang trí
- `manifest.json`: danh sách tài nguyên theo đường dẫn công khai
- `*.mjs`: module runtime cho React-PDF

Đường dẫn công khai: `/lib/print-assets`.

Khi thay tài nguyên mới, ưu tiên cập nhật cả file SVG nguồn và module `.mjs` tương ứng nếu React-PDF cần đường dẫn vector nội tuyến.
