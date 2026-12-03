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

function getAncestorTitle(distance, ancestor) {
    if (distance === 1) return 'Cha';
    if (distance === 2) return ancestor?.gender === 'Nữ' ? 'Bà nội' : 'Ông nội';
    if (distance === 3) return 'Cố nội';
    if (distance === 4) return 'Vãi';
    if (distance === 5) return 'Cao';
    if (distance > 5) return 'Ngài';
    return '';
}

function getDirectOrBranchLabel(first, second, relationship) {
    if (relationship.firstGenerations === 0) {
        return getAncestorTitle(relationship.secondGenerations, first);
    }
    if (relationship.secondGenerations === 0) {
        return getDescendantLabel(relationship.firstGenerations);
    }
    if (relationship.firstGenerations === relationship.secondGenerations) {
        return 'Anh/chị/em cùng dòng cha';
    }
    return 'Quan hệ cùng dòng cha';
}

function getDescendantLabel(distance) {
    if (distance === 1) return 'Con';
    if (distance === 2) return 'Cháu';
    if (distance === 3) return 'Chắt';
    if (distance === 4) return 'Chút';
    if (distance === 5) return 'Chít';
    return 'Hậu duệ';
}

function getPaternalCousinKinship(first, second, relationship, membersById) {
    if (relationship.firstGenerations === 2 && relationship.secondGenerations === 2) {
        const firstFather = relationship.firstPath[1];
        const secondFather = relationship.secondPath[1];
        if (!areFullSiblings(firstFather, secondFather, membersById)) return null;

        const bothMen = first.gender === 'Nam' && second.gender === 'Nam';
        const bothWomen = first.gender === 'Nữ' && second.gender === 'Nữ';
        const siblings = bothMen ? 'anh em' : bothWomen ? 'chị em' : 'anh chị em';
        return {
            kinship: `${siblings} con chú con bác`,
            commonAncestorTitle: 'Ông nội',
            relationshipType: 'paternal-cousins',
            firstToSecond: `${siblings} con chú con bác`,
            secondToFirst: `${siblings} con chú con bác`
        };
    }

    if (relationship.firstGenerations === 3 && relationship.secondGenerations === 3) {
        const firstFather = relationship.firstPath[2];
        const secondFather = relationship.secondPath[2];
        if (!areFullSiblings(firstFather, secondFather, membersById)) return null;
        return {
            kinship: 'anh em thúc bá lại',
            commonAncestorTitle: 'Cố nội',
            relationshipType: 'paternal-cousins',
            firstToSecond: 'anh em thúc bá lại',
            secondToFirst: 'anh em thúc bá lại'
        };
    }

    return null;
}

function getPaternalAuntOrUncle(first, second, relationship) {
    const firstFather = relationship.firstGenerations === 2 ? relationship.firstPath[1] : null;
    const secondCandidate = relationship.secondGenerations === 1 ? relationship.secondPath[1] : null;
    if (firstFather && secondCandidate
        && normalizeId(firstFather.fid)
        && normalizeId(firstFather.fid) === normalizeId(secondCandidate.fid)
        && normalizeId(firstFather.mid)
        && normalizeId(firstFather.mid) === normalizeId(secondCandidate.mid)) {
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
        && normalizeId(secondFather.fid) === normalizeId(firstCandidate.fid)
        && normalizeId(secondFather.mid)
        && normalizeId(secondFather.mid) === normalizeId(firstCandidate.mid)) {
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
        const kinship = getPaternalCousinKinship(first, second, relationship, membersById)
            || getPaternalAuntOrUncle(first, second, relationship);
        relationship.kinship = kinship?.kinship || null;
        relationship.commonAncestorTitle = kinship?.commonAncestorTitle || null;
        relationship.relationshipType = kinship?.relationshipType || null;
        relationship.firstToSecond = kinship?.firstToSecond
            || getDirectOrBranchLabel(first, second, relationship);
        relationship.secondToFirst = kinship?.secondToFirst
            || getDirectOrBranchLabel(second, first, {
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
