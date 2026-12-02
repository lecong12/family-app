import '../member-card-order.js';
import { comparePdfMembers, createPdfFamilyDataFromMembers } from '../pdf-family-data.mjs';
import { normalizeMembers } from './data-adapter.mjs';

const { sortFamilyMembersByGender } = globalThis;
if (typeof sortFamilyMembersByGender !== 'function') {
    throw new Error('Không tải được quy tắc sắp xếp thành viên trong gia đình.');
}

const compareText = (first, second) =>
    String(first ?? '').localeCompare(String(second ?? ''), 'vi', { numeric: true });

export function buildFamilyGraph(sourceMembers) {
    const normalized = normalizeMembers(sourceMembers);
    const { members } = normalized;
    const byId = new Map(members.map(member => [member.id, member]));
    const warnings = [];
    const parentIds = new Map();
    const childrenByParent = new Map();
    const spouses = new Map();

    const addToSet = (map, key, value) => {
        if (!map.has(key)) map.set(key, new Set());
        map.get(key).add(value);
    };
    const addSpouse = (firstId, secondId) => {
        if (!firstId || !secondId) return;
        if (firstId === secondId) {
            warnings.push({
                code: 'SELF_SPOUSE',
                memberId: firstId,
                message: `Thành viên ${firstId} tự được liên kết là vợ/chồng của mình.`
            });
            return;
        }
        if (!byId.has(firstId) || !byId.has(secondId)) return;
        addToSet(spouses, firstId, secondId);
        addToSet(spouses, secondId, firstId);
    };

    if (normalized.duplicateIds.length) {
        warnings.push({
            code: 'DUPLICATE_ID',
            memberIds: normalized.duplicateIds,
            message: `Có mã thành viên trùng: ${normalized.duplicateIds.join(', ')}.`
        });
    }
    if (normalized.missingIdIndices.length) {
        warnings.push({
            code: 'MISSING_ID',
            records: normalized.missingIdIndices,
            message: `Có ${normalized.missingIdIndices.length} dòng thiếu mã thành viên.`
        });
    }
    if (normalized.invalidRecordIndices.length) {
        warnings.push({
            code: 'INVALID_RECORD',
            records: normalized.invalidRecordIndices,
            message: `Có ${normalized.invalidRecordIndices.length} dòng dữ liệu không hợp lệ.`
        });
    }

    members.forEach(member => {
        const parentIdsForMember = [...new Set([member.fid, member.mid].filter(Boolean))];
        parentIds.set(member.id, parentIdsForMember);

        parentIdsForMember.forEach(parentId => {
            if (parentId === member.id) {
                warnings.push({
                    code: 'SELF_PARENT',
                    memberId: member.id,
                    relatedId: parentId,
                    message: `Thành viên ${member.id} tự được liên kết làm cha/mẹ của mình.`
                });
            } else if (!byId.has(parentId)) {
                warnings.push({
                    code: 'MISSING_PARENT',
                    memberId: member.id,
                    relatedId: parentId,
                    message: `Không tìm thấy cha/mẹ ${parentId} của thành viên ${member.id}.`
                });
            } else {
                addToSet(childrenByParent, parentId, member.id);
            }
        });

        if (member.pid) {
            if (byId.has(member.pid)) {
                addSpouse(member.id, member.pid);
            } else {
                warnings.push({
                    code: 'MISSING_SPOUSE',
                    memberId: member.id,
                    relatedId: member.pid,
                    message: `Không tìm thấy vợ/chồng ${member.pid} của thành viên ${member.id}.`
                });
            }
        }

        if (member.fid && member.mid && byId.has(member.fid) && byId.has(member.mid)) {
            addSpouse(member.fid, member.mid);
        }
    });

    const remainingParentCount = new Map();
    const inferredGeneration = new Map();
    const queue = [];
    members.forEach(member => {
        const knownParents = (parentIds.get(member.id) || [])
            .filter(parentId => parentId !== member.id && byId.has(parentId));
        remainingParentCount.set(member.id, knownParents.length);
        const validStoredGeneration = Number.isInteger(member.generation) && member.generation > 0;
        inferredGeneration.set(member.id, knownParents.length === 0 && validStoredGeneration
            ? member.generation
            : 0);
        if (knownParents.length === 0) {
            if (!validStoredGeneration) inferredGeneration.set(member.id, 1);
            queue.push(member.id);
        }
    });

    for (let cursor = 0; cursor < queue.length; cursor++) {
        const parentId = queue[cursor];
        const parentMember = byId.get(parentId);
        const storedParentGeneration = parentMember
            && Number.isInteger(parentMember.generation)
            && parentMember.generation > 0
            ? parentMember.generation
            : 0;
        const parentGeneration = storedParentGeneration
            || inferredGeneration.get(parentId)
            || 1;
        for (const childId of childrenByParent.get(parentId) || []) {
            inferredGeneration.set(
                childId,
                Math.max(inferredGeneration.get(childId) || 0, parentGeneration + 1)
            );
            const remaining = remainingParentCount.get(childId) - 1;
            remainingParentCount.set(childId, remaining);
            if (remaining === 0) queue.push(childId);
        }
    }

    const unresolvedIds = members
        .filter(member => remainingParentCount.get(member.id) > 0)
        .map(member => member.id);
    if (unresolvedIds.length) {
        warnings.push({
            code: 'RELATION_CYCLE',
            memberIds: unresolvedIds,
            message: `Chu trình hoặc quan hệ cha mẹ vòng được phát hiện ở ${unresolvedIds.length} thành viên.`
        });
    }

    const generationById = new Map();
    members.forEach(member => {
        const derived = inferredGeneration.get(member.id);
        const stored = member.generation;
        if (stored !== null && (!Number.isInteger(stored) || stored < 1)) {
            warnings.push({
                code: 'INVALID_GENERATION',
                memberId: member.id,
                message: `Đời của thành viên ${member.id} không phải số nguyên dương.`
            });
        }
        const validStoredGeneration = Number.isInteger(stored) && stored > 0;
        const generation = derived > 0
            ? derived
            : validStoredGeneration ? stored : 1;
        generationById.set(member.id, generation);

        if (stored === null && derived === 0) {
            warnings.push({
                code: 'UNKNOWN_GENERATION',
                memberId: member.id,
                message: `Chưa xác định được đời của thành viên ${member.id}; tạm bố trí ở đời 1.`
            });
        } else if (
            stored !== null
            && derived > 0
            && (parentIds.get(member.id) || []).some(parentId => byId.has(parentId))
            && stored !== derived
        ) {
            warnings.push({
                code: 'GENERATION_MISMATCH',
                memberId: member.id,
                stored,
                inferred: derived,
                message: `Đời đã lưu của thành viên ${member.id} là ${stored}, nhưng quan hệ cha mẹ gợi ý đời ${derived}.`
            });
        }
    });

    const generations = [...new Set(generationById.values())].sort((a, b) => a - b);
    const pdfFamily = members.length ? createPdfFamilyDataFromMembers(members.map(member => ({
        ...member,
        generation: generationById.get(member.id)
    }))) : {
        roots: [],
        spousesByPerson: new Map(),
        childrenByParent: new Map()
    };
    const familyRankById = new Map();
    const familyStack = pdfFamily.roots.slice().reverse().map(person => String(person.id));
    const visitedFamilyIds = new Set();
    let familyRank = 0;
    while (familyStack.length) {
        const memberId = familyStack.pop();
        if (visitedFamilyIds.has(memberId)) continue;
        visitedFamilyIds.add(memberId);
        const familyMembers = [
            memberId,
            ...(pdfFamily.spousesByPerson.get(memberId) || [])
        ];
        familyMembers.forEach(familyMemberId => {
            if (!familyRankById.has(String(familyMemberId))) {
                familyRankById.set(String(familyMemberId), familyRank);
            }
        });
        familyRank++;
        const childIds = pdfFamily.childrenByParent.get(memberId) || [];
        for (let index = childIds.length - 1; index >= 0; index--) {
            familyStack.push(String(childIds[index]));
        }
    }
    members
        .filter(member => !familyRankById.has(member.id))
        .slice()
        .sort((first, second) => comparePdfMembers(
            { ...first, generation: generationById.get(first.id) },
            { ...second, generation: generationById.get(second.id) }
        ))
        .forEach(member => familyRankById.set(member.id, familyRank++));
    const membersByGeneration = new Map(generations.map(generation => [generation, []]));
    members.forEach(member => membersByGeneration.get(generationById.get(member.id)).push(member));
    const spouseClusterById = new Map();
    const clustersByGeneration = new Map();

    for (const generation of generations) {
        const seen = new Set();
        const clusters = [];
        for (const member of membersByGeneration.get(generation)) {
            if (seen.has(member.id)) continue;
            const stack = [member.id];
            const clusterMembers = [];
            seen.add(member.id);
            while (stack.length) {
                const id = stack.pop();
                clusterMembers.push(byId.get(id));
                for (const spouseId of spouses.get(id) || []) {
                    if (generationById.get(spouseId) === generation && !seen.has(spouseId)) {
                        seen.add(spouseId);
                        stack.push(spouseId);
                    }
                }
            }
            const familyMembers = sortFamilyMembersByGender(clusterMembers);
            const clusterId = `g${generation}:${familyMembers.map(person => person.id).sort(compareText).join('+')}`;
            familyMembers.forEach(person => spouseClusterById.set(person.id, clusterId));
            clusters.push({ id: clusterId, generation, members: familyMembers });
        }
        clusters.sort((first, second) => {
            const firstRank = first.members.reduce(
                (minimum, member) => Math.min(
                    minimum,
                    familyRankById.get(member.id) ?? Number.MAX_SAFE_INTEGER
                ),
                Number.MAX_SAFE_INTEGER
            );
            const secondRank = second.members.reduce(
                (minimum, member) => Math.min(
                    minimum,
                    familyRankById.get(member.id) ?? Number.MAX_SAFE_INTEGER
                ),
                Number.MAX_SAFE_INTEGER
            );
            return firstRank - secondRank || compareText(first.id, second.id);
        });
        clustersByGeneration.set(generation, clusters);
    }

    const orderedByGeneration = new Map(generations.map(generation => [
        generation,
        clustersByGeneration.get(generation).flatMap(cluster => cluster.members)
    ]));
    const parentLinks = [];
    members.forEach(member => {
        (parentIds.get(member.id) || []).forEach(parentId => {
            if (parentId !== member.id && byId.has(parentId)) {
                parentLinks.push({ parentId, childId: member.id });
            }
        });
    });

    const spouseLinks = [];
    const spouseSeen = new Set();
    spouses.forEach((spouseIds, memberId) => {
        spouseIds.forEach(spouseId => {
            const key = [memberId, spouseId].sort(compareText).join('|');
            if (!spouseSeen.has(key)) {
                spouseSeen.add(key);
                spouseLinks.push({ a: [memberId, spouseId].sort(compareText)[0], b: [memberId, spouseId].sort(compareText)[1] });
                if (generationById.get(memberId) !== generationById.get(spouseId)) {
                    const firstGeneration = generationById.get(memberId);
                    const secondGeneration = generationById.get(spouseId);
                    warnings.push({
                        code: 'CROSS_GENERATION_SPOUSE',
                        memberId,
                        relatedId: spouseId,
                        message: `Vợ/chồng ${memberId} và ${spouseId} được suy ra ở đời ${firstGeneration} và đời ${secondGeneration}. Hãy kiểm tra quan hệ cha/mẹ và vợ/chồng (fid/mid/pid).`
                    });
                }
            }
        });
    });

    return {
        members,
        byId,
        parentIds,
        childrenByParent,
        spouses,
        parentLinks,
        spouseLinks,
        generationById,
        generations,
        orderedByGeneration,
        spouseClusterById,
        warnings,
        duplicateIds: normalized.duplicateIds,
        missingIdIndices: normalized.missingIdIndices,
        invalidRecordIndices: normalized.invalidRecordIndices,
        sourceMemberCount: normalized.sourceMemberCount
    };
}
