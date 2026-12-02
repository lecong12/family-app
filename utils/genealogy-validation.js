const { lunarToSolar } = require('../public/js/vietnamese-lunar-calendar');

const getId = value => {
    if (value === undefined || value === null) return '';
    return String(value).trim();
};

const getGeneration = value => {
    if (value === undefined || value === null || String(value).trim() === '') return null;
    if (typeof value !== 'number' && !/^\d+$/.test(String(value).trim())) return null;
    const generation = Number(value);
    return Number.isInteger(generation) && generation > 0 ? generation : null;
};

const parseGenealogyDate = value => {
    const text = String(value ?? '').trim();
    if (/^\d{4}$/.test(text)) {
        const year = Number(text);
        return year > 0 ? { year, month: null, day: null } : { invalid: true };
    }

    const isoDate = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
    const localDate = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(text);
    const match = isoDate
        ? { year: Number(isoDate[1]), month: Number(isoDate[2]), day: Number(isoDate[3]) }
        : localDate
            ? { year: Number(localDate[3]), month: Number(localDate[2]), day: Number(localDate[1]) }
            : null;
    if (!match || match.year < 1 || match.year > 9999) return null;

    const leapYear = match.year % 4 === 0 && (match.year % 100 !== 0 || match.year % 400 === 0);
    const daysInMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    if (match.month < 1 || match.month > 12 || match.day < 1 || match.day > daysInMonth[match.month - 1]) {
        return { invalid: true };
    }
    return match;
};

const parseLunarGenealogyDate = value => {
    const text = String(value ?? '').trim();
    if (/^\d{4}$/.test(text)) {
        const year = Number(text);
        return year > 0 ? { year, month: null, day: null } : { invalid: true };
    }

    const isoDate = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
    const localDate = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(text);
    const match = isoDate
        ? { year: Number(isoDate[1]), month: Number(isoDate[2]), day: Number(isoDate[3]) }
        : localDate
            ? { year: Number(localDate[3]), month: Number(localDate[2]), day: Number(localDate[1]) }
            : null;
    if (!match) return null;
    if (match.year < 1200 || match.year > 2200) return null;

    const solarDate = lunarToSolar(match.day, match.month, match.year);
    return solarDate || { invalid: true };
};

const compareGenealogyDates = (first, second) => {
    if (first.year !== second.year) return first.year - second.year;
    if (first.month === null || second.month === null) return 0;
    if (first.month !== second.month) return first.month - second.month;
    return first.day - second.day;
};

const getLifeStatus = value => {
    if (value === true || value === 1) return true;
    if (value === false || value === 0) return false;
    const normalized = String(value ?? '').trim().toLowerCase();
    if (['true', '1', 'yes', 'alive', 'còn sống'].includes(normalized)) return true;
    if (['false', '0', 'no', 'dead', 'deceased', 'đã mất', 'đã chết'].includes(normalized)) return false;
    return null;
};

const validateGenealogy = members => {
    const records = Array.isArray(members) ? members : [];
    const memberById = new Map();
    const issues = [];

    const addIssue = (code, severity, member, relatedMember, message, cycle = null) => {
        issues.push({
            code,
            severity,
            memberId: getId(member?.id) || null,
            memberName: String(member?.full_name || '').trim() || null,
            relatedMemberId: relatedMember ? getId(relatedMember.id) || null : null,
            relatedMemberName: relatedMember ? String(relatedMember.full_name || '').trim() || null : null,
            ...(cycle ? { cycle } : {}),
            message
        });
    };

    for (const member of records) {
        const id = getId(member?.id);
        if (!id) {
            addIssue('missing-id', 'error', member, null, 'Thành viên chưa có mã định danh.');
            continue;
        }
        if (memberById.has(id)) {
            addIssue('duplicate-id', 'error', member, memberById.get(id), `Mã thành viên "${id}" bị trùng.`);
            continue;
        }
        memberById.set(id, member);
    }

    const parentIdsByChild = new Map();
    for (const [id, member] of memberById) {
        const parentIds = [];
        const fatherId = getId(member.fid);
        const motherId = getId(member.mid);

        if (fatherId && fatherId === motherId) {
            addIssue('same-father-mother', 'warning', member, memberById.get(fatherId) || null,
                'Mã cha và mẹ đang trỏ tới cùng một thành viên.');
        }

        for (const [parentId, label] of [
            [fatherId, 'cha'],
            [motherId, 'mẹ']
        ]) {
            if (!parentId) continue;
            if (parentId === id) {
                addIssue('self-parent', 'error', member, member, `Thành viên không thể tự là ${label} của mình.`);
                continue;
            }
            const parent = memberById.get(parentId);
            if (!parent) {
                addIssue('missing-parent', 'warning', member, { id: parentId },
                    `Không tìm thấy mã ${label} "${parentId}".`);
                continue;
            }
            parentIds.push(parentId);
            const childGeneration = getGeneration(member.generation);
            const parentGeneration = getGeneration(parent.generation);
            if (childGeneration !== null && parentGeneration !== null && childGeneration <= parentGeneration) {
                const parentName = String(parent.full_name || '').trim() || `mã ${parentId}`;
                addIssue('generation-order', 'warning', member, parent,
                    `${label === 'mẹ' ? 'Mẹ' : 'Cha'} "${parentName}" ở đời ${parentGeneration}; `
                    + `thành viên này cũng ở đời ${childGeneration}. Đời của con phải lớn hơn đời cha/mẹ `
                    + `(ít nhất đời ${parentGeneration + 1}). Hãy kiểm tra lại số đời hoặc quan hệ ${label}-con.`);
            }
        }
        parentIdsByChild.set(id, parentIds);

        const spouseId = getId(member.pid);
        if (spouseId) {
            if (spouseId === id) {
                addIssue('self-spouse', 'error', member, member, 'Thành viên không thể là vợ/chồng của chính mình.');
            } else {
                const spouse = memberById.get(spouseId);
                if (!spouse) {
                    addIssue('missing-spouse', 'warning', member, { id: spouseId },
                        `Không tìm thấy mã vợ/chồng "${spouseId}".`);
                }
            }
        }

        if (member.generation !== undefined && member.generation !== null && String(member.generation).trim() !== ''
            && getGeneration(member.generation) === null) {
            addIssue('invalid-generation', 'warning', member, null,
                `Giá trị đời "${member.generation}" không phải số nguyên dương.`);
        }

        const birthDateValue = String(member.birth_date ?? '').trim();
        const deathDateValue = String(member.death_date ?? '').trim();
        const birthDate = birthDateValue ? parseGenealogyDate(birthDateValue) : null;
        const deathDate = deathDateValue ? parseLunarGenealogyDate(deathDateValue) : null;
        for (const [label, value, parsedDate] of [
            ['ngày sinh', birthDateValue, birthDate],
            ['ngày mất âm lịch', deathDateValue, deathDate]
        ]) {
            if (parsedDate?.invalid) {
                addIssue('invalid-date', 'warning', member, null,
                    `Giá trị ${label} "${value}" không phải ngày hợp lệ.`);
            }
        }
        if (birthDate?.month !== null && birthDate?.month !== undefined &&
            deathDate?.month !== null && deathDate?.month !== undefined &&
            !birthDate.invalid && !deathDate.invalid &&
            compareGenealogyDates(birthDate, deathDate) > 0) {
            addIssue('death-before-birth', 'warning', member, null,
                `Ngày mất (${deathDateValue}) trước ngày sinh (${birthDateValue}).`);
        }
        if (deathDateValue && getLifeStatus(member.is_live) === true) {
            addIssue('death-status-conflict', 'warning', member, null,
                'Có ngày mất nhưng trạng thái thành viên đang là còn sống.');
        }
    }

    const checkedSpousePairs = new Set();
    for (const [firstId, firstMember] of memberById) {
        const spouseIds = new Set();
        const primarySpouseId = getId(firstMember.pid);
        if (primarySpouseId) spouseIds.add(primarySpouseId);

        for (const [otherId, otherMember] of memberById) {
            if (getId(otherMember.pid) === firstId) spouseIds.add(otherId);
        }

        for (const spouseId of spouseIds) {
            if (!spouseId || spouseId === firstId) continue;
            const pairKey = [firstId, spouseId].sort().join('|');
            if (checkedSpousePairs.has(pairKey)) continue;
            checkedSpousePairs.add(pairKey);

            const spouse = memberById.get(spouseId);
            if (!spouse) continue;

            const firstGeneration = getGeneration(firstMember.generation);
            const spouseGeneration = getGeneration(spouse.generation);
            if (firstGeneration !== null && spouseGeneration !== null
                && firstGeneration !== spouseGeneration) {
                addIssue('spouse-generation-mismatch', 'warning', firstMember, spouse,
                    `Vợ/chồng ${firstId} và ${spouseId} đang bị lệch số đời, `
                    + `một người đời thứ ${firstGeneration}, một người đời thứ ${spouseGeneration}. `
                    + 'Hãy kiểm tra và sửa lại chính xác.');
            }
        }
    }

    const stateById = new Map();
    const path = [];
    const pathIndex = new Map();
    for (const startId of memberById.keys()) {
        if (stateById.get(startId)) continue;
        const stack = [{ id: startId, nextParent: 0 }];
        stateById.set(startId, 1);
        pathIndex.set(startId, path.length);
        path.push(startId);

        while (stack.length) {
            const frame = stack[stack.length - 1];
            const parentIds = parentIdsByChild.get(frame.id) || [];
            if (frame.nextParent >= parentIds.length) {
                stack.pop();
                stateById.set(frame.id, 2);
                pathIndex.delete(frame.id);
                path.pop();
                continue;
            }

            const parentId = parentIds[frame.nextParent++];
            const state = stateById.get(parentId) || 0;
            if (state === 1) {
                const cycleIds = path.slice(pathIndex.get(parentId)).concat(parentId);
                const displayedCycle = cycleIds.slice(0, 100);
                if (displayedCycle.length < cycleIds.length) {
                    displayedCycle.push(`… còn ${cycleIds.length - displayedCycle.length} mã`);
                }
                const member = memberById.get(frame.id);
                addIssue('parent-cycle', 'error', member, memberById.get(parentId),
                    `Phát hiện vòng lặp trong liên kết cha/mẹ: ${displayedCycle.join(' → ')}.`,
                    displayedCycle);
            } else if (state === 0) {
                stateById.set(parentId, 1);
                pathIndex.set(parentId, path.length);
                path.push(parentId);
                stack.push({ id: parentId, nextParent: 0 });
            }
        }
    }

    const errorCount = issues.filter(issue => issue.severity === 'error').length;
    const warningCount = issues.length - errorCount;
    return {
        summary: {
            memberCount: records.length,
            issueCount: issues.length,
            errorCount,
            warningCount
        },
        issues
    };
};

module.exports = { validateGenealogy };
