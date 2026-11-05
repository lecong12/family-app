const FIELD_LIMITS = {
    title: 200,
    date: 80,
    detail: 5000,
    reference: 500
};

const normalizeMemberRecords = value => {
    if (value === undefined) return undefined;
    let records = value;
    if (typeof records === 'string') {
        try {
            records = JSON.parse(records);
        } catch {
            throw new Error('Dữ liệu nguồn tư liệu/ký ức không hợp lệ.');
        }
    }
    if (!Array.isArray(records)) {
        throw new Error('Dữ liệu nguồn tư liệu/ký ức phải là danh sách.');
    }
    if (records.length > 50) {
        throw new Error('Mỗi thành viên được lưu tối đa 50 ghi chép.');
    }

    return records.map((record, index) => {
        if (!record || typeof record !== 'object' || Array.isArray(record)) {
            throw new Error(`Ghi chép thứ ${index + 1} không hợp lệ.`);
        }
        const kind = record.kind === undefined || record.kind === '' ? 'source' : record.kind;
        if (!['source', 'memory'].includes(kind)) {
            throw new Error(`Loại ghi chép thứ ${index + 1} không hợp lệ.`);
        }

        const normalized = { kind };
        for (const [field, maxLength] of Object.entries(FIELD_LIMITS)) {
            const text = record[field] === undefined || record[field] === null
                ? ''
                : String(record[field]).trim();
            if (text.length > maxLength) {
                throw new Error(`Trường ${field} của ghi chép thứ ${index + 1} vượt quá ${maxLength} ký tự.`);
            }
            normalized[field] = text;
        }
        if (!normalized.title && !normalized.detail && !normalized.reference) {
            throw new Error(`Ghi chép thứ ${index + 1} cần có tiêu đề, nội dung hoặc nguồn tham khảo.`);
        }
        return normalized;
    });
};

module.exports = { normalizeMemberRecords };
