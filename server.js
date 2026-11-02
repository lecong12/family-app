// Nạp Router an toàn (Tránh crash nếu thiếu file)
let apiRouter, authRouter;
const tryLoadModule = (modulePath) => {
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

try {
    apiRouter = tryLoadModule('./routes/api');
    if (!apiRouter) {
        apiRouter = tryLoadModule('./utils/api');
    }
    if (!apiRouter) {
        console.warn('⚠️ Không có API Router nào được nạp. Các API thống kê/hoạt động sẽ không hoạt động.');
    }
} catch (error) {
    console.error('❌ KHÔNG THỂ NẠP API ROUTER (Kiểm tra lại thư viện hoặc đường dẫn):');
    console.error('   - Lỗi tại api loaders:', error.message);
}

try {
    authRouter = tryLoadModule('./routes/auth');
} catch (error) {
    console.error('❌ Lỗi nạp Auth Router:', error.message);
}
