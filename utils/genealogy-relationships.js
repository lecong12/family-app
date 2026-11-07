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

function getPaternalCousinKinship(first, second, relationship) {
    if (relationship.firstGenerations !== 2 || relationship.secondGenerations !== 2) return null;

    const firstFather = relationship.firstPath[1];
    const secondFather = relationship.secondPath[1];
    const sharesRecordedGrandfather = relationship.commonAncestor.gender === 'Nam'
        && firstFather?.gender === 'Nam'
        && secondFather?.gender === 'Nam'
        && firstFather.fid
        && String(firstFather.fid) === String(secondFather.fid)
        && String(firstFather.fid) === String(relationship.commonAncestor.id);
    if (!sharesRecordedGrandfather) return null;

    const bothMen = first.gender === 'Nam' && second.gender === 'Nam';
    const bothWomen = first.gender === 'Nữ' && second.gender === 'Nữ';
    const siblings = bothMen ? 'anh em' : bothWomen ? 'chị em' : 'anh chị em';
    return {
        kinship: `${siblings} con chú con bác`,
        commonAncestorTitle: 'ông nội'
    };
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
        const relationship = {
            commonAncestor: firstLineage[firstLineage.length - 1],
            firstPath: firstLineage.slice().reverse(),
            secondPath: secondLineage.slice().reverse(),
            firstGenerations: firstLineage.length - 1,
            secondGenerations: secondLineage.length - 1,
            totalGenerations: firstLineage.length + secondLineage.length - 2
        };
        const kinship = getPaternalCousinKinship(first, second, relationship);
        relationship.kinship = kinship?.kinship || null;
        relationship.commonAncestorTitle = kinship?.commonAncestorTitle || null;
        relationships.push(relationship);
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
