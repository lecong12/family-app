# Thư viện tài nguyên in

Thư mục này chứa tài nguyên dùng chung cho PDF và các bản in:

- `fonts/`: font chữ
- `dragon-moon.png`: họa tiết rồng chầu mặt nguyệt nền trong suốt cho đầu phả đồ truyền thống
- `dragon-moon-source.jpg`: ảnh JPEG nguồn người dùng cung cấp
- `decorations/`: họa tiết rồng, hoa văn và hình trang trí
- `manifest.json`: danh sách tài nguyên theo đường dẫn công khai
- `*.mjs`: module runtime cho React-PDF

Đường dẫn công khai: `/lib/print-assets`.

Khi thay tài nguyên mới, cập nhật manifest và module `.mjs` tương ứng nếu React-PDF cần đường dẫn vector nội tuyến.

PDF phả đồ truyền thống dùng `dragon-moon.png` làm hình nền hoành phi, phủ tiêu đề dòng họ lên mặt nguyệt và giữ `dragon.svg` cho họa tiết rồng riêng lẻ. PNG được tách nền caro của JPEG nguồn để khi in không xuất hiện lưới ô.
