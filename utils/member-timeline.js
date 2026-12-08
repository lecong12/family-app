function timelineYear(value) {
    const text = String(value == null ? '' : value).trim();
    if (!text || text === '0') return null;
    const match = text.match(/(?:^|[^0-9])(-?\\d{3,4})(?:$|[^0-9])/);
    if (!match) return null;
    const year = Number(match[1]);
    return Number.isInteger(year) && year >= -3000 && year <= 9999 ? year : null;
}

function buildDerivedLifeEvents(member, members) {
    const birthYear = timelineYear(member.birth_date);
    const deathYear = timelineYear(member.death_date);
    const inLife = year => (birthYear == null || year >= birthYear)
        && (deathYear == null || year <= deathYear + 1);
    const events = [];
    if (birthYear != null) {
        events.push({ key: 'derived:birth', year: birthYear, title: 'Sinh', body: member.address ? 'Nơi cư trú: ' + member.address : '', derived: true, sort_order: 0 });
    }

    const children = members.filter(person =>
        String(person.fid || '') === String(member.id) || String(person.mid || '') === String(member.id)
    ).map(person => ({ person, year: timelineYear(person.birth_date) }))
        .filter(item => item.year != null && inLife(item.year))
        .sort((a, b) => a.year - b.year || String(a.person.full_name || '').localeCompare(String(b.person.full_name || ''), 'vi'));

    children.forEach((item, index) => events.push({
        key: 'derived:child:' + item.person.id,
        year: item.year,
        title: index === 0 ? 'Con đầu lòng chào đời' : 'Con chào đời',
        body: item.person.full_name || ('ID ' + item.person.id),
        derived: true,
        sort_order: 100 + index
    }));

    for (const [field, title] of [['fid', 'Cha mất'], ['mid', 'Mẹ mất']]) {
        const parent = members.find(person => String(person.id) === String(member[field] || ''));
        const year = parent ? timelineYear(parent.death_date) : null;
        if (parent && year != null && inLife(year)) {
            events.push({ key: 'derived:parent:' + parent.id, year, title, body: parent.full_name || '', derived: true, sort_order: 200 });
        }
    }

    if (deathYear != null) {
        const age = birthYear != null && deathYear >= birthYear ? 'Thọ ' + (deathYear - birthYear) + ' tuổi' : '';
        events.push({ key: 'derived:death', year: deathYear, title: 'Mất', body: age, derived: true, sort_order: 999 });
    }

    const biography = String(member.biography || '');
    biography.split(/\\r?\\n/).forEach((line, index) => {
        const match = /^[-•]\\s+Năm\\s+([^:()]*?)\\s*\\((\\d{3,4})\\)[^:]*:\\s*(.+)$/.exec(line.trim());
        if (!match) return;
        const year = Number(match[2]);
        if (!Number.isInteger(year) || !inLife(year)) return;
        events.push({
            key: 'derived:biography:' + index,
            year,
            title: match[1] ? 'Sự kiện (' + match[1] + ')' : 'Sự kiện trong tiểu sử',
            body: match[3],
            derived: true,
            sort_order: 300 + index
        });
    });

    return events.sort((a, b) => a.year - b.year || a.sort_order - b.sort_order);
}

module.exports = { timelineYear, buildDerivedLifeEvents };
