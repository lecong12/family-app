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
    ])), [
        [
            ['Đời 1', 2, false, [['Con của A và B', 2, ['a', 'b'], 0, false]]],
            ['Đời 2', 3, false, [['Con của C và D', 3, ['c', 'd'], 0, false]]]
        ],
        [
            ['Đời 2', 3, true, [['Con của C và D', 3, ['e'], 2, true]]]
        ]
    ]);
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

test('limits vertical register pages to two members by default', async () => {
    const { planMemberRegisterPages } = await import('../public/js/pdf-member-register.mjs');
    const pages = planMemberRegisterPages([{
        label: 'Đời 3',
        totalCount: 5,
        branches: [{
            label: 'Phái 1',
            totalCount: 5,
            families: [{ label: 'Con của A và B', totalCount: 5, members: ['a', 'b', 'c', 'd', 'e'] }]
        }]
    }]);

    assert.deepEqual(pages.map(page => page.groups.flatMap(group =>
        group.branches.flatMap(branch => branch.families.flatMap(family => family.members))
    )), [['a', 'b'], ['c', 'd'], ['e']]);
});

test('paginates complete branches in order within each generation', async () => {
    const { planMemberRegisterPages } = await import('../public/js/pdf-member-register.mjs');
    const pages = planMemberRegisterPages([{
        label: 'Đời 5',
        totalCount: 4,
        branches: [
            {
                label: 'Phái 1',
                totalCount: 2,
                families: [{
                    label: 'Gia đình A',
                    totalCount: 4,
                    members: [{ id: 'a1', order: 1 }, { id: 'a2', order: 2 }]
                }]
            },
            {
                label: 'Phái 2',
                totalCount: 2,
                families: [{
                    label: 'Gia đình B',
                    totalCount: 4,
                    members: [{ id: 'b1', order: 3 }, { id: 'b2', order: 4 }]
                }]
            }
        ]
    }]);

    assert.deepEqual(pages.map(page => page.groups.flatMap(group =>
        group.branches.map(branch => [
            branch.label,
            branch.families.flatMap(family => family.members.map(member => member.id)),
            branch.families.flatMap(family => family.memberNumbers)
        ])
    )), [
        [['Phái 1', ['a1', 'a2'], [1, 2]]],
        [['Phái 2', ['b1', 'b2'], [3, 4]]]
    ]);
});
