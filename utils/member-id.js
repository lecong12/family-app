const MEMBER_SHEET_ID_BOUNDARY = 5000;

function getSpouseSequenceFloor(members) {
    return members.reduce((maximum, member) => {
        const rawId = String(member?.id ?? '').trim();
        if (!/^[0-9]+$/.test(rawId)) return maximum;
        const numericId = Number(rawId);
        return Number.isSafeInteger(numericId) && numericId > MEMBER_SHEET_ID_BOUNDARY
            ? Math.max(maximum, numericId)
            : maximum;
    }, MEMBER_SHEET_ID_BOUNDARY);
}

function isValidSpouseMemberId(candidateId, spouseId, existingMembers) {
    const rawId = String(candidateId ?? '').trim();
    if (!/^[0-9]+$/.test(rawId)) return false;
    const numericId = Number(rawId);
    if (!Number.isSafeInteger(numericId) || numericId <= MEMBER_SHEET_ID_BOUNDARY) return false;
    if (rawId === String(spouseId ?? '').trim()) return false;

    const existingIds = new Set(existingMembers.map(member => String(member?.id ?? '').trim()));
    return !existingIds.has(rawId);
}

module.exports = {
    getSpouseSequenceFloor,
    isValidSpouseMemberId
};
