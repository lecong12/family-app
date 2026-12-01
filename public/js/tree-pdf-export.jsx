import React from 'react';
import {
    Document,
    Font,
    Page,
    Path,
    Rect,
    Svg,
    Text,
    View,
    pdf
} from '@react-pdf/renderer';
import { planTreePdfPages } from './tree-pdf-pages';
import vietnameseSerifFont from '../fonts/NotoSerif-Vietnamese.ttf';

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
const SVG_WIDTH = PAGE_WIDTH - 56 * 2;
const SVG_HEIGHT = 352;
const SIDE_PAD = 56;
const TOP_PAD = 60;
const BOTTOM_PAD = 68;
const MAX_PDF_SIDE = 14400;

Font.register({ family: 'TreeSerif', src: vietnameseSerifFont });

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
        marginBottom: 2
    },
    underline: {
        width: 60,
        height: 1.5,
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

function getVisibleRoots() {
    const svg = document.querySelector('#tree-canvas svg');
    if (!svg) throw new Error('Không tìm thấy cây gia phả để tải.');
    const contentGroup = Array.from(svg.children).find(element =>
        element.tagName.toLowerCase() === 'g' &&
        !element.classList.contains('generation-axis')
    );
    if (!contentGroup) throw new Error('Không tìm thấy nội dung cây gia phả.');
    const roots = Array.from(contentGroup.children)
        .filter(element => element.classList.contains('node'))
        .map(element => element.__data__)
        .filter(node => node?.parent?.data?.id === 'super-root');
    if (!roots.length) throw new Error('Không tìm thấy gốc cây gia phả để dàn trang.');
    return roots;
}

function createFamilyData(hierarchyRoots) {
    const nodes = [];
    const stack = [...hierarchyRoots].reverse();
    const seenNodes = new Set();
    while (stack.length) {
        const node = stack.pop();
        if (!node || seenNodes.has(node)) continue;
        seenNodes.add(node);
        nodes.push(node);
        const children = node.children || [];
        for (let index = children.length - 1; index >= 0; index--) {
            stack.push(children[index]);
        }
    }

    const personById = new Map();
    nodes.forEach(node => {
        const source = [
            ...(node.data?.members || []),
            ...(node.data?.lineageMember ? [node.data.lineageMember] : [])
        ];
        source.forEach(person => {
            if (person?.id !== undefined && person?.id !== null) {
                personById.set(idOf(person), person);
            }
        });
    });

    const childrenByParent = new Map();
    const addChild = (parentId, childId) => {
        const parentKey = String(parentId);
        const childKey = String(childId);
        if (!childrenByParent.has(parentKey)) childrenByParent.set(parentKey, []);
        const childList = childrenByParent.get(parentKey);
        if (!childList.includes(childKey)) childList.push(childKey);
    };
    nodes.forEach(node => {
        if (!node.parent || node.parent.data?.id === 'super-root') return;
        const child = node.data?.lineageMember || node.data?.members?.[0];
        if (!child || child.generation === null || child.generation === undefined) return;
        const parentMembers = node.parent.data?.members || [];
        const parentIds = new Set(parentMembers.map(idOf));
        const biologicalParents = [child.fid, child.mid]
            .filter(parentId => parentId !== null && parentId !== undefined)
            .map(String)
            .filter(parentId => parentIds.has(parentId));
        if (!biologicalParents.length) return;
        const lineageParent = node.parent.data?.lineageMember || parentMembers[0];
        if (lineageParent) addChild(lineageParent.id, child.id);
    });

    const spousesByPerson = new Map();
    const addSpouse = (firstId, secondId) => {
        if (firstId === undefined || firstId === null || secondId === undefined || secondId === null) return;
        const first = String(firstId);
        const second = String(secondId);
        if (first === second || !personById.has(first) || !personById.has(second)) return;
        if (!spousesByPerson.has(first)) spousesByPerson.set(first, []);
        if (!spousesByPerson.has(second)) spousesByPerson.set(second, []);
        if (!spousesByPerson.get(first).includes(second)) spousesByPerson.get(first).push(second);
        if (!spousesByPerson.get(second).includes(first)) spousesByPerson.get(second).push(first);
    };
    nodes.forEach(node => {
        const members = node.data?.members || [];
        members.forEach(member => addSpouse(member.id, member.pid));
        const primaryId = node.data?.lineageMember?.id ?? members[0]?.id;
        for (const member of members) {
            if (String(member.id) !== String(primaryId)) addSpouse(primaryId, member.id);
        }
    });

    const roots = hierarchyRoots
        .map(node => node.data?.lineageMember || node.data?.members?.[0])
        .filter(person => person && person.generation !== null && person.generation !== undefined);
    return { roots, childrenByParent, personById, spousesByPerson };
}

function VineBorder({ width = PAGE_WIDTH, height = PAGE_HEIGHT }) {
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
            <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
                <Rect
                    x={24}
                    y={24}
                    width={width - 48}
                    height={height - 48}
                    fill="none"
                    stroke="#3A2A22"
                    strokeWidth={2.4}
                />
                <Rect
                    x={32}
                    y={32}
                    width={width - 64}
                    height={height - 64}
                    fill="none"
                    stroke={COLORS.accent}
                    strokeWidth={0.7}
                />
                <Path
                    d={`M32 96 C42 96 48 90 48 80 M32 96 C40 102 46 106 54 106
                    M${width - 32} 96 C${width - 42} 96 ${width - 48} 90 ${width - 48} 80
                    M${width - 32} 96 C${width - 40} 102 ${width - 46} 106 ${width - 54} 106
                    M32 ${height - 96} C42 ${height - 96} 48 ${height - 90} 48 ${height - 80}
                    M32 ${height - 96} C40 ${height - 102} 46 ${height - 106} 54 ${height - 106}
                    M${width - 32} ${height - 96} C${width - 42} ${height - 96} ${width - 48} ${height - 90} ${width - 48} ${height - 80}
                    M${width - 32} ${height - 96} C${width - 40} ${height - 102} ${width - 46} ${height - 106} ${width - 54} ${height - 106}`}
                    fill="none"
                    stroke={COLORS.accent}
                    strokeWidth={1}
                />
            </Svg>
        </View>
    );
}

function PageNumber() {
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
    spousesByPerson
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
        const columns = Math.max(1, Math.ceil(Math.sqrt(singleRoots.length * (SVG_WIDTH / SVG_HEIGHT))));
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
    const headerHeight = 96;
    const fit = fitPage
        ? Math.min(
            1.5,
            (MAX_PDF_SIDE - SIDE_PAD * 2) / contentWidth,
            (MAX_PDF_SIDE - TOP_PAD - BOTTOM_PAD - headerHeight) / contentHeight
        )
        : Math.min(SVG_WIDTH / contentWidth, SVG_HEIGHT / contentHeight);
    const drawWidth = Math.max(1, Math.round(contentWidth * fit));
    const drawHeight = Math.max(1, Math.round(contentHeight * fit));
    const pageWidth = fitPage
        ? Math.max(PAGE_WIDTH, drawWidth + SIDE_PAD * 2)
        : PAGE_WIDTH;
    const pageHeight = fitPage
        ? Math.max(PAGE_HEIGHT, drawHeight + TOP_PAD + BOTTOM_PAD + headerHeight)
        : PAGE_HEIGHT;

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
                            fontFamily: 'TreeSerif',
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
                            fontFamily: 'TreeSerif',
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
            size={fitPage ? [pageWidth, pageHeight] : 'A4'}
            orientation={fitPage ? undefined : 'landscape'}
            style={pageStyles.page}
        >
            <VineBorder width={pageWidth} height={pageHeight} />
            <PageNumber />
            <Text style={pageStyles.heading}>{page.title}</Text>
            <View style={pageStyles.underline} />
            <Text style={pageStyles.intro}>
                {page.subtitle ||
                    'Mỗi ô là một thành viên; ô nhạt viền đứt là dâu/rể kết hôn vào họ. Tên đọc từ trên xuống. Thuỷ tổ ở đầu, các đời xuôi xuống dưới.'}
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

function TreePdfDocument({ pages, personById, childrenByParent, spousesByPerson }) {
    return (
        <Document title="Sơ đồ cây gia phả" author="Family Tree">
            {pages.map(page => (
                <TreeDiagramPage
                    key={page.sequence}
                    page={page}
                    personById={personById}
                    childrenByParent={childrenByParent}
                    spousesByPerson={spousesByPerson}
                />
            ))}
        </Document>
    );
}

export async function createTreePdfBlobFromData(family) {
    const pages = planTreePdfPages({
        ...family,
        generationOffset: 0,
        budget: 24
    });
    if (!pages.length) throw new Error('Không có trang nào được tạo cho cây gia phả.');
    return pdf(
        <TreePdfDocument
            pages={pages}
            personById={family.personById}
            childrenByParent={family.childrenByParent}
            spousesByPerson={family.spousesByPerson}
        />
    ).toBlob();
}

async function createTreePdfBlob() {
    return createTreePdfBlobFromData(createFamilyData(getVisibleRoots()));
}

if (typeof window !== 'undefined') {
    window.treePdfExport = { createTreePdfBlob };
}
