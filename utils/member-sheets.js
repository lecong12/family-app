const DATA_SHEET = 'Data';
const SPOUSE_DATA_SHEET = 'dData';

function getMemberSheetName(member) {
    if (member.sheet_source === DATA_SHEET || member.sheet_source === SPOUSE_DATA_SHEET) {
        return member.sheet_source;
    }

    const id = Number.parseInt(String(member.id), 10);
    return Number.isSafeInteger(id) && id >= 5001 ? SPOUSE_DATA_SHEET : DATA_SHEET;
}

function splitMembersBySheet(members) {
    const groups = {
        [DATA_SHEET]: [],
        [SPOUSE_DATA_SHEET]: []
    };

    members.forEach(member => groups[getMemberSheetName(member)].push(member));
    return groups;
}

function getEmptyMemberSheets(groups) {
    return [DATA_SHEET, SPOUSE_DATA_SHEET].filter(sheetName => groups[sheetName].length === 0);
}

module.exports = {
    getMemberSheetName,
    splitMembersBySheet,
    getEmptyMemberSheets
};
