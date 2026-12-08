function normalizeDuplicateName(value) {
    return String(value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd').replace(/Đ/g, 'D')
        .toLocaleLowerCase('vi')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim()
        .replace(/\s+/g, ' ');
}

function duplicateYear(value) {
    const match = String(value || '').match(/(?:18|19|20)\d{2}/);
    return match ? Number(match[0]) : null;
}

function compareMemberPair(a, b) {
    const sameName = normalizeDuplicateName(a.full_name) === normalizeDuplicateName(b.full_name);
    if (!sameName || !normalizeDuplicateName(a.full_name)) return null;

    const yearA = duplicateYear(a.birth_date);
    const yearB = duplicateYear(b.birth_date);
    const sameBirthYear = yearA !== null && yearB !== null && yearA === yearB;
    const birthYearConflict = yearA !== null && yearB !== null && Math.abs(yearA - yearB) > 2;
    const sameGender = a.gender && b.gender && a.gender === b.gender;
    const genderConflict = a.gender && b.gender && a.gender !== b.gender;
    const sharedParent = (a.fid && b.fid && String(a.fid) === String(b.fid))
        || (a.mid && b.mid && String(a.mid) === String(b.mid));
    const parentConflict = (a.fid && b.fid && String(a.fid) !== String(b.fid))
        || (a.mid && b.mid && String(a.mid) !== String(b.mid));

    let score = 55;
    const reasons = ['Họ tên trùng nhau sau khi chuẩn hóa'];
    if (sameBirthYear) { score += 25; reasons.push('Cùng năm sinh'); }
    else if (birthYearConflict) { score -= 25; reasons.push('Năm sinh chênh lệch đáng kể'); }
    if (sameGender) { score += 10; reasons.push('Cùng giới tính'); }
    else if (genderConflict) { score -= 35; reasons.push('Khác giới tính'); }
    if (sharedParent) { score += 15; reasons.push('Có ít nhất một mã cha/mẹ trùng nhau'); }
    else if (parentConflict) { score -= 15; reasons.push('Thông tin cha/mẹ không thống nhất'); }

    score = Math.max(0, Math.min(100, score));
    const level = score >= 80 ? 'high' : score >= 60 ? 'medium' : 'low';
    return {
        score, level, reasons,
        members: [a, b].map(member => ({
            id: String(member.id),
            full_name: member.full_name || '',
            gender: member.gender || '',
            birth_date: member.birth_date || '',
            death_date: member.death_date || '',
            fid: member.fid || '',
            mid: member.mid || '',
            generation: member.generation || '',
            branch: member.branch || ''
        }))
    };
}

function findDuplicateMemberCandidates(members) {
    const buckets = new Map();
    for (const member of members || []) {
        const key = normalizeDuplicateName(member.full_name);
        if (!key) continue;
        if (!buckets.has(key)) buckets.set(key, []);
        buckets.get(key).push(member);
    }

    const results = [];
    for (const group of buckets.values()) {
        if (group.length < 2) continue;
        for (let i = 0; i < group.length; i++) {
            for (let j = i + 1; j < group.length; j++) {
                const pair = compareMemberPair(group[i], group[j]);
                if (pair) results.push(pair);
            }
        }
    }

    return results.sort((a, b) => b.score - a.score
        || String(a.members[0].full_name).localeCompare(String(b.members[0].full_name), 'vi'));
}

module.exports = { normalizeDuplicateName, compareMemberPair, findDuplicateMemberCandidates };
