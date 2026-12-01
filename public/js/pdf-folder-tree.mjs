import { comparePdfMembers, generationOf } from './pdf-family-data.mjs';

export function planPdfFolderTreePages(family, roots, maxRowsPerPage = 8) {
    if (!Array.isArray(roots) || !roots.length) return [];

    const rows = [];
    const visited = new Set();
    const primaryIds = new Set();
    const generationCounts = new Map();
    const familyGroups = new Map();
    const detailsByMember = new Map();
    family.members.forEach(member => {
        const generation = generationOf(member);
        const generationLabel = generation === null ? 'Chưa rõ đời' : `Đời ${generation}`;
        generationCounts.set(generationLabel, (generationCounts.get(generationLabel) || 0) + 1);
        const fatherId = String(member.fid || '').trim();
        const motherId = String(member.mid || '').trim();
        const parentKey = fatherId || motherId
            ? `${fatherId}\u0000${motherId}`
            : `unknown:${String(member.id)}`;
        const key = `${generationLabel}\u0000${parentKey}`;
        if (!familyGroups.has(key)) {
            const fatherName = family.personById.get(fatherId)?.full_name;
            const motherName = family.personById.get(motherId)?.full_name;
            familyGroups.set(key, {
                generationLabel,
                parentKey,
                label: fatherId || motherId
                    ? `Con của ${fatherName || 'chưa rõ cha'} và ${motherName || 'chưa rõ mẹ'}`
                    : 'Cha mẹ chưa cập nhật',
                members: []
            });
        }
        familyGroups.get(key).members.push(member);
    });
    familyGroups.forEach(group => {
        group.members.sort(comparePdfMembers).forEach((member, index) => {
            const order = Number.parseInt(member.order, 10);
            detailsByMember.set(String(member.id), {
                generationLabel: group.generationLabel,
                generationTotalCount: generationCounts.get(group.generationLabel),
                familyKey: `${group.generationLabel}\u0000${group.parentKey}`,
                familyLabel: group.label,
                familyTotalCount: group.members.length,
                siblingOrder: Number.isFinite(order) && order > 0 ? order : index + 1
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
                    familiesByKey: new Map()
                });
            }
            const generationGroup = groupsByGeneration.get(generationLabel);
            const familyKey = row.familyKey || `unknown:${String(row.person.id)}`;
            if (!generationGroup.familiesByKey.has(familyKey)) {
                generationGroup.familiesByKey.set(familyKey, {
                    label: row.familyLabel || 'Cha mẹ chưa cập nhật',
                    totalCount: row.familyTotalCount || 1,
                    rows: []
                });
            }
            generationGroup.familiesByKey.get(familyKey).rows.push(row);
        });
        const groups = Array.from(groupsByGeneration.values()).map(group => ({
            label: group.label,
            totalCount: group.totalCount,
            continuation: false,
            families: Array.from(group.familiesByKey.values())
        }));
        const previousPageLastGeneration = pages.length
            ? pages[pages.length - 1].rows[pages[pages.length - 1].rows.length - 1].generationLabel
            : null;
        if (groups.length && groups[0].label === previousPageLastGeneration) {
            groups[0].continuation = true;
        }
        pages.push({
            sequence: pages.length,
            rows: pageRows,
            groups
        });
    }
    return pages;
}
