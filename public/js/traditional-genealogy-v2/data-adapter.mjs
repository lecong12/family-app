const hasValue = value => value !== undefined && value !== null && String(value).trim() !== '';

function numberOrNull(value) {
    if (!hasValue(value)) return null;
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
}

export function normalizeMembers(source) {
    if (!Array.isArray(source)) {
        throw new TypeError('Dữ liệu thành viên phải là một mảng.');
    }

    const members = [];
    const seenIds = new Set();
    const duplicateIds = new Set();
    const invalidRecordIndices = [];
    const missingIdIndices = [];

    source.forEach((raw, index) => {
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
            invalidRecordIndices.push(index + 1);
            return;
        }

        if (!hasValue(raw.id)) {
            missingIdIndices.push(index + 1);
            return;
        }

        const id = String(raw.id).trim();
        if (seenIds.has(id)) {
            duplicateIds.add(id);
            return;
        }
        seenIds.add(id);

        members.push({
            ...raw,
            id,
            recordIndex: index,
            full_name: String(raw.full_name || '').trim() || 'Chưa có họ tên',
            gender: String(raw.gender || ''),
            fid: hasValue(raw.fid) ? String(raw.fid).trim() : null,
            mid: hasValue(raw.mid) ? String(raw.mid).trim() : null,
            pid: hasValue(raw.pid) ? String(raw.pid).trim() : null,
            generation: numberOrNull(raw.generation),
            order: numberOrNull(raw.order),
            branch: String(raw.branch ?? '').trim(),
            birth_date: raw.birth_date == null ? '' : String(raw.birth_date),
            death_date: raw.death_date == null ? '' : String(raw.death_date)
        });
    });

    return {
        members,
        sourceMemberCount: source.length,
        duplicateIds: [...duplicateIds],
        missingIdIndices,
        invalidRecordIndices
    };
}

export function yearPart(value) {
    if (value == null || value === '') return '';
    const text = String(value).trim();
    const match = text.match(/(?:^|[-/])(\d{4})(?:$|[-/T])/);
    if (match) return match[1];
    return /^\d{4}$/.test(text) ? text : '';
}

export function displayMember(member, display, generation) {
    const birthYear = display.birthYear ? yearPart(member.birth_date) : '';
    const deathYear = display.deathYear ? yearPart(member.death_date) : '';
    const nameText = String(member.full_name || '').trim() || 'Chưa có họ tên';
    const nameWords = nameText.split(/\s+/);
    const name = Number(generation) > 0 && Number(generation) <= 5 && nameWords.length > 3
        ? nameWords.slice(-3).join(' ')
        : nameWords.join(' ');
    const isLiving = member.is_live === true
        || member.is_live === 1
        || member.is_live === '1'
        || member.is_live === 'true';
    let years = '';
    if (birthYear && deathYear) years = `${birthYear}–${deathYear}`;
    else if (birthYear && isLiving) years = `${birthYear}–nay`;
    else if (birthYear) years = birthYear;
    else if (deathYear) years = `–${deathYear}`;

    return {
        id: member.id,
        name,
        generation: display.generation ? generation : null,
        birthYear,
        deathYear,
        years
    };
}
