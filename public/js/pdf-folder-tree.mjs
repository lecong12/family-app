import {
    branchKeyOf,
    branchLabelOf,
    comparePdfBranches,
    comparePdfMembers,
    generationOf
} from './pdf-family-data.mjs';

export function planPdfFolderTreePages(family, roots, maxRowsPerPage = 8) {
    if (!Array.isArray(roots) || !roots.length) return [];

    const rows = [];
    const visited = new Set();
    const primaryIds = new Set();
    const generationCounts = new Map();
    const branchCounts = new Map();
    const familyCountsByParents = new Map();
    const siblingsByParents = new Map();
    const familyGroups = new Map();
    const detailsByMember = new Map();
    family.members.forEach(member => {
        const generation = generationOf(member);
        const generationLabel = generation === null ? 'Chưa rõ đời' : `Đời ${generation}`;
        generationCounts.set(generationLabel, (generationCounts.get(generationLabel) || 0) + 1);
        const branchKey = branchKeyOf(member);
        const branchCountKey = `${generationLabel}\u0000${branchKey}`;
        branchCounts.set(branchCountKey, (branchCounts.get(branchCountKey) || 0) + 1);
        const fatherId = String(member.fid || '').trim();
        const motherId = String(member.mid || '').trim();
        const parentKey = fatherId || motherId
            ? `${fatherId}\u0000${motherId}`
            : `unknown:${String(member.id)}`;
        const parentGroupKey = `${generationLabel}\u0000${parentKey}`;
        familyCountsByParents.set(
            parentGroupKey,
            (familyCountsByParents.get(parentGroupKey) || 0) + 1
        );
        if (!siblingsByParents.has(parentGroupKey)) siblingsByParents.set(parentGroupKey, []);
        siblingsByParents.get(parentGroupKey).push(member);
        const key = `${generationLabel}\u0000${branchKey}\u0000${parentKey}`;
        if (!familyGroups.has(key)) {
            const fatherName = family.personById.get(fatherId)?.full_name;
            const motherName = family.personById.get(motherId)?.full_name;
            familyGroups.set(key, {
                generationLabel,
                branchKey,
                branchLabel: branchLabelOf(member),
                parentKey,
                parentGroupKey,
                label: fatherId || motherId
                    ? `Con của ${fatherName || 'chưa rõ cha'} và ${motherName || 'chưa rõ mẹ'}`
                    : 'Cha mẹ chưa cập nhật',
                members: []
            });
        }
        familyGroups.get(key).members.push(member);
    });
    const siblingOrderByMember = new Map();
    siblingsByParents.forEach(siblings => {
        siblings.sort(comparePdfMembers).forEach((member, index) => {
            const order = Number.parseInt(member.order, 10);
            siblingOrderByMember.set(
                String(member.id),
                Number.isFinite(order) && order > 0 ? order : index + 1
            );
        });
    });
    familyGroups.forEach(group => {
        group.members.sort(comparePdfMembers).forEach(member => {
            detailsByMember.set(String(member.id), {
                generationLabel: group.generationLabel,
                generationTotalCount: generationCounts.get(group.generationLabel),
                branchKey: group.branchKey,
                branchLabel: group.branchLabel,
                branchTotalCount: branchCounts.get(`${group.generationLabel}\u0000${group.branchKey}`),
                familyKey: `${group.generationLabel}\u0000${group.branchKey}\u0000${group.parentKey}`,
                familyLabel: group.label,
                familyTotalCount: familyCountsByParents.get(group.parentGroupKey),
                siblingOrder: siblingOrderByMember.get(String(member.id))
            });
        });
    });

    const collectPrimaryIds = person => {
        const id = String(person.id);
        if (primaryIds.has(id)) return;
        primaryIds.add(id);
        (family.childrenByParent.get(id) || [])
            .map(childId => family.personById.get(String(childId)))
            .filter(Boolean)
            .forEach(collectPrimaryIds);
    };
    roots.forEach(collectPrimaryIds);

    const visit = (person, depth) => {
        const id = String(person.id);
        if (visited.has(id)) return;
        visited.add(id);

        const spouses = (family.spousesByPerson.get(id) || [])
            .map(spouseId => family.personById.get(String(spouseId)))
            .filter(spouse => spouse && !primaryIds.has(String(spouse.id)));
        rows.push({
            person,
            spouses,
            depth,
            ...detailsByMember.get(id)
        });

        const children = (family.childrenByParent.get(id) || [])
            .map(childId => family.personById.get(String(childId)))
            .filter(Boolean)
            .sort(comparePdfMembers);
        children.forEach(child => visit(child, depth + 1));
    };

    roots.slice().sort(comparePdfMembers).forEach(root => visit(root, 0));
    rows.sort((first, second) => comparePdfMembers(first.person, second.person));
    const pageSize = Math.max(1, Math.floor(Number(maxRowsPerPage) || 8));
    const pages = [];
    for (let start = 0; start < rows.length; start += pageSize) {
        const pageRows = rows.slice(start, start + pageSize);
        const groupsByGeneration = new Map();
        pageRows.forEach(row => {
            const generationLabel = row.generationLabel || 'Chưa rõ đời';
            if (!groupsByGeneration.has(generationLabel)) {
                groupsByGeneration.set(generationLabel, {
                    label: generationLabel,
                    totalCount: row.generationTotalCount || 0,
                    branchesByKey: new Map()
                });
            }
            const generationGroup = groupsByGeneration.get(generationLabel);
            const branchKey = row.branchKey || '0';
            if (!generationGroup.branchesByKey.has(branchKey)) {
                generationGroup.branchesByKey.set(branchKey, {
                    key: branchKey,
                    label: row.branchLabel || 'Chưa phân phái',
                    totalCount: row.branchTotalCount || 0,
                    familiesByKey: new Map()
                });
            }
            const branchGroup = generationGroup.branchesByKey.get(branchKey);
            const familyKey = row.familyKey || `unknown:${String(row.person.id)}`;
            if (!branchGroup.familiesByKey.has(familyKey)) {
                branchGroup.familiesByKey.set(familyKey, {
                    label: row.familyLabel || 'Cha mẹ chưa cập nhật',
                    totalCount: row.familyTotalCount || 1,
                    rows: []
                });
            }
            branchGroup.familiesByKey.get(familyKey).rows.push(row);
        });
        const groups = Array.from(groupsByGeneration.values()).map(group => ({
            label: group.label,
            totalCount: group.totalCount,
            continuation: false,
            branches: Array.from(group.branchesByKey.values())
                .sort((first, second) => comparePdfBranches(
                    { branch: first.key },
                    { branch: second.key }
                ))
                .map(branch => ({
                    ...branch,
                    continuation: false,
                    families: Array.from(branch.familiesByKey.values())
                }))
        }));
        const previousPageLastRow = pages.length
            ? pages[pages.length - 1].rows[pages[pages.length - 1].rows.length - 1]
            : null;
        if (groups.length && groups[0].label === previousPageLastRow?.generationLabel) {
            groups[0].continuation = true;
            if (pageRows[0]?.branchKey === previousPageLastRow.branchKey) {
                groups[0].branches[0].continuation = true;
            }
        }
        pages.push({
            sequence: pages.length,
            rows: pageRows,
            groups
        });
    }
    return pages;
}
