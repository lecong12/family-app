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
    const paths = [];
    [-1, 1].forEach(side => {
        const x = offset => centerX + side * offset;
        const y = centerY;
        paths.push(
            `M ${x(115)} ${y + 20}
             C ${x(145)} ${y - 8}, ${x(205)} ${y - 20}, ${x(250)} ${y + 2}
             C ${x(290)} ${y + 22}, ${x(330)} ${y - 2}, ${x(370)} ${y - 18}
             C ${x(405)} ${y - 32}, ${x(445)} ${y - 20}, ${x(470)} ${y - 5}`,
            `M ${x(120)} ${y + 16}
             C ${x(155)} ${y + 42}, ${x(205)} ${y + 38}, ${x(235)} ${y + 12}
             C ${x(260)} ${y - 10}, ${x(250)} ${y - 32}, ${x(220)} ${y - 42}`,
            `M ${x(220)} ${y - 42}
             C ${x(205)} ${y - 52}, ${x(205)} ${y - 72}, ${x(220)} ${y - 82}
             C ${x(238)} ${y - 92}, ${x(262)} ${y - 78}, ${x(268)} ${y - 58}`,
            `M ${x(268)} ${y - 58}
             C ${x(250)} ${y - 64}, ${x(238)} ${y - 54}, ${x(232)} ${y - 40}
             C ${x(224)} ${y - 22}, ${x(232)} ${y - 8}, ${x(248)} ${y + 2}`,
            `M ${x(232)} ${y - 40}
             C ${x(210)} ${y - 38}, ${x(196)} ${y - 26}, ${x(188)} ${y - 12}`,
            `M ${x(248)} ${y + 2}
             C ${x(268)} ${y + 8}, ${x(286)} ${y + 4}, ${x(300)} ${y - 10}
             L ${x(316)} ${y - 18}
             L ${x(312)} ${y - 4}
             L ${x(326)} ${y + 4}`,
            `M ${x(188)} ${y - 12}
             C ${x(170)} ${y - 8}, ${x(158)} ${y + 2}, ${x(150)} ${y + 16}`,
            `M ${x(196)} ${y - 26}
             C ${x(178)} ${y - 34}, ${x(164)} ${y - 28}, ${x(154)} ${y - 18}`,
            `M ${x(210)} ${y - 38}
             C ${x(198)} ${y - 52}, ${x(182)} ${y - 58}, ${x(164)} ${y - 54}`,
            `M ${x(220)} ${y - 82}
             C ${x(205)} ${y - 96}, ${x(188)} ${y - 100}, ${x(174)} ${y - 92}`,
            `M ${x(238)} ${y - 78}
             C ${x(238)} ${y - 96}, ${x(248)} ${y - 108}, ${x(262)} ${y - 112}`,
            `M ${x(220)} ${y - 42}
             C ${x(200)} ${y - 22}, ${x(176)} ${y - 14}, ${x(150)} ${y + 16}`,
            `M ${x(168)} ${y - 4}
             C ${x(155)} ${y - 18}, ${x(142)} ${y - 24}, ${x(126)} ${y - 20}`,
            `M ${x(168)} ${y + 8}
             C ${x(150)} ${y + 18}, ${x(132)} ${y + 16}, ${x(118)} ${y + 8}`,
            `M ${x(202)} ${y - 48}
             C ${x(188)} ${y - 68}, ${x(166)} ${y - 72}, ${x(148)} ${y - 62}`,
            `M ${x(180)} ${y - 58}
             C ${x(172)} ${y - 76}, ${x(158)} ${y - 84}, ${x(142)} ${y - 82}`,
            `M ${x(250)} ${y + 2}
             C ${x(270)} ${y - 22}, ${x(292)} ${y - 30}, ${x(316)} ${y - 18}`,
            `M ${x(318)} ${y - 18}
             C ${x(330)} ${y - 30}, ${x(344)} ${y - 32}, ${x(358)} ${y - 22}`,
            `M ${x(358)} ${y - 22}
             C ${x(370)} ${y - 34}, ${x(386)} ${y - 36}, ${x(402)} ${y - 28}`,
            `M ${x(402)} ${y - 28}
             C ${x(420)} ${y - 42}, ${x(440)} ${y - 42}, ${x(458)} ${y - 30}`
        );
    });
    return paths;
}

function memberCard(card, config, index) {
    const member = displayMember(card.member, config.display, card.generation);
    const generationLabel = member.generation === null ? '' : `ĐỜI ${member.generation}`;
    const portrait = card.height > card.width;
    const nameLength = Array.from(member.name).length;
    const nameFontSize = nameLength > 18 ? 2.4
        : nameLength > 14 ? 2.8
            : 3.2;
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
            {portrait && (
                <Text
                    x={nameCenterX}
                    y={nameCenterY}
                    transform={`rotate(270 ${nameCenterX} ${nameCenterY})`}
                    style={{
                        fontFamily: 'TraditionalGenealogySerif',
                        fontSize: nameFontSize,
                        fontWeight: 700,
                        fill: COLORS.ink,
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
                        strokeWidth={0.45}
                        opacity={0.55}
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
