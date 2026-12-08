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

const validateGenealogy = (members, options = {}) => {
    const extended = options.extended === true;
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


    if (extended) {
        const now = new Date();
        const today = { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
        const dateFor = (member, field) => {
            const raw = String(member?.[field] ?? '').trim();
            if (!raw) return null;
            if (field === 'birth_date' && member.birth_calendar === 'lunar') return parseLunarGenealogyDate(raw);
            if (field === 'death_date' && member.death_calendar !== 'solar') return parseLunarGenealogyDate(raw);
            return parseGenealogyDate(raw);
        };
        const compareParts = (a, b) => {
            if (!a || !b || a.invalid || b.invalid) return null;
            return compareGenealogyDates(a, b);
        };
        const addMonths = (date, months) => {
            const total = date.year * 12 + (date.month - 1) + months;
            const year = Math.floor(total / 12);
            const month = total % 12 + 1;
            const day = Math.min(date.day, new Date(Date.UTC(year, month, 0)).getUTCDate());
            return { year, month, day };
        };

        const parentChildren = new Map();
        for (const [id, member] of memberById) {
            const birth = dateFor(member, 'birth_date');
            const death = dateFor(member, 'death_date');
            if (!birth || birth.year == null) {
                addIssue('missing-birth-year', 'warning', member, null, 'Chưa có năm sinh hoặc ngày sinh hợp lệ.');
            }
            if (getLifeStatus(member.is_live) === false && (!death || death.year == null)) {
                addIssue('missing-death-year', 'warning', member, null, 'Thành viên đã mất nhưng chưa có năm mất.');
            }
            if (member.gender !== 'Nam' && member.gender !== 'Nữ') {
                addIssue('missing-gender', 'warning', member, null, 'Chưa xác định giới tính thành viên.');
            }
            if (birth && !birth.invalid && compareParts(birth, today) > 0) {
                addIssue('future-birth-date', 'warning', member, null, 'Ngày sinh nằm trong tương lai.');
            }
            if (death && !death.invalid && compareParts(death, today) > 0) {
                addIssue('future-death-date', 'warning', member, null, 'Ngày mất nằm trong tương lai.');
            }
            if (birth && !birth.invalid) {
                const endYear = death && !death.invalid ? death.year
                    : getLifeStatus(member.is_live) !== false ? today.year : null;
                if (endYear != null && endYear - birth.year > 120) {
                    addIssue('implausible-age', 'warning', member, null,
                        'Tuổi tính theo năm sinh và năm mất/hiện tại vượt quá 120; hãy kiểm tra ngày tháng.');
                }
            }

            for (const [parentId, label] of [[getId(member.fid), 'cha'], [getId(member.mid), 'mẹ']]) {
                if (!parentId) continue;
                const parent = memberById.get(parentId);
                if (!parent) continue;
                const children = parentChildren.get(parentId) || [];
                children.push(member);
                parentChildren.set(parentId, children);
                const parentBirth = dateFor(parent, 'birth_date');
                const parentDeath = dateFor(parent, 'death_date');
                if (birth && parentBirth && !birth.invalid && !parentBirth.invalid) {
                    const age = birth.year - parentBirth.year;
                    if (age < 12 || age > 70) {
                        addIssue('implausible-parent-age', 'warning', member, parent,
                            `${label === 'cha' ? 'Cha' : 'Mẹ'} có tuổi khoảng ${age} khi thành viên này sinh; cần kiểm tra lại.`);
                    }
                }
                if (birth && parentDeath && !birth.invalid && !parentDeath.invalid) {
                    let diedTooEarly = false;
                    if (parent.gender === 'Nữ') {
                        const order = compareParts(parentDeath, birth);
                        diedTooEarly = order != null && order < 0;
                    } else if (parent.gender === 'Nam') {
                        if (parentDeath.month == null || parentDeath.day == null || birth.month == null || birth.day == null) {
                            diedTooEarly = birth.year - parentDeath.year > 1;
                        } else {
                            diedTooEarly = compareParts(birth, addMonths(parentDeath, 10)) > 0;
                        }
                    }
                    if (diedTooEarly) {
                        addIssue('parent-died-before-birth', 'warning', member, parent,
                            `${label === 'cha' ? 'Cha' : 'Mẹ'} đã mất trước thời điểm thành viên này sinh.`);
                    }
                }
            }

            const hasParent = Boolean(getId(member.fid) || getId(member.mid));
            const hasSpouse = Boolean(getId(member.pid)
                || [...memberById.values()].some(other => getId(other.pid) === id));
            if (records.length > 1 && !hasParent && !hasSpouse) {
                const hasChildren = [...memberById.values()].some(other =>
                    getId(other.fid) === id || getId(other.mid) === id);
                if (!hasChildren) addIssue('isolated-member', 'warning', member, null,
                    'Thành viên chưa có liên kết cha, mẹ, vợ/chồng hoặc con trong cây gia phả.');
            }
        }

        for (const [parentId, children] of parentChildren) {
            const parent = memberById.get(parentId);
            const ordered = children.filter(child => Number.isInteger(Number(child.order)) && Number(child.order) > 0);
            const seenOrders = new Map();
            for (const child of ordered) {
                const order = Number(child.order);
                if (seenOrders.has(order)) {
                    addIssue('duplicate-birth-order', 'warning', child, seenOrders.get(order),
                        `Hai người con của cùng cha/mẹ đang cùng ghi thứ tự ${order}.`);
                } else seenOrders.set(order, child);
            }
            const dated = ordered.map(child => ({ child, date: dateFor(child, 'birth_date') }))
                .filter(item => item.date && !item.date.invalid && item.date.year != null)
                .sort((a, b) => Number(a.child.order) - Number(b.child.order));
            for (let index = 1; index < dated.length; index++) {
                const previous = dated[index - 1], current = dated[index];
                if (compareParts(previous.date, current.date) > 0) {
                    addIssue('birth-order-date-conflict', 'warning', current.child, previous.child,
                        `Thứ tự con (${current.child.order}) không phù hợp ngày sinh so với ${previous.child.full_name || previous.child.id}.`);
                }
            }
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
