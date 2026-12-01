import { comparePdfMembers } from './pdf-family-data.mjs';

export function planPdfFolderTreePages(family, roots, maxRowsPerPage = 900) {
    if (!Array.isArray(roots) || !roots.length) return [];

    const rows = [];
    const visited = new Set();
    const primaryIds = new Set();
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
        rows.push({ person, spouses, depth });

        const children = (family.childrenByParent.get(id) || [])
            .map(childId => family.personById.get(String(childId)))
            .filter(Boolean)
            .sort(comparePdfMembers);
        children.forEach(child => visit(child, depth + 1));
    };

    roots.slice().sort(comparePdfMembers).forEach(root => visit(root, 0));
    const pageSize = Math.max(1, Math.floor(Number(maxRowsPerPage) || 900));
    const pages = [];
    for (let start = 0; start < rows.length; start += pageSize) {
        pages.push({
            sequence: pages.length,
            rows: rows.slice(start, start + pageSize)
        });
    }
    return pages;
}
