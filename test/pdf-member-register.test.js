const test = require('node:test');
const assert = require('node:assert/strict');

test('paginates generation and parent groups without losing sibling order', async () => {
    const { planMemberRegisterPages } = await import('../public/js/pdf-member-register.mjs');
    const pages = planMemberRegisterPages([
        {
            label: 'Đời 1',
            totalCount: 2,
            families: [{ label: 'Con của A và B', members: ['a', 'b'] }]
        },
        {
            label: 'Đời 2',
            totalCount: 3,
            families: [{ label: 'Con của C và D', members: ['c', 'd', 'e'] }]
        }
    ], 4);

    assert.deepEqual(pages.map(page => page.groups.map(group => [
        group.label,
        group.totalCount,
        group.continuation,
        group.families.map(family => [
            family.label,
            family.totalCount,
            family.members,
            family.startOrder,
            family.continuation
        ])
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
        families: [{ label: 'Con của A và B', members: ['a', 'b', 'c', 'd', 'e'] }]
    }]);

    assert.deepEqual(pages.map(page => page.groups.flatMap(group =>
        group.families.flatMap(family => family.members)
    )), [['a', 'b'], ['c', 'd'], ['e']]);
});
