require('dotenv').config();
const express = require('express');
const path = require('path');
const mongoose = require('mongoose');
const cors = require('cors');

const connectDB = async () => {
    const mongoUri = process.env.MONGO_URI;

    if (!mongoUri) {
        throw new Error('MONGO_URI is not configured.');
    }

    if (mongoose.connection.readyState === 1) return;

    console.log('🔌 Đang kết nối tới Database...');
    await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });
    console.log('✅ MongoDB Connected');
    console.log(`💽 Đang sử dụng Database: "${mongoose.connection.name}"`);
};

const apiRouter = require('./routes/api');
const authRouter = require('./routes/auth');
const postsRouter = require('./routes/posts');
const archiveRouter = require('./routes/archive');
const memberAuditRouter = require('./routes/member-audit');
const dataBackupRouter = require('./routes/data-backup');
const { startSyncOutboxWorker } = require('./utils/member-sync');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use(cors({
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    exposedHeaders: ['X-Image-Cleanup-Warning', 'X-Member-Sync']
}));

app.use((req, res, next) => {
    console.log(`📡 Request: ${req.method} ${req.url}`);
    next();
});

app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.set('Pragma', 'no-cache');
    res.set('Expires', '0');
    res.set('Surrogate-Control', 'no-store');
    next();
});

const publicPath = path.resolve(__dirname, 'public');
const setNoStoreHeaders = res => {
    res.set({
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
        'Pragma': 'no-cache',
        'Expires': '0',
        'Surrogate-Control': 'no-store'
    });
};

app.use(express.static(publicPath, {
    setHeaders: (res, filePath) => {
        if (path.extname(filePath).toLowerCase() === '.html') {
            setNoStoreHeaders(res);
        }
    }
}));

app.get('/health', (req, res) => {
    const dbState = mongoose.connection.readyState;
    if (dbState === 1) {
        res.status(200).json({ status: 'UP', db: 'Connected' });
    } else {
        res.status(503).json({ status: 'DOWN', db: 'Disconnected' });
    }
});

app.get('/status', (req, res) => {
    const dbState = mongoose.connection.readyState;
    const states = { 0: 'Disconnected', 1: 'Connected', 2: 'Connecting', 3: 'Disconnecting' };

    res.json({
        database: states[dbState] || 'Unknown',
        routers: { auth: 'OK', api: 'OK' },
        mongo_uri_configured: !!process.env.MONGO_URI,
        port: PORT
    });
});

const checkDBConnected = async (req, res, next) => {
    if (mongoose.connection.readyState === 1) return next();

    try {
        console.log('⏳ Đang chờ kết nối Database (Cold Start)...');
        await connectDB();
        next();
    } catch (error) {
        res.status(503).json({
            message: 'Lỗi kết nối Database. Hãy kiểm tra IP Whitelist trên MongoDB Atlas.',
            error: error.message,
            hint: 'Vào MongoDB Atlas > Network Access > Add IP Address > Allow Access from Anywhere (0.0.0.0/0)'
        });
    }
};

app.use('/api/auth', checkDBConnected, authRouter);
app.use('/api/posts', checkDBConnected, postsRouter);
app.use('/api/archive', checkDBConnected, archiveRouter);
app.use('/api/member-audit', checkDBConnected, memberAuditRouter);
app.use('/api/data-backup', checkDBConnected, dataBackupRouter);
app.use('/api', checkDBConnected, apiRouter);

app.use('/api/*', (req, res) => {
    res.status(404).json({
        message: 'API Route not found',
        error: 'API Route not found',
        path: req.originalUrl
    });
});

app.use((err, req, res, next) => {
    console.error('💥 Lỗi Server Toàn Cục:', err);

    if (err.name === 'MulterError') {
        if (err.code === 'LIMIT_FILE_SIZE') {
            return res.status(413).json({
                message: 'Tệp vượt quá giới hạn dung lượng cho phép.',
                error: err.message
            });
        }
        return res.status(400).json({ message: `Lỗi tải file: ${err.message}`, error: err.code });
    }

    if (!res.headersSent) {
        res.status(500).json({
            message: 'Đã có lỗi không mong muốn xảy ra ở phía server.',
            error: err.message
        });
    }
});

app.get('*', (req, res) => {
    setNoStoreHeaders(res);
    res.sendFile(path.join(publicPath, 'index.html'));
});

connectDB().catch(error => {
    console.error('⚠️ Lỗi kết nối ban đầu (Server vẫn chạy):', error.message);
});

const gracefulShutdown = () => {
    console.log('🛑 Đang dừng server (SIGTERM/SIGINT)...');
    if (mongoose.connection.readyState === 1) {
        mongoose.connection.close(false).then(() => {
            console.log('✅ MongoDB connection closed.');
            process.exit(0);
        });
    } else {
        process.exit(0);
    }
};

if (require.main === module) {
    const server = app.listen(PORT, '0.0.0.0', () => {
        // Thử lại đồng bộ sang giaphatree mỗi phút khi lần gửi đầu hụt.
        // Render/Vercel chung MongoDB nên chung hàng đợi sync_outbox.
        startSyncOutboxWorker();
        console.log(`🚀 Server đang chạy tại cổng ${PORT}`);
        console.log(`👉 Truy cập web tại: http://localhost:${PORT}`);

        if (!process.env.MONGO_URI) {
            console.warn('⚠️ CẢNH BÁO: Chưa tìm thấy biến MONGO_URI.');
        } else {
            console.log('✅ Tìm thấy biến môi trường MONGO_URI');
        }

        if (process.env.GOOGLE_SHEET_ID) {
            console.log('✅ Tìm thấy cấu hình Google Sheets');
        }
    });

    process.on('SIGTERM', gracefulShutdown);
    process.on('SIGINT', gracefulShutdown);
}

process.on('uncaughtException', error => {
    console.error('❌ Lỗi không mong muốn (Uncaught Exception):', error);
    process.exit(1);
});

process.on('unhandledRejection', reason => {
    console.error('❌ Lỗi không được xử lý (Unhandled Rejection):', reason);
    process.exit(1);
});

module.exports = app;
