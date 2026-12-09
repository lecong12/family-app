(function (global) {
    function toFamilyChartData(members) {
        if (!Array.isArray(members)) {
            throw new TypeError('Danh sách thành viên không hợp lệ.');
        }

        const memberById = new Map();
        members.forEach(member => {
            if (member?.id == null || String(member.id).trim() === '') {
                throw new Error('Có thành viên chưa có mã ID nên không thể tạo phả đồ.');
            }
            const id = String(member.id);
            if (memberById.has(id)) {
                throw new Error(`Mã thành viên bị trùng: ${id}`);
            }
            if (member.gender !== 'Nam' && member.gender !== 'Nữ') {
                throw new Error(`Giới tính của thành viên ${member.full_name || id} không hợp lệ.`);
            }
            memberById.set(id, member);
        });

        const spousesById = new Map();
        const childrenById = new Map();
        memberById.forEach((member, id) => {
            spousesById.set(id, new Set());
            childrenById.set(id, new Set());
        });

        const addSpousePair = (firstId, secondId) => {
            if (!memberById.has(firstId) || !memberById.has(secondId) || firstId === secondId) return;
            spousesById.get(firstId).add(secondId);
            spousesById.get(secondId).add(firstId);
        };

        memberById.forEach((member, id) => {
            const spouseId = member.pid == null ? '' : String(member.pid);
            if (spouseId) addSpousePair(id, spouseId);

            const fatherId = member.fid == null ? '' : String(member.fid);
            const motherId = member.mid == null ? '' : String(member.mid);
            [fatherId, motherId].forEach(parentId => {
                if (parentId && memberById.has(parentId) && parentId !== id) {
                    childrenById.get(parentId).add(id);
                }
            });
            if (fatherId && motherId) addSpousePair(fatherId, motherId);
        });

        return Array.from(memberById.entries(), ([id, member]) => ({
            id,
            data: {
                gender: member.gender === 'Nam' ? 'M' : 'F',
                memberId: id,
                name: member.full_name || 'Chưa rõ tên',
                generation: member.generation == null || String(member.generation).trim() === ''
                    ? 'Chưa rõ đời'
                    : `Đời ${member.generation}`,
                branch: member.branch || 'Chưa phân phái',
                birth_date: member.birth_date || '',
                death_date: member.death_date || '',
                avatar: member.image || '',
                is_live: member.is_live !== false
            },
            rels: {
                parents: [member.fid, member.mid]
                    .filter(parentId => parentId != null)
                    .map(String)
                    .filter((parentId, index, parentIds) =>
                        parentId !== id && memberById.has(parentId) && parentIds.indexOf(parentId) === index),
                spouses: Array.from(spousesById.get(id)),
                children: Array.from(childrenById.get(id))
            }
        }));
    }

    let familyChartModulePromise;
    let activeRenderPromise;
    let lastRenderedData = '';

    async function renderFamilyChartView(members) {
        const container = document.getElementById('family-chart-canvas');
        if (!container) return;

        let data;
        try {
            data = toFamilyChartData(members);
        } catch (error) {
            container.textContent = `Không thể chuyển đổi dữ liệu phả hệ: ${error.message}. Bạn vẫn có thể dùng Cây hiện tại.`;
            throw error;
        }
        if (data.length === 0) {
            container.textContent = 'Chưa có dữ liệu thành viên để tạo phả đồ.';
            return;
        }

        const dataSignature = JSON.stringify(data);
        if (lastRenderedData === dataSignature && container.querySelector('svg')) return;
        if (activeRenderPromise) return activeRenderPromise;

        container.textContent = 'Đang tải phả đồ...';
        activeRenderPromise = (async () => {
            try {
                familyChartModulePromise = familyChartModulePromise
                    || import('https://cdn.jsdelivr.net/npm/family-chart@0.9.0/+esm');
                const familyChartModule = await familyChartModulePromise;
                const familyChart = familyChartModule.default || familyChartModule;
                if (typeof familyChart.createChart !== 'function') {
                    throw new Error('Thư viện phả đồ không cung cấp hàm khởi tạo.');
                }

                container.replaceChildren();
                const chart = familyChart.createChart('#family-chart-canvas', data);
                chart.setCardHtml()
                    .setCardDisplay([['name'], ['generation', 'branch'], ['birth_date']]);
                // Đặt tâm mặc định tại khu vực Đời 5, Phái 4.
                // Ưu tiên thành viên nam có thứ tự nhỏ nhất để vị trí khởi tạo ổn định.
                const fourthBranchMembers = (Array.isArray(members) ? members : [])
                    .filter(member => {
                        const generation = Number(member?.generation);
                        const branch = String(member?.branch ?? '').trim().toLocaleLowerCase('vi');
                        return generation === 5
                            && ['4', 'phái 4', 'phai 4', 'phái bốn', 'phai bon', 'phái tư', 'phai tu', 'tư'].includes(branch);
                    })
                    .sort((a, b) => {
                        const orderA = Number(a?.order);
                        const orderB = Number(b?.order);
                        return (Number.isFinite(orderA) ? orderA : Number.MAX_SAFE_INTEGER)
                            - (Number.isFinite(orderB) ? orderB : Number.MAX_SAFE_INTEGER);
                    });
                const defaultCenterMember = fourthBranchMembers.find(member => member.gender === 'Nam')
                    || fourthBranchMembers[0];

                if (defaultCenterMember) {
                    chart.updateMainId(String(defaultCenterMember.id));
                }

                chart.updateTree({ initial: true });
                // Giữ nguyên tỷ lệ zoom hiện tại và đưa nhân vật trung tâm ra giữa khung nhìn.
                chart.updateTree({ initial: false, tree_position: 'main_to_middle', scale: 0.75 });
                lastRenderedData = dataSignature;
                return chart;
            } catch (error) {
                console.error('Không thể tạo phả đồ mới:', error);
                familyChartModulePromise = null;
                container.textContent = `Không thể tải phả đồ mới: ${error.message}. Bạn vẫn có thể dùng Cây hiện tại.`;
                throw error;
            } finally {
                activeRenderPromise = null;
            }
        })();

        return activeRenderPromise;
    }

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = { toFamilyChartData };
    }

    if (global && typeof document !== 'undefined') {
        global.toFamilyChartData = toFamilyChartData;
        global.renderFamilyChartView = renderFamilyChartView;

        document.addEventListener('DOMContentLoaded', () => {
            const shell = document.getElementById('appShell');
            const sidebarToggle = document.getElementById('sidebarToggle');
            const sidebarClose = document.getElementById('sidebarClose');
            const sidebar = document.getElementById('appSidebar');
            const mainTabs = document.getElementById('mainTabs');

            const setSidebarOpen = (isOpen, restoreFocus = false) => {
                if (!shell || !sidebarToggle) return;
                shell.classList.toggle('sidebar-open', isOpen);
                document.body.classList.toggle('navigation-open', isOpen);
                sidebarToggle.setAttribute('aria-expanded', String(isOpen));
                sidebarToggle.setAttribute('aria-label', isOpen ? 'Đóng menu điều hướng' : 'Mở menu điều hướng');
                sidebarToggle.title = isOpen ? 'Đóng menu' : 'Mở menu';
                if (isOpen) sidebarClose?.focus();
                else if (restoreFocus) sidebarToggle.focus();
            };

            const closeSidebar = (restoreFocus = false) => setSidebarOpen(false, restoreFocus);

            if (sidebarToggle && shell) {
                sidebarToggle.addEventListener('click', () => {
                    setSidebarOpen(!shell.classList.contains('sidebar-open'));
                });
            }

            let swipeStart = null;
            document.addEventListener('pointerdown', event => {
                if (event.pointerType !== 'touch' || !window.matchMedia('(max-width: 960px)').matches) return;
                const isOpen = shell?.classList.contains('sidebar-open') || false;
                if (!isOpen && event.clientX > 40) return;
                swipeStart = {
                    pointerId: event.pointerId,
                    x: event.clientX,
                    y: event.clientY,
                    isOpen
                };
            }, { passive: true });

            document.addEventListener('pointerup', event => {
                if (!swipeStart || event.pointerId !== swipeStart.pointerId) return;
                const start = swipeStart;
                swipeStart = null;

                const deltaX = event.clientX - start.x;
                const deltaY = event.clientY - start.y;
                if (Math.abs(deltaX) < 64 || Math.abs(deltaX) < Math.abs(deltaY) * 1.25) return;

                if (start.isOpen && deltaX < 0) closeSidebar();
                else if (!start.isOpen && deltaX > 0) setSidebarOpen(true);
            }, { passive: true });

            document.addEventListener('pointercancel', () => {
                swipeStart = null;
            }, { passive: true });

            if (sidebarClose) {
                sidebarClose.addEventListener('click', () => closeSidebar(true));
            }

            if (mainTabs) {
                mainTabs.addEventListener('click', event => {
                    if (event.target.closest('.tab-btn')) closeSidebar(true);
                });
            }

            document.addEventListener('click', event => {
                if (shell?.classList.contains('sidebar-open')
                    && !sidebar?.contains(event.target)
                    && !sidebarToggle?.contains(event.target)) {
                    closeSidebar();
                }
            });

            document.addEventListener('keydown', event => {
                if (event.key === 'Escape' && shell?.classList.contains('sidebar-open')) {
                    closeSidebar(true);
                }
            });

            const treeTab = document.getElementById('tree-tab');
            const treeCanvas = document.getElementById('tree-canvas');
            const familyCanvas = document.getElementById('family-chart-canvas');
            document.querySelectorAll('[data-tree-view]').forEach(button => {
                button.addEventListener('click', async () => {
                    const isFamilyChart = button.dataset.treeView === 'family-chart';
                    document.querySelectorAll('[data-tree-view]').forEach(viewButton => {
                        const active = viewButton === button;
                        viewButton.classList.toggle('active', active);
                        viewButton.setAttribute('aria-pressed', String(active));
                    });
                    if (treeTab) treeTab.classList.toggle('family-chart-mode', isFamilyChart);
                    if (treeCanvas) treeCanvas.hidden = isFamilyChart;
                    if (familyCanvas) familyCanvas.hidden = !isFamilyChart;
                    if (isFamilyChart) {
                        try {
                            await renderFamilyChartView(global.currentFamilyData || []);
                        } catch (error) {
                            console.warn('Phả đồ mới chưa sẵn sàng; cây hiện tại vẫn khả dụng.', error);
                        }
                    }
                });
            });
        });
    }
})(typeof window !== 'undefined' ? window : globalThis);
