(function () {
    'use strict';

    const ITEMS = [
        { target: '#dashboard-tab', icon: 'bi bi-grid-1x2', label: 'Tổng quan' },
        { target: '#members-tab', icon: 'bi bi-people', label: 'Thành viên' },
        { target: '#tree-tab', icon: 'bi bi-diagram-3', label: 'Phả đồ' },
        { target: '#genealogy-tab', icon: 'bi bi-diagram-2', label: 'Phả hệ' },
        { target: '#posts-tab', icon: 'bi bi-megaphone', label: 'Bản tin' }
    ];

    function initMobileBottomNavigation() {
        const sidebarNav = document.getElementById('mainTabs');
        if (!sidebarNav || document.getElementById('mobileBottomNav')) return;

        const nav = document.createElement('nav');
        nav.id = 'mobileBottomNav';
        nav.setAttribute('aria-label', 'Điều hướng nhanh');

        ITEMS.forEach(item => {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'mobile-bottom-nav-item';
            button.dataset.target = item.target;
            button.innerHTML = '<i class="' + item.icon + '" aria-hidden="true"></i><span>' + item.label + '</span>';
            button.addEventListener('click', () => {
                const originalButton = Array.from(sidebarNav.querySelectorAll('.tab-btn'))
                    .find(candidate => candidate.dataset.target === item.target);
                if (originalButton) originalButton.click();
                syncActiveItem();
            });
            nav.appendChild(button);
        });

        document.body.appendChild(nav);

        function syncActiveItem() {
            const activePane = document.querySelector('.tab-content.active');
            const activeTarget = activePane ? '#' + activePane.id : '';
            nav.querySelectorAll('.mobile-bottom-nav-item').forEach(button => {
                const active = button.dataset.target === activeTarget;
                button.classList.toggle('active', active);
                if (active) button.setAttribute('aria-current', 'page');
                else button.removeAttribute('aria-current');
            });
        }

        const observer = new MutationObserver(syncActiveItem);
        document.querySelectorAll('.tab-content').forEach(pane => {
            observer.observe(pane, { attributes: true, attributeFilter: ['class'] });
        });

        sidebarNav.addEventListener('click', event => {
            if (event.target.closest('.tab-btn')) requestAnimationFrame(syncActiveItem);
        });

        syncActiveItem();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initMobileBottomNavigation, { once: true });
    } else {
        initMobileBottomNavigation();
    }
})();
