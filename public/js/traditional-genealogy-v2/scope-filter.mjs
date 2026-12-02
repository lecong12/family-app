function normalizeBranch(value) {
    const branch = String(value ?? '').trim();
    return !branch || branch === '0' || branch.toLowerCase() === 'gốc' ? '0' : branch;
}

function relatedId(value) {
    return value == null || String(value).trim() === '' ? '' : String(value).trim();
}

export function filterMembersForTraditionalScope(sourceMembers, options = {}) {
    if (!Array.isArray(sourceMembers)) {
        throw new TypeError('Dữ liệu thành viên phải là một mảng.');
    }

    if (options.scope === 'all') return sourceMembers.slice();

    if (options.scope === 'branch') {
        const branch = normalizeBranch(options.branch);
        if (branch === '0') throw new Error('Hãy chọn một phái để xuất.');

        const membersById = new Map(sourceMembers
            .filter(member => member && typeof member === 'object')
            .map(member => [relatedId(member.id), member])
            .filter(([id]) => id));
        const includedIds = new Set(sourceMembers
            .filter(member => member && normalizeBranch(member.branch) === branch)
            .map(member => relatedId(member.id))
            .filter(Boolean));
        if (!includedIds.size) throw new Error('Không tìm thấy thành viên thuộc phái đã chọn.');

        const pendingIds = [...includedIds];
        for (let index = 0; index < pendingIds.length; index++) {
            const member = membersById.get(pendingIds[index]);
            [member?.fid, member?.mid].forEach(parentId => {
                const id = relatedId(parentId);
                if (id && membersById.has(id) && !includedIds.has(id)) {
                    includedIds.add(id);
                    pendingIds.push(id);
                }
            });
        }

        return sourceMembers.filter(member => includedIds.has(relatedId(member?.id)));
    }

    if (options.scope === 'generation') {
        const generation = Number(options.generation);
        if (!Number.isInteger(generation) || generation < 1) {
            throw new Error('Hãy chọn một đời để xuất.');
        }

        const membersById = new Map(sourceMembers
            .filter(member => member && typeof member === 'object')
            .map(member => [relatedId(member.id), member])
            .filter(([id]) => id));
        const includedIds = new Set(sourceMembers
            .filter(member => member && Number(member.generation) === generation)
            .map(member => relatedId(member.id))
            .filter(Boolean));
        if (!includedIds.size) throw new Error('Không tìm thấy thành viên thuộc đời đã chọn.');

        const spousesById = new Map();
        const addSpouse = (firstId, secondId) => {
            const first = relatedId(firstId);
            const second = relatedId(secondId);
            if (!first || !second || !membersById.has(first) || !membersById.has(second)) return;
            if (!spousesById.has(first)) spousesById.set(first, new Set());
            if (!spousesById.has(second)) spousesById.set(second, new Set());
            spousesById.get(first).add(second);
            spousesById.get(second).add(first);
        };
        membersById.forEach(member => addSpouse(member.id, member.pid));
        [...includedIds].forEach(id => {
            (spousesById.get(id) || []).forEach(spouseId => includedIds.add(spouseId));
        });

        return sourceMembers.filter(member => includedIds.has(relatedId(member?.id)));
    }

    throw new Error('Phạm vi xuất phả đồ không hợp lệ.');
}
