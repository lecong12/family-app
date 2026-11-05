// c:\Users\129\family-app\models\Member.js
const mongoose = require('mongoose');

const memberRecordSchema = new mongoose.Schema({
    kind: { type: String, enum: ['source', 'memory'], default: 'source' },
    title: { type: String, default: '', maxlength: 200 },
    date: { type: String, default: '', maxlength: 80 },
    detail: { type: String, default: '', maxlength: 5000 },
    reference: { type: String, default: '', maxlength: 500 }
}, { _id: false });

const memberSchema = new mongoose.Schema({
    id: { type: String, required: true, unique: true },
    full_name: { type: String, required: true },
    gender: { type: String, enum: ['Nam', 'Nữ'], default: 'Nam' },
    birth_date: String,
    death_date: String,
    is_live: { type: Boolean, default: true },
    fid: String, // ID Cha
    mid: String, // ID Mẹ
    pid: String, // ID Vợ/Chồng
    sheet_source: { type: String, enum: ['Data', 'dData'] },
    generation: Number, // Đời thứ mấy
    order: Number,      // Thứ tự trong gia đình
    branch: String,     // Chi/Phái
    address: { type: String, default: '' }, // Thêm địa chỉ
    phone: { type: String, default: '' },   // Thêm số điện thoại
    job: { type: String, default: '' },     // Thêm nghề nghiệp
    note: { type: String, default: '' },    // Thêm ghi chú
    records: { type: [memberRecordSchema], default: [] },
    image: { type: String, default: '' }    // Thêm ảnh đại diện
});

module.exports = mongoose.model('Member', memberSchema);
