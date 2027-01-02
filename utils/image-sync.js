// Đồng bộ link ảnh đại diện với giaphatree (Supabase members.image).
// Chung tài khoản Cloudinary chỉ là chung nơi lưu file; family-app giữ
// link trong MongoDB Member.image nên phải báo link mới cho nhau theo
// mã người. Hai app dùng chung IMAGE_SYNC_SECRET (đặt cùng giá trị ở
// Vercel của family-app và Cloudflare của giaphatree, không ghi vào repo).
const crypto = require('crypto');

const MEMBER_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

/** Chỉ nhận link Cloudinary thư mục ảnh thành viên, hoặc rỗng (gỡ ảnh). */
function isSyncableImage(image) {
    if (image === '') return true;
    try {
        const url = new URL(image);
        return url.protocol === 'https:'
            && url.hostname === 'res.cloudinary.com'
            && /^\/[^/]+\/image\/upload\/(?:[^/]+\/)*family-app\/members\/[^/]+$/.test(url.pathname);
    } catch {
        return false;
    }
}

function safeEqual(a, b) {
    const left = Buffer.from(String(a || ''));
    const right = Buffer.from(String(b || ''));
    return left.length > 0 && left.length === right.length
        && crypto.timingSafeEqual(left, right);
}

function isSyncConfigured() {
    return Boolean(process.env.IMAGE_SYNC_SECRET);
}

/**
 * Báo link ảnh mới sang giaphatree. Trả true khi giaphatree đã nhận,
 * false khi chưa cấu hình hoặc gọi lỗi (ảnh ở family-app vẫn đã lưu).
 */
async function notifyGiaphatree(memberId, image) {
    const secret = process.env.IMAGE_SYNC_SECRET || '';
    if (!secret) return false;
    const target = process.env.GIAPHATREE_SYNC_URL
        || 'https://giaphatree.lecong12.workers.dev/api/member-image-sync';
    try {
        const res = await fetch(target, {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'x-image-sync-secret': secret },
            body: JSON.stringify({ memberId: String(memberId), image: String(image || ''), source: 'family-app' }),
            signal: AbortSignal.timeout(8000)
        });
        return res.ok;
    } catch (error) {
        console.error('Không đồng bộ được ảnh sang giaphatree:', error.message);
        return false;
    }
}

module.exports = { MEMBER_ID_RE, isSyncableImage, safeEqual, isSyncConfigured, notifyGiaphatree };
