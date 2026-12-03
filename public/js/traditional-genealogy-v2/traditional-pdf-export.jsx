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
import { TRADITIONAL_HEADER_ARTWORK } from './assets.mjs';
import vietnameseSerifFont from '../../fonts/NotoSerif-Vietnamese.ttf';
import charmFont from '../../fonts/name-charm-400.ttf';
import cormorantFont from '../../fonts/name-cormorant-600.ttf';
import dancingFont from '../../fonts/name-dancing-600.ttf';
import playfairFont from '../../fonts/name-playfair-600.ttf';

const PT_PER_MM = 72 / 25.4;
const mmToPt = value => value * PT_PER_MM;
const NAME_SIZE_INCREASE = 0.25;
let dragonAssetDataUrlPromise = null;
let headerArtworkDataUrlPromise = null;
let phoenixAssetDataUrlPromise = null;
let dragonWatermarkDataUrlPromise = null;
let phoenixWatermarkDataUrlPromise = null;
let patternDataUrlPromise = null;
let patternDataUrlKey = '';
let appIconDataUrlPromise = null;
const traditionalOrnamentDataUrlPromises = new Map();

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

async function loadSvgDragonArtworkDataUrl() {
    if (typeof window === 'undefined') return null;
    const response = await fetch('/mascot/dragon-traditional.svg', { cache: 'no-store' });
    if (!response.ok) throw new Error(`Không tải được tài nguyên rồng: ${response.status}`);
    const svgText = await response.text();
    const parser = new DOMParser();
    const svgDocument = parser.parseFromString(svgText, 'image/svg+xml');
    if (svgDocument.querySelector('parsererror')) throw new Error('Tệp dragon.svg không hợp lệ.');

    const dragonGroup = svgDocument.querySelector('[id="dragon"]');
    if (!dragonGroup) throw new Error('Tệp dragon.svg chưa có thẻ <g id="dragon">.');
    const isolatedSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="700" height="700" viewBox="-190 -120 380 260">${dragonGroup.outerHTML}</svg>`;
    return rasterizeSvgDataUrl(isolatedSvg, 700, 700);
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

function loadSvgDragonDataUrl() {
    if (dragonAssetDataUrlPromise) return dragonAssetDataUrlPromise;
    dragonAssetDataUrlPromise = loadSvgDragonArtworkDataUrl().catch(error => {
        dragonAssetDataUrlPromise = null;
        throw error;
    });
    return dragonAssetDataUrlPromise;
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

async function loadTraditionalOrnamentDataUrl(path) {
    if (typeof window === 'undefined') return null;
    if (traditionalOrnamentDataUrlPromises.has(path)) {
        return traditionalOrnamentDataUrlPromises.get(path);
    }
    const promise = (async () => {
        const response = await fetch(path, { cache: 'no-store' });
        if (!response.ok) throw new Error(`Không tải được tài nguyên trang trí: ${response.status}`);
        const svgText = await response.text();
        if (!/<svg[\s>]/i.test(svgText)) throw new Error('Tài nguyên trang trí không phải SVG hợp lệ.');
        return `data:image/svg+xml;base64,${btoa(svgText)}`;
    })().catch(error => {
        traditionalOrnamentDataUrlPromises.delete(path);
        throw error;
    });
    traditionalOrnamentDataUrlPromises.set(path, promise);
    return promise;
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
        patternDataUrlPromise = loadLocalSvgDataUrl(paths[pattern] || paths.clouds, 800, 800);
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

function memberCard(card, config, index, scrollNameFrame) {
    const member = displayMember(card.member, config.display, card.generation);
    const generationLabel = member.generation === null ? '' : `ĐỜI ${member.generation}`;
    const portrait = card.height > card.width;
    const nameLength = Array.from(member.name).length;
    const nameFontSize = (nameLength > 18 ? 2.4
        : nameLength > 14 ? 2.8
            : 3.2) + NAME_SIZE_INCREASE;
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
                fill={config.decoration.scrollNameFrame
                    ? '#f7f1df'
                    : (config.decoration.background ? COLORS.paper : '#ffffff')}
                stroke={memberBorderColor(card)}
                strokeWidth={0.55}
            />
            {config.decoration.scrollNameFrame && scrollNameFrame && (
                <Image
                    src={scrollNameFrame}
                    x={card.x - 0.8}
                    y={card.y - 0.8}
                    width={card.width + 1.6}
                    height={card.height + 1.6}
                    preserveAspectRatio="none"
                />
            )}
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
                        fill: memberNameColor(card),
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
                        fill: memberNameColor(card),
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
    const titleY = 37;
    const plaqueWidth = Math.min(390, canvas.widthMm - config.layout.marginMm * 2);
    const plaqueX = centerX - plaqueWidth / 2;
    const headerWidthMm = Math.min(
        TRADITIONAL_HEADER_ARTWORK.maxWidthMm,
        Math.max(1, canvas.widthMm - config.layout.marginMm * 2)
    );
    const headerX = (canvas.widthMm - headerWidthMm) / 2;
    const headerHeightMm = headerWidthMm *
        TRADITIONAL_HEADER_ARTWORK.height / TRADITIONAL_HEADER_ARTWORK.width;
    const headerScale = headerWidthMm / TRADITIONAL_HEADER_ARTWORK.width;
    const firstCardY = layout.cards.reduce(
        (top, card) => Math.min(top, card.y),
        Infinity
    );
    const hasHeaderArtwork = config.decoration.hoanhPhi
        && config.decoration.dragon
        && document.printAssets?.headerPng;
    const visibleHeaderBottomMm = hasHeaderArtwork
        ? headerHeightMm
        : config.decoration.hoanhPhi || config.decoration.dragon
            ? titleY + 20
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

    return (
        <Svg
            fixed
            width={mmToPt(outputWidthMm)}
            height={mmToPt(outputHeightMm)}
            viewBox={`${view.x} ${view.y} ${view.width} ${view.height}`}
            preserveAspectRatio="none"
        >
            <Rect
                x={0}
                y={0}
                width={canvas.widthMm}
                height={canvas.heightMm}
                fill={config.decoration.background ? COLORS.paper : '#ffffff'}
            />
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
                            opacity={0.18}
                            preserveAspectRatio="none"
                        />
                    ))}
                </>
            )}
            {config.decoration.watermark !== 'none' && document.printAssets?.watermarkPng && (
                <Image
                    src={document.printAssets.watermarkPng}
                    x={(canvas.widthMm - watermarkWidthMm) / 2}
                    y={(canvas.heightMm - watermarkHeightMm) / 2}
                    width={watermarkWidthMm}
                    height={watermarkHeightMm}
                    opacity={watermarkOpacity}
                />
            )}
            {config.decoration.dongSonDrum && document.printAssets?.dongSonDrumSvg && (
                <Image
                    src={document.printAssets.dongSonDrumSvg}
                    x={(canvas.widthMm - Math.min(canvas.widthMm * 0.38, canvas.heightMm * 0.38)) / 2}
                    y={Math.max(headerHeightMm + 18, (canvas.heightMm - 300) * 0.48)}
                    width={Math.min(canvas.widthMm * 0.38, canvas.heightMm * 0.38)}
                    height={Math.min(canvas.widthMm * 0.38, canvas.heightMm * 0.38)}
                    opacity={config.decoration.dongSonOpacity}
                    preserveAspectRatio="xMidYMid meet"
                />
            )}
            {config.decoration.footerOrnament !== 'none' && (
                <>
                    {document.printAssets?.lotusFooterSvg && (
                        <Image
                            src={document.printAssets.lotusFooterSvg}
                            x={canvas.widthMm * 0.08}
                            y={canvas.heightMm - 48}
                            width={canvas.widthMm * 0.84}
                            height={30}
                            opacity={0.9}
                            preserveAspectRatio="none"
                        />
                    )}
                    {config.decoration.footerOrnament === 'lotus-crane'
                        && document.printAssets?.craneFooterSvg && (
                            <Image
                                src={document.printAssets.craneFooterSvg}
                                x={canvas.widthMm * 0.08}
                                y={canvas.heightMm - 48}
                                width={canvas.widthMm * 0.84}
                                height={30}
                                opacity={0.88}
                                preserveAspectRatio="none"
                            />
                        )}
                </>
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
                    <Image
                        src={document.printAssets.headerPng}
                        x={headerX}
                        y={0}
                        width={headerWidthMm}
                        height={headerHeightMm}
                    />
                    <Text
                        x={centerX}
                        y={181 * headerScale}
                        style={{
                            fontFamily: 'TraditionalGenealogySerif',
                            fontSize: 16 * headerScale,
                            fill: COLORS.red,
                            textAnchor: 'middle'
                        }}
                    >
                        GIA PHẢ
                    </Text>
                    <Text
                        x={centerX}
                        y={207 * headerScale}
                        style={{
                            fontFamily: 'TraditionalGenealogySerif',
                            fontSize: 30 * headerScale,
                            fontWeight: 700,
                            fill: COLORS.red,
                            textAnchor: 'middle'
                        }}
                    >
                        HỌ LÊ CÔNG
                    </Text>
                    <Text
                        x={centerX}
                        y={232 * headerScale}
                        style={{
                            fontFamily: 'TraditionalGenealogySerif',
                            fontSize: 12 * headerScale,
                            fill: COLORS.red,
                            textAnchor: 'middle'
                        }}
                    >
                        PHẢ ĐỒ TỔNG THỂ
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
                            fill: COLORS.red,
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
                            fill: COLORS.red,
                            textAnchor: 'middle'
                        }}
                    >
                        HỌ LÊ CÔNG
                    </Text>
                    <Text
                        x={centerX}
                        y={titleY + 10}
                        style={{
                            fontFamily: 'TraditionalGenealogySerif',
                            fontSize: 3.2,
                            fill: COLORS.red,
                            textAnchor: 'middle'
                        }}
                    >
                        PHẢ ĐỒ TỔNG THỂ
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
            {config.decoration.dragon && !document.printAssets?.headerPng && document.printAssets?.dragonPng && (
                <>
                    <Image
                        src={document.printAssets.dragonPng}
                        x={centerX - plaqueWidth / 2 - 45}
                        y={titleY - 52}
                        width={72}
                        height={72}
                    />
                    <Image
                        src={document.printAssets.dragonPng}
                        x={centerX + plaqueWidth / 2 - 27}
                        y={titleY - 52}
                        width={72}
                        height={72}
                    />
                </>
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
            {layout.cards.map((card, index) => memberCard(
                card,
                config,
                index,
                document.printAssets?.scrollNameFrameSvg
            ))}
        </Svg>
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
    if (!document?.integrity?.allSourceMembersHaveCards) {
        throw new Error('Dữ liệu chưa được bố trí đầy đủ; PDF không được tạo để tránh bỏ sót thành viên.');
    }
    if (!plan || plan.memberCount !== document.layout.stats.memberCount) {
        throw new Error('Kế hoạch xuất PDF không khớp dữ liệu bố trí.');
    }
    if (plan.mode === 'continuous' && !plan.page.withinPdfPageLimit) {
        throw new Error('Bản liên tục vượt giới hạn kích thước một trang PDF. Hãy chọn chế độ chia nhiều tờ A0.');
    }

    if (document.config.decoration.hoanhPhi && document.config.decoration.dragon) {
        const headerPng = await loadHeaderArtworkDataUrl();
        if (!headerPng) throw new Error('Không thể nạp họa tiết hoành phi rồng chầu mặt nguyệt.');
        document.printAssets = {
            ...(document.printAssets || {}),
            headerPng
        };
    } else if (document.config.decoration.dragon) {
        const dragonPng = await loadSvgDragonDataUrl();
        if (!dragonPng) throw new Error('Không thể nạp tài nguyên rồng dragon.svg.');
        document.printAssets = {
            ...(document.printAssets || {}),
            dragonPng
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

    document.printAssetWarnings = [];
    if (document.config.decoration.dongSonDrum) {
        try {
            document.printAssets = {
                ...(document.printAssets || {}),
                dongSonDrumSvg: await loadTraditionalOrnamentDataUrl('/traditional-ornaments/dong-son-drum.svg')
            };
        } catch (error) {
            document.printAssetWarnings.push(`Hoa văn trống đồng: ${error.message}`);
        }
    }
    if (document.config.decoration.footerOrnament !== 'none') {
        if (document.config.decoration.footerOrnament === 'lotus'
            || document.config.decoration.footerOrnament === 'lotus-crane') {
            try {
                document.printAssets = {
                    ...(document.printAssets || {}),
                    lotusFooterSvg: await loadTraditionalOrnamentDataUrl('/traditional-ornaments/lotus-footer.svg')
                };
            } catch (error) {
                document.printAssetWarnings.push(`Trang trí hoa sen: ${error.message}`);
            }
        }
        if (document.config.decoration.footerOrnament === 'lotus-crane') {
            try {
                document.printAssets = {
                    ...(document.printAssets || {}),
                    craneFooterSvg: await loadTraditionalOrnamentDataUrl('/traditional-ornaments/crane-footer.svg')
                };
            } catch (error) {
                document.printAssetWarnings.push(`Trang trí chim hạc: ${error.message}`);
            }
        }
    }
    if (document.config.decoration.scrollNameFrame) {
        try {
            document.printAssets = {
                ...(document.printAssets || {}),
                scrollNameFrameSvg: await loadTraditionalOrnamentDataUrl('/traditional-ornaments/scroll-name-frame.svg')
            };
        } catch (error) {
            document.printAssetWarnings.push(`Khung cuộn thư: ${error.message}`);
        }
    }

    return pdf(<TraditionalPdfDocument document={document} plan={plan} />).toBlob();
}
