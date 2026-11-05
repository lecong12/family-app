(function(root) {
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

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = { sortMembersByCardOrder };
    } else {
        root.sortMembersByCardOrder = sortMembersByCardOrder;
    }
})(typeof window !== 'undefined' ? window : globalThis);
