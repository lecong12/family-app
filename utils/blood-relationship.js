function normalizeParentId(value) {
    const id = String(value ?? '').trim();
    return id && id !== '0' && !['null', 'undefined'].includes(id.toLowerCase()) ? id : '';
}

function getRecordedAncestors(memberId, membersById) {
    const startId = normalizeParentId(memberId);
    const visited = new Set();
    const queue = startId ? [startId] : [];

    while (queue.length) {
        const currentId = queue.shift();
        if (!currentId || visited.has(currentId)) continue;
        visited.add(currentId);

        const current = membersById.get(currentId);
        if (!current) continue;

        for (const parentId of [normalizeParentId(current.fid), normalizeParentId(current.mid)]) {
            if (parentId && !visited.has(parentId) && membersById.has(parentId)) {
                queue.push(parentId);
            }
        }
    }

    return visited;
}

/**
 * Returns true when two people are the same person, ancestor/descendant,
 * or share any recorded ancestor through either the father or mother link.
 * Missing parent records are ignored; cycles are safely bounded by visited sets.
 */
function areBloodRelated(firstId, secondId, members) {
    if (!Array.isArray(members)) {
        throw new TypeError('Danh sách thành viên phải là một mảng.');
    }

    const first = normalizeParentId(firstId);
    const second = normalizeParentId(secondId);
    if (!first || !second) return false;
    if (first === second) return true;

    const membersById = new Map(
        members.filter(member => member && normalizeParentId(member.id))
            .map(member => [normalizeParentId(member.id), member])
    );

    if (!membersById.has(first) || !membersById.has(second)) return false;

    const firstAncestors = getRecordedAncestors(first, membersById);
    const secondAncestors = getRecordedAncestors(second, membersById);
    for (const ancestorId of firstAncestors) {
        if (secondAncestors.has(ancestorId)) return true;
    }
    return false;
}

module.exports = { areBloodRelated };
