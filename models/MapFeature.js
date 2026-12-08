const mongoose = require('mongoose');

const mapFeatureSchema = new mongoose.Schema({
    layer: { type: String, enum: ['grave', 'heritage'], required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 180 },
    category: { type: String, default: '', trim: true, maxlength: 80 },
    description: { type: String, default: '', maxlength: 3000 },
    address: { type: String, default: '', maxlength: 500 },
    province: { type: String, default: '', maxlength: 120 },
    ward: { type: String, default: '', maxlength: 120 },
    latitude: { type: Number, min: -90, max: 90, default: null },
    longitude: { type: Number, min: -180, max: 180, default: null },
    member_ids: { type: [String], default: [] },
    image_url: { type: String, default: '', maxlength: 1000 },
    created_by: { type: String, default: '' },
    updated_by: { type: String, default: '' }
}, { timestamps: true });

mapFeatureSchema.index({ layer: 1, province: 1 });
module.exports = mongoose.models.MapFeature || mongoose.model('MapFeature', mapFeatureSchema);
