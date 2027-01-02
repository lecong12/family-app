// Hàng đợi thử lại đồng bộ sang giaphatree. Mỗi bản ghi là một người
// cần báo lại cho một đầu mối; nội dung gửi lại được đọc mới nhất từ
// Member/MemberTombstone lúc thử lại nên không gửi bản cũ đã bị sửa tiếp.
// Render và Vercel dùng chung MongoDB nên dùng chung hàng đợi này.
const mongoose = require('mongoose');

const syncOutboxSchema = new mongoose.Schema({
    peer_url: { type: String, required: true, index: true },
    member_id: { type: String, required: true, index: true },
    kind: { type: String, enum: ['upsert', 'delete'], default: 'upsert' },
    event_id: { type: String, default: '' },
    sync_updated_at: { type: Date, default: null },
    attempts: { type: Number, default: 0 },
    next_attempt_at: { type: Date, default: Date.now, index: true },
    lock_token: { type: String, default: '' },
    last_error: { type: String, default: '' }
}, {
    collection: 'sync_outbox',
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }
});

syncOutboxSchema.index({ peer_url: 1, member_id: 1 }, { unique: true });
syncOutboxSchema.index({ next_attempt_at: 1, peer_url: 1 });

module.exports = mongoose.models.SyncOutbox
    || mongoose.model('SyncOutbox', syncOutboxSchema);
