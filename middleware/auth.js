const jwt = require('jsonwebtoken');
const JWT_SECRET = require('../utils/jwt-secret');

const auth = (req, res, next) => {
    const authorization = req.header('Authorization') || '';
    const token = authorization.trim().replace(/^(?:Bearer\s+)+/i, '').trim();

    if (!token) {
        return res.status(401).json({ message: 'Truy cập bị từ chối. Vui lòng đăng nhập.' });
    }

    try {
        // Xác thực token
        const decoded = jwt.verify(token, JWT_SECRET);
        req.user = decoded; // Lưu thông tin user vào request để dùng sau này
        next();
    } catch (e) {
        const message = e.name === 'TokenExpiredError'
            ? 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
            : 'Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.';
        res.status(401).json({ message });
    }
};

module.exports = auth;
