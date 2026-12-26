export const LARGE_GENEALOGY_MEMBER_THRESHOLD = 1000;

export const DEFAULT_CONFIG = Object.freeze({
    scope: 'total',
    paper: { size: 'A0', orientation: 'landscape', widthMm: 1189, heightMm: 841 },
    display: { birthYear: true, deathYear: true, generation: true },
    decoration: {
        hoanhPhi: true,
        dragon: true,
        frame: true,
        diem: true,
        couplet: true,
        pinePair: true,
        background: true,
        watermark: 'phoenix',
        pattern: 'clouds'
    },
    layout: {
        marginMm: 36,
        headerMm: 150,
        footerMm: 28,
        cardWidthMm: 16,
        cardHeightMm: 48,
        landscapeCardWidthMm: 34,
        landscapeCardHeightMm: 27,
        portraitFromGeneration: 6,
        horizontalGapMm: 4,
        verticalGapMm: 24,
        spouseGapMm: 2,
        minCardWidthMm: 16,
        maxCardWidthMm: 16,
        tileOverlapMm: 12,
        tileSafeMarginMm: 22
    }
});

/*
 * A genealogy with more than a thousand people is normally printed as a
 * roll/poster assembled from A0 sheets, not squeezed onto one sheet.  The
 * large profile therefore keeps a physically readable card (15 x 44 mm)
 * while removing only the whitespace that makes the poster unnecessarily
 * wide/tall.  The wider side margin is deliberate: it is the gutter used by
 * the đường diềm and the two câu đối columns, so decoration never sits on
 * top of member cards in the widest generation.
 */
export const LARGE_GENEALOGY_LAYOUT = Object.freeze({
    marginMm: 38,
    headerMm: 168,
    footerMm: 30,
    cardWidthMm: 15,
    cardHeightMm: 44,
    landscapeCardWidthMm: 30,
    landscapeCardHeightMm: 24,
    portraitFromGeneration: 5,
    horizontalGapMm: 2.5,
    verticalGapMm: 15,
    spouseGapMm: 1.5,
    minCardWidthMm: 15,
    maxCardWidthMm: 15,
    tileOverlapMm: 15,
    tileSafeMarginMm: 18
});

// ISO A sizes as [short side, long side] in millimetres.
const PAPER_SIZES = {
    A0: [841, 1189],
    A1: [594, 841],
    A2: [420, 594],
    A3: [297, 420],
    A4: [210, 297]
};

export function resolveConfig(overrides = {}, memberCount = 0) {
    const count = Number.isFinite(Number(memberCount)) ? Number(memberCount) : 0;
    const isLargeGenealogy = count >= LARGE_GENEALOGY_MEMBER_THRESHOLD;
    const layoutOverrides = overrides.layout || {};
    const profileLayout = isLargeGenealogy
        ? Object.fromEntries(
            Object.entries(LARGE_GENEALOGY_LAYOUT)
                .filter(([name]) => !(name in layoutOverrides))
        )
        : {};

    const config = {
        ...DEFAULT_CONFIG,
        ...overrides,
        memberCount: count,
        printProfile: isLargeGenealogy ? 'large-1000' : 'standard',
        paper: { ...DEFAULT_CONFIG.paper, ...(overrides.paper || {}) },
        display: { ...DEFAULT_CONFIG.display, ...(overrides.display || {}) },
        decoration: { ...DEFAULT_CONFIG.decoration, ...(overrides.decoration || {}) },
        layout: { ...DEFAULT_CONFIG.layout, ...profileLayout, ...layoutOverrides }
    };

    if (config.scope !== 'total') {
        throw new Error('Bộ máy này hiện hỗ trợ phạm vi Tổng thể.');
    }

    const size = String(config.paper.size || 'A0').toUpperCase();
    if (PAPER_SIZES[size]) {
        const [shortSide, longSide] = PAPER_SIZES[size];
        const isPortrait = config.paper.orientation === 'portrait';
        config.paper.size = size;
        config.paper.orientation = isPortrait ? 'portrait' : 'landscape';
        config.paper.widthMm = isPortrait ? shortSide : longSide;
        config.paper.heightMm = isPortrait ? longSide : shortSide;
    } else {
        const width = Number(config.paper.widthMm);
        const height = Number(config.paper.heightMm);
        if (!(Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0)) {
            throw new Error('Kích thước giấy tùy chỉnh không hợp lệ.');
        }
        config.paper.widthMm = width;
        config.paper.heightMm = height;
        config.paper.size = 'custom';
    }

    Object.entries(config.layout).forEach(([name, value]) => {
        if (!(Number.isFinite(Number(value)) && Number(value) >= 0)) {
            throw new Error(`Giá trị bố cục ${name} không hợp lệ.`);
        }
        config.layout[name] = Number(value);
    });
    if (config.layout.cardWidthMm <= 0 || config.layout.cardHeightMm <= 0) {
        throw new Error('Kích thước ô thành viên phải lớn hơn 0.');
    }
    if (config.layout.minCardWidthMm > config.layout.maxCardWidthMm) {
        throw new Error('Chiều rộng tối thiểu của ô không được lớn hơn chiều rộng tối đa.');
    }

    return config;
}
