export const DEFAULT_CONFIG = Object.freeze({
    scope: 'total',
    paper: { size: 'A0', orientation: 'landscape', widthMm: 1189, heightMm: 841 },
    display: { birthYear: true, deathYear: true, generation: true },
    decoration: {
        hoanhPhi: true,
        dragon: true,
        frame: true,
        background: true,
        watermark: 'phoenix',
        pattern: 'clouds',
        dongSonDrum: true,
        dongSonOpacity: 0.05,
        footerOrnament: 'lotus-crane',
        scrollNameFrame: false
    },
    layout: {
        marginMm: 24,
        headerMm: 112,
        footerMm: 24,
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

const PAPER_SIZES = {
    A0: [1189, 841],
    A1: [841, 594],
    A2: [594, 420],
    A3: [420, 297],
    A4: [297, 210]
};

export function resolveConfig(overrides = {}) {
    const config = {
        ...DEFAULT_CONFIG,
        ...overrides,
        paper: { ...DEFAULT_CONFIG.paper, ...(overrides.paper || {}) },
        display: { ...DEFAULT_CONFIG.display, ...(overrides.display || {}) },
        decoration: { ...DEFAULT_CONFIG.decoration, ...(overrides.decoration || {}) },
        layout: { ...DEFAULT_CONFIG.layout, ...(overrides.layout || {}) }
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
    const dongSonOpacity = Number(config.decoration.dongSonOpacity);
    if (!Number.isFinite(dongSonOpacity) || dongSonOpacity < 0.02 || dongSonOpacity > 0.10) {
        throw new Error('Độ mờ hoa văn trống đồng phải từ 2% đến 10%.');
    }
    config.decoration.dongSonOpacity = dongSonOpacity;
    if (!['none', 'lotus', 'lotus-crane'].includes(config.decoration.footerOrnament)) {
        config.decoration.footerOrnament = 'lotus-crane';
    }
    config.decoration.dongSonDrum = Boolean(config.decoration.dongSonDrum);
    config.decoration.scrollNameFrame = Boolean(config.decoration.scrollNameFrame);
    if (config.layout.cardWidthMm <= 0 || config.layout.cardHeightMm <= 0) {
        throw new Error('Kích thước ô thành viên phải lớn hơn 0.');
    }
    if (config.layout.minCardWidthMm > config.layout.maxCardWidthMm) {
        throw new Error('Chiều rộng tối thiểu của ô không được lớn hơn chiều rộng tối đa.');
    }

    return config;
}
