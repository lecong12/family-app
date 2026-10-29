const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs'); // Thêm thư viện để kiểm tra mật khẩu mã hóa
const crypto = require('crypto');
const User = require('../models/User'); // Import model User
const auth = require('../middleware/auth'); // Import middleware xác thực
const { BRANCHES, getPermissions } = require('../utils/permissions');

// Secret key (Nên đặt trong file .env)
const JWT_SECRET = process.env.JWT_SECRET || 'family-secret-key-123';
const VALID_ROLES = ['viewer', 'admin', 'owner'];
const PASSWORD_DIGITS = '0123456789';
const PASSWORD_UPPERCASE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const PASSWORD_CHARACTERS = PASSWORD_DIGITS + PASSWORD_UPPERCASE;
const generatePassword = () => {
    const characters = [
        PASSWORD_DIGITS[crypto.randomInt(PASSWORD_DIGITS.length)],
        PASSWORD_UPPERCASE[crypto.randomInt(PASSWORD_UPPERCASE.length)],
        PASSWORD_CHARACTERS[crypto.randomInt(PASSWORD_CHARACTERS.length)]
    ];
    for (let index = characters.length - 1; index > 0; index--) {
        const swapIndex = crypto.randomInt(index + 1);
        [characters[index], characters[swapIndex]] = [characters[swapIndex], characters[index]];
    }
    return characters.join('');
};

// Route: POST /api/auth/register (Thêm mới)
router.post('/register', async (req, res) => {
    try {
        const { username, password } = req.body;
        if (!username || !password) return res.status(400).json({ message: 'Vui lòng nhập đủ thông tin' });

        // Kiểm tra user tồn tại
        const existing = await User.findOne({ username });
        if (existing) return res.status(400).json({ message: 'Tên đăng nhập đã tồn tại' });

        // Tài khoản đăng ký mới mặc định chỉ có quyền xem.
        const hashedPassword = await bcrypt.hash(password, 10);
        const newUser = new User({ username, password: hashedPassword, role: 'viewer' });
        await newUser.save();

        res.json({ message: 'Đăng ký thành công! Vui lòng đăng nhập.' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Lỗi server khi đăng ký' });
    }
});

// Route: POST /api/auth/login
router.post('/login', async (req, res) => {
    const { username, password } = req.body;

    // 1. Giữ lại tài khoản Admin mặc định (Backdoor)
    if (username === 'admin' && password === '123456') {
        // Nâng cấp quyền backdoor lên 'owner' để đồng bộ với DB
        const token = jwt.sign({ username: 'admin', role: 'owner', inputBranch: null }, JWT_SECRET, { expiresIn: '365d' });
        return res.json({
            message: 'Đăng nhập Admin thành công',
            token,
            role: 'owner',
            username: 'admin',
            user: { username: 'admin', role: 'owner', inputBranch: null }
        });
    }

    // 2. Kiểm tra trong Database
    try {
        const user = await User.findOne({ username });
        
        if (!user) {
            return res.status(401).json({ message: 'Sai tên đăng nhập hoặc mật khẩu' });
        }

        // Kiểm tra mật khẩu: Hỗ trợ cả plain-text (cũ) và bcrypt (mới do create_admin tạo)
        const isMatch = user.password === password || await bcrypt.compare(password, user.password);

        if (!isMatch) {
            return res.status(401).json({ message: 'Sai tên đăng nhập hoặc mật khẩu' });
        }

        // QUAN TRỌNG: Thêm 'role' vào payload của Token để middleware adminOnly hoạt động
        const { role, inputBranch } = getPermissions(user);
        const token = jwt.sign({ username: user.username, id: user._id, role, inputBranch }, JWT_SECRET, { expiresIn: '30d' });
        res.json({
            message: 'Đăng nhập thành công',
            token,
            role,
            username: user.username,
            user: { id: user._id, username: user.username, role, inputBranch }
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Lỗi server khi đăng nhập' });
    }
});

// --- CÁC API QUẢN LÝ TÀI KHOẢN (Dành cho Owner/Admin) ---

// Middleware kiểm tra quyền Admin/Owner
const adminOnly = (req, res, next) => {
    if (req.user && (req.user.role === 'admin' || req.user.role === 'owner')) {
        next();
    } else {
        res.status(403).json({ success: false, message: 'Bạn không có quyền thực hiện hành động này.' });
    }
};

// 1. Lấy danh sách tài khoản
router.get('/users', auth, adminOnly, async (req, res) => {
    try {
        // Lấy tất cả user, trừ password, theo thứ tự tạo từ cũ đến mới
        const users = await User.find({}, '-password').sort({ _id: 1 });
        const normalizedUsers = users.map(user => {
            const permissions = getPermissions(user);
            return {
                _id: user._id,
                username: user.username,
                ...permissions
            };
        });
        res.json({ success: true, users: normalizedUsers });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// 2. Tạo tài khoản mới từ Web
router.post('/users', auth, adminOnly, async (req, res) => {
    try {
        const { username, password, role, inputBranch } = req.body;
        if (!username || (password !== undefined && (typeof password !== 'string' || password.length < 1))) {
            return res.status(400).json({ success: false, message: 'Vui lòng nhập tên đăng nhập và mật khẩu hợp lệ.' });
        }
        const assignedRole = role || 'viewer';
        if (!VALID_ROLES.includes(assignedRole)) {
            return res.status(400).json({ success: false, message: 'Vai trò không hợp lệ.' });
        }
        if (inputBranch && !BRANCHES.includes(String(inputBranch))) {
            return res.status(400).json({ success: false, message: 'Quyền nhập liệu theo phái không hợp lệ.' });
        }
        if ((assignedRole === 'admin' || assignedRole === 'owner') && req.user.role !== 'owner') {
            return res.status(403).json({ success: false, message: 'Chỉ Chủ sở hữu mới có quyền tạo tài khoản Quản trị viên hoặc Chủ sở hữu.' });
        }

        const existing = await User.findOne({ username });
        if (existing) return res.status(400).json({ success: false, message: 'Tên đăng nhập đã tồn tại.' });

        const generatedPassword = password || generatePassword();
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(generatedPassword, salt);

        const newUser = new User({ 
            username, 
            password: hashedPassword, 
            role: assignedRole,
            inputBranch: assignedRole === 'viewer' && inputBranch ? String(inputBranch) : null
        });
        await newUser.save();

        res.json({
            success: true,
            message: 'Tạo tài khoản thành công!',
            user: { username, role: assignedRole, inputBranch: newUser.inputBranch },
            generatedPassword: password ? undefined : generatedPassword
        });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// 3. Cập nhật tài khoản (Sửa vai trò, mật khẩu)
const resetManagedUserPassword = async (req, res) => {
    try {
        const userToUpdate = await User.findById(req.params.id);
        if (!userToUpdate) {
            return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản.' });
        }
        if ((getPermissions(userToUpdate).role === 'admin' || getPermissions(userToUpdate).role === 'owner') &&
            req.user.role !== 'owner') {
            return res.status(403).json({ success: false, message: 'Chỉ Chủ sở hữu mới có quyền đổi mật khẩu tài khoản Quản trị viên hoặc Chủ sở hữu.' });
        }

        const generatedPassword = generatePassword();
        userToUpdate.password = await bcrypt.hash(generatedPassword, 10);
        await userToUpdate.save();

        return res.json({
            success: true,
            message: 'Đã tạo mật khẩu mới. Hãy lưu lại vì mật khẩu này chỉ hiển thị một lần.',
            generatedPassword
        });
    } catch (err) {
        return res.status(500).json({ success: false, message: err.message });
    }
};

router.post('/users/:id/password', auth, adminOnly, resetManagedUserPassword);
router.put('/users/:id/password', auth, adminOnly, resetManagedUserPassword);

router.put('/users/:id', auth, adminOnly, async (req, res) => {
    try {
        const { password, role, inputBranch, resetPassword } = req.body;
        if (resetPassword !== undefined && typeof resetPassword !== 'boolean') {
            return res.status(400).json({ success: false, message: 'Yêu cầu tạo mật khẩu mới không hợp lệ.' });
        }
        if (resetPassword && password) {
            return res.status(400).json({ success: false, message: 'Chỉ được chọn tạo mật khẩu tự động hoặc nhập mật khẩu.' });
        }
        const userToUpdate = await User.findById(req.params.id);

        if (!userToUpdate) {
            return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản.' });
        }
        if (role !== undefined && !VALID_ROLES.includes(role)) {
            return res.status(400).json({ success: false, message: 'Vai trò không hợp lệ.' });
        }
        if ((role === 'admin' || role === 'owner') && req.user.role !== 'owner') {
            return res.status(403).json({ success: false, message: 'Chỉ Chủ sở hữu mới có quyền gán vai trò Quản trị viên hoặc Chủ sở hữu.' });
        }
        if (inputBranch !== undefined && inputBranch !== null && inputBranch !== '' && !BRANCHES.includes(String(inputBranch))) {
            return res.status(400).json({ success: false, message: 'Quyền nhập liệu theo phái không hợp lệ.' });
        }

        // --- Các quy tắc bảo mật ---
        // 1. Không cho phép tự sửa vai trò của chính mình
        if (req.user.id === req.params.id && role && userToUpdate.role !== role) {
            return res.status(400).json({ success: false, message: 'Không thể tự thay đổi vai trò của chính mình.' });
        }
        
        // 2. Chỉ 'owner' mới có quyền sửa tài khoản 'admin' hoặc 'owner' khác
        if ((userToUpdate.role === 'admin' || userToUpdate.role === 'owner') && req.user.role !== 'owner') {
            return res.status(403).json({ success: false, message: 'Chỉ Chủ sở hữu (Owner) mới có quyền sửa tài khoản Quản trị viên.' });
        }

        // Cập nhật vai trò (nếu có)
        if (role) {
            // Không cho phép gán quyền 'owner' qua API, trừ khi người thực hiện là 'owner'
            if (role === 'owner' && req.user.role !== 'owner') {
                 return res.status(403).json({ success: false, message: 'Bạn không có quyền gán vai trò Chủ sở hữu.' });
            }
            userToUpdate.role = role;
            if (role === 'admin' || role === 'owner') userToUpdate.inputBranch = null;
        }

        if (inputBranch !== undefined && userToUpdate.role !== 'admin' && userToUpdate.role !== 'owner') {
            userToUpdate.inputBranch = inputBranch ? String(inputBranch) : null;
            if (/^branch_[1-4]$/.test(userToUpdate.role)) userToUpdate.role = 'viewer';
        }

        let generatedPassword;
        if (resetPassword) {
            generatedPassword = generatePassword();
            userToUpdate.password = await bcrypt.hash(generatedPassword, 10);
        } else if (password && password.trim() !== '') {
            const salt = await bcrypt.genSalt(10);
            userToUpdate.password = await bcrypt.hash(password, salt);
        }

        await userToUpdate.save();
        res.json({
            success: true,
            message: resetPassword
                ? 'Đã tạo mật khẩu mới. Hãy lưu lại vì mật khẩu này chỉ hiển thị một lần.'
                : 'Cập nhật tài khoản thành công!',
            ...(generatedPassword ? { generatedPassword } : {})
        });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// 3. Xóa tài khoản
router.delete('/users/:id', auth, adminOnly, async (req, res) => {
    try {
        // Không cho phép tự xóa chính mình
        if (req.user.id === req.params.id) {
            return res.status(400).json({ success: false, message: 'Không thể tự xóa tài khoản của mình.' });
        }
        
        const userToDelete = await User.findById(req.params.id);
        if (!userToDelete) return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản.' });
        
        if (userToDelete.username === 'admin') {
            return res.status(400).json({ success: false, message: 'Không thể xóa tài khoản Admin gốc.' });
        }

        if ((getPermissions(userToDelete).role === 'admin' || getPermissions(userToDelete).role === 'owner') && req.user.role !== 'owner') {
            return res.status(403).json({ success: false, message: 'Chỉ Chủ sở hữu (Owner) mới có quyền xóa tài khoản Quản trị viên hoặc Chủ sở hữu.' });
        }

        await User.findByIdAndDelete(req.params.id);
        res.json({ success: true, message: 'Đã xóa tài khoản.' });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

module.exports = router;
