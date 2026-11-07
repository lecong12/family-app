function normalizeText(value) {
    return String(value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .toLocaleLowerCase('vi')
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function findMentionedMembers(question, members) {
    const normalizedQuestion = normalizeText(question);
    return members
        .filter(member => {
            const name = normalizeText(member.full_name);
            return name.length > 2 && normalizedQuestion.includes(name);
        })
        .sort((a, b) => {
            const firstName = normalizeText(a.full_name);
            const secondName = normalizeText(b.full_name);
            const firstPosition = normalizedQuestion.indexOf(firstName);
            const secondPosition = normalizedQuestion.indexOf(secondName);
            return firstPosition - secondPosition || secondName.length - firstName.length;
        });
}

function describeMember(member) {
    const details = [`${member.full_name} (mã ${member.id})`];
    if (member.generation != null) details.push(`đời ${member.generation}`);
    if (member.branch) details.push(`phái ${member.branch}`);
    if (member.birth_date) details.push(`sinh ${member.birth_date}`);
    if (member.death_date) details.push(`mất ${member.death_date}`);
    return details.join(' — ');
}

function getRelationshipPath(source, target, members) {
    const byId = new Map(members.map(member => [String(member.id), member]));
    const adjacency = new Map(members.map(member => [String(member.id), []]));
    const addEdge = (from, to, label) => {
        if (byId.has(String(from)) && byId.has(String(to))) {
            adjacency.get(String(from)).push({ id: String(to), label });
        }
    };

    for (const member of members) {
        const id = String(member.id);
        if (member.fid) {
            addEdge(member.fid, id, 'cha/mẹ → con');
            addEdge(id, member.fid, 'con → cha/mẹ');
        }
        if (member.mid) {
            addEdge(member.mid, id, 'cha/mẹ → con');
            addEdge(id, member.mid, 'con → cha/mẹ');
        }
        if (member.pid) {
            addEdge(id, member.pid, 'vợ/chồng');
            addEdge(member.pid, id, 'vợ/chồng');
        }
    }

    const startId = String(source.id);
    const endId = String(target.id);
    const queue = [startId];
    const previous = new Map([[startId, null]]);

    while (queue.length) {
        const currentId = queue.shift();
        if (currentId === endId) break;
        for (const edge of adjacency.get(currentId) || []) {
            if (previous.has(edge.id)) continue;
            previous.set(edge.id, { id: currentId, label: edge.label });
            queue.push(edge.id);
        }
    }

    if (!previous.has(endId)) return null;
    const path = [];
    let currentId = endId;
    while (currentId !== startId) {
        const step = previous.get(currentId);
        path.push({ member: byId.get(currentId), label: step.label });
        currentId = step.id;
    }
    path.push({ member: byId.get(startId), label: '' });
    return path.reverse();
}

function answerGenealogyQuestion(question, members) {
    const normalized = normalizeText(question);
    const validMembers = Array.isArray(members) ? members : [];
    if (!normalized) {
        return 'Bạn hãy nhập câu hỏi về thành viên, thế hệ hoặc quan hệ trong gia phả.';
    }

    const generationMatch = normalized.match(/\bdoi(?: thu)?\s*(\d+)\b/);
    const generation = generationMatch ? Number(generationMatch[1]) : null;
    const branchMatch = normalized.match(/\bphai\s*(?:thu\s*)?([1-4])\b/);
    const branch = branchMatch ? branchMatch[1] : null;
    const asksForCount = /\b(bao nhieu|tong so|co tat ca|dem)\b/.test(normalized);
    const mentionedMembers = findMentionedMembers(question, validMembers);

    if (/\b(quan he|lien quan|la gi cua)\b/.test(normalized) && mentionedMembers.length >= 2) {
        const [first, second] = mentionedMembers;
        const path = getRelationshipPath(first, second, validMembers);
        if (!path) {
            return `Mình chưa tìm thấy đường liên kết cha/mẹ hoặc vợ/chồng giữa ${first.full_name} và ${second.full_name} trong dữ liệu hiện có. Điều này không khẳng định họ không có quan hệ; hồ sơ có thể chưa đủ liên kết.`;
        }
        const steps = path.slice(1).map(step => `${step.label} ${step.member.full_name}`);
        return `Theo các liên kết đang lưu, ${first.full_name} → ${steps.join(' → ')}. Đây là quan hệ suy ra từ hồ sơ gia phả hiện có.`;
    }

    if (/\b(con|nguoi con)\b/.test(normalized) && mentionedMembers.length && asksForCount) {
        const parent = mentionedMembers[0];
        const children = validMembers.filter(member =>
            String(member.fid || '') === String(parent.id)
            || String(member.mid || '') === String(parent.id)
        );
        if (children.length === 0) {
            return `Dữ liệu hiện chưa ghi nhận người con nào của ${parent.full_name}.`;
        }
        return `${parent.full_name} có ${children.length} người con được ghi nhận: ${children.map(member => member.full_name).join(', ')}.`;
    }

    if (/\b(thieu|chua co|chua cap nhat|trong)\b/.test(normalized)
        && /\b(ngay sinh|nam sinh)\b/.test(normalized)) {
        const missingBirthDates = validMembers.filter(member =>
            !String(member.birth_date || '').trim()
        );
        const filtered = generation == null
            ? missingBirthDates
            : missingBirthDates.filter(member => Number(member.generation) === generation);
        if (!filtered.length) {
            return generation == null
                ? 'Mình không tìm thấy hồ sơ nào đang thiếu ngày sinh.'
                : `Mình không tìm thấy hồ sơ đời ${generation} nào đang thiếu ngày sinh.`;
        }
        return `Có ${filtered.length} hồ sơ đang thiếu ngày sinh${generation == null ? '' : ` ở đời ${generation}`}. Một số người: ${filtered.slice(0, 10).map(member => member.full_name).join(', ')}${filtered.length > 10 ? ', ...' : ''}.`;
    }

    if (generation != null || branch || /\b(nam|nu|thanh vien|nhung ai|tim|liet ke)\b/.test(normalized)) {
        let matches = validMembers;
        if (generation != null) {
            matches = matches.filter(member => Number(member.generation) === generation);
        }
        if (branch != null) {
            matches = matches.filter(member => String(member.branch || '') === branch);
        }
        if (/\bnam\b/.test(normalized)) matches = matches.filter(member => member.gender === 'Nam');
        if (/\bnu\b/.test(normalized)) matches = matches.filter(member => member.gender === 'Nữ');

        if (asksForCount || /\b(co bao nhieu doi|may doi|bao nhieu the he)\b/.test(normalized)) {
            if (generation != null || branch || /\b(nam|nu)\b/.test(normalized)) {
                const description = [
                    generation == null ? '' : `đời ${generation}`,
                    branch == null ? '' : `phái ${branch}`,
                    /\bnam\b/.test(normalized) ? 'nam' : '',
                    /\bnu\b/.test(normalized) ? 'nữ' : ''
                ].filter(Boolean).join(', ');
                return `Có ${matches.length} thành viên${description ? ` (${description})` : ''} được ghi nhận trong dữ liệu.`;
            }
            const count = validMembers.reduce((maximum, member) => {
                const value = Number(member.generation);
                return Number.isFinite(value) ? Math.max(maximum, value) : maximum;
            }, 0);
            return `Gia phả hiện có ${validMembers.length} thành viên và ${count} đời được ghi nhận.`;
        }

        if (!matches.length) return 'Mình không tìm thấy thành viên nào khớp với điều kiện trong dữ liệu hiện có.';
        const description = [
            generation == null ? '' : `đời ${generation}`,
            branch == null ? '' : `phái ${branch}`,
            /\bnam\b/.test(normalized) ? 'nam' : '',
            /\bnu\b/.test(normalized) ? 'nữ' : ''
        ].filter(Boolean).join(', ');
        return `Tìm thấy ${matches.length} thành viên${description ? ` (${description})` : ''}. ${matches.slice(0, 10).map(describeMember).join('; ')}${matches.length > 10 ? '; ...' : ''}`;
    }

    if (mentionedMembers.length === 1) {
        const member = mentionedMembers[0];
        const spouse = validMembers.find(item => String(item.id) === String(member.pid))
            || validMembers.find(item => String(item.pid) === String(member.id));
        const children = validMembers.filter(item =>
            String(item.fid || '') === String(member.id)
            || String(item.mid || '') === String(member.id)
        );
        return `${describeMember(member)}. ${children.length} người con được ghi nhận${spouse ? `; vợ/chồng: ${spouse.full_name}` : ''}.`;
    }

    if (/\btoi\b/.test(normalized) && /\b(doi|the he)\b/.test(normalized)) {
        return 'Tài khoản của bạn hiện chưa được liên kết với một hồ sơ thành viên cụ thể, nên mình chưa thể xác định bạn thuộc đời nào. Bạn có thể hỏi theo tên một thành viên trong gia phả.';
    }

    return 'Mình chưa hiểu câu hỏi này hoặc chưa hỗ trợ dạng tra cứu đó. Bạn có thể hỏi, ví dụ: “Tìm thành viên đời thứ 8”, “Ông Lê Công A có bao nhiêu người con?”, “A và B có quan hệ gì?” hoặc “Có bao nhiêu thành viên?”.';
}

module.exports = { answerGenealogyQuestion, normalizeText };
