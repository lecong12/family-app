const DEFAULT_A0 = { widthMm: 1189, heightMm: 841 };

function intersects(card, viewport) {
    return card.x < viewport.x + viewport.width
        && card.x + card.width > viewport.x
        && card.y < viewport.y + viewport.height
        && card.y + card.height > viewport.y;
}

function assertExportable(document) {
    if (!document?.integrity?.allSourceMembersHaveCards) {
        throw new Error('Không thể xuất: có thành viên thiếu mã hoặc mã thành viên bị trùng. Hãy sửa dữ liệu để không bỏ sót người.');
    }
    if (!document.layout.cards.length) {
        throw new Error('Không có thành viên hợp lệ để bố trí.');
    }
}

export function createContinuousPosterPlan(document) {
    assertExportable(document);
    const { widthMm: contentWidthMm, heightMm: contentHeightMm } = document.layout.canvas;
    const maxPdfPageMm = 14400 * 25.4 / 72;
    const safeMaxPdfPageMm = maxPdfPageMm - 0.1;
    const scale = Math.min(
        1,
        safeMaxPdfPageMm / contentWidthMm,
        safeMaxPdfPageMm / contentHeightMm
    );
    const widthMm = contentWidthMm * scale;
    const heightMm = contentHeightMm * scale;
    const cardWidthMm = document.config?.layout?.cardWidthMm ?? 16;
    const effectiveCardWidthMm = cardWidthMm * scale;
    // Name type is drawn at about 3.45 mm on the unscaled poster.  Below
    // roughly 2.2 mm it stops being comfortable to read at arm's length,
    // which is the point where assembling A0 sheets (scale 1) or splitting
    // by phái is the honest recommendation instead of one squeezed poster.
    const effectiveNameFontMm = 3.45 * scale;
    const readable = effectiveNameFontMm >= 2.2;
    return {
        mode: 'continuous',
        format: 'pdf',
        page: {
            widthMm,
            heightMm,
            contentWidthMm,
            contentHeightMm,
            scale,
            orientation: 'custom',
            withinPdfPageLimit: true
        },
        readability: {
            scale,
            effectiveCardWidthMm,
            effectiveNameFontMm,
            readable,
            recommendedMode: readable ? 'continuous' : 'tiles'
        },
        cards: document.layout.cards,
        connectors: document.layout.connectors,
        spouseConnectors: document.layout.spouseConnectors,
        memberCount: document.layout.stats.memberCount
    };
}

export function createA0TilePlan(document, options = {}) {
    assertExportable(document);
    const paperWidthMm = Number(options.widthMm) || DEFAULT_A0.widthMm;
    const paperHeightMm = Number(options.heightMm) || DEFAULT_A0.heightMm;
    const safeMarginMm = options.safeMarginMm ?? document.config.layout.tileSafeMarginMm;
    const overlapMm = options.overlapMm ?? document.config.layout.tileOverlapMm;
    const usableWidthMm = paperWidthMm - safeMarginMm * 2;
    const usableHeightMm = paperHeightMm - safeMarginMm * 2;
    const stepX = usableWidthMm - overlapMm;
    const stepY = usableHeightMm - overlapMm;

    if (!(safeMarginMm >= 0 && overlapMm >= 0
        && usableWidthMm > 0 && usableHeightMm > 0 && stepX > 0 && stepY > 0)) {
        throw new Error('Lề an toàn hoặc vùng chồng mép A0 không hợp lệ.');
    }

    const canvas = document.layout.canvas;
    const columns = Math.max(1, Math.ceil(Math.max(0, canvas.widthMm - usableWidthMm) / stepX) + 1);
    const rows = Math.max(1, Math.ceil(Math.max(0, canvas.heightMm - usableHeightMm) / stepY) + 1);
    const tiles = [];

    for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) {
            const viewport = {
                x: column * stepX,
                y: row * stepY,
                width: usableWidthMm,
                height: usableHeightMm
            };
            const memberIds = document.layout.cards
                .filter(card => intersects(card, viewport))
                .map(card => card.id);
            tiles.push({
                pageNumber: row * columns + column + 1,
                row: row + 1,
                column: column + 1,
                paper: {
                    size: 'A0',
                    orientation: paperWidthMm >= paperHeightMm ? 'landscape' : 'portrait',
                    widthMm: paperWidthMm,
                    heightMm: paperHeightMm
                },
                viewport,
                safeMarginMm,
                overlapMm,
                memberIds,
                cutMarks: {
                    left: column > 0,
                    right: column < columns - 1,
                    top: row > 0,
                    bottom: row < rows - 1
                }
            });
        }
    }

    const coveredMemberIds = new Set(tiles.flatMap(tile => tile.memberIds));
    if (coveredMemberIds.size !== document.layout.cards.length) {
        throw new Error('Kế hoạch chia trang không bao phủ đủ thành viên; không thể xuất PDF an toàn.');
    }

    return {
        mode: 'tiles',
        format: 'pdf',
        paper: {
            size: 'A0',
            orientation: paperWidthMm >= paperHeightMm ? 'landscape' : 'portrait',
            widthMm: paperWidthMm,
            heightMm: paperHeightMm
        },
        grid: { rows, columns, pageCount: tiles.length, overlapMm, safeMarginMm },
        // Physical size of the finished poster once the sheets are trimmed
        // on the overlap and joined.  Tiles are exported at scale 1, so
        // member cards keep their designed millimetre size.
        assembled: {
            widthMm: canvas.widthMm,
            heightMm: canvas.heightMm,
            scale: 1
        },
        readability: {
            scale: 1,
            effectiveCardWidthMm: document.config?.layout?.cardWidthMm ?? 16,
            effectiveNameFontMm: 3.45,
            readable: true,
            recommendedMode: 'tiles'
        },
        tiles,
        memberCount: document.layout.stats.memberCount
    };
}
