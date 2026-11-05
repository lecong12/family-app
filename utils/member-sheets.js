const DATA_SHEET = 'Data';
const SPOUSE_DATA_SHEET = 'dData';

function getMemberSheetName(member) {
    if (member.sheet_source === DATA_SHEET || member.sheet_source === SPOUSE_DATA_SHEET) {
        return member.sheet_source;
    }

    const id = Number.parseInt(String(member.id), 10);
    return Number.isSafeInteger(id) && id >= 5001 ? SPOUSE_DATA_SHEET : DATA_SHEET;
}

function classifyMembersBySheetIds(members, dataIds, dDataIds) {
    const sheetById = new Map();
    for (const [sheetName, ids] of [[DATA_SHEET, dataIds], [SPOUSE_DATA_SHEET, dDataIds]]) {
        for (const value of ids) {
            const id = String(value ?? '').trim();
            if (!id) continue;
            if (sheetById.has(id)) {
                throw new Error(`Mã thành viên "${id}" xuất hiện ở nhiều sheet Google Sheets.`);
            }
            sheetById.set(id, sheetName);
        }
    }

    const memberIds = new Set();
    const groups = { [DATA_SHEET]: [], [SPOUSE_DATA_SHEET]: [] };
    for (const member of members) {
        const id = String(member.id ?? '').trim();
        if (!id || memberIds.has(id)) {
            throw new Error(`Mã thành viên "${id}" bị thiếu hoặc trùng trong dữ liệu website.`);
        }
        memberIds.add(id);

        const sheetName = sheetById.get(id);
        if (!sheetName) {
            throw new Error(`Không tìm thấy mã thành viên "${id}" trong hai sheet đã khôi phục.`);
        }
        groups[sheetName].push({ ...member, sheet_source: sheetName });
    }

    for (const id of sheetById.keys()) {
        if (!memberIds.has(id)) {
            throw new Error(`Mã "${id}" có trên sheet nhưng không có trong dữ liệu website; cần đối chiếu trước khi đồng bộ.`);
        }
    }

    return groups;
}

module.exports = {
    getMemberSheetName,
    classifyMembersBySheetIds
};
