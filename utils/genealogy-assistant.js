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

function normalizeNameText(value) {
    return String(value || '')
        .normalize('NFC')
        .toLocaleLowerCase('vi')
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function getBranchOrder(branch) {
    const normalized = normalizeText(branch);
    const namedBranch = { goc: 0, nhat: 1, nhi: 2, ba: 3, bon: 4, tu: 4 };
    if (namedBranch[normalized] !== undefined) return namedBranch[normalized];
    const match = normalized.match(/\d+/);
    return match ? Number(match[0]) : Number.MAX_SAFE_INTEGER;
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

function findMentionedMembers(question, members) {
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
        .flatMap(match => match.members.sort(compareMemberRecords));
}

function describeMember(member) {
    const details = [`${member.full_name} (mã ${member.id})`];
    if (member.generation != null) details.push(`đời ${member.generation}`);
    if (member.branch) details.push(`phái ${member.branch}`);
    if (member.birth_date) details.push(`sinh ${member.birth_date}`);
    if (member.death_date) details.push(`mất ${member.death_date}`);
    return details.join(' — ');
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

function getMemberChildren(member, members) {
    return members.filter(item =>
        String(item.fid || '') === String(member.id)
        || String(item.mid || '') === String(member.id)
    );
}

function getMemberSiblings(member, members) {
    if (!member.fid && !member.mid) return [];
    return members.filter(item =>
        String(item.id) !== String(member.id)
        && ((member.fid && String(item.fid || '') === String(member.fid))
            || (member.mid && String(item.mid || '') === String(member.mid)))
    );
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

function answerGenealogyQuestion(question, members) {
    const normalized = normalizeText(question);
    const validMembers = Array.isArray(members) ? members : [];
    if (!normalized) {
        return 'Bạn hãy nhập câu hỏi về thành viên, thế hệ hoặc quan hệ trong gia phả.';
    }

    const generationMatch = normalized.match(/\bdoi(?: thu)?\s*(\d+)\b/);
    const generation = generationMatch ? Number(generationMatch[1]) : null;
    const branchMatch = normalized.match(/\b(?:phai|chi)\s*(?:thu\s*)?(1|2|3|4|nhat|nhi|ba|bon|tu)\b/);
    const branchWordMap = { nhat: '1', nhi: '2', ba: '3', bon: '4', tu: '4' };
    const branch = branchMatch
        ? (branchWordMap[branchMatch[1]] || branchMatch[1])
        : null;
    const asksForCount = /\b(bao nhieu|may|tong so|co tat ca|dem)\b/.test(normalized);
    const mentionedMembers = findMentionedMembers(question, validMembers);
    const asksWhoParents = /\b(cha me|bo me|ai la cha|ai la me|cha cua|me cua|con ai|con cua ai)\b/.test(normalized);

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

    if (/\b(bao nhieu doi|may doi|bao nhieu the he|co bao nhieu the he)\b/.test(normalized)) {
        const generationCount = new Set(
            validMembers
                .map(member => Number(member.generation))
                .filter(generationValue => Number.isFinite(generationValue) && generationValue > 0)
        ).size;
        return `Gia phả có ${generationCount} đời được ghi nhận trong ${validMembers.length} hồ sơ thành viên.`;
    }

    if (/\b(quan he|lien quan|la gi cua)\b/.test(normalized) && mentionedMembers.length >= 2) {
        const [first, second] = mentionedMembers;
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
        const children = getMemberChildren(parent, validMembers);
        if (children.length === 0) {
            return `Dữ liệu hiện chưa ghi nhận người con nào của ${parent.full_name}.`;
        }
        if (!asksForCount) {
            return `${parent.full_name} có ${children.length} người con được ghi nhận: ${formatMemberNames(children, 30)}.`;
        }
        return `${parent.full_name} có ${children.length} người con được ghi nhận: ${children.map(member => member.full_name).join(', ')}.`;
    }

    if (mentionedMembers.length === 1) {
        const member = mentionedMembers[0];
        const memberName = member.full_name;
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
        const spouses = getMemberSpouses(member, validMembers);
        const children = getMemberChildren(member, validMembers);
        const spouseDescription = spouses.length
            ? `; vợ/chồng: ${spouses.map(item => item.full_name).join(', ')}`
            : '';
        return `${describeMember(member)}. ${children.length} người con được ghi nhận${spouseDescription}.`;
    }

    if (/\btoi\b/.test(normalized) && /\b(doi|the he)\b/.test(normalized)) {
        return 'Tài khoản của bạn hiện chưa được liên kết với một hồ sơ thành viên cụ thể, nên mình chưa thể xác định bạn thuộc đời nào. Bạn có thể hỏi theo tên một thành viên trong gia phả.';
    }

    return 'Mình chưa hiểu câu hỏi này hoặc chưa hỗ trợ dạng tra cứu đó. Bạn có thể hỏi, ví dụ: “Tìm thành viên đời thứ 8”, “Ông Lê Công A có bao nhiêu người con?”, “A và B có quan hệ gì?” hoặc “Có bao nhiêu thành viên?”.';
}

module.exports = { answerGenealogyQuestion, normalizeText };
