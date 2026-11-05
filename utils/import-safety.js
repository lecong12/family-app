const validateReplacementMembers = members => {
    if (!Array.isArray(members) || members.length === 0) {
        throw new Error('Google Sheets không có thành viên hợp lệ; dữ liệu hiện tại được giữ nguyên.');
    }

    const ids = new Set();
    for (const member of members) {
        const id = String(member?.id ?? '').trim();
        const name = String(member?.full_name ?? '').trim();
        if (!id) {
            throw new Error('Dữ liệu Google Sheets có thành viên không có mã định danh.');
        }
        if (!name) {
            throw new Error(`Thành viên "${id}" trong Google Sheets chưa có họ tên.`);
        }
        if (ids.has(id)) {
            throw new Error(`Mã thành viên "${id}" bị trùng trong Google Sheets.`);
        }
        ids.add(id);
    }

    return members;
};

module.exports = { validateReplacementMembers };
