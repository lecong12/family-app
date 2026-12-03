require('dotenv').config();
const mongoose = require('mongoose');
const User = require('./models/User');
const bcrypt = require('bcryptjs');
const { generatePassword } = require('./utils/password');

const MONGO_URI = process.env.MONGO_URI;

async function createAccounts() {
    try {
        await mongoose.connect(MONGO_URI, {
            serverSelectionTimeoutMS: 5000 // Ngắt kết nối sau 5s nếu không tìm thấy DB
        });
        console.log('✅ Đã kết nối tới MongoDB Atlas (Cloud).');

        // Danh sách tài khoản cần tạo
        const accounts = [
            { username: 'admin', role: 'owner', label: 'QUẢN TRỊ VIÊN' },
            { username: 'khach', role: 'viewer', label: 'NGƯỜI XEM (KHÁCH)' },
            { username: 'p1', role: 'branch_1', label: 'QUẢN TRỊ PHÁI NHẤT' },
            { username: 'p2', role: 'branch_2', label: 'QUẢN TRỊ PHÁI NHÌ' },
            { username: 'p3', role: 'branch_3', label: 'QUẢN TRỊ PHÁI BA' },
            { username: 'p4', role: 'branch_4', label: 'QUẢN TRỊ PHÁI 4' },
            { username: 'conchau', role: 'viewer', label: 'THÀNH VIÊN (CON CHÁU)' }
        ];

        for (const acc of accounts) {
            // Tìm xem user có tồn tại không
            const users = await User.find({ username: acc.username });

            if (users.length > 0) {
                // Cập nhật tài khoản cũ
                const user = users[0];
                
                if (users.length > 1) {
                    console.warn(`⚠️ CẢNH BÁO: Có nhiều tài khoản trùng tên "${acc.username}". Đang cập nhật ID: ${user._id}`);
                }

                console.log(`🔄 Đang cập nhật vai trò tài khoản "${acc.username}" thành [${acc.role}]...`);
                user.role = acc.role;
                await user.save();
                console.log(`✅ ${acc.label}: Cập nhật vai trò thành công; giữ nguyên mật khẩu hiện tại.`);
            } else {
                // Tạo mới
                console.log(`🆕 Đang tạo mới tài khoản "${acc.username}"...`);
                const generatedPassword = generatePassword();
                const hashedPassword = await bcrypt.hash(generatedPassword, 10);
                const newUser = new User({
                    username: acc.username,
                    password: hashedPassword,
                    role: acc.role
                });
                await newUser.save();
                console.log(`✅ ${acc.label}: Tạo mới thành công! (User: ${acc.username} / Pass mới: ${generatedPassword})`);
            }
        }

    } catch (error) {
        console.error('Lỗi:', error);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
}

createAccounts();