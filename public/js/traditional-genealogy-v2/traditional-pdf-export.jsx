import React from 'react';
import {
    Circle,
    Document,
    Ellipse,
    Font,
    Image,
    Line,
    Page,
    Path,
    Rect,
    Svg,
    Text,
    View,
    pdf
} from '@react-pdf/renderer';
import { displayMember } from './data-adapter.mjs';
let DRAGON_PAIR_ARTWORK = {
    src: '/mascot/dragon-traditional.jpeg',
    width: 1600,
    height: 560,
    widthRatio: 0.16,
    minWidthMm: 190,
    maxWidthMm: 680,
    topOffsetMm: 16
};
// The cuốn thư is vector artwork (see assets.mjs): no raster altar photo,
// no baked-in stock watermark, and the lettering stays sharp at any size.
const SCROLL_BANNER = {
    widthRatio: 0.34,
    minWidthMm: 520,
    maxWidthMm: 1500,
    heightRatio: 0.16,
    minHeightMm: 100,
    maxHeightMm: 190,
    topOffsetMm: 20
};
const COUPLET_ARTWORK = {
    widthMm: 25,
    insetMm: 9,
    leftText: 'Tổ tiên tích đức ngàn năm thịnh',
    rightText: 'Con cháu thảo hiền vạn đại vinh'
};
const DIEM_ARTWORK = {
    insetMm: 5,
    motifMm: 7,
    maxMotifsPerLongEdge: 240,
    minPitchMm: 18
};
const clampValue = (value, minimum, maximum) =>
    Math.max(minimum, Math.min(maximum, value));
let computeHeaderArtworkLayout = null;
let traditionalAssetsPromise = null;

async function loadTraditionalAssetsModule() {
    if (!traditionalAssetsPromise) {
        traditionalAssetsPromise = (async () => {
            const manifestUrl = new URL(
                '/js/traditional-genealogy-v2/assets.mjs',
                window.location.origin
            );
            manifestUrl.searchParams.set('v', String(Date.now()));
            const response = await fetch(manifestUrl.href, { cache: 'no-store' });
            if (!response.ok) {
                throw new Error(`Không tải được assets.mjs: ${response.status}`);
            }
            const source = await response.text();
            const declaration = 'export const DRAGON_PAIR_ARTWORK';
            const declarationIndex = source.indexOf(declaration);
            if (declarationIndex < 0) {
                throw new Error('Không tìm thấy khai báo DRAGON_PAIR_ARTWORK trong assets.mjs.');
            }
            const objectEnd = source.indexOf('});', declarationIndex);
            const objectSource = source.slice(declarationIndex, objectEnd < 0 ? undefined : objectEnd);
            const match = objectSource.match(/src:\s*['"]([^'"]+)['"]/);
            if (!match) {
                throw new Error('Không tìm thấy đường dẫn DRAGON_PAIR_ARTWORK trong assets.mjs.');
            }
            return { dragonSrc: match[1] };
        })().catch(error => {
            traditionalAssetsPromise = null;
            throw error;
        });
    }
    const assets = await traditionalAssetsPromise;
    DRAGON_PAIR_ARTWORK = { ...DRAGON_PAIR_ARTWORK, src: assets.dragonSrc };
    // Keep this geometry in sync with computeHeaderArtworkLayout in assets.mjs.
    computeHeaderArtworkLayout = (canvasWidthMm, config) => {
        const marginMm = config?.layout?.marginMm ?? 36;
        const baseHeaderMm = config?.layout?.headerMm ?? 150;
        const availableWidthMm = Math.max(1, canvasWidthMm - marginMm * 2);
        const hasHoanhPhi = Boolean(config?.decoration?.hoanhPhi);
        const hasDragon = Boolean(config?.decoration?.dragon);
        const dragonPairWidthMm = Math.min(
            availableWidthMm,
            clampValue(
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
            clampValue(
                canvasWidthMm * SCROLL_BANNER.widthRatio,
                SCROLL_BANNER.minWidthMm,
                SCROLL_BANNER.maxWidthMm
            )
        );
        const headerHeightMm = clampValue(
            headerWidthMm * SCROLL_BANNER.heightRatio,
            SCROLL_BANNER.minHeightMm,
            SCROLL_BANNER.maxHeightMm
        );
        const headerScale = headerWidthMm / 800;
        const headerYOffsetMm = hasDragon
            ? dragonPairYOffsetMm + dragonPairHeightMm + 8
            : SCROLL_BANNER.topOffsetMm;
        const titleY = headerYOffsetMm + headerHeightMm / 2;
        const reservedHeaderMm = hasHoanhPhi
            ? Math.max(baseHeaderMm, headerYOffsetMm + headerHeightMm)
            : hasDragon
                ? Math.max(baseHeaderMm, dragonPairYOffsetMm + dragonPairHeightMm)
                : baseHeaderMm;
        return {
            dragonPairWidthMm, dragonPairHeightMm, dragonPairYOffsetMm,
            headerWidthMm, headerHeightMm, headerScale, headerYOffsetMm,
            titleY, reservedHeaderMm
        };
    };
}
// Fonts are referenced by URL instead of inlined as base64: they already
// live in public/fonts, and inlining added ~3 MB to every exporter bundle.
const vietnameseSerifFont = '/fonts/NotoSerif-Vietnamese.ttf';
const charmFont = '/fonts/name-charm-400.ttf';
const cormorantFont = '/fonts/name-cormorant-600.ttf';
const dancingFont = '/fonts/name-dancing-600.ttf';
const playfairFont = '/fonts/name-playfair-600.ttf';

const PT_PER_MM = 72 / 25.4;
const mmToPt = value => value * PT_PER_MM;
const NAME_SIZE_INCREASE = 0.25;
let dragonPairDataUrlPromise = null;
let dragonWatermarkDataUrlPromise = null;
let phoenixWatermarkDataUrlPromise = null;
let patternDataUrlPromise = null;
let patternDataUrlKey = '';

async function rasterizeSvgDataUrl(svgMarkup, width, height) {
    const image = document.createElement('img');
    const svgBlob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const objectUrl = URL.createObjectURL(svgBlob);
    try {
        await new Promise((resolve, reject) => {
            image.onload = resolve;
            image.onerror = () => reject(new Error('Không thể raster hóa SVG trang trí.'));
            image.src = objectUrl;
        });
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d');
        context.clearRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL('image/png');
    } finally {
        URL.revokeObjectURL(objectUrl);
    }
}

function blobToDataUrl(blob, errorMessage) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === 'string'
            ? resolve(reader.result)
            : reject(new Error(errorMessage));
        reader.onerror = () => reject(reader.error || new Error(errorMessage));
        reader.readAsDataURL(blob);
    });
}

async function stripWhiteBackgroundToPngDataUrl(blob) {
    if (typeof document === 'undefined' || typeof URL?.createObjectURL !== 'function') {
        return blobToDataUrl(blob, 'Không thể đọc họa tiết rồng đôi.');
    }
    const image = document.createElement('img');
    const objectUrl = URL.createObjectURL(blob);
    try {
        await new Promise((resolve, reject) => {
            image.onload = resolve;
            image.onerror = () => reject(new Error('Không thể tải ảnh họa tiết rồng đôi.'));
            image.src = objectUrl;
        });
        const width = image.naturalWidth || image.width;
        const height = image.naturalHeight || image.height;
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d');
        if (!context || !width || !height) {
            return blobToDataUrl(blob, 'Không thể đọc họa tiết rồng đôi.');
        }
        context.drawImage(image, 0, 0, width, height);
        const imageData = context.getImageData(0, 0, width, height);
        const data = imageData.data;
        const total = width * height;
        const visited = new Uint8Array(total);
        const queue = new Int32Array(total);
        let head = 0;
        let tail = 0;

        const isNearWhite = idx => {
            const offset = idx * 4;
            const r = data[offset];
            const g = data[offset + 1];
            const b = data[offset + 2];
            const minChannel = Math.min(r, g, b);
            const maxChannel = Math.max(r, g, b);
            return minChannel >= 232 && (maxChannel - minChannel) <= 24;
        };
        const enqueueIfWhite = idx => {
            if (visited[idx] || !isNearWhite(idx)) return;
            visited[idx] = 1;
            queue[tail++] = idx;
        };

        for (let x = 0; x < width; x++) {
            enqueueIfWhite(x);
            enqueueIfWhite((height - 1) * width + x);
        }
        for (let y = 1; y < height - 1; y++) {
            enqueueIfWhite(y * width);
            enqueueIfWhite(y * width + (width - 1));
        }

        while (head < tail) {
            const idx = queue[head++];
            data[idx * 4 + 3] = 0;
            const x = idx % width;
            const y = (idx - x) / width;
            if (x > 0) enqueueIfWhite(idx - 1);
            if (x + 1 < width) enqueueIfWhite(idx + 1);
            if (y > 0) enqueueIfWhite(idx - width);
            if (y + 1 < height) enqueueIfWhite(idx + width);
        }

        // Làm mềm viền 1px tiếp giáp nền trong suốt để tránh răng cưa trắng.
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const idx = y * width + x;
                if (visited[idx]) continue;
                const offset = idx * 4;
                const r = data[offset];
                const g = data[offset + 1];
                const b = data[offset + 2];
                const minChannel = Math.min(r, g, b);
                const maxChannel = Math.max(r, g, b);
                if (minChannel < 205 || (maxChannel - minChannel) > 28) continue;
                const touchesBg = (x > 0 && visited[idx - 1])
                    || (x + 1 < width && visited[idx + 1])
                    || (y > 0 && visited[idx - width])
                    || (y + 1 < height && visited[idx + width]);
                if (touchesBg) {
                    const fade = Math.max(0, Math.min(1, (238 - minChannel) / 33));
                    data[offset + 3] = Math.round(data[offset + 3] * fade);
                }
            }
        }

        context.putImageData(imageData, 0, 0);

        // Trim the white surround.  The source pair occupies only the
        // middle band of its 1600 x 800 file; embedding the whole file
        // made the dragons look squashed and wasted header height.
        let minX = width;
        let minY = height;
        let maxX = -1;
        let maxY = -1;
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                if (data[(y * width + x) * 4 + 3] > 8) {
                    if (x < minX) minX = x;
                    if (y < minY) minY = y;
                    if (x > maxX) maxX = x;
                    if (y > maxY) maxY = y;
                }
            }
        }
        if (maxX < minX || maxY < minY) return canvas.toDataURL('image/png');
        const pad = 8;
        minX = Math.max(0, minX - pad);
        minY = Math.max(0, minY - pad);
        maxX = Math.min(width - 1, maxX + pad);
        maxY = Math.min(height - 1, maxY + pad);
        const cropped = document.createElement('canvas');
        cropped.width = maxX - minX + 1;
        cropped.height = maxY - minY + 1;
        const croppedContext = cropped.getContext('2d');
        if (!croppedContext) return canvas.toDataURL('image/png');
        croppedContext.drawImage(
            canvas,
            minX, minY, cropped.width, cropped.height,
            0, 0, cropped.width, cropped.height
        );
        return cropped.toDataURL('image/png');
    } catch {
        return blobToDataUrl(blob, 'Không thể đọc họa tiết rồng đôi.');
    } finally {
        URL.revokeObjectURL(objectUrl);
    }
}

async function loadDragonPairArtworkDataUrl() {
    if (typeof window === 'undefined') return null;
    const response = await fetch(DRAGON_PAIR_ARTWORK.src, { cache: 'no-store' });
    if (!response.ok) throw new Error(`Không tải được họa tiết rồng đôi: ${response.status}`);
    const blob = await response.blob();
    return stripWhiteBackgroundToPngDataUrl(blob);
}

async function loadPngWatermarkDataUrl(path) {
    if (typeof window === 'undefined') return null;
    const response = await fetch(path, { cache: 'no-store' });
    if (!response.ok) throw new Error(`Không tải được hình nền: ${response.status}`);
    const blob = await response.blob();
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === 'string'
            ? resolve(reader.result)
            : reject(new Error('Không thể đọc hình nền.'));
        reader.onerror = () => reject(reader.error || new Error('Không thể đọc hình nền.'));
        reader.readAsDataURL(blob);
    });
}

function loadDragonWatermarkDataUrl() {
    if (!dragonWatermarkDataUrlPromise) {
        dragonWatermarkDataUrlPromise = loadPngWatermarkDataUrl(
            '/watermarks/dragon.png'
        ).catch(error => {
            dragonWatermarkDataUrlPromise = null;
            throw error;
        });
    }
    return dragonWatermarkDataUrlPromise;
}

function loadPhoenixWatermarkDataUrl() {
    if (!phoenixWatermarkDataUrlPromise) {
        phoenixWatermarkDataUrlPromise = loadPngWatermarkDataUrl(
            '/watermarks/phoenix.png'
        ).catch(error => {
            phoenixWatermarkDataUrlPromise = null;
            throw error;
        });
    }
    return phoenixWatermarkDataUrlPromise;
}

async function loadRasterWebpDataUrl(path) {
    if (typeof window === 'undefined') return null;
    const response = await fetch(path, { cache: 'no-store' });
    if (!response.ok) throw new Error(`Không tải được nền trang: ${response.status}`);
    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const image = new window.Image();
    try {
        await new Promise((resolve, reject) => {
            image.onload = resolve;
            image.onerror = () => reject(new Error('Không thể đọc nền trang ảnh.'));
            image.src = objectUrl;
        });
        const canvas = document.createElement('canvas');
        canvas.width = image.naturalWidth || 1200;
        canvas.height = image.naturalHeight || 800;
        const context = canvas.getContext('2d');
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL('image/png');
    } finally {
        URL.revokeObjectURL(objectUrl);
    }
}

function getImportedBackgroundPath(preset) {
    return `/backgrounds/${preset}-lg.webp`;
}

async function loadLocalSvgDataUrl(path, width, height) {
    if (typeof window === 'undefined') return null;
    const response = await fetch(path, { cache: 'no-store' });
    if (!response.ok) throw new Error(`Không tải được họa tiết: ${response.status}`);
    const svgText = await response.text();
    return rasterizeSvgDataUrl(svgText, width, height);
}

function loadPatternDataUrl(pattern) {
    if (!pattern || pattern === 'none') return Promise.resolve(null);
    const paths = {
        clouds: '/textures/pat-endless-clouds.svg',
        temple: '/textures/pat-temple.svg',
        stars: '/textures/pat-4-point-stars.svg'
    };
    if (!patternDataUrlPromise || patternDataUrlKey !== pattern) {
        patternDataUrlKey = pattern;
        patternDataUrlPromise = loadLocalSvgDataUrl(paths[pattern] || paths.clouds, 1600, 1600);
    }
    return patternDataUrlPromise;
}

const COLORS = {
    ink: '#18130f',
    muted: '#332820',
    red: '#a50000',
    gold: '#80601f',
    paleGold: '#ead8a8',
    paper: '#fffaf0',
    branchLabel: '#e00000',
    maleName: '#1e40af',
    femaleName: '#ef4444',
    pink: '#ec4899',
};

Font.register({ family: 'TraditionalGenealogySerif', src: vietnameseSerifFont });
Font.register({ family: 'FamilyCharm', src: charmFont });
Font.register({ family: 'FamilyCormorant', src: cormorantFont });
Font.register({ family: 'FamilyDancing', src: dancingFont });
Font.register({ family: 'FamilyPlayfair', src: playfairFont });

function nameCharacters(name) {
    return Array.from(String(name || 'Chưa có họ tên').trim())
        .filter(character => character !== ' ');
}

function memberNameColor(card) {
    if (card.isSpouse && (card.member.gender === 'Nữ' || card.member.gender === 'F')) {
        return COLORS.pink;
    }
    const gender = card.member.gender;
    if (gender === 'Nam' || gender === 'M') return COLORS.maleName;
    if (gender === 'Nữ' || gender === 'F') return COLORS.femaleName;
    return COLORS.ink;
}

function memberGenerationColor(card) {
    if (card.isSpouse && (card.member.gender === 'Nữ' || card.member.gender === 'F')) {
        return COLORS.pink;
    }
    const gender = card.member.gender;
    return gender === 'Nam' || gender === 'M'
        ? COLORS.maleName
        : gender === 'Nữ' || gender === 'F'
            ? COLORS.femaleName
            : COLORS.red;
}

function memberBorderColor(card) {
    if (card.isSpouse && (card.member.gender === 'Nữ' || card.member.gender === 'F')) {
        return COLORS.pink;
    }
    const gender = card.member.gender;
    if (gender === 'Nam' || gender === 'M') return '#93c5fd';
    if (gender === 'Nữ' || gender === 'F') return COLORS.femaleName;
    return COLORS.red;
}

function memberInnerBorderColor(card) {
    return card.isSpouse && (card.member.gender === 'Nữ' || card.member.gender === 'F')
        ? COLORS.pink
        : COLORS.gold;
}

function memberYearsColor(card) {
    return card.isSpouse && (card.member.gender === 'Nữ' || card.member.gender === 'F')
        ? COLORS.pink
        : COLORS.muted;
}

function memberNameFont(config) {
    return {
        charm: 'FamilyCharm',
        cormorant: 'FamilyCormorant',
        dancing: 'FamilyDancing',
        playfair: 'FamilyPlayfair'
    }[config.decoration.nameFont] || 'TraditionalGenealogySerif';
}

function memberCard(card, config, index) {
    const member = displayMember(card.member, config.display, card.generation);
    const generationLabel = member.generation === null ? '' : `ĐỜI ${member.generation}`;
    const portrait = card.height > card.width;
    const nameLength = Array.from(member.name).length;
    const nameFontSize = (nameLength > 18 ? 2.4
        : nameLength > 14 ? 2.8
            : 3.2) + NAME_SIZE_INCREASE;
    const nameColor = memberNameColor(card);
    const nameCenterX = card.x + card.width / 2;
    const nameCenterY = card.y + card.height / 2 + (member.years ? 1 : 0);
    const yearsY = card.y + card.height - 3.8;
    const dividerY = card.y + 2;

    return (
        <React.Fragment key={`card-${card.id}-${index}`}>
            <Rect
                x={card.x}
                y={card.y}
                width={card.width}
                height={card.height}
                rx={1.8}
                ry={1.8}
                fill={config.decoration.background ? COLORS.paper : '#ffffff'}
                stroke={memberBorderColor(card)}
                strokeWidth={0.55}
            />
            <Rect
                x={card.x + 1.2}
                y={dividerY}
                width={card.width - 2.4}
                height={card.height - 4}
                rx={1}
                ry={1}
                fill="none"
                stroke={memberInnerBorderColor(card)}
                strokeWidth={0.18}
            />
            {generationLabel && (
                <Text
                    x={card.x + card.width / 2}
                    y={card.y + 5.4}
                    style={{
                        fontFamily: 'TraditionalGenealogySerif',
                        fontSize: 2.5,
                        fontWeight: 700,
                        fill: memberGenerationColor(card),
                        textAnchor: 'middle'
                    }}
                >
                    {generationLabel}
                </Text>
            )}
            {portrait && (
                <Text
                    x={nameCenterX}
                    y={nameCenterY}
                    transform={`rotate(270 ${nameCenterX} ${nameCenterY})`}
                    style={{
                        fontFamily: memberNameFont(config),
                        fontSize: nameFontSize,
                        fontWeight: 700,
                        fill: nameColor,
                        stroke: nameColor,
                        strokeWidth: 0.12,
                        textAnchor: 'middle'
                    }}
                >
                    {member.name}
                </Text>
            )}
            {!portrait && (
                <Text
                    x={card.x + card.width / 2}
                    y={nameCenterY}
                    style={{
                        fontFamily: memberNameFont(config),
                        fontSize: 3.2 + NAME_SIZE_INCREASE,
                        fontWeight: 700,
                        fill: nameColor,
                        stroke: nameColor,
                        strokeWidth: 0.12,
                        textAnchor: 'middle'
                    }}
                >
                    {member.name}
                </Text>
            )}
            {member.years && (
                <Text
                    x={card.x + card.width / 2}
                    y={yearsY}
                    style={{
                        fontFamily: 'TraditionalGenealogySerif',
                        fontSize: 2.7,
                        fill: memberYearsColor(card),
                        textAnchor: 'middle'
                    }}
                >
                    {member.years}
                </Text>
            )}
        </React.Fragment>
    );
}

function intersectsView(x, y, width, height, view, pad = 0) {
    return x + width >= view.x - pad
        && x <= view.x + view.width + pad
        && y + height >= view.y - pad
        && y <= view.y + view.height + pad;
}

function tiledStarts(totalMm, tileMm, viewStartMm, viewSizeMm) {
    const starts = [];
    for (let start = 0; start < totalMm; start += tileMm) {
        if (start + tileMm >= viewStartMm && start <= viewStartMm + viewSizeMm) {
            starts.push(start);
        }
    }
    return starts.length ? starts : [0];
}

function DiemMotif({ x, y, size }) {
    const half = size / 2;
    return (
        <React.Fragment>
            <Path
                d={`M ${x} ${y - half} L ${x + half} ${y} L ${x} ${y + half} L ${x - half} ${y} Z`}
                fill="none"
                stroke={COLORS.gold}
                strokeWidth={0.45}
            />
            <Circle cx={x} cy={y} r={size * 0.13} fill={COLORS.red} opacity={0.75} />
        </React.Fragment>
    );
}

function DiemBorder({ canvas, view }) {
    const inset = DIEM_ARTWORK.insetMm;
    const pitch = Math.max(
        DIEM_ARTWORK.minPitchMm,
        Math.max(canvas.widthMm, canvas.heightMm) / DIEM_ARTWORK.maxMotifsPerLongEdge
    );
    const motif = DIEM_ARTWORK.motifMm;
    const horizontal = [];
    for (let x = inset + pitch / 2; x < canvas.widthMm - inset; x += pitch) {
        horizontal.push(x);
    }
    const vertical = [];
    for (let y = inset + pitch / 2; y < canvas.heightMm - inset; y += pitch) {
        vertical.push(y);
    }
    const corner = 34;
    const corners = [
        [inset, inset, 1, 1],
        [canvas.widthMm - inset, inset, -1, 1],
        [inset, canvas.heightMm - inset, 1, -1],
        [canvas.widthMm - inset, canvas.heightMm - inset, -1, -1]
    ];
    return (
        <React.Fragment>
            <Rect
                x={inset}
                y={inset}
                width={canvas.widthMm - inset * 2}
                height={canvas.heightMm - inset * 2}
                fill="none"
                stroke={COLORS.red}
                strokeWidth={1.35}
            />
            <Rect
                x={inset + 6}
                y={inset + 6}
                width={canvas.widthMm - (inset + 6) * 2}
                height={canvas.heightMm - (inset + 6) * 2}
                fill="none"
                stroke={COLORS.gold}
                strokeWidth={0.5}
            />
            {horizontal
                .filter(x => intersectsView(x - motif, inset - motif, motif * 2, motif * 2, view))
                .map(x => <DiemMotif key={`diem-top-${x}`} x={x} y={inset + 3} size={motif} />)}
            {horizontal
                .filter(x => intersectsView(
                    x - motif,
                    canvas.heightMm - inset - motif,
                    motif * 2,
                    motif * 2,
                    view
                ))
                .map(x => (
                    <DiemMotif
                        key={`diem-bottom-${x}`}
                        x={x}
                        y={canvas.heightMm - inset - 3}
                        size={motif}
                    />
                ))}
            {vertical
                .filter(y => intersectsView(inset - motif, y - motif, motif * 2, motif * 2, view))
                .map(y => <DiemMotif key={`diem-left-${y}`} x={inset + 3} y={y} size={motif} />)}
            {vertical
                .filter(y => intersectsView(
                    canvas.widthMm - inset - motif,
                    y - motif,
                    motif * 2,
                    motif * 2,
                    view
                ))
                .map(y => (
                    <DiemMotif
                        key={`diem-right-${y}`}
                        x={canvas.widthMm - inset - 3}
                        y={y}
                        size={motif}
                    />
                ))}
            {corners
                .filter(([x, y]) => intersectsView(x - corner, y - corner, corner * 2, corner * 2, view))
                .map(([x, y, dx, dy], index) => (
                    <React.Fragment key={`corner-${index}`}>
                        <Path
                            d={`M ${x + dx * corner} ${y + dy * 3} H ${x + dx * 3} V ${y + dy * corner}`}
                            fill="none"
                            stroke={COLORS.gold}
                            strokeWidth={1.1}
                        />
                        <Path
                            d={`M ${x + dx * (corner - 7)} ${y + dy * 9} H ${x + dx * 9} V ${y + dy * (corner - 7)}`}
                            fill="none"
                            stroke={COLORS.red}
                            strokeWidth={0.55}
                        />
                        <DiemMotif x={x + dx * 14} y={y + dy * 14} size={10} />
                    </React.Fragment>
                ))}
        </React.Fragment>
    );
}

function ScrollBanner({ centerX, y, width, height, familyName }) {
    const x = centerX - width / 2;
    const rollWidth = clampValue(height * 0.36, 30, 64);
    const plaqueX = x + rollWidth * 0.72;
    const plaqueWidth = width - rollWidth * 1.44;
    const bandHeight = Math.max(8, height * 0.09);
    const titleSize = clampValue(height * 0.22, 13, 42);
    const familySize = clampValue(height * 0.3, 17, 58);
    const motifPitch = Math.max(26, plaqueWidth / 28);
    const motifs = [];
    for (let mx = plaqueX + motifPitch / 2; mx < plaqueX + plaqueWidth; mx += motifPitch) {
        motifs.push(mx);
    }
    const roll = rollX => (
        <React.Fragment key={`roll-${rollX}`}>
            <Rect
                x={rollX}
                y={y + height * 0.08}
                width={rollWidth}
                height={height * 0.84}
                rx={rollWidth * 0.18}
                ry={rollWidth * 0.18}
                fill="#991b1b"
                stroke={COLORS.gold}
                strokeWidth={Math.max(1, height * 0.012)}
            />
            <Ellipse
                cx={rollX + rollWidth / 2}
                cy={y + height * 0.08}
                rx={rollWidth / 2}
                ry={height * 0.055}
                fill="#d4a017"
                stroke={COLORS.gold}
                strokeWidth={0.7}
            />
            <Ellipse
                cx={rollX + rollWidth / 2}
                cy={y + height * 0.92}
                rx={rollWidth / 2}
                ry={height * 0.055}
                fill="#d4a017"
                stroke={COLORS.gold}
                strokeWidth={0.7}
            />
            {[0.3, 0.5, 0.7].map(ratio => (
                <Line
                    key={`roll-line-${ratio}`}
                    x1={rollX + rollWidth * ratio}
                    y1={y + height * 0.14}
                    x2={rollX + rollWidth * ratio}
                    y2={y + height * 0.86}
                    stroke="#f3d27a"
                    strokeWidth={0.7}
                    opacity={0.8}
                />
            ))}
            <Circle
                cx={rollX + rollWidth / 2}
                cy={y + height / 2}
                r={rollWidth * 0.24}
                fill="#fff3d6"
                stroke={COLORS.gold}
                strokeWidth={0.8}
            />
            <DiemMotif x={rollX + rollWidth / 2} y={y + height / 2} size={rollWidth * 0.42} />
        </React.Fragment>
    );

    return (
        <React.Fragment>
            <Rect
                x={plaqueX + 3}
                y={y + 4}
                width={plaqueWidth}
                height={height}
                rx={height * 0.08}
                ry={height * 0.08}
                fill="#7c2d12"
                opacity={0.18}
            />
            <Rect
                x={plaqueX}
                y={y}
                width={plaqueWidth}
                height={height}
                rx={height * 0.08}
                ry={height * 0.08}
                fill="#fff6dc"
                stroke={COLORS.gold}
                strokeWidth={Math.max(1.4, height * 0.016)}
            />
            <Rect
                x={plaqueX + 5}
                y={y + 5}
                width={plaqueWidth - 10}
                height={height - 10}
                rx={height * 0.06}
                ry={height * 0.06}
                fill="none"
                stroke={COLORS.red}
                strokeWidth={0.65}
            />
            <Rect x={plaqueX} y={y} width={plaqueWidth} height={bandHeight} fill="#991b1b" />
            <Rect
                x={plaqueX}
                y={y + height - bandHeight}
                width={plaqueWidth}
                height={bandHeight}
                fill="#991b1b"
            />
            {motifs.map(mx => (
                <React.Fragment key={`scroll-motif-${mx}`}>
                    <DiemMotif x={mx} y={y + bandHeight / 2} size={bandHeight * 0.72} />
                    <DiemMotif
                        x={mx}
                        y={y + height - bandHeight / 2}
                        size={bandHeight * 0.72}
                    />
                </React.Fragment>
            ))}
            {roll(x)}
            {roll(x + width - rollWidth)}
            <Circle
                cx={centerX}
                cy={y + bandHeight / 2}
                r={bandHeight * 0.42}
                fill="#fff6dc"
                stroke={COLORS.gold}
                strokeWidth={0.8}
            />
            <Circle cx={centerX} cy={y + bandHeight / 2} r={bandHeight * 0.16} fill={COLORS.red} />
            <Text
                x={centerX}
                y={y + height * 0.42}
                style={{
                    fontFamily: 'TraditionalGenealogySerif',
                    fontSize: titleSize,
                    fontWeight: 700,
                    fill: '#b00000',
                    textAnchor: 'middle',
                    letterSpacing: titleSize * 0.18
                }}
            >
                GIA PHẢ
            </Text>
            <Text
                x={centerX}
                y={y + height * 0.76}
                style={{
                    fontFamily: 'TraditionalGenealogySerif',
                    fontSize: familySize,
                    fontWeight: 700,
                    fill: '#b00000',
                    textAnchor: 'middle',
                    letterSpacing: familySize * 0.08
                }}
            >
                {familyName}
            </Text>
        </React.Fragment>
    );
}

function CoupletColumn({ x, y, width, height, text }) {
    const words = String(text).split(/\s+/).filter(Boolean);
    const fontSize = clampValue(width * 0.36, 8, 10.5);
    const blockHeight = Math.min(height - 36, words.length * fontSize * 3.4);
    const startY = y + (height - blockHeight) / 2;
    const step = words.length > 1 ? blockHeight / (words.length - 1) : 0;
    return (
        <React.Fragment>
            <Rect
                x={x}
                y={y}
                width={width}
                height={height}
                rx={3}
                ry={3}
                fill="#991b1b"
                stroke={COLORS.gold}
                strokeWidth={1}
            />
            <Rect
                x={x + 2.5}
                y={y + 2.5}
                width={width - 5}
                height={height - 5}
                rx={2}
                ry={2}
                fill="none"
                stroke="#f3d27a"
                strokeWidth={0.45}
            />
            <DiemMotif x={x + width / 2} y={y + 13} size={9} />
            <DiemMotif x={x + width / 2} y={y + height - 13} size={9} />
            {words.map((word, index) => (
                <Text
                    key={`couplet-${index}`}
                    x={x + width / 2}
                    y={startY + index * step + fontSize * 0.36}
                    style={{
                        fontFamily: 'TraditionalGenealogySerif',
                        fontSize,
                        fontWeight: 700,
                        fill: '#ffe9a8',
                        textAnchor: 'middle'
                    }}
                >
                    {word}
                </Text>
            ))}
        </React.Fragment>
    );
}

function PineTree({ x, y, width, height, flip = false }) {
    const transform = flip
        ? `translate(${x + width} ${y}) scale(${-width / 100} ${height / 100})`
        : `translate(${x} ${y}) scale(${width / 100} ${height / 100})`;
    const tiers = [
        [38, 34, 30],
        [34, 48, 38],
        [40, 62, 44],
        [46, 76, 48]
    ];
    return (
        <React.Fragment>
            <Path
                d="M50 100 C47 78 43 58 37 40 C34 31 29 24 22 18"
                transform={transform}
                fill="none"
                stroke="#6b4423"
                strokeWidth={3.2}
                strokeLinecap="round"
                opacity={0.72}
            />
            <Path
                d="M45 72 C58 66 70 66 84 72 M42 56 C56 49 69 48 82 53 M38 42 C50 34 62 32 76 36"
                transform={transform}
                fill="none"
                stroke="#6b4423"
                strokeWidth={2}
                strokeLinecap="round"
                opacity={0.68}
            />
            {tiers.map(([cx, cy, spread], tierIndex) => (
                <React.Fragment key={`pine-tier-${tierIndex}`}>
                    {[-1, -0.66, -0.33, 0, 0.33, 0.66, 1].map((ratio, needleIndex) => (
                        <Line
                            key={`pine-needle-${tierIndex}-${needleIndex}`}
                            x1={cx}
                            y1={cy}
                            x2={cx + ratio * spread}
                            y2={cy + 7 + Math.abs(ratio) * 5}
                            transform={transform}
                            stroke="#2f5d3a"
                            strokeWidth={1.55}
                            strokeLinecap="round"
                            opacity={0.62}
                        />
                    ))}
                    <Path
                        d={`M ${cx - spread} ${cy + 10} Q ${cx} ${cy - 5} ${cx + spread} ${cy + 10}`}
                        transform={transform}
                        fill="none"
                        stroke="#3d7350"
                        strokeWidth={1.7}
                        opacity={0.58}
                    />
                </React.Fragment>
            ))}
        </React.Fragment>
    );
}

function TraditionalArtwork({ document, view }) {
    const { layout, config } = document;
    const { canvas } = layout;
    const outputWidthMm = view.outputWidthMm ?? view.width;
    const outputHeightMm = view.outputHeightMm ?? view.height;
    const centerX = canvas.widthMm / 2;
    const isContinuousPoster = view.outputWidthMm != null;
    const artworkScaleX = isContinuousPoster ? outputWidthMm / canvas.widthMm : 1;
    const artworkScaleY = isContinuousPoster ? outputHeightMm / canvas.heightMm : 1;
    const artworkLocalX = x => (x - view.x) * artworkScaleX;
    const artworkLocalY = y => (y - view.y) * artworkScaleY;
    const centeredArtworkLeft = artworkWidthMm =>
        artworkLocalX(centerX - artworkWidthMm / 2);

    const {
        dragonPairWidthMm,
        dragonPairHeightMm,
        dragonPairYOffsetMm,
        headerWidthMm,
        headerHeightMm,
        headerYOffsetMm
    } = computeHeaderArtworkLayout(canvas.widthMm, config);
    const firstCardY = layout.cards.reduce(
        (top, card) => Math.min(top, card.y),
        Infinity
    );
    const visibleHeaderBottomMm = config.decoration.hoanhPhi
        ? headerYOffsetMm + headerHeightMm
        : config.decoration.dragon
            ? dragonPairYOffsetMm + dragonPairHeightMm
            : config.layout.headerMm;
    const branchTitleY = Number.isFinite(firstCardY)
        ? (visibleHeaderBottomMm + firstCardY) / 2 + 1.5
        : null;
    const isLarge = config.printProfile === 'large-1000'
        || layout.stats.memberCount >= 1000;

    // Scenic backgrounds are tiled at a fixed physical size instead of
    // being stretched over a multi-metre canvas (which turned a 1920px
    // painting into a few dots per inch and distorted it).
    const backgroundTileWidthMm = clampValue(canvas.heightMm * 1.55, 850, 1600);
    const backgroundTileHeightMm = backgroundTileWidthMm * 9 / 16;
    const backgroundXs = tiledStarts(
        canvas.widthMm, backgroundTileWidthMm, view.x, view.width
    );
    const backgroundYs = tiledStarts(
        canvas.heightMm, backgroundTileHeightMm, view.y, view.height
    );

    let patternTileMm = clampValue(canvas.heightMm * 0.34, 220, 360);
    while (canvas.widthMm / patternTileMm > 28) patternTileMm *= 1.5;
    const patternXs = tiledStarts(canvas.widthMm, patternTileMm, view.x, view.width);
    const patternYs = tiledStarts(canvas.heightMm, patternTileMm, view.y, view.height);

    const watermarkRatio = config.decoration.watermark === 'phoenix'
        ? 1200 / 1502
        : 1602 / 731;
    const watermarkWidthMm = clampValue(
        canvas.heightMm * 0.58 * watermarkRatio,
        420,
        980
    );
    const watermarkHeightMm = watermarkWidthMm / watermarkRatio;
    const watermarkOpacity = isLarge
        ? (config.decoration.watermark === 'phoenix' ? 0.04 : 0.065)
        : (config.decoration.watermark === 'phoenix' ? 0.06 : 0.11);
    const watermarkStepMm = Math.max(1500, watermarkWidthMm * 1.75);
    const watermarkCenters = [];
    for (
        let cx = watermarkStepMm / 2;
        cx < canvas.widthMm + watermarkStepMm / 2;
        cx += watermarkStepMm
    ) {
        watermarkCenters.push(Math.min(cx, canvas.widthMm - watermarkWidthMm / 2));
    }
    if (!watermarkCenters.length) watermarkCenters.push(centerX);

    const coupletY = 16;
    const coupletHeight = Math.max(120, canvas.heightMm - 32);
    const pineHeightMm = clampValue(headerHeightMm * 1.05, 92, 210);
    const pineWidthMm = pineHeightMm * 0.86;
    const pineY = Math.max(14, headerYOffsetMm - pineHeightMm * 0.04);
    const pineLeftX = centerX - headerWidthMm / 2 - pineWidthMm - 46;
    const pineRightX = centerX + headerWidthMm / 2 + 46;

    // On A0 assembly sheets only the cards/connectors that intersect the
    // sheet are emitted.  Rendering all 1000+ cards on every one of 30+
    // sheets was the main export-time and file-size cost.
    const visibleCards = layout.cards.filter(card =>
        intersectsView(card.x, card.y, card.width, card.height, view, 2)
    );
    const visibleConnectors = layout.connectors.filter(connector => {
        const xs = [
            connector.parentJoin.x,
            connector.busLeft,
            connector.busRight,
            ...connector.childCenters.map(child => child.x)
        ];
        const ys = [
            connector.parentJoin.y,
            connector.childBusY,
            ...connector.childCenters.map(child => child.y)
        ];
        return intersectsView(
            Math.min(...xs),
            Math.min(...ys),
            Math.max(...xs) - Math.min(...xs),
            Math.max(...ys) - Math.min(...ys),
            view,
            2
        );
    });
    const visibleSpouseConnectors = layout.spouseConnectors.filter(connector =>
        intersectsView(
            Math.min(connector.x1, connector.x2),
            Math.min(connector.y1, connector.y2),
            Math.abs(connector.x2 - connector.x1),
            Math.abs(connector.y2 - connector.y1),
            view,
            2
        )
    );
    const visibleBranchLabels = layout.branchLabels.filter(label =>
        intersectsView(label.x - label.width / 2, label.y - 7, label.width, 14, view, 2)
    );
    const dragonVisible = config.decoration.dragon
        && document.printAssets?.dragonPairPng
        && intersectsView(
            centerX - dragonPairWidthMm / 2,
            dragonPairYOffsetMm,
            dragonPairWidthMm,
            dragonPairHeightMm,
            view
        );
    const footerFontMm = clampValue(canvas.widthMm / 1100, 3.1, 9);

    return (
        <View
            style={{
                position: 'relative',
                width: mmToPt(outputWidthMm),
                height: mmToPt(outputHeightMm),
                backgroundColor: config.decoration.background ? COLORS.paper : '#ffffff'
            }}
        >
            {dragonVisible && (
                <Image
                    src={document.printAssets.dragonPairPng}
                    style={{
                        position: 'absolute',
                        left: mmToPt(centeredArtworkLeft(dragonPairWidthMm)),
                        top: mmToPt(artworkLocalY(dragonPairYOffsetMm)),
                        width: mmToPt(dragonPairWidthMm * artworkScaleX),
                        height: mmToPt(dragonPairHeightMm * artworkScaleY)
                    }}
                />
            )}
            <Svg
                fixed
                width={mmToPt(outputWidthMm)}
                height={mmToPt(outputHeightMm)}
                viewBox={`${view.x} ${view.y} ${view.width} ${view.height}`}
                preserveAspectRatio="none"
            >
            {config.decoration.background && document.printAssets?.backgroundPng && (
                <React.Fragment>
                    {backgroundYs.map(y => backgroundXs.map(x => (
                        <Image
                            key={`background-${x}-${y}`}
                            src={document.printAssets.backgroundPng}
                            x={x}
                            y={y}
                            width={backgroundTileWidthMm}
                            height={backgroundTileHeightMm}
                            opacity={isLarge ? 0.07 : 0.1}
                            preserveAspectRatio="none"
                        />
                    )))}
                </React.Fragment>
            )}
            {config.decoration.background && document.printAssets?.patternPng && (
                <React.Fragment>
                    {patternYs.map(y => patternXs.map(x => (
                        <Image
                            key={`pattern-${x}-${y}`}
                            src={document.printAssets.patternPng}
                            x={x}
                            y={y}
                            width={patternTileMm}
                            height={patternTileMm}
                            opacity={isLarge ? 0.04 : 0.07}
                            preserveAspectRatio="none"
                        />
                    )))}
                </React.Fragment>
            )}
            {config.decoration.watermark !== 'none' && document.printAssets?.watermarkPng && (
                <React.Fragment>
                    {watermarkCenters
                        .filter(cx => intersectsView(
                            cx - watermarkWidthMm / 2,
                            (canvas.heightMm - watermarkHeightMm) / 2,
                            watermarkWidthMm,
                            watermarkHeightMm,
                            view
                        ))
                        .map(cx => (
                            <Image
                                key={`watermark-${cx}`}
                                src={document.printAssets.watermarkPng}
                                x={cx - watermarkWidthMm / 2}
                                y={(canvas.heightMm - watermarkHeightMm) / 2}
                                width={watermarkWidthMm}
                                height={watermarkHeightMm}
                                opacity={watermarkOpacity}
                            />
                        ))}
                </React.Fragment>
            )}
            {config.decoration.pinePair && (
                <React.Fragment>
                    {pineLeftX > config.layout.marginMm
                        && intersectsView(pineLeftX, pineY, pineWidthMm, pineHeightMm, view) && (
                        <PineTree
                            x={pineLeftX}
                            y={pineY}
                            width={pineWidthMm}
                            height={pineHeightMm}
                        />
                    )}
                    {pineRightX + pineWidthMm < canvas.widthMm - config.layout.marginMm
                        && intersectsView(pineRightX, pineY, pineWidthMm, pineHeightMm, view) && (
                        <PineTree
                            x={pineRightX}
                            y={pineY}
                            width={pineWidthMm}
                            height={pineHeightMm}
                            flip
                        />
                    )}
                </React.Fragment>
            )}
            {config.decoration.frame && config.decoration.diem !== false && (
                <DiemBorder canvas={canvas} view={view} />
            )}
            {config.decoration.frame && config.decoration.diem === false && (
                <React.Fragment>
                    <Rect
                        x={7}
                        y={7}
                        width={canvas.widthMm - 14}
                        height={canvas.heightMm - 14}
                        fill="none"
                        stroke={COLORS.red}
                        strokeWidth={1.2}
                    />
                    <Rect
                        x={12}
                        y={12}
                        width={canvas.widthMm - 24}
                        height={canvas.heightMm - 24}
                        fill="none"
                        stroke={COLORS.gold}
                        strokeWidth={0.45}
                    />
                </React.Fragment>
            )}
            {config.decoration.couplet && (
                <React.Fragment>
                    {intersectsView(
                        COUPLET_ARTWORK.insetMm,
                        coupletY,
                        COUPLET_ARTWORK.widthMm,
                        coupletHeight,
                        view
                    ) && (
                        <CoupletColumn
                            x={COUPLET_ARTWORK.insetMm}
                            y={coupletY}
                            width={COUPLET_ARTWORK.widthMm}
                            height={coupletHeight}
                            text={config.decoration.coupletLeft || COUPLET_ARTWORK.leftText}
                        />
                    )}
                    {intersectsView(
                        canvas.widthMm - COUPLET_ARTWORK.insetMm - COUPLET_ARTWORK.widthMm,
                        coupletY,
                        COUPLET_ARTWORK.widthMm,
                        coupletHeight,
                        view
                    ) && (
                        <CoupletColumn
                            x={canvas.widthMm - COUPLET_ARTWORK.insetMm - COUPLET_ARTWORK.widthMm}
                            y={coupletY}
                            width={COUPLET_ARTWORK.widthMm}
                            height={coupletHeight}
                            text={config.decoration.coupletRight || COUPLET_ARTWORK.rightText}
                        />
                    )}
                </React.Fragment>
            )}
            {config.decoration.hoanhPhi && intersectsView(
                centerX - headerWidthMm / 2,
                headerYOffsetMm,
                headerWidthMm,
                headerHeightMm,
                view
            ) && (
                <ScrollBanner
                    centerX={centerX}
                    y={headerYOffsetMm}
                    width={headerWidthMm}
                    height={headerHeightMm}
                    familyName={String(config.familyName || 'HỌ LÊ CÔNG').toLocaleUpperCase('vi')}
                />
            )}
            {config.branchTitle && branchTitleY !== null && (
                <Text
                    x={centerX}
                    y={branchTitleY}
                    style={{
                        fontFamily: 'TraditionalGenealogySerif',
                        fontSize: clampValue(headerWidthMm / 55, 10, 22),
                        fontWeight: 700,
                        fill: COLORS.branchLabel,
                        textAnchor: 'middle'
                    }}
                >
                    {config.branchTitle}
                </Text>
            )}
            <Text
                x={centerX}
                y={canvas.heightMm - Math.max(12, footerFontMm + 5)}
                style={{
                    fontFamily: 'TraditionalGenealogySerif',
                    fontSize: footerFontMm,
                    fill: COLORS.muted,
                    textAnchor: 'middle'
                }}
            >
                {`${layout.stats.memberCount} thành viên • ${layout.stats.generationCount} thế hệ • Tổng phả`}
            </Text>
            {visibleConnectors.map((connector, index) => {
                const path = [
                    `M ${connector.parentJoin.x} ${connector.parentJoin.y} V ${connector.childBusY}`,
                    ...(connector.busRight > connector.busLeft
                        ? [`M ${connector.busLeft} ${connector.childBusY} H ${connector.busRight}`]
                        : []),
                    ...connector.childCenters.map(child =>
                        `M ${child.x} ${connector.childBusY} V ${child.y}`
                    )
                ].join(' ');
                return (
                    <Path
                        key={`parent-family-${connector.parentIds.join('-')}-${index}`}
                        d={path}
                        stroke={COLORS.gold}
                        strokeWidth={0.45}
                        opacity={0.9}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        fill="none"
                    />
                );
            })}
            {visibleSpouseConnectors.map((connector, index) => (
                <Path
                    key={`spouse-${connector.memberA}-${connector.memberB}-${index}`}
                    d={`M ${connector.x1} ${connector.y1} L ${connector.x2} ${connector.y2}`}
                    stroke={COLORS.red}
                    strokeWidth={0.65}
                    fill="none"
                />
            ))}
            {visibleBranchLabels.map(label => {
                const labelText = label.text.toLocaleUpperCase('vi');
                const labelFontMm = Math.min(
                    9,
                    (label.width - 10) / Math.max(1, Array.from(labelText).length * 0.62)
                );
                return (
                    <React.Fragment key={`branch-${label.id}`}>
                        <Rect
                            x={label.x - label.width / 2}
                            y={label.y - 7}
                            width={label.width}
                            height={14}
                            rx={2}
                            ry={2}
                            fill="#b91c1c"
                            stroke="#b91c1c"
                            strokeWidth={0.35}
                        />
                        <Text
                            x={label.x}
                            y={label.y + labelFontMm * 0.36}
                            style={{
                                fontFamily: 'TraditionalGenealogySerif',
                                fontSize: labelFontMm,
                                fontWeight: 800,
                                fill: '#fff200',
                                textAnchor: 'middle'
                            }}
                        >
                            {labelText}
                        </Text>
                    </React.Fragment>
                );
            })}
            {visibleCards.map((card, index) => memberCard(card, config, index))}
            </Svg>
        </View>
    );
}

function TilePage({ document, tile, pageCount }) {
    const { paper, viewport, safeMarginMm } = tile;
    const pageWidthPt = mmToPt(paper.widthMm);
    const pageHeightPt = mmToPt(paper.heightMm);
    const usableWidthMm = paper.widthMm - safeMarginMm * 2;
    const usableHeightMm = paper.heightMm - safeMarginMm * 2;

    return (
        <Page
            key={`tile-${tile.pageNumber}`}
            size={[pageWidthPt, pageHeightPt]}
            style={{
                fontFamily: 'TraditionalGenealogySerif',
                backgroundColor: COLORS.paper
            }}
        >
            <Svg fixed width={pageWidthPt} height={pageHeightPt} viewBox={`0 0 ${paper.widthMm} ${paper.heightMm}`}>
                <Rect x={0} y={0} width={paper.widthMm} height={paper.heightMm} fill={COLORS.paper} />
                {/* Assembly guides only: the poster's own đường diềm is
                    drawn once on the full canvas and clipped per sheet, so
                    a decorative frame on every sheet would repeat inside
                    the finished poster. */}
                <Rect
                    x={safeMarginMm}
                    y={safeMarginMm}
                    width={usableWidthMm}
                    height={usableHeightMm}
                    fill="none"
                    stroke={COLORS.red}
                    strokeWidth={0.35}
                    strokeDasharray="4 3"
                    opacity={0.55}
                />
                <Text
                    x={paper.widthMm / 2}
                    y={paper.heightMm - 8}
                    style={{
                        fontFamily: 'TraditionalGenealogySerif',
                        fontSize: 3,
                        fill: COLORS.muted,
                        textAnchor: 'middle'
                    }}
                >
                    {`Tờ ${tile.row}-${tile.column} • ${tile.pageNumber}/${pageCount} • Chồng mép ${tile.overlapMm} mm`}
                </Text>
                {[
                    [safeMarginMm, safeMarginMm],
                    [paper.widthMm - safeMarginMm, safeMarginMm],
                    [safeMarginMm, paper.heightMm - safeMarginMm],
                    [paper.widthMm - safeMarginMm, paper.heightMm - safeMarginMm]
                ].map(([x, y], index) => (
                    <Path
                        key={`registration-${index}`}
                        d={`M ${x - 3} ${y} H ${x + 3} M ${x} ${y - 3} V ${y + 3}`}
                        stroke={COLORS.red}
                        strokeWidth={0.35}
                    />
                ))}
            </Svg>
            <View
                style={{
                    position: 'absolute',
                    left: mmToPt(safeMarginMm),
                    top: mmToPt(safeMarginMm),
                    width: mmToPt(usableWidthMm),
                    height: mmToPt(usableHeightMm)
                }}
            >
                <TraditionalArtwork
                    document={document}
                    view={{
                        x: viewport.x,
                        y: viewport.y,
                        width: viewport.width,
                        height: viewport.height
                    }}
                />
            </View>
        </Page>
    );
}

function TraditionalPdfDocument({ document, plan }) {
    if (plan.mode === 'tiles') {
        return (
            <Document title="Phả đồ truyền thống - Tổng thể" author="Family App">
                {plan.tiles.map(tile => (
                    <TilePage
                        key={`tile-${tile.pageNumber}`}
                        document={document}
                        tile={tile}
                        pageCount={plan.grid.pageCount}
                    />
                ))}
            </Document>
        );
    }

    const {
        widthMm,
        heightMm,
        contentWidthMm = widthMm,
        contentHeightMm = heightMm
    } = plan.page;
    return (
        <Document title="Phả đồ truyền thống - Tổng thể" author="Family App">
            <Page
                size={[mmToPt(widthMm), mmToPt(heightMm)]}
                style={{
                    fontFamily: 'TraditionalGenealogySerif',
                    backgroundColor: COLORS.paper
                }}
            >
                <TraditionalArtwork
                    document={document}
                    view={{
                        x: 0,
                        y: 0,
                        width: contentWidthMm,
                        height: contentHeightMm,
                        outputWidthMm: widthMm,
                        outputHeightMm: heightMm
                    }}
                />
            </Page>
        </Document>
    );
}

export async function createTraditionalGenealogyPdfBlob(document, plan) {
    await loadTraditionalAssetsModule();
    if (!document?.integrity?.allSourceMembersHaveCards) {
        throw new Error('Dữ liệu chưa được bố trí đầy đủ; PDF không được tạo để tránh bỏ sót thành viên.');
    }
    if (!plan || plan.memberCount !== document.layout.stats.memberCount) {
        throw new Error('Kế hoạch xuất PDF không khớp dữ liệu bố trí.');
    }
    if (plan.mode === 'continuous' && !plan.page.withinPdfPageLimit) {
        throw new Error('Bản liên tục vượt giới hạn kích thước một trang PDF. Hãy chọn chế độ chia nhiều tờ A0.');
    }

    if (document.config.decoration.dragon) {
        const dragonPairPng = await loadDragonPairDataUrl();
        if (!dragonPairPng) throw new Error('Không thể nạp họa tiết rồng đôi.');
        document.printAssets = {
            ...(document.printAssets || {}),
            dragonPairPng
        };
    }

    if (document.config.decoration.watermark === 'dragon') {
        const watermarkPng = await loadDragonWatermarkDataUrl();
        if (!watermarkPng) throw new Error('Không thể nạp hình nền rồng chi tiết.');
        document.printAssets = {
            ...(document.printAssets || {}),
            watermarkPng
        };
    } else if (document.config.decoration.watermark === 'phoenix') {
        const watermarkPng = await loadPhoenixWatermarkDataUrl();
        if (!watermarkPng) throw new Error('Không thể nạp hình nền phượng chi tiết.');
        document.printAssets = {
            ...(document.printAssets || {}),
            watermarkPng
        };
    }

    if (document.config.decoration.background && document.config.decoration.backgroundPreset) {
        const backgroundPng = await loadRasterWebpDataUrl(
            getImportedBackgroundPath(document.config.decoration.backgroundPreset)
        );
        if (!backgroundPng) throw new Error('Không thể nạp nền trang ảnh.');
        document.printAssets = {
            ...(document.printAssets || {}),
            backgroundPng
        };
    }

    if (document.config.decoration.background && document.config.decoration.pattern !== 'none') {
        const patternPng = await loadPatternDataUrl(document.config.decoration.pattern);
        if (patternPng) {
            document.printAssets = {
                ...(document.printAssets || {}),
                patternPng
            };
        }
    }

    return pdf(<TraditionalPdfDocument document={document} plan={plan} />).toBlob();
}
