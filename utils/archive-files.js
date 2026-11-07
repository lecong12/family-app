const path = require('path');

const fileSignatures = [
    { mimeType: 'image/jpeg', extensions: ['.jpg', '.jpeg'], matches: buffer => buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff },
    { mimeType: 'image/png', extensions: ['.png'], matches: buffer => buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
    { mimeType: 'image/webp', extensions: ['.webp'], matches: buffer => buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP' },
    { mimeType: 'application/pdf', extensions: ['.pdf'], matches: buffer => buffer.length >= 5 && buffer.toString('ascii', 0, 5) === '%PDF-' },
    { mimeType: 'video/mp4', extensions: ['.mp4', '.mov'], matches: buffer => buffer.length >= 12 && buffer.toString('ascii', 4, 8) === 'ftyp' }
];

const archiveCategories = ['ancient_record', 'decree', 'photo', 'video', 'document', 'other'];

function detectArchiveFile(buffer) {
    if (!Buffer.isBuffer(buffer)) return null;
    return fileSignatures.find(signature => signature.matches(buffer)) || null;
}

function validateArchiveFile(file) {
    const detected = detectArchiveFile(file?.buffer);
    if (!detected) {
        return { valid: false, message: 'Chỉ chấp nhận ảnh JPG/PNG/WEBP, PDF hoặc video MP4/MOV hợp lệ.' };
    }

    const extension = path.extname(file.originalname || '').toLowerCase();
    if (!detected.extensions.includes(extension)) {
        return { valid: false, message: 'Định dạng tệp không khớp với nội dung tệp.' };
    }

    if (file.mimetype && file.mimetype !== detected.mimeType
        && !(detected.mimeType === 'video/mp4' && file.mimetype === 'video/quicktime')) {
        return { valid: false, message: 'Kiểu tệp không khớp với nội dung tệp.' };
    }

    return { valid: true, mimeType: detected.mimeType, extension };
}

function sanitizeArchiveFilename(filename) {
    return path.basename(String(filename || '').replace(/\\/g, '/'))
        .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')
        .slice(0, 180);
}

module.exports = {
    archiveCategories,
    detectArchiveFile,
    sanitizeArchiveFilename,
    validateArchiveFile
};
