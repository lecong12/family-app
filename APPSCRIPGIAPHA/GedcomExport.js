const GEDCOM_V3_CONFIG = Object.freeze({
  clanName: 'Họ Lê Công',
  clanNote: 'Thôn Linh An, xã Nam Cửa Việt, tỉnh Quảng Trị',
  fileName: 'GiaPha_Ho_Le_Cong_5.5.1.ged'
});

function exportGedcom551_V3() {
  const dataRows = readSheetObjects_(GP_CONFIG.DATA).rows;
  const spouseRows = readSheetObjects_(GP_CONFIG.DDATA).rows;
  const people = [];
  const personByKey = new Map();

  dataRows.forEach(function(row) { gedcomV3AddPerson_(row, 'D', people, personByKey); });
  spouseRows.forEach(function(row) { gedcomV3AddPerson_(row, 'S', people, personByKey); });
  if (!people.length) throw new Error('Không có dữ liệu cá nhân hợp lệ để xuất GEDCOM.');

  const families = new Map();
  function getFamily(husbandKey, wifeKey) {
    const husband = husbandKey || '', wife = wifeKey || '';
    const key = husband + '|' + wife;
    if (!families.has(key)) families.set(key, {key: key, husband: husband, wife: wife, children: []});
    return families.get(key);
  }

  spouseRows.forEach(function(row) {
    const spouseId = gedcomV3NormId_(row.id), partnerId = gedcomV3NormId_(row.pid);
    if (!spouseId || !partnerId) return;
    const partner = personByKey.get('D:' + partnerId);
    const spouse = personByKey.get('S:' + spouseId);
    if (!partner || !spouse) return;
    const roles = gedcomV3FamilyRoles_(partner, spouse);
    getFamily(roles.husband, roles.wife);
  });

  dataRows.forEach(function(row) {
    const childId = gedcomV3NormId_(row.id);
    if (!childId) return;

    const fatherId = gedcomV3NormId_(row.fid);
    const motherId = gedcomV3NormId_(row.mid);
    const father = fatherId ? personByKey.get('D:' + fatherId) : null;
    // dData is preferred for mothers, but some sheets store both parents in Data.
    const mother = motherId
      ? personByKey.get('S:' + motherId) || personByKey.get('D:' + motherId)
      : null;
    if (!father && !mother) return;

    const roles = gedcomV3FamilyRoles_(father, mother);
    const family = getFamily(roles.husband, roles.wife);
    const childKey = 'D:' + childId;
    if (!family.children.includes(childKey)) family.children.push(childKey);
  });

  people.forEach(function(person, index) { person.gid = '@I' + (index + 1) + '@'; });
  const familyList = Array.from(families.values());
  familyList.forEach(function(family, index) { family.gid = '@F' + (index + 1) + '@'; });

  people.forEach(function(person) { person.fams = []; person.famc = []; });
  familyList.forEach(function(family) {
    [family.husband, family.wife].filter(Boolean).forEach(function(key) {
      const person = personByKey.get(key);
      if (person && !person.fams.includes(family.gid)) person.fams.push(family.gid);
    });
    family.children.forEach(function(key) {
      const person = personByKey.get(key);
      if (person && !person.famc.includes(family.gid)) person.famc.push(family.gid);
    });
  });

  const lines = [
    '0 HEAD',
    '1 SOUR Gia-pha',
    '2 VERS 1.0',
    '2 NAME Google Apps Script GEDCOM Export',
    '1 GEDC',
    '2 VERS 5.5.1',
    '2 FORM LINEAGE-LINKED',
    '1 CHAR UTF-8',
    '1 DATE ' + gedcomV3Today_(),
    '1 _CLAN',
    '2 NAME ' + gedcomV3Clean_(GEDCOM_V3_CONFIG.clanName),
    '2 NOTE ' + gedcomV3Clean_(GEDCOM_V3_CONFIG.clanNote)
  ];

  people.forEach(function(person) {
    lines.push('0 ' + person.gid + ' INDI');
    lines.push('1 NAME ' + gedcomV3Name_(person.name));
    if (person.sex) lines.push('1 SEX ' + person.sex);

    const birth = gedcomV3Date_(person.birth_date);
    if (birth) lines.push('1 BIRT', '2 DATE ' + birth);

    const death = gedcomV3Date_(person.death_date);
    if (gedcomV3IsDeceased_(person.is_live) || death) {
      lines.push('1 DEAT');
      if (death) lines.push('2 DATE ' + death);
    }

    if (gedcomV3NotBlank_(person.generation)) lines.push('1 _GEN ' + gedcomV3Clean_(person.generation));
    if (gedcomV3NotBlank_(person.branch)) lines.push('1 _BRANCH ' + gedcomV3Clean_(person.branch));
    if (gedcomV3NotBlank_(person.phone)) lines.push('1 _PHONE ' + gedcomV3Clean_(person.phone));
    if (gedcomV3NotBlank_(person.address)) lines.push('1 ADDR ' + gedcomV3Clean_(person.address));
    if (gedcomV3NotBlank_(person.job)) lines.push('1 OCCU ' + gedcomV3Clean_(person.job));
    if (gedcomV3NotBlank_(person.image)) lines.push('1 _IMAGE ' + gedcomV3Clean_(person.image));
    if (gedcomV3NotBlank_(person.biography)) lines.push('1 _BIO ' + gedcomV3Clean_(person.biography));
    if (gedcomV3NotBlank_(person.note)) lines.push('1 NOTE ' + gedcomV3Clean_(person.note));
    person.famc.forEach(function(id) { lines.push('1 FAMC ' + id); });
    person.fams.forEach(function(id) { lines.push('1 FAMS ' + id); });
  });

  familyList.forEach(function(family) {
    lines.push('0 ' + family.gid + ' FAM');
    if (family.husband) lines.push('1 HUSB ' + personByKey.get(family.husband).gid);
    if (family.wife) lines.push('1 WIFE ' + personByKey.get(family.wife).gid);
    family.children.forEach(function(key) {
      const child = personByKey.get(key);
      if (child) lines.push('1 CHIL ' + child.gid);
    });
  });
  lines.push('0 TRLR');

  createExportFile_(GEDCOM_V3_CONFIG.fileName, lines.join('\r\n'), MimeType.PLAIN_TEXT);
  SpreadsheetApp.getActiveSpreadsheet().toast(
    'Đã xuất ' + people.length + ' cá nhân và ' + familyList.length + ' gia đình.'
  );
}

function gedcomV3AddPerson_(row, prefix, people, personByKey) {
  const id = gedcomV3NormId_(row.id);
  const name = String(row.full_name || '').trim();
  if (!id || !name) return;
  const key = prefix + ':' + id;
  if (personByKey.has(key)) throw new Error('Trùng ID ' + id + ' trong sheet ' + (prefix === 'D' ? 'Data' : 'dData') + '.');

  const person = {
    key: key,
    name: name,
    sex: gedcomV3Gender_(row.gender),
    birth_date: row.birth_date,
    death_date: row.death_date,
    is_live: row.is_live,
    generation: row.generation,
    branch: row.branch,
    phone: row.phone,
    address: row.address,
    job: row.job,
    note: row.note,
    image: row.image,
    biography: row.biography,
    fams: [],
    famc: []
  };
  people.push(person);
  personByKey.set(key, person);
}

function gedcomV3FamilyRoles_(personA, personB) {
  const aKey = personA ? personA.key : '', bKey = personB ? personB.key : '';
  const aSex = personA ? personA.sex : '', bSex = personB ? personB.sex : '';
  if (aSex === 'F' && bSex === 'M') return {husband: bKey, wife: aKey};
  if (aSex === 'M' && bSex === 'F') return {husband: aKey, wife: bKey};
  if (aSex === 'F' && !bSex) return {husband: bKey, wife: aKey};
  if (bSex === 'F' && !aSex) return {husband: aKey, wife: bKey};
  return {husband: aKey, wife: bKey};
}

function gedcomV3NormId_(value) {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value === 'number') return String(Math.trunc(value));
  const text = String(value).trim();
  if (!text) return '';
  const number = Number(text);
  return Number.isFinite(number) ? String(Math.trunc(number)) : text;
}

function gedcomV3NotBlank_(value) {
  return value !== null && value !== undefined && String(value).trim() !== '';
}

function gedcomV3Gender_(value) {
  const gender = String(value || '').trim().toLowerCase();
  if (['nam', 'm', 'male'].includes(gender)) return 'M';
  if (['nữ', 'nu', 'f', 'female'].includes(gender)) return 'F';
  return '';
}

function gedcomV3IsDeceased_(value) {
  if (value === 0 || value === false) return true;
  return ['0', 'false', 'đã mất', 'da mat', 'deceased']
    .includes(String(value || '').trim().toLowerCase());
}

function gedcomV3Name_(fullName) {
  const name = gedcomV3Clean_(fullName).replace(/\//g, '\\/').replace(/\s+/g, ' ').trim();
  if (!name) return 'Unknown';
  const parts = name.split(' ');
  if (parts.length === 1) return '/' + parts[0] + '/';
  const surname = parts.shift();
  return '/' + surname + '/ ' + parts.join(' ');
}

function gedcomV3Date_(value) {
  if (value === null || value === undefined || value === '') return '';
  if (value instanceof Date && !isNaN(value.getTime())) {
    return Utilities.formatDate(value, Session.getScriptTimeZone(), 'dd MMM yyyy').toUpperCase();
  }
  const text = String(value).trim();
  if (!text || text === '0' || text === '0.0') return '';
  let match = text.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);
  if (match) {
    const months = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
    const day = Number(match[1]), month = Number(match[2]), year = Number(match[3]);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day) {
      return day + ' ' + months[month - 1] + ' ' + year;
    }
  }
  match = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (match) {
    const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day) {
      const months = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
      return day + ' ' + months[month - 1] + ' ' + year;
    }
  }
  match = text.match(/^(\d{4})$/);
  return match ? match[1] : '';
}

function gedcomV3Today_() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'd MMM yyyy').toUpperCase();
}

function gedcomV3Clean_(value) {
  return String(value === null || value === undefined ? '' : value)
    .replace(/[\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/[<>]/g, '')
    .replace(/@/g, '@@')
    .trim();
}
