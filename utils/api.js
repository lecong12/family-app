const Member = require('../models/Member');
const { lunarToSolar } = require('../public/js/vietnamese-lunar-calendar');

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

const cleanGedcomValue = (value) => {
    if (value === null || value === undefined) return '';
    return String(value)
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/@/g, '@@');
};

const formatGedcomDate = (value) => {
    if (value === null || value === undefined) return '';
    const text = String(value).replace(/\s+/g, ' ').trim();
    if (/^\d{4}$/.test(text)) return text;

    const isoDate = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
    const localDate = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
    const match = isoDate
        ? { year: Number(isoDate[1]), month: Number(isoDate[2]), day: Number(isoDate[3]) }
        : localDate
            ? { year: Number(localDate[3]), month: Number(localDate[2]), day: Number(localDate[1]) }
            : null;
    if (!match) return text;

    const { year, month, day } = match;
    const isLeapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const daysInMonth = [31, isLeapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    if (month < 1 || month > 12 || day < 1 || day > daysInMonth[month - 1]) {
        return text;
    }

    return `${day} ${MONTHS[month - 1]} ${year}`;
};

const formatGedcomLunarDate = (value, isLeapMonth = false) => {
    const text = String(value ?? '').trim();
    const isoDate = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
    const localDate = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(text);
    const match = isoDate
        ? { year: Number(isoDate[1]), month: Number(isoDate[2]), day: Number(isoDate[3]) }
        : localDate
            ? { year: Number(localDate[3]), month: Number(localDate[2]), day: Number(localDate[1]) }
            : null;
    if (!match) return '';

    const solarDate = lunarToSolar(match.day, match.month, match.year, Boolean(isLeapMonth));
    if (!solarDate) return '';
    return `${solarDate.day} ${MONTHS[solarDate.month - 1]} ${solarDate.year}`;
};

const appendText = (lines, level, tag, value) => {
    const text = cleanGedcomValue(value);
    if (!text) return;

    let prefix = `${level} ${tag} `;
    let maxBytes = 255 - Buffer.byteLength(prefix, 'utf8');
    let chunk = '';

    for (const character of text) {
        if (Buffer.byteLength(chunk + character, 'utf8') > maxBytes) {
            lines.push(prefix + chunk);
            prefix = `${level + 1} CONC `;
            maxBytes = 255 - Buffer.byteLength(prefix, 'utf8');
            chunk = '';
        }
        chunk += character;
    }

    lines.push(prefix + chunk);
};

const appendOptionalText = (lines, tag, value) => {
    if (value !== undefined && value !== null && value !== '') {
        appendText(lines, 1, tag, value);
    }
};

const getSex = (gender) => {
    const value = String(gender || '').trim().toLowerCase();
    if (['nữ', 'nu', 'female', 'f'].includes(value)) return 'F';
    if (['nam', 'male', 'm'].includes(value)) return 'M';
    return 'U';
};

const isAlive = (value) => {
    if (value === undefined || value === null || value === '') return true;
    return ![false, 0, '0', 'false', 'no'].includes(
        typeof value === 'string' ? value.trim().toLowerCase() : value
    );
};

const generateGedcom = (members) => {
    const people = [];
    const personById = new Map();
    const xrefById = new Map();

    for (const member of members || []) {
        if (!member || member.id === undefined || member.id === null) continue;
        const id = String(member.id).trim();
        if (!id || personById.has(id)) continue;

        const person = {
            source: member,
            id,
            xref: `I${people.length + 1}`,
            sex: getSex(member.gender),
            name: member.full_name || 'Unknown',
            alive: isAlive(member.is_live)
        };
        people.push(person);
        personById.set(id, person);
        xrefById.set(id, person.xref);
    }

    const families = [];
    const familyByParents = new Map();
    const familiesByPerson = new Map();
    const familyForChild = new Map();

    const ensureFamily = (husbandId, wifeId) => {
        if (husbandId && husbandId === wifeId) wifeId = null;
        const key = JSON.stringify([husbandId, wifeId].filter(Boolean).sort());
        let family = familyByParents.get(key);
        if (!family) {
            family = {
                xref: `F${families.length + 1}`,
                husbandId: husbandId || null,
                wifeId: wifeId || null,
                children: new Set()
            };
            families.push(family);
            familyByParents.set(key, family);
        }

        for (const personId of [family.husbandId, family.wifeId]) {
            if (!personId) continue;
            if (!familiesByPerson.has(personId)) familiesByPerson.set(personId, new Set());
            familiesByPerson.get(personId).add(family.xref);
        }
        return family;
    };

    for (const person of people) {
        const partner = personById.get(String(person.source.pid || '').trim());
        if (partner && partner.id !== person.id) {
            let husbandId;
            let wifeId;

            if (person.sex === 'F' && partner.sex !== 'F') {
                husbandId = partner.id;
                wifeId = person.id;
            } else if (partner.sex === 'F' && person.sex !== 'F') {
                husbandId = person.id;
                wifeId = partner.id;
            } else if (Number(person.xref.slice(1)) < Number(partner.xref.slice(1))) {
                husbandId = person.id;
                wifeId = partner.id;
            } else {
                husbandId = partner.id;
                wifeId = person.id;
            }

            ensureFamily(husbandId, wifeId);
        }

        const fatherId = xrefById.has(String(person.source.fid || '').trim())
            ? String(person.source.fid).trim()
            : null;
        const motherId = xrefById.has(String(person.source.mid || '').trim())
            ? String(person.source.mid).trim()
            : null;
        if (fatherId || motherId) {
            const family = ensureFamily(fatherId, motherId);
            family.children.add(person.id);
            familyForChild.set(person.id, family.xref);
        }
    }

    const lines = [
        '0 HEAD',
        '1 SOUR Family Tree Pro',
        '2 VERS 1.0',
        '1 GEDC',
        '2 VERS 5.5.1',
        '2 FORM LINEAGE-LINKED',
        '1 CHAR UTF-8',
        '1 SUBM @SUBM@',
        '0 @SUBM@ SUBM'
    ];
    appendText(lines, 1, 'NAME', 'Gia Phả Lê Công App');

    for (const person of people) {
        lines.push(`0 @${person.xref}@ INDI`);
        appendText(lines, 1, 'NAME', person.name);
        lines.push(`1 SEX ${person.sex}`);

        const birthCalendar = String(person.source.birth_calendar || 'solar').toLowerCase();
        const deathCalendar = String(person.source.death_calendar || 'lunar').toLowerCase();
        const birthRaw = String(person.source.birth_date || (person.source.birth_lunar_year && person.source.birth_lunar_month && person.source.birth_lunar_day
            ? `${person.source.birth_lunar_day}/${person.source.birth_lunar_month}/${person.source.birth_lunar_year}` : '')).trim();
        const deathRaw = String(person.source.death_date || (person.source.death_lunar_year && person.source.death_lunar_month && person.source.death_lunar_day
            ? `${person.source.death_lunar_day}/${person.source.death_lunar_month}/${person.source.death_lunar_year}` : '')).trim();
        const birthDate = birthCalendar === 'lunar'
            ? formatGedcomLunarDate(birthRaw, person.source.birth_lunar_is_leap)
            : formatGedcomDate(birthRaw);
        if (birthDate) {
            lines.push('1 BIRT');
            appendText(lines, 2, 'DATE', birthDate);
        }
        appendOptionalText(lines, '_BIRTH_CAL', birthCalendar);
        if (birthCalendar === 'lunar') appendOptionalText(lines, '_BIRTH_LUNAR', birthRaw);
        appendOptionalText(lines, '_BIRTH_LUNAR_YEAR', person.source.birth_lunar_year);
        appendOptionalText(lines, '_BIRTH_LUNAR_MONTH', person.source.birth_lunar_month);
        appendOptionalText(lines, '_BIRTH_LUNAR_DAY', person.source.birth_lunar_day);
        if (person.source.birth_lunar_is_leap) appendOptionalText(lines, '_BIRTH_LUNAR_LEAP', 'Y');

        const deathDate = deathCalendar === 'lunar'
            ? formatGedcomLunarDate(deathRaw, person.source.death_lunar_is_leap)
            : formatGedcomDate(deathRaw);
        if (deathDate) {
            lines.push('1 DEAT');
            appendText(lines, 2, 'DATE', deathDate);
        } else if (!person.alive || deathRaw) {
            lines.push('1 DEAT Y');
        }
        appendOptionalText(lines, '_DEATH_CAL', deathCalendar);
        if (deathCalendar === 'lunar') appendOptionalText(lines, '_DEATH_LUNAR', deathRaw);
        appendOptionalText(lines, '_DEATH_LUNAR_YEAR', person.source.death_lunar_year);
        appendOptionalText(lines, '_DEATH_LUNAR_MONTH', person.source.death_lunar_month);
        appendOptionalText(lines, '_DEATH_LUNAR_DAY', person.source.death_lunar_day);
        if (person.source.death_lunar_is_leap) appendOptionalText(lines, '_DEATH_LUNAR_LEAP', 'Y');
        appendOptionalText(lines, '_DEATH_ANNIV_LUNAR_MONTH', person.source.death_anniv_lunar_month);
        appendOptionalText(lines, '_DEATH_ANNIV_LUNAR_DAY', person.source.death_anniv_lunar_day);
        if (person.source.death_anniv_lunar_is_leap) appendOptionalText(lines, '_DEATH_ANNIV_LUNAR_LEAP', 'Y');

        appendOptionalText(lines, '_ID', person.id);
        appendOptionalText(lines, '_FID', person.source.fid);
        appendOptionalText(lines, '_MID', person.source.mid);
        appendOptionalText(lines, '_PID', person.source.pid);
        appendOptionalText(lines, '_IS_LIVE', person.alive ? '1' : '0');
        appendOptionalText(lines, '_OTHER_NAMES', person.source.other_names);
        if (person.source.other_names) {
            for (const alias of String(person.source.other_names).split(/[;,|]/).map(v => v.trim()).filter(Boolean)) {
                appendText(lines, 1, 'NAME', alias);
                lines.push('2 TYPE aka');
            }
        }
        appendOptionalText(lines, '_BRANCH', person.source.branch);
        appendOptionalText(lines, '_GENERATION', person.source.generation);
        appendOptionalText(lines, '_ORDER', person.source.order);
        appendOptionalText(lines, '_SHEET_SOURCE', person.source.sheet_source);
        appendOptionalText(lines, '_PHONE', person.source.phone);
        appendOptionalText(lines, '_ADDRESS', person.source.address);
        appendOptionalText(lines, '_JOB', person.source.job);
        appendOptionalText(lines, '_BIOGRAPHY', person.source.biography);
        appendOptionalText(lines, '_NOTE', person.source.note);

        appendOptionalText(lines, 'PHON', person.source.phone);
        if (person.source.address) {
            lines.push('1 RESI');
            appendText(lines, 2, 'ADDR', person.source.address);
            if (Number.isFinite(Number(person.source.latitude)) && Number.isFinite(Number(person.source.longitude)) &&
                person.source.latitude !== null && person.source.longitude !== null &&
                person.source.latitude !== '' && person.source.longitude !== '') {
                const lat = Number(person.source.latitude);
                const lon = Number(person.source.longitude);
                lines.push('2 MAP');
                lines.push(`3 LATI ${lat < 0 ? 'S' : 'N'}${Math.abs(lat).toFixed(6)}`);
                lines.push(`3 LONG ${lon < 0 ? 'W' : 'E'}${Math.abs(lon).toFixed(6)}`);
            }
        } else if (Number.isFinite(Number(person.source.latitude)) && Number.isFinite(Number(person.source.longitude)) &&
            person.source.latitude !== null && person.source.longitude !== null &&
            person.source.latitude !== '' && person.source.longitude !== '') {
            lines.push('1 RESI');
            lines.push('2 MAP');
            const lat = Number(person.source.latitude);
            const lon = Number(person.source.longitude);
            lines.push(`3 LATI ${lat < 0 ? 'S' : 'N'}${Math.abs(lat).toFixed(6)}`);
            lines.push(`3 LONG ${lon < 0 ? 'W' : 'E'}${Math.abs(lon).toFixed(6)}`);
        }
        appendOptionalText(lines, '_GPS_PROVINCE', person.source.gps_province);
        appendOptionalText(lines, '_GPS_PROVINCE_CODE', person.source.gps_province_code);
        appendOptionalText(lines, '_GPS_WARD', person.source.gps_ward);
        appendOptionalText(lines, '_GPS_WARD_CODE', person.source.gps_ward_code);
        appendOptionalText(lines, '_GPS_HAMLET', person.source.gps_hamlet);
        appendOptionalText(lines, '_GPS_PRECISION', person.source.gps_precision);
        appendOptionalText(lines, 'OCCU', person.source.job);
        appendOptionalText(lines, 'NOTE', person.source.note);
        appendOptionalText(lines, 'NOTE', person.source.biography);
        const image = cleanGedcomValue(person.source.image);
        if (image) {
            lines.push('1 OBJE');
            appendText(lines, 2, 'FILE', image);
        }

        const parentFamily = familyForChild.get(person.id);
        if (parentFamily) lines.push(`1 FAMC @${parentFamily}@`);
        for (const familyXref of familiesByPerson.get(person.id) || []) {
            lines.push(`1 FAMS @${familyXref}@`);
        }
    }

    for (const family of families) {
        lines.push(`0 @${family.xref}@ FAM`);
        if (family.husbandId) lines.push(`1 HUSB @${xrefById.get(family.husbandId)}@`);
        if (family.wifeId) lines.push(`1 WIFE @${xrefById.get(family.wifeId)}@`);
        for (const childId of family.children) {
            lines.push(`1 CHIL @${xrefById.get(childId)}@`);
        }
    }

    lines.push('0 TRLR');
    return `${lines.join('\r\n')}\r\n`;
};

const exportToGEDCOM = async (req, res) => {
    try {
        const members = await Member.find().lean();
        const seenIds = new Set();
        for (const member of members) {
            const id = String(member?.id ?? '').trim();
            if (!id) {
                return res.status(422).json({ message: 'Không thể xuất GEDCOM: có thành viên chưa có mã ID.' });
            }
            if (seenIds.has(id)) {
                return res.status(422).json({ message: `Không thể xuất GEDCOM: mã ID "${id}" bị trùng.` });
            }
            seenIds.add(id);
        }
        const gedcom = generateGedcom(members);
        const date = new Date().toISOString().slice(0, 10);

        res.set('Content-Type', 'text/plain; charset=utf-8');
        res.set('Content-Disposition', `attachment; filename="GiaPha_LeCong_${date}.ged"`);
        res.send(gedcom);
    } catch (error) {
        console.error('Lỗi khi xuất GEDCOM:', error);
        res.status(500).json({ message: 'Lỗi server khi xuất file GEDCOM.' });
    }
};

module.exports = { exportToGEDCOM, generateGedcom };
