const DATA_SHEET = 'Data';
const SPOUSE_DATA_SHEET = 'dData';
const MEMBER_SHEET_ID_BOUNDARY = 5000;

function isSpouseMember(member) {
    return Boolean(
        String(member?.pid ?? '').trim()
        && !String(member?.fid ?? '').trim()
        && !String(member?.mid ?? '').trim()
    );
}

function getNewMemberSheetName(member) {
    const rawId = String(member?.id ?? '').trim();
    const id = /^\d+$/.test(rawId) ? Number(rawId) : NaN;

    // Hai dãy ID được tách bằng mốc 5000:
    // Data dùng ID <= 5000; dData dùng ID > 5000.
    // Không suy luận sheet từ pid/fid/mid vì các trường quan hệ có thể
    // thay đổi hoặc thiếu nhưng không làm thay đổi nguồn ID đã cấp.
    return Number.isSafeInteger(id) && id > MEMBER_SHEET_ID_BOUNDARY
        ? SPOUSE_DATA_SHEET
        : DATA_SHEET;
}

function getMemberSequenceFloor(members, sheetName) {
    const spouseSheet = sheetName === SPOUSE_DATA_SHEET;
    return members.reduce((maximum, member) => {
        const id = String(member.id ?? '');
        if (!/^\d+$/.test(id)) return maximum;
        const numericId = Number(id);
        const belongsToSequence = spouseSheet
            ? numericId > MEMBER_SHEET_ID_BOUNDARY
            : numericId <= MEMBER_SHEET_ID_BOUNDARY;
        return belongsToSequence ? Math.max(maximum, numericId) : maximum;
    }, spouseSheet ? MEMBER_SHEET_ID_BOUNDARY : 0);
}

function getMemberSheetName(member) {
    const id = String(member?.id ?? '').trim();
    if (/^\d+$/.test(id)) {
        return getNewMemberSheetName(member);
    }
    if (member?.sheet_source === DATA_SHEET || member?.sheet_source === SPOUSE_DATA_SHEET) {
        return member.sheet_source;
    }

    return DATA_SHEET;
}

function findMemberSheetRows(rows, memberId) {
    const id = String(memberId ?? '').trim();
    if (!id) return [];

    return rows.reduce((matchingRows, row, index) => {
        if (String(Array.isArray(row) ? row[0] ?? '' : row ?? '').trim() === id) {
            matchingRows.push(index + 1);
        }
        return matchingRows;
    }, []);
}

function orderMembersBySheetRows(members, rows) {
    const membersById = new Map(
        members.map(member => [String(member.id ?? '').trim(), member])
    );
    const orderedMembers = [];
    const orderedIds = new Set();

    for (const row of rows) {
        const id = String(Array.isArray(row) ? row[0] ?? '' : row ?? '').trim();
        const member = membersById.get(id);
        if (member && !orderedIds.has(id)) {
            orderedMembers.push(member);
            orderedIds.add(id);
        }
    }

    const newMembers = [];
    for (const member of members) {
        const id = String(member.id ?? '').trim();
        if (!orderedIds.has(id)) {
            newMembers.push(member);
        }
    }

    newMembers.sort((left, right) =>
        String(left.id).localeCompare(String(right.id), 'en', { numeric: true, sensitivity: 'base' })
    );

    return [...orderedMembers, ...newMembers];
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
        const matchedSheetName = sheetById.get(id);
        let sheetName;
        // ID số thuộc dãy nào thì phải vào sheet tương ứng, không phụ thuộc
        // pid/fid/mid hay sheet_source cũ có thể đã bị ghi sai ở lần đồng bộ trước.
        if (/^\d+$/.test(id)) {
            sheetName = getNewMemberSheetName(member);
        } else if (member.sheet_source === DATA_SHEET || member.sheet_source === SPOUSE_DATA_SHEET) {
            sheetName = member.sheet_source;
        } else if (matchedSheetName) {
            const matchedName = normalizeMemberName(
                (matchedSheetName === DATA_SHEET ? dataIds : dDataIds)
                    .find(row => String(Array.isArray(row) ? row[0] ?? '' : row ?? '').trim() === id)?.[1]
            );
            if (memberName && matchedName && memberName !== matchedName && !sheetByName.has(memberName)) {
                throw new Error(`Mã "${id}" khớp sheet ${matchedSheetName} nhưng tên không khớp; không thể xác định sheet nguồn an toàn.`);
            }
            sheetName = matchedSheetName;
        } else if (sheetByName.has(memberName)) {
            sheetName = sheetByName.get(memberName);
            if (!sheetName) {
                throw new Error(`Tên "${member.full_name}" xuất hiện ở cả hai sheet; không thể xác định sheet nguồn an toàn.`);
            }
        } else if (sheetById.size) {
            throw new Error(`Không xác định được sheet nguồn cho thành viên "${member.full_name || id}".`);
        } else {
            sheetName = DATA_SHEET;
        }
        groups[sheetName].push({ ...member, sheet_source: sheetName });
    }

    return groups;
}

function normalizeMemberName(name) {
    return String(name ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi');
}

module.exports = {
    MEMBER_SHEET_ID_BOUNDARY,
    isSpouseMember,
    getNewMemberSheetName,
    getMemberSequenceFloor,
    getMemberSheetName,
    findMemberSheetRows,
    orderMembersBySheetRows,
    classifyMembersBySheetIds
};
