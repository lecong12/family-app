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
    params: {
        folder: 'family-app/members', // Thư mục lưu ảnh thành viên trên Cloudinary
        allowed_formats: ['jpeg', 'jpg', 'png'],
        transformation: [{ width: 500, height: 500, crop: 'limit' }] // Tự động resize ảnh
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