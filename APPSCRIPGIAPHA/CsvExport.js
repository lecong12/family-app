const CSV_V3_COLUMNS = Object.freeze([
  'id', 'full_name', 'gender', 'father_id', 'mother_id', 'spouse_ids',
  'birth_date', 'death_date', 'is_live', 'branch', 'generation', 'order',
  'phone', 'address', 'job', 'note', 'image', 'biography'
]);

function exportCsvV3() {
  const dataRows = readSheetObjects_(GP_CONFIG.DATA).rows;
  const spouseRows = readSheetObjects_(GP_CONFIG.DDATA).rows;
  const people = new Map();

  dataRows.forEach(function(row) {
    const id = csvV3Id_(row.id);
    if (!id) return;
    csvV3AddPerson_(people, id, row, 'Data');
    const person = people.get(id);
    person.father_id = csvV3Id_(row.fid);
    person.mother_id = csvV3Id_(row.mid);
  });

  spouseRows.forEach(function(row) {
    const id = csvV3Id_(row.id);
    if (!id) return;
    csvV3AddPerson_(people, id, row, 'dData');
  });

  spouseRows.forEach(function(row) {
    const spouseId = csvV3Id_(row.id), partnerId = csvV3Id_(row.pid);
    if (!spouseId || !partnerId || spouseId === partnerId) return;
    const spouse = people.get(spouseId), partner = people.get(partnerId);
    if (!spouse || !partner) return;
    spouse.spouse_ids.add(partnerId);
    partner.spouse_ids.add(spouseId);
  });

  people.forEach(function(person) {
    if (!people.has(person.father_id)) person.father_id = '';
    if (!people.has(person.mother_id)) person.mother_id = '';
  });

  const ids = Array.from(people.keys()).sort(csvV3CompareIds_);
  if (!ids.length) throw new Error('Không có dữ liệu cá nhân hợp lệ để xuất CSV.');
  const rows = [CSV_V3_COLUMNS];
  ids.forEach(function(id) {
    const person = people.get(id);
    rows.push([
      person.id,
      person.full_name,
      person.gender === 'M' ? 'Nam' : person.gender === 'F' ? 'Nữ' : '',
      person.father_id,
      person.mother_id,
      Array.from(person.spouse_ids).sort(csvV3CompareIds_).join('|'),
      csvV3Value_(person.birth_date),
      csvV3Value_(person.death_date),
      csvV3Live_(person.is_live),
      csvV3Value_(person.branch),
      csvV3Value_(person.generation),
      csvV3Value_(person.order),
      csvV3Value_(person.phone),
      csvV3Value_(person.address),
      csvV3Value_(person.job),
      csvV3Value_(person.note),
      csvV3Value_(person.image),
      csvV3Value_(person.biography)
    ]);
  });

  const filename = 'GiaPha_Ho_Le_Cong_V3.csv';
  createExportFile_(filename, rowsToCsv_(rows), MimeType.CSV);
  SpreadsheetApp.getActiveSpreadsheet().toast('Đã xuất CSV V3 gồm ' + ids.length + ' cá nhân.');
}

function csvV3AddPerson_(people, id, row, sheetName) {
  if (people.has(id)) {
    const previous = people.get(id).source;
    const location = previous === sheetName
      ? 'trùng trong sheet ' + sheetName
      : 'bị trùng giữa ' + previous + ' và ' + sheetName;
    throw new Error('ID ' + id + ' ' + location + '; không thể xuất CSV V3 an toàn.');
  }
  people.set(id, {
    id: id,
    full_name: row.full_name == null ? '' : String(row.full_name).trim(),
    gender: normalizeGender_(row.gender),
    father_id: '',
    mother_id: '',
    spouse_ids: new Set(),
    birth_date: row.birth_date,
    death_date: row.death_date,
    is_live: row.is_live,
    branch: row.branch,
    generation: row.generation,
    order: row.order,
    phone: row.phone,
    address: row.address,
    job: row.job,
    note: row.note,
    image: row.image,
    biography: row.biography,
    source: sheetName
  });
}

function csvV3Id_(value) {
  return cleanId(value);
}

function csvV3CompareIds_(a, b) {
  const aNumber = Number(a), bNumber = Number(b);
  if (Number.isFinite(aNumber) && Number.isFinite(bNumber)) return aNumber - bNumber;
  return String(a).localeCompare(String(b));
}

function csvV3Value_(value) {
  if (value instanceof Date && !isNaN(value.getTime())) {
    return Utilities.formatDate(value, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  return value == null ? '' : String(value).trim();
}

function csvV3Live_(value) {
  if (value === true || value === 1) return 1;
  if (value === false || value === 0) return 0;
  const normalized = String(value == null ? '' : value).trim().toLowerCase();
  if (!normalized) return '';
  if (['1', 'true', 'alive', 'còn sống', 'con song', 'yes', 'y'].includes(normalized)) return 1;
  if (['0', 'false', 'deceased', 'đã mất', 'da mat', 'no', 'n'].includes(normalized)) return 0;
  return String(value).trim();
}
