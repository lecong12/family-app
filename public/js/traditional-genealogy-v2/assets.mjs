/* PDF artwork paths are read from this manifest at export time. */
export const TRADITIONAL_HEADER_ARTWORK = Object.freeze({
    src: '/mascot/hoanhphi.png',
    width: 800,
    height: 500,
    maxWidthMm: 590,
    displayHeightScale: 0.9,
    topOffsetMm: 22
});

export const DRAGON_PAIR_ARTWORK = Object.freeze({
    src: '/mascot/dragon-traditional.jpeg',
    width: 450,
    height: 154,
    maxWidthMm: 180,
    topOffsetMm: 18
});

export const HEADER_ARTWORK_GAP_MM = 6;

export function computeHeaderArtworkLayout(canvasWidthMm, config) {
    const marginMm = config?.layout?.marginMm ?? 24;
    const baseHeaderMm = config?.layout?.headerMm ?? 112;
    const availableWidthMm = Math.max(1, canvasWidthMm - marginMm * 2);
    const hasHoanhPhi = Boolean(config?.decoration?.hoanhPhi);
    const hasDragon = Boolean(config?.decoration?.dragon);

    const dragonPairWidthMm = Math.min(DRAGON_PAIR_ARTWORK.maxWidthMm, availableWidthMm);
    const dragonPairHeightMm = dragonPairWidthMm *
        DRAGON_PAIR_ARTWORK.height / DRAGON_PAIR_ARTWORK.width;
    const dragonPairYOffsetMm = DRAGON_PAIR_ARTWORK.topOffsetMm;

    const headerWidthMm = Math.min(TRADITIONAL_HEADER_ARTWORK.maxWidthMm, availableWidthMm);
    const headerHeightMm = headerWidthMm *
        TRADITIONAL_HEADER_ARTWORK.height / TRADITIONAL_HEADER_ARTWORK.width
        * TRADITIONAL_HEADER_ARTWORK.displayHeightScale;
    const headerScale = headerWidthMm / TRADITIONAL_HEADER_ARTWORK.width;
    const headerYOffsetMm = hasDragon
        ? dragonPairYOffsetMm + dragonPairHeightMm + HEADER_ARTWORK_GAP_MM
        : TRADITIONAL_HEADER_ARTWORK.topOffsetMm;
    const titleY = hasDragon
        ? dragonPairYOffsetMm + dragonPairHeightMm + HEADER_ARTWORK_GAP_MM + 20
        : 37;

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
