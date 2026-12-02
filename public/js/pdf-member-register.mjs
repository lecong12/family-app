export function formatRegisterGenerationHeading(label, continuation = false) {
    const text = String(label || '').trim();
    const match = /^Đời\s+(\d+)$/i.exec(text);
    const generation = match ? Number(match[1]) : null;
    const roman = generation && generation <= 3999
        ? toRoman(generation)
        : null;
    const heading = roman ? `ĐỜI THỨ ${roman}` : text.toLocaleUpperCase('vi');
    return continuation ? `${heading} (TIẾP)` : heading;
}

export function formatRegisterChildren(children) {
    return children.map((child, index) => {
        const order = Number.parseInt(child.order, 10);
        const childOrder = Number.isFinite(order) && order > 0 ? order : index + 1;
        const orderLabel = childOrder === 1 ? 'trưởng' : `thứ ${childOrder}`;
        return `${orderLabel} ${child.full_name || 'Chưa rõ tên'}`;
    }).join('; ');
}

export function planMemberRegisterPages(groups, maxEntriesPerPage = 16) {
    const pageCapacity = Math.max(1, Math.floor(Number(maxEntriesPerPage) || 16));
    const pages = [];
    let pageGroups = [];
    let pageEntryCount = 0;
    let currentGeneration = null;

    const finishPage = () => {
        if (!pageGroups.length) return;
        pages.push({ sequence: pages.length, groups: pageGroups });
        pageGroups = [];
        pageEntryCount = 0;
        currentGeneration = null;
    };

    groups.forEach(generation => {
        let generationOffset = 0;
        generation.branches.forEach(branch => {
            let branchOffset = 0;
            let currentBranch = null;
            branch.families.forEach(family => {
                let familyOffset = 0;
                while (familyOffset < family.members.length) {
                    if (pageEntryCount === pageCapacity) finishPage();
                    const remainingFamilyMembers = family.members.length - familyOffset;
                    if (
                        familyOffset === 0
                        && pageEntryCount > 0
                        && remainingFamilyMembers > pageCapacity - pageEntryCount
                    ) {
                        finishPage();
                    }
                    if (!currentGeneration || currentGeneration.source !== generation) {
                        currentGeneration = {
                            source: generation,
                            label: generation.label,
                            totalCount: generation.totalCount,
                            continuation: generationOffset > 0,
                            branches: []
                        };
                        pageGroups.push(currentGeneration);
                        currentBranch = null;
                    }
                    if (!currentBranch || currentBranch.source !== branch) {
                        currentBranch = {
                            source: branch,
                            label: branch.label,
                            totalCount: branch.totalCount,
                            continuation: branchOffset > 0,
                            families: []
                        };
                        currentGeneration.branches.push(currentBranch);
                    }

                    const count = Math.min(pageCapacity - pageEntryCount, family.members.length - familyOffset);
                    const members = family.members.slice(familyOffset, familyOffset + count);
                    const memberNumbers = family.memberNumbers?.slice(familyOffset, familyOffset + count) ||
                        members.map((member, index) => {
                            const order = Number.parseInt(member?.order, 10);
                            return Number.isFinite(order) && order > 0
                                ? order
                                : familyOffset + index + 1;
                        });
                    currentBranch.families.push({
                        label: family.label,
                        totalCount: family.totalCount ?? family.members.length,
                        members,
                        memberNumbers,
                        startOrder: familyOffset,
                        continuation: familyOffset > 0
                    });
                    familyOffset += count;
                    branchOffset += count;
                    generationOffset += count;
                    pageEntryCount += count;
                    if (pageEntryCount === pageCapacity) finishPage();
                }
            });
        });
    });

    finishPage();
    return pages;
}

function toRoman(value) {
    const numerals = [
        [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'],
        [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'],
        [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']
    ];
    let remaining = value;
    let result = '';

    numerals.forEach(([number, numeral]) => {
        while (remaining >= number) {
            result += numeral;
            remaining -= number;
        }
    });
    return result;
}
