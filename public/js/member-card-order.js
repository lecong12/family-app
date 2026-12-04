(function(root) {
    function getMemberCardDisplayName(member) {
        const fullName = String(member?.full_name || 'Chưa có họ tên').trim();
        const generation = Number(member?.generation);
        if (!(generation > 0 && generation <= 5)) return fullName;

        const name = fullName.replace(
            /^(?:hiển\s+(?:(?:tằng|cao)\s+)?(?:tổ\s+)?(?:khảo|tỷ|tỉ)|(?:(?:tằng|cao)\s+)?tổ\s+(?:khảo|tỷ|tỉ)|hiển\s+(?:tằng|cao))\s+/i,
            ''
        ).trim();
        const words = name.split(/\s+/).filter(Boolean);
        return words.length > 3 ? words.slice(-3).join(' ') : words.join(' ');
    }

    function sortFamilyMembersByGender(members) {
        const family = [...(Array.isArray(members) ? members : [])];
        const husbands = family.filter(member => member.gender === 'Nam');
        const wives = family.filter(member => member.gender !== 'Nam').sort((a, b) => {
            const orderA = Number.parseInt(a.order, 10);
            const orderB = Number.parseInt(b.order, 10);
            const normalizedA = Number.isFinite(orderA) ? orderA : Number.MAX_SAFE_INTEGER;
            const normalizedB = Number.isFinite(orderB) ? orderB : Number.MAX_SAFE_INTEGER;
            return normalizedA - normalizedB;
        });

        if (husbands.length === 1 && wives.length > 1) {
            return [wives[0], husbands[0], ...wives.slice(1)];
        }
        return [...husbands, ...wives];
    }

    function sortCardIdsByVisualOrder(cards) {
        const rows = [];
        Array.from(cards || [])
            .map(card => ({
                id: String(card.id),
                top: Number(card.top) || 0,
                left: Number(card.left) || 0
            }))
            .sort((a, b) => a.top - b.top || a.left - b.left)
            .forEach(card => {
                let row = rows.find(candidate => Math.abs(candidate.top - card.top) <= 2);
                if (!row) {
                    row = { top: card.top, cards: [] };
                    rows.push(row);
                }
                row.cards.push(card);
            });

        return rows
            .sort((a, b) => a.top - b.top)
            .flatMap(row => row.cards
                .sort((a, b) => a.left - b.left)
                .map(card => card.id));
    }

    function sortMembersByCardOrder(members, allMembers) {
        const validMembers = Array.isArray(members)
            ? members.filter(member => member && typeof member === 'object')
            : [];
        const completeList = Array.isArray(allMembers) ? allMembers : validMembers;
        const memberMap = new Map(completeList
            .filter(member => member && typeof member === 'object')
            .map(member => [String(member.id), member]));
        const orderCache = new Map();

        function getAncestryOrder(member) {
            if (!member) return [];
            const startId = String(member.id);
            if (orderCache.has(startId)) return orderCache.get(startId);

            const path = [];
            const visited = new Set();
            let current = member;
            let ancestryOrder = [];

            while (current) {
                const currentId = String(current.id);
                if (orderCache.has(currentId)) {
                    ancestryOrder = orderCache.get(currentId);
                    break;
                }
                if (visited.has(currentId)) break;
                visited.add(currentId);
                path.push(current);

                const parentId = current.fid || current.mid;
                current = parentId ? memberMap.get(String(parentId)) : null;
            }

            const orderedPath = path.reverse().map(ancestor => parseInt(ancestor.order, 10) || 999);
            ancestryOrder = [...ancestryOrder, ...orderedPath];
            orderCache.set(startId, ancestryOrder);
            return ancestryOrder;
        }

        function getBloodlineOrder(member) {
            let bloodlineMember = member;
            if (bloodlineMember.pid && !bloodlineMember.fid && !bloodlineMember.mid) {
                const partner = memberMap.get(String(bloodlineMember.pid));
                if (partner) bloodlineMember = partner;
            }
            return getAncestryOrder(bloodlineMember);
        }

        return [...validMembers].sort((a, b) => {
            const generationA = parseInt(a.generation, 10) || 999;
            const generationB = parseInt(b.generation, 10) || 999;
            if (generationA !== generationB) return generationA - generationB;

            const branchA = a.branch === 'Gốc' || !a.branch || a.branch === '0'
                ? '0'
                : String(a.branch);
            const branchB = b.branch === 'Gốc' || !b.branch || b.branch === '0'
                ? '0'
                : String(b.branch);
            if (branchA !== branchB) {
                return branchA.localeCompare(branchB, undefined, { numeric: true });
            }

            const ancestryA = getBloodlineOrder(a);
            const ancestryB = getBloodlineOrder(b);
            const minLength = Math.min(ancestryA.length, ancestryB.length);
            for (let index = 0; index < minLength; index++) {
                if (ancestryA[index] !== ancestryB[index]) {
                    return ancestryA[index] - ancestryB[index];
                }
            }

            if (a.gender !== b.gender) return a.gender === 'Nam' ? -1 : 1;
            return String(a.id).localeCompare(String(b.id), undefined, { numeric: true });
        });
    }

    const api = {
        getMemberCardDisplayName,
        sortFamilyMembersByGender,
        sortMembersByCardOrder,
        sortCardIdsByVisualOrder
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (root) {
        root.getMemberCardDisplayName = getMemberCardDisplayName;
        root.sortFamilyMembersByGender = sortFamilyMembersByGender;
        root.sortMembersByCardOrder = sortMembersByCardOrder;
        root.sortCardIdsByVisualOrder = sortCardIdsByVisualOrder;
    }
})(typeof window !== 'undefined' ? window : globalThis);
