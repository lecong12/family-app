const DEFAULT_OPTIONS = {
    includeCover: true,
    includeIntroduction: true,
    includeStatistics: true,
    includeContents: true,
    includeTree: true,
    includeFolderTree: true,
    includeRegister: true,
    includeSpouses: true,
    includeProfiles: true,
    includeAppendix: true,
    includeImages: false,
    showPageNumbers: true,
    paperSize: 'A4',
    treeDensity: 'balanced',
    treeLayout: 'single',
    treeUnlinked: false,
    watermark: 'phoenix',
    backgroundPreset: 'son-thuy-light',
    pattern: 'clouds',
    font: 'serif',
    familyName: '',
    location: '',
    compiledYear: '',
    preface: '',
    history: '',
    ngoai_pha: '',
    phu_khao: '',
    ancestralHall: '',
    ancestorAnniversary: '',
    chiefName: '',
    compilers: ''
};

const SECTIONS = [
    { key: 'introduction', option: 'includeIntroduction', title: 'Lời nói đầu, phả ký, ngoại phả, phụ khảo' },
    { key: 'statistics', option: 'includeStatistics', title: 'Thống kê gia phả' },
    { key: 'tree', option: 'includeTree', title: 'Sơ đồ phả hệ' },
    { key: 'folderTree', option: 'includeFolderTree', title: 'Cây thư mục' },
    { key: 'register', option: 'includeRegister', title: 'Phả hệ theo đời' },
    { key: 'spouses', option: 'includeSpouses', title: 'Dâu và rể' },
    { key: 'profiles', option: 'includeProfiles', title: 'Hồ sơ thành viên' },
    { key: 'appendix', option: 'includeAppendix', title: 'Phụ lục người đã khuất' }
];

function boundedText(value, fallback, maxLength, allowEmpty = false) {
    const text = String(value ?? fallback).replace(/\0/g, '').trim().slice(0, maxLength);
    return text || (allowEmpty ? '' : fallback);
}

export function normalizeClanBookOptions(input = {}) {
    const source = input && typeof input === 'object' ? input : {};
    const normalized = {};

    Object.keys(DEFAULT_OPTIONS).forEach(key => {
        normalized[key] = typeof DEFAULT_OPTIONS[key] === 'boolean'
            ? (source[key] === undefined ? DEFAULT_OPTIONS[key] : source[key] === true)
            : DEFAULT_OPTIONS[key];
    });

    // A2/A1/A0 are for the tree diagram of a large genealogy; the book
    // pages themselves stay A4 (see clan-book-pdf-export.jsx).
    normalized.paperSize = ['A4', 'A3', 'A2', 'A1', 'A0'].includes(source.paperSize)
        ? source.paperSize
        : 'A4';
    normalized.treeDensity = ['readable', 'balanced', 'compact'].includes(source.treeDensity)
        ? source.treeDensity
        : DEFAULT_OPTIONS.treeDensity;
    normalized.treeLayout = source.treeLayout === 'paged' ? 'paged' : 'single';
    normalized.treeUnlinked = source.treeUnlinked === true;
    normalized.watermark = ['phoenix', 'dragon', 'none'].includes(source.watermark)
        ? source.watermark
        : DEFAULT_OPTIONS.watermark;
    normalized.backgroundPreset = ['son-thuy-light', 'mai-light', 'sen-light', 'truc-light', 'tung-nui-light', 'nui-suong-light'].includes(source.backgroundPreset)
        ? source.backgroundPreset
        : DEFAULT_OPTIONS.backgroundPreset;
    normalized.pattern = ['clouds', 'temple', 'stars', 'none'].includes(source.pattern)
        ? source.pattern
        : DEFAULT_OPTIONS.pattern;
    normalized.font = source.font === 'sans' ? 'sans' : 'serif';
    normalized.familyName = boundedText(source.familyName, '', 100, true);
    normalized.location = boundedText(source.location, '', 200, true);
    normalized.compiledYear = boundedText(source.compiledYear, '', 12, true);
    normalized.preface = boundedText(source.preface, '', 6000, true);
    normalized.history = boundedText(source.history, '', 12000, true);
    normalized.ngoai_pha = boundedText(source.ngoai_pha, '', 12000, true);
    normalized.phu_khao = boundedText(source.phu_khao, '', 12000, true);
    normalized.ancestralHall = boundedText(source.ancestralHall, '', 200, true);
    normalized.ancestorAnniversary = boundedText(source.ancestorAnniversary, '', 100, true);
    normalized.chiefName = boundedText(source.chiefName, '', 160, true);
    normalized.compilers = boundedText(source.compilers, '', 500, true);

    return normalized;
}

export function planClanBookSections(pageCounts, inputOptions) {
    const options = normalizeClanBookOptions(inputOptions);
    let nextPage = 1 + Number(options.includeCover) + Number(options.includeContents);
    const sections = [];

    SECTIONS.forEach(section => {
        if (!options[section.option]) return;

        const pageCount = Math.max(0, Math.floor(Number(pageCounts?.[section.key]) || 0));
        if (!pageCount) return;

        sections.push({
            key: section.key,
            title: section.title,
            startPage: nextPage,
            pageCount
        });
        nextPage += pageCount;
    });

    return sections;
}
