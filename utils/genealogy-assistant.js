function normalizeText(value) {
    return String(value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLocaleLowerCase('vi')
        .replace(/đ/g, 'd')
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function normalizeNameText(value) {
    return String(value || '')
        .normalize('NFC')
        .toLocaleLowerCase('vi')
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function getBranchOrder(branch) {
    const branchKey = getBranchKey(branch);
    const order = Number(branchKey);
    return Number.isInteger(order) && order >= 0 && order <= 4 ? order : Number.MAX_SAFE_INTEGER;
}

function getBranchKey(branch) {
    const normalized = normalizeText(branch);
    const namedBranch = { goc: '0', nhat: '1', nhi: '2', ba: '3', bon: '4', tu: '4' };
    if (namedBranch[normalized] !== undefined) return namedBranch[normalized];
    if (/\b(to khao|goc)\b/.test(normalized)) return '0';
    const ordinalMatch = normalized.match(/\b(nhat|nhi|ba|bon|tu)\b/);
    if (ordinalMatch) return namedBranch[ordinalMatch[1]];
    const numberMatch = normalized.match(/\d+/);
    return numberMatch ? String(Number(numberMatch[0])) : normalized;
}

function getOrdinalNumber(value) {
    const normalized = normalizeText(value);
    const numbers = {
        mot: 1, nhat: 1, hai: 2, nhi: 2, ba: 3, bon: 4, tu: 4,
        nam: 5, sau: 6, bay: 7, tam: 8, chin: 9, muoi: 10
    };
    if (numbers[normalized] !== undefined) return numbers[normalized];
    const number = Number(normalized);
    return Number.isInteger(number) && number > 0 ? number : null;
}

function compareMemberRecords(first, second) {
    const firstGeneration = Number(first.generation);
    const secondGeneration = Number(second.generation);
    const generationOrder = (Number.isFinite(firstGeneration) ? firstGeneration : Number.MAX_SAFE_INTEGER)
        - (Number.isFinite(secondGeneration) ? secondGeneration : Number.MAX_SAFE_INTEGER);
    if (generationOrder !== 0) return generationOrder;

    const branchOrder = getBranchOrder(first.branch) - getBranchOrder(second.branch);
    if (branchOrder !== 0) return branchOrder;
    return (Number(first.order) || 0) - (Number(second.order) || 0);
}

function compareMemberOrder(first, second) {
    const firstOrder = Number(first.order);
    const secondOrder = Number(second.order);
    const hasFirstOrder = first.order != null
        && String(first.order).trim() !== ''
        && Number.isFinite(firstOrder);
    const hasSecondOrder = second.order != null
        && String(second.order).trim() !== ''
        && Number.isFinite(secondOrder);

    if (hasFirstOrder && hasSecondOrder) return firstOrder - secondOrder;
    if (hasFirstOrder) return -1;
    if (hasSecondOrder) return 1;
    return 0;
}

function findMentionedMemberGroups(question, members) {
    const collectMatches = normalize => {
        const normalizedQuestion = normalize(question);
        const candidates = members.flatMap(member => {
            const normalizedName = normalize(member.full_name);
            if (normalizedName.length <= 2) return [];
            const start = normalizedQuestion.indexOf(normalizedName);
            return start < 0 ? [] : [{
                member,
                normalizedName,
                start,
                end: start + normalizedName.length,
                length: normalizedName.length
            }];
        }).sort((a, b) => b.length - a.length || a.start - b.start);

        const matches = [];
        for (const candidate of candidates) {
            const sameNameMatch = matches.find(match =>
                candidate.start === match.start
                && candidate.end === match.end
                && candidate.normalizedName === match.normalizedName
            );
            if (sameNameMatch) {
                if (!sameNameMatch.members.some(member => String(member.id) === String(candidate.member.id))) {
                    sameNameMatch.members.push(candidate.member);
                }
                continue;
            }

            const overlapsSelectedName = matches.some(match =>
                candidate.start < match.end && candidate.end > match.start
            );
            if (!overlapsSelectedName) {
                matches.push({ ...candidate, members: [candidate.member] });
            }
        }
        return matches;
    };

    const exactMatches = collectMatches(normalizeNameText);
    const accentInsensitiveMatches = collectMatches(normalizeText)
        .filter(candidate => !exactMatches.some(exact =>
            candidate.start < exact.end && candidate.end > exact.start
        ));

    return [...exactMatches, ...accentInsensitiveMatches]
        .sort((a, b) => a.start - b.start)
        .map(match => ({
            ...match,
            members: match.members.sort(compareMemberRecords)
        }));
}

function findMentionedMembers(question, members) {
    return findMentionedMemberGroups(question, members)
        .flatMap(match => match.members);
}

function getRelevantGenealogyMembers(question, members, limit = 60) {
    const validMembers = Array.isArray(members) ? members : [];
    const byId = new Map(validMembers.map(member => [String(member.id), member]));
    const selected = new Map();
    const add = member => {
        if (!member || selected.size >= limit) return;
        selected.set(String(member.id), member);
    };
    const addAncestors = member => {
        const queue = [member];
        const visited = new Set([String(member.id)]);
        while (queue.length && selected.size < limit) {
            const current = queue.shift();
            for (const parentId of [current.fid, current.mid].filter(Boolean)) {
                const key = String(parentId);
                const parent = byId.get(key);
                if (!parent || visited.has(key)) continue;
                visited.add(key);
                add(parent);
                queue.push(parent);
            }
        }
    };

    const matchedMembers = findMentionedMembers(question, validMembers);
    for (const member of matchedMembers) add(member);
    for (const member of matchedMembers) {
        addAncestors(member);
        for (const parent of getMemberParents(member, validMembers)) {
            for (const sibling of getMemberSiblings(parent.member, validMembers)) {
                add(sibling);
                addAncestors(sibling);
            }
        }
        for (const related of [
            ...getMemberSpouses(member, validMembers),
            ...getMemberChildren(member, validMembers),
            ...getMemberSiblings(member, validMembers)
        ]) {
            add(related);
        }
    }

    return [...selected.values()].map(member => ({
        id: String(member.id),
        full_name: member.full_name,
        gender: member.gender || null,
        generation: member.generation != null
            && String(member.generation).trim() !== ''
            && Number.isInteger(Number(member.generation))
            ? Number(member.generation)
            : null,
        branch: member.branch || null,
        fid: selected.has(String(member.fid || '')) ? String(member.fid) : null,
        mid: selected.has(String(member.mid || '')) ? String(member.mid) : null,
        pid: selected.has(String(member.pid || '')) ? String(member.pid) : null,
        order: Number.isFinite(Number(member.order)) && member.order != null ? Number(member.order) : null
    }));
}

function findMembersByNameFragment(question, members) {
    const nameTokens = normalizeText(question)
        .replace(/\b(?:doi|the he)(?:\s+thu)?\s+(?:may|nao|bao nhieu)\b/g, ' ')
        .split(' ')
        .filter(token => token.length > 2 && ![
            'ong', 'ba', 'cu', 'co', 'anh', 'chi', 'em',
            'thuoc', 'la', 'thu', 'cua', 'cho', 'hoi', 'biet'
        ].includes(token));
    if (!nameTokens.length) return [];

    const matches = members.filter(member => {
        const memberTokens = new Set(normalizeText(member.full_name).split(' '));
        return nameTokens.every(token => memberTokens.has(token));
    });
    const mostSpecificMatch = Math.max(0, ...matches.map(member =>
        nameTokens.filter(token => normalizeText(member.full_name).split(' ').includes(token)).length
    ));
    return matches
        .filter(member => nameTokens.filter(token => normalizeText(member.full_name).split(' ').includes(token)).length === mostSpecificMatch)
        .sort(compareMemberRecords);
}

function describeMember(member) {
    const details = [`${member.full_name} (mã ${member.id})`];
    if (member.generation != null) details.push(`đời ${member.generation}`);
    if (member.branch) details.push(`phái ${member.branch}`);
    if (member.birth_date) details.push(`sinh ${member.birth_date}`);
    if (member.death_date) details.push(`mất ${member.death_date}`);
    return details.join(' — ');
}

function describeMemberWithHonorific(member) {
    const honorificName = formatMemberNameWithHonorific(member, true);
    return describeMember(member).replace(`${member.full_name} (mã`, `${honorificName} (mã`);
}

function getHonorific(member) {
    return member.gender === 'Nữ' ? 'bà' : member.gender === 'Nam' ? 'ông' : '';
}

function formatMemberNameWithHonorific(member, capitalize = false) {
    const honorific = getHonorific(member);
    if (!honorific) return member.full_name;
    return `${capitalize ? honorific[0].toLocaleUpperCase('vi') + honorific.slice(1) : honorific} ${member.full_name}`;
}

function describeMemberBranch(member) {
    const generation = Number(member.generation);
    const branchOrder = getBranchOrder(member.branch);
    const parts = [];
    if (Number.isFinite(generation)) parts.push(`đời thứ ${generation}`);
    if (branchOrder > 0 && branchOrder < Number.MAX_SAFE_INTEGER) {
        const branchName = ['Gốc', 'Nhất', 'Nhì', 'Ba', 'Tư'][branchOrder];
        parts.push(`phái ${branchName}`);
    } else if (member.branch) {
        parts.push(`phái ${member.branch}`);
    }
    return parts.length ? ` (${parts.join(', ')})` : '';
}

function getMemberParents(member, members) {
    const byId = new Map(members.map(item => [String(item.id), item]));
    return [
        member.fid && byId.has(String(member.fid)) ? { label: 'Cha', member: byId.get(String(member.fid)) } : null,
        member.mid && byId.has(String(member.mid)) ? { label: 'Mẹ', member: byId.get(String(member.mid)) } : null
    ].filter(Boolean);
}

function getMemberSpouses(member, members) {
    const spouseIds = new Set();
    if (member.pid) spouseIds.add(String(member.pid));
    for (const other of members) {
        if (String(other.pid || '') === String(member.id)) spouseIds.add(String(other.id));
    }
    return members
        .filter(item => spouseIds.has(String(item.id)))
        .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
}

function getRecordedFamilies(members) {
    const families = new Set();
    const memberIds = new Set(members.map(member => String(member.id)));
    const addFamily = (firstId, secondId) => {
        if (!firstId || !secondId
            || String(firstId) === String(secondId)
            || !memberIds.has(String(firstId))
            || !memberIds.has(String(secondId))) return;
        families.add([String(firstId), String(secondId)].sort().join('|'));
    };

    for (const member of members) {
        if (member.pid) addFamily(member.id, member.pid);
        if (member.fid && member.mid) addFamily(member.fid, member.mid);
    }
    return families;
}

function getWives(member, members) {
    return getMemberSpouses(member, members)
        .filter(spouse => spouse.gender === 'Nữ');
}

function getLineageToAncestor(member, ancestorId, members) {
    const byId = new Map(members.map(item => [String(item.id), item]));
    const queue = [{ member, path: [member] }];
    const visited = new Set([String(member.id)]);
    while (queue.length) {
        const current = queue.shift();
        for (const parentId of [current.member.fid, current.member.mid].filter(Boolean)) {
            const key = String(parentId);
            const parent = byId.get(key);
            if (!parent || visited.has(key)) continue;
            const path = [...current.path, parent];
            if (key === String(ancestorId)) return path.reverse();
            visited.add(key);
            queue.push({ member: parent, path });
        }
    }
    return null;
}

function getSharedAncestorLineages(first, second, members) {
    const firstAncestors = getAncestors(first, members);
    const candidates = firstAncestors
        .map(ancestor => ({
            ancestor,
            firstLineage: getLineageToAncestor(first, ancestor.id, members),
            secondLineage: getLineageToAncestor(second, ancestor.id, members)
        }))
        .filter(item => item.secondLineage && item.firstLineage.length > 1 && item.secondLineage.length > 1)
        .sort((a, b) =>
            a.firstLineage.length + a.secondLineage.length
            - b.firstLineage.length - b.secondLineage.length
        );
    return candidates.find(item =>
        String(item.firstLineage[1].id) !== String(item.secondLineage[1].id)
        && getMemberSiblings(item.firstLineage[1], members)
            .some(sibling => String(sibling.id) === String(item.secondLineage[1].id))
    ) || candidates[0] || null;
}

function getParentSide(parent, child) {
    if (String(child.fid || '') === String(parent.id)) return 'paternal';
    if (String(child.mid || '') === String(parent.id)) return 'maternal';
    return null;
}

function getAncestorKinship(ancestor, descendant, lineage) {
    const distance = lineage.length - 1;
    if (distance === 1) {
        return ancestor.gender === 'Nữ' ? 'mẹ' : ancestor.gender === 'Nam' ? 'cha' : 'cha/mẹ';
    }

    const side = getParentSide(lineage[lineage.length - 2], descendant);
    const sideName = side === 'paternal' ? 'nội' : side === 'maternal' ? 'ngoại' : '';
    if (distance === 2) {
        const grandparent = ancestor.gender === 'Nữ' ? 'bà' : ancestor.gender === 'Nam' ? 'ông' : 'ông/bà';
        return sideName ? `${grandparent} ${sideName}` : 'ông/bà';
    }
    if (distance === 3) return sideName ? `cụ ${sideName}` : 'cụ';
    if (distance === 4) return sideName ? `kỵ ${sideName}` : 'kỵ';
    return `${distance} đời trên`;
}

function getDescendantKinship(ancestor, descendant, lineage) {
    const distance = lineage.length - 1;
    if (distance === 1) {
        return descendant.gender === 'Nữ' ? 'con gái' : descendant.gender === 'Nam' ? 'con trai' : 'con';
    }
    const firstChild = lineage[1];
    const side = firstChild.gender === 'Nữ' ? 'ngoại' : 'nội';
    const generationTerm = distance === 2
        ? 'cháu'
        : distance === 3
            ? 'chắt'
            : distance === 4
                ? 'chút'
                : `${distance - 1} đời cháu`;
    return `${generationTerm} ${side}`;
}

function getCollateralKinship(first, second, firstLineage, secondLineage) {
    const firstDistance = firstLineage.length - 1;
    const secondDistance = secondLineage.length - 1;

    if (firstDistance === 1 && secondDistance === 2) {
        const parentSide = getParentSide(secondLineage[secondLineage.length - 2], second);
        if (parentSide === 'paternal') {
            if (first.gender === 'Nữ') return 'cô ruột';
            const parent = secondLineage[secondLineage.length - 2];
            const firstOrder = Number(first.order);
            const parentOrder = Number(parent.order);
            const hasSiblingOrder = first.order != null
                && String(first.order).trim() !== ''
                && parent.order != null
                && String(parent.order).trim() !== ''
                && Number.isFinite(firstOrder)
                && Number.isFinite(parentOrder)
                && firstOrder !== parentOrder;
            if (hasSiblingOrder) {
                return firstOrder < parentOrder ? 'bác ruột' : 'chú ruột';
            }
            return 'bác/chú ruột';
        }
        if (parentSide === 'maternal') {
            return first.gender === 'Nữ' ? 'dì ruột' : 'cậu ruột';
        }
    }

    if (firstDistance === 1 && secondDistance === 1) {
        return getSiblingKinship(first, second, 'ruột');
    }

    if (firstDistance === 2 && secondDistance === 1) {
        const reciprocal = getCollateralKinship(second, first, secondLineage, firstLineage);
        return reciprocal ? 'cháu ruột' : null;
    }

    if (firstDistance === secondDistance && firstDistance > 1) {
        const firstBranch = firstLineage[1];
        const secondBranch = secondLineage[1];
        const shareFather = firstBranch.gender === 'Nam'
            && secondBranch.gender === 'Nam'
            && firstBranch.fid
            && String(firstBranch.fid) === String(secondBranch.fid);
        return shareFather
            ? 'chị em họ, con chú con bác'
            : getSiblingKinship(first, second, 'họ');
    }
    return null;
}

function getSiblingKinship(member, other, suffix) {
    const memberOrder = Number(member.order);
    const otherOrder = Number(other.order);
    const hasOrder = member.order != null
        && String(member.order).trim() !== ''
        && other.order != null
        && String(other.order).trim() !== ''
        && Number.isFinite(memberOrder)
        && Number.isFinite(otherOrder)
        && memberOrder !== otherOrder;
    if (!hasOrder) return `anh/chị/em ${suffix}`;
    if (memberOrder < otherOrder) {
        return `${member.gender === 'Nữ' ? 'chị' : 'anh'} ${suffix}`;
    }
    return `${member.gender === 'Nữ' ? 'em gái' : 'em trai'} ${suffix}`;
}

function getMemberChildren(member, members) {
    return members
        .filter(item =>
            String(item.fid || '') === String(member.id)
            || String(item.mid || '') === String(member.id)
        )
        .sort(compareMemberOrder);
}

function getMemberSiblings(member, members) {
    if (!member.fid && !member.mid) return [];
    return members
        .filter(item =>
            String(item.id) !== String(member.id)
            && ((member.fid && String(item.fid || '') === String(member.fid))
                || (member.mid && String(item.mid || '') === String(member.mid)))
        )
        .sort(compareMemberOrder);
}

function getAncestors(member, members) {
    const byId = new Map(members.map(item => [String(item.id), item]));
    const visited = new Set([String(member.id)]);
    const queue = [member];
    const result = [];
    while (queue.length) {
        const current = queue.shift();
        for (const parentId of [current.fid, current.mid].filter(Boolean)) {
            const key = String(parentId);
            const parent = byId.get(key);
            if (!parent || visited.has(key)) continue;
            visited.add(key);
            result.push(parent);
            queue.push(parent);
        }
    }
    return result;
}

function getDescendants(member, members) {
    const visited = new Set([String(member.id)]);
    const queue = [member];
    const result = [];
    while (queue.length) {
        const current = queue.shift();
        for (const child of getMemberChildren(current, members)) {
            const key = String(child.id);
            if (visited.has(key)) continue;
            visited.add(key);
            result.push(child);
            queue.push(child);
        }
    }
    return result;
}

function getBirthYear(value) {
    const match = String(value || '').match(/(?:^|[^\d])((?:18|19|20|21)\d{2})(?:$|[^\d])/);
    return match ? Number(match[1]) : null;
}

function isMemberAlive(member) {
    const hasDeathDate = Boolean(String(member.death_date || '').trim() && String(member.death_date).trim() !== '0');
    return !hasDeathDate && (
        member.is_live === true
        || member.is_live === 1
        || member.is_live === '1'
        || member.is_live === 'true'
    );
}

function isMemberDeceased(member) {
    const hasDeathDate = Boolean(String(member.death_date || '').trim() && String(member.death_date).trim() !== '0');
    return hasDeathDate || member.is_live === false || member.is_live === 0 || member.is_live === '0';
}

function formatMemberNames(items, max = 10) {
    const names = items.slice(0, max).map(item => item.full_name);
    return `${names.join(', ')}${items.length > max ? ', ...' : ''}`;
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

const UNSUPPORTED_ANSWER_PREFIX = 'Mình chưa hiểu câu hỏi này hoặc chưa hỗ trợ dạng tra cứu đó.';

function isUnsupportedGenealogyAnswer(answer) {
    return typeof answer === 'string' && answer.startsWith(UNSUPPORTED_ANSWER_PREFIX);
}

function answerGenealogyQuestion(question, members) {
    const normalized = normalizeText(question);
    const validMembers = Array.isArray(members) ? members : [];
    if (!normalized) {
        return 'Bạn hãy nhập câu hỏi về thành viên, thế hệ hoặc quan hệ trong gia phả.';
    }

    const generationMatch = normalized.match(/\b(?:doi|the he)(?:\s+thu)?\s+(1|2|3|4|5|6|7|8|9|10|mot|nhat|hai|nhi|ba|bon|tu|nam|sau|bay|tam|chin|muoi)\b/);
    const generation = generationMatch ? getOrdinalNumber(generationMatch[1]) : null;
    const branchMatch = normalized.match(/\b(?:phai|chi)\s*(?:thu\s*)?(0|1|2|3|4|goc|nhat|nhi|ba|bon|tu)\b/);
    const branchWordMap = { goc: '0', nhat: '1', nhi: '2', ba: '3', bon: '4', tu: '4' };
    const branch = branchMatch
        ? (branchWordMap[branchMatch[1]] || branchMatch[1])
        : null;
    const asksForCount = /\b(bao nhieu|may|tong so|co tat ca|dem|so nguoi|so thanh vien|so gia dinh|so ho)\b/.test(normalized);
    const asksForList = /\b(ai|nhung nguoi|liet ke|danh sach)\b/.test(normalized);
    const asksMemberGeneration = /\b(doi(?:\s+thu)?\s+(?:may|nao|bao nhieu)|thuoc\s+doi(?:\s+thu)?\s+(?:may|nao|bao nhieu)|the he(?:\s+thu)?\s+(?:may|nao|bao nhieu)|thuoc\s+the he(?:\s+thu)?\s+(?:may|nao|bao nhieu))\b/.test(normalized)
        && !/\b(cao nhat|cuoi cung)\b/.test(normalized);
    const fullNameMatches = findMentionedMembers(question, validMembers);
    const mentionedMembers = asksMemberGeneration
        ? findMembersByNameFragment(question, validMembers)
        : fullNameMatches;
    const asksWhoParents = /\b(cha me|bo me|ai la cha|ai la me|cha cua|me cua|con ai|con cua ai)\b/.test(normalized);

    if (asksMemberGeneration) {
        if (!mentionedMembers.length) {
            return 'Mình chưa tìm thấy thành viên khớp với tên trong câu hỏi. Hãy thử ghi đầy đủ họ tên, ví dụ: “Ông Lê Công Biên thuộc đời thứ mấy?”.';
        }
        if (mentionedMembers.length > 1) {
            return `Có nhiều thành viên khớp với tên trong câu hỏi: ${formatMemberNames(mentionedMembers, 20)}. Hãy hỏi bằng họ tên đầy đủ để mình xác định đúng người.`;
        }
        const member = mentionedMembers[0];
        const honorific = member.gender === 'Nữ' ? 'Bà' : 'Ông';
        const memberGeneration = Number(member.generation);
        return Number.isInteger(memberGeneration) && memberGeneration > 0
            ? `${honorific} ${member.full_name} thuộc đời thứ ${memberGeneration}.`
            : `Hồ sơ của ${honorific.toLocaleLowerCase('vi')} ${member.full_name} chưa ghi nhận đời.`;
    }

    if (/\b(gia dinh|ho gia dinh|so ho)\b/.test(normalized) && asksForCount) {
        const familyCount = getRecordedFamilies(validMembers).size;
        return `Có ${familyCount} gia đình (cặp vợ/chồng hoặc cặp cha mẹ) được ghi nhận trong dữ liệu.`;
    }

    const wifeCountMatch = normalized.match(/\b(?:co|voi|gom|chinh xac|it nhat|tu)?\s*(1|2|3|4|5|mot|nhat|hai|nhi|ba|bon|tu|nam)\s*vo\b/);
    const requestedWifeCount = wifeCountMatch ? getOrdinalNumber(wifeCountMatch[1]) : null;
    if (!mentionedMembers.length
        && /\b(vo|chong|dan ong|nam gioi)\b/.test(normalized)
        && (asksForCount || asksForList)) {
        const minimumWives = /\b(it nhat|tu)\b/.test(normalized) && requestedWifeCount != null;
        let men = validMembers.filter(member => member.gender === 'Nam');
        if (generation != null) men = men.filter(member => Number(member.generation) === generation);
        if (branch != null) men = men.filter(member => getBranchKey(member.branch) === branch);
        const matches = men.filter(member => {
            const wivesCount = getWives(member, validMembers).length;
            if (requestedWifeCount == null) return wivesCount > 0;
            return minimumWives ? wivesCount >= requestedWifeCount : wivesCount === requestedWifeCount;
        });
        const wifeDescription = requestedWifeCount == null
            ? 'có ít nhất một vợ'
            : `${minimumWives ? 'có từ' : 'có đúng'} ${requestedWifeCount} vợ`;
        const scope = [
            generation == null ? '' : `ở đời ${generation}`,
            branch == null ? '' : `phái ${branch}`
        ].filter(Boolean).join(', ');
        if (asksForList) {
            return matches.length
                ? `Có ${matches.length} người ${wifeDescription}${scope ? ` (${scope})` : ''}: ${formatMemberNames(matches, 30)}.`
                : `Không tìm thấy người nào ${wifeDescription}${scope ? ` (${scope})` : ''} trong dữ liệu.`;
        }
        return `Có ${matches.length} người đàn ông ${wifeDescription}${scope ? ` (${scope})` : ''} được ghi nhận.`;
    }

    if (/\b(thieu|chua co|chua cap nhat|chua duoc cap nhat|trong)\b/.test(normalized)) {
        const missingField = [
            { pattern: /\b(ngay sinh|nam sinh)\b/, field: 'birth_date', label: 'ngày sinh' },
            { pattern: /\b(ngay mat|nam mat|ngay gio)\b/, field: 'death_date', label: 'ngày mất' },
            { pattern: /\b(anh|hinh|chan dung)\b/, field: 'image', label: 'ảnh đại diện' },
            { pattern: /\b(nghe nghiep|cong viec)\b/, field: 'job', label: 'nghề nghiệp' },
            { pattern: /\b(phai|chi)\b/, field: 'branch', label: 'phái' },
            { pattern: /\b(cha|bo)\b/, field: 'fid', label: 'thông tin cha' },
            { pattern: /\b(me|ma)\b/, field: 'mid', label: 'thông tin mẹ' },
            { pattern: /\b(cha me|bo me)\b/, field: 'parents', label: 'thông tin cha và mẹ' }
        ].find(item => item.pattern.test(normalized));

        if (missingField) {
            let missing = validMembers.filter(member => {
                if (missingField.field === 'parents') return !member.fid && !member.mid;
                return !String(member[missingField.field] || '').trim();
            });
            if (generation != null) {
                missing = missing.filter(member => Number(member.generation) === generation);
            }
            if (!missing.length) {
                return `Mình không tìm thấy hồ sơ nào đang thiếu ${missingField.label}${generation == null ? '' : ` ở đời ${generation}`}.`;
            }
            return `Có ${missing.length} hồ sơ đang thiếu ${missingField.label}${generation == null ? '' : ` ở đời ${generation}`}. Một số người: ${formatMemberNames(missing)}.`;
        }
    }

    if (/\b(con song|dang song|da mat|qua doi|mat roi)\b/.test(normalized)) {
        const wantsDeceased = /\b(da mat|qua doi|mat roi)\b/.test(normalized);
        let matches = validMembers.filter(member => wantsDeceased
            ? isMemberDeceased(member)
            : isMemberAlive(member));
        if (generation != null) matches = matches.filter(member => Number(member.generation) === generation);
        if (asksForCount) {
            return `Có ${matches.length} thành viên được ghi nhận là ${wantsDeceased ? 'đã mất' : 'còn sống'}${generation == null ? '' : ` ở đời ${generation}`}.`;
        }
        if (!matches.length) return `Mình không tìm thấy thành viên nào được ghi nhận là ${wantsDeceased ? 'đã mất' : 'còn sống'}${generation == null ? '' : ` ở đời ${generation}`}.`;
        return `Có ${matches.length} thành viên được ghi nhận là ${wantsDeceased ? 'đã mất' : 'còn sống'}${generation == null ? '' : ` ở đời ${generation}`}: ${formatMemberNames(matches)}.`;
    }

    if (/\b(sinh nam|sinh vao nam|sinh trong nam)\s*(18\d{2}|19\d{2}|20\d{2}|21\d{2})\b/.test(normalized)) {
        const year = Number(normalized.match(/\b(18\d{2}|19\d{2}|20\d{2}|21\d{2})\b/)[1]);
        const matches = validMembers.filter(member => getBirthYear(member.birth_date) === year);
        return matches.length
            ? `Có ${matches.length} thành viên sinh năm ${year} được ghi nhận: ${formatMemberNames(matches)}.`
            : `Mình không tìm thấy hồ sơ nào ghi nhận sinh năm ${year}.`;
    }

    if (/\b(bao nhieu doi|may doi|bao nhieu the he|co bao nhieu the he|tong so doi|tong so the he)\b/.test(normalized)) {
        const generationCount = new Set(
            validMembers
                .map(member => Number(member.generation))
                .filter(generationValue => Number.isFinite(generationValue) && generationValue > 0)
        ).size;
        return `Gia phả có ${generationCount} đời được ghi nhận trong ${validMembers.length} hồ sơ thành viên.`;
    }

    if (/\b(doi cao nhat|doi cuoi cung|the he cao nhat|the he cuoi cung|den doi nao|toi doi nao)\b/.test(normalized)) {
        const highestGeneration = validMembers.reduce((minimum, member) => {
            const value = Number(member.generation);
            return Number.isInteger(value) && value > 0 ? Math.min(minimum, value) : minimum;
        }, Number.POSITIVE_INFINITY);
        if (!Number.isFinite(highestGeneration)) return 'Dữ liệu hiện chưa ghi nhận đời của thành viên nào.';
        const membersInHighestGeneration = validMembers
            .filter(member => Number(member.generation) === highestGeneration)
            .sort(compareMemberRecords);
        const names = membersInHighestGeneration
            .slice(0, 20)
            .map(member => formatMemberNameWithHonorific(member))
            .join(', ');
        const moreMembers = membersInHighestGeneration.length > 20 ? ', ...' : '';
        return `Đời cao nhất được ghi nhận trong gia phả là đời thứ ${highestGeneration}, gồm ${names}${moreMembers}.`;
    }

    if (/\b(thong ke|moi phai|tung phai|theo phai)\b/.test(normalized) && /\b(phai|chi)\b/.test(normalized)) {
        const branchCounts = new Map();
        for (const member of validMembers) {
            const key = getBranchKey(member.branch || 'Chưa rõ phái');
            branchCounts.set(key, (branchCounts.get(key) || 0) + 1);
        }
        const branchNames = { '0': 'Gốc', '1': 'Nhất', '2': 'Nhì', '3': 'Ba', '4': 'Tư' };
        const summary = [...branchCounts.entries()]
            .sort(([first], [second]) => Number(first) - Number(second))
            .map(([key, count]) => key === 'chua ro phai'
                ? `chưa rõ phái: ${count} người`
                : `phái ${branchNames[key] || key}: ${count} người`);
        return summary.length
            ? `Thống kê theo phái: ${summary.join('; ')}.`
            : 'Gia phả hiện chưa có thành viên để thống kê theo phái.';
    }

    if (/\b(thong ke|moi doi|tung doi|theo doi)\b/.test(normalized) && /\b(doi|the he)\b/.test(normalized)) {
        const generationCounts = new Map();
        for (const member of validMembers) {
            const value = Number(member.generation);
            if (Number.isInteger(value) && value > 0) {
                generationCounts.set(value, (generationCounts.get(value) || 0) + 1);
            }
        }
        const summary = [...generationCounts.entries()]
            .sort(([first], [second]) => first - second)
            .map(([value, count]) => `đời ${value}: ${count} người`);
        return summary.length
            ? `Thống kê theo đời: ${summary.join('; ')}.`
            : 'Gia phả hiện chưa có đời thành viên để thống kê.';
    }

    if (/\b(quan he|lien quan|la gi cua)\b/.test(normalized) && mentionedMembers.length >= 2) {
        const mentionedGroups = findMentionedMemberGroups(question, validMembers);
        const [firstGroup, secondGroup] = mentionedGroups;
        if (firstGroup?.members.length > 1 || secondGroup?.members.length > 1) {
            const ambiguousGroups = [firstGroup, secondGroup]
                .filter(group => group?.members.length > 1);
            const descriptions = ambiguousGroups.map(group => {
                const name = group.members[0].full_name;
                const options = group.members.map(member =>
                    `${member.full_name}${describeMemberBranch(member) || ' (chưa ghi đời/phái)'}`
                );
                return `“${name}”: ${options.join('; ')}`;
            });
            return `Có nhiều hồ sơ trùng tên nên mình chưa thể xác định đúng người để tra cứu quan hệ (${descriptions.join(' | ')}). Vui lòng bổ sung đời hoặc phái của người cần hỏi.`;
        }
        const first = firstGroup?.members[0];
        const second = secondGroup?.members[0];
        if (!first || !second) {
            return 'Mình chưa xác định được hai thành viên trong câu hỏi. Hãy ghi đầy đủ họ tên của cả hai người.';
        }
        const firstParents = getMemberParents(first, validMembers).map(item => String(item.member.id));
        const secondParents = getMemberParents(second, validMembers).map(item => String(item.member.id));
        if (getMemberSpouses(first, validMembers).some(spouse => String(spouse.id) === String(second.id))) {
            const firstRole = first.gender === 'Nữ' ? 'vợ' : first.gender === 'Nam' ? 'chồng' : 'vợ/chồng';
            return `${formatMemberNameWithHonorific(first, true)} là ${firstRole} của ${formatMemberNameWithHonorific(second)}.`;
        }
        if (firstParents.includes(String(second.id))) {
            const parentLabel = second.gender === 'Nữ' ? 'mẹ' : second.gender === 'Nam' ? 'cha' : 'cha/mẹ';
            return `${formatMemberNameWithHonorific(second, true)} là ${parentLabel} của ${first.full_name}.`;
        }
        if (secondParents.includes(String(first.id))) {
            const parentLabel = first.gender === 'Nữ' ? 'mẹ' : first.gender === 'Nam' ? 'cha' : 'cha/mẹ';
            return `${formatMemberNameWithHonorific(first, true)} là ${parentLabel} của ${second.full_name}.`;
        }
        if (firstParents.some(parentId => secondParents.includes(parentId))) {
            return `${first.full_name} và ${second.full_name} được ghi nhận là anh/chị/em ruột, vì có cha hoặc mẹ chung trong hồ sơ.`;
        }
        const secondLineageFromFirst = getLineageToAncestor(second, first.id, validMembers);
        if (secondLineageFromFirst) {
            const kinship = getAncestorKinship(first, second, secondLineageFromFirst);
            return `${formatMemberNameWithHonorific(first, true)} là ${kinship} của ${second.full_name}.`;
        }
        const firstLineageFromSecond = getLineageToAncestor(first, second.id, validMembers);
        if (firstLineageFromSecond) {
            const kinship = getDescendantKinship(second, first, firstLineageFromSecond);
            return `${formatMemberNameWithHonorific(first, true)} là ${kinship} của ${formatMemberNameWithHonorific(second)}.`;
        }
        const sharedLineages = getSharedAncestorLineages(first, second, validMembers);
        if (sharedLineages) {
            const kinship = getCollateralKinship(
                first,
                second,
                sharedLineages.firstLineage,
                sharedLineages.secondLineage
            );
            if (kinship) {
                if (kinship === 'chị em họ, con chú con bác') {
                    return `${first.full_name} và ${second.full_name} là ${kinship}.`;
                }
                const relativeName = kinship === 'cháu ruột'
                    ? formatMemberNameWithHonorific(second)
                    : second.full_name;
                return `${formatMemberNameWithHonorific(first, true)} là ${kinship} của ${relativeName}.`;
            }
        }
        const path = getRelationshipPath(first, second, validMembers);
        if (!path) {
            return `Mình chưa tìm thấy đường liên kết cha/mẹ hoặc vợ/chồng giữa ${first.full_name} và ${second.full_name} trong dữ liệu hiện có. Điều này không khẳng định họ không có quan hệ; hồ sơ có thể chưa đủ liên kết.`;
        }
        const steps = path.slice(1).map(step => `${step.label} ${step.member.full_name}`);
        return `Theo các liên kết đang lưu, ${first.full_name} → ${steps.join(' → ')}. Đây là quan hệ suy ra từ hồ sơ gia phả hiện có.`;
    }

    if (asksWhoParents) {
        if (!mentionedMembers.length) {
            return 'Mình chưa tìm thấy tên thành viên trong câu hỏi khớp với hồ sơ gia phả. Hãy kiểm tra cách viết họ tên rồi hỏi lại, ví dụ: “Lê Công Kỷ là con ai?”.';
        }

        const answers = mentionedMembers.map(member => {
            const parents = getMemberParents(member, validMembers);
            const subject = `${formatMemberNameWithHonorific(member, true)}${describeMemberBranch(member)}`;
            if (!parents.length) {
                return `${subject}: hồ sơ hiện chưa ghi nhận liên kết cha hoặc mẹ`;
            }
            return `${subject} là con của ${parents.map(parent => formatMemberNameWithHonorific(parent.member)).join(' và ')}`;
        });
        return answers.map(answer => `• ${answer}.`).join('\n');
    }

    if (/\b(nguoi con nao|nhung nguoi con|cac con|may (nguoi )?con|bao nhieu nguoi con|co bao nhieu con|co nhung ai la con)\b/.test(normalized)
        && mentionedMembers.length) {
        const parent = mentionedMembers[0];
        const parentName = formatMemberNameWithHonorific(parent, true);
        const children = getMemberChildren(parent, validMembers);
        if (children.length === 0) {
            return `Dữ liệu hiện chưa ghi nhận người con nào của ${parentName}.`;
        }
        if (!asksForCount) {
            return `${parentName} có ${children.length} người con là: ${formatMemberNames(children, 30)}.`;
        }
        return `${parentName} có ${children.length} người con là: ${children.map(member => member.full_name).join(', ')}.`;
    }

    if (mentionedMembers.length === 1) {
        const member = mentionedMembers[0];
        const memberName = formatMemberNameWithHonorific(member, true);
        const parents = getMemberParents(member, validMembers);
        const spouses = getMemberSpouses(member, validMembers);
        const children = getMemberChildren(member, validMembers);
        const siblings = getMemberSiblings(member, validMembers);

        if (/\b(vo|chong|vo chong|phoi ngau)\b/.test(normalized)) {
            return spouses.length
                ? `${memberName} có ${spouses.length} vợ/chồng được ghi nhận: ${formatMemberNames(spouses, 30)}.`
                : `Dữ liệu hiện chưa ghi nhận vợ/chồng của ${memberName}.`;
        }

        if (/\b(anh chi em|anh em|chi em|anh trai|chi gai|em trai|em gai)\b/.test(normalized)) {
            return siblings.length
                ? `Có ${siblings.length} anh/chị/em được ghi nhận của ${memberName}: ${formatMemberNames(siblings, 30)}.`
                : `Dữ liệu hiện chưa ghi nhận anh/chị/em của ${memberName}.`;
        }

        if (/\b(to tien|ong ba|doi truoc|the he truoc|nguoi tren)\b/.test(normalized)) {
            const ancestors = getAncestors(member, validMembers);
            return ancestors.length
                ? `Các tổ tiên có liên kết cha/mẹ được ghi nhận của ${memberName}: ${formatMemberNames(ancestors, 30)}.`
                : `Dữ liệu hiện chưa có liên kết tổ tiên của ${memberName}.`;
        }

        if (/\b(chau|doi sau|hau due|con chau)\b/.test(normalized)) {
            const descendants = getDescendants(member, validMembers);
            return descendants.length
                ? `Có ${descendants.length} hậu duệ được ghi nhận của ${memberName}: ${formatMemberNames(descendants, 30)}.`
                : `Dữ liệu hiện chưa ghi nhận hậu duệ của ${memberName}.`;
        }

        if (/\b(sinh|ngay sinh|nam sinh)\b/.test(normalized) && /\b(khi nao|nam nao|ngay nao|sinh)\b/.test(normalized)) {
            return member.birth_date
                ? `${memberName} sinh ngày/năm ${member.birth_date} theo hồ sơ hiện có.`
                : `Hồ sơ của ${memberName} chưa có ngày sinh.`;
        }

        if (/\b(ngay mat|mat khi nao|qua doi khi nao|mat nam nao)\b/.test(normalized)) {
            return member.death_date
                ? `${memberName} mất ngày/năm ${member.death_date} theo hồ sơ hiện có.`
                : `Hồ sơ của ${memberName} chưa ghi ngày mất.`;
        }

        if (/\b(bao nhieu tuoi|may tuoi|tuoi)\b/.test(normalized)) {
            const birthYear = getBirthYear(member.birth_date);
            if (!birthYear) return `Hồ sơ của ${memberName} chưa có năm sinh đủ rõ để tính tuổi.`;
            if (!isMemberAlive(member) && !isMemberDeceased(member)) {
                return `Hồ sơ của ${memberName} chưa xác định rõ còn sống hay đã mất nên mình chưa thể tính tuổi.`;
            }
            const referenceYear = isMemberAlive(member) ? new Date().getFullYear() : getBirthYear(member.death_date);
            if (!referenceYear) return `Hồ sơ của ${memberName} chưa có năm mất đủ rõ để tính tuổi lúc mất.`;
            return `${memberName} ${isMemberAlive(member) ? 'hiện khoảng' : 'thọ khoảng'} ${Math.max(0, referenceYear - birthYear)} tuổi, tính theo năm sinh và ${isMemberAlive(member) ? 'năm hiện tại' : 'năm mất'} trong hồ sơ.`;
        }

        if (/\b(con song|dang song|da mat|qua doi|mat roi)\b/.test(normalized)) {
            const status = isMemberAlive(member) ? 'còn sống' : isMemberDeceased(member) ? 'đã mất' : 'chưa rõ tình trạng';
            return `${memberName} được ghi nhận là ${status}${member.death_date ? `; ngày mất: ${member.death_date}` : ''}.`;
        }

        if (/\b(nghe nghiep|lam nghe gi|cong viec)\b/.test(normalized)) {
            return member.job
                ? `Nghề nghiệp của ${memberName} được ghi là: ${member.job}.`
                : `Hồ sơ của ${memberName} chưa có thông tin nghề nghiệp.`;
        }
    }

    if (generation != null || branch || /\b(nam|nu|thanh vien|nhung ai|tim|liet ke|danh sach)\b/.test(normalized)) {
        let matches = validMembers;
        if (generation != null) {
            matches = matches.filter(member => Number(member.generation) === generation);
        }
        if (branch != null) {
            matches = matches.filter(member => getBranchKey(member.branch) === branch);
        }
        if (/\bnam\b/.test(normalized)) matches = matches.filter(member => member.gender === 'Nam');
        if (/\bnu\b/.test(normalized)) matches = matches.filter(member => member.gender === 'Nữ');

        if (asksForCount || /\b(co bao nhieu doi|may doi|bao nhieu the he)\b/.test(normalized)) {
            if (generation != null || branch || /\b(nam|nu)\b/.test(normalized)) {
                const description = [
                    generation == null ? '' : `đời ${generation}`,
                    branch == null ? '' : `phái ${{ '0': 'Gốc', '1': 'Nhất', '2': 'Nhì', '3': 'Ba', '4': 'Tư' }[branch] || branch}`,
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
            branch == null ? '' : `phái ${{ '0': 'Gốc', '1': 'Nhất', '2': 'Nhì', '3': 'Ba', '4': 'Tư' }[branch] || branch}`,
            /\bnam\b/.test(normalized) ? 'nam' : '',
            /\bnu\b/.test(normalized) ? 'nữ' : ''
        ].filter(Boolean).join(', ');
        return `Tìm thấy ${matches.length} thành viên${description ? ` (${description})` : ''}. ${matches.slice(0, 10).map(describeMember).join('; ')}${matches.length > 10 ? '; ...' : ''}`;
    }

    if (mentionedMembers.length === 1) {
        const member = mentionedMembers[0];
        const spouses = getMemberSpouses(member, validMembers);
        const children = getMemberChildren(member, validMembers);
        const spouseDescription = spouses.length
            ? `; vợ/chồng: ${spouses.map(item => item.full_name).join(', ')}`
            : '';
        return `${describeMemberWithHonorific(member)}. ${children.length} người con được ghi nhận${spouseDescription}.`;
    }

    if (/\btoi\b/.test(normalized) && /\b(doi|the he)\b/.test(normalized)) {
        return 'Tài khoản của bạn hiện chưa được liên kết với một hồ sơ thành viên cụ thể, nên mình chưa thể xác định bạn thuộc đời nào. Bạn có thể hỏi theo tên một thành viên trong gia phả.';
    }

    return `${UNSUPPORTED_ANSWER_PREFIX} Bạn có thể hỏi, ví dụ: “Tìm thành viên đời thứ 8”, “Ông Lê Công A có bao nhiêu người con?”, “A và B có quan hệ gì?” hoặc “Có bao nhiêu thành viên?”.`;
}

module.exports = {
    answerGenealogyQuestion,
    getRelevantGenealogyMembers,
    isUnsupportedGenealogyAnswer,
    normalizeText
};
