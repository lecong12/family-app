/*
 * Print artwork geometry.
 *
 * The cuốn thư / hoành phi is drawn as vector artwork by the PDF exporter.
 * It used to be a single raster altar photograph (with a visible stock
 * watermark, câu đối and offering vessels baked into the picture).  That
 * picture could not scale to a multi-metre poster, could not be recoloured
 * or re-lettered, and was displayed with the wrong aspect ratio.  Only the
 * dragon pair remains a raster asset; the exporter crops its white border
 * before embedding it, which is why the effective ratio below is the
 * cropped ratio rather than the 1600 x 800 source-file ratio.
 */
export const TRADITIONAL_HEADER_ARTWORK = Object.freeze({
    kind: 'vector-scroll',
    // Cuốn thư width as a share of the whole poster, bounded so it stays
    // legible on an A0 sheet without becoming a 3-metre banner on a
    // 15-metre, thousand-person poster.
    widthRatio: 0.34,
    minWidthMm: 520,
    maxWidthMm: 1500,
    heightRatio: 0.16,
    minHeightMm: 100,
    maxHeightMm: 190,
    topOffsetMm: 20
});

export const DRAGON_PAIR_ARTWORK = Object.freeze({
    src: '/mascot/dragon-traditional.jpeg',
    // Source file is 1600 x 800; after trimming the white surround the
    // visible pair is approximately 1600 x 560.
    width: 1600,
    height: 560,
    widthRatio: 0.16,
    minWidthMm: 190,
    maxWidthMm: 680,
    topOffsetMm: 16
});

export const HEADER_ARTWORK_GAP_MM = 8;

export const COUPLET_ARTWORK = Object.freeze({
    widthMm: 25,
    insetMm: 9,
    leftText: 'Tổ tiên tích đức ngàn năm thịnh',
    rightText: 'Con cháu thảo hiền vạn đại vinh'
});

export const DIEM_ARTWORK = Object.freeze({
    insetMm: 5,
    motifMm: 7,
    // Cap the number of vector motifs on very wide posters: the pitch grows
    // with the poster instead of emitting thousands of tiny paths.
    maxMotifsPerLongEdge: 240,
    minPitchMm: 18
});

const clamp = (value, minimum, maximum) =>
    Math.max(minimum, Math.min(maximum, value));

export function computeHeaderArtworkLayout(canvasWidthMm, config) {
    const marginMm = config?.layout?.marginMm ?? 36;
    const baseHeaderMm = config?.layout?.headerMm ?? 150;
    const availableWidthMm = Math.max(1, canvasWidthMm - marginMm * 2);
    const hasHoanhPhi = Boolean(config?.decoration?.hoanhPhi);
    const hasDragon = Boolean(config?.decoration?.dragon);

    const dragonPairWidthMm = Math.min(
        availableWidthMm,
        clamp(
            canvasWidthMm * DRAGON_PAIR_ARTWORK.widthRatio,
            DRAGON_PAIR_ARTWORK.minWidthMm,
            DRAGON_PAIR_ARTWORK.maxWidthMm
        )
    );
    const dragonPairHeightMm = dragonPairWidthMm *
        DRAGON_PAIR_ARTWORK.height / DRAGON_PAIR_ARTWORK.width;
    const dragonPairYOffsetMm = DRAGON_PAIR_ARTWORK.topOffsetMm;

    const headerWidthMm = Math.min(
        availableWidthMm,
        clamp(
            canvasWidthMm * TRADITIONAL_HEADER_ARTWORK.widthRatio,
            TRADITIONAL_HEADER_ARTWORK.minWidthMm,
            TRADITIONAL_HEADER_ARTWORK.maxWidthMm
        )
    );
    const headerHeightMm = clamp(
        headerWidthMm * TRADITIONAL_HEADER_ARTWORK.heightRatio,
        TRADITIONAL_HEADER_ARTWORK.minHeightMm,
        TRADITIONAL_HEADER_ARTWORK.maxHeightMm
    );
    const headerScale = headerWidthMm / 800;
    const headerYOffsetMm = hasDragon
        ? dragonPairYOffsetMm + dragonPairHeightMm + HEADER_ARTWORK_GAP_MM
        : TRADITIONAL_HEADER_ARTWORK.topOffsetMm;
    const titleY = headerYOffsetMm + headerHeightMm / 2;

    const reservedHeaderMm = hasHoanhPhi
        ? Math.max(baseHeaderMm, headerYOffsetMm + headerHeightMm)
        : hasDragon
            ? Math.max(baseHeaderMm, dragonPairYOffsetMm + dragonPairHeightMm)
            : baseHeaderMm;

    return {
        dragonPairWidthMm,
        dragonPairHeightMm,
        dragonPairYOffsetMm,
        headerWidthMm,
        headerHeightMm,
        headerScale,
        headerYOffsetMm,
        titleY,
        reservedHeaderMm
    };
}

export function computeDiemPitchMm(canvasWidthMm, canvasHeightMm) {
    const longEdgeMm = Math.max(canvasWidthMm, canvasHeightMm);
    return Math.max(
        DIEM_ARTWORK.minPitchMm,
        longEdgeMm / DIEM_ARTWORK.maxMotifsPerLongEdge
    );
}
