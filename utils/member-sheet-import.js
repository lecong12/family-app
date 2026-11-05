function preserveMemberRecords(importedMembers, existingMembers) {
    const recordsById = new Map(
        existingMembers.map(member => [String(member.id), member.records || []])
    );

    return importedMembers.map(member => {
        const memberWithoutSheetRecords = Object.fromEntries(
            Object.entries(member).filter(([field]) => field !== 'records')
        );
        const existingRecords = recordsById.get(String(member.id));
        return existingRecords === undefined
            ? memberWithoutSheetRecords
            : { ...memberWithoutSheetRecords, records: existingRecords };
    });
}

module.exports = { preserveMemberRecords };
