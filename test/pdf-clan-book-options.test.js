const test = require('node:test');
const assert = require('node:assert/strict');

test('normalizes supported layout settings and bounds custom text', async () => {
    const { normalizeClanBookOptions } = await import('../public/js/pdf-clan-book-options.mjs');
    const options = normalizeClanBookOptions({
        paperSize: 'A3',
        treeDensity: 'readable',
        font: 'sans',
        includeCover: false,
        compiledYear: ' 2026 ',
        preface: `  ${'lời '.repeat(2000)}  `
    });

    assert.equal(options.paperSize, 'A3');
    assert.equal(options.treeDensity, 'readable');
    assert.equal(options.font, 'sans');
    assert.equal(options.includeCover, false);
    assert.equal(options.includeFolderTree, true);
    assert.equal(options.treeLayout, 'single');
    assert.equal(options.treeUnlinked, false);
    assert.equal(options.watermark, 'phoenix');
    assert.equal(options.backgroundPreset, 'son-thuy-light');
    assert.equal(options.pattern, 'clouds');
    assert.equal(options.compiledYear, '2026');
    assert.equal(options.preface.length, 6000);
    assert.equal(options.includeContents, true);
    assert.equal(options.familyName, '');
    assert.equal(options.location, '');
    assert.equal(options.compiledYear, '2026');
});

test('does not inject hard-coded family metadata when no saved values are provided', async () => {
    const { normalizeClanBookOptions } = await import('../public/js/pdf-clan-book-options.mjs');
    const options = normalizeClanBookOptions();

    assert.equal(options.familyName, '');
    assert.equal(options.location, '');
    assert.equal(options.compiledYear, '');
});

test('normalizes tree layout, detached-member and watermark choices', async () => {
    const { normalizeClanBookOptions } = await import('../public/js/pdf-clan-book-options.mjs');
    const options = normalizeClanBookOptions({
        treeLayout: 'paged',
        treeUnlinked: true,
        includeFolderTree: false,
        watermark: 'dragon'
    });

    assert.equal(options.treeLayout, 'paged');
    assert.equal(options.treeUnlinked, true);
    assert.equal(options.includeFolderTree, false);
    assert.equal(options.watermark, 'dragon');
});

test('normalizes saved clan-book content for the PDF introduction and cover', async () => {
    const { normalizeClanBookOptions } = await import('../public/js/pdf-clan-book-options.mjs');
    const options = normalizeClanBookOptions({
        preface: 'Lời nói đầu',
        history: 'Phả ký',
        ngoai_pha: 'Ngoại phả',
        phu_khao: 'Phụ khảo',
        familyName: 'Họ Lê Công',
        location: 'Quảng Trị',
        compiledYear: '2025',
        ancestralHall: 'Nhà thờ họ',
        ancestorAnniversary: 'Ngày 12 tháng Giêng',
        chiefName: 'Trưởng họ',
        compilers: 'Ban biên soạn'
    });

    assert.equal(options.preface, 'Lời nói đầu');
    assert.equal(options.history, 'Phả ký');
    assert.equal(options.ngoai_pha, 'Ngoại phả');
    assert.equal(options.phu_khao, 'Phụ khảo');
    assert.equal(options.familyName, 'Họ Lê Công');
    assert.equal(options.location, 'Quảng Trị');
    assert.equal(options.compiledYear, '2025');
    assert.equal(options.ancestralHall, 'Nhà thờ họ');
    assert.equal(options.ancestorAnniversary, 'Ngày 12 tháng Giêng');
    assert.equal(options.chiefName, 'Trưởng họ');
    assert.equal(options.compilers, 'Ban biên soạn');
});

test('plans table-of-contents page numbers from enabled sections and front matter', async () => {
    const { planClanBookSections } = await import('../public/js/pdf-clan-book-options.mjs');
    const sections = planClanBookSections(
        { introduction: 2, tree: 3, register: 4, profiles: 1 },
        {
            includeCover: true,
            includeContents: true,
            includeIntroduction: true,
            includeTree: true,
            includeRegister: false,
            includeProfiles: false
        }
    );

    assert.deepEqual(sections.map(section => [section.key, section.startPage, section.pageCount]), [
        ['introduction', 3, 2],
        ['tree', 5, 3]
    ]);
});

test('does not reserve pages for disabled or empty sections', async () => {
    const { planClanBookSections } = await import('../public/js/pdf-clan-book-options.mjs');
    const sections = planClanBookSections(
        { tree: 2, register: 4, appendix: 0 },
        { includeCover: false, includeContents: false, includeTree: true, includeRegister: false }
    );

    assert.deepEqual(sections, [{
        key: 'tree',
        title: 'Sơ đồ phả hệ',
        startPage: 1,
        pageCount: 2
    }]);
});

test('includes the folder tree in the planned contents when enabled', async () => {
    const { planClanBookSections } = await import('../public/js/pdf-clan-book-options.mjs');
    const sections = planClanBookSections(
        { tree: 1, folderTree: 2 },
        { includeCover: false, includeContents: false, includeTree: true, includeFolderTree: true }
    );

    assert.deepEqual(sections.map(section => [section.key, section.startPage, section.pageCount]), [
        ['tree', 1, 1],
        ['folderTree', 2, 2]
    ]);
});

test('plans a folder outline in bounded pages without losing disconnected roots', async () => {
    const { createPdfFamilyDataFromMembers } = await import('../public/js/pdf-family-data.mjs');
    const { planPdfFolderTreePages } = await import('../public/js/pdf-folder-tree.mjs');
    const family = createPdfFamilyDataFromMembers([
        { id: 'root', full_name: 'Tổ tiên', generation: 1 },
        { id: 'child', full_name: 'Người con', fid: 'root', generation: 2 },
        { id: 'orphan', full_name: 'Người chưa nối', generation: 4 }
    ]);
    const pages = planPdfFolderTreePages(family, family.roots, 2);

    assert.equal(pages.length, 2);
    assert.deepEqual(pages.flatMap(page => page.rows.map(row => row.person.id)), [
        'root',
        'child',
        'orphan'
    ]);
    assert.deepEqual(pages[1].rows.map(row => row.depth), [0]);
    assert.deepEqual(Array.from(family.connectedRootIds), ['root']);
});

test('splits a long folder outline into short A4-sized row groups by default', async () => {
    const { createPdfFamilyDataFromMembers } = await import('../public/js/pdf-family-data.mjs');
    const { planPdfFolderTreePages } = await import('../public/js/pdf-folder-tree.mjs');
    const members = Array.from({ length: 60 }, (_, index) => ({
        id: `member-${index + 1}`,
        full_name: `Thành viên ${index + 1}`,
        generation: 1,
        order: index + 1
    }));
    const family = createPdfFamilyDataFromMembers(members);
    const pages = planPdfFolderTreePages(family, family.roots);

    assert.equal(pages.length, 8);
    assert.ok(pages.every(page => page.rows.length <= 8));
    assert.equal(pages.flatMap(page => page.rows).length, members.length);
});

test('shows generation totals, parent child counts, and sibling order in folder pages', async () => {
    const { createPdfFamilyDataFromMembers } = await import('../public/js/pdf-family-data.mjs');
    const { planPdfFolderTreePages } = await import('../public/js/pdf-folder-tree.mjs');
    const family = createPdfFamilyDataFromMembers([
        { id: 'father', full_name: 'Cha', generation: 1, order: 1, gender: 'Nam' },
        { id: 'mother', full_name: 'Mẹ', generation: 1, order: 2, gender: 'Nữ' },
        { id: 'first', full_name: 'Con cả', generation: 2, order: 1, gender: 'Nam', fid: 'father', mid: 'mother' },
        { id: 'second', full_name: 'Con thứ', generation: 2, order: 2, gender: 'Nữ', fid: 'father', mid: 'mother' }
    ]);
    const pages = planPdfFolderTreePages(family, family.roots, 8);
    const generation = pages.flatMap(page => page.groups).find(group => group.label === 'Đời 2');

    assert.equal(generation.totalCount, 2);
    assert.equal(generation.branches[0].families[0].totalCount, 2);
    assert.deepEqual(generation.branches[0].families[0].rows.map(row => row.siblingOrder), [1, 2]);
});

test('lists folder rows by ascending generation and branch number', async () => {
    const { createPdfFamilyDataFromMembers } = await import('../public/js/pdf-family-data.mjs');
    const { planPdfFolderTreePages } = await import('../public/js/pdf-folder-tree.mjs');
    const family = createPdfFamilyDataFromMembers([
        { id: 'branch-10', full_name: 'Phái mười', generation: 2, branch: '10', order: 1 },
        { id: 'generation-1', full_name: 'Đời một', generation: 1, branch: '2', order: 1 },
        { id: 'branch-2', full_name: 'Phái hai', generation: 2, branch: '2', order: 1 },
        { id: 'branch-1', full_name: 'Phái một', generation: 2, branch: '1', order: 1 }
    ]);
    const pages = planPdfFolderTreePages(family, family.roots, 8);

    assert.deepEqual(pages.flatMap(page => page.rows.map(row => row.person.id)), [
        'generation-1',
        'branch-1',
        'branch-2',
        'branch-10'
    ]);
    assert.deepEqual(pages[0].groups.map(group => [
        group.label,
        group.branches.map(branch => branch.label)
    ]), [
        ['Đời 1', ['Phái 2']],
        ['Đời 2', ['Phái 1', 'Phái 2', 'Phái 10']]
    ]);
});

test('preserves sibling order when one parent family spans multiple branches', async () => {
    const { createPdfFamilyDataFromMembers } = await import('../public/js/pdf-family-data.mjs');
    const { planPdfFolderTreePages } = await import('../public/js/pdf-folder-tree.mjs');
    const family = createPdfFamilyDataFromMembers([
        { id: 'father', full_name: 'Cha', generation: 1, branch: '1', order: 1, gender: 'Nam', pid: 'mother' },
        { id: 'mother', full_name: 'Mẹ', generation: 1, branch: '1', order: 2, gender: 'Nữ', pid: 'father' },
        { id: 'branch-1-child', full_name: 'Con phái một', generation: 2, branch: '1', order: 1, fid: 'father', mid: 'mother' },
        { id: 'branch-2-child', full_name: 'Con phái hai', generation: 2, branch: '2', order: 2, fid: 'father', mid: 'mother' }
    ]);
    const pages = planPdfFolderTreePages(family, family.roots, 8);
    const generation = pages.flatMap(page => page.groups).find(group => group.label === 'Đời 2');

    assert.deepEqual(generation.branches.map(branch => [
        branch.label,
        branch.families[0].totalCount,
        branch.families[0].rows.map(row => row.siblingOrder)
    ]), [
        ['Phái 1', 2, [1]],
        ['Phái 2', 2, [2]]
    ]);
});

test('accepts large tree-diagram paper sizes up to A0', async () => {
    const { normalizeClanBookOptions } = await import('../public/js/pdf-clan-book-options.mjs');

    for (const paperSize of ['A4', 'A3', 'A2', 'A1', 'A0']) {
        assert.equal(normalizeClanBookOptions({ paperSize }).paperSize, paperSize);
    }
    assert.equal(normalizeClanBookOptions({ paperSize: 'A5' }).paperSize, 'A4');
});
