import test from 'node:test';
import assert from 'node:assert/strict';
import {
    DRAGON_PAIR_ARTWORK,
    HEADER_ARTWORK_GAP_MM,
    TRADITIONAL_HEADER_ARTWORK,
    computeHeaderArtworkLayout
} from '../assets.mjs';
import {
    buildTraditionalGenealogyDocument,
    createA0TilePlan,
    createContinuousPosterPlan
} from '../index.mjs';

function people(count = 300) {
    const members = [{ id: '1', full_name: 'Lê Văn Tổ', generation: 1 }];
    for (let index = 2; index <= count; index++) {
        const parent = Math.max(1, Math.floor((index - 2) / 3) + 1);
        members.push({
            id: String(index),
            full_name: `Thành viên ${index}`,
            fid: String(parent),
            generation: Math.floor(Math.log(index) / Math.log(3)) + 2,
            order: index
        });
    }
    return members;
}

test('stacks dragon pair above hoành phi without overlapping and reserves combined space', () => {
    const document = buildTraditionalGenealogyDocument([
        { id: 'root', full_name: 'Tổ tiên', generation: 1 }
    ]);
    const firstCard = document.layout.cards[0];
    const headerLayout = computeHeaderArtworkLayout(
        document.layout.canvas.widthMm,
        document.config
    );

    assert.equal(document.config.decoration.dragon, true);
    assert.equal(document.config.decoration.hoanhPhi, true);
    assert.ok(
        headerLayout.headerYOffsetMm >= headerLayout.dragonPairYOffsetMm
            + headerLayout.dragonPairHeightMm + HEADER_ARTWORK_GAP_MM
    );
    assert.ok(
        firstCard.y >= headerLayout.headerYOffsetMm
            + headerLayout.headerHeightMm + document.config.layout.marginMm
    );
});

test('reserves traditional header artwork space when only hoành phi is enabled', () => {
    const document = buildTraditionalGenealogyDocument(
        [{ id: 'root', full_name: 'Tổ tiên', generation: 1 }],
        { decoration: { hoanhPhi: true, dragon: false } }
    );
    const firstCard = document.layout.cards[0];
    const headerLayout = computeHeaderArtworkLayout(
        document.layout.canvas.widthMm,
        document.config
    );

    assert.equal(TRADITIONAL_HEADER_ARTWORK.kind, 'vector-scroll');
    assert.ok(firstCard.y >= headerLayout.headerYOffsetMm
        + headerLayout.headerHeightMm + document.config.layout.marginMm);
});

test('reserves vertical space for the standalone dragon pair when hoành phi is disabled', () => {
    const document = buildTraditionalGenealogyDocument(
        [{ id: 'root', full_name: 'Tổ tiên', generation: 1 }],
        {
            decoration: { hoanhPhi: false, dragon: true },
            layout: { headerMm: 20 }
        }
    );
    const firstCard = document.layout.cards[0];
    const headerLayout = computeHeaderArtworkLayout(
        document.layout.canvas.widthMm,
        document.config
    );

    assert.ok(firstCard.y >= headerLayout.dragonPairYOffsetMm
        + headerLayout.dragonPairHeightMm + document.config.layout.marginMm);
});

test('centers all visible tree cards and branch labels on the header axis', () => {
    const members = [{ id: 'root', full_name: 'Tổ', generation: 1 }];
    for (let index = 0; index < 3; index++) {
        const parentId = `child-${index}`;
        members.push({
            id: parentId,
            full_name: `Con ${index + 1}`,
            fid: 'root',
            generation: 2,
            branch: String(index + 1)
        });
        for (let childIndex = 0; childIndex <= index; childIndex++) {
            members.push({
                id: `${parentId}-child-${childIndex}`,
                full_name: `Cháu ${index + 1}-${childIndex + 1}`,
                fid: parentId,
                generation: 3
            });
        }
    }

    const document = buildTraditionalGenealogyDocument(members);
    const bounds = document.layout.cards.reduce((current, card) => ({
        left: Math.min(current.left, card.x),
        right: Math.max(current.right, card.x + card.width)
    }), { left: Infinity, right: -Infinity });
    document.layout.branchLabels.forEach(label => {
        bounds.left = Math.min(bounds.left, label.x - label.width / 2);
        bounds.right = Math.max(bounds.right, label.x + label.width / 2);
    });

    assert.ok(Math.abs((bounds.left + bounds.right) / 2 - document.layout.canvas.widthMm / 2) < 0.001);
});

test('centers the widest founding couple and expands the poster to preserve margins', () => {
    const members = [
        { id: 'other-root', full_name: 'Tổ nhánh khác', gender: 'Nam', generation: 1, branch: '1', pid: 'other-root-wife' },
        { id: 'other-root-wife', full_name: 'Bà nhánh khác', gender: 'Nữ', generation: 1, branch: '1', pid: 'other-root' },
        { id: 'other-child', full_name: 'Con nhánh khác', generation: 2, branch: '1', fid: 'other-root', mid: 'other-root-wife' },
        { id: 'founder', full_name: 'Thủy tổ', gender: 'Nam', generation: 1, branch: '0', pid: 'founder-wife' },
        { id: 'founder-wife', full_name: 'Tổ mẫu', gender: 'Nữ', generation: 1, branch: '0', pid: 'founder' },
        { id: 'founder-child-1', full_name: 'Con trưởng', generation: 2, branch: '1', fid: 'founder', mid: 'founder-wife', order: 1 },
        { id: 'founder-child-2', full_name: 'Con thứ', generation: 2, branch: '2', fid: 'founder', mid: 'founder-wife', order: 2 },
        { id: 'founder-child-3', full_name: 'Con út', generation: 2, branch: '3', fid: 'founder', mid: 'founder-wife', order: 3 },
        { id: 'grandchild-1', full_name: 'Cháu trưởng', generation: 3, branch: '1', fid: 'founder-child-1' },
        { id: 'grandchild-2', full_name: 'Cháu thứ', generation: 3, branch: '2', fid: 'founder-child-2' },
        { id: 'grandchild-3', full_name: 'Cháu út', generation: 3, branch: '3', fid: 'founder-child-3' }
    ];

    const document = buildTraditionalGenealogyDocument(members);
    const founderCards = ['founder', 'founder-wife']
        .map(id => document.layout.positions.get(id));
    const founderCenter = (
        Math.min(...founderCards.map(card => card.x)) +
        Math.max(...founderCards.map(card => card.x + card.width))
    ) / 2;
    const visibleBounds = document.layout.cards.reduce((bounds, card) => ({
        left: Math.min(bounds.left, card.x),
        right: Math.max(bounds.right, card.x + card.width)
    }), { left: Infinity, right: -Infinity });
    document.layout.branchLabels.forEach(label => {
        visibleBounds.left = Math.min(visibleBounds.left, label.x - label.width / 2);
        visibleBounds.right = Math.max(visibleBounds.right, label.x + label.width / 2);
    });

    assert.ok(Math.abs(founderCenter - document.layout.canvas.widthMm / 2) < 0.001);
    assert.ok(visibleBounds.left >= document.config.layout.marginMm - 0.001);
    assert.ok(visibleBounds.right <= document.layout.canvas.widthMm - document.config.layout.marginMm + 0.001);
});

test('uses phái labels instead of chi labels throughout the chart', () => {
    const members = [
        { id: 'founder', full_name: 'Tổ tiên', generation: 1, branch: '0' },
        { id: 'branch-one', full_name: 'Nhánh một', generation: 2, branch: '1', fid: 'founder' },
        { id: 'branch-three', full_name: 'Nhánh ba', generation: 2, branch: '3', fid: 'founder' },
        { id: 'branch-four', full_name: 'Nhánh bốn', generation: 2, branch: '4', fid: 'founder' }
    ];

    const document = buildTraditionalGenealogyDocument(members);
    const labels = document.layout.branchLabels.map(label => label.text);

    assert.ok(labels.includes('Phái Nhất'));
    assert.ok(labels.includes('Phái Ba'));
    assert.ok(labels.includes('Phái Bốn'));
    assert.ok(labels.every(label => !label.startsWith('Chi ')));

    const explicitChi = buildTraditionalGenealogyDocument([
        { id: 'root', full_name: 'Tổ tiên', generation: 1, branch: '0' },
        { id: 'branch-four', full_name: 'Nhánh bốn', generation: 2, branch: 'Chi thứ tư', fid: 'root' }
    ]);
    assert.ok(explicitChi.layout.branchLabels.some(label => label.text === 'Phái Bốn'));
});

test('creates exactly one card for every valid member, including thousand-member data', () => {
    const source = people(1000);
    const document = buildTraditionalGenealogyDocument(source);

    assert.equal(document.integrity.sourceMemberCount, source.length);
    assert.equal(document.integrity.cardCount, source.length);
    assert.equal(document.integrity.allSourceMembersHaveCards, true);
    assert.equal(new Set(document.layout.cards.map(card => card.id)).size, source.length);
    document.graph.generations.forEach(generation => {
        const cards = document.layout.cards
            .filter(card => card.generation === generation)
            .sort((first, second) => first.x - second.x);
        for (let index = 1; index < cards.length; index++) {
            assert.ok(cards[index - 1].x + cards[index - 1].width <= cards[index].x);
        }
    });
});

test('uses portrait member cards and reduces the total width of a wide generation', () => {
    const members = [{ id: 'root', full_name: 'Tổ', generation: 1 }];
    for (let index = 0; index < 80; index++) {
        members.push({
            id: `child-${index}`,
            full_name: `Thành viên ${index}`,
            fid: 'root',
            generation: 2,
            order: index + 1
        });
    }

    const portrait = buildTraditionalGenealogyDocument(members);
    const previousShape = buildTraditionalGenealogyDocument(members, {
        layout: {
            cardWidthMm: 48,
            cardHeightMm: 27,
            landscapeCardWidthMm: 48,
            landscapeCardHeightMm: 27,
            verticalGapMm: 38,
            minCardWidthMm: 34,
            maxCardWidthMm: 64
        }
    });

    assert.ok(portrait.layout.cards.every(card => card.width === 34 && card.height === 27));
    assert.ok(portrait.layout.canvas.widthMm < previousShape.layout.canvas.widthMm * 0.8);
});

test('uses landscape cards through generation 5 and portrait cards from generation 6', () => {
    const members = [
        { id: 'root', full_name: 'Tổ tiên', gender: 'Nam', generation: 1 },
        { id: 'gen-2', full_name: 'Thành viên đời hai', gender: 'Nam', generation: 2, fid: 'root' },
        { id: 'gen-3', full_name: 'Thành viên đời ba', gender: 'Nam', generation: 3, fid: 'gen-2' },
        { id: 'gen-4', full_name: 'Thành viên đời bốn', gender: 'Nam', generation: 4, fid: 'gen-3' },
        { id: 'gen-5', full_name: 'Thành viên đời năm', gender: 'Nam', generation: 5, fid: 'gen-4' },
        { id: 'gen-6', full_name: 'Thành viên đời sáu', gender: 'Nữ', generation: 6, fid: 'gen-5', pid: 'gen-6-spouse' },
        { id: 'gen-6-spouse', full_name: 'Vợ đời sáu', gender: 'Nữ', generation: 6, pid: 'gen-6' }
    ];

    const document = buildTraditionalGenealogyDocument(members);
    const cardsById = new Map(document.layout.cards.map(card => [card.id, card]));

    assert.equal(cardsById.get('root').width > cardsById.get('root').height, true);
    assert.equal(cardsById.get('gen-5').width > cardsById.get('gen-5').height, true);
    assert.equal(cardsById.get('gen-6').height > cardsById.get('gen-6').width, true);
    assert.equal(cardsById.get('gen-6-spouse').height > cardsById.get('gen-6-spouse').width, true);
});

test('continuous poster expands to fit a wide generation and exposes PDF page limits', () => {
    const members = [{ id: 'root', full_name: 'Tổ', generation: 1 }];
    for (let index = 0; index < 300; index++) {
        members.push({
            id: `child-${index}`,
            full_name: `Thành viên hậu duệ rất dài ${index}`,
            fid: 'root',
            generation: 2
        });
    }

    const document = buildTraditionalGenealogyDocument(members);
    const plan = createContinuousPosterPlan(document);

    assert.ok(plan.page.widthMm > 1189);
    assert.ok(plan.page.scale < 1);
    assert.equal(plan.page.withinPdfPageLimit, true);
    assert.ok(plan.page.widthMm <= 14400 * 25.4 / 72);
    assert.equal(plan.memberCount, members.length);
    assert.equal(plan.cards.length, members.length);
});

test('A0 tile plan covers every card and includes overlap for assembly', () => {
    const document = buildTraditionalGenealogyDocument(people(500));
    const plan = createA0TilePlan(document);
    const seen = new Set(plan.tiles.flatMap(tile => tile.memberIds));

    assert.equal(seen.size, 500);
    assert.equal(plan.paper.size, 'A0');
    assert.equal(plan.paper.orientation, 'landscape');
    assert.ok(plan.grid.pageCount > 1);
    assert.equal(plan.grid.overlapMm, 12);
});

test('connects spouses and reports missing parent records without dropping members', () => {
    const members = [
        { id: '1', full_name: 'Người A', generation: 1, pid: '2' },
        { id: '2', full_name: 'Người B', generation: 1 },
        { id: '3', full_name: 'Người C', generation: 2, fid: '1', mid: 'missing' }
    ];
    const document = buildTraditionalGenealogyDocument(members);

    assert.equal(document.layout.spouseConnectors.length, 1);
    assert.ok(document.layout.warnings.some(warning => warning.code === 'MISSING_PARENT'));
    assert.equal(document.layout.cards.length, members.length);
    assert.equal(document.integrity.allSourceMembersHaveCards, true);
    assert.equal(document.layout.cards.find(card => card.id === '1').isSpouse, true);
    assert.equal(document.layout.cards.find(card => card.id === '2').isSpouse, true);
});

test('does not silently export duplicate or missing member IDs', () => {
    const document = buildTraditionalGenealogyDocument([
        { id: '1', full_name: 'Người hợp lệ' },
        { id: '1', full_name: 'Mã trùng' },
        { full_name: 'Thiếu mã' }
    ]);

    assert.equal(document.integrity.sourceMemberCount, 3);
    assert.equal(document.integrity.cardCount, 1);
    assert.equal(document.integrity.allSourceMembersHaveCards, false);
    assert.deepEqual(document.integrity.duplicateIds, ['1']);
    assert.equal(document.integrity.missingIdCount, 1);
    assert.throws(() => createContinuousPosterPlan(document), /thiếu mã hoặc mã thành viên bị trùng/);
    assert.throws(() => createA0TilePlan(document), /thiếu mã hoặc mã thành viên bị trùng/);
});

test('uses relation-derived generation and warns when the recorded generation differs', () => {
    const document = buildTraditionalGenealogyDocument([
        { id: 'parent', full_name: 'Cha', generation: 1 },
        { id: 'child', full_name: 'Con', generation: 5, fid: 'parent' }
    ]);

    assert.ok(document.layout.warnings.some(warning => warning.code === 'GENERATION_MISMATCH'));
    assert.equal(document.layout.cards.find(card => card.id === 'child').generation, 2);
});

test('preserves a stored root generation and treats known parents as spouses', () => {
    const document = buildTraditionalGenealogyDocument([
        { id: 'root-a', full_name: 'Tổ phụ', generation: 4 },
        { id: 'root-b', full_name: 'Tổ mẫu', generation: 4 },
        { id: 'child', full_name: 'Người con', generation: 5, fid: 'root-a', mid: 'root-b' }
    ]);

    assert.equal(document.graph.generationById.get('root-a'), 4);
    assert.equal(document.graph.generationById.get('child'), 5);
    assert.equal(document.layout.warnings.some(warning => warning.code === 'GENERATION_MISMATCH'), false);
    assert.equal(document.graph.warnings.some(warning => warning.code === 'INVALID_PARENT_SPOUSE_LINK'), false);
});

test('uses the stored parent generation for direct parent-child generation mismatch checks', () => {
    const document = buildTraditionalGenealogyDocument([
        { id: '19', full_name: 'Cha đời 4', generation: 4 },
        { id: '21', full_name: 'Con đời 5', generation: 5, fid: '19' }
    ]);

    assert.equal(document.graph.generationById.get('19'), 4);
    assert.equal(document.graph.generationById.get('21'), 5);
    assert.equal(
        document.layout.warnings.some(warning =>
            warning.code === 'GENERATION_MISMATCH' && warning.memberId === '21'
        ),
        false
    );
});

test('follows export PDF v2 family traversal, branch, sibling order, and spouse grouping', () => {
    const members = [
        { id: 'branch-two-child', full_name: 'Nhánh hai', gender: 'Nam', generation: 2, branch: '2', fid: 'branch-two-parent', order: 1 },
        { id: 'child-order-two', full_name: 'Con thứ hai', gender: 'Nam', generation: 2, branch: '1', fid: 'branch-one-parent', order: 2 },
        { id: 'spouse', full_name: 'Vợ', gender: 'Nữ', generation: 2, branch: '1', pid: 'child-order-one', order: 1 },
        { id: 'branch-two-parent', full_name: 'Cha nhánh hai', gender: 'Nam', generation: 1, branch: '2', order: 1 },
        { id: 'branch-one-parent', full_name: 'Cha nhánh một', gender: 'Nam', generation: 1, branch: '1', order: 1 },
        { id: 'child-order-one', full_name: 'Con thứ nhất', gender: 'Nam', generation: 2, branch: '1', fid: 'branch-one-parent', order: 1 }
    ];
    const document = buildTraditionalGenealogyDocument(members);

    assert.deepEqual(
        document.layout.cards.map(card => card.id),
        [
            'branch-one-parent',
            'branch-two-parent',
            'child-order-one',
            'spouse',
            'child-order-two',
            'branch-two-child'
        ]
    );
});

test('lays out branch subtrees under their parents and creates visible family connectors', () => {
    const members = [
        { id: 'root', full_name: 'Thủy tổ', gender: 'Nam', generation: 1, branch: '0', pid: 'root-wife' },
        { id: 'root-wife', full_name: 'Tổ mẫu', gender: 'Nữ', generation: 1, branch: '0', pid: 'root' },
        { id: 'branch-one', full_name: 'Trưởng chi một', gender: 'Nam', generation: 2, branch: '1', order: 1, fid: 'root', mid: 'root-wife', pid: 'branch-one-wife' },
        { id: 'branch-one-wife', full_name: 'Vợ chi một', gender: 'Nữ', generation: 2, branch: '1', pid: 'branch-one' },
        { id: 'branch-two', full_name: 'Trưởng chi hai', gender: 'Nam', generation: 2, branch: '2', order: 2, fid: 'root', mid: 'root-wife', pid: 'branch-two-wife' },
        { id: 'branch-two-wife', full_name: 'Vợ chi hai', gender: 'Nữ', generation: 2, branch: '2', pid: 'branch-two' },
        { id: 'grandchild-one-a', full_name: 'Hậu duệ một A', gender: 'Nam', generation: 3, branch: '1', order: 1, fid: 'branch-one', mid: 'branch-one-wife' },
        { id: 'grandchild-one-b', full_name: 'Hậu duệ một B', gender: 'Nữ', generation: 3, branch: '1', order: 2, fid: 'branch-one', mid: 'branch-one-wife' },
        { id: 'grandchild-two', full_name: 'Hậu duệ hai', gender: 'Nam', generation: 3, branch: '2', order: 1, fid: 'branch-two', mid: 'branch-two-wife' }
    ];
    const document = buildTraditionalGenealogyDocument(members);
    const positions = document.layout.positions;
    const branchOneX = positions.get('branch-one').x;
    const branchTwoX = positions.get('branch-two').x;
    const branchOneDescendants = [
        positions.get('grandchild-one-a').x,
        positions.get('grandchild-one-b').x
    ];
    const branchTwoDescendants = [positions.get('grandchild-two').x];

    assert.ok(branchOneX < branchTwoX);
    assert.ok(Math.max(...branchOneDescendants) < Math.min(...branchTwoDescendants));
    assert.deepEqual(
        document.layout.branchLabels.map(label => label.text),
        ['Phái Nhất', 'Phái Nhì']
    );
    assert.ok(document.layout.connectors.some(connector =>
        connector.parentIds.includes('root')
        && connector.parentIds.includes('root-wife')
        && connector.childIds.includes('branch-one')
        && connector.childIds.includes('branch-two')
    ));
    assert.ok(document.layout.connectors.some(connector =>
        connector.parentIds.includes('branch-one')
        && connector.parentIds.includes('branch-one-wife')
        && connector.childIds.includes('grandchild-one-a')
        && connector.childIds.includes('grandchild-one-b')
    ));
    document.layout.connectors.forEach(connector => {
        assert.ok(connector.busLeft <= connector.parentJoin.x);
        assert.ok(connector.busRight >= connector.parentJoin.x);
        connector.childCenters.forEach(child => {
            assert.ok(connector.busLeft <= child.x);
            assert.ok(connector.busRight >= child.x);
        });
    });
    assert.equal(new Set(document.layout.cards.map(card => card.id)).size, members.length);
    const connectedChildren = new Set(document.layout.connectors.flatMap(connector => connector.childIds));
    assert.deepEqual(
        [...connectedChildren].sort(),
        members.filter(member => member.fid || member.mid).map(member => member.id).sort()
    );
});

test('drops one parent connector from the midpoint of the parent link', () => {
    const document = buildTraditionalGenealogyDocument([
        { id: 'father', full_name: 'Cha', generation: 1, pid: 'mother' },
        { id: 'mother', full_name: 'Mẹ', generation: 1, pid: 'father' },
        { id: 'child', full_name: 'Con', generation: 2, fid: 'father', mid: 'mother' }
    ]);
    const connector = document.layout.connectors.find(item => item.childIds.includes('child'));
    const spouse = document.layout.spouseConnectors[0];
    const parentIds = connector.parentIds;
    const parentCards = parentIds.map(id => document.layout.positions.get(id));

    assert.ok(connector);
    assert.equal(connector.parentJoin.x, (spouse.x1 + spouse.x2) / 2);
    assert.equal(connector.parentJoin.y, Math.max(...parentCards.map(card => card.y + card.height)));
    assert.equal(connector.childCenters.length, 1);
});

test('keeps co-spouses together in the tree tab order using wife order', () => {
    const document = buildTraditionalGenealogyDocument([
        { id: 'wife-two', full_name: 'Vợ thứ hai', gender: 'Nữ', generation: 1, branch: '1', pid: 'husband', order: 2 },
        { id: 'husband', full_name: 'Chồng', gender: 'Nam', generation: 1, branch: '1', order: 1 },
        { id: 'wife-one', full_name: 'Vợ thứ nhất', gender: 'Nữ', generation: 1, branch: '1', pid: 'husband', order: 1 }
    ]);

    assert.deepEqual(
        document.layout.cards.map(card => card.id),
        ['wife-one', 'husband', 'wife-two']
    );
});

test('uses correct ISO paper orientation for A0 landscape and portrait', () => {
    const landscape = buildTraditionalGenealogyDocument(
        [{ id: 'root', full_name: 'Tổ tiên', generation: 1 }],
        { paper: { size: 'A0', orientation: 'landscape' } }
    );
    const portrait = buildTraditionalGenealogyDocument(
        [{ id: 'root', full_name: 'Tổ tiên', generation: 1 }],
        { paper: { size: 'A0', orientation: 'portrait' } }
    );

    assert.deepEqual(
        [landscape.config.paper.widthMm, landscape.config.paper.heightMm],
        [1189, 841]
    );
    assert.deepEqual(
        [portrait.config.paper.widthMm, portrait.config.paper.heightMm],
        [841, 1189]
    );
    // Poster height follows the content rather than forcing a full A0 sheet.
    assert.ok(landscape.layout.canvas.heightMm < 841);
});

test('applies the large-print profile above one thousand members', () => {
    const document = buildTraditionalGenealogyDocument(people(1200));

    assert.equal(document.config.printProfile, 'large-1000');
    assert.equal(document.config.layout.cardWidthMm, 15);
    assert.equal(document.config.layout.cardHeightMm, 44);
    assert.equal(document.config.layout.marginMm, 38);
    assert.equal(document.config.decoration.couplet, true);
    assert.equal(document.config.decoration.pinePair, true);
    assert.equal(document.config.decoration.diem, true);
    // Cards stay clear of the câu đối gutter on both sides.
    const left = Math.min(...document.layout.cards.map(card => card.x));
    const right = Math.max(...document.layout.cards.map(card => card.x + card.width));
    assert.ok(left >= document.config.layout.marginMm - 0.001);
    assert.ok(right <= document.layout.canvas.widthMm - document.config.layout.marginMm + 0.001);

    const continuous = createContinuousPosterPlan(document);
    const tiles = createA0TilePlan(document);
    assert.equal(continuous.readability.readable, false);
    assert.equal(continuous.readability.recommendedMode, 'tiles');
    assert.ok(continuous.readability.effectiveNameFontMm < 2.2);
    assert.equal(tiles.readability.scale, 1);
    assert.equal(tiles.assembled.widthMm, document.layout.canvas.widthMm);
    assert.equal(tiles.paper.orientation, 'landscape');
    assert.deepEqual([tiles.paper.widthMm, tiles.paper.heightMm], [1189, 841]);
});

test('scales cuốn thư and dragon pair with poster width within bounds', () => {
    const small = computeHeaderArtworkLayout(1189, {
        layout: { marginMm: 36, headerMm: 150 },
        decoration: { hoanhPhi: true, dragon: true }
    });
    const large = computeHeaderArtworkLayout(16000, {
        layout: { marginMm: 38, headerMm: 168 },
        decoration: { hoanhPhi: true, dragon: true }
    });

    assert.ok(large.headerWidthMm > small.headerWidthMm);
    assert.ok(large.headerWidthMm <= TRADITIONAL_HEADER_ARTWORK.maxWidthMm);
    assert.ok(large.dragonPairWidthMm > small.dragonPairWidthMm);
    assert.ok(large.dragonPairWidthMm <= DRAGON_PAIR_ARTWORK.maxWidthMm);
    assert.ok(large.headerYOffsetMm >= large.dragonPairYOffsetMm + large.dragonPairHeightMm);
});
