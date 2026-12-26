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
import { planTreePdfPages } from './tree-pdf-pages';
// Fonts are referenced by URL instead of inlined as base64: they already
// live in public/fonts, and inlining added ~3 MB to every exporter bundle.
const vietnameseSerifFont = '/fonts/NotoSerif-Vietnamese.ttf';
const vietnameseSansFont = '/fonts/be-vietnam-pro-400.ttf';
const vietnameseSansSemiBoldFont = '/fonts/be-vietnam-pro-600.ttf';
import {
    branchKeyOf,
    branchLabelOf,
    comparePdfBranches,
    comparePdfMembers,
    createPdfFamilyDataFromMembers,
    generationOf
} from './pdf-family-data.mjs';
import {
    normalizeClanBookOptions,
    planClanBookSections
} from './pdf-clan-book-options.mjs';
import {
    formatRegisterGenerationHeading,
    formatRegisterChildren,
    planMemberRegisterPages
} from './pdf-member-register.mjs';
import { planPdfFolderTreePages } from './pdf-folder-tree.mjs';

const COLORS = {
    ink: '#1F1A17',
    muted: '#6F665F',
    divider: '#D8CFC2',
    primary: '#7A2230',
    accent: '#B8862A',
    paper: '#F8F1E1'
};
const PAGE_WIDTH = 842;
const PAGE_HEIGHT = 595;
const PORTRAIT_PAGE_WIDTH = 595;
const PORTRAIT_PAGE_HEIGHT = 842;
const SVG_WIDTH = PAGE_WIDTH - 56 * 2;
const SVG_HEIGHT = 352;
const SIDE_PAD = 56;
const TOP_PAD = 60;
const BOTTOM_PAD = 68;
const MAX_PDF_SIDE = 14400;
// Tree-diagram sheet sizes in PDF points, landscape.  A2-A0 exist so a
// genealogy with more than a thousand people can be printed as a readable
// wall chart instead of being shrunk onto A4/A3.
const TREE_PAPER_SIZES = {
    A4: [842, 595],
    A3: [1191, 842],
    A2: [1684, 1191],
    A1: [2384, 1684],
    A0: [3370, 2384]
};
function treePaperSize(options) {
    return TREE_PAPER_SIZES[options?.paperSize] || TREE_PAPER_SIZES.A4;
}

Font.register({
    family: 'TreeSerif',
    fonts: [
        { src: vietnameseSerifFont, fontWeight: 400 },
        { src: vietnameseSerifFont, fontWeight: 600 },
        { src: vietnameseSerifFont, fontWeight: 700 }
    ]
});
Font.register({
    family: 'TreeSans',
    fonts: [
        { src: vietnameseSansFont, fontWeight: 400 },
        { src: vietnameseSansSemiBoldFont, fontWeight: 600 },
        { src: vietnameseSansSemiBoldFont, fontWeight: 700 }
    ]
});

function fontFamilyOf(options) {
    return options.font === 'sans' ? 'TreeSans' : 'TreeSerif';
}

function bookPageStyle(options, overrides = {}) {
    return { ...pageStyles.page, fontFamily: fontFamilyOf(options), ...overrides };
}

const pageStyles = {
    page: {
        fontFamily: 'TreeSerif',
        fontSize: 10.5,
        lineHeight: 1.45,
        color: COLORS.ink,
        paddingTop: TOP_PAD,
        paddingBottom: BOTTOM_PAD,
        paddingHorizontal: SIDE_PAD,
        backgroundColor: COLORS.paper
    },
    heading: {
        fontSize: 22,
        fontWeight: 600,
        lineHeight: 1.2,
        color: COLORS.primary,
        textAlign: 'center',
        marginBottom: 2
    },
    underline: {
        width: 60,
        height: 1.5,
        alignSelf: 'center',
        backgroundColor: COLORS.accent,
        marginBottom: 14
    },
    intro: {
        color: COLORS.muted,
        marginBottom: 14,
        fontSize: 11
    }
};

function idOf(person) {
    return String(person.id);
}

function nameSyllables(name) {
    const syllables = String(name || '').trim().split(/\s+/).filter(Boolean);
    return syllables.length ? syllables : ['?'];
}

function yearOf(person) {
    const extractYear = value => {
        const text = String(value || '');
        const year = text.match(/(?:^|[/-])(\d{4})$/) || text.match(/^(\d{4})(?:$|[-/])/);
        return year ? year[1] : '';
    };
    const birth = extractYear(person.birth_date);
    const death = extractYear(person.death_date);
    const living = person.is_living === true || person.is_live === true;
    if (birth && death) return `${birth}-${death}`;
    if (birth && living) return `sinh ${birth}`;
    if (birth && !living) return `${birth}-`;
    if (death && !living) return `-${death}`;
    return '';
}

function WatermarkBackground({ width, height, watermark }) {
    if (!watermark || watermark === 'none') return null;
    const ratio = watermark === 'phoenix' ? 1200 / 1502 : 1602 / 731;
    const w = Math.min(width * 0.72, height * 0.72 * ratio);
    const h = w / ratio;
    const opacity = watermark === 'phoenix' ? 0.06 : 0.11;
    const src = `/watermarks/${watermark}.png`;
    return (
        <View style={{ position: 'absolute', top: 0, left: 0, width, height }} fixed>
            <Image
                src={src}
                style={{
                    position: 'absolute',
                    left: (width - w) / 2,
                    top: (height - h) / 2,
                    width: w,
                    height: h,
                    opacity
                }}
            />
        </View>
    );
}

function VineBorder({ width, height, options }) {
    width = width || PORTRAIT_PAGE_WIDTH;
    height = height || PORTRAIT_PAGE_HEIGHT;
    const patternSrc = options?.pattern === 'temple'
        ? '/textures/pat-temple.svg'
        : options?.pattern === 'stars'
            ? '/textures/pat-4-point-stars.svg'
            : '/textures/pat-endless-clouds.svg';
    const backgroundPreset = options?.backgroundPreset || 'son-thuy-light';
    // Decoration is sized from the sheet, not fixed in points: on an A0 or
    // multi-metre tree page the old fixed 18pt hoa văn and 28pt corner
    // icons all but disappeared, and the scenic background was stretched
    // across the whole sheet.  Tile the background at a bounded size and
    // scale the border furniture with the sheet instead.
    const decorScale = Math.max(1, Math.min(4, Math.min(width, height) / 595));
    const backgroundTileWidth = Math.min(width, 1500);
    const backgroundTileHeight = backgroundTileWidth * 9 / 16;
    const backgroundTiles = [];
    for (let y = 0; y < height; y += backgroundTileHeight) {
        for (let x = 0; x < width; x += backgroundTileWidth) {
            backgroundTiles.push([x, y]);
        }
    }
    const patternWidth = 18 * decorScale;
    const patternHeight = 9 * decorScale;
    const iconSize = 28 * decorScale;
    const borderInset = 24 * decorScale;
    const innerInset = 32 * decorScale;
    return (
        <View
            fixed
            style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width,
                height
            }}
        >
            <WatermarkBackground width={width} height={height} watermark={options?.watermark} />
            {options?.backgroundPreset && backgroundTiles.map(([x, y], index) => (
                <Image
                    key={`clan-background-${index}`}
                    src={`/backgrounds/${backgroundPreset}-lg.webp`}
                    style={{
                        position: 'absolute',
                        top: y,
                        left: x,
                        width: backgroundTileWidth,
                        height: backgroundTileHeight,
                        opacity: width > 1600 ? 0.07 : 0.1
                    }}
                />
            ))}
            {options?.pattern !== 'none' && (
                <>
                    {[
                        [borderInset, height * 0.28],
                        [width - borderInset - patternWidth, height * 0.28],
                        [borderInset, height * 0.68],
                        [width - borderInset - patternWidth, height * 0.68]
                    ].map(([x, y], index) => (
                        <Image
                            key={`clan-pattern-${index}`}
                            src={patternSrc}
                            style={{
                                position: 'absolute',
                                left: x,
                                top: y,
                                width: patternWidth,
                                height: patternHeight,
                                opacity: 0.1
                            }}
                        />
                    ))}
                </>
            )}
            {[
                [innerInset, innerInset],
                [width - innerInset - iconSize, innerInset],
                [innerInset, height - innerInset - iconSize],
                [width - innerInset - iconSize, height - innerInset - iconSize]
            ].map(([x, y], index) => (
                <Image
                    key={`clan-icon-${index}`}
                    src="/icons/app-icon.svg"
                    style={{
                        position: 'absolute',
                        left: x,
                        top: y,
                        width: iconSize,
                        height: iconSize,
                        opacity: 0.72
                    }}
                />
            ))}
            <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
                <Rect
                    x={borderInset}
                    y={borderInset}
                    width={width - borderInset * 2}
                    height={height - borderInset * 2}
                    fill="none"
                    stroke={COLORS.primary}
                    strokeWidth={1.4 * decorScale}
                />
                <Rect
                    x={innerInset}
                    y={innerInset}
                    width={width - innerInset * 2}
                    height={height - innerInset * 2}
                    fill="none"
                    stroke={COLORS.accent}
                    strokeWidth={0.7 * decorScale}
                />
            </Svg>
        </View>
    );
}

function PageNumber({ options }) {
    if (options?.showPageNumbers === false) return null;
    return (
        <Text
            fixed
            style={{
                position: 'absolute',
                bottom: 40,
                right: SIDE_PAD,
                fontSize: 8.5,
                color: COLORS.muted
            }}
            render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`}
        />
    );
}

function TreeDiagramPage({
    page,
    personById,
    childrenByParent,
    spousesByPerson,
    options
}) {
    const kidsOf = id => (childrenByParent.get(String(id)) || [])
        .map(childId => personById.get(String(childId)))
        .filter(person => person &&
            person.generation !== null &&
            person.generation !== undefined &&
            (!page.memberFilter || page.memberFilter.has(idOf(person))));
    const connectedRoots = page.roots.filter(person => kidsOf(person.id).length > 0);
    const lineagePrimaries = new Set();
    const collectLineage = person => {
        const id = idOf(person);
        if (lineagePrimaries.has(id)) return;
        lineagePrimaries.add(id);
        kidsOf(id).forEach(collectLineage);
    };
    connectedRoots.forEach(collectLineage);

    const spousesToShow = id => (spousesByPerson.get(String(id)) || [])
        .map(spouseId => personById.get(String(spouseId)))
        .filter(person => person && !lineagePrimaries.has(idOf(person)))
        .slice(0, 2);
    const shownAsSpouse = new Set();
    const rendered = [];
    const renderedIds = new Set();
    const collectRendered = person => {
        const id = idOf(person);
        if (renderedIds.has(id)) return;
        renderedIds.add(id);
        rendered.push(person, ...spousesToShow(id));
        kidsOf(id).forEach(collectRendered);
    };
    page.roots.forEach(collectRendered);

    let maxSyllables = 1;
    let maxSyllableLength = 1;
    rendered.forEach(person => {
        const syllables = nameSyllables(person.full_name);
        maxSyllables = Math.max(maxSyllables, syllables.length);
        syllables.forEach(syllable => {
            maxSyllableLength = Math.max(maxSyllableLength, Array.from(syllable).length);
        });
    });
    maxSyllables = Math.min(maxSyllables, 6);

    const nameFontSize = 7;
    const yearFontSize = 5;
    const lineHeight = nameFontSize + 3.4;
    const paddingTop = 5;
    const paddingBottom = 3;
    const cardWidth = Math.round(Math.min(34, Math.max(15, maxSyllableLength * nameFontSize * 0.62 + 5)));
    const cardHeight = Math.round(paddingTop + maxSyllables * lineHeight + yearFontSize + 2 + paddingBottom);
    const marriageGap = 6;
    const siblingGap = 12;
    const rowGap = 26;
    const rowPitch = cardHeight + rowGap;
    const cards = [];
    const childLinks = [];
    const marriageLinks = [];
    let cursor = 0;

    function place(person, depth) {
        const spouses = spousesToShow(person.id);
        const groupWidth = (1 + spouses.length) * cardWidth + spouses.length * marriageGap;
        const children = kidsOf(person.id);
        const startCardIndex = cards.length;
        const childCards = [];
        let groupLeft;

        if (!children.length) {
            groupLeft = cursor;
            cursor += groupWidth + siblingGap;
        } else {
            const childStart = cursor;
            children.forEach(child => childCards.push(place(child, depth + 1)));
            const childrenWidth = cursor - siblingGap - childStart;
            const childrenCenter = (
                childCards[0].coupleCenterX +
                childCards[childCards.length - 1].coupleCenterX
            ) / 2;
            if (groupWidth > childrenWidth) {
                const shift = (groupWidth - childrenWidth) / 2;
                for (let index = startCardIndex; index < cards.length; index++) {
                    cards[index].cx += shift;
                    cards[index].coupleCenterX += shift;
                }
                groupLeft = childStart;
                cursor = childStart + groupWidth + siblingGap;
            } else {
                groupLeft = childrenCenter - groupWidth / 2;
            }
        }

        const y = depth * rowPitch;
        const primary = {
            person,
            cx: groupLeft + cardWidth / 2,
            y,
            spouse: false,
            coupleCenterX: groupLeft + groupWidth / 2,
            hasSpouse: spouses.length > 0
        };
        cards.push(primary);
        let spouseX = groupLeft + cardWidth + marriageGap;
        spouses.forEach(spouse => {
            const card = {
                person: spouse,
                cx: spouseX + cardWidth / 2,
                y,
                spouse: true,
                coupleCenterX: spouseX + cardWidth / 2,
                hasSpouse: false
            };
            cards.push(card);
            marriageLinks.push({ first: primary, second: card });
            shownAsSpouse.add(idOf(spouse));
            spouseX += cardWidth + marriageGap;
        });
        childCards.forEach(child => childLinks.push({ parent: primary, child }));
        return primary;
    }

    connectedRoots.forEach(person => place(person, 0));
    const singleRoots = page.roots.filter(person =>
        kidsOf(person.id).length === 0 &&
        !lineagePrimaries.has(idOf(person)) &&
        !shownAsSpouse.has(idOf(person))
    );
    if (singleRoots.length) {
        const treeBottom = cards.reduce((max, card) => Math.max(max, card.y + cardHeight), 0);
        const gridTop = connectedRoots.length ? treeBottom + rowGap * 1.4 : 0;
        const [sheetWidth, sheetHeight] = treePaperSize(options);
        const layoutWidth = sheetWidth - SIDE_PAD * 2;
        const layoutHeight = sheetHeight - 262;
        const columns = Math.max(1, Math.ceil(Math.sqrt(singleRoots.length * (layoutWidth / layoutHeight))));
        let x = 0;
        let y = gridTop;
        let column = 0;
        singleRoots.forEach(person => {
            if (shownAsSpouse.has(idOf(person))) return;
            const spouses = spousesToShow(person.id);
            const groupWidth = (1 + spouses.length) * cardWidth + spouses.length * marriageGap;
            const primary = {
                person,
                cx: x + cardWidth / 2,
                y,
                spouse: false,
                coupleCenterX: x + groupWidth / 2,
                hasSpouse: spouses.length > 0
            };
            cards.push(primary);
            let spouseX = x + cardWidth + marriageGap;
            spouses.forEach(spouse => {
                const card = {
                    person: spouse,
                    cx: spouseX + cardWidth / 2,
                    y,
                    spouse: true,
                    coupleCenterX: spouseX + cardWidth / 2,
                    hasSpouse: false
                };
                cards.push(card);
                marriageLinks.push({ first: primary, second: card });
                shownAsSpouse.add(idOf(spouse));
                spouseX += cardWidth + marriageGap;
            });
            x += groupWidth + siblingGap;
            column++;
            if (column >= columns) {
                column = 0;
                x = 0;
                y += cardHeight + rowGap * 0.7;
            }
        });
    }

    if (!cards.length) throw new Error('Không có thành viên để vẽ trang phả đồ.');
    const minX = cards.reduce((min, card) => Math.min(min, card.cx - cardWidth / 2), 0);
    if (minX < 0) {
        cards.forEach(card => {
            card.cx -= minX;
            card.coupleCenterX -= minX;
        });
    }
    const contentWidth = Math.max(
        1,
        cards.reduce((max, card) => Math.max(max, card.cx + cardWidth / 2), 0)
    );
    const contentHeight = Math.max(
        1,
        cards.reduce((max, card) => Math.max(max, card.y + cardHeight), 0)
    );
    const fitPage = page.fitPage === true;
    const [treePageWidth, treePageHeight] = treePaperSize(options);
    const diagramWidth = treePageWidth - SIDE_PAD * 2;
    const diagramHeight = Math.max(SVG_HEIGHT, treePageHeight - 262);
    const paperScale = Math.max(1, Math.min(2, treePageWidth / PAGE_WIDTH));
    const headerHeight = 96;
    const fit = fitPage
        ? Math.min(
            1.5,
            (MAX_PDF_SIDE - SIDE_PAD * 2) / contentWidth,
            (MAX_PDF_SIDE - TOP_PAD - BOTTOM_PAD - headerHeight) / contentHeight
        )
        : Math.min(diagramWidth / contentWidth, diagramHeight / contentHeight);
    const drawWidth = Math.max(1, Math.round(contentWidth * fit));
    const drawHeight = Math.max(1, Math.round(contentHeight * fit));
    const pageWidth = fitPage
        ? Math.max(PAGE_WIDTH, drawWidth + SIDE_PAD * 2)
        : treePageWidth;
    const pageHeight = fitPage
        ? Math.max(PAGE_HEIGHT, drawHeight + TOP_PAD + BOTTOM_PAD + headerHeight)
        : treePageHeight;

    const childPaths = childLinks.map((link, index) => {
        const parentY = link.parent.hasSpouse
            ? link.parent.y + cardHeight / 2
            : link.parent.y + cardHeight;
        const middleY = (link.parent.y + cardHeight + link.child.y) / 2;
        return (
            <Path
                key={`child-${index}`}
                d={`M ${link.parent.coupleCenterX} ${parentY} V ${middleY} H ${link.child.cx} V ${link.child.y}`}
                stroke={COLORS.accent}
                strokeWidth={0.9}
                fill="none"
            />
        );
    });
    const marriagePaths = marriageLinks.map((link, index) => (
        <Path
            key={`marriage-${index}`}
            d={`M ${link.first.cx + cardWidth / 2} ${link.first.y + cardHeight / 2} H ${link.second.cx - cardWidth / 2}`}
            stroke={COLORS.primary}
            strokeWidth={0.9}
            fill="none"
        />
    ));
    const cardElements = cards.map((card, index) => {
        const person = card.person;
        const x = card.cx - cardWidth / 2;
        const fill = card.spouse
            ? '#F4EBD6'
            : person.gender === 'Nam' || person.gender === 'M'
                ? '#EFE0B8'
                : person.gender === 'Nữ' || person.gender === 'F'
                    ? '#EFCDBE'
                    : '#EDE5D3';
        const syllables = nameSyllables(person.full_name);
        const lines = syllables.length > maxSyllables
            ? [...syllables.slice(0, maxSyllables - 1), `${syllables[maxSyllables - 1]}…`]
            : syllables;
        const year = yearOf(person);
        return (
            <React.Fragment key={`${idOf(person)}-${index}`}>
                <Rect
                    x={x}
                    y={card.y}
                    width={cardWidth}
                    height={cardHeight}
                    rx={2.5}
                    ry={2.5}
                    fill={fill}
                    stroke={COLORS.accent}
                    strokeWidth={0.9}
                    strokeDasharray={card.spouse ? '1.5 1.5' : undefined}
                />
                <Rect
                    x={x + 1.6}
                    y={card.y + 1.6}
                    width={cardWidth - 3.2}
                    height={cardHeight - 3.2}
                    rx={1.4}
                    ry={1.4}
                    fill="none"
                    stroke={COLORS.accent}
                    strokeWidth={0.3}
                    opacity={0.6}
                />
                {lines.map((line, lineIndex) => (
                    <Text
                        key={`name-${lineIndex}`}
                        x={card.cx}
                        y={card.y + paddingTop + (lineIndex + 1) * lineHeight - 1.8}
                        style={{
                            fontFamily: fontFamilyOf(options),
                            fontSize: nameFontSize,
                            fontWeight: card.spouse ? 400 : 600,
                            fill: COLORS.ink,
                            textAnchor: 'middle'
                        }}
                    >
                        {line}
                    </Text>
                ))}
                {year && (
                    <Text
                        x={card.cx}
                        y={card.y + cardHeight - 4}
                        style={{
                            fontFamily: fontFamilyOf(options),
                            fontSize: yearFontSize,
                            fill: COLORS.muted,
                            textAnchor: 'middle'
                        }}
                    >
                        {year}
                    </Text>
                )}
            </React.Fragment>
        );
    });

    return (
        <Page
            key={page.sequence}
            size={fitPage ? [pageWidth, pageHeight] : options.paperSize}
            orientation={fitPage ? undefined : 'landscape'}
            style={bookPageStyle(options)}
        >
            <VineBorder width={pageWidth} height={pageHeight} options={options} />
            <PageNumber options={options} />
            <Text style={{ ...pageStyles.heading, fontSize: 22 * paperScale }}>{page.title}</Text>
            <View style={pageStyles.underline} />
            <Text style={{ ...pageStyles.intro, fontSize: 11 * paperScale }}>
                {page.subtitle ||
                    'Mỗi ô là một thành viên; ô nhạt viền đứt là dâu/rể kết hôn vào họ. Tên đọc từ trên xuống. Thuỷ tổ ở đầu, các đời xuôi xuống dưới; con cái được xếp theo thứ tự Order.'}
            </Text>
            <View style={{ alignItems: 'center' }}>
                <Svg
                    width={drawWidth}
                    height={drawHeight}
                    viewBox={`0 0 ${contentWidth} ${contentHeight}`}
                    preserveAspectRatio="xMidYMin meet"
                >
                    {childPaths}
                    {marriagePaths}
                    {cardElements}
                </Svg>
            </View>
            <View
                style={{
                    position: 'absolute',
                    bottom: 40,
                    left: SIDE_PAD,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 14
                }}
            >
                <LegendItem label="Nam" fill="#EFE0B8" />
                <LegendItem label="Nữ" fill="#EFCDBE" />
                <LegendItem label="Vợ/chồng" fill="#F4EBD6" dashed />
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                    <Svg width={18} height={8}>
                        <Path d="M0 4 H18" stroke={COLORS.accent} strokeWidth={0.9} />
                    </Svg>
                    <Text style={{ fontSize: 8.5, color: COLORS.muted }}>Cha mẹ - con</Text>
                </View>
            </View>
        </Page>
    );
}

function FolderTreePage({ page, options }) {
    return (
        <Page
            key={`folder-tree-${page.sequence}`}
            size="A4"
            style={bookPageStyle(options)}
        >
            <VineBorder width={PORTRAIT_PAGE_WIDTH} height={PORTRAIT_PAGE_HEIGHT} options={options} />
            <PageNumber options={options} />
            <Text style={pageStyles.heading}>CÂY THƯ MỤC GIA PHẢ</Text>
            <View style={pageStyles.underline} />
            <Text style={pageStyles.intro}>
                Danh sách thành viên theo nhánh; các trang tiếp theo nối tiếp thứ tự cây.
            </Text>
            <View style={{ marginTop: 4 }}>
                {page.groups.map((group, groupIndex) => (
                    <View key={`${group.label}-${groupIndex}`}>
                        <View
                            style={{
                                flexDirection: 'row',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                backgroundColor: COLORS.primary,
                                borderRadius: 4,
                                paddingVertical: 6,
                                paddingHorizontal: 9,
                                marginTop: groupIndex > 0 ? 5 : 0,
                                marginBottom: 7
                            }}
                        >
                            <Text style={{ color: '#FFFFFF', fontSize: 10, fontWeight: 'bold' }}>
                                {formatRegisterGenerationHeading(group.label, group.continuation)}
                            </Text>
                            <Text style={{ color: '#FFFFFF', fontSize: 8 }}>
                                {group.totalCount} người
                            </Text>
                        </View>
                        {group.branches.map((branch, branchIndex) => (
                            <View key={`${branch.label}-${branchIndex}`}>
                                <View
                                    style={{
                                        flexDirection: 'row',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        borderBottomWidth: 0.6,
                                        borderBottomColor: COLORS.accent,
                                        paddingVertical: 4,
                                        paddingHorizontal: 9,
                                        marginBottom: 5
                                    }}
                                >
                                    <Text style={{ color: COLORS.primary, fontSize: 9, fontWeight: 'bold' }}>
                                        {branch.label}{branch.continuation ? ' (tiếp)' : ''}
                                    </Text>
                                    <Text style={{ color: COLORS.muted, fontSize: 8 }}>
                                        {branch.totalCount} người
                                    </Text>
                                </View>
                                {branch.families.map((family, familyIndex) => (
                                    <View key={`${family.label}-${familyIndex}`}>
                                        <View
                                            style={{
                                                flexDirection: 'row',
                                                justifyContent: 'space-between',
                                                alignItems: 'center',
                                                backgroundColor: '#EFE3C6',
                                                borderRadius: 4,
                                                paddingVertical: 5,
                                                paddingHorizontal: 9,
                                                marginBottom: 6
                                            }}
                                        >
                                            <Text style={{ flex: 1, color: COLORS.muted, fontSize: 8.5 }}>
                                                {family.label}
                                            </Text>
                                            <Text style={{ marginLeft: 8, color: COLORS.primary, fontSize: 8 }}>
                                                {family.totalCount} người con
                                            </Text>
                                        </View>
                                        {family.rows.map(({ person, spouses, depth, siblingOrder }, index) => (
                                            <View
                                                key={`${person.id}-${index}`}
                                                wrap={false}
                                                style={{
                                                    flexDirection: 'row',
                                                    alignItems: 'flex-start',
                                                    marginLeft: Math.min(depth * 10, 40),
                                                    marginBottom: 5,
                                                    paddingVertical: 5,
                                                    paddingHorizontal: 7,
                                                    backgroundColor: '#FCF8EC',
                                                    borderWidth: 0.5,
                                                    borderColor: COLORS.divider,
                                                    borderRadius: 4
                                                }}
                                            >
                                                <View
                                                    style={{
                                                        width: 18,
                                                        height: 18,
                                                        borderRadius: 9,
                                                        marginRight: 7,
                                                        alignItems: 'center',
                                                        justifyContent: 'center',
                                                        backgroundColor: COLORS.accent
                                                    }}
                                                >
                                                    <Text style={{ color: '#FFFFFF', fontSize: 8, fontWeight: 'bold' }}>
                                                        {siblingOrder}
                                                    </Text>
                                                </View>
                                                <View style={{ flex: 1 }}>
                                                    <Text style={{ fontSize: 9.5, fontWeight: 'bold', color: COLORS.ink }}>
                                                        {person.full_name || 'Chưa rõ tên'}
                                                    </Text>
                                                    {spouses.map(spouse => (
                                                        <Text
                                                            key={String(spouse.id)}
                                                            style={{ marginTop: 2, fontSize: 8, color: COLORS.muted }}
                                                        >
                                                            Vợ/chồng: {spouse.full_name || 'Chưa rõ tên'}
                                                        </Text>
                                                    ))}
                                                </View>
                                            </View>
                                        ))}
                                    </View>
                                ))}
                            </View>
                        ))}
                    </View>
                ))}
            </View>
        </Page>
    );
}

function LegendItem({ label, fill, dashed = false }) {
    return (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Svg width={12} height={8}>
                <Rect
                    x={0.5}
                    y={1}
                    width={10}
                    height={5}
                    fill={fill}
                    stroke={COLORS.accent}
                    strokeWidth={0.5}
                    strokeDasharray={dashed ? '1.5 1.5' : undefined}
                />
            </Svg>
            <Text style={{ fontSize: 8.5, color: COLORS.muted }}>{label}</Text>
        </View>
    );
}

function formatMemberDates(member) {
    const birth = String(member.birth_date || '').trim();
    const death = member.is_live === true || member.is_living === true
        ? ''
        : String(member.death_date || '').trim();
    if (birth && death) return `${birth} - ${death}`;
    if (birth) return `Sinh ${birth}`;
    if (death) return `Mất ${death}`;
    return 'Chưa rõ';
}

function familyNamesFor(ids, personById) {
    return (ids || [])
        .map(id => personById.get(String(id))?.full_name)
        .filter(Boolean)
        .join(', ') || 'Chưa cập nhật';
}

function BookCoverPage({ memberCount, generationCount, branchCount, options }) {
    const coverDetails = [
        options.ancestralHall && `Nhà thờ họ: ${options.ancestralHall}`,
        options.ancestorAnniversary && `Ngày giỗ tổ: ${options.ancestorAnniversary}`,
        options.chiefName && `Trưởng họ: ${options.chiefName}`,
        options.compilers && `Ban biên soạn: ${options.compilers}`
    ].filter(Boolean);

    return (
        <Page
            size="A4"
            style={{
                fontFamily: fontFamilyOf(options),
                backgroundColor: '#3E2723',
                color: '#F3E8D0',
                padding: 48
            }}
        >
            <View
                style={{
                    flex: 1,
                    borderWidth: 3,
                    borderColor: '#D7CCC8',
                    padding: 42,
                    alignItems: 'center',
                    justifyContent: 'center'
                }}
            >
                <Text style={{ fontSize: 15, letterSpacing: 4, color: '#D7CCC8' }}>PHẢ HỆ DÒNG HỌ</Text>
                <View style={{ width: 70, height: 2, backgroundColor: COLORS.accent, marginVertical: 28 }} />
                <Text style={{ fontSize: 32, textAlign: 'center', lineHeight: 1.4, fontWeight: 'bold' }}>
                    GIA PHẢ{'\n'}{options.familyName.toUpperCase()}
                </Text>
                <Text style={{ fontSize: 12, textAlign: 'center', lineHeight: 1.8, marginTop: 24 }}>
                    {options.location}
                </Text>
                {coverDetails.length > 0 && (
                    <View style={{ marginTop: 14, alignItems: 'center', lineHeight: 1.6 }}>
                        {coverDetails.map((detail, index) => (
                            <Text key={`cover-detail-${index}`} style={{ fontSize: 9 }}>{detail}</Text>
                        ))}
                    </View>
                )}
                <View style={{ marginTop: 30, alignItems: 'center', lineHeight: 1.7 }}>
                    <Text>{memberCount} thành viên · {generationCount} thế hệ · {branchCount} chi/phái</Text>
                    <Text style={{ marginTop: 5 }}>Biên soạn năm {options.compiledYear}</Text>
                </View>
            </View>
        </Page>
    );
}

function BookContentsPage({ sections, memberCount, options }) {
    return (
        <Page size="A4" style={bookPageStyle(options, { paddingTop: 52, paddingBottom: 54 })}>
            <VineBorder options={options} />
            <PageNumber options={options} />
            <Text style={{ ...pageStyles.heading, fontSize: 23 }}>MỤC LỤC SỔ GIA PHẢ</Text>
            <View style={pageStyles.underline} />
            <Text style={{ color: COLORS.muted, marginBottom: 24 }}>
                Gồm {memberCount} thành viên, được sắp xếp theo đời và thứ tự gia đình.
            </Text>
            {sections.map(section => (
                <View
                    key={section.key}
                    style={{
                        flexDirection: 'row',
                        borderBottomWidth: 0.7,
                        borderBottomColor: COLORS.divider,
                        paddingVertical: 12
                    }}
                >
                    <Text style={{ flex: 1, fontSize: 12 }}>{section.title}</Text>
                    <Text style={{ width: 120, textAlign: 'right', fontSize: 10, color: COLORS.muted }}>
                        {section.pageCount} trang · từ trang {section.startPage}
                    </Text>
                </View>
            ))}
            <View style={{ marginTop: 26, padding: 14, backgroundColor: '#F1E6D0' }}>
                <Text style={{ fontSize: 10, lineHeight: 1.5, color: COLORS.muted }}>
                    Danh lục chỉ hiển thị thông tin gia phả được lưu trong hồ sơ thành viên. Thông tin liên hệ cá nhân không được đưa vào bản PDF.
                </Text>
            </View>
        </Page>
    );
}

function chunkText(text, maxLength = 1800) {
    const remaining = String(text || '').trim();
    const chunks = [];
    let offset = 0;
    while (offset < remaining.length) {
        let end = Math.min(offset + maxLength, remaining.length);
        if (end < remaining.length) {
            const boundary = remaining.lastIndexOf(' ', end);
            if (boundary > offset + maxLength * 0.6) end = boundary;
        }
        chunks.push(remaining.slice(offset, end).trim());
        offset = end;
        while (remaining[offset] === ' ') offset++;
    }
    return chunks;
}

function BookIntroductionPage({ section, options, memberCount, generationCount }) {
    const textPage = section;
    const text = textPage.text || `Cuốn sổ này ghi lại các thành viên, mối liên hệ gia đình và những tư liệu được lưu trong hồ sơ gia phả. Dữ liệu hiện có gồm ${memberCount} thành viên thuộc ${generationCount} thế hệ. Nội dung được tổng hợp từ thông tin đã ghi nhận; những mục chưa có dữ liệu được giữ nguyên là chưa cập nhật, không suy đoán bổ sung.`;
    const paragraphs = String(text)
        .split(/\n\s*\n/)
        .map(paragraph => paragraph.replace(/\s*\n\s*/g, ' ').trim())
        .filter(Boolean);
    return (
        <Page size="A4" style={bookPageStyle(options, {
            paddingTop: 82,
            paddingBottom: 72,
            paddingHorizontal: 62
        })}>
            <VineBorder options={options} />
            <PageNumber options={options} />
            <Text style={{ ...pageStyles.heading, marginTop: 6 }}>{textPage.heading}</Text>
            <View style={pageStyles.underline} />
            <View style={{ marginTop: 18 }}>
                {paragraphs.map((paragraph, paragraphIndex) => (
                    <Text
                        key={`introduction-paragraph-${paragraphIndex}`}
                        style={{
                            fontSize: 11,
                            lineHeight: 1.78,
                            textIndent: 18,
                            textAlign: 'justify',
                            marginBottom: 10
                        }}
                    >
                        {paragraph}
                    </Text>
                ))}
            </View>
        </Page>
    );
}

function BookStatisticsPage({ family, generationCount, branchCount, options }) {
    const men = family.members.filter(member => ['Nam', 'M'].includes(member.gender)).length;
    const women = family.members.filter(member => ['Nữ', 'F'].includes(member.gender)).length;
    const deceased = family.members.filter(member =>
        member.is_live !== true && member.is_living !== true && Boolean(String(member.death_date || '').trim())
    ).length;
    const statistics = [
        ['Tổng số thành viên', family.members.length],
        ['Số thế hệ đã ghi nhận', generationCount],
        ['Số chi/phái đã ghi nhận', branchCount],
        ['Nam', men],
        ['Nữ', women],
        ['Có ngày mất trong hồ sơ', deceased]
    ];
    return (
        <Page size="A4" style={bookPageStyle(options)}>
            <VineBorder options={options} />
            <PageNumber options={options} />
            <Text style={pageStyles.heading}>THỐNG KÊ GIA PHẢ</Text>
            <View style={pageStyles.underline} />
            <Text style={pageStyles.intro}>Thống kê được tính từ hồ sơ thành viên trong lần xuất này.</Text>
            {statistics.map(([label, count]) => (
                <View key={label} style={{ flexDirection: 'row', borderBottomWidth: 0.6, borderBottomColor: COLORS.divider, paddingVertical: 11 }}>
                    <Text style={{ flex: 1 }}>{label}</Text>
                    <Text style={{ width: 80, textAlign: 'right', fontWeight: 'bold', color: COLORS.primary }}>{count}</Text>
                </View>
            ))}
        </Page>
    );
}

function MemberRegisterPage({ groups, personById, spousesByPerson, childrenByMember, options }) {
    const pageMemberCount = groups.reduce((total, group) =>
        total + group.branches.reduce((branchTotal, branch) =>
            branchTotal + branch.families.reduce((familyTotal, family) =>
                familyTotal + family.members.length, 0
            ), 0
        ), 0
    );
    const compactCards = pageMemberCount > 8;

    return (
        <Page
            size="A4"
            style={bookPageStyle(options, { paddingTop: 48, paddingBottom: 54, paddingHorizontal: 42 })}
        >
            <VineBorder options={options} />
            <PageNumber options={options} />
            <Text style={{ ...pageStyles.heading, fontSize: 20 }}>PHẢ HỆ</Text>
            <View style={pageStyles.underline} />
            <Text style={{ ...pageStyles.intro, textAlign: 'center', marginBottom: 12 }}>
                Danh sách thành viên được sắp xếp và phân nhóm theo từng đời.
            </Text>
            {groups.map((group, groupIndex) => (
                <View key={`${group.label}-${groupIndex}`}>
                    <View
                        style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            backgroundColor: COLORS.primary,
                            borderRadius: 4,
                            paddingVertical: 6,
                            paddingHorizontal: 9,
                            marginTop: groupIndex > 0 ? 5 : 0,
                            marginBottom: 8
                        }}
                    >
                        <Text style={{ color: '#FFFFFF', fontSize: 10, fontWeight: 'bold' }}>
                            {formatRegisterGenerationHeading(group.label, group.continuation)}
                        </Text>
                        <Text style={{ color: '#FFFFFF', fontSize: 8 }}>
                            {group.totalCount} người
                        </Text>
                    </View>
                    {group.branches.map((branch, branchIndex) => (
                        <View key={`${branch.label}-${branchIndex}`}>
                            <View
                                style={{
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    borderBottomWidth: 0.6,
                                    borderBottomColor: COLORS.accent,
                                    paddingVertical: 4,
                                    paddingHorizontal: 9,
                                    marginBottom: 5
                                }}
                            >
                                <Text style={{ color: COLORS.primary, fontSize: 9, fontWeight: 'bold' }}>
                                    {branch.label}{branch.continuation ? ' (tiếp)' : ''}
                                </Text>
                                <Text style={{ color: COLORS.muted, fontSize: 8 }}>
                                    {branch.totalCount} người
                                </Text>
                            </View>
                            {branch.families.map((family, familyIndex) => {
                                const columnBreak = Math.ceil(family.members.length / 2);
                                const renderMemberCard = (member, index) => {
                                    const spouseIds = spousesByPerson.get(String(member.id)) || [];
                                    const spouses = spouseIds
                                        .map(id => personById.get(String(id)))
                                        .filter(Boolean);
                                    const children = childrenByMember.get(String(member.id)) || [];
                                    const childrenLabel = formatRegisterChildren(children);
                                    const spouseLabel = ['Nam', 'M'].includes(member.gender)
                                        ? 'Vợ'
                                        : ['Nữ', 'F'].includes(member.gender)
                                            ? 'Chồng'
                                            : 'Vợ/chồng';
                                    return (
                                        <View
                                            key={String(member.id)}
                                            wrap={false}
                                            style={{
                                                flexDirection: 'row',
                                                alignItems: 'flex-start',
                                                width: '100%',
                                                paddingVertical: compactCards ? 4 : 7,
                                                paddingHorizontal: compactCards ? 6 : 8,
                                                marginBottom: compactCards ? 4 : 6,
                                                backgroundColor: '#FCF8EC',
                                                borderWidth: 0.5,
                                                borderColor: COLORS.divider,
                                                borderRadius: 5
                                            }}
                                        >
                                            <View style={{
                                                height: compactCards ? 18 : 20,
                                                width: compactCards ? 18 : 20,
                                                borderRadius: 10,
                                                backgroundColor: COLORS.accent,
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                marginRight: 8,
                                                marginTop: 1
                                            }}>
                                                <Text style={{ color: '#FFFFFF', fontSize: compactCards ? 8 : 9, fontWeight: 'bold' }}>
                                                    {family.memberNumbers[index]}
                                                </Text>
                                            </View>
                                            <View style={{ flex: 1 }}>
                                                <View style={{ flexDirection: 'row', alignItems: 'baseline', marginBottom: 2 }}>
                                                    <Text style={{ flex: 1, color: COLORS.ink, fontSize: compactCards ? 9.5 : 11.5, fontWeight: 'bold' }}>
                                                        {member.full_name || 'Chưa rõ tên'}
                                                    </Text>
                                                    <Text style={{ color: COLORS.muted, fontSize: compactCards ? 7.5 : 8.5 }}>
                                                        {member.gender || 'Chưa rõ giới tính'}
                                                    </Text>
                                                </View>
                                                <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 2 }}>
                                                    <Text style={{ color: COLORS.muted, fontSize: compactCards ? 7.5 : 8.5, marginRight: 12 }}>
                                                        <Text style={{ color: COLORS.ink }}>Chi/phái: </Text>
                                                        {member.branch || 'Chưa cập nhật'}
                                                    </Text>
                                                    <Text style={{ color: COLORS.muted, fontSize: compactCards ? 7.5 : 8.5 }}>
                                                        <Text style={{ color: COLORS.ink }}>Sinh / mất: </Text>
                                                        {formatMemberDates(member)}
                                                    </Text>
                                                </View>
                                                {!compactCards && childrenLabel && (
                                                    <Text style={{ color: COLORS.muted, fontSize: 8.5, lineHeight: 1.25, marginTop: 3 }}>
                                                        <Text style={{ color: COLORS.ink, fontWeight: 'bold' }}>Con: </Text>
                                                        {childrenLabel}
                                                    </Text>
                                                )}
                                                {!compactCards && spouses.map(spouse => (
                                                    <View
                                                        key={String(spouse.id)}
                                                        style={{
                                                            marginTop: 4,
                                                            flexDirection: 'row',
                                                            backgroundColor: '#F4ECD6',
                                                            borderRadius: 4,
                                                            paddingVertical: 3,
                                                            paddingHorizontal: 6
                                                        }}
                                                    >
                                                        <Text style={{ width: 50, color: COLORS.primary, fontSize: 8.5, fontWeight: 'bold' }}>
                                                            {spouseLabel}
                                                        </Text>
                                                        <Text style={{ flex: 1, color: COLORS.ink, fontSize: 9.5, fontWeight: 'bold' }}>
                                                            {spouse.full_name || 'Chưa rõ tên'}
                                                        </Text>
                                                    </View>
                                                ))}
                                            </View>
                                        </View>
                                    );
                                };
                                const memberColumns = compactCards
                                    ? [
                                        family.members.slice(0, columnBreak),
                                        family.members.slice(columnBreak)
                                    ]
                                    : [family.members];
                                return (
                                    <View key={`${family.label}-${familyIndex}`}>
                                        <View
                                            style={{
                                                flexDirection: 'row',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                                backgroundColor: '#EFE3C6',
                                                borderRadius: 4,
                                                paddingVertical: 5,
                                                paddingHorizontal: 9,
                                                marginBottom: 7
                                            }}
                                        >
                                            <Text style={{ color: COLORS.muted, fontSize: 8.5, flex: 1 }}>
                                                {family.label}{family.continuation ? ' (tiếp)' : ''}
                                            </Text>
                                            <Text style={{ color: COLORS.primary, fontSize: 8, marginLeft: 8 }}>
                                                {family.totalCount} người con
                                            </Text>
                                        </View>
                                        <View style={compactCards
                                            ? { flexDirection: 'row', justifyContent: 'space-between' }
                                            : undefined}
                                        >
                                            {memberColumns.map((members, columnIndex) => (
                                                <View
                                                    key={columnIndex}
                                                    style={compactCards ? { width: '48.5%' } : undefined}
                                                >
                                                    {members.map((member, index) =>
                                                        renderMemberCard(member, index + columnIndex * columnBreak)
                                                    )}
                                                </View>
                                            ))}
                                        </View>
                                    </View>
                                );
                            })}
                        </View>
                    ))}
                </View>
            ))}
        </Page>
    );
}

function MemberProfilePage({ profile, personById, spousesByPerson, options }) {
    const { member } = profile;
    const spouseIds = spousesByPerson.get(String(member.id)) || [];
    const parentNames = [
        personById.get(String(member.fid))?.full_name,
        personById.get(String(member.mid))?.full_name
    ].filter(Boolean).join(' / ') || 'Chưa cập nhật';
    const details = [
        ['Đời', member.generation ? `Đời ${member.generation}` : 'Chưa cập nhật'],
        ['Chi/phái', member.branch || 'Chưa cập nhật'],
        ['Ngày sinh / mất', formatMemberDates(member)],
        ['Cha / mẹ', parentNames],
        ['Vợ / chồng', familyNamesFor(spouseIds, personById)],
        ['Nghề nghiệp', member.job || 'Chưa cập nhật']
    ];
    return (
        <Page size="A4" style={bookPageStyle(options, { paddingTop: 52, paddingBottom: 54 })}>
            <VineBorder options={options} />
            <PageNumber options={options} />
            <Text style={{ ...pageStyles.heading, fontSize: 22 }}>
                {member.full_name || 'Hồ sơ thành viên'}{profile.pageIndex > 0 ? ' (tiếp)' : ''}
            </Text>
            <View style={pageStyles.underline} />
            {profile.pageIndex === 0 && options.includeImages && member.image && (
                <Image
                    src={member.image}
                    style={{ width: 120, height: 140, objectFit: 'cover', marginBottom: 16 }}
                />
            )}
            {profile.pageIndex === 0 && <View style={{ marginBottom: 20 }}>
                {details.map(([label, value]) => (
                    <View key={label} style={{ flexDirection: 'row', marginBottom: 7 }}>
                        <Text style={{ width: 115, fontSize: 9, color: COLORS.muted }}>{label}</Text>
                        <Text style={{ flex: 1, fontSize: 9 }}>{value}</Text>
                    </View>
                ))}
            </View>}
            <Text style={{ fontSize: 11, color: COLORS.primary, fontWeight: 'bold', marginBottom: 7 }}>
                HỒ SƠ CUỘC ĐỜI{profile.pageCount > 1 ? ` · phần ${profile.pageIndex + 1}/${profile.pageCount}` : ''}
            </Text>
            <Text style={{ fontSize: 10, lineHeight: 1.65 }}>
                {profile.biography}
            </Text>
        </Page>
    );
}

function SpousesPage({ pairs, pageIndex, pageCount, options }) {
    const pagePairs = pairs.slice(pageIndex * 18, (pageIndex + 1) * 18);
    return (
        <Page size="A4" style={bookPageStyle(options)}>
            <VineBorder options={options} />
            <PageNumber options={options} />
            <Text style={pageStyles.heading}>DÂU VÀ RỂ</Text>
            <View style={pageStyles.underline} />
            <Text style={pageStyles.intro}>Các mối liên kết vợ/chồng được ghi nhận trong hồ sơ thành viên.</Text>
            {pagePairs.map(([first, second]) => (
                <View key={`${first.id}-${second.id}`} style={{ flexDirection: 'row', borderBottomWidth: 0.6, borderBottomColor: COLORS.divider, paddingVertical: 8 }}>
                    <Text style={{ flex: 1, fontSize: 9 }}>{first.full_name || 'Chưa rõ tên'}</Text>
                    <Text style={{ width: 52, textAlign: 'center', color: COLORS.primary }}>với</Text>
                    <Text style={{ flex: 1, fontSize: 9 }}>{second.full_name || 'Chưa rõ tên'}</Text>
                </View>
            ))}
            {pageCount > 1 && <Text style={{ marginTop: 10, color: COLORS.muted, fontSize: 8 }}>Phần {pageIndex + 1}/{pageCount}</Text>}
        </Page>
    );
}

function AppendixPage({ members, pageIndex, pageCount, options }) {
    const pageMembers = members.slice(pageIndex * 18, (pageIndex + 1) * 18);
    return (
        <Page size="A4" style={bookPageStyle(options)}>
            <VineBorder options={options} />
            <PageNumber options={options} />
            <Text style={pageStyles.heading}>PHỤ LỤC NGƯỜI ĐÃ KHUẤT</Text>
            <View style={pageStyles.underline} />
            {pageMembers.map(member => (
                <View key={String(member.id)} style={{ flexDirection: 'row', borderBottomWidth: 0.6, borderBottomColor: COLORS.divider, paddingVertical: 7 }}>
                    <Text style={{ flex: 1, fontSize: 9 }}>{member.full_name || 'Chưa rõ tên'}</Text>
                    <Text style={{ width: 110, textAlign: 'right', fontSize: 9, color: COLORS.muted }}>
                        {formatMemberDates(member)}
                    </Text>
                </View>
            ))}
            {pageCount > 1 && <Text style={{ marginTop: 10, color: COLORS.muted, fontSize: 8 }}>Phần {pageIndex + 1}/{pageCount}</Text>}
        </Page>
    );
}

function ClanBookDocument({
    family,
    treePages,
    folderTreePages,
    registerPages,
    profiles,
    spousePairs,
    deceasedMembers,
    introductionPages,
    generationCount,
    branchCount,
    options
}) {
    const registerPageCount = registerPages.length;
    const childrenByMember = createRegisterChildrenByParent(family.members);
    const spousePageCount = Math.ceil(spousePairs.length / 18);
    const appendixPageCount = Math.ceil(deceasedMembers.length / 18);
    const pageCounts = {
        introduction: introductionPages.length,
        statistics: options.includeStatistics ? 1 : 0,
        tree: treePages.length,
        folderTree: folderTreePages.length,
        register: registerPageCount,
        spouses: spousePageCount,
        profiles: profiles.length,
        appendix: appendixPageCount
    };
    const sections = planClanBookSections(pageCounts, options);
    return (
        <Document title={`Sổ gia phả ${options.familyName}`} author="Family Tree">
            {options.includeCover && <BookCoverPage
                memberCount={family.members.length}
                generationCount={generationCount}
                branchCount={branchCount}
                options={options}
            />}
            {options.includeContents && <BookContentsPage sections={sections} memberCount={family.members.length} options={options} />}
            {options.includeIntroduction && introductionPages.map((section, pageIndex) => (
                <BookIntroductionPage
                    key={`intro-${pageIndex}`}
                    section={section}
                    options={options}
                    memberCount={family.members.length}
                    generationCount={generationCount}
                />
            ))}
            {options.includeStatistics && <BookStatisticsPage family={family} generationCount={generationCount} branchCount={branchCount} options={options} />}
            {options.includeTree && treePages.map(page => (
                <TreeDiagramPage
                    key={`tree-${page.sequence}`}
                    page={page}
                    personById={family.personById}
                    childrenByParent={family.childrenByParent}
                    spousesByPerson={family.spousesByPerson}
                    options={options}
                />
            ))}
            {options.includeFolderTree && folderTreePages.map(page => (
                <FolderTreePage
                    key={`folder-tree-${page.sequence}`}
                    page={page}
                    options={options}
                />
            ))}
            {options.includeRegister && registerPages.map(page => (
                <MemberRegisterPage
                    key={`register-${page.sequence}`}
                    groups={page.groups}
                    personById={family.personById}
                    spousesByPerson={family.spousesByPerson}
                    childrenByMember={childrenByMember}
                    options={options}
                />
            ))}
            {options.includeSpouses && spousePairs.length > 0 && Array.from({ length: spousePageCount }, (_, pageIndex) => (
                <SpousesPage key={`spouses-${pageIndex}`} pairs={spousePairs} pageIndex={pageIndex} pageCount={spousePageCount} options={options} />
            ))}
            {options.includeProfiles && profiles.map((profile, index) => (
                <MemberProfilePage
                    key={`profile-${profile.member.id}-${profile.pageIndex}-${index}`}
                    profile={profile}
                    personById={family.personById}
                    spousesByPerson={family.spousesByPerson}
                    options={options}
                />
            ))}
            {options.includeAppendix && deceasedMembers.length > 0 && Array.from({ length: appendixPageCount }, (_, pageIndex) => (
                <AppendixPage key={`appendix-${pageIndex}`} members={deceasedMembers} pageIndex={pageIndex} pageCount={appendixPageCount} options={options} />
            ))}
        </Document>
    );
}

function createIntroductionPages(options) {
    const pages = [];
    [
        ['LỜI NÓI ĐẦU', options.preface],
        ['PHẢ KÝ - LỊCH SỬ DÒNG HỌ', options.history],
        ['NGOẠI PHẢ', options.ngoai_pha],
        ['PHỤ KHẢO', options.phu_khao]
    ].forEach(([heading, text]) => {
        chunkText(text).forEach(chunk => pages.push({ heading, text: chunk }));
    });
    if (!pages.length) pages.push({ heading: 'LỜI NÓI ĐẦU', text: '' });
    return pages;
}

function getSpousePairs(family) {
    const pairs = [];
    const seen = new Set();
    family.spousesByPerson.forEach((spouseIds, personId) => {
        const first = family.personById.get(String(personId));
        if (!first) return;
        spouseIds.forEach(spouseId => {
            const second = family.personById.get(String(spouseId));
            if (!second) return;
            const ids = [String(first.id), String(second.id)].sort();
            const key = ids.join(':');
            if (seen.has(key)) return;
            seen.add(key);
            pairs.push([first, second]);
        });
    });
    return pairs.sort((a, b) => comparePdfMembers(a[0], b[0]));
}

function createRegisterChildrenByParent(members) {
    const childrenByParent = new Map();
    members.forEach(child => {
        const parentId = String(child.fid || child.mid || '').trim();
        if (!parentId) return;
        if (!childrenByParent.has(parentId)) childrenByParent.set(parentId, []);
        childrenByParent.get(parentId).push(child);
    });
    childrenByParent.forEach(children => children.sort(comparePdfMembers));
    return childrenByParent;
}

export async function createClanBookPdfBlob(sourceMembers, inputOptions = {}) {
    const options = normalizeClanBookOptions(inputOptions);
    const family = createPdfFamilyDataFromMembers(sourceMembers);
    const treeRoots = options.treeUnlinked
        ? family.roots
        : family.roots.filter(person => family.connectedRootIds.has(idOf(person)));
    const densityBudgets = { readable: 15, balanced: 24, compact: 36 };
    const treePages = options.includeTree
        ? planTreePdfPages({
            ...family,
            roots: treeRoots,
            generationOffset: 0,
            budget: densityBudgets[options.treeDensity],
            singlePage: options.treeLayout === 'single'
        })
        : [];
    const folderTreePages = options.includeFolderTree
        ? planPdfFolderTreePages(family, treeRoots)
        : [];
    const sortedMembers = family.members.slice().sort(comparePdfMembers);
    const siblingsByParents = new Map();
    sortedMembers.forEach(member => {
        const generation = generationOf(member);
        const generationLabel = generation === null ? 'Chưa rõ đời' : `Đời ${generation}`;
        const fatherId = String(member.fid || '').trim();
        const motherId = String(member.mid || '').trim();
        const parentKey = fatherId || motherId
            ? `${fatherId}\u0000${motherId}`
            : `unknown:${String(member.id)}`;
        const key = `${generationLabel}\u0000${parentKey}`;
        if (!siblingsByParents.has(key)) siblingsByParents.set(key, []);
        siblingsByParents.get(key).push(member);
    });
    const siblingOrderByMember = new Map();
    siblingsByParents.forEach(siblings => {
        siblings.sort(comparePdfMembers).forEach((member, index) => {
            const order = Number.parseInt(member.order, 10);
            siblingOrderByMember.set(
                String(member.id),
                Number.isFinite(order) && order > 0 ? order : index + 1
            );
        });
    });
    const groupsByGeneration = new Map();
    sortedMembers.forEach(member => {
        const generation = generationOf(member);
        const key = generation === null ? 'Chưa rõ đời' : `Đời ${generation}`;
        if (!groupsByGeneration.has(key)) {
            groupsByGeneration.set(key, {
                label: key,
                totalCount: 0,
                branchesByKey: new Map(),
                parentCountsByKey: new Map()
            });
        }
        const generationGroup = groupsByGeneration.get(key);
        const branchKey = branchKeyOf(member);
        if (!generationGroup.branchesByKey.has(branchKey)) {
            generationGroup.branchesByKey.set(branchKey, {
                key: branchKey,
                label: branchLabelOf(member),
                totalCount: 0,
                familiesByParents: new Map()
            });
        }
        const branchGroup = generationGroup.branchesByKey.get(branchKey);
        const fatherId = String(member.fid || '').trim();
        const motherId = String(member.mid || '').trim();
        const parentKey = fatherId || motherId
            ? `${fatherId}\u0000${motherId}`
            : `unknown:${String(member.id)}`;
        generationGroup.parentCountsByKey.set(
            parentKey,
            (generationGroup.parentCountsByKey.get(parentKey) || 0) + 1
        );
        if (!branchGroup.familiesByParents.has(parentKey)) {
            const fatherName = family.personById.get(fatherId)?.full_name;
            const motherName = family.personById.get(motherId)?.full_name;
            const label = fatherId || motherId
                ? `Con của ${fatherName || 'chưa rõ cha'} và ${motherName || 'chưa rõ mẹ'}`
                : 'Cha mẹ chưa cập nhật';
            branchGroup.familiesByParents.set(parentKey, {
                label,
                parentKey,
                members: []
            });
        }
        branchGroup.familiesByParents.get(parentKey).members.push(member);
        branchGroup.totalCount += 1;
        generationGroup.totalCount += 1;
    });
    const registerGroups = Array.from(groupsByGeneration.values()).map(group => ({
        label: group.label,
        totalCount: group.totalCount,
        branches: Array.from(group.branchesByKey.values())
            .sort((first, second) => comparePdfBranches(
                { branch: first.key },
                { branch: second.key }
            ))
            .map(branch => ({
                label: branch.label,
                totalCount: branch.totalCount,
                families: Array.from(branch.familiesByParents.values()).map(familyGroup => ({
                    label: familyGroup.label,
                    totalCount: group.parentCountsByKey.get(familyGroup.parentKey),
                    members: familyGroup.members,
                    memberNumbers: familyGroup.members.map(member =>
                        siblingOrderByMember.get(String(member.id))
                    )
                }))
            }))
    }));
    const registerPages = planMemberRegisterPages(registerGroups);
    const profiles = options.includeProfiles ? sortedMembers.flatMap(member => {
        const hasBiography = String(member.biography || member.note || '').trim();
        const hasImage = options.includeImages && String(member.image || '').trim();
        if (!hasBiography && !String(member.job || '').trim() && !hasImage) return [];
        const biography = String(member.biography || member.note || member.job || '').trim() ||
            'Chưa có nội dung tiểu sử.';
        const pages = chunkText(biography);
        return pages.map((text, pageIndex) => ({
            member,
            biography: text,
            pageIndex,
            pageCount: pages.length
        }));
    }) : [];
    const spousePairs = options.includeSpouses ? getSpousePairs(family) : [];
    const deceasedMembers = options.includeAppendix
        ? sortedMembers.filter(member =>
            String(member.death_date || '').trim() &&
            member.is_live !== true &&
            member.is_living !== true
        )
        : [];
    const introductionPages = createIntroductionPages(options);
    const generations = new Set(sortedMembers.map(generationOf).filter(generation => generation !== null));
    const branches = new Set(sortedMembers.map(member => String(member.branch || '').trim())
        .filter(Boolean));
    return pdf(
        <ClanBookDocument
            family={family}
            treePages={treePages}
            folderTreePages={folderTreePages}
            registerPages={registerPages}
            profiles={profiles}
            spousePairs={spousePairs}
            deceasedMembers={deceasedMembers}
            introductionPages={introductionPages}
            generationCount={generations.size}
            branchCount={branches.size}
            options={options}
        />
    ).toBlob();
}
