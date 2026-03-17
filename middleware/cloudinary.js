const cloudinary = require('cloudinary').v2;
const { CloudinaryStorage } = require('multer-storage-cloudinary');

// Cấu hình Cloudinary từ biến môi trường
cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET
});

// Cấu hình storage cho ảnh thành viên
const memberStorage = new CloudinaryStorage({
    cloudinary: cloudinary,
    params: async (req, file) => {
        // --- HÀM HỖ TRỢ: Chuyển "Họ Tên" -> "hoten" ---
        const slugify = (str) => {
            if (!str) return 'unknown';
            // Chuyển thành chuỗi để tránh lỗi nếu đầu vào là số
            const s = str.toString().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D");
            return s.toLowerCase().replace(/\s+/g, '').replace(/[^a-z0-9]/g, '');
        };

        const fullName = req.body.full_name || 'unknown';
        const generation = req.body.generation || 'g';
        const branch = req.body.branch || 'b';

        const baseName = slugify(fullName);
        // Tên file theo quy tắc mới: hoten_g<đời>_p<phái> (vd: lecongbien_g8_p4)
        const fileName = `${baseName}_g${generation}_p${branch}`;

        return {
            folder: 'family-app/members',
            public_id: fileName,
            overwrite: true, // Tự động ghi đè nếu file đã tồn tại
            format: 'jpg', // Tự động chuyển đổi mọi định dạng ảnh sang JPG để tối ưu
            transformation: [{ width: 400, height: 400, crop: "fill", gravity: "face" }] // Tự động resize và crop vào khuôn mặt
        };
    },
});

// Cấu hình storage cho ảnh bài viết
const postStorage = new CloudinaryStorage({
    cloudinary: cloudinary,
    params: {
        folder: 'family-app/posts', // Thư mục lưu ảnh bài viết
        allowed_formats: ['jpeg', 'jpg', 'png'],
        transformation: [{ width: 1024, height: 1024, crop: 'limit' }]
    },
});

module.exports = {
    cloudinary,
    memberStorage,
    postStorage
};