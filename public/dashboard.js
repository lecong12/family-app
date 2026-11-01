function renderBranchSidebar() {
    const container = document.getElementById('branchListSidebar');
    if (!container) return;
    container.innerHTML = '';

    // 1. Thống kê theo Phái
    const stats = {};
    
    allMembers.forEach(m => {
        const rawBranch = m.branch == null ? '' : String(m.branch).trim();
        const normalizedBranch = rawBranch.toLowerCase();

        // Ẩn Tổ khảo khỏi dashboard
        const isRootBranch = !rawBranch || rawBranch === '0' || normalizedBranch === 'gốc' || normalizedBranch === 'goc' || normalizedBranch === 'tổ khảo' || normalizedBranch === 'to khao' || normalizedBranch === 'to-khao' || normalizedBranch === 'tokhao';
        if (isRootBranch) return;

        const branchName = rawBranch || 'Chưa phân phái';
        if (!stats[branchName]) stats[branchName] = { total: 0, name: branchName };
        stats[branchName].total++;
    });

    // 2. Sắp xếp danh sách Phái (Ưu tiên số trong tên phái: Phái 1 < Phái 2 < Phái 10)
    const sortedBranches = Object.values(stats).sort((a, b) => {
        if (a.name === "Chưa phân phái") return 1; // Đẩy xuống cuối
        if (b.name === "Chưa phân phái") return -1;
        return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
    });

    if (sortedBranches.length === 0) {
        container.innerHTML = '<div style="padding:20px; color:#666; text-align:center;">Không có phái nào.</div>';
        return;
    }

    // 3. Render buttons
    sortedBranches.forEach((br, index) => {
        const btn = document.createElement('div');
        btn.className = 'gen-btn'; // Tái sử dụng class CSS của tab Phả hệ
        if (index === 0) {
            btn.classList.add('active');
            renderBranchMembers(br.name); // Mặc định chọn phái đầu tiên
        }
        
        btn.onclick = () => {
            document.querySelectorAll('#branchListSidebar .gen-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            renderBranchMembers(br.name);
        };
        
        btn.innerHTML = `
            <span>${br.name}</span>
            <span class="gen-badge">${br.total}</span>
        `;
        container.appendChild(btn);
    });
}
