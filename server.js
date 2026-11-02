// Nạp Router an toàn (Tránh crash nếu thiếu file)
let apiRouter, authRouter;
const safeRequire = (modulePath) => {
    try {
        const loaded = require(modulePath);
        console.log(`✅ Đã nạp module từ: ${modulePath}`);
        return loaded;
    } catch (error) {
        console.error(`❌ Không thể nạp module: ${modulePath}`);
        console.error(`   - ${error.message}`);
        return null;
    }
};

apiRouter = safeRequire('./routes/api') || safeRequire('./utils/api');
authRouter = safeRequire('./routes/auth');

if (!apiRouter) {
    console.warn('⚠️ Không có API Router nào được nạp. Các API thống kê/hoạt động sẽ không hoạt động.');
}
