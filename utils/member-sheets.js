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
    const sheetByName = new Map();
    for (const [sheetName, rows] of [[DATA_SHEET, dataIds], [SPOUSE_DATA_SHEET, dDataIds]]) {
        for (const row of rows) {
            const id = String(Array.isArray(row) ? row[0] ?? '' : row ?? '').trim();
            if (!id) continue;
            if (sheetById.has(id)) {
                throw new Error(`Mã thành viên "${id}" xuất hiện ở nhiều sheet Google Sheets.`);
            }
            sheetById.set(id, sheetName);

            const name = normalizeMemberName(Array.isArray(row) ? row[1] : '');
            if (name) {
                const existing = sheetByName.get(name);
                if (existing && existing !== sheetName) {
                    sheetByName.set(name, null);
                } else if (!sheetByName.has(name)) {
                    sheetByName.set(name, sheetName);
                }
            }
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

        const memberName = normalizeMemberName(member.full_name);
        let sheetName;
        if (member.sheet_source === DATA_SHEET || member.sheet_source === SPOUSE_DATA_SHEET) {
            sheetName = member.sheet_source;
        } else if (sheetByName.has(memberName)) {
            sheetName = sheetByName.get(memberName);
            if (!sheetName) {
                throw new Error(`Tên "${member.full_name}" xuất hiện ở cả hai sheet; không thể xác định sheet nguồn an toàn.`);
            }
        } else if (sheetById.has(id)) {
            const matchedSheetName = sheetById.get(id);
            const matchedName = normalizeMemberName(
                (matchedSheetName === DATA_SHEET ? dataIds : dDataIds)
                    .find(row => String(Array.isArray(row) ? row[0] ?? '' : row ?? '').trim() === id)?.[1]
            );
            if (memberName && matchedName && memberName !== matchedName) {
                throw new Error(`Mã "${id}" khớp sheet ${matchedSheetName} nhưng tên không khớp; không thể xác định sheet nguồn an toàn.`);
            }
            sheetName = matchedSheetName;
        } else if (sheetById.size) {
            throw new Error(`Không xác định được sheet nguồn cho thành viên "${member.full_name || id}".`);
        } else {
            sheetName = getMemberSheetName({ id });
        }
        groups[sheetName].push({ ...member, sheet_source: sheetName });
    }

    return groups;
}

function getMemberSheetSourcesFromOriginalIds(members, dataRows, dDataRows) {
    const sheetById = new Map();
    const nameById = new Map();
    for (const [sheetName, rows] of [['Data', dataRows], ['dData', dDataRows]]) {
        for (const row of rows) {
            const id = String(Array.isArray(row) ? row[0] ?? '' : row ?? '').trim();
            if (!id) continue;
            if (sheetById.has(id)) {
                throw new Error(`Mã thành viên "${id}" xuất hiện ở cả hai sheet gốc.`);
            }
            sheetById.set(id, sheetName);
            nameById.set(id, normalizeMemberName(Array.isArray(row) ? row[1] : ''));
        }
    }

    const sourceByMemberId = new Map();
    for (const member of members) {
        const id = String(member.id ?? '').trim();
        if (!id || sourceByMemberId.has(id)) {
            throw new Error(`Mã thành viên "${id}" bị thiếu hoặc trùng trong dữ liệu website.`);
        }
        const sheetName = sheetById.get(id);
        if (!sheetName) {
            throw new Error(`Không tìm thấy mã thành viên "${id}" trong hai sheet gốc.`);
        }

        const memberName = normalizeMemberName(member.full_name);
        const sheetNameValue = nameById.get(id);
        if (memberName && sheetNameValue && memberName !== sheetNameValue) {
            throw new Error(`Mã "${id}" khớp sheet ${sheetName} nhưng họ tên không khớp.`);
        }
        sourceByMemberId.set(id, sheetName);
    }

    for (const id of sheetById.keys()) {
        if (!sourceByMemberId.has(id)) {
            throw new Error(`Mã thành viên "${id}" có trên sheet gốc nhưng không có trong dữ liệu website.`);
        }
    }

    return sourceByMemberId;
}

function normalizeMemberName(name) {
    return String(name ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi');
}

module.exports = {
    getMemberSheetName,
    classifyMembersBySheetIds,
    getMemberSheetSourcesFromOriginalIds
};
