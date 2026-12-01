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
