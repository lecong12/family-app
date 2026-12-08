// c:\Users\129\family-app\models\Member.js
const mongoose = require('mongoose');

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
    address: { type: String, default: '' }, // Địa chỉ dạng văn bản
    latitude: { type: Number, min: -90, max: 90, default: null }, // GPS khai báo riêng, không suy đoán từ address
    longitude: { type: Number, min: -180, max: 180, default: null },
    phone: { type: String, default: '' },   // Thêm số điện thoại
    job: { type: String, default: '' },     // Thêm nghề nghiệp
    biography: { type: String, default: '' },
    note: { type: String, default: '' },    // Thêm ghi chú
    image: { type: String, default: '' }    // Thêm ảnh đại diện
});

module.exports = mongoose.model('Member', memberSchema);
