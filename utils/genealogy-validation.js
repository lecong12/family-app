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
                addIssue('generation-order', 'warning', member, parent,
                    `Đời của thành viên (${childGeneration}) không sau đời của ${label} (${parentGeneration}).`);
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
                } else if (getId(spouse.pid) !== id) {
                    addIssue('one-sided-spouse', 'warning', member, spouse,
                        'Liên kết vợ/chồng chưa được khai báo hai chiều.');
                }
            }
        }

        if (member.generation !== undefined && member.generation !== null && String(member.generation).trim() !== ''
            && getGeneration(member.generation) === null) {
            addIssue('invalid-generation', 'warning', member, null,
                `Giá trị đời "${member.generation}" không phải số nguyên dương.`);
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
