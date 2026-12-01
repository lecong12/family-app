import { createPdfFamilyDataFromMembers } from './pdf-family-data.mjs';
import treePdfPages from './tree-pdf-pages.js';

const { planTreePdfPages } = treePdfPages;
const PAGE_BRANCH_BUDGET = 8;
const MAX_ROOTS_PER_PAGE = 6;

function idOf(person) {
    return String(person.id);
}

function splitWidePages(pages, family, budget) {
    const visibleChildren = (page, id) => (family.childrenByParent.get(String(id)) || [])
        .map(childId => family.personById.get(String(childId)))
        .filter(person => person &&
            (!page.memberFilter || page.memberFilter.has(idOf(person))));

    const collectPageMembers = (page, roots) => {
        const included = new Set();
        const stack = roots.slice().reverse();
        while (stack.length) {
            const person = stack.pop();
            const id = idOf(person);
            if (included.has(id) || (page.memberFilter && !page.memberFilter.has(id))) continue;
            included.add(id);
            const children = visibleChildren(page, id);
            for (let index = children.length - 1; index >= 0; index--) {
                stack.push(children[index]);
            }
        }
        return included;
    };

    const output = [];
    const appendRefinedPage = (page, depth = 0) => {
        if (depth > 8) {
            output.push(page);
            return;
        }

        const hasBroadRoot = page.roots.some(root =>
            visibleChildren(page, idOf(root)).length > budget
        );
        if (hasBroadRoot && page.roots.length > 1) {
            page.roots.forEach((root, index) => {
                appendRefinedPage({
                    ...page,
                    roots: [root],
                    memberFilter: collectPageMembers(page, [root]),
                    title: `${page.title} — Nhánh ${index + 1}`
                }, depth + 1);
            });
            return;
        }

        if (page.roots.length > MAX_ROOTS_PER_PAGE) {
            for (let start = 0; start < page.roots.length; start += MAX_ROOTS_PER_PAGE) {
                const roots = page.roots.slice(start, start + MAX_ROOTS_PER_PAGE);
                appendRefinedPage({
                    ...page,
                    roots,
                    memberFilter: collectPageMembers(page, roots),
                    title: `${page.title} — Cụm ${Math.floor(start / MAX_ROOTS_PER_PAGE) + 1}`
                }, depth + 1);
            }
            return;
        }

        if (page.roots.length === 1) {
            const root = page.roots[0];
            const children = visibleChildren(page, idOf(root));
            if (children.length > budget) {
                for (let start = 0; start < children.length; start += budget) {
                    const group = children.slice(start, start + budget);
                    const members = new Set([idOf(root)]);
                    group.forEach(child => {
                        collectPageMembers(page, [child]).forEach(id => members.add(id));
                    });
                    appendRefinedPage({
                        ...page,
                        roots: [root],
                        memberFilter: members,
                        title: `${page.title} — Nhánh ${start + 1}-${start + group.length}`,
                        subtitle: 'Tổng quan một phần các nhánh con'
                    }, depth + 1);
                }
                return;
            }
        }

        output.push(page);
    };

    pages.forEach(page => appendRefinedPage(page));
    return output.map((page, sequence) => ({ ...page, sequence }));
}

export function prepareTreePdfV2(sourceMembers) {
    const family = createPdfFamilyDataFromMembers(sourceMembers);
    const plannedPages = planTreePdfPages({
        ...family,
        generationOffset: 0,
        budget: PAGE_BRANCH_BUDGET
    });
    const pages = splitWidePages(plannedPages, family, PAGE_BRANCH_BUDGET);
    if (!pages.length) throw new Error('Không có nhánh gia phả hợp lệ để xuất PDF.');
    return { family, pages };
}
