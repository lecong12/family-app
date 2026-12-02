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
import { displayMember } from './data-adapter.mjs';
import vietnameseSerifFont from '../fonts/NotoSerif-Vietnamese.ttf';

const PT_PER_MM = 72 / 25.4;
const mmToPt = value => value * PT_PER_MM;
const COLORS = {
    ink: '#3d2418',
    muted: '#7a6553',
    red: '#7a1518',
    gold: '#a77b2d',
    paleGold: '#e8d59e',
    paper: '#fff8e6',
    male: '#f1dfb8',
    female: '#f2d3cb',
    wife: '#e9a6ad',
    neutral: '#eee8d8'
};

Font.register({ family: 'TraditionalGenealogySerif', src: vietnameseSerifFont });

function nameCharacters(name) {
    return Array.from(String(name || 'Chưa có họ tên').trim())
        .filter(character => character !== ' ');
}

function cardFill(card) {
    const person = card.member;
    if ((person.gender === 'Nữ' || person.gender === 'F') && card.isSpouse) {
        return COLORS.wife;
    }
    if (person.gender === 'Nam' || person.gender === 'M') return COLORS.male;
    if (person.gender === 'Nữ' || person.gender === 'F') return COLORS.female;
    return COLORS.neutral;
}

function dragonPaths(centerX, centerY) {
    const left = centerX - 390;
    const right = centerX + 190;
    const y = centerY;
    return [
        `M ${left} ${y + 22} C ${left + 36} ${y - 12}, ${left + 80} ${y - 12}, ${left + 116} ${y + 14} C ${left + 137} ${y + 30}, ${left + 156} ${y + 33}, ${left + 174} ${y + 22}`,
        `M ${left + 108} ${y + 14} C ${left + 127} ${y - 2}, ${left + 145} ${y - 5}, ${left + 166} ${y + 3} L ${left + 178} ${y - 8} L ${left + 184} ${y + 7} L ${left + 200} ${y + 11} L ${left + 182} ${y + 22} C ${left + 162} ${y + 31}, ${left + 143} ${y + 29}, ${left + 126} ${y + 21}`,
        `M ${left + 158} ${y + 2} C ${left + 157} ${y - 12}, ${left + 149} ${y - 20}, ${left + 139} ${y - 25} M ${left + 176} ${y + 8} C ${left + 186} ${y - 5}, ${left + 195} ${y - 8}, ${left + 206} ${y - 8}`,
        `M ${left + 35} ${y + 16} C ${left + 44} ${y + 3}, ${left + 54} ${y + 1}, ${left + 65} ${y + 3} M ${left + 64} ${y + 5} C ${left + 75} ${y - 6}, ${left + 89} ${y - 7}, ${left + 100} ${y - 2}`,
        `M ${right} ${y + 22} C ${right + 36} ${y - 12}, ${right + 80} ${y - 12}, ${right + 116} ${y + 14} C ${right + 137} ${y + 30}, ${right + 156} ${y + 33}, ${right + 174} ${y + 22}`,
        `M ${right + 108} ${y + 14} C ${right + 127} ${y - 2}, ${right + 145} ${y - 5}, ${right + 166} ${y + 3} L ${right + 178} ${y - 8} L ${right + 184} ${y + 7} L ${right + 200} ${y + 11} L ${right + 182} ${y + 22} C ${right + 162} ${y + 31}, ${right + 143} ${y + 29}, ${right + 126} ${y + 21}`,
        `M ${right + 158} ${y + 2} C ${right + 157} ${y - 12}, ${right + 149} ${y - 20}, ${right + 139} ${y - 25} M ${right + 176} ${y + 8} C ${right + 186} ${y - 5}, ${right + 195} ${y - 8}, ${right + 206} ${y - 8}`,
        `M ${right + 35} ${y + 16} C ${right + 44} ${y + 3}, ${right + 54} ${y + 1}, ${right + 65} ${y + 3} M ${right + 64} ${y + 5} C ${right + 75} ${y - 6}, ${right + 89} ${y - 7}, ${right + 100} ${y - 2}`
    ];
}

function memberCard(card, config, index) {
    const member = displayMember(card.member, config.display, card.generation);
    const generationLabel = member.generation === null ? '' : `ĐỜI ${member.generation}`;
    const portrait = card.height > card.width;
    const characters = portrait ? nameCharacters(member.name) : [];
    const nameTop = card.y + (generationLabel ? 10 : 7);
    const nameBottom = card.y + card.height - (member.years ? 7 : 4);
    const availableHeight = Math.max(12, nameBottom - nameTop);
    const nameLineHeight = characters.length > 1
        ? Math.min(4.2, availableHeight / (characters.length - 1))
        : 4.2;
    const nameStartY = nameTop
        + (availableHeight - nameLineHeight * Math.max(0, characters.length - 1)) / 2;
    const nameFontSize = characters.length > 22 ? 4.8
        : characters.length > 16 ? 5.5
            : characters.length > 12 ? 6.2
                : 7;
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
                fill={cardFill(card)}
                stroke={COLORS.red}
                strokeWidth={0.65}
            />
            <Rect
                x={card.x + 1.2}
                y={dividerY}
                width={card.width - 2.4}
                height={card.height - 4}
                rx={1}
                ry={1}
                fill="none"
                stroke={COLORS.gold}
                strokeWidth={0.25}
            />
            {generationLabel && (
                <Text
                    x={card.x + card.width / 2}
                    y={card.y + 5.4}
                    style={{
                        fontFamily: 'TraditionalGenealogySerif',
                        fontSize: 2.5,
                        fontWeight: 700,
                        fill: COLORS.red,
                        textAnchor: 'middle'
                    }}
                >
                    {generationLabel}
                </Text>
            )}
            {portrait && characters.map((character, characterIndex) => (
                <Text
                    key={`name-${characterIndex}`}
                    x={card.x + card.width / 2}
                    y={nameStartY + characterIndex * nameLineHeight}
                    style={{
                        fontFamily: 'TraditionalGenealogySerif',
                        fontSize: nameFontSize,
                        fontWeight: 700,
                        fill: COLORS.ink,
                        textAnchor: 'middle'
                    }}
                >
                    {character}
                </Text>
            ))}
            {!portrait && (
                <Text
                    x={card.x + card.width / 2}
                    y={nameStartY + 5}
                    style={{
                        fontFamily: 'TraditionalGenealogySerif',
                        fontSize: 3.2,
                        fontWeight: 700,
                        fill: COLORS.ink,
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
                        fill: COLORS.muted,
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
    const patternPaths = [];

    if (config.decoration.background) {
        for (let x = Math.floor(view.x / 180) * 180; x < view.x + view.width; x += 180) {
            patternPaths.push(`M ${x} ${view.y} C ${x + 24} ${view.y + 32}, ${x - 24} ${view.y + 64}, ${x} ${view.y + 96}`);
        }
        for (let y = Math.floor(view.y / 180) * 180; y < view.y + view.height; y += 180) {
            patternPaths.push(`M ${view.x} ${y} C ${view.x + 32} ${y + 20}, ${view.x + 64} ${y - 20}, ${view.x + 96} ${y}`);
        }
    }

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
            {config.decoration.background && patternPaths.map((path, index) => (
                <Path
                    key={`pattern-${index}`}
                    d={path}
                    stroke={COLORS.gold}
                    strokeWidth={0.22}
                    opacity={0.12}
                    fill="none"
                />
            ))}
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
                </>
            )}
            {config.decoration.hoanhPhi && (
                <>
                    <Rect
                        x={plaqueX}
                        y={titleY - 16}
                        width={plaqueWidth}
                        height={30}
                        rx={3}
                        ry={3}
                        fill={COLORS.red}
                        stroke={COLORS.gold}
                        strokeWidth={1.5}
                    />
                    <Rect
                        x={plaqueX + 3}
                        y={titleY - 13}
                        width={plaqueWidth - 6}
                        height={24}
                        rx={2}
                        ry={2}
                        fill="none"
                        stroke={COLORS.paleGold}
                        strokeWidth={0.35}
                    />
                    <Text
                        x={centerX}
                        y={titleY - 2}
                        style={{
                            fontFamily: 'TraditionalGenealogySerif',
                            fontSize: 7,
                            fontWeight: 700,
                            fill: COLORS.paleGold,
                            textAnchor: 'middle'
                        }}
                    >
                        LÊ CÔNG TỘC PHẢ
                    </Text>
                    <Text
                        x={centerX}
                        y={titleY + 6}
                        style={{
                            fontFamily: 'TraditionalGenealogySerif',
                            fontSize: 3.4,
                            fill: COLORS.paleGold,
                            textAnchor: 'middle'
                        }}
                    >
                        PHẢ ĐỒ TỔNG THỂ
                    </Text>
                </>
            )}
            {config.decoration.dragon && dragonPaths(centerX, titleY).map((path, index) => (
                <Path
                    key={`dragon-${index}`}
                    d={path}
                    stroke={COLORS.gold}
                    strokeWidth={1.1}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                />
            ))}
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
                const childXs = connector.childCenters.map(child => child.x);
                const childLeft = childXs.reduce((minimum, x) => Math.min(minimum, x), Infinity);
                const childRight = childXs.reduce((maximum, x) => Math.max(maximum, x), -Infinity);
                const path = [
                    `M ${connector.parentJoin.x} ${connector.parentJoin.y} V ${connector.childBusY}`,
                    ...(childXs.length > 1
                        ? [`M ${childLeft} ${connector.childBusY} H ${childRight}`]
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
                        strokeWidth={0.8}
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
                        y={label.y - 4.5}
                        width={label.width}
                        height={8}
                        rx={2}
                        ry={2}
                        fill={config.decoration.background ? COLORS.paper : '#ffffff'}
                        stroke={COLORS.gold}
                        strokeWidth={0.35}
                    />
                    <Text
                        x={label.x}
                        y={label.y + 1}
                        style={{
                            fontFamily: 'TraditionalGenealogySerif',
                            fontSize: 2.8,
                            fontWeight: 700,
                            fill: COLORS.red,
                            textAnchor: 'middle'
                        }}
                    >
                        {label.text}
                    </Text>
                </React.Fragment>
            ))}
            {layout.cards.map((card, index) => memberCard(card, config, index))}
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

    return pdf(<TraditionalPdfDocument document={document} plan={plan} />).toBlob();
}
