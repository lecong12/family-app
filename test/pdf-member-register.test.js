const test = require('node:test');
const assert = require('node:assert/strict');

test('paginates generation and parent groups without losing sibling order', async () => {
    const { planMemberRegisterPages } = await import('../public/js/pdf-member-register.mjs');
    const pages = planMemberRegisterPages([
        {
            label: 'Đời 1',
            totalCount: 2,
            branches: [{
                label: 'Phái 1',
                totalCount: 2,
                families: [{ label: 'Con của A và B', totalCount: 2, members: ['a', 'b'] }]
            }]
        },
        {
            label: 'Đời 2',
            totalCount: 3,
            branches: [{
                label: 'Phái 1',
                totalCount: 3,
                families: [{ label: 'Con của C và D', totalCount: 3, members: ['c', 'd', 'e'] }]
            }]
        }
    ], 4);

    assert.deepEqual(pages.map(page => page.groups.map(group => [
        group.label,
        group.totalCount,
        group.continuation,
        group.branches.flatMap(branch => branch.families.map(family => [
            family.label,
            family.totalCount,
            family.members,
            family.startOrder,
            family.continuation
        ]))
    ])), [[
        ['Đời 1', 2, false, [['Con của A và B', 2, ['a', 'b'], 0, false]]]
    ], [
        ['Đời 2', 3, false, [['Con của C và D', 3, ['c', 'd', 'e'], 0, false]]]
    ]]);
});

test('formats generation headings as Roman numerals and marks continued groups', async () => {
    const { formatRegisterGenerationHeading } = await import('../public/js/pdf-member-register.mjs');

    assert.equal(formatRegisterGenerationHeading('Đời 4'), 'ĐỜI THỨ IV');
    assert.equal(formatRegisterGenerationHeading('Đời 4', true), 'ĐỜI THỨ IV (TIẾP)');
    assert.equal(formatRegisterGenerationHeading('Chưa rõ đời'), 'CHƯA RÕ ĐỜI');
});

test('formats each member child list with its recorded order', async () => {
    const { formatRegisterChildren } = await import('../public/js/pdf-member-register.mjs');

    assert.equal(formatRegisterChildren([
        { full_name: 'Con cả', order: 1 },
        { full_name: 'Con thứ hai', order: 2 },
        { full_name: 'Chưa rõ thứ tự' }
    ]), 'trưởng Con cả; thứ 2 Con thứ hai; thứ 3 Chưa rõ thứ tự');
});

test('keeps eight siblings together on one register page by default', async () => {
    const { planMemberRegisterPages } = await import('../public/js/pdf-member-register.mjs');
    const pages = planMemberRegisterPages([{
        label: 'Đời 3',
        totalCount: 8,
        branches: [{
            label: 'Phái 4',
            totalCount: 8,
            families: [{ label: 'Con của A và B', totalCount: 8, members: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] }]
        }]
    }]);

    assert.equal(pages.length, 1);
    assert.deepEqual(pages.map(page => page.groups.flatMap(group =>
        group.branches.flatMap(branch => branch.families.flatMap(family => family.members))
    )), [['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']]);
});

test('marks a family continuing only when its child list exceeds page capacity', async () => {
    const { planMemberRegisterPages } = await import('../public/js/pdf-member-register.mjs');
    const pages = planMemberRegisterPages([{
        label: 'Đời 6',
        totalCount: 9,
        branches: [{
            label: 'Phái 1',
            totalCount: 9,
            families: [{
                label: 'Con của A và B',
                totalCount: 9,
                members: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i']
            }]
        }]
    }], 8);

    assert.deepEqual(pages.map(page => page.groups[0].branches[0].families[0]), [
        {
            label: 'Con của A và B',
            totalCount: 9,
            members: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'],
            memberNumbers: [1, 2, 3, 4, 5, 6, 7, 8],
            startOrder: 0,
            continuation: false
        },
        {
            label: 'Con của A và B',
            totalCount: 9,
            members: ['i'],
            memberNumbers: [9],
            startOrder: 8,
            continuation: true
        }
    ]);
});

test('keeps sixteen siblings together on one page by default', async () => {
    const { planMemberRegisterPages } = await import('../public/js/pdf-member-register.mjs');
    const members = Array.from({ length: 16 }, (_, index) => `child-${index + 1}`);
    const pages = planMemberRegisterPages([{
        label: 'Đời 6',
        totalCount: members.length,
        branches: [{
            label: 'Phái 1',
            totalCount: members.length,
            families: [{
                label: 'Con của A và B',
                totalCount: members.length,
                members
            }]
        }]
    }]);

    assert.equal(pages.length, 1);
    assert.deepEqual(pages[0].groups[0].branches[0].families[0].members, members);
});

test('starts a new page instead of splitting a family that fits on one page', async () => {
    const { planMemberRegisterPages } = await import('../public/js/pdf-member-register.mjs');
    const pages = planMemberRegisterPages([{
        label: 'Đời 5',
        totalCount: 10,
        branches: [{
            label: 'Phái 1',
            totalCount: 10,
            families: [
                { label: 'Gia đình A', totalCount: 5, members: ['a1', 'a2', 'a3', 'a4', 'a5'] },
                { label: 'Gia đình B', totalCount: 5, members: ['b1', 'b2', 'b3', 'b4', 'b5'] }
            ]
        }]
    }], 8);

    assert.deepEqual(pages.map(page => page.groups.flatMap(group =>
        group.branches.flatMap(branch => branch.families.map(family => family.members))
    )), [
        [['a1', 'a2', 'a3', 'a4', 'a5']],
        [['b1', 'b2', 'b3', 'b4', 'b5']]
    ]);
});
