const multer = require('multer');
const { memberStorage, postStorage } = require('./cloudinary');

// Middleware cho upload ảnh thành viên
const uploadMemberPhoto = multer({ storage: memberStorage });

// Middleware cho upload ảnh bài viết
const uploadPostPhoto = multer({ storage: postStorage });

module.exports = {
    uploadMemberPhoto,
    uploadPostPhoto
};