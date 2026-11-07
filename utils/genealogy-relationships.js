function getAncestorLineages(member, members) {
    const membersById = new Map(
        members.map(candidate => [String(candidate.id), candidate])
    );
    const lineages = new Map([[String(member.id), [member]]]);
    const queue = [member];

    while (queue.length) {
        const current = queue.shift();
        const currentPath = lineages.get(String(current.id));
        for (const parentId of [current.fid, current.mid].filter(Boolean)) {
            const parent = membersById.get(String(parentId));
            if (!parent || lineages.has(String(parent.id))) continue;
            lineages.set(String(parent.id), [...currentPath, parent]);
            queue.push(parent);
        }
    }

    return lineages;
}

function findRelationship(firstId, secondId, members, limit = 5) {
    if (!Array.isArray(members)) {
        throw new TypeError('Danh sách thành viên phải là một mảng.');
    }

    const membersById = new Map(
        members.map(member => [String(member.id), member])
    );
    const first = membersById.get(String(firstId));
    const second = membersById.get(String(secondId));
    if (!first || !second) return { status: 'member-not-found', relationships: [] };
    if (String(first.id) === String(second.id)) {
        return { status: 'same-member', first, second, relationships: [] };
    }

    const firstLineages = getAncestorLineages(first, members);
    const secondLineages = getAncestorLineages(second, members);
    const relationships = [];
    for (const [ancestorId, firstLineage] of firstLineages) {
        const secondLineage = secondLineages.get(ancestorId);
        if (!secondLineage || (firstLineage.length < 2 && secondLineage.length < 2)) continue;
        relationships.push({
            commonAncestor: firstLineage[firstLineage.length - 1],
            firstPath: firstLineage.slice().reverse(),
            secondPath: secondLineage.slice().reverse(),
            firstGenerations: firstLineage.length - 1,
            secondGenerations: secondLineage.length - 1,
            totalGenerations: firstLineage.length + secondLineage.length - 2
        });
    }

    relationships.sort((a, b) =>
        a.totalGenerations - b.totalGenerations
        || String(a.commonAncestor.full_name || '').localeCompare(String(b.commonAncestor.full_name || ''), 'vi')
    );
    return {
        status: relationships.length ? 'related' : 'no-recorded-path',
        first,
        second,
        relationships: relationships.slice(0, Math.max(1, limit))
    };
}

module.exports = { findRelationship };
