function getAncestorLineages(member, members) {
    const membersById = new Map(
        members.map(candidate => [String(candidate.id), candidate])
    );
    const lineages = new Map([[String(member.id), [member]]]);
    const queue = [member];

    while (queue.length) {
        const current = queue.shift();
        const currentPath = lineages.get(String(current.id));
        const father = current.fid && membersById.get(String(current.fid));
        if (!father || lineages.has(String(father.id))) continue;
        lineages.set(String(father.id), [...currentPath, father]);
        queue.push(father);
    }

    return lineages;
}

function normalizeId(value) {
    const id = String(value || '').trim();
    return id && id !== '0' && id.toLowerCase() !== 'null' && id.toLowerCase() !== 'undefined'
        ? id
        : '';
}

function areFullSiblings(first, second, membersById) {
    if (!first || !second) return false;
    const firstId = normalizeId(first.id);
    const secondId = normalizeId(second.id);
    if (!firstId || !secondId || firstId === secondId) return false;

    const firstFather = normalizeId(first.fid);
    const secondFather = normalizeId(second.fid);
    const firstMother = normalizeId(first.mid);
    const secondMother = normalizeId(second.mid);
    if (!firstFather || !secondFather || firstFather !== secondFather) return false;
    if (!firstMother || !secondMother || firstMother !== secondMother) return false;
    return Boolean(membersById?.get(firstFather) && membersById?.get(firstMother));
}

function areFullBrothers(first, second, membersById) {
    return first?.gender === 'Nam'
        && second?.gender === 'Nam'
        && areFullSiblings(first, second, membersById);
}

function getAncestorTitle(distance, ancestor) {
    if (distance === 1) return 'Cha';
    if (distance === 2) {
        if (ancestor?.gender === 'Nữ') return 'Bà nội';
        if (ancestor?.gender === 'Nam') return 'Ông nội';
        return '';
    }
    if (distance === 3) return 'Cố nội';
    if (distance === 4) return 'Vãi';
    if (distance === 5) return 'Cao';
    if (distance > 5) return 'Ngài';
    return '';
}

function getDirectOrBranchLabel(relationship) {
    if (relationship.firstGenerations === 1 && relationship.secondGenerations === 1) {
        return 'Anh/chị/em cùng cha';
    }
    return 'Chưa đủ dữ liệu để kết luận danh xưng';
}

function getDirectLineKinship(first, second, relationship) {
    if (relationship.firstGenerations === 0) {
        const title = getAncestorTitle(relationship.secondGenerations, first);
        if (!title) return null;
        return {
            kinship: title,
            commonAncestorTitle: title,
            relationshipType: 'paternal-ancestor',
            firstToSecond: title,
            secondToFirst: `Hậu duệ đời thứ ${relationship.secondGenerations}`
        };
    }
    if (relationship.secondGenerations === 0) {
        const title = getAncestorTitle(relationship.firstGenerations, second);
        if (!title) return null;
        return {
            kinship: title,
            commonAncestorTitle: title,
            relationshipType: 'paternal-ancestor',
            firstToSecond: `Hậu duệ đời thứ ${relationship.firstGenerations}`,
            secondToFirst: title
        };
    }
    return null;
}

function getPaternalCousinKinship(relationship, membersById) {
    if (relationship.firstGenerations === 2 && relationship.secondGenerations === 2) {
        const firstFather = relationship.firstPath[1];
        const secondFather = relationship.secondPath[1];
        if (!areFullBrothers(firstFather, secondFather, membersById)) return null;

        return {
            kinship: 'Anh em con chú con bác',
            commonAncestorTitle: getAncestorTitle(2, relationship.commonAncestor),
            relationshipType: 'paternal-cousins',
            firstToSecond: 'Anh em con chú con bác',
            secondToFirst: 'Anh em con chú con bác'
        };
    }

    if (relationship.firstGenerations === 3 && relationship.secondGenerations === 3) {
        const firstBrother = relationship.firstPath[1];
        const secondBrother = relationship.secondPath[1];
        if (!areFullBrothers(firstBrother, secondBrother, membersById)) return null;
        return {
            kinship: 'Anh em thúc bá lại',
            commonAncestorTitle: 'Cố nội',
            relationshipType: 'paternal-cousins',
            firstToSecond: 'Anh em thúc bá lại',
            secondToFirst: 'Anh em thúc bá lại'
        };
    }

    return null;
}

function getPaternalAuntOrUncle(first, second, relationship) {
    const firstFather = relationship.firstGenerations === 2 ? relationship.firstPath[1] : null;
    const secondCandidate = relationship.secondGenerations === 1 ? relationship.secondPath[1] : null;
    if (firstFather && secondCandidate
        && normalizeId(firstFather.fid)
        && normalizeId(firstFather.fid) === normalizeId(secondCandidate.fid)) {
        const label = getAuntOrUncleLabel(firstFather, secondCandidate);
        return label ? {
            kinship: label,
            relationshipType: 'paternal-aunt-or-uncle',
            firstToSecond: 'Cháu',
            secondToFirst: label
        } : null;
    }

    const secondFather = relationship.secondGenerations === 2 ? relationship.secondPath[1] : null;
    const firstCandidate = relationship.firstGenerations === 1 ? relationship.firstPath[1] : null;
    if (secondFather && firstCandidate
        && normalizeId(secondFather.fid)
        && normalizeId(secondFather.fid) === normalizeId(firstCandidate.fid)) {
        const label = getAuntOrUncleLabel(secondFather, firstCandidate);
        return label ? {
            kinship: label,
            relationshipType: 'paternal-aunt-or-uncle',
            firstToSecond: label,
            secondToFirst: 'Cháu'
        } : null;
    }

    return null;
}

function getAuntOrUncleLabel(childParent, candidate) {
    const parentOrder = Number(childParent.order);
    const candidateOrder = Number(candidate.order);
    if (!Number.isFinite(parentOrder) || !Number.isFinite(candidateOrder) || parentOrder === candidateOrder) {
        return null;
    }

    const candidateIsOlder = candidateOrder < parentOrder;
    if (candidate.gender === 'Nữ') {
        return candidateIsOlder ? 'Bác gái' : 'O';
    }
    if (candidate.gender === 'Nam') {
        return candidateIsOlder ? 'Bác' : 'Chú';
    }
    return null;
}

function findRelationship(firstId, secondId, members) {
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
        const kinship = getDirectLineKinship(first, second, relationship)
            || getPaternalCousinKinship(relationship, membersById)
            || getPaternalAuntOrUncle(first, second, relationship);
        relationship.kinship = kinship?.kinship || null;
        relationship.commonAncestorTitle = kinship?.commonAncestorTitle || null;
        relationship.relationshipType = kinship?.relationshipType || 'unclassified-paternal-connection';
        relationship.firstToSecond = kinship?.firstToSecond
            || getDirectOrBranchLabel(relationship);
        relationship.secondToFirst = kinship?.secondToFirst
            || getDirectOrBranchLabel({
                ...relationship,
                firstGenerations: relationship.secondGenerations,
                secondGenerations: relationship.firstGenerations,
                firstPath: relationship.secondPath,
                secondPath: relationship.firstPath
            });
        relationships.push(relationship);
    }

    relationships.sort((a, b) =>
        a.totalGenerations - b.totalGenerations
        || String(a.commonAncestor.full_name || '').localeCompare(String(b.commonAncestor.full_name || ''), 'vi')
    );
    const closestRelationship = relationships[0];
    return {
        status: closestRelationship ? 'related' : 'no-recorded-path',
        first,
        second,
        relationships: closestRelationship ? [closestRelationship] : []
    };
}

module.exports = { findRelationship };
