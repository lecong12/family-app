/**
 * GIA PHẢ HỌ LÊ CÔNG - PHIÊN BẢN FULL TÍNH NĂNG
 * Hỗ trợ: Chuyển đổi Ngang/Dọc + Tìm kiếm
 */

let zoom, svg, g;
let generationAxis;
let horizontalScrollbar;
let horizontalScrollbarThumb;
let horizontalScrollbarDrag = null;
let verticalScrollbar;
let verticalScrollbarThumb;
let verticalScrollbarDrag = null;
let globalRootD3 = null;
let generationAxisRows = [];
let treeBounds = null;
let currentLayout = 'horizontal'; 
let currentTreeBranch = '';
let treeFocusMemberId = null;
let focusedTreeMemberId = null;
let showTreePhotos = true;
let defaultHorizontalFocusApplied = false;
let treeOffsetX = 0;
let treeStartY = 0;
let lastGenerationAxisWidth = null;

const CONFIG = {
    minNodeWidth: 125,
    maxNodeWidth: 220,
    horizontalNodeHeight: 58,
    verticalNodeHeight: 64,
    spouseGap: 10,
    verticalStep: { hStep: 40, vGap: 30 },
    horizontalStep: { levelSep: 180, nodeSep: 220 }
};
const TREE_PHOTO_HEIGHT = 100;
const GENERATION_AXIS_WIDTH = 92;
const memberWidthCache = new Map();
const treePhotoUrlCache = new Map();

function getOptimizedTreePhotoUrl(imageUrl) {
    const originalUrl = String(imageUrl || '').trim();
    if (!originalUrl) return '';
    if (treePhotoUrlCache.has(originalUrl)) return treePhotoUrlCache.get(originalUrl);

    let optimizedUrl = originalUrl;
    if (/^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\//i.test(originalUrl)
        && !/\/image\/upload\/[^/]*\bf_auto\b[^/]*\//i.test(originalUrl)
        && !/\/s--[^/]+--\//i.test(originalUrl)) {
        optimizedUrl = originalUrl.replace(
            '/image/upload/',
            '/image/upload/f_auto,q_auto:eco,dpr_auto,w_180,h_120,c_fill,g_auto/'
        );
    }

    treePhotoUrlCache.set(originalUrl, optimizedUrl);
    return optimizedUrl;
}

function updateTreePhotoToggle() {
    const photoToggle = document.getElementById('tree-photos-toggle');
    if (!photoToggle) return;
    photoToggle.setAttribute('aria-pressed', String(showTreePhotos));
    photoToggle.classList.toggle('active', showTreePhotos);
    photoToggle.querySelector('span').textContent = showTreePhotos ? 'Ẩn ảnh' : 'Hiển thị ảnh';
    photoToggle.querySelector('i').className = showTreePhotos ? 'fas fa-image' : 'far fa-image';
}

function setTreePhotosVisible(visible) {
    const changed = showTreePhotos !== visible;
    showTreePhotos = visible;
    updateTreePhotoToggle();
    if (changed && window.currentFamilyData) {
        drawTree(window.currentFamilyData, { preserveView: true });
    }
}

window.showTreePhotosByDefault = () => setTreePhotosVisible(true);
window.prepareDefaultTreeView = () => {
    showTreePhotos = true;
    currentLayout = 'horizontal';
    currentTreeBranch = '4';
    treeFocusMemberId = null;
    defaultHorizontalFocusApplied = false;
    updateTreePhotoToggle();
    if (typeof d3 !== 'undefined' && svg) updateLayoutButtons(currentLayout);
};
window.focusTreeMember = (memberId, members) => {
    currentTreeBranch = '';
    treeFocusMemberId = String(memberId);
    drawTree(members);
};
window.prepareTreeFilterRender = () => {
    treeFocusMemberId = null;
    defaultHorizontalFocusApplied = true;
};

function getGenerationAxisWidth() {
    const canvas = document.querySelector("#tree-canvas");
    return currentLayout === "horizontal" && canvas && canvas.clientWidth > 768
        ? GENERATION_AXIS_WIDTH
        : 0;
}

function memberNodeHeight() {
    const baseHeight = currentLayout === 'horizontal' ? CONFIG.horizontalNodeHeight : CONFIG.verticalNodeHeight;
    if (!showTreePhotos) return baseHeight;
    return baseHeight + (currentLayout === 'horizontal' ? 82 : 90);
}

const memberTitlePhrases = [
    'hiển tằng tổ khảo', 'hiển tằng tổ tỷ',
    'hiển cao tổ khảo', 'hiển cao tổ tỷ',
    'hiển tổ khảo', 'hiển tổ tỷ',
    'tằng tổ khảo', 'tằng tổ tỷ', 'cao tổ khảo', 'cao tổ tỷ',
    'chính thất', 'thứ thất', 'kế thất', 'tổ khảo', 'tổ tỷ'
].map(phrase => phrase.normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('vi')
    .split(' '));
const normalizeMemberNameWord = word => word.normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[^\p{L}\p{N}]/gu, '')
    .toLocaleLowerCase('vi');

function displayMemberName(member) {
    const nameParts = String(member.full_name || "").trim().split(/\s+/).filter(Boolean);
    const normalizedParts = nameParts.map(normalizeMemberNameWord);
    const matchesTitleAt = start => memberTitlePhrases.find(phrase =>
        phrase.every((word, index) => normalizedParts[start + index] === word)
    );

    while (normalizedParts.length && matchesTitleAt(0)) {
        const title = matchesTitleAt(0);
        nameParts.splice(0, title.length);
        normalizedParts.splice(0, title.length);
    }

    let trailingTitle;
    while (normalizedParts.length && (trailingTitle = memberTitlePhrases.find(phrase =>
        phrase.every((word, index) =>
            normalizedParts[normalizedParts.length - phrase.length + index] === word
        )
    ))) {
        nameParts.splice(-trailingTitle.length);
        normalizedParts.splice(-trailingTitle.length);
    }

    return nameParts.join(' ').replace(/^[,.;:()[\]{}-]+|[,.;:()[\]{}-]+$/g, '').trim();
}

function memberBoxWidth(member) {
    if (showTreePhotos) return 96;

    const text = displayMemberName(member);
    const cacheKey = `${member.id}:${text}`;
    if (memberWidthCache.has(cacheKey)) return memberWidthCache.get(cacheKey);

    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    let measuredWidth = text.length * 9;
    if (context) {
        context.font = "bold 14px 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif";
        measuredWidth = context.measureText(text).width;
    }
    const width = Math.max(CONFIG.minNodeWidth, Math.min(CONFIG.maxNodeWidth, Math.ceil(measuredWidth + 20)));
    memberWidthCache.set(cacheKey, width);
    return width;
}

const familyWidth = (node) => {
    const members = node.data.members || [];
    const widths = members.map(memberBoxWidth);
    return currentLayout === 'vertical'
        ? Math.max(...widths, showTreePhotos ? 96 : CONFIG.minNodeWidth)
        : widths.reduce((total, width) => total + width, 0) +
            Math.max(0, widths.length - 1) * CONFIG.spouseGap;
};

const familyHeight = (node) => {
    const members = node.data.members || [];
    return currentLayout === 'vertical'
        ? members.length * memberNodeHeight() + Math.max(0, members.length - 1) * CONFIG.spouseGap
        : memberNodeHeight();
};

function familyMemberOffset(node, index) {
    if (currentLayout === 'vertical') {
        return (index - (node.data.members.length - 1) / 2) * (memberNodeHeight() + CONFIG.spouseGap);
    }

    const members = node.data.members || [];
    const widths = members.map(memberBoxWidth);
    const precedingWidth = widths.slice(0, index).reduce((total, width) => total + width + CONFIG.spouseGap, 0);
    return -familyWidth(node) / 2 + precedingWidth + (widths[index] || CONFIG.minNodeWidth) / 2;
}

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
    zoom = d3.zoom().scaleExtent([0.1, 3]).on("zoom", (e) => {
        g.attr("transform", e.transform);
        updateGenerationAxis(e.transform);
        updateHorizontalScrollbar(e.transform);
        updateVerticalScrollbar(e.transform);
    });
    svg = container.append("svg").attr("width", "100%").attr("height", "100%").call(zoom).on("dblclick.zoom", null);
    g = svg.append("g");
    generationAxis = svg.append("g").attr("class", "generation-axis").style("pointer-events", "none");
    horizontalScrollbar = container.append("div")
        .attr("class", "tree-horizontal-scrollbar")
        .style("position", "absolute")
        .style("bottom", "4px")
        .style("left", "0")
        .style("height", "6px")
        .style("background", "#fff7ed")
        .style("border", "1px solid #fed7aa")
        .style("border-radius", "8px")
        .style("box-sizing", "border-box")
        .style("z-index", "11")
        .style("display", "none")
        .style("touch-action", "none")
        .on("pointerdown", function(event) {
            if (currentLayout !== "horizontal" || !treeBounds || !svg) return;
            event.preventDefault();
            const rect = this.getBoundingClientRect();
            const thumbWidth = horizontalScrollbarThumb.node().getBoundingClientRect().width;
            const thumbLeft = Number.parseFloat(horizontalScrollbarThumb.style("left")) || 0;
            const pointerX = event.clientX - rect.left;

            if (event.target === horizontalScrollbarThumb.node()) {
                horizontalScrollbarDrag = { pointerX, thumbLeft };
            } else {
                horizontalScrollbarDrag = { pointerX, thumbLeft: pointerX - thumbWidth / 2 };
            }
            this.setPointerCapture(event.pointerId);
            updateTreeFromScrollbar(horizontalScrollbarDrag.thumbLeft, thumbWidth, rect.width);
        })
        .on("pointermove", function(event) {
            if (!horizontalScrollbarDrag || !svg) return;
            event.preventDefault();
            const rect = this.getBoundingClientRect();
            const thumbWidth = horizontalScrollbarThumb.node().getBoundingClientRect().width;
            const left = horizontalScrollbarDrag.thumbLeft + event.clientX -
                rect.left - horizontalScrollbarDrag.pointerX;
            updateTreeFromScrollbar(left, thumbWidth, rect.width);
        })
        .on("pointerup pointercancel lostpointercapture", function() {
            horizontalScrollbarDrag = null;
        });
    horizontalScrollbarThumb = horizontalScrollbar.append("div")
        .attr("class", "tree-horizontal-scrollbar-thumb")
        .style("position", "absolute")
        .style("top", "1px")
        .style("left", "0")
        .style("height", "3px")
        .style("min-width", "28px")
        .style("background", "#fdba74")
        .style("border-radius", "8px")
        .style("cursor", "grab");
    verticalScrollbar = container.append("div")
        .attr("class", "tree-vertical-scrollbar")
        .style("position", "absolute")
        .style("top", "6px")
        .style("right", "6px")
        .style("bottom", "24px")
        .style("width", "8px")
        .style("background", "#fff7ed")
        .style("border", "1px solid #fed7aa")
        .style("border-radius", "8px")
        .style("box-sizing", "border-box")
        .style("z-index", "11")
        .style("display", "none")
        .style("touch-action", "none")
        .on("pointerdown", function(event) {
            if (currentLayout !== "horizontal" || !treeBounds || !svg) return;
            event.preventDefault();
            const rect = this.getBoundingClientRect();
            const thumbHeight = verticalScrollbarThumb.node().getBoundingClientRect().height;
            const thumbTop = Number.parseFloat(verticalScrollbarThumb.style("top")) || 0;
            const pointerY = event.clientY - rect.top;

            if (event.target === verticalScrollbarThumb.node()) {
                verticalScrollbarDrag = { pointerY, thumbTop };
            } else {
                verticalScrollbarDrag = { pointerY, thumbTop: pointerY - thumbHeight / 2 };
            }
            this.setPointerCapture(event.pointerId);
            updateTreeFromVerticalScrollbar(verticalScrollbarDrag.thumbTop, thumbHeight, rect.height);
        })
        .on("pointermove", function(event) {
            if (!verticalScrollbarDrag || !svg) return;
            event.preventDefault();
            const rect = this.getBoundingClientRect();
            const thumbHeight = verticalScrollbarThumb.node().getBoundingClientRect().height;
            const top = verticalScrollbarDrag.thumbTop + event.clientY -
                rect.top - verticalScrollbarDrag.pointerY;
            updateTreeFromVerticalScrollbar(top, thumbHeight, rect.height);
        })
        .on("pointerup pointercancel lostpointercapture", function() {
            verticalScrollbarDrag = null;
        });
    verticalScrollbarThumb = verticalScrollbar.append("div")
        .attr("class", "tree-vertical-scrollbar-thumb")
        .style("position", "absolute")
        .style("top", "0")
        .style("left", "2px")
        .style("width", "4px")
        .style("min-height", "28px")
        .style("background", "#fdba74")
        .style("border-radius", "8px")
        .style("cursor", "grab");
    
    // TẠO THANH CÔNG CỤ (Nút chuyển và Lọc phái)
    createControls();
    const photoToggle = document.getElementById('tree-photos-toggle');
    if (photoToggle) {
        updateTreePhotoToggle();
        photoToggle.addEventListener('click', () => {
            setTreePhotosVisible(!showTreePhotos);
        });
    }
    lastGenerationAxisWidth = getGenerationAxisWidth();
    window.addEventListener("resize", () => {
        const axisWidth = getGenerationAxisWidth();
        if (axisWidth === lastGenerationAxisWidth) return;
        lastGenerationAxisWidth = axisWidth;
        if (Array.isArray(window.currentFamilyData) && window.currentFamilyData.length) {
            drawTree(window.currentFamilyData);
        }
    });
    
    return true;
}

function createControls() {
    const controls = d3.select("#tree-canvas").append("div")
        .attr("class", "tree-controls")
        .style("position", "absolute").style("top", "0px").style("left", "10px")
        .style("display", "flex").style("gap", "10px").style("z-index", "10")
        .style("background", "rgba(255,255,255,0.8)").style("padding", "10px").style("border-radius", "8px");

    const btnStyle = "padding: 6px 10px; cursor: pointer; border-radius: 4px; border: 1px solid #8b4513; background: #fff; font-size: 12px; font-weight: bold; transition: all 0.2s ease;";

    // Nút chuyển Layout
    controls.append("button").attr("id", "btn-layout-horizontal").attr("style", btnStyle).text("Cây ngang").on("click", () => switchLayout('horizontal'));
    controls.append("button").attr("id", "btn-layout-vertical").attr("style", btnStyle).text("Cây dọc").on("click", () => switchLayout('vertical'));

    controls.append("select")
        .attr("id", "tree-branch-filter")
        .attr("class", "tree-select")
        .on("change", function() {
            currentTreeBranch = d3.select(this).property("value");
            const familyData = window.currentFamilyData || [];
            const normalizeBranch = value => {
                const key = String(value ?? '').trim();
                return !key || key === '0' || key.toLowerCase() === 'gốc' ? '0' : key;
            };
            const fathersWithChildren = new Set(familyData
                .filter(member => member.fid)
                .map(member => String(member.fid)));
            const branchFounder = familyData
                .filter(member => member.gender === 'Nam' &&
                    normalizeBranch(member.branch) === currentTreeBranch &&
                    fathersWithChildren.has(String(member.id)))
                .sort((a, b) => {
                    const generationA = Number(a.generation) || Number.MAX_SAFE_INTEGER;
                    const generationB = Number(b.generation) || Number.MAX_SAFE_INTEGER;
                    if (generationA !== generationB) return generationA - generationB;
                    return (Number(a.order) || Number.MAX_SAFE_INTEGER) - (Number(b.order) || Number.MAX_SAFE_INTEGER);
                })[0];
            treeFocusMemberId = branchFounder ? String(branchFounder.id) : null;
            defaultHorizontalFocusApplied = true;
            if (window.currentFamilyData) drawTree(window.currentFamilyData);
        });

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

function drawTree(sourceData, options = {}) {
    if (!initD3()) return;
    if (svg) svg.interrupt();
    const focusMemberIdAfterRender = treeFocusMemberId;
    let preservedView = null;
    if (options.preserveView && svg) {
        const transform = d3.zoomTransform(svg.node());
        const focusedNode = globalRootD3?.descendants().find(node =>
            node.data.members?.some(member => String(member.id) === String(focusedTreeMemberId))
        );
        const focusedPosition = focusedNode ? nodePosition(focusedNode) : null;
        preservedView = {
            transform,
            memberId: focusedTreeMemberId,
            screenX: focusedPosition ? focusedPosition.x * transform.k + transform.x : null,
            screenY: focusedPosition ? focusedPosition.y * transform.k + transform.y : null
        };
    }
    const familyData = Array.isArray(sourceData) ? sourceData : [];
    window.currentFamilyData = familyData;
    lastGenerationAxisWidth = getGenerationAxisWidth();
    const branchFilter = d3.select("#tree-branch-filter");
    const branchLabel = (value) => {
        const key = String(value).trim();
        const knownBranches = { '1': 'Phái Nhất', '2': 'Phái Nhì', '3': 'Phái Ba', '4': 'Phái Bốn' };
        if (knownBranches[key]) return knownBranches[key];
        if (key === '0' || key.toLowerCase() === 'gốc') return 'Tổ khảo';
        return key;
    };
    const normalizeBranch = (value) => {
        const key = String(value ?? '').trim();
        return !key || key === '0' || key.toLowerCase() === 'gốc' ? '0' : key;
    };

    const branches = Array.from(new Set(familyData
        .map(member => normalizeBranch(member.branch))
        .filter(branch => branch !== '0')))
        .sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }));
    branchFilter.selectAll("option").remove();
    branchFilter.append("option").attr("value", "").text("Tất cả");
    branches.forEach(branch => {
        branchFilter.append("option").attr("value", branch).text(branchLabel(branch));
    });
    if (!branches.includes(currentTreeBranch)) currentTreeBranch = '';
    branchFilter.property("value", currentTreeBranch);

    let data = familyData;
    if (currentTreeBranch) {
        const memberMap = new Map(familyData.map(member => [String(member.id), member]));
        const visibleIds = new Set(familyData
            .filter(member => normalizeBranch(member.branch) === currentTreeBranch)
            .map(member => String(member.id)));
        const ancestors = Array.from(visibleIds);
        for (let index = 0; index < ancestors.length; index++) {
            const member = memberMap.get(ancestors[index]);
            [member?.fid, member?.mid].filter(Boolean).forEach(parentId => {
                const id = String(parentId);
                if (memberMap.has(id) && !visibleIds.has(id)) {
                    visibleIds.add(id);
                    ancestors.push(id);
                }
            });
        }
        data = familyData.filter(member => visibleIds.has(String(member.id)));
    }

    g.selectAll("*").remove();
    if (!data || data.length === 0) {
        globalRootD3 = null;
        treeBounds = null;
        generationAxisRows = [];
        renderGenerationAxis();
        updateHorizontalScrollbar(d3.zoomIdentity);
        return;
    }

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
            .map(sid => memberMap.get(sid)).filter(s => s && String(s.id) !== String(head.id));

        let family = (spouses.length >= 2) ? [spouses[0], head, ...spouses.slice(1)] : [head, ...spouses];
        family = window.sortFamilyMembersByGender(family);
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
    const sortNodes = (nodes) => {
        nodes.sort((a, b) => orderValue(a) - orderValue(b));
        nodes.forEach(n => n.children && sortNodes(n.children));
    };
    sortNodes(roots);

    const rootD3 = d3.hierarchy({ id: 'super-root', children: roots }, d => d.children);
    globalRootD3 = rootD3;
    // 3. TÍNH TOÁN TỌA ĐỘ
    if (currentLayout === 'vertical') {
        const treeLayout = d3.tree()
            .nodeSize([1, 1])
            .separation((a, b) => {
                const extraGap = a.parent === b.parent ? 0 : 20;
                return (familyHeight(a) + familyHeight(b)) / 2 +
                    CONFIG.verticalStep.hStep + extraGap;
            });
        treeLayout(rootD3);
        const layoutNodes = rootD3.descendants().filter(node => node.data.id !== 'super-root');
        const layerWidths = new Map();
        layoutNodes.forEach(node => {
            layerWidths.set(
                node.depth,
                Math.max(layerWidths.get(node.depth) || 0, familyWidth(node))
            );
        });

        const layerPositions = new Map();
        const maxDepth = Math.max(...layerWidths.keys());
        for (let depth = 1; depth <= maxDepth; depth++) {
            const previousPosition = layerPositions.get(depth - 1);
            const previousWidth = layerWidths.get(depth - 1) || 0;
            const currentWidth = layerWidths.get(depth) || 0;
            layerPositions.set(
                depth,
                previousPosition === undefined
                    ? 0
                    : previousPosition + previousWidth / 2 + currentWidth / 2 + CONFIG.verticalStep.vGap
            );
        }
        layoutNodes.forEach(node => {
            node.y = layerPositions.get(node.depth);
        });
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
    const treeNodes = rootD3.descendants().filter(node => node.data.id !== 'super-root');
    treeBounds = treeNodes.reduce((bounds, node) => {
        const position = nodePosition(node);
        bounds.minX = Math.min(bounds.minX, position.x - familyWidth(node) / 2);
        bounds.maxX = Math.max(bounds.maxX, position.x + familyWidth(node) / 2);
        bounds.minY = Math.min(bounds.minY, currentLayout === 'vertical'
            ? position.y - familyHeight(node) / 2
            : position.y);
        bounds.maxY = Math.max(bounds.maxY, currentLayout === 'vertical'
            ? position.y + familyHeight(node) / 2
            : position.y + memberNodeHeight());
        return bounds;
    }, { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity });
    const generationPositions = new Map();
    if (currentLayout === 'horizontal') {
        rootD3.descendants()
            .filter(node => node.data.id !== 'super-root')
            .forEach(node => {
                const generation = Number(node.data.lineageMember?.generation ?? node.data.members?.[0]?.generation);
                if (!Number.isFinite(generation)) return;
                if (!generationPositions.has(generation)) generationPositions.set(generation, []);
                generationPositions.get(generation).push(nodePosition(node).y + memberNodeHeight() / 2);
            });
    }
    generationAxisRows = Array.from(generationPositions, ([generation, positions]) => ({
        generation,
        y: positions.reduce((sum, position) => sum + position, 0) / positions.length
    })).sort((a, b) => a.generation - b.generation);
    renderGenerationAxis();
    // 4. VẼ ĐƯỜNG NỐI
    const linkData = rootD3.links().filter(link => link.source.data.id !== 'super-root').map(link => {
        const parentMembers = link.source.data.members;
        const childMembers = link.target.data.members;
        const lineageMember = link.target.data.lineageMember;
        const child = (lineageMember && parentMembers.some(parent =>
            String(parent.id) === String(lineageMember.fid) || String(parent.id) === String(lineageMember.mid)
        ) ? lineageMember : null) || childMembers.find(member =>
            parentMembers.some(parent => String(parent.id) === String(member.fid) || String(parent.id) === String(member.mid))
        ) || childMembers[0];
        const father = parentMembers.find(member => String(member.id) === String(child.fid));
        const mother = parentMembers.find(member => String(member.id) === String(child.mid));
        const fatherIndex = father ? parentMembers.findIndex(member => String(member.id) === String(father.id)) : -1;
        const motherIndex = mother ? parentMembers.findIndex(member => String(member.id) === String(mother.id)) : -1;
        const sourceOffset = father && mother
            ? (familyMemberOffset(link.source, fatherIndex) + familyMemberOffset(link.source, motherIndex)) / 2
            : familyMemberOffset(link.source, fatherIndex >= 0 ? fatherIndex : motherIndex >= 0 ? motherIndex : 0);
        const childIndex = Math.max(0, childMembers.findIndex(member => String(member.id) === String(child.id)));
        const childOffset = familyMemberOffset(link.target, childIndex);
        const source = nodePosition(link.source);
        const target = nodePosition(link.target);

        if (currentLayout === 'vertical') {
            const sourceX = source.x + familyWidth(link.source) / 2;
            const sourceY = source.y + sourceOffset;
            const targetX = target.x - familyWidth(link.target) / 2;
            const targetY = target.y + childOffset;
            const middleX = sourceX + (targetX - sourceX) / 2;
            return {
                path: `M${sourceX},${sourceY} H${middleX} V${targetY} H${targetX}`,
                parentId: link.source.data.id,
                mother,
                child,
                parentMembers
            };
        }

        const sourceX = source.x + sourceOffset;
        const sourceY = source.y + memberNodeHeight();
        const targetX = target.x + childOffset;
        const targetY = target.y;
        const middleY = sourceY + (targetY - sourceY) / 2;
        return {
            path: `M${sourceX},${sourceY} V${middleY} H${targetX} V${targetY}`,
            parentId: link.source.data.id,
            mother,
            child,
            parentMembers
        };
    });

    const linksByParent = new Map();
    linkData.forEach(link => {
        if (!link.mother) return;
        if (!linksByParent.has(link.parentId)) linksByParent.set(link.parentId, []);
        linksByParent.get(link.parentId).push(link);
    });

    const motherLabels = new Map();
    linksByParent.forEach(parentLinks => {
        const parentMembers = parentLinks[0].parentMembers;
        const motherIds = new Set(parentLinks.map(link => String(link.mother.id)));
        const mothers = parentMembers.filter(member => motherIds.has(String(member.id)));
        if (mothers.length < 2) return;

        parentLinks.forEach(link => {
            const motherName = String(link.mother.full_name || "").trim().split(/\s+/).pop();
            if (motherName) motherLabels.set(String(link.child.id), `Con bà ${motherName}`);
        });
    });

    const links = g.selectAll(".link").data(linkData).enter().append("path")
        .attr("class", "link").attr("fill", "none")
        .attr("stroke", "#8b4513").attr("stroke-width", 1.2)
        .attr("d", link => link.path);

    links.append("title").text(link => link.mother ? `Con của ${link.mother.full_name}` : "Quan hệ cha mẹ");

    // 5. VẼ BOX
    const nodeGroup = g.selectAll(".node").data(rootD3.descendants().filter(d => d.data.id !== 'super-root'))
        .enter().append("g").attr("class", "node").attr("transform", d => {
            const position = nodePosition(d);
            return `translate(${position.x},${position.y})`;
        });

    let photoClipIndex = 0;
    nodeGroup.each(function(d) {
        const group = d3.select(this);
        const members = d.data.members;
        let cX = -familyWidth(d) / 2;

        members.forEach((m, index) => {
            const memberWidth = memberBoxWidth(m);
            const memberY = currentLayout === 'vertical'
                ? (index - (members.length - 1) / 2) * (memberNodeHeight() + CONFIG.spouseGap)
                : 0;
            const memberX = currentLayout === 'vertical' ? -memberWidth / 2 : cX;
            const box = group.append("g")
                .attr("class", `tree-member-box ${m.gender === 'Nam' ? 'male' : 'female'}`)
                .attr("transform", `translate(${memberX},${memberY})`)
                .style("cursor", "pointer")
                .attr("title", "Nhấp đúp để chỉnh sửa")
                .on("click", (e) => { e.stopPropagation(); focusOnMember(m.id); })
                .on("dblclick", (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (typeof window.editTreeMember === 'function') window.editTreeMember(m.id, e);
                });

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
            box.append("rect").attr("id", `rect-${m.id}`).attr("width", memberWidth).attr("height", memberNodeHeight())
                .attr("rx", 5).attr("fill", "transparent").attr("pointer-events", "all").attr("stroke", strokeColor)
                .attr("stroke-width", showTreePhotos ? 1.2 : 1.5)
                .attr("stroke-opacity", showTreePhotos ? 0.8 : 1)
                .attr("class", "m-rect gen-" + m.generation);

            const displayName = displayMemberName(m);
            let nameLineCount = 1;
            if (showTreePhotos) {
                const photoWidth = memberWidth - 10;
                const photoHeight = TREE_PHOTO_HEIGHT;
                const photoX = (memberWidth - photoWidth) / 2;
                const photoY = 5;
                const photoClipId = `tree-photo-clip-${photoClipIndex++}`;
                box.append("defs").append("clipPath")
                    .attr("id", photoClipId)
                    .append("rect")
                    .attr("x", photoX)
                    .attr("y", photoY)
                    .attr("width", photoWidth)
                    .attr("height", photoHeight)
                    .attr("rx", 4);

                box.append("rect")
                    .attr("x", photoX)
                    .attr("y", photoY)
                    .attr("width", photoWidth)
                    .attr("height", photoHeight)
                    .attr("rx", 4)
                    .attr("fill", "none");

                const initials = String(m.full_name || '')
                    .trim()
                    .split(/\s+/)
                    .filter(Boolean)
                    .map(part => Array.from(part)[0].toLocaleUpperCase('vi'))
                    .join('');
                box.append("text")
                    .text(initials)
                    .attr("x", memberWidth / 2)
                    .attr("y", photoY + photoHeight / 2)
                    .attr("dy", "0.35em")
                    .attr("text-anchor", "middle")
                    .attr("font-size", "14px")
                    .attr("font-weight", "700")
                    .attr("fill", textColor);

                if (m.image) {
                    box.append("image")
                        .attr("href", getOptimizedTreePhotoUrl(m.image))
                        .attr("x", photoX)
                        .attr("y", photoY)
                        .attr("width", photoWidth)
                        .attr("height", photoHeight)
                        .attr("preserveAspectRatio", "xMidYMid slice")
                        .attr("clip-path", `url(#${photoClipId})`)
                        .on("error", function() { d3.select(this).remove(); });
                }

                box.append("rect")
                    .attr("x", photoX)
                    .attr("y", photoY)
                    .attr("width", photoWidth)
                    .attr("height", photoHeight)
                    .attr("rx", 4)
                    .attr("fill", "none")
                    .attr("stroke", strokeColor)
                    .attr("stroke-width", 0.6)
                    .attr("stroke-opacity", 0.65)
                    .style("pointer-events", "none");
            }

            const memberId = String(m.id ?? '');
            const badgeArea = showTreePhotos
                ? { x: 5, y: 5, width: memberWidth - 10 }
                : { x: 0, y: 0, width: memberWidth };
            const badgePadding = 2;
            const badgeHeight = 13;
            const maxBadgeWidth = badgeArea.width - badgePadding * 2;
            const idLabel = box.append("g")
                .attr("class", "tree-member-id-badge")
                .attr("aria-label", `Mã thành viên ${memberId}`)
                .attr("pointer-events", "none");
            const badgeText = idLabel.append("text")
                .text(memberId)
                .attr("font-size", "7px")
                .attr("font-weight", "600")
                .attr("fill", textColor);
            const badgeWidth = Math.min(
                maxBadgeWidth,
                Math.max(20, badgeText.node().getComputedTextLength() + 6)
            );
            const badgeX = badgeArea.x + badgeArea.width - badgePadding - badgeWidth;
            const badgeY = badgeArea.y + badgePadding;
            badgeText
                .attr("x", badgeX + 3)
                .attr("y", badgeY + 9)
                .attr("fill-opacity", 0.65);
            idLabel.insert("rect", "text")
                .attr("x", badgeX)
                .attr("y", badgeY)
                .attr("width", badgeWidth)
                .attr("height", badgeHeight)
                .attr("rx", 2)
                .attr("fill", "#fff")
                .attr("fill-opacity", 0.72)
                .attr("stroke", strokeColor)
                .attr("stroke-width", 0.4)
                .attr("stroke-opacity", 0.5);
            if (badgeText.node().getComputedTextLength() > badgeWidth - 6) {
                badgeText
                    .attr("textLength", badgeWidth - 6)
                    .attr("lengthAdjust", "spacingAndGlyphs");
            }

            const nameText = box.append("text")
                .attr("x", memberWidth / 2)
                .attr("y", showTreePhotos ? TREE_PHOTO_HEIGHT + 19 : memberNodeHeight() / 2)
                .attr("text-anchor", "middle")
                .attr("class", "tree-member-name")
                .attr("font-size", showTreePhotos ? "12px" : "16px").attr("font-weight", "bold").attr("fill", textColor)
                .style("cursor", "pointer")
                .on("click", e => e.stopPropagation());
            if (showTreePhotos) {
                nameText.text(displayName).attr("dy", "0.35em");
                const maxNameWidth = memberWidth - 8;
                const measuredNameWidth = nameText.node().getComputedTextLength();
                if (measuredNameWidth > maxNameWidth) {
                    const fittedFontSize = Math.max(9, 12 * maxNameWidth / measuredNameWidth);
                    nameText.attr("font-size", `${fittedFontSize}px`);
                    if (nameText.node().getComputedTextLength() > maxNameWidth) {
                        nameText.attr("textLength", maxNameWidth).attr("lengthAdjust", "spacingAndGlyphs");
                    }
                }
            } else {
                nameText.text(displayName).attr("dy", "0.35em");
            }
            const motherLabel = motherLabels.get(String(m.id));
            if (motherLabel) {
                box.append("text").text(motherLabel)
                    .attr("x", memberWidth / 2)
                    .attr("y", showTreePhotos ? TREE_PHOTO_HEIGHT + 23 + nameLineCount * 11 : (currentLayout === 'vertical' ? 44 : 56))
                    .attr("text-anchor", "middle")
                    .attr("font-size", "10px").attr("font-weight", "600").attr("fill", textColor);
            }
            
            let metaText = "";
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

            if (lifeSpanInfo && currentLayout !== "horizontal") {
                metaText += ` ${lifeSpanInfo}`;
            }
            if (metaText) {
                box.append("text").text(metaText)
                    .attr("x", memberWidth / 2)
                    .attr("y", memberNodeHeight() - 4)
                    .attr("text-anchor", "middle")
                    .attr("font-size", "10px").attr("fill", textColor).attr("fill-opacity", 0.8);
            }

            if (currentLayout === 'horizontal' && index < members.length - 1) {
                group.append("line")
                    .attr("class", "marriage-link")
                    .attr("stroke", "#e74c3c") // Màu đỏ cho quan hệ hôn nhân
                    .attr("stroke-width", 2)
                    .attr("x1", cX + memberWidth).attr("y1", memberNodeHeight() / 2)
                    .attr("x2", cX + memberWidth + CONFIG.spouseGap).attr("y2", memberNodeHeight() / 2);
            }

            if (currentLayout === 'horizontal') cX += memberWidth + CONFIG.spouseGap;
        });

        if (currentLayout === 'vertical') {
            const husbandIndex = members.findIndex(member => member.gender === 'Nam');
            if (husbandIndex >= 0) {
                const husbandY = familyMemberOffset(d, husbandIndex);
                members.forEach((member, index) => {
                    if (index === husbandIndex) return;
                    const wifeY = familyMemberOffset(d, index);
                    const husbandWidth = memberBoxWidth(members[husbandIndex]);
                    const wifeWidth = memberBoxWidth(member);
                    const marriagePath = members.length === 2
                        ? `M0,${husbandY + memberNodeHeight()} V${wifeY}`
                        : `M${husbandWidth / 2},${husbandY + memberNodeHeight() / 2} H${familyWidth(d) / 2 + CONFIG.spouseGap} V${wifeY + memberNodeHeight() / 2} H${wifeWidth / 2}`;
                    group.append("path")
                        .attr("class", "marriage-link")
                        .attr("stroke", "#e74c3c")
                        .attr("stroke-width", 2)
                        .attr("fill", "none")
                        .attr("d", marriagePath);
                });
            }
        }
    });
    if (preservedView) {
        const { transform, memberId, screenX, screenY } = preservedView;
        const focusedNode = globalRootD3.descendants().find(node =>
            node.data.members?.some(member => String(member.id) === String(memberId))
        );
        if (focusedNode && Number.isFinite(screenX) && Number.isFinite(screenY)) {
            const position = nodePosition(focusedNode);
            svg.call(zoom.transform, d3.zoomIdentity
                .translate(screenX - position.x * transform.k, screenY - position.y * transform.k)
                .scale(transform.k));
            d3.selectAll(".m-rect").attr("stroke-width", 1.5);
            d3.select(`#rect-${memberId}`).attr("stroke", "#ff9800").attr("stroke-width", 4);
        } else {
            svg.call(zoom.transform, transform);
        }
        return;
    }

    const focusMemberExists = focusMemberIdAfterRender &&
        globalRootD3.descendants().some(node =>
            node.data.members?.some(member => String(member.id) === String(focusMemberIdAfterRender))
        );
    zoomToNode(null);
    if (focusMemberExists) {
        const memberId = focusMemberIdAfterRender;
        treeFocusMemberId = null;
        defaultHorizontalFocusApplied = true;
        focusOnMember(memberId, 0.85);
    } else if (!defaultHorizontalFocusApplied && currentLayout === 'horizontal') {
        const fathersWithChildren = new Set(familyData
            .filter(member => member.fid)
            .map(member => String(member.fid)));
        const defaultFocusCandidates = data
            .filter(member => normalizeBranch(member.branch) === '4' &&
                Number.parseInt(member.generation, 10) === 5)
            .sort((a, b) => {
                const aIsFounder = a.gender === 'Nam' && fathersWithChildren.has(String(a.id));
                const bIsFounder = b.gender === 'Nam' && fathersWithChildren.has(String(b.id));
                if (aIsFounder !== bIsFounder) return aIsFounder ? -1 : 1;
                const aOrder = Number(a.order) || Number.MAX_SAFE_INTEGER;
                const bOrder = Number(b.order) || Number.MAX_SAFE_INTEGER;
                return aOrder - bOrder;
            });
        const defaultFocusMember = defaultFocusCandidates.find(member =>
            globalRootD3.descendants().some(node =>
                node.data.members?.some(item => String(item.id) === String(member.id))
            )
        );
        if (defaultFocusMember) {
            defaultHorizontalFocusApplied = true;
            focusOnMember(String(defaultFocusMember.id), 0.85);
        }
    }
}

// HÀM LỌC THEO ĐỜI (HIGHLIGHT)
function highlightGeneration(gen) {
    const generation = Number(gen);
    d3.selectAll(".m-rect").attr("stroke", "#8b4513").attr("stroke-width", 1).style("filter", "none");

    if (!Number.isFinite(generation) || !globalRootD3) return;

    const normalizeBranch = value => {
        const key = String(value ?? '').trim();
        return !key || key === '0' || key.toLowerCase() === 'gốc' ? '0' : key;
    };
    const membersInGeneration = (window.currentFamilyData || [])
        .filter(member => Number(member.generation) === generation)
        .sort((a, b) => {
            const branchA = normalizeBranch(a.branch) === '4' ? 0 : 1;
            const branchB = normalizeBranch(b.branch) === '4' ? 0 : 1;
            if (branchA !== branchB) return branchA - branchB;
            const spouseA = a.pid && !a.fid && !a.mid ? 1 : 0;
            const spouseB = b.pid && !b.fid && !b.mid ? 1 : 0;
            if (spouseA !== spouseB) return spouseA - spouseB;
            return (Number(a.order) || Number.MAX_SAFE_INTEGER) -
                (Number(b.order) || Number.MAX_SAFE_INTEGER);
        });
    const memberForGeneration = membersInGeneration.find(member =>
        normalizeBranch(member.branch) === '4'
    ) || membersInGeneration[0];

    if (memberForGeneration) {
        const isRendered = globalRootD3.descendants().some(node =>
            node.data.members?.some(member => String(member.id) === String(memberForGeneration.id))
        );
        if (!isRendered) {
            const branch = normalizeBranch(memberForGeneration.branch);
            currentTreeBranch = branch === '0' ? '' : branch;
            treeFocusMemberId = String(memberForGeneration.id);
            defaultHorizontalFocusApplied = true;
            drawTree(window.currentFamilyData || []);
        }
        d3.select(`#rect-${memberForGeneration.id}`)
            .attr("stroke", "#ff0000")
            .attr("stroke-width", 3)
            .style("filter", "drop-shadow(0 0 5px red)");
        zoomToNode(memberForGeneration.id, 1.1);
    }
}

function focusOnMember(id, scale = 1.1) {
    zoomToNode(id, scale);
    d3.selectAll(".m-rect").attr("stroke", "#8b4513").attr("stroke-width", 1);
    d3.select(`#rect-${id}`).attr("stroke", "#ff9800").attr("stroke-width", 4);
}

function renderGenerationAxis() {
    if (!generationAxis) return;

    generationAxis.selectAll("*").remove();
    const axisWidth = getGenerationAxisWidth();
    generationAxis.style("display", axisWidth && generationAxisRows.length ? null : "none");
    if (!axisWidth || generationAxisRows.length === 0) return;

    const height = d3.select("#tree-canvas").node().clientHeight;
    generationAxis.append("rect")
        .attr("width", axisWidth)
        .attr("height", height)
        .attr("fill", "rgba(253, 251, 247, 0.94)");
    generationAxis.append("line")
        .attr("x1", axisWidth - 1)
        .attr("x2", axisWidth - 1)
        .attr("y1", 0)
        .attr("y2", height)
        .attr("stroke", "#d6c6b5");

    const jumpToGeneration = (event, row) => {
        event.preventDefault();
        event.stopPropagation();
        centerGenerationInView(row.generation);
    };

    const labels = generationAxis.selectAll(".generation-axis-label")
        .data(generationAxisRows)
        .enter()
        .append("g")
        .attr("class", "generation-axis-label")
        .style("pointer-events", "all")
        .style("cursor", "pointer")
        .attr("tabindex", 0)
        .attr("role", "button")
        .attr("aria-label", row => row.generation === 1 ? "Đi đến Tổ khảo" : `Đi đến đời thứ ${row.generation}`)
        .on("click", jumpToGeneration)
        .on("keydown", (event, row) => {
            if (event.key === "Enter" || event.key === " ") jumpToGeneration(event, row);
        });

    labels.append("rect")
        .attr("x", 4)
        .attr("y", -11)
        .attr("width", axisWidth - 12)
        .attr("height", 22)
        .attr("rx", 4)
        .attr("fill", "#fff")
        .attr("stroke", "#d6c6b5");

    labels.append("text")
        .attr("x", 9)
        .attr("y", 4)
        .attr("fill", "#6b4f3a")
        .attr("font-size", "11px")
        .attr("font-weight", "600")
        .text(row => row.generation === 1 ? "Tổ khảo" : `Đời thứ ${row.generation}`);

    updateGenerationAxis(d3.zoomTransform(svg.node()));
}

function centerGenerationInView(generation, duration = 0) {
    const targetGeneration = Number(generation);
    if (!svg || !globalRootD3 || !Number.isFinite(targetGeneration)) return;

    const canvas = d3.select("#tree-canvas").node();
    const transform = d3.zoomTransform(svg.node());
    let nextTransform;

    if (currentLayout === 'horizontal') {
        const row = generationAxisRows.find(item => item.generation === targetGeneration);
        if (!row) return;

        const translateY = canvas.clientHeight / 2 - row.y * transform.k;
        nextTransform = d3.zoomIdentity
            .translate(transform.x, translateY)
            .scale(transform.k);
    } else {
        const generationPositions = globalRootD3.descendants()
            .filter(node => node.data.id !== 'super-root' &&
                Number(node.data.lineageMember?.generation ?? node.data.members?.[0]?.generation) === targetGeneration)
            .map(node => nodePosition(node).x);
        if (!generationPositions.length) return;

        const generationX = generationPositions.reduce((sum, position) => sum + position, 0) /
            generationPositions.length;
        const translateX = canvas.clientWidth / 2 - generationX * transform.k;
        nextTransform = d3.zoomIdentity
            .translate(translateX, transform.y)
            .scale(transform.k);
    }

    svg.interrupt();
    if (duration > 0) {
        svg.transition().duration(duration).call(zoom.transform, nextTransform);
    } else {
        svg.call(zoom.transform, nextTransform);
    }
}

window.focusTreeGeneration = generation => centerGenerationInView(generation, 500);

function getHorizontalScrollRange(scale) {
    const canvas = d3.select("#tree-canvas").node();
    const axisWidth = getGenerationAxisWidth();
    const viewportLeft = axisWidth;
    const viewportWidth = Math.max(0, canvas.clientWidth - viewportLeft);
    const minTranslateX = viewportLeft - treeBounds.minX * scale;
    const maxTranslateX = canvas.clientWidth - treeBounds.maxX * scale;
    const min = Math.min(minTranslateX, maxTranslateX);
    const max = Math.max(minTranslateX, maxTranslateX);
    const range = Math.max(0, max - min);

    return {
        viewportLeft,
        viewportWidth,
        minTranslateX: range === 0 ? (min + max) / 2 : min,
        range
    };
}

function updateHorizontalScrollbar(transform) {
    if (!horizontalScrollbar || !horizontalScrollbarThumb) return;
    const visible = currentLayout === "horizontal" && treeBounds && Number.isFinite(treeBounds.minX);
    horizontalScrollbar.style("display", visible ? null : "none");
    if (!visible) return;

    const scrollRange = getHorizontalScrollRange(transform.k);
    horizontalScrollbar
        .style("left", `${scrollRange.viewportLeft}px`)
        .style("width", `${scrollRange.viewportWidth}px`);

    const trackWidth = horizontalScrollbar.node().clientWidth;
    const thumbWidth = Math.min(trackWidth, Math.max(
        28,
        trackWidth * scrollRange.viewportWidth / (scrollRange.viewportWidth + scrollRange.range)
    ));
    const thumbRange = Math.max(0, trackWidth - thumbWidth);
    const scrollPosition = scrollRange.range > 0
        ? (transform.x - scrollRange.minTranslateX) / scrollRange.range
        : 0;
    horizontalScrollbarThumb
        .style("width", `${thumbWidth}px`)
        .style("left", `${thumbRange * Math.max(0, Math.min(1, scrollPosition))}px`);
}

function updateTreeFromScrollbar(thumbLeft, thumbWidth, trackWidth) {
    if (!svg || !treeBounds || trackWidth <= thumbWidth) return;
    const transform = d3.zoomTransform(svg.node());
    const range = getHorizontalScrollRange(transform.k);
    const thumbRange = trackWidth - thumbWidth;
    const position = Math.max(0, Math.min(1, thumbLeft / thumbRange));
    const nextX = range.minTranslateX + range.range * position;
    svg.call(zoom.transform, d3.zoomIdentity.translate(nextX, transform.y).scale(transform.k));
}

function getVerticalScrollRange(scale) {
    const canvas = d3.select("#tree-canvas").node();
    const viewportHeight = canvas.clientHeight;
    const minTranslateY = -treeBounds.minY * scale;
    const maxTranslateY = viewportHeight - treeBounds.maxY * scale;
    const min = Math.min(minTranslateY, maxTranslateY);
    const max = Math.max(minTranslateY, maxTranslateY);
    const range = Math.max(0, max - min);

    return {
        viewportHeight,
        minTranslateY: range === 0 ? (min + max) / 2 : min,
        range
    };
}

function updateVerticalScrollbar(transform) {
    if (!verticalScrollbar || !verticalScrollbarThumb) return;
    const visible = currentLayout === "horizontal" && treeBounds && Number.isFinite(treeBounds.minY);
    verticalScrollbar.style("display", visible ? null : "none");
    if (!visible) return;

    const scrollRange = getVerticalScrollRange(transform.k);
    const trackHeight = verticalScrollbar.node().clientHeight;
    const thumbHeight = Math.min(trackHeight, Math.max(
        28,
        trackHeight * scrollRange.viewportHeight / (scrollRange.viewportHeight + scrollRange.range)
    ));
    const thumbRange = Math.max(0, trackHeight - thumbHeight);
    const scrollPosition = scrollRange.range > 0
        ? (transform.y - scrollRange.minTranslateY) / scrollRange.range
        : 0;
    verticalScrollbarThumb
        .style("height", `${thumbHeight}px`)
        .style("top", `${thumbRange * Math.max(0, Math.min(1, scrollPosition))}px`);
}

function updateTreeFromVerticalScrollbar(thumbTop, thumbHeight, trackHeight) {
    if (!svg || !treeBounds || trackHeight <= thumbHeight) return;
    const transform = d3.zoomTransform(svg.node());
    const range = getVerticalScrollRange(transform.k);
    const thumbRange = trackHeight - thumbHeight;
    const position = Math.max(0, Math.min(1, thumbTop / thumbRange));
    const nextY = range.minTranslateY + range.range * position;
    svg.call(zoom.transform, d3.zoomIdentity.translate(transform.x, nextY).scale(transform.k));
}

function updateGenerationAxis(transform) {
    if (!generationAxis || currentLayout !== 'horizontal') return;

    const height = d3.select("#tree-canvas").node().clientHeight;
    generationAxis.selectAll(".generation-axis-label")
        .attr("transform", row => `translate(0,${transform.applyY(row.y)})`)
        .attr("display", row => {
            const y = transform.applyY(row.y);
            return y >= 62 && y <= height - 12 ? null : "none";
        });
}

function zoomToNode(memberId, scale = 0.8) {
    if (!globalRootD3) return;
    const parent = d3.select("#tree-canvas").node();
    const w = parent.clientWidth, h = parent.clientHeight;
    if (memberId) {
        svg.interrupt();
        focusedTreeMemberId = String(memberId);
        const d = globalRootD3.descendants().find(n => n.data.members?.some(m => String(m.id) === String(memberId)));
        if (d) {
            const position = nodePosition(d);
            const tx = position.x, ty = position.y;
            const centerX = currentLayout === 'horizontal' ? (w + getGenerationAxisWidth()) / 2 : w / 2;
            svg.transition().duration(750).call(zoom.transform, d3.zoomIdentity.translate(centerX - tx*scale, h/3 - ty*scale).scale(scale));
        }
    } else {
        svg.interrupt();
        focusedTreeMemberId = null;
        const treeWidth = treeBounds.maxX - treeBounds.minX;
        const treeHeight = treeBounds.maxY - treeBounds.minY;
        const axisWidth = getGenerationAxisWidth();
        const availableWidth = w - axisWidth;
        const fitScale = Math.max(0.1, Math.min(1, (availableWidth - 80) / treeWidth, (h - 80) / treeHeight));
        const readabilityScale = 0.65;
        const useReadabilityScale = currentLayout === 'horizontal' && fitScale < readabilityScale;
        const scale = useReadabilityScale
            ? readabilityScale
            : currentLayout === 'vertical'
                ? Math.min(1, fitScale * 1.2)
                : fitScale;
        const translateX = useReadabilityScale
            ? axisWidth - treeBounds.minX * scale
            : axisWidth + (availableWidth - treeWidth * scale) / 2 - treeBounds.minX * scale;
        const translateY = (h - treeHeight * scale) / 2 - treeBounds.minY * scale;
        svg.call(zoom.transform, d3.zoomIdentity.translate(translateX, translateY).scale(scale));
    }
}
