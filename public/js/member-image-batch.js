(function(root) {
    function mapMemberImageFiles(files, members, canEditMember) {
        const memberById = new Map((members || []).map(member => [String(member.id), member]));
        const candidates = Array.from(files || []).map(file => {
            const fileName = String(file.name || '').split(/[\\/]/).pop();
            const extensionMatch = /\.([^.]+)$/.exec(fileName);
            const extension = extensionMatch ? extensionMatch[1].toLowerCase() : '';
            const memberId = extensionMatch ? fileName.slice(0, -extensionMatch[0].length) : '';
            const member = memberById.get(memberId);
            const isImage = ['jpg', 'jpeg', 'png', 'webp'].includes(extension) &&
                (!file.type || file.type.startsWith('image/'));

            let status = 'unmatched';
            if (!isImage) status = 'invalid';
            else if (!member) status = 'unmatched';
            else if (file.size > 10 * 1024 * 1024) status = 'too-large';
            else if (typeof canEditMember === 'function' && !canEditMember(member.id)) status = 'forbidden';
            else if (String(member.image || '').trim()) status = 'already-has-image';
            else status = 'ready';

            return { file, member, memberId, status };
        });

        const fileCountsByMemberId = new Map();
        candidates.forEach(candidate => {
            if (candidate.member && candidate.status !== 'invalid') {
                fileCountsByMemberId.set(
                    candidate.memberId,
                    (fileCountsByMemberId.get(candidate.memberId) || 0) + 1
                );
            }
        });
        candidates.forEach(candidate => {
            if (candidate.member && fileCountsByMemberId.get(candidate.memberId) > 1) {
                candidate.status = 'duplicate';
            }
        });

        return candidates;
    }

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = { mapMemberImageFiles };
    } else {
        root.mapMemberImageFiles = mapMemberImageFiles;
    }
})(typeof window !== 'undefined' ? window : globalThis);
