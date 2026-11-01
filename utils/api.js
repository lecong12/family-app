// --- Logic Xuất GEDCOM (MyHeritage Standard) ---
const exportToGEDCOM = async (req, res) => {
    try {
        const members = await Member.find().lean();

        const escapeGedcomValue = (value) => {
            if (value === null || value === undefined) return '';
            let text = String(value).trim();
            text = text.replace(/\\/g, '\\\\');
            text = text.replace(/\r?\n+/g, ' ');
            text = text.replace(/@/g, '\\@');
            text = text.replace(/\s+/g, ' ');
            return text;
        };

        let allIndis = {};
        let families = {};
        let indiToFamC = {};
        let indiToFamS = {};

        members.forEach(m => {
            const id = m.id;
            if (!id) return;

            let sex = 'M';
            const genderRaw = String(m.gender || '').toLowerCase();
            if (genderRaw === 'nữ' || genderRaw.includes('fe') || genderRaw.includes('nu')) {
                sex = 'F';
            } else if (genderRaw !== 'nam' && genderRaw !== 'male' && parseInt(id) >= 5000) {
                sex = 'F';
            }

            allIndis[id] = {
                name: m.full_name || 'Unknown',
                sex,
                birth: m.birth_date || '',
                death: m.death_date || '',
                is_live: m.is_live !== false && m.is_live !== 0 && m.is_live !== '0',
                branch: m.branch || '',
                order: m.order ?? '',
                phone: m.phone || '',
                address: m.address || '',
                job: m.job || '',
                note: m.note || '',
                image: m.image || ''
            };
        });

        members.forEach(m => {
            const id = m.id;

            if (m.pid && allIndis[id] && allIndis[m.pid]) {
                const spouseId = m.pid;
                const h = (allIndis[id].sex === 'M') ? id : spouseId;
                const w = (allIndis[id].sex === 'F') ? id : spouseId;
                const fKey = `FAM_H${h}_W${w}`;

                if (!families[fKey]) families[fKey] = { h, w, ch: [] };

                if (!indiToFamS[h]) indiToFamS[h] = new Set();
                if (!indiToFamS[w]) indiToFamS[w] = new Set();
                indiToFamS[h].add(fKey);
                indiToFamS[w].add(fKey);
            }

            if (m.fid || m.mid) {
                const parentH = m.fid || 'Unknown';
                const parentW = m.mid || 'Unknown';
                const fKey = `FAM_H${parentH}_W${parentW}`;

                if (!families[fKey]) families[fKey] = { h: m.fid, w: m.mid, ch: [] };
                families[fKey].ch.push(id);
                indiToFamC[id] = fKey;
            }
        });

        let ged = '0 HEAD\n1 CHAR UTF-8\n1 GEDC\n2 VERS 5.5.1\n1 SUBM @SUBM@\n0 @SUBM@ SUBM\n1 NAME Gia Pha Le Cong App\n';

        for (let id in allIndis) {
            const p = allIndis[id];
            ged += `0 @I${id}@ INDI\n`;
            ged += `1 NAME ${escapeGedcomValue(p.name)}\n`;
            ged += `1 SEX ${p.sex}\n`;
            ged += `1 _IS_LIVE ${p.is_live ? 'Y' : 'N'}\n`;

            if (p.birth) ged += `1 BIRT\n2 DATE ${escapeGedcomValue(p.birth)}\n`;
            if (p.death) {
                ged += `1 DEAT\n2 DATE ${escapeGedcomValue(p.death)}\n`;
            } else if (!p.is_live) {
                ged += `1 DEAT Y\n`;
            }

            if (p.branch) ged += `1 _BRANCH ${escapeGedcomValue(p.branch)}\n`;
            if (p.order !== undefined && p.order !== null && p.order !== '') ged += `1 _ORDER ${escapeGedcomValue(p.order)}\n`;
            if (p.phone) ged += `1 _PHONE ${escapeGedcomValue(p.phone)}\n`;
            if (p.address) ged += `1 _ADDRESS ${escapeGedcomValue(p.address)}\n`;
            if (p.job) ged += `1 _JOB ${escapeGedcomValue(p.job)}\n`;
            if (p.note) ged += `1 NOTE ${escapeGedcomValue(p.note)}\n`;
            if (p.image) {
                ged += `1 OBJE\n2 FILE ${escapeGedcomValue(p.image)}\n`;
                ged += `1 _IMAGE ${escapeGedcomValue(p.image)}\n`;
            }

            if (indiToFamC[id]) ged += `1 FAMC @${indiToFamC[id]}@\n`;
            if (indiToFamS[id]) {
                indiToFamS[id].forEach(fk => ged += `1 FAMS @${fk}@\n`);
            }
        }

        for (let fKey in families) {
            const fam = families[fKey];
            ged += `0 @${fKey}@ FAM\n`;
            if (fam.h && allIndis[fam.h]) ged += `1 HUSB @I${fam.h}@\n`;
            if (fam.w && allIndis[fam.w]) ged += `1 WIFE @I${fam.w}@\n`;

            const uniqueChildren = [...new Set(fam.ch)];
            uniqueChildren.forEach(cid => {
                if (allIndis[cid]) ged += `1 CHIL @I${cid}@\n`;
            });
        }

        ged += '0 TRLR';

        res.header('Content-Type', 'text/plain; charset=utf-8');
        res.header('Content-Disposition', `attachment; filename="GiaPha_LeCong_${new Date().toISOString().slice(0, 10)}.ged"`);
        res.send(ged);
    } catch (error) {
        console.error('Lỗi khi xuất GEDCOM:', error);
        res.status(500).json({ message: 'Lỗi server khi xuất file GEDCOM: ' + error.message });
    }
};
