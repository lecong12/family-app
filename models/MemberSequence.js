const mongoose = require('mongoose');

const memberSequenceSchema = new mongoose.Schema({
    _id: { type: String, required: true },
    value: { type: Number, required: true, default: 0 }
}, { collection: 'member_sequences' });

module.exports = mongoose.models.MemberSequence
    || mongoose.model('MemberSequence', memberSequenceSchema);
