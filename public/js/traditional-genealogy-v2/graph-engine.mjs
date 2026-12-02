import { normalizeMembers } from './data-adapter.mjs';

const compareText = (first, second) =>
    String(first ?? '').localeCompare(String(second ?? ''), 'vi', { numeric: true });

const compareOrder = (first, second) =>
    (first.order ?? Number.MAX_SAFE_INTEGER) - (second.order ?? Number.MAX_SAFE_INTEGER);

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
        for (const childId of childrenByParent.get(parentId) || []) {
            inferredGeneration.set(
                childId,
                Math.max(inferredGeneration.get(childId) || 0, (inferredGeneration.get(parentId) || 1) + 1)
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
        const generation = stored !== null && Number.isInteger(stored) && stored > 0
            ? stored
            : derived > 0 ? derived : 1;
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
            clusterMembers.sort((first, second) =>
                compareOrder(first, second)
                || compareText(first.full_name, second.full_name)
                || compareText(first.id, second.id)
            );
            const clusterId = `g${generation}:${clusterMembers.map(person => person.id).sort(compareText).join('+')}`;
            clusterMembers.forEach(person => spouseClusterById.set(person.id, clusterId));
            clusters.push({ id: clusterId, generation, members: clusterMembers });
        }
        clustersByGeneration.set(generation, clusters);
    }

    const clusterPosition = new Map();
    for (const generation of generations) {
        const clusters = clustersByGeneration.get(generation);
        const positionScore = cluster => {
            const parentClusters = new Set();
            cluster.members.forEach(member => {
                (parentIds.get(member.id) || []).forEach(parentId => {
                    const clusterId = spouseClusterById.get(parentId);
                    if (clusterId) parentClusters.add(clusterId);
                });
            });
            const positions = [...parentClusters]
                .map(clusterId => clusterPosition.get(clusterId))
                .filter(Number.isFinite);
            return positions.length
                ? positions.reduce((total, position) => total + position, 0) / positions.length
                : Number.MAX_SAFE_INTEGER;
        };
        clusters.sort((first, second) =>
            positionScore(first) - positionScore(second)
            || compareText(first.members[0]?.branch, second.members[0]?.branch)
            || compareOrder(first.members[0], second.members[0])
            || compareText(first.members[0]?.full_name, second.members[0]?.full_name)
            || compareText(first.id, second.id)
        );
        clusters.forEach((cluster, index) => clusterPosition.set(cluster.id, index));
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
                    warnings.push({
                        code: 'CROSS_GENERATION_SPOUSE',
                        memberId,
                        relatedId: spouseId,
                        message: `Vợ/chồng ${memberId} và ${spouseId} được ghi ở khác đời.`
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
