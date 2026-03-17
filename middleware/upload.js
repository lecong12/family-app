const multer = require('multer');
const { memberStorage, postStorage } = require('./cloudinary');
const os = require('os');

// --- THÊM MỚI: Cấu hình giới hạn dung lượng file upload ---
const limits = {
    fileSize: 10 * 1024 * 1024, // 10 MB
};

// Middleware cho upload ảnh thành viên
const uploadMemberPhoto = multer({ storage: memberStorage, limits });

// Middleware cho upload ảnh bài viết
const uploadPostPhoto = multer({ storage: postStorage, limits });

// --- MỚI: Middleware chỉ để upload file (CSV, Excel...) vào thư mục tạm của hệ thống ---
const fileStorage = multer.diskStorage({
    destination: os.tmpdir(), // Lưu vào thư mục tạm của OS
    filename: (req, file, cb) => {
        cb(null, `${Date.now()}-${file.originalname}`);
    }
});
const uploadFile = multer({ storage: fileStorage, limits });

module.exports = {
    uploadMemberPhoto,
    uploadPostPhoto,
    uploadFile // Xuất middleware mới
};