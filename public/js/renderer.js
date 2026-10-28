/**
 * GIA PHẢ HỌ LÊ CÔNG - PHIÊN BẢN FULL TÍNH NĂNG
 * Hỗ trợ: Chuyển đổi Ngang/Dọc + Lọc theo Đời (1-13) + Tìm kiếm
 */

let zoom, svg, g;
let globalRootD3 = null;
let currentLayout = 'horizontal'; 
let treeOffsetX = 0;
let treeStartY = 0;

const CONFIG = {
    nodeWidth: 160,
    nodeHeight: 50,
    verticalStep: { hStep: 350, vGap: 15 },
    horizontalStep: { levelSep: 180, nodeSep: 220 }
};

const familyWidth = (node) => {
    const members = node.data.members || [];
    return members.length * CONFIG.nodeWidth + Math.max(0, members.length - 1) * 10;
};

function nodePosition(node) {
    return currentLayout === 'vertical'
        ? { x: node.y + treeOffsetX, y: node.x + treeStartY }
        : { x: node.x + treeOffsetX, y: node.y + treeStartY };
}

function initD3() {
    if (svg) return true;
    const container = d3.select("#tree-canvas");
    if (container.empty()) return false;

    container.selectAll("*").remove();
    zoom = d3.zoom().scaleExtent([0.1, 3]).on("zoom", (e) => g.attr("transform", e.transform));
    svg = container.append("svg").attr("width", "100%").attr("height", "100%").call(zoom).on("dblclick.zoom", null);
    g = svg.append("g");
    
    // TẠO THANH CÔNG CỤ (Nút chuyển và Lọc đời)
    createControls();
    
    return true;
}

function createControls() {
    const controls = d3.select("#tree-canvas").append("div")
        .attr("class", "tree-controls")
        .style("position", "absolute").style("top", "10px").style("left", "10px")
        .style("display", "flex").style("gap", "10px").style("z-index", "1000")
        .style("background", "rgba(255,255,255,0.8)").style("padding", "10px").style("border-radius", "8px");

    const btnStyle = "padding: 6px 10px; cursor: pointer; border-radius: 4px; border: 1px solid #8b4513; background: #fff; font-size: 12px; font-weight: bold; transition: all 0.2s ease;";

    // Nút chuyển Layout
    controls.append("button").attr("id", "btn-layout-horizontal").attr("style", btnStyle).text("Cây ngang").on("click", () => switchLayout('horizontal'));
    controls.append("button").attr("id", "btn-layout-vertical").attr("style", btnStyle).text("Cây dọc").on("click", () => switchLayout('vertical'));

    // Menu Lọc theo Đời
    const selectGen = controls.append("select")
        .attr("style", btnStyle + " background: #fdf5e6;")
        .on("change", function() {
            const val = d3.select(this).property("value");
            if(val) highlightGeneration(val);
        });

    selectGen.append("option").attr("value", "").text("-- Chọn Đời --");
    for(let i=1; i<=13; i++) {
        selectGen.append("option").attr("value", i).text("Đời thứ " + i);
    }

    // Đặt trạng thái active ban đầu
    updateLayoutButtons(currentLayout);
}

function updateLayoutButtons(activeType) {
    d3.select("#btn-layout-vertical")
        .style("background-color", activeType === 'vertical' ? '#8b4513' : '#fff')
        .style("color", activeType === 'vertical' ? '#fff' : '#000');

    d3.select("#btn-layout-horizontal")
        .style("background-color", activeType === 'horizontal' ? '#8b4513' : '#fff')
        .style("color", activeType === 'horizontal' ? '#fff' : '#000');
}

function switchLayout(type) {
    currentLayout = type;
    updateLayoutButtons(type);
    if (window.currentFamilyData) drawTree(window.currentFamilyData);
}

function drawTree(data) {
    if (!initD3()) return;
    window.currentFamilyData = data; 
    g.selectAll("*").remove();
    if (!data || data.length === 0) return;

    // 1. XỬ LÝ DỮ LIỆU
    const memberMap = new Map(data.map(d => [String(d.id), d]));
    const spouseMap = new Map();
    const addSpouseRelation = (firstId, secondId) => {
        if (!firstId || !secondId || String(firstId) === String(secondId)) return;
        const first = String(firstId), second = String(secondId);
        if (!memberMap.has(first) || !memberMap.has(second)) return;
        if (!spouseMap.has(first)) spouseMap.set(first, new Set());
        if (!spouseMap.has(second)) spouseMap.set(second, new Set());
        spouseMap.get(first).add(second);
        spouseMap.get(second).add(first);
    };

    data.forEach(d => {
        addSpouseRelation(d.id, d.pid);
        addSpouseRelation(d.fid, d.mid);
    });

    const memberToNode = new Map(), processed = new Set(), displayNodes = [];
    data.forEach(d => {
        const myId = String(d.id);
        if (processed.has(myId)) return;
        let head = d;
        if (d.gender === 'Nữ') {
            const hId = Array.from(spouseMap.get(myId) || []).find(sid => memberMap.get(sid)?.gender === 'Nam');
            if (hId) head = memberMap.get(hId);
        }
        if (processed.has(String(head.id))) return;
        
        const spouses = Array.from(spouseMap.get(String(head.id)) || [])
            .map(sid => memberMap.get(sid)).filter(s => s && String(s.id) !== String(head.id))
            .sort((a, b) => (a.order || 0) - (b.order || 0));

        const family = (spouses.length >= 2) ? [spouses[0], head, ...spouses.slice(1)] : [head, ...spouses];
        family.forEach(m => processed.add(String(m.id)));
        const node = { id: `node-${head.id}`, members: family, children: [], data: head, lineageMember: head };
        family.forEach(m => memberToNode.set(String(m.id), node));
        displayNodes.push(node);
    });

    // 2. PHÂN CẤP
    const roots = [];
    displayNodes.forEach(node => {
        const candidates = [node.data, ...node.members.filter(member => member !== node.data)];
        const rep = candidates.find(member =>
            (member.fid && memberToNode.has(String(member.fid))) ||
            (member.mid && memberToNode.has(String(member.mid)))
        ) || candidates.find(member => member.fid || member.mid) || node.data;
        const pNode = memberToNode.get(String(rep.fid)) || memberToNode.get(String(rep.mid));
        node.lineageMember = rep;
        if (pNode && pNode !== node) pNode.children.push(node); else roots.push(node);
    });

    const orderValue = (node) => {
        const order = Number.parseInt(node.lineageMember?.order, 10);
        return Number.isFinite(order) && order > 0 ? order : Number.MAX_SAFE_INTEGER;
    };
    const maternalOrder = (node) => {
        const mother = node.lineageMember?.mid;
        if (!mother) return Number.MAX_SAFE_INTEGER;
        const parentNode = memberToNode.get(String(mother));
        if (!parentNode || parentNode.data.members.filter(member => member.gender === 'Nữ').length < 2) {
            return Number.MAX_SAFE_INTEGER;
        }
        return parentNode.data.members.findIndex(member => String(member.id) === String(mother));
    };
    const sortNodes = (nodes) => {
        nodes.sort((a, b) => maternalOrder(a) - maternalOrder(b) || orderValue(a) - orderValue(b));
        nodes.forEach(n => n.children && sortNodes(n.children));
    };
    sortNodes(roots);

    const rootD3 = d3.hierarchy({ id: 'super-root', children: roots }, d => d.children);
    globalRootD3 = rootD3;
    // 3. TÍNH TOÁN TỌA ĐỘ
    if (currentLayout === 'vertical') {
        const maxFamilyWidth = Math.max(...displayNodes.map(familyWidth));
        const treeLayout = d3.tree()
            .nodeSize([1, maxFamilyWidth + CONFIG.verticalStep.hStep - CONFIG.nodeWidth])
            .separation((a, b) => CONFIG.nodeHeight + CONFIG.verticalStep.vGap + (a.parent === b.parent ? 0 : 20));
        treeLayout(rootD3);
        treeOffsetX = 0;
        treeStartY = 0;
    } else {
        const treeLayout = d3.tree()
            .nodeSize([1, CONFIG.horizontalStep.levelSep])
            .separation((a, b) => {
                const extraGap = a.parent === b.parent ? 0 : 20;
                return (familyWidth(a) + familyWidth(b)) / 2 + CONFIG.horizontalStep.nodeSep / 2 + extraGap;
            });
        treeLayout(rootD3);
        treeOffsetX = 0;
        treeStartY = 0;
    }
    // 4. VẼ ĐƯỜNG NỐI
    const linkData = rootD3.links().filter(link => link.source.data.id !== 'super-root').map(link => {
        const parentMembers = link.source.data.members;
        const childMembers = link.target.data.members;
        const child = childMembers.find(member =>
            parentMembers.some(parent => String(parent.id) === String(member.fid) || String(parent.id) === String(member.mid))
        ) || childMembers[0];
        const father = parentMembers.find(member => String(member.id) === String(child.fid));
        const mother = parentMembers.find(member => String(member.id) === String(child.mid));
        const parentStartX = -familyWidth(link.source) / 2;
        const fatherIndex = father ? parentMembers.findIndex(member => String(member.id) === String(father.id)) : -1;
        const motherIndex = mother ? parentMembers.findIndex(member => String(member.id) === String(mother.id)) : -1;
        const hasMultipleMothers = parentMembers.filter(member => member.gender === 'Nữ').length > 1;
        if (hasMultipleMothers && motherIndex >= 0) return null;
        const parentCenter = (index) => parentStartX + index * (CONFIG.nodeWidth + 10) + CONFIG.nodeWidth / 2;
        const sourceOffset = father && mother
            ? (parentCenter(fatherIndex) + parentCenter(motherIndex)) / 2
            : parentCenter(fatherIndex >= 0 ? fatherIndex : motherIndex >= 0 ? motherIndex : 0);
        const childIndex = Math.max(0, childMembers.findIndex(member => String(member.id) === String(child.id)));
        const childOffset = -familyWidth(link.target) / 2 + childIndex * (CONFIG.nodeWidth + 10) + CONFIG.nodeWidth / 2;
        const source = nodePosition(link.source);
        const target = nodePosition(link.target);

        if (currentLayout === 'vertical') {
            const sourceX = source.x + familyWidth(link.source) / 2;
            const sourceY = source.y + CONFIG.nodeHeight / 2;
            const targetX = target.x - familyWidth(link.target) / 2;
            const targetY = target.y + childOffset;
            const middleX = sourceX + (targetX - sourceX) / 2;
            return { path: `M${sourceX},${sourceY} H${middleX} V${targetY} H${targetX}` };
        }

        const sourceX = source.x + sourceOffset;
        const sourceY = source.y + CONFIG.nodeHeight;
        const targetX = target.x + childOffset;
        const targetY = target.y;
        const middleY = sourceY + (targetY - sourceY) / 2;
        return { path: `M${sourceX},${sourceY} V${middleY} H${targetX} V${targetY}` };
    }).filter(Boolean);

    g.selectAll(".link").data(linkData).enter().append("path")
        .attr("class", "link").attr("fill", "none")
        .attr("stroke", "#8b4513").attr("stroke-width", 1.2)
        .attr("d", link => link.path);

    const positionedNodeByMemberId = new Map();
    rootD3.descendants().forEach(treeNode => {
        (treeNode.data.members || []).forEach(member => {
            positionedNodeByMemberId.set(String(member.id), treeNode);
        });
    });

    const maternalChildrenByParent = new Map();
    rootD3.descendants().forEach(childNode => {
        (childNode.data.members || []).forEach(child => {
            if (!child.mid) return;

            const motherNode = positionedNodeByMemberId.get(String(child.mid));
            if (!motherNode || motherNode === childNode) return;
            const mothers = motherNode.data.members.filter(member => member.gender === 'Nữ');
            if (mothers.length < 2) return;

            const mother = motherNode.data.members.find(member => String(member.id) === String(child.mid));
            if (!mother) return;

            const parentId = String(motherNode.data.id);
            if (!maternalChildrenByParent.has(parentId)) {
                maternalChildrenByParent.set(parentId, { motherNode, groups: new Map() });
            }
            const groups = maternalChildrenByParent.get(parentId).groups;
            const motherId = String(mother.id);
            if (!groups.has(motherId)) groups.set(motherId, { mother, children: [] });
            if (!groups.get(motherId).children.some(entry => entry.childNode === childNode)) {
                groups.get(motherId).children.push({ child, childNode });
            }
        });
    });

    const maternalColors = ['#7c3aed', '#db2777', '#0891b2', '#ea580c', '#16a34a', '#2563eb'];
    const maternalLinks = [];
    maternalChildrenByParent.forEach(({ motherNode, groups }) => {
        const mothers = motherNode.data.members.filter(member => member.gender === 'Nữ');
        const motherPosition = nodePosition(motherNode);

        mothers.forEach((mother, motherIndex) => {
            const group = groups.get(String(mother.id));
            if (!group || group.children.length === 0) return;

            const motherMemberIndex = motherNode.data.members.findIndex(member => String(member.id) === String(mother.id));
            const motherBoxX = motherPosition.x - familyWidth(motherNode) / 2 + motherMemberIndex * (CONFIG.nodeWidth + 10);
            const color = maternalColors[motherIndex % maternalColors.length];
            const children = group.children.map(({ child, childNode }) => {
                const childPosition = nodePosition(childNode);
                const childMemberIndex = childNode.data.members.findIndex(member => String(member.id) === String(child.id));
                const childBoxX = childPosition.x - familyWidth(childNode) / 2 + childMemberIndex * (CONFIG.nodeWidth + 10);
                return currentLayout === 'vertical'
                    ? { x: childBoxX, y: childPosition.y + CONFIG.nodeHeight / 2 }
                    : { x: childBoxX + CONFIG.nodeWidth / 2, y: childPosition.y };
            }).sort((a, b) => currentLayout === 'vertical' ? a.y - b.y : a.x - b.x);

            if (currentLayout === 'vertical') {
                const sourceX = motherBoxX + CONFIG.nodeWidth;
                const sourceY = motherPosition.y + CONFIG.nodeHeight / 2;
                const laneX = motherPosition.x + familyWidth(motherNode) / 2 + 12 + motherIndex * 10;
                const minY = Math.min(sourceY, ...children.map(child => child.y));
                const maxY = Math.max(sourceY, ...children.map(child => child.y));
                let path = `M${sourceX},${sourceY} H${laneX} V${minY} V${maxY}`;
                children.forEach(child => { path += ` M${laneX},${child.y} H${child.x}`; });
                maternalLinks.push({ color, path });
            } else {
                const sourceX = motherBoxX + CONFIG.nodeWidth / 2;
                const sourceY = motherPosition.y + CONFIG.nodeHeight;
                const laneY = sourceY + 12 + motherIndex * 10;
                const minX = Math.min(sourceX, ...children.map(child => child.x));
                const maxX = Math.max(sourceX, ...children.map(child => child.x));
                let path = `M${sourceX},${sourceY} V${laneY} H${minX} H${maxX}`;
                children.forEach(child => { path += ` M${child.x},${laneY} V${child.y}`; });
                maternalLinks.push({ color, path });
            }
        });
    });

    g.selectAll(".maternal-link").data(maternalLinks).enter().append("path")
        .attr("class", "maternal-link")
        .attr("fill", "none")
        .attr("stroke", link => link.color)
        .attr("stroke-width", 2.5)
        .attr("stroke-linecap", "round")
        .attr("d", link => link.path);

    // 5. VẼ BOX
    const nodeGroup = g.selectAll(".node").data(rootD3.descendants().filter(d => d.data.id !== 'super-root'))
        .enter().append("g").attr("transform", d => {
            const position = nodePosition(d);
            return `translate(${position.x},${position.y})`;
        });

    nodeGroup.each(function(d) {
        const group = d3.select(this);
        const members = d.data.members;
        let cX = -familyWidth(d) / 2;

        members.forEach((m, index) => {
            const box = group.append("g").attr("transform", `translate(${cX},0)`)
                .style("cursor", "pointer").on("click", (e) => { e.stopPropagation(); focusOnMember(m.id); });

 
            let strokeColor, textColor;
            const isWife = !!m.pid && !m.fid && !m.mid;

            if (m.gender === 'Nam') {
                strokeColor = '#60a5fa'; // blue-400
                textColor = '#1d4ed8';   // blue-700
            } else {
                if (isWife) {
                    strokeColor = '#a78bfa'; // violet-400
                    textColor = '#6d28d9';   // violet-700
                } else { // Con gái
                    strokeColor = '#f472b6'; // pink-400
                    textColor = '#be185d';   // pink-700
                }
            }
            box.append("rect").attr("id", `rect-${m.id}`).attr("width", CONFIG.nodeWidth).attr("height", CONFIG.nodeHeight)
                .attr("rx", 5).attr("fill", "none").attr("stroke", strokeColor).attr("stroke-width", 1.5).attr("class", "m-rect gen-" + m.generation);

            // FIX: Canh giữa chữ trong node bằng cách đặt x = 1/2 chiều rộng và dùng text-anchor
            box.append("text").text(m.full_name)
                .attr("x", CONFIG.nodeWidth / 2)
                .attr("y", 22)
                .attr("text-anchor", "middle")
                .attr("font-size", "13px").attr("font-weight", "bold").attr("fill", textColor);
            
            // --- NEW: Hiển thị thông tin đời, năm sinh, năm mất ---
            let metaText = `Đời thứ ${m.generation}`;
            const getYear = (dateStr) => {
                if (!dateStr || dateStr === 'unknown' || String(dateStr).trim() === '') return null;
                const parts = String(dateStr).split(/[\/\-]/);
                if (parts.length === 1 && parts[0].length === 4) return parts[0]; // YYYY
                if (parts.length === 3) {
                    if (parts[2] && parts[2].length === 4) return parts[2]; // DD/MM/YYYY
                    if (parts[0] && parts[0].length === 4) return parts[0]; // YYYY-MM-DD
                }
                return null;
            }
            const birthYear = getYear(m.birth_date);
            const deathYear = getYear(m.death_date);

            let lifeSpanInfo = "";
            if (birthYear && deathYear) {
                lifeSpanInfo = `(${birthYear} - ${deathYear})`;
            } else if (birthYear) {
                lifeSpanInfo = `(s. ${birthYear})`;
            } else if (deathYear) {
                lifeSpanInfo = `(m. ${deathYear})`;
            }

            if (lifeSpanInfo) {
                metaText += ` ${lifeSpanInfo}`;
            }

            box.append("text").text(metaText)
                .attr("x", CONFIG.nodeWidth / 2)
                .attr("y", 40)
                .attr("text-anchor", "middle")
                .attr("font-size", "10px").attr("fill", textColor).attr("fill-opacity", 0.8);

            // Vẽ đường nối ngang giữa vợ và chồng (áp dụng cho cả 2 layout)
            if (index < members.length - 1) {
                group.append("line")
                    .attr("class", "marriage-link")
                    .attr("stroke", "#e74c3c") // Màu đỏ cho quan hệ hôn nhân
                    .attr("stroke-width", 2)
                    .attr("x1", cX + CONFIG.nodeWidth).attr("y1", CONFIG.nodeHeight / 2)
                    .attr("x2", cX + CONFIG.nodeWidth + 10).attr("y2", CONFIG.nodeHeight / 2);
            }

            cX += CONFIG.nodeWidth + 10;
        });
    });
    zoomToNode(null);
}

// HÀM LỌC THEO ĐỜI (HIGHLIGHT)
function highlightGeneration(gen) {
    // Trả lại trạng thái cũ
    d3.selectAll(".m-rect").attr("stroke", "#8b4513").attr("stroke-width", 1).style("filter", "none");
    
    // Highlight đời được chọn
    const targets = d3.selectAll(".gen-" + gen);
    targets.attr("stroke", "#ff0000").attr("stroke-width", 3).style("filter", "drop-shadow(0 0 5px red)");

    // Zoom đến người đầu tiên của đời đó
    if (!targets.empty()) {
        const firstId = targets.attr("id").replace("rect-", "");
        focusOnMember(firstId);
    }
}

function focusOnMember(id) {
    zoomToNode(id, 1.1);
    d3.selectAll(".m-rect").attr("stroke", "#8b4513").attr("stroke-width", 1);
    d3.select(`#rect-${id}`).attr("stroke", "#ff9800").attr("stroke-width", 4);
}

function zoomToNode(memberId, scale = 0.8) {
    if (!globalRootD3) return;
    const parent = d3.select("#tree-canvas").node();
    const w = parent.clientWidth, h = parent.clientHeight;
    if (memberId) {
        const d = globalRootD3.descendants().find(n => n.data.members?.some(m => String(m.id) === String(memberId)));
        if (d) {
            const position = nodePosition(d);
            const tx = position.x, ty = position.y;
            svg.transition().duration(750).call(zoom.transform, d3.zoomIdentity.translate(w/2 - tx*scale, h/3 - ty*scale).scale(scale));
        }
    } else {
        const nodes = globalRootD3.descendants().filter(node => node.data.id !== 'super-root');
        const bounds = nodes.reduce((result, node) => {
            const position = nodePosition(node);
            result.minX = Math.min(result.minX, position.x - familyWidth(node) / 2);
            result.maxX = Math.max(result.maxX, position.x + familyWidth(node) / 2);
            result.minY = Math.min(result.minY, position.y);
            result.maxY = Math.max(result.maxY, position.y + CONFIG.nodeHeight);
            return result;
        }, { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity });
        const treeWidth = bounds.maxX - bounds.minX;
        const treeHeight = bounds.maxY - bounds.minY;
        const fitScale = Math.max(0.1, Math.min(1, (w - 80) / treeWidth, (h - 80) / treeHeight));
        const translateX = (w - treeWidth * fitScale) / 2 - bounds.minX * fitScale;
        const translateY = (h - treeHeight * fitScale) / 2 - bounds.minY * fitScale;
        svg.call(zoom.transform, d3.zoomIdentity.translate(translateX, translateY).scale(fitScale));
    }
}
