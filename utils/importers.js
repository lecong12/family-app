﻿const fs = require('fs');
const csv = require('csv-parser');
const xlsx = require('xlsx');
const Member = require('../models/Member');
const MemberTombstone = require('../models/MemberTombstone');
const { localSyncStamp, localImageStamp } = require('./member-sync');
const { normalizeImagePath } = require('./image-path');

// Hàm hỗ trợ lấy dữ liệu từ nhiều tên cột khác nhau (Tiếng Anh/Tiếng Việt)
const getCol = (row, keys, defaultVal = null) => {
    const rowKeys = Object.keys(row);
    for (const key of keys) {
        // So sánh không phân biệt hoa thường và khoảng trắng thừa
        const match = rowKeys.find(k => k.trim().toLowerCase() === key.toLowerCase());
        if (match && row[match] !== undefined && row[match] !== null && String(row[match]).trim() !== '') {
            return String(row[match]).trim(); // Chuyển sang chuỗi để tránh lỗi với ID dạng số
        }
    }
    return defaultVal;
};

// Hàm lưu thành viên (dùng chung cho cả CSV và Excel)
const saveMember = async (row) => {
    // Xử lý giới tính: Các biến thể của "Nữ" sẽ là "Nữ", còn lại mặc định là "Nam"
    const val = getCol(row, ['gender', 'sex', 'giới tính', 'phái', 'gioi tinh']);
    let gender;
    const s = (val || '').trim().toLowerCase();

    if (s === 'nữ' || ['nu', 'female', 'f', 'gái', 'bà', 'mẹ'].some(k => s.includes(k))) {
        gender = 'Nữ';
    } else {
        gender = 'Nam'; // Mặc định là 'Nam' cho các trường hợp còn lại (nam, male, trống...)
    }
    
    const memberData = {
        id: getCol(row, ['id', 'mã', 'ma', 'code', 'stt', 'mã thành viên']) || 'M' + Date.now() + Math.random().toString(36).substr(2, 5),
        full_name: getCol(row, ['full_name', 'name', 'họ tên', 'tên', 'hoten', 'họ và tên', 'fullname'], 'Unknown'),
        gender: gender,
        fid: getCol(row, ['fid', 'father_id', 'id cha', 'cha', 'ma cha', 'mã cha', 'father', 'bố', 'id bố', 'mã bố', 'bo'], null),
        mid: getCol(row, ['mid', 'mother_id', 'id mẹ', 'mẹ', 'ma me', 'mã mẹ', 'ma mẹ', 'mother'], null),
        pid: getCol(row, ['pid', 'partner_id', 'id vợ/chồng', 'vợ/chồng', 'vợ chồng', 'ma vo chong', 'mã vợ chồng', 'partner', 'spouse'], null),
        generation: parseInt(getCol(row, ['generation', 'gen', 'đời', 'thế hệ'], 1)) || 1,
        order: parseInt(getCol(row, ['order', 'stt', 'thứ tự'], 1)) || 1,
        branch: getCol(row, ['branch', 'nhánh', 'chi'], 'Gốc'),
        birth_date: getCol(row, ['birth_date', 'birth', 'ngày sinh', 'ngay sinh', 'dob'], ''),
        death_date: getCol(row, ['death_date', 'death', 'ngày mất', 'ngay mat', 'dod'], ''),
        is_live: getCol(row, ['is_live', 'is_alive', 'alive', 'còn sống', 'con song'], '1') !== '0',
        address: getCol(row, ['address', 'adress', 'địa chỉ', 'dia chi'], ''),
        phone: getCol(row, ['phone', 'mobile', 'sđt', 'số điện thoại', 'tel'], ''),
        job: getCol(row, ['job', 'nghề nghiệp', 'nghe nghiep', 'công việc'], ''),
        biography: getCol(row, ['biography', 'life_story', 'lifestory', 'tiểu sử', 'tiểusử', 'tieusu', 'tiểu sử cuộc đời', 'tiểusửcuộcđời', 'tieusucuocdoi'], ''),
        note: getCol(row, ['note', 'ghi chú', 'ghi chu', 'notes'], ''),
        image: getCol(row, ['image', 'photo', 'avatar', 'ảnh', 'anh', 'hình', 'hinh', 'url'], '')
    };
    if (memberData.full_name !== 'Unknown') {
        const stamp = localSyncStamp();
        Object.assign(memberData, stamp);
        // Chỉ đóng mốc riêng của ảnh khi ảnh thật sự đổi (hoặc người mới
        // có ảnh); import lại cùng ảnh giữ nguyên mốc cũ.
        const existing = await Member.findOne({ id: memberData.id })
            .select('image').lean();
        const imageChanged = !existing
            ? Boolean(normalizeImagePath(memberData.image))
            : normalizeImagePath(memberData.image)
                !== normalizeImagePath(existing.image);
        if (imageChanged) {
            Object.assign(memberData, localImageStamp(stamp.sync_updated_at));
        }
        await Member.findOneAndUpdate({ id: memberData.id }, memberData, { upsert: true, new: true });
        await MemberTombstone.deleteOne({ id: String(memberData.id) });
        return 1;
    }
    return 0;
};

const importCSV = (filePath) => {
    return new Promise((resolve, reject) => {
        const results = [];
        fs.createReadStream(filePath)
            .pipe(csv())
            .on('data', (data) => results.push(data))
            .on('end', async () => {
                try {
                    let total = 0;
                    let orphans = 0;
                    for (const row of results) {
                        const savedCount = await saveMember(row);
                        if (savedCount > 0) {
                            total++;
                            // Kiểm tra xem thành viên này có bị "mồ côi" không
                            const generation = parseInt(getCol(row, ['generation', 'gen', 'đời', 'thế hệ'], 1)) || 1;
                            const fid = getCol(row, ['fid', 'father_id', 'id cha', 'cha', 'ma cha', 'mã cha', 'father', 'bố', 'id bố', 'mã bố', 'bo'], null);
                            const mid = getCol(row, ['mid', 'mother_id', 'id mẹ', 'mẹ', 'ma me', 'mã mẹ', 'ma mẹ', 'mother'], null);

                            // Một thành viên được coi là "mồ côi" nếu thuộc đời > 1 nhưng không có thông tin cha hoặc mẹ trong file
                            if (generation > 1 && !fid && !mid) {
                                orphans++;
                            }
                        }
                    }
                    // Trả về một object chứa nhiều thông tin hơn là chỉ một con số
                    resolve({ total, orphans });
                } catch (err) { reject(err); }
            })
            .on('error', reject);
    });
};

const importExcel = async (filePath) => {
    try {
        const workbook = xlsx.readFile(filePath);
        const sheetName = workbook.SheetNames[0]; // Lấy sheet đầu tiên
        const sheet = workbook.Sheets[sheetName];
        const data = xlsx.utils.sheet_to_json(sheet);
        
        let count = 0;
        for (const row of data) {
            count += await saveMember(row);
        }
        return count;
    } catch (err) { throw err; }
};


const parseGedcomTree = content => {
    const roots = [], stack = [];
    const lines = String(content || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
    for (const raw of lines) {
        if (!raw.trim()) continue;
        const match = raw.match(/^(\d+)\s+(?:(@[^@]+@)\s+)?([A-Za-z0-9_]+)(?:\s+(.*))?$/);
        if (!match) continue;
        const level = Number(match[1]);
        const node = { level, xref: match[2] || null, tag: match[3].toUpperCase(), value: (match[4] || '').trim().replace(/@@/g, '@'), children: [] };
        while (stack.length && stack[stack.length - 1].level >= level) stack.pop();
        if (stack.length) stack[stack.length - 1].children.push(node); else roots.push(node);
        stack.push(node);
    }
    return roots;
};
const child = (node, tag) => node?.children?.find(item => item.tag === tag) || null;
const valueOf = (node, tag) => child(node, tag)?.value || '';
const truthyGedcom = value => ['1','Y','YES','TRUE'].includes(String(value || '').trim().toUpperCase());
const gedcomDateToStored = value => {
    const raw = String(value || '').trim().replace(/^(ABT|BEF|AFT|EST|CAL|BET|FROM|TO)\s+/i, '');
    const months = {JAN:'01',FEB:'02',MAR:'03',APR:'04',MAY:'05',JUN:'06',JUL:'07',AUG:'08',SEP:'09',OCT:'10',NOV:'11',DEC:'12'};
    let m = raw.match(/^(\d{1,2})\s+([A-Z]{3})\s+(\d{4})$/i);
    if (m && months[m[2].toUpperCase()]) return m[3]+'-'+months[m[2].toUpperCase()]+'-'+m[1].padStart(2,'0');
    m = raw.match(/^([A-Z]{3})\s+(\d{4})$/i);
    if (m && months[m[1].toUpperCase()]) return m[2]+'-'+months[m[1].toUpperCase()];
    return /^\d{4}$/.test(raw) ? raw : '';
};
const parseGedcom = content => {
    const records = parseGedcomTree(content);
    const individuals = records.filter(r => r.tag === 'INDI');
    const families = records.filter(r => r.tag === 'FAM');
    if (!individuals.length) throw new Error('Tệp GEDCOM không có bản ghi cá nhân (INDI).');
    const people = [], xrefToId = new Map(), seen = new Set();
    for (const record of individuals) {
        const id = valueOf(record, '_ID') || ('GEDCOM_' + String(record.xref || '').replace(/^@|@$/g, ''));
        if (!id) throw new Error('Có cá nhân không có ID hoặc mã XREF hợp lệ.');
        if (seen.has(id)) throw new Error('ID "'+id+'" bị trùng trong tệp GEDCOM.');
        seen.add(id);
        const rawName = valueOf(record, 'NAME').replace(/\s*\/([^/]+)\//g, ' $1').replace(/\//g, '').trim();
        const fullName = rawName || valueOf(record, '_FULL_NAME');
        if (!fullName) throw new Error('Cá nhân "'+id+'" không có họ tên.');
        if (record.xref) xrefToId.set(record.xref, id);
        const birthRaw = valueOf(record, '_BIRTH_LUNAR'), deathRaw = valueOf(record, '_DEATH_LUNAR');
        const birthCalendar = valueOf(record, '_BIRTH_CAL') || (birthRaw ? 'lunar' : 'solar');
        const deathCalendar = valueOf(record, '_DEATH_CAL') || (deathRaw ? 'lunar' : 'solar');
        if (!['solar','lunar'].includes(birthCalendar) || !['solar','lunar'].includes(deathCalendar)) {
            throw new Error('Cá nhân "' + id + '" có kiểu lịch ngày sinh hoặc ngày mất không hợp lệ.');
        }
        const by = valueOf(record, '_BIRTH_LUNAR_YEAR'), bm = valueOf(record, '_BIRTH_LUNAR_MONTH'), bd = valueOf(record, '_BIRTH_LUNAR_DAY');
        const dy = valueOf(record, '_DEATH_LUNAR_YEAR'), dm = valueOf(record, '_DEATH_LUNAR_MONTH'), dd = valueOf(record, '_DEATH_LUNAR_DAY');
        const birthNode = child(record, 'BIRT'), deathNode = child(record, 'DEAT'), resi = child(record, 'RESI');
        const map = child(resi, 'MAP') || child(record, 'MAP');
        const coord = (v, positive, negative, max) => {
            const m = String(v || '').match(/^([NSEW])?\s*(-?\d+(?:\.\d+)?)$/i);
            if (!m) return null;
            let n = Number(m[2]);
            if (m[1]?.toUpperCase() === negative) n = -Math.abs(n);
            else if (m[1]?.toUpperCase() === positive) n = Math.abs(n);
            return Number.isFinite(n) && Math.abs(n) <= max ? n : null;
        };
        const aliases = record.children.filter(n => n.tag === 'NAME' && valueOf(n,'TYPE').toLowerCase() === 'aka')
            .map(n => n.value.replace(/\s*\/([^/]+)\//g, ' $1').replace(/\//g, '').trim()).filter(Boolean);
        const person = {
            id, full_name: fullName, gender: valueOf(record,'SEX').toUpperCase() === 'F' ? 'Nữ' : 'Nam',
            birth_date: birthCalendar === 'lunar' ? (birthRaw || (bd && bm && by ? bd+'/'+bm+'/'+by : '')) : gedcomDateToStored(valueOf(birthNode,'DATE')),
            birth_calendar: birthCalendar,
            death_date: deathCalendar === 'lunar' ? (deathRaw || (dd && dm && dy ? dd+'/'+dm+'/'+dy : '')) : gedcomDateToStored(valueOf(deathNode,'DATE')),
            death_calendar: deathCalendar,
            is_live: valueOf(record,'_IS_LIVE') !== '' ? !['0','N','FALSE'].includes(valueOf(record,'_IS_LIVE').toUpperCase()) : !deathNode,
            other_names: valueOf(record,'_OTHER_NAMES') || aliases.join('; '),
            // Hỗ trợ cả GEDCOM của Family App (_GENERATION) và Google Apps Script (_GEN).
            generation: (() => {
                const rawGeneration = valueOf(record, '_GENERATION') || valueOf(record, '_GEN');
                return rawGeneration !== '' && Number.isFinite(Number(rawGeneration)) ? Number(rawGeneration) : undefined;
            })(),
            order: Number(valueOf(record,'_ORDER')) || undefined,
            branch: valueOf(record,'_BRANCH'), sheet_source: valueOf(record,'_SHEET_SOURCE'),
            phone: valueOf(record,'_PHONE') || valueOf(record,'PHON'),
            address: valueOf(record,'_ADDRESS') || valueOf(resi,'ADDR'),
            job: valueOf(record,'_JOB') || valueOf(record,'OCCU'),
            biography: valueOf(record,'_BIOGRAPHY'), note: valueOf(record,'_NOTE') || valueOf(record,'NOTE'),
            image: valueOf(child(record,'OBJE'),'FILE'),
            latitude: coord(valueOf(map,'LATI'),'N','S',90), longitude: coord(valueOf(map,'LONG'),'E','W',180),
            gps_province: valueOf(record,'_GPS_PROVINCE'), gps_province_code: valueOf(record,'_GPS_PROVINCE_CODE'),
            gps_ward: valueOf(record,'_GPS_WARD'), gps_ward_code: valueOf(record,'_GPS_WARD_CODE'),
            gps_hamlet: valueOf(record,'_GPS_HAMLET'), gps_precision: valueOf(record,'_GPS_PRECISION'),
            birth_lunar_year: Number(by)||undefined, birth_lunar_month:Number(bm)||undefined, birth_lunar_day:Number(bd)||undefined,
            birth_lunar_is_leap:truthyGedcom(valueOf(record,'_BIRTH_LUNAR_LEAP')),
            death_lunar_year:Number(dy)||undefined, death_lunar_month:Number(dm)||undefined, death_lunar_day:Number(dd)||undefined,
            death_lunar_is_leap:truthyGedcom(valueOf(record,'_DEATH_LUNAR_LEAP')),
            death_anniv_lunar_month:Number(valueOf(record,'_DEATH_ANNIV_LUNAR_MONTH'))||undefined,
            death_anniv_lunar_day:Number(valueOf(record,'_DEATH_ANNIV_LUNAR_DAY'))||undefined,
            death_anniv_lunar_is_leap:truthyGedcom(valueOf(record,'_DEATH_ANNIV_LUNAR_LEAP')),
            _xref: record.xref
        };
        if (!['Data','dData'].includes(person.sheet_source)) delete person.sheet_source;
        if (!['ward','exact',''].includes(person.gps_precision)) person.gps_precision = '';
        for (const key of Object.keys(person)) if (person[key] === '' || person[key] === undefined || person[key] === null) delete person[key];
        people.push(person);
    }
    const byId = new Map(people.map(p => [p.id,p]));
    const resolve = ref => xrefToId.get(String(ref||'').replace(/^@|@$/g,'')) || null;
    for (const person of people) {
        const record = individuals.find(r => r.xref === person._xref);
        for (const [tag,field] of [['_FID','fid'],['_MID','mid'],['_PID','pid']]) if (valueOf(record,tag)) person[field] = valueOf(record,tag);
        delete person._xref;
    }
    for (const family of families) {
        const husband = resolve(valueOf(family,'HUSB')), wife = resolve(valueOf(family,'WIFE'));
        for (const node of family.children.filter(n => n.tag === 'CHIL')) {
            const p = byId.get(resolve(node.value));
            if (p) { if (!p.fid && husband) p.fid = husband; if (!p.mid && wife) p.mid = wife; }
        }
        if (husband && wife) {
            const h=byId.get(husband), w=byId.get(wife);
            if (h && !h.pid) h.pid=wife; if (w && !w.pid) w.pid=husband;
        }
    }
    return people;
};
const importGedcom = async (filePath, options = {}) => {
    const people = parseGedcom(fs.readFileSync(filePath,'utf8'));
    const existing = await Member.find({}, {id:1, image:1}).lean();
    const allIds = new Set(existing.map(m=>String(m.id)).concat(people.map(p=>p.id)));
    const bad = [];
    for (const p of people) for (const field of ['fid','mid','pid']) {
        if (!p[field]) continue;
        if (p[field] === p.id) throw new Error('Thành viên "'+p.id+'" tự liên kết với chính mình ('+field+').');
        if (!allIds.has(String(p[field]))) bad.push(p.id+' → '+field+': '+p[field]);
    }
    if (bad.length) throw new Error('Có '+bad.length+' liên kết không tìm thấy thành viên: '+bad.slice(0,10).join('; ')+(bad.length>10?'; ...':''));
    const existingIds = new Set(existing.map(m=>String(m.id)));
    const summary = {total:people.length,created:people.filter(p=>!existingIds.has(p.id)).length,updated:people.filter(p=>existingIds.has(p.id)).length};
    if (options.dryRun) return {...summary,dryRun:true};
    const importStamp = localSyncStamp();
    const existingImageById = new Map(existing.map(m => [String(m.id), m.image || '']));
    const ops = people.map(p => {
        const update = {...p, ...importStamp}; delete update._xref;
        // Chỉ đóng mốc ảnh khi tệp có ảnh khác ảnh đang lưu (người mới
        // có ảnh cũng đóng); không có ảnh trong tệp thì giữ ảnh/mốc cũ.
        if ('image' in p
            && normalizeImagePath(p.image)
                !== normalizeImagePath(existingImageById.get(String(p.id)) || '')) {
            Object.assign(update, localImageStamp(importStamp.sync_updated_at));
        }
        return {updateOne:{filter:{id:p.id},update:{$set:update},upsert:true,runValidators:true}};
    });
    const result = await Member.bulkWrite(ops,{ordered:true,runValidators:true});
    await MemberTombstone.deleteMany({ id: { $in: people.map(p => String(p.id)) } });
    return {...summary,matched:result.matchedCount||0,upserted:result.upsertedCount||0};
};

module.exports = { importCSV, importExcel, importGedcom, parseGedcom };