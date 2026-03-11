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
    data.forEach(d => {
        const myId = String(d.id), pid = d.pid ? String(d.pid) : null;
        if (!spouseMap.has(myId)) spouseMap.set(myId, new Set());
        if (pid && memberMap.has(pid)) {
            spouseMap.get(myId).add(pid);
            if (!spouseMap.has(pid)) spouseMap.set(pid, new Set());
            spouseMap.get(pid).add(myId);
        }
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
        const node = { id: `node-${head.id}`, members: family, children: [], data: head };
        family.forEach(m => memberToNode.set(String(m.id), node));
        displayNodes.push(node);
    });

    // 2. PHÂN CẤP
    const roots = [];
    displayNodes.forEach(node => {
        const rep = node.members.find(m => m.fid || m.mid) || node.members[0];
        let pNode = memberToNode.get(String(rep.fid)) || memberToNode.get(String(rep.mid));
        if (pNode && pNode !== node) pNode.children.push(node); else roots.push(node);
    });

    const sortNodes = (nodes) => {
        nodes.sort((a, b) => (parseInt(a.data.order) || 0) - (parseInt(b.data.order) || 0));
        nodes.forEach(n => n.children && sortNodes(n.children));
    };
    sortNodes(roots);

    const rootD3 = d3.hierarchy({ id: 'super-root', children: roots }, d => d.children);
    globalRootD3 = rootD3;

    // 3. TÍNH TOÁN TỌA ĐỘ
    if (currentLayout === 'vertical') {
        let currentY = 20;
        rootD3.eachBefore(d => {
            if (d.data.id === 'super-root') return;
            d.y = currentY;
            d.x = (d.depth - 1) * CONFIG.verticalStep.hStep;
            currentY += CONFIG.nodeHeight + CONFIG.verticalStep.vGap;
        });
        treeOffsetX = 40; treeStartY = 20;
    } else {
        // FIX: Sử dụng .separation() để cấp phát thêm không gian cho các nút có vợ/chồng,
        // giải quyết triệt để vấn đề các nút chồng chéo lên nhau.
        const treeLayout = d3.tree()
            .nodeSize([CONFIG.horizontalStep.nodeSep, CONFIG.horizontalStep.levelSep])
            .separation((a, b) => {
                const aIsCouple = a.data.members && a.data.members.length > 1;
                const bIsCouple = b.data.members && b.data.members.length > 1;
                let sep = 1;
                // Thêm không gian cho mỗi nút "gia đình"
                if (aIsCouple) sep += 0.6;
                if (bIsCouple) sep += 0.6;
                return (a.parent === b.parent) ? sep : sep + 0.2;
            });
        treeLayout(rootD3);
        rootD3.each(d => { 
            if (d.data.data?.generation) d.y = (d.data.data.generation - 1) * CONFIG.horizontalStep.levelSep;
        });
        treeOffsetX = window.innerWidth / 2; treeStartY = 50;
    }

    // 4. VẼ ĐƯỜNG NỐI
    g.selectAll(".link").data(rootD3.links().filter(l => l.source.data.id !== 'super-root'))
        .enter().append("path").attr("class", "link").attr("fill", "none")
        .attr("stroke", "#8b4513").attr("stroke-width", 1.2)
        .attr("d", d => {
            if (currentLayout === 'vertical') {
                const sX = d.source.x + treeOffsetX, sY = d.source.y + treeStartY;
                const tX = d.target.x + treeOffsetX, tY = d.target.y + treeStartY;
                return `M${sX + 20},${sY + CONFIG.nodeHeight} V${tY + CONFIG.nodeHeight/2} H${tX}`;
            } else {
                const boxWidth = CONFIG.nodeWidth;
                const boxHeight = CONFIG.nodeHeight;
                const gap = 10;

                const parentMembers = d.source.data.members;
                const childMembers = d.target.data.members;
                
                const bioChild = childMembers.find(c => 
                    parentMembers.some(p => String(p.id) === String(c.fid) || String(p.id) === String(c.mid))
                ) || childMembers[0];

                const actualChildIndex = Math.max(0, childMembers.findIndex(c => String(c.id) === String(bioChild.id)));
                
                const childTotalW = childMembers.length * boxWidth + (childMembers.length - 1) * gap;
                const childStartX = -(childTotalW / 2);
                const childOffset = childStartX + actualChildIndex * (boxWidth + gap) + (boxWidth / 2);
                
                const targetX = d.target.x + treeOffsetX + childOffset;
                const targetY = d.target.y + treeStartY;

                let sourceX, sourceY;
                const parentTotalW = parentMembers.length * boxWidth + (parentMembers.length - 1) * gap;
                const parentStartX = -(parentTotalW / 2);

                const father = parentMembers.find(p => String(p.id) === String(bioChild.fid));
                const mother = parentMembers.find(p => String(p.id) === String(bioChild.mid));

                if (father && mother) {
                    const fatherIndex = parentMembers.findIndex(p => String(p.id) === String(father.id));
                    const motherIndex = parentMembers.findIndex(p => String(p.id) === String(mother.id));
                    const fatherCenterX = parentStartX + fatherIndex * (boxWidth + gap) + (boxWidth / 2);
                    const motherCenterX = parentStartX + motherIndex * (boxWidth + gap) + (boxWidth / 2);
                    sourceX = d.source.x + treeOffsetX + (fatherCenterX + motherCenterX) / 2;
                    sourceY = d.source.y + treeStartY + boxHeight; // FIX: Bắt đầu đường nối từ bên dưới của cặp cha mẹ để rõ ràng hơn
                } else {
                    const parent = father || mother;
                    const parentIndex = parent ? Math.max(0, parentMembers.findIndex(p => String(p.id) === String(parent.id))) : 0;
                    sourceX = d.source.x + treeOffsetX + (parentStartX + parentIndex * (boxWidth + gap) + (boxWidth / 2));
                    sourceY = d.source.y + treeStartY + boxHeight;
                }
                
                const midY = sourceY + (targetY - sourceY) / 2;
                return `M${sourceX},${sourceY} V${midY} H${targetX} V${targetY}`;
            }
        });

    // 5. VẼ BOX
    const nodeGroup = g.selectAll(".node").data(rootD3.descendants().filter(d => d.data.id !== 'super-root'))
        .enter().append("g").attr("transform", d => `translate(${d.x + treeOffsetX},${d.y + treeStartY})`);

    nodeGroup.each(function(d) {
        const group = d3.select(this);
        const members = d.data.members;
        let cX = (currentLayout === 'vertical') ? 0 : -(members.length * CONFIG.nodeWidth + (members.length-1)*10)/2;

        members.forEach((m, index) => {
            const box = group.append("g").attr("transform", `translate(${cX},0)`)
                .style("cursor", "pointer").on("click", (e) => { e.stopPropagation(); focusOnMember(m.id); });

 
            // --- NEW: Phân biệt màu ĐẬM HƠN cho Vợ (Dâu) và Con gái (Huyết thống) ---
            let fillColor, strokeColor;
            const isWife = !!m.pid && !m.fid && !m.mid;

            if (m.gender === 'Nam') {
                fillColor = '#dbeafe';   // blue-100
                strokeColor = '#60a5fa'; // blue-400
            } else {
                if (isWife) {
                    fillColor = '#f5f3ff';   // violet-100
                    strokeColor = '#a78bfa'; // violet-400
                } else { // Con gái
                    fillColor = '#fce7f3';   // pink-100
                    strokeColor = '#f472b6'; // pink-400
                }
            }
            box.append("rect").attr("id", `rect-${m.id}`).attr("width", CONFIG.nodeWidth).attr("height", CONFIG.nodeHeight)
                .attr("rx", 5).attr("fill", fillColor).attr("stroke", strokeColor).attr("stroke-width", 1.5).attr("class", "m-rect gen-" + m.generation);

            // FIX: Canh giữa chữ trong node bằng cách đặt x = 1/2 chiều rộng và dùng text-anchor
            box.append("text").text(m.full_name)
                .attr("x", CONFIG.nodeWidth / 2)
                .attr("y", 22)
                .attr("text-anchor", "middle")
                .attr("font-size", "13px").attr("font-weight", "bold");
            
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
                .attr("font-size", "10px").attr("fill", "#666");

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
            const tx = d.x + treeOffsetX, ty = d.y + treeStartY;
            svg.transition().duration(750).call(zoom.transform, d3.zoomIdentity.translate(w/2 - tx*scale, h/3 - ty*scale).scale(scale));
        }
    } else {
        svg.call(zoom.transform, d3.zoomIdentity.translate(currentLayout==='vertical'?50:w/2, 50).scale(0.6));
    }
}
