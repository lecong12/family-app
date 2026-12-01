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
import { createPdfFamilyDataFromMembers } from './pdf-family-data.mjs';
import { planTreePdfPages } from './tree-pdf-pages.js';
import vietnameseSerifFont from '../fonts/NotoSerif-Vietnamese.ttf';

const PAGE_WIDTH = 842;
const PAGE_HEIGHT = 595;
const SIDE_PADDING = 38;
const CARD_WIDTH = 82;
const CARD_HEIGHT = 50;
const MARRIAGE_GAP = 7;
const SIBLING_GAP = 20;
const ROOT_GAP = 32;
const ROW_GAP = 18;

const COLORS = {
    ink: '#1F1A17',
    muted: '#6F665F',
    primary: '#7A2230',
    accent: '#B8862A',
    paper: '#F8F1E1',
    male: '#EFE0B8',
    female: '#EFCDBE',
    spouse: '#F4EBD6',
    neutral: '#EDE5D3'
};

Font.register({ family: 'TreePdfV2Serif', src: vietnameseSerifFont });

function idOf(person) {
    return String(person.id);
}

function wrapName(value, maxLength = 15, maxLines = 3) {
    const words = String(value || '?').trim().split(/\s+/).filter(Boolean);
    const lines = [];
    let line = '';

    words.forEach(word => {
        let remaining = word;
        while (Array.from(remaining).length > maxLength) {
            if (line) {
                lines.push(line);
                line = '';
            }
            const characters = Array.from(remaining);
            lines.push(characters.slice(0, maxLength).join(''));
            remaining = characters.slice(maxLength).join('');
        }

        const candidate = line ? `${line} ${remaining}` : remaining;
        if (Array.from(candidate).length > maxLength && line) {
            lines.push(line);
            line = remaining;
        } else {
            line = candidate;
        }
    });

    if (line) lines.push(line);
    if (lines.length > maxLines) {
        lines.length = maxLines;
        const lastLine = Array.from(lines[maxLines - 1]);
        lines[maxLines - 1] = `${lastLine.slice(0, maxLength - 1).join('')}…`;
    }
    return lines.length ? lines : ['?'];
}

function yearLabel(person) {
    const yearFrom = value => String(value || '').match(/\b\d{4}\b/)?.[0] || '';
    const birth = yearFrom(person.birth_date);
    const death = yearFrom(person.death_date);
    const isLiving = person.is_living === true || person.is_live === true;
    if (birth && death) return `${birth}–${death}`;
    if (birth && isLiving) return `sinh ${birth}`;
    if (birth) return `${birth}–`;
    if (death && !isLiving) return `–${death}`;
    return '';
}

function cardColor(person, spouse) {
    if (spouse) return COLORS.spouse;
    if (person.gender === 'Nam' || person.gender === 'M') return COLORS.male;
    if (person.gender === 'Nữ' || person.gender === 'F') return COLORS.female;
    return COLORS.neutral;
}

function layoutPageTree(page, family) {
    const { childrenByParent, personById, spousesByPerson } = family;
    const included = person => !page.memberFilter || page.memberFilter.has(idOf(person));
    const childrenOf = id => (childrenByParent.get(String(id)) || [])
        .map(childId => personById.get(String(childId)))
        .filter(person => person && included(person));

    const lineageIds = new Set();
    const collectLineage = person => {
        const id = idOf(person);
        if (lineageIds.has(id)) return;
        lineageIds.add(id);
        childrenOf(id).forEach(collectLineage);
    };
    page.roots.forEach(collectLineage);

    const spousesOf = person => (spousesByPerson.get(idOf(person)) || [])
        .map(String)
        .filter(spouseId => spouseId !== idOf(person) && !lineageIds.has(spouseId))
        .map(spouseId => personById.get(spouseId))
        .filter(Boolean);

    const buildNode = (person, ancestors = new Set()) => {
        const id = idOf(person);
        if (ancestors.has(id)) return null;
        const nextAncestors = new Set(ancestors);
        nextAncestors.add(id);

        const spouses = spousesOf(person);
        const children = childrenOf(id)
            .map(child => buildNode(child, nextAncestors))
            .filter(Boolean);
        const coupleWidth = CARD_WIDTH * (spouses.length + 1) +
            MARRIAGE_GAP * spouses.length;
        const childrenWidth = children.reduce((width, child) => width + child.width, 0) +
            SIBLING_GAP * Math.max(0, children.length - 1);

        return {
            person,
            spouses,
            children,
            coupleWidth,
            width: Math.max(coupleWidth, childrenWidth)
        };
    };

    const rootNodes = page.roots.map(person => buildNode(person)).filter(Boolean);
    const cards = [];
    const parentLinks = [];
    const marriageLinks = [];
    let maxDepth = 0;

    const placeNode = (node, left, depth) => {
        maxDepth = Math.max(maxDepth, depth);
        const coupleLeft = left + (node.width - node.coupleWidth) / 2;
        const y = depth * (CARD_HEIGHT + ROW_GAP);
        const primary = {
            person: node.person,
            x: coupleLeft,
            y,
            spouse: false,
            coupleCenterX: coupleLeft + node.coupleWidth / 2
        };
        cards.push(primary);

        let spouseX = coupleLeft + CARD_WIDTH + MARRIAGE_GAP;
        node.spouses.forEach(person => {
            const spouse = {
                person,
                x: spouseX,
                y,
                spouse: true,
                coupleCenterX: primary.coupleCenterX
            };
            cards.push(spouse);
            marriageLinks.push({ first: primary, second: spouse });
            spouseX += CARD_WIDTH + MARRIAGE_GAP;
        });

        const childrenWidth = node.children.reduce((width, child) => width + child.width, 0) +
            SIBLING_GAP * Math.max(0, node.children.length - 1);
        let childLeft = left + (node.width - childrenWidth) / 2;
        node.children.forEach(child => {
            const childCard = placeNode(child, childLeft, depth + 1);
            parentLinks.push({ parent: primary, child: childCard });
            childLeft += child.width + SIBLING_GAP;
        });
        return primary;
    };

    const rootsWidth = rootNodes.reduce((width, root) => width + root.width, 0) +
        ROOT_GAP * Math.max(0, rootNodes.length - 1);
    let rootLeft = 0;
    rootNodes.forEach(root => {
        placeNode(root, rootLeft, 0);
        rootLeft += root.width + ROOT_GAP;
    });

    const contentHeight = Math.max(1, maxDepth * (CARD_HEIGHT + ROW_GAP) + CARD_HEIGHT);
    return { cards, parentLinks, marriageLinks, contentWidth: Math.max(1, rootsWidth), contentHeight };
}

function splitWidePages(pages, family, budget) {
    const visibleChildren = (page, id) => (family.childrenByParent.get(String(id)) || [])
        .map(childId => family.personById.get(String(childId)))
        .filter(person => person &&
            (!page.memberFilter || page.memberFilter.has(idOf(person))));

    const collectPageMembers = (page, roots) => {
        const included = new Set();
        const stack = roots.slice().reverse();
        while (stack.length) {
            const person = stack.pop();
            const id = idOf(person);
            if (included.has(id) || (page.memberFilter && !page.memberFilter.has(id))) continue;
            included.add(id);
            const children = visibleChildren(page, id);
            for (let index = children.length - 1; index >= 0; index--) {
                stack.push(children[index]);
            }
        }
        return included;
    };

    const output = [];
    const appendRefinedPage = (page, depth = 0) => {
        if (depth > 8) {
            output.push(page);
            return;
        }

        const isWideRootSet = page.roots.length > budget ||
            page.roots.some(root => visibleChildren(page, idOf(root)).length > budget);
        if (isWideRootSet && page.roots.length > 1) {
            page.roots.forEach((root, index) => {
                appendRefinedPage({
                    ...page,
                    roots: [root],
                    memberFilter: collectPageMembers(page, [root]),
                    title: `${page.title} — Nhánh ${index + 1}`
                }, depth + 1);
            });
            return;
        }

        if (page.roots.length === 1) {
            const root = page.roots[0];
            const children = visibleChildren(page, idOf(root));
            if (children.length > budget) {
                for (let start = 0; start < children.length; start += budget) {
                    const group = children.slice(start, start + budget);
                    const members = collectPageMembers(page, [root, ...group]);
                    appendRefinedPage({
                        ...page,
                        roots: [root],
                        memberFilter: members,
                        title: `${page.title} — Nhánh ${start + 1}-${start + group.length}`,
                        subtitle: 'Tổng quan một phần các nhánh con'
                    }, depth + 1);
                }
                return;
            }
        }

        output.push(page);
    };

    pages.forEach(page => appendRefinedPage(page));
    return output.map((page, sequence) => ({ ...page, sequence }));
}

function PageFrame() {
    return (
        <View
            fixed
            style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: PAGE_WIDTH,
                height: PAGE_HEIGHT
            }}
        >
            <Svg width={PAGE_WIDTH} height={PAGE_HEIGHT}>
                <Rect
                    x={20}
                    y={20}
                    width={PAGE_WIDTH - 40}
                    height={PAGE_HEIGHT - 40}
                    fill="none"
                    stroke={COLORS.primary}
                    strokeWidth={1.2}
                />
                <Rect
                    x={26}
                    y={26}
                    width={PAGE_WIDTH - 52}
                    height={PAGE_HEIGHT - 52}
                    fill="none"
                    stroke={COLORS.accent}
                    strokeWidth={0.45}
                />
            </Svg>
        </View>
    );
}

function LegendItem({ label, color, dashed = false }) {
    return (
        <View style={{ flexDirection: 'row', alignItems: 'center', marginRight: 12 }}>
            <Svg width={13} height={9}>
                <Rect
                    x={0.5}
                    y={1}
                    width={11}
                    height={7}
                    fill={color}
                    stroke={COLORS.accent}
                    strokeWidth={0.55}
                    strokeDasharray={dashed ? '2 1.5' : undefined}
                />
            </Svg>
            <Text style={{ marginLeft: 4, fontSize: 8, color: COLORS.muted }}>{label}</Text>
        </View>
    );
}

function TreePageV2({ page, family }) {
    const layout = layoutPageTree(page, family);
    if (!layout.cards.length) throw new Error('Không có thành viên để vẽ trang PDF.');

    const diagramWidth = PAGE_WIDTH - SIDE_PADDING * 2;
    const diagramHeight = 386;

    return (
        <Page
            size="A4"
            orientation="landscape"
            style={{
                fontFamily: 'TreePdfV2Serif',
                fontSize: 10,
                color: COLORS.ink,
                backgroundColor: COLORS.paper,
                paddingTop: 40,
                paddingBottom: 52,
                paddingHorizontal: SIDE_PADDING
            }}
        >
            <PageFrame />
            <Text
                style={{
                    fontSize: 19,
                    lineHeight: 1.2,
                    color: COLORS.primary,
                    marginBottom: 3
                }}
            >
                {page.title || 'Sơ đồ cây gia phả'}
            </Text>
            <View
                style={{
                    width: 58,
                    height: 1.5,
                    backgroundColor: COLORS.accent,
                    marginBottom: 6
                }}
            />
            <Text style={{ fontSize: 8.5, color: COLORS.muted, marginBottom: 6 }}>
                {page.subtitle ||
                    'Sơ đồ được chia theo nhánh để giữ tên dễ đọc; đường nối thể hiện quan hệ cha mẹ – con.'}
            </Text>
            <View style={{ alignItems: 'center' }}>
                <Svg
                    width={diagramWidth}
                    height={diagramHeight}
                    viewBox={`0 0 ${layout.contentWidth} ${layout.contentHeight}`}
                    preserveAspectRatio="xMidYMin meet"
                >
                    {layout.parentLinks.map((link, index) => {
                        const startY = link.parent.y + CARD_HEIGHT;
                        const endY = link.child.y;
                        const middleY = (startY + endY) / 2;
                        return (
                            <Path
                                key={`parent-${index}`}
                                d={`M ${link.parent.coupleCenterX} ${startY} V ${middleY} H ${link.child.x + CARD_WIDTH / 2} V ${endY}`}
                                stroke={COLORS.accent}
                                strokeWidth={0.9}
                                fill="none"
                            />
                        );
                    })}
                    {layout.marriageLinks.map((link, index) => (
                        <Path
                            key={`marriage-${index}`}
                            d={`M ${link.first.x + CARD_WIDTH} ${link.first.y + CARD_HEIGHT / 2} H ${link.second.x}`}
                            stroke={COLORS.primary}
                            strokeWidth={0.9}
                            fill="none"
                        />
                    ))}
                    {layout.cards.map((card, index) => {
                        const nameLines = wrapName(card.person.full_name);
                        const year = yearLabel(card.person);
                        const nameOffset = nameLines.length === 1 ? 24 : 18;
                        return (
                            <React.Fragment key={`${idOf(card.person)}-${index}`}>
                                <Rect
                                    x={card.x}
                                    y={card.y}
                                    width={CARD_WIDTH}
                                    height={CARD_HEIGHT}
                                    rx={3}
                                    ry={3}
                                    fill={cardColor(card.person, card.spouse)}
                                    stroke={COLORS.accent}
                                    strokeWidth={0.8}
                                    strokeDasharray={card.spouse ? '2 1.5' : undefined}
                                />
                                <Rect
                                    x={card.x + 2}
                                    y={card.y + 2}
                                    width={CARD_WIDTH - 4}
                                    height={CARD_HEIGHT - 4}
                                    rx={2}
                                    ry={2}
                                    fill="none"
                                    stroke={COLORS.accent}
                                    strokeWidth={0.3}
                                />
                                {nameLines.map((line, lineIndex) => (
                                    <Text
                                        key={`name-${lineIndex}`}
                                        x={card.x + CARD_WIDTH / 2}
                                        y={card.y + nameOffset + lineIndex * 8}
                                        style={{
                                            fontFamily: 'TreePdfV2Serif',
                                            fontSize: 7.5,
                                            fill: COLORS.ink,
                                            textAnchor: 'middle'
                                        }}
                                    >
                                        {line}
                                    </Text>
                                ))}
                                {year && (
                                    <Text
                                        x={card.x + CARD_WIDTH / 2}
                                        y={card.y + CARD_HEIGHT - 5}
                                        style={{
                                            fontFamily: 'TreePdfV2Serif',
                                            fontSize: 6.5,
                                            fill: COLORS.muted,
                                            textAnchor: 'middle'
                                        }}
                                    >
                                        {year}
                                    </Text>
                                )}
                            </React.Fragment>
                        );
                    })}
                </Svg>
            </View>
            <View
                style={{
                    position: 'absolute',
                    left: SIDE_PADDING,
                    bottom: 23,
                    flexDirection: 'row',
                    alignItems: 'center'
                }}
            >
                <LegendItem label="Nam" color={COLORS.male} />
                <LegendItem label="Nữ" color={COLORS.female} />
                <LegendItem label="Vợ/chồng" color={COLORS.spouse} dashed />
            </View>
            <Text
                fixed
                style={{
                    position: 'absolute',
                    right: SIDE_PADDING,
                    bottom: 23,
                    fontSize: 8,
                    color: COLORS.muted
                }}
                render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`}
            />
        </Page>
    );
}

function TreePdfV2Document({ pages, family }) {
    return (
        <Document title="Sơ đồ cây gia phả" author="Gia Phả Họ Lê Công">
            {pages.map(page => (
                <TreePageV2 key={page.sequence} page={page} family={family} />
            ))}
        </Document>
    );
}

export async function createTreePdfV2Blob(sourceMembers) {
    const family = createPdfFamilyDataFromMembers(sourceMembers);
    const plannedPages = planTreePdfPages({
        ...family,
        generationOffset: 0,
        budget: 8
    });
    const pages = splitWidePages(plannedPages, family, 8);
    if (!pages.length) throw new Error('Không có nhánh gia phả hợp lệ để xuất PDF.');
    return pdf(<TreePdfV2Document pages={pages} family={family} />).toBlob();
}
