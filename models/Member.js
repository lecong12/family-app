// c:\Users\129\family-app\models\Member.js
const mongoose = require('mongoose');

const memberSchema = new mongoose.Schema({
    id: { type: String, required: true, unique: true },
    full_name: { type: String, required: true },
    other_names: { type: String, default: '' },
    gender: { type: String, enum: ['Nam', 'Nữ'], default: 'Nam' },
    birth_date: String,
    death_date: String,
    birth_calendar: { type: String, enum: ['solar', 'lunar', ''], default: '' },
    birth_lunar_year: { type: Number, min: 1200, max: 2200 }, birth_lunar_month: { type: Number, min: 1, max: 12 }, birth_lunar_day: { type: Number, min: 1, max: 30 }, birth_lunar_is_leap: { type: Boolean, default: false },
    death_calendar: { type: String, enum: ['solar', 'lunar', ''], default: '' },
    death_lunar_year: { type: Number, min: 1200, max: 2200 }, death_lunar_month: { type: Number, min: 1, max: 12 }, death_lunar_day: { type: Number, min: 1, max: 30 }, death_lunar_is_leap: { type: Boolean, default: false },
    death_anniv_lunar_month: { type: Number, min: 1, max: 12 }, death_anniv_lunar_day: { type: Number, min: 1, max: 30 }, death_anniv_lunar_is_leap: { type: Boolean, default: false },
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
    gps_province: { type: String, default: '' }, gps_province_code: { type: String, default: '' },
    gps_ward: { type: String, default: '' }, gps_ward_code: { type: String, default: '' },
    gps_hamlet: { type: String, default: '' }, gps_precision: { type: String, enum: ['ward','exact',''], default: '' },
    phone: { type: String, default: '' },   // Thêm số điện thoại
    job: { type: String, default: '' },     // Thêm nghề nghiệp
    biography: { type: String, default: '' },
    note: { type: String, default: '' },    // Thêm ghi chú
    image: { type: String, default: '' },   // Thêm ảnh đại diện
    // Đồng bộ nhiều đầu mối (giaphatree/Supabase, family-app Render,
    // family-app Vercel): thời điểm sửa gần nhất để so LWW
    // (last-write-wins), nguồn sửa và mã sự kiện chống trùng/vòng lặp.
    // Bản ghi cũ chưa có sync_updated_at được coi như cũ nhất (epoch).
    sync_updated_at: { type: Date, default: null },
    // Mốc riêng của trường image: ảnh quyết định LWW theo mốc này, độc lập
    // với sync_updated_at toàn bản ghi (sửa trường khác không thắng được
    // ảnh mới hơn ở phía bên kia). Null = chưa rõ mốc ảnh (bản ghi cũ).
    image_updated_at: { type: Date, default: null },
    sync_source: { type: String, default: '' },
    sync_event_id: { type: String, default: '' }
});

module.exports = mongoose.model('Member', memberSchema);
