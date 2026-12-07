import React from 'react';
import {
    Document,
    Font,
    Image,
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
    width: 450,
    height: 154,
    maxWidthMm: 180,
    topOffsetMm: 18
};
let TRADITIONAL_HEADER_ARTWORK = {
    src: '/mascot/hoanhphi.png',
    width: 800,
    height: 500,
    maxWidthMm: 590,
    displayHeightScale: 0.9,
    topOffsetMm: 22
};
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
            const readAsset = name => {
                const declaration = `export const ${name}`;
                const declarationIndex = source.indexOf(declaration);
                if (declarationIndex < 0) {
                    throw new Error(`Không tìm thấy khai báo ${name} trong assets.mjs.`);
                }
                const objectEnd = source.indexOf('});', declarationIndex);
                const objectSource = source.slice(declarationIndex, objectEnd < 0 ? undefined : objectEnd);
                const match = objectSource.match(/src:\s*['"]([^'"]+)['"]/);
                if (!match) {
                    throw new Error(`Không tìm thấy đường dẫn ${name} trong assets.mjs.`);
                }
                return match[1];
            };
            return {
                headerSrc: readAsset('TRADITIONAL_HEADER_ARTWORK'),
                dragonSrc: readAsset('DRAGON_PAIR_ARTWORK')
            };
        })().catch(error => {
            traditionalAssetsPromise = null;
            throw error;
        });
    }
    const assets = await traditionalAssetsPromise;
    TRADITIONAL_HEADER_ARTWORK = { ...TRADITIONAL_HEADER_ARTWORK, src: assets.headerSrc };
    DRAGON_PAIR_ARTWORK = { ...DRAGON_PAIR_ARTWORK, src: assets.dragonSrc };
    computeHeaderArtworkLayout = (canvasWidthMm, config) => {
        const marginMm = config?.layout?.marginMm ?? 24;
        const baseHeaderMm = config?.layout?.headerMm ?? 112;
        const availableWidthMm = Math.max(1, canvasWidthMm - marginMm * 2);
        const hasHoanhPhi = Boolean(config?.decoration?.hoanhPhi);
        const hasDragon = Boolean(config?.decoration?.dragon);
        const dragonPairWidthMm = Math.min(DRAGON_PAIR_ARTWORK.maxWidthMm, availableWidthMm);
        const dragonPairHeightMm = dragonPairWidthMm * DRAGON_PAIR_ARTWORK.height / DRAGON_PAIR_ARTWORK.width;
        const dragonPairYOffsetMm = DRAGON_PAIR_ARTWORK.topOffsetMm;
        const headerWidthMm = Math.min(TRADITIONAL_HEADER_ARTWORK.maxWidthMm, availableWidthMm);
        const headerHeightMm = headerWidthMm * TRADITIONAL_HEADER_ARTWORK.height / TRADITIONAL_HEADER_ARTWORK.width
            * TRADITIONAL_HEADER_ARTWORK.displayHeightScale;
        const headerScale = headerWidthMm / TRADITIONAL_HEADER_ARTWORK.width;
        const headerYOffsetMm = hasDragon
            ? dragonPairYOffsetMm + dragonPairHeightMm + 6
            : TRADITIONAL_HEADER_ARTWORK.topOffsetMm;
        const titleY = hasDragon
            ? dragonPairYOffsetMm + dragonPairHeightMm + 26
            : 37;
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
import vietnameseSerifFont from '../../fonts/NotoSerif-Vietnamese.ttf';
import charmFont from '../../fonts/name-charm-400.ttf';
import cormorantFont from '../../fonts/name-cormorant-600.ttf';
import dancingFont from '../../fonts/name-dancing-600.ttf';
import playfairFont from '../../fonts/name-playfair-600.ttf';

const PT_PER_MM = 72 / 25.4;
const mmToPt = value => value * PT_PER_MM;
const NAME_SIZE_INCREASE = 0.25;
let dragonPairDataUrlPromise = null;
let headerArtworkDataUrlPromise = null;
let phoenixAssetDataUrlPromise = null;
let dragonWatermarkDataUrlPromise = null;
let phoenixWatermarkDataUrlPromise = null;
let patternDataUrlPromise = null;
let patternDataUrlKey = '';
let appIconDataUrlPromise = null;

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
        return canvas.toDataURL('image/png');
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

async function loadHeaderArtworkImageDataUrl() {
    if (typeof window === 'undefined') return null;
    const response = await fetch(TRADITIONAL_HEADER_ARTWORK.src, { cache: 'no-store' });
    if (!response.ok) throw new Error(`Không tải được họa tiết hoành phi: ${response.status}`);
    const imageBlob = await response.blob();
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
            if (typeof reader.result !== 'string') {
                reject(new Error('Không thể đọc họa tiết hoành phi.'));
                return;
            }
            resolve(reader.result);
        };
        reader.onerror = () => reject(
            reader.error || new Error('Không thể đọc họa tiết hoành phi.')
        );
        reader.readAsDataURL(imageBlob);
    });
}

function loadDragonPairDataUrl() {
    if (dragonPairDataUrlPromise) return dragonPairDataUrlPromise;
    dragonPairDataUrlPromise = loadDragonPairArtworkDataUrl().catch(error => {
        dragonPairDataUrlPromise = null;
        throw error;
    });
    return dragonPairDataUrlPromise;
}

function loadHeaderArtworkDataUrl() {
    if (headerArtworkDataUrlPromise) return headerArtworkDataUrlPromise;
    headerArtworkDataUrlPromise = loadHeaderArtworkImageDataUrl().catch(error => {
        headerArtworkDataUrlPromise = null;
        throw error;
    });
    return headerArtworkDataUrlPromise;
}

async function loadPhoenixArtworkDataUrl() {
    if (typeof window === 'undefined') return null;
    const response = await fetch('/mascot/phoenix.svg', { cache: 'no-store' });
    if (!response.ok) throw new Error(`Không tải được tài nguyên phượng: ${response.status}`);
    const svgText = await response.text();
    return rasterizeSvgDataUrl(svgText, 800, 500);
}

function loadPhoenixAssetDataUrl() {
    if (!phoenixAssetDataUrlPromise) {
        phoenixAssetDataUrlPromise = loadPhoenixArtworkDataUrl().catch(error => {
            phoenixAssetDataUrlPromise = null;
            throw error;
        });
    }
    return phoenixAssetDataUrlPromise;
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

function loadAppIconDataUrl() {
    if (!appIconDataUrlPromise) {
        appIconDataUrlPromise = loadLocalSvgDataUrl('/icons/app-icon.svg', 512, 512);
    }
    return appIconDataUrlPromise;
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

function TraditionalArtwork({ document, view }) {
    const { layout, config } = document;
    const { canvas } = layout;
    const outputWidthMm = view.outputWidthMm ?? view.width;
    const outputHeightMm = view.outputHeightMm ?? view.height;
    const centerX = canvas.widthMm / 2;
    // Poster liên tục có thể được thu nhỏ để nằm trong giới hạn PDF.
    // Tính tọa độ ảnh trên lớp View theo đúng tỷ lệ đầu ra; không đặt Image
    // trang trí trong Svg vì tọa độ Image SVG không đồng nhất với viewBox của cây.
    const isContinuousPoster = view.outputWidthMm != null;
    const artworkScaleX = isContinuousPoster ? outputWidthMm / canvas.widthMm : 1;
    const artworkScaleY = isContinuousPoster ? outputHeightMm / canvas.heightMm : 1;
    const artworkLocalX = x => (x - view.x) * artworkScaleX;
    const artworkLocalY = y => (y - view.y) * artworkScaleY;

    // Dùng một trục giữa duy nhất cho ảnh trang trí: tâm trang PDF.
    // Với bản PDF liên tục (view bắt đầu từ x = 0 và phủ toàn bộ canvas),
    // trục này cũng chính là tâm phả đồ sau khi áp dụng tỷ lệ thu phóng.
    // Phần hiệu chỉnh giúp ảnh vẫn bám đúng tâm trang nếu view có offset.
    const pageCenterX = outputWidthMm / 2;
    const chartCenterX = artworkLocalX(centerX);
    const centerAxisCorrectionX = pageCenterX - chartCenterX;
    const centeredArtworkLeft = artworkWidthMm =>
        chartCenterX + centerAxisCorrectionX - artworkWidthMm * artworkScaleX / 2;

    const plaqueWidth = Math.min(390, canvas.widthMm - config.layout.marginMm * 2);
    const plaqueX = centerX - plaqueWidth / 2;
    const {
        dragonPairWidthMm,
        dragonPairHeightMm,
        dragonPairYOffsetMm,
        headerWidthMm,
        headerHeightMm,
        headerScale,
        headerYOffsetMm,
        titleY
    } = computeHeaderArtworkLayout(canvas.widthMm, config);
    const firstCardY = layout.cards.reduce(
        (top, card) => Math.min(top, card.y),
        Infinity
    );
    // Khi bật cả họa tiết rồng đôi và hoành phi, xếp dọc rồng đôi ở trên và hoành phi ngay bên dưới.
    const hasHeaderArtwork = config.decoration.hoanhPhi
        && document.printAssets?.headerPng;
    const visibleHeaderBottomMm = hasHeaderArtwork
        ? headerYOffsetMm + headerHeightMm
        : config.decoration.hoanhPhi
            ? titleY + 20
            : config.decoration.dragon
                ? dragonPairYOffsetMm + dragonPairHeightMm
                : config.layout.headerMm;
    const branchTitleY = Number.isFinite(firstCardY)
        ? (visibleHeaderBottomMm + firstCardY) / 2 + 1.5
        : null;
    const watermarkRatio = config.decoration.watermark === 'phoenix'
        ? 1200 / 1502
        : 1602 / 731;
    const watermarkWidthMm = Math.min(
        canvas.widthMm * 0.72,
        canvas.heightMm * 0.72 * watermarkRatio
    );
    const watermarkHeightMm = watermarkWidthMm / watermarkRatio;
    const watermarkOpacity = config.decoration.watermark === 'phoenix' ? 0.06 : 0.11;
    const watermarkYOffsetMm = config.decoration.watermark === 'phoenix' ? 80 : 0;
    const watermarkY = Math.min(
        canvas.heightMm - watermarkHeightMm - 24,
        (canvas.heightMm - watermarkHeightMm) / 2 + watermarkYOffsetMm
    );

    return (
        <View
            style={{
                position: 'relative',
                width: mmToPt(outputWidthMm),
                height: mmToPt(outputHeightMm),
                backgroundColor: config.decoration.background ? COLORS.paper : '#ffffff'
            }}
        >
            {config.decoration.hoanhPhi && document.printAssets?.headerPng && (
                <Image
                    src={document.printAssets.headerPng}
                    style={{
                        position: 'absolute',
                        left: mmToPt(centeredArtworkLeft(headerWidthMm)),
                        top: mmToPt(artworkLocalY(headerYOffsetMm)),
                        width: mmToPt(headerWidthMm * artworkScaleX),
                        height: mmToPt(headerHeightMm * artworkScaleY)
                    }}
                />
            )}
            {config.decoration.dragon && document.printAssets?.dragonPairPng && (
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
                <Image
                    src={document.printAssets.backgroundPng}
                    x={0}
                    y={0}
                    width={canvas.widthMm}
                    height={canvas.heightMm}
                    opacity={0.12}
                    preserveAspectRatio="none"
                />
            )}
            {config.decoration.background && document.printAssets?.patternPng && (
                <>
                    {[
                        [canvas.widthMm * 0.03, canvas.heightMm * 0.14],
                        [canvas.widthMm * 0.75, canvas.heightMm * 0.14],
                        [canvas.widthMm * 0.03, canvas.heightMm * 0.68],
                        [canvas.widthMm * 0.75, canvas.heightMm * 0.68]
                    ].map(([x, y], index) => (
                        <Image
                            key={`pattern-corner-${index}`}
                            src={document.printAssets.patternPng}
                            x={x}
                            y={y}
                            width={canvas.widthMm * 0.22}
                            height={canvas.heightMm * 0.18}
                            opacity={0.09}
                            preserveAspectRatio="none"
                        />
                    ))}
                </>
            )}
            {config.decoration.watermark !== 'none' && document.printAssets?.watermarkPng && (
                <Image
                    src={document.printAssets.watermarkPng}
                    x={(canvas.widthMm - watermarkWidthMm) / 2}
                    y={watermarkY}
                    width={watermarkWidthMm}
                    height={watermarkHeightMm}
                    opacity={watermarkOpacity}
                />
            )}
            {config.decoration.frame && (
                <>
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
                    {document.printAssets?.appIconPng && (
                        <>
                            {[
                                [20, 20],
                                [canvas.widthMm - 50, 20],
                                [20, canvas.heightMm - 50],
                                [canvas.widthMm - 50, canvas.heightMm - 50]
                            ].map(([x, y], index) => (
                                <Image
                                    key={`app-icon-corner-${index}`}
                                    src={document.printAssets.appIconPng}
                                    x={x}
                                    y={y}
                                    width={30}
                                    height={30}
                                    opacity={0.9}
                                />
                            ))}
                        </>
                    )}
                </>
            )}
            {config.decoration.hoanhPhi && document.printAssets?.headerPng && (
                <>
                    {/* Lớp chữ độc lập, được vẽ sau ảnh hoành phi để nổi rõ ở phía trước. */}
                    <Text
                        x={centerX}
                        y={headerYOffsetMm + 168 * headerScale}
                        style={{
                            fontFamily: 'TraditionalGenealogySerif',
                            fontSize: 25 * headerScale,
                            fontWeight: 700,
                            fill: '#b00000',
                            textAnchor: 'middle',
                            stroke: '#fff4d6',
                            strokeWidth: 0.35,
                            paintOrder: 'stroke'
                        }}
                    >
                        GIA PHẢ
                    </Text>
                    <Text
                        x={centerX}
                        y={headerYOffsetMm + 218 * headerScale}
                        style={{
                            fontFamily: 'TraditionalGenealogySerif',
                            fontSize: 27 * headerScale,
                            fontWeight: 700,
                            fill: '#b00000',
                            textAnchor: 'middle',
                            stroke: '#fff4d6',
                            strokeWidth: 0.45,
                            paintOrder: 'stroke'
                        }}
                    >
                        HỌ LÊ CÔNG
                    </Text>
                </>
            )}
            {config.decoration.hoanhPhi && !document.printAssets?.headerPng && (
                <>
                    <Rect
                        x={plaqueX}
                        y={titleY - 20}
                        width={plaqueWidth}
                        height={36}
                        rx={3}
                        ry={3}
                        fill={COLORS.paper}
                        stroke={COLORS.gold}
                        strokeWidth={1.5}
                    />
                    <Rect
                        x={plaqueX + 3}
                        y={titleY - 17}
                        width={plaqueWidth - 6}
                        height={30}
                        rx={2}
                        ry={2}
                        fill="none"
                        stroke={COLORS.red}
                        strokeWidth={0.35}
                    />
                    <Text
                        x={centerX}
                        y={titleY - 10}
                        style={{
                            fontFamily: 'TraditionalGenealogySerif',
                            fontSize: 5.5,
                            fill: '#e60000',
                            textAnchor: 'middle'
                        }}
                    >
                        GIA PHẢ
                    </Text>
                    <Text
                        x={centerX}
                        y={titleY + 1}
                        style={{
                            fontFamily: 'TraditionalGenealogySerif',
                            fontSize: 8,
                            fontWeight: 700,
                            fill: '#e60000',
                            textAnchor: 'middle'
                        }}
                    >
                        HỌ LÊ CÔNG
                    </Text>
                </>
            )}
            {config.branchTitle && branchTitleY !== null && (
                <Text
                    x={centerX}
                    y={branchTitleY}
                    style={{
                        fontFamily: 'TraditionalGenealogySerif',
                        fontSize: 16,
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
                y={canvas.heightMm - 14}
                style={{
                    fontFamily: 'TraditionalGenealogySerif',
                    fontSize: 3.1,
                    fill: COLORS.muted,
                    textAnchor: 'middle'
                }}
            >
                {`${layout.stats.memberCount} thành viên • ${layout.stats.generationCount} thế hệ • Tổng phả`}
            </Text>
            {layout.connectors.map((connector, index) => {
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
            {layout.spouseConnectors.map((connector, index) => (
                <Path
                    key={`spouse-${connector.memberA}-${connector.memberB}-${index}`}
                    d={`M ${connector.x1} ${connector.y1} L ${connector.x2} ${connector.y2}`}
                    stroke={COLORS.red}
                    strokeWidth={0.65}
                    fill="none"
                />
            ))}
            {layout.branchLabels.map(label => (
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
                        y={label.y + 5}
                        style={{
                            fontFamily: 'TraditionalGenealogySerif',
                            fontSize: 15.4,
                            fontWeight: 800,
                            fill: "#fff200",
                            textAnchor: 'middle'
                        }}
                    >
                        {label.text.toLocaleUpperCase('vi')}
                    </Text>
                </React.Fragment>
            ))}
            {layout.cards.map((card, index) => memberCard(card, config, index))}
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
                <Rect
                    x={6}
                    y={6}
                    width={paper.widthMm - 12}
                    height={paper.heightMm - 12}
                    fill="none"
                    stroke={COLORS.red}
                    strokeWidth={1.1}
                />
                <Rect
                    x={10}
                    y={10}
                    width={paper.widthMm - 20}
                    height={paper.heightMm - 20}
                    fill="none"
                    stroke={COLORS.gold}
                    strokeWidth={0.35}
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

    if (document.config.decoration.hoanhPhi) {
        const headerPng = await loadHeaderArtworkDataUrl();
        if (!headerPng) throw new Error('Không thể nạp họa tiết hoành phi rồng chầu mặt nguyệt.');
        document.printAssets = {
            ...(document.printAssets || {}),
            headerPng
        };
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

    if (document.config.decoration.frame) {
        const appIconPng = await loadAppIconDataUrl();
        if (appIconPng) {
            document.printAssets = {
                ...(document.printAssets || {}),
                appIconPng
            };
        }
    }

    return pdf(<TraditionalPdfDocument document={document} plan={plan} />).toBlob();
}
