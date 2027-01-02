// Bia mộ đồng bộ: ghi lại thành viên đã xóa (kèm thời điểm xóa) để một
// bản upsert cũ từ đầu mối khác không hồi sinh người đã xóa. Chỉ một bản
// upsert mới hơn thời điểm xóa mới được tạo lại thành viên.
const mongoose = require('mongoose');

const memberTombstoneSchema = new mongoose.Schema({
    id: { type: String, required: true, unique: true, index: true },
    sync_updated_at: { type: Date, required: true },
    sync_source: { type: String, default: '' },
    sync_event_id: { type: String, default: '' },
    deleted_at: { type: Date, default: Date.now }
}, { collection: 'member_tombstones' });

module.exports = mongoose.models.MemberTombstone
    || mongoose.model('MemberTombstone', memberTombstoneSchema);
