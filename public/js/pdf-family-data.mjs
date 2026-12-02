export function hasMemberId(value) {
    return value !== undefined && value !== null && String(value).trim() !== '';
}

export function generationOf(member) {
    if (member.generation === undefined || member.generation === null || member.generation === '') {
        return null;
    }
    const generation = Number(member.generation);
    return Number.isFinite(generation) ? generation : null;
}

export function branchKeyOf(member) {
    const branch = String(member.branch ?? '').trim();
    return !branch || branch === '0' || branch.toLocaleLowerCase('vi') === 'gốc'
        ? '0'
        : branch;
}

export function branchLabelOf(member) {
    const branch = String(member.branch ?? '').trim();
    if (branch.toLocaleLowerCase('vi') === 'gốc') return 'Gốc';
    if (!branch || branch === '0') return 'Chưa phân phái';
    return /^phái\b/i.test(branch) ? branch : `Phái ${branch}`;
}

export function comparePdfBranches(first, second) {
    return branchKeyOf(first).localeCompare(branchKeyOf(second), undefined, { numeric: true });
}

export function comparePdfMembers(first, second) {
    const generationOrder = (generationOf(first) ?? Number.MAX_SAFE_INTEGER) -
        (generationOf(second) ?? Number.MAX_SAFE_INTEGER);
    if (generationOrder) return generationOrder;
    const branchOrder = comparePdfBranches(first, second);
    if (branchOrder) return branchOrder;
    const firstOrder = Number.parseInt(first.order, 10);
    const secondOrder = Number.parseInt(second.order, 10);
    const validFirstOrder = Number.isFinite(firstOrder) && firstOrder > 0 ? firstOrder : null;
    const validSecondOrder = Number.isFinite(secondOrder) && secondOrder > 0 ? secondOrder : null;
    if (validFirstOrder !== null || validSecondOrder !== null) {
        if (validFirstOrder === null) return 1;
        if (validSecondOrder === null) return -1;
        if (validFirstOrder !== validSecondOrder) return validFirstOrder - validSecondOrder;
    }
    return String(first.full_name || '').localeCompare(String(second.full_name || ''), 'vi');
}

export function createPdfFamilyDataFromMembers(sourceMembers) {
    if (!Array.isArray(sourceMembers) || !sourceMembers.length) {
        throw new Error('Không có dữ liệu thành viên để xuất PDF.');
    }

    const personById = new Map();
    sourceMembers.forEach(member => {
        if (member && hasMemberId(member.id)) {
            personById.set(String(member.id), { ...member });
        }
    });
    const members = Array.from(personById.values());
    if (!members.length) throw new Error('Không tìm thấy thành viên hợp lệ để xuất PDF.');

    const spouseIdsByMember = new Map();
    const addSpouse = (firstId, secondId) => {
        if (!hasMemberId(firstId) || !hasMemberId(secondId)) return;
        const first = String(firstId);
        const second = String(secondId);
        if (first === second || !personById.has(first) || !personById.has(second)) return;
        if (!spouseIdsByMember.has(first)) spouseIdsByMember.set(first, new Set());
        if (!spouseIdsByMember.has(second)) spouseIdsByMember.set(second, new Set());
        spouseIdsByMember.get(first).add(second);
        spouseIdsByMember.get(second).add(first);
    };
    members.forEach(member => {
        addSpouse(member.id, member.pid);
        addSpouse(member.fid, member.mid);
    });

    const memberToNode = new Map();
    const processed = new Set();
    const nodes = [];
    members.forEach(member => {
        const memberId = String(member.id);
        if (processed.has(memberId)) return;
        let head = member;
        if (member.gender === 'Nữ') {
            const husbandId = Array.from(spouseIdsByMember.get(memberId) || [])
                .find(id => personById.get(id)?.gender === 'Nam');
            if (husbandId) head = personById.get(husbandId);
        }
        if (processed.has(String(head.id))) return;
        const familyMembers = [head, ...Array.from(spouseIdsByMember.get(String(head.id)) || [])
            .map(id => personById.get(id))
            .filter(Boolean)];
        const node = { members: familyMembers, data: head, lineageMember: head, children: [] };
        familyMembers.forEach(familyMember => {
            const familyId = String(familyMember.id);
            processed.add(familyId);
            memberToNode.set(familyId, node);
        });
        nodes.push(node);
    });

    const parentByNode = new Map();
    nodes.forEach(node => {
        const candidates = [node.data, ...node.members.filter(member => member !== node.data)];
        const representative = candidates.find(member =>
            (hasMemberId(member.fid) && memberToNode.has(String(member.fid))) ||
            (hasMemberId(member.mid) && memberToNode.has(String(member.mid)))
        ) || candidates.find(member => hasMemberId(member.fid) || hasMemberId(member.mid)) || node.data;
        node.lineageMember = representative;
        const parentNode = memberToNode.get(String(representative.fid)) ||
            memberToNode.get(String(representative.mid));
        if (!parentNode || parentNode === node) return;

        let ancestor = parentNode;
        const visited = new Set();
        while (ancestor && !visited.has(ancestor)) {
            if (ancestor === node) return;
            visited.add(ancestor);
            ancestor = parentByNode.get(ancestor);
        }
        parentByNode.set(node, parentNode);
        parentNode.children.push(node);
    });

    const roots = nodes.filter(node => !parentByNode.has(node));
    const sortNodes = familyNodes => {
        familyNodes.sort((first, second) =>
            comparePdfMembers(first.lineageMember, second.lineageMember)
        );
        familyNodes.forEach(node => sortNodes(node.children));
    };
    sortNodes(roots);

    roots.forEach(root => {
        const stack = [{ node: root, generation: 1 }];
        const visited = new Set();
        while (stack.length) {
            const { node, generation } = stack.pop();
            if (visited.has(node)) continue;
            visited.add(node);
            if (generationOf(node.lineageMember) === null) {
                node.lineageMember.generation = generation;
            }
            node.children.forEach(child => {
                stack.push({
                    node: child,
                    generation: Number(node.lineageMember.generation) + 1
                });
            });
        }
    });
    const rootGenerations = roots.map(node => generationOf(node.lineageMember))
        .filter(generation => generation !== null);
    const earliestRootGeneration = rootGenerations.length
        ? Math.min(...rootGenerations)
        : null;
    const connectedRootIds = new Set(roots
        .filter(node => earliestRootGeneration === null ||
            generationOf(node.lineageMember) === earliestRootGeneration)
        .map(node => String(node.lineageMember.id)));

    const childrenByParent = new Map();
    const collectOrderedChildren = node => {
        const children = node.children
            .map(child => child.lineageMember)
            .filter(child => hasMemberId(child.id));
        if (children.length) {
            childrenByParent.set(
                String(node.lineageMember.id),
                children.map(child => String(child.id))
            );
        }
        node.children.forEach(collectOrderedChildren);
    };
    roots.forEach(collectOrderedChildren);

    const spousesByPerson = new Map();
    spouseIdsByMember.forEach((spouseIds, personId) => {
        spousesByPerson.set(personId, Array.from(spouseIds));
    });

    return {
        roots: roots.map(node => node.lineageMember)
            .filter(person => generationOf(person) !== null),
        connectedRootIds,
        childrenByParent,
        personById,
        spousesByPerson,
        members
    };
}
