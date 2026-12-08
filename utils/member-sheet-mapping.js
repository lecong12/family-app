const FIELD_ALIASES = Object.freeze({
    id: ['id', 'member_id', 'ma_thanh_vien', 'ma'],
    full_name: ['full_name', 'fullname', 'name', 'ho_ten', 'hoten', 'ten_thanh_vien'],
    gender: ['gender', 'gioi_tinh', 'sex'],
    fid: ['fid', 'father_id', 'id_cha', 'ma_cha'],
    mid: ['mid', 'mother_id', 'id_me', 'ma_me'],
    pid: ['pid', 'spouse_id', 'partner_id', 'id_phoi_ngau', 'ma_vo_chong'],
    birth_date: ['birth_date', 'birthdate', 'dob', 'ngay_sinh'],
    death_date: ['death_date', 'deathdate', 'dod', 'ngay_mat'],
    birth_calendar: ['birth_calendar'], birth_lunar_year: ['birth_lunar_year'], birth_lunar_month: ['birth_lunar_month'], birth_lunar_day: ['birth_lunar_day'], birth_lunar_is_leap: ['birth_lunar_is_leap'],
    death_calendar: ['death_calendar'], death_lunar_year: ['death_lunar_year'], death_lunar_month: ['death_lunar_month'], death_lunar_day: ['death_lunar_day'], death_lunar_is_leap: ['death_lunar_is_leap'],
    death_anniv_lunar_month: ['death_anniv_lunar_month'], death_anniv_lunar_day: ['death_anniv_lunar_day'], death_anniv_lunar_is_leap: ['death_anniv_lunar_is_leap'],
    is_live: ['is_live', 'islive', 'alive', 'living', 'con_song', 'trang_thai_song'],
    branch: ['branch', 'phai', 'chi', 'branch_name'],
    generation: ['generation', 'doi', 'doi_thu', 'the_he'],
    order: ['order', 'child_order', 'thu_tu', 'thu_tu_con', 'stt'],
    phone: ['phone', 'mobile', 'telephone', 'so_dien_thoai', 'sdt'],
    address: ['address', 'dia_chi'],
    job: ['job', 'occupation', 'nghe_nghiep'],
    note: ['note', 'ghi_chu'],
    image: ['image', 'avatar', 'photo', 'anh', 'anh_dai_dien'],
    biography: ['biography', 'life_story', 'lifestory', 'tieu_su', 'tieu_su_cuoc_doi']
});

function normalizeMemberSheetHeader(value) {
    return String(value ?? '').trim().toLowerCase().normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd')
        .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

const ALIAS_TO_FIELD = new Map(
    Object.entries(FIELD_ALIASES).flatMap(([field, aliases]) =>
        aliases.map(alias => [normalizeMemberSheetHeader(alias), field])
    )
);

function buildMemberSheetHeaderMap(headers, sheetName) {
    if (!Array.isArray(headers) || headers.length === 0) {
        throw new Error('Sheet ' + sheetName + ' không có hàng tiêu đề.');
    }
    const map = {};
    headers.forEach((header, index) => {
        const normalized = normalizeMemberSheetHeader(header);
        const rawHeader = String(header ?? '').trim();
        const field = ALIAS_TO_FIELD.get(normalized) || (rawHeader.includes('.') ? rawHeader : normalized);
        if (!field) return;
        if (map[field] !== undefined) {
            throw new Error('Sheet ' + sheetName + ' có nhiều cột cùng ánh xạ tới trường "' + field + '".');
        }
        map[field] = index;
    });
    if (map.id === undefined || map.full_name === undefined) {
        throw new Error('Sheet ' + sheetName + ' phải có tiêu đề ID và họ tên.');
    }
    return map;
}

const MEMBER_SHEET_BASE_FIELDS = [
    'id', 'full_name', 'gender', 'birth_date', 'death_date',
    'birth_calendar', 'birth_lunar_year', 'birth_lunar_month', 'birth_lunar_day', 'birth_lunar_is_leap',
    'death_calendar', 'death_lunar_year', 'death_lunar_month', 'death_lunar_day', 'death_lunar_is_leap',
    'death_anniv_lunar_month', 'death_anniv_lunar_day', 'death_anniv_lunar_is_leap',
    'is_live', 'branch', 'generation', 'order', 'phone', 'address', 'job', 'note', 'image', 'biography'
];

function getMemberFieldValue(member, field) {
    return String(field).split('.').reduce((value, part) => value == null ? undefined : value[part], member);
}

function getMemberSheetFields(members, sheetName, schemaFields = []) {
    const relationFields = sheetName === 'Data' ? ['fid', 'mid'] : ['pid'];
    const excluded = new Set(['_id', '__v', 'sheet_source', ...(sheetName === 'Data' ? ['pid'] : ['fid', 'mid'])]);
    const fields = [...MEMBER_SHEET_BASE_FIELDS, ...relationFields];
    const seen = new Set(fields);
    for (const field of schemaFields || []) {
        if (!field || excluded.has(field) || seen.has(field)) continue;
        seen.add(field);
        fields.push(field);
    }
    for (const member of members || []) {
        for (const field of Object.keys(member || {})) {
            if (excluded.has(field) || seen.has(field)) continue;
            seen.add(field);
            fields.push(field);
        }
    }
    return fields.filter(field => !excluded.has(field));
}

function extendMemberSheetHeaders(headers, members, sheetName, schemaFields = []) {
    const nextHeaders = [...(headers || [])];
    const map = buildMemberSheetHeaderMap(nextHeaders, sheetName);
    const added = [];
    for (const field of getMemberSheetFields(members, sheetName, schemaFields)) {
        if (map[field] !== undefined) continue;
        map[field] = nextHeaders.length;
        nextHeaders.push(field);
        added.push(field);
    }
    return { headers: nextHeaders, added };
}

function columnIndexToLetter(index) {
    let column = index + 1;
    let letters = '';
    while (column > 0) {
        const remainder = (column - 1) % 26;
        letters = String.fromCharCode(65 + remainder) + letters;
        column = Math.floor((column - 1) / 26);
    }
    return letters;
}

function getMemberSheetValues(member, sheetName, headers, headerMap, existingRow = [], schemaFields = []) {
    const row = Array.from({ length: headers.length }, (_, index) => existingRow[index] ?? '');
    for (const field of getMemberSheetFields([member], sheetName, schemaFields)) {
        const index = headerMap[field];
        if (index === undefined) continue;
        let value = getMemberFieldValue(member, field);
        if (['birth_lunar_is_leap', 'death_lunar_is_leap', 'death_anniv_lunar_is_leap', 'is_live'].includes(field)) {
            value = value === true || value === 'true' || value === 1 || value === '1' ? '1' : '0';
        } else if (field === 'fid' || field === 'mid') {
            value = value == null ? '' : String(value);
            if (Number(member.generation) === 1 || value.includes('/')) value = '';
        } else if (value === null || value === undefined) {
            value = '';
        } else if (value instanceof Date) {
            value = value.toISOString();
        } else if (Array.isArray(value) || (typeof value === 'object' && value !== null)) {
            value = JSON.stringify(value);
        } else if (typeof value === 'number' || typeof value === 'boolean') {
            // RAW giữ nguyên kiểu số/boolean, tránh biến tọa độ và số thứ tự thành văn bản.
            value = value;
        } else {
            value = String(value);
        }
        row[index] = value;
    }
    return row;
}

function findMemberRowsById(values, id, idColumnIndex) {
    const targetId = String(id ?? '').trim();
    if (!targetId) return [];
    const matches = [];
    for (let index = 1; index < values.length; index += 1) {
        if (String(values[index]?.[idColumnIndex] ?? '').trim() === targetId) matches.push(index + 1);
    }
    return matches;
}

module.exports = {
    normalizeMemberSheetHeader, buildMemberSheetHeaderMap, columnIndexToLetter,
    getMemberSheetValues, getMemberSheetFields, extendMemberSheetHeaders, findMemberRowsById
};
