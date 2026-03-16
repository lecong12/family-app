const multer = require('multer');
const { memberStorage, postStorage } = require('./cloudinary');

// --- THÊM MỚI: Cấu hình giới hạn dung lượng file upload ---
const limits = {
    fileSize: 10 * 1024 * 1024, // 10 MB
};

// Middleware cho upload ảnh thành viên
const uploadMemberPhoto = multer({ storage: memberStorage, limits: limits });

// Middleware cho upload ảnh bài viết
const uploadPostPhoto = multer({ storage: postStorage, limits: limits });

module.exports = {
    uploadMemberPhoto,
    uploadPostPhoto
};