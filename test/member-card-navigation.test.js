const test = require('node:test');
const assert = require('node:assert/strict');

// Hàm tính toán trang đích khi nhảy đến thành viên theo pagination
function calculateTargetPage(allMembers, currentData, memberId, itemsPerPage = 12) {
    let targetIndex = currentData.findIndex(m => String(m.id) === String(memberId));
    let resetRequired = false;

    if (targetIndex === -1) {
        // Nếu không có trong danh sách hiện tại (do đang lọc), lấy từ allMembers
        targetIndex = allMembers.findIndex(m => String(m.id) === String(memberId));
        resetRequired = true;
    }

    if (targetIndex === -1) return null;

    const targetPage = Math.floor(targetIndex / itemsPerPage) + 1;
    return { targetPage, targetIndex, resetRequired };
}

// Logic kiểm tra quan hệ cha mẹ, vợ chồng để tạo liên kết
function resolveMemberRelations(member, allMembers) {
    const father = member.fid ? allMembers.find(p => String(p.id) === String(member.fid)) : null;
    const mother = member.mid ? allMembers.find(p => String(p.id) === String(member.mid)) : null;

    const spouseList = [];
    if (member.pid) {
        const s = allMembers.find(x => String(x.id) === String(member.pid));
        if (s) spouseList.push(s);
    }
    const others = allMembers.filter(p => String(p.pid) === String(member.id));
    others.forEach(o => {
        if (!spouseList.some(s => String(s.id) === String(o.id))) spouseList.push(o);
    });
    spouseList.sort((a, b) => (parseInt(a.order) || 0) - (parseInt(b.order) || 0));

    return {
        fatherId: father ? String(father.id) : null,
        fatherName: father ? father.full_name : null,
        motherId: mother ? String(mother.id) : null,
        motherName: mother ? mother.full_name : null,
        spouseIds: spouseList.map(s => String(s.id)),
        spouseNames: spouseList.map(s => s.full_name)
    };
}

test('resolves father, mother and spouse relationships for member cards', () => {
    const allMembers = [
        { id: '1', full_name: 'Lê Công Biên', gender: 'Nam' },
        { id: '2', full_name: 'Nguyễn Thị A', gender: 'Nữ', pid: '1' },
        { id: '3', full_name: 'Lê Công Kỷ', gender: 'Nam', fid: '1', mid: '2' },
        { id: '4', full_name: 'Trần Thị B', gender: 'Nữ', pid: '1' }
    ];

    const rels = resolveMemberRelations(allMembers[2], allMembers);
    assert.equal(rels.fatherId, '1');
    assert.equal(rels.fatherName, 'Lê Công Biên');
    assert.equal(rels.motherId, '2');
    assert.equal(rels.motherName, 'Nguyễn Thị A');

    const husbandRelations = resolveMemberRelations(allMembers[0], allMembers);
    assert.deepEqual(husbandRelations.spouseNames, ['Nguyễn Thị A', 'Trần Thị B']);
});

test('calculates correct pagination page when jumping across pages', () => {
    const allMembers = Array.from({ length: 30 }, (_, index) => ({
        id: String(index + 1),
        full_name: `Thành viên ${index + 1}`
    }));

    // Thành viên 1 ở trang 1
    const p1 = calculateTargetPage(allMembers, allMembers, '1', 12);
    assert.equal(p1.targetPage, 1);
    assert.equal(p1.resetRequired, false);

    // Thành viên 13 ở trang 2 (index 12)
    const p13 = calculateTargetPage(allMembers, allMembers, '13', 12);
    assert.equal(p13.targetPage, 2);
    assert.equal(p13.resetRequired, false);

    // Thành viên 25 ở trang 3 (index 24)
    const p25 = calculateTargetPage(allMembers, allMembers, '25', 12);
    assert.equal(p25.targetPage, 3);
    assert.equal(p25.resetRequired, false);
});

test('detects when member is filtered out and signals resetRequired', () => {
    const allMembers = [
        { id: '1', full_name: 'Lê Công Biên' },
        { id: '2', full_name: 'Lê Công Kỷ' }
    ];
    // Giả sử đang lọc chỉ hiển thị Lê Công Kỷ
    const currentFiltered = [allMembers[1]];

    // Nhảy tới Lê Công Biên (id 1)
    const result = calculateTargetPage(allMembers, currentFiltered, '1', 12);
    assert.equal(result.targetPage, 1);
    assert.equal(result.resetRequired, true);
});
