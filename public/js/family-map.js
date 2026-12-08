/* Bản đồ ba lớp — Leaflet / OpenStreetMap */
(function () {
    'use strict';
    const API = '/api/map';
    const layerNames = { people: 'Thành viên', grave: 'Mộ phần', heritage: 'Di sản' };
    const layerColors = { people: '#2563eb', grave: '#16a34a', heritage: '#d97706' };
    let map = null;
    let markerLayer = null;
    let active = { people: true, grave: true, heritage: true };
    let data = { people: [], grave: [], heritage: [] };
    let editing = null;
    let selectedMember = null;

    const $ = id => document.getElementById(id);
    const token = () => localStorage.getItem('token') || '';
    const escapeHtml = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;', "'":'&#39;' }[c]));
    const hasPoint = item => Number.isFinite(Number(item.latitude)) && Number.isFinite(Number(item.longitude)) && item.latitude !== null && item.longitude !== null;
    const fmt = item => [item.address, item.ward, item.province].filter(Boolean).join(' · ');
    async function request(path, options = {}) {
        const response = await fetch(API + path, {
            ...options,
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token(), ...(options.headers || {}) }
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.message || 'Không thể thực hiện yêu cầu.');
        return payload;
    }
    function ensureMap() {
        if (map) { map.invalidateSize(); return; }
        map = L.map('family-map-canvas', { scrollWheelZoom: true }).setView([16.2, 106.2], 5);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19, attribution: '&copy; OpenStreetMap contributors'
        }).addTo(map);
        markerLayer = L.layerGroup().addTo(map);
        map.on('click', event => {
            const lat = event.latlng.lat.toFixed(6);
            const lng = event.latlng.lng.toFixed(6);
            if (selectedMember) {
                $('map-member-latitude').value = lat;
                $('map-member-longitude').value = lng;
                $('map-member-coordinate-hint').textContent = 'Đã chọn tọa độ cho ' + selectedMember.full_name + ': ' + lat + ', ' + lng;
            } else if (!$('map-editor').hidden) {
                $('map-latitude').value = lat;
                $('map-longitude').value = lng;
                $('map-coordinate-hint').textContent = 'Đã chọn vị trí trên bản đồ: ' + lat + ', ' + lng;
            }
        });
    }
    function setTabVisible() {
        const tab = $('family-map-tab');
        if (tab && tab.classList.contains('active')) {
            ensureMap();
            setTimeout(() => map.invalidateSize(), 80);
        }
    }
    function renderMarkers() {
        if (!map) return;
        markerLayer.clearLayers();
        const all = [
            ...(active.people ? data.people : []).map(x => ({ ...x, layer: 'people', label: x.full_name, subtitle: x.address || 'Vị trí thành viên' })),
            ...(active.grave ? data.grave : []).map(x => ({ ...x, layer: 'grave', label: x.title, subtitle: x.category || 'Mộ phần' })),
            ...(active.heritage ? data.heritage : []).map(x => ({ ...x, layer: 'heritage', label: x.title, subtitle: x.category || 'Di sản' }))
        ];
        all.filter(hasPoint).forEach(item => {
            const color = layerColors[item.layer];
            const icon = L.divIcon({
                className: 'family-map-pin-wrap',
                html: '<span class="family-map-pin" style="--pin-color:' + color + '"><i class="bi ' + (item.layer === 'people' ? 'bi-person-fill' : item.layer === 'grave' ? 'bi-flower1' : 'bi-bank') + '"></i></span>',
                iconSize: [30, 38], iconAnchor: [15, 36]
            });
            const marker = L.marker([Number(item.latitude), Number(item.longitude)], { icon }).addTo(markerLayer);
            marker.bindPopup('<div class="family-map-popup"><strong>' + escapeHtml(item.label) + '</strong><span>' +
                escapeHtml(layerNames[item.layer]) + ' · ' + escapeHtml(item.subtitle) + '</span>' +
                '<small>' + escapeHtml(fmt(item)) + '</small>' +
                (item.description ? '<p>' + escapeHtml(item.description) + '</p>' : '') +
                (item.layer === 'people' ? '<button type="button" class="map-edit-location" data-member-id="' + escapeHtml(item.id) + '">Sửa tọa độ thành viên</button>' : '<button type="button" class="map-edit-feature" data-feature-id="' + escapeHtml(item._id) + '">Sửa địa điểm</button>') +
                '</div>');
            marker.on('popupopen', event => {
                const root = event.popup.getElement();
                const btn = root?.querySelector('.map-edit-location, .map-edit-feature');
                if (btn) btn.addEventListener('click', () => {
                    if (item.layer === 'people') selectMemberForGps(item);
                    else openEditor(item);
                });
            });
        });
        const count = all.length;
        const located = all.filter(hasPoint).length;
        $('map-summary').textContent = located + '/' + count + ' mục đã có tọa độ chính xác';
        $('map-missing-summary').textContent = (count - located) + ' mục chưa có tọa độ; bản đồ không tự suy đoán vị trí.';
        const pins = markerLayer.getLayers();
        if (pins.length && !window.__familyMapFirstFit) {
            map.fitBounds(L.featureGroup(pins).getBounds().pad(0.12), { maxZoom: 13 });
            window.__familyMapFirstFit = true;
        }
    }
    function renderList() {
        const root = $('map-location-list');
        if (!root) return;
        const all = [
            ...(active.people ? data.people : []).map(x => ({ ...x, layer: 'people', title: x.full_name })),
            ...(active.grave ? data.grave : []).map(x => ({ ...x, layer: 'grave', title: x.title })),
            ...(active.heritage ? data.heritage : []).map(x => ({ ...x, layer: 'heritage', title: x.title }))
        ];
        root.innerHTML = all.map(item => '<button type="button" class="map-list-item" data-layer="' + item.layer + '" data-id="' + escapeHtml(item._id || item.id) + '">' +
            '<span class="map-list-dot" style="--pin-color:' + layerColors[item.layer] + '"></span><span><strong>' + escapeHtml(item.title) + '</strong><small>' +
            escapeHtml(fmt(item) || 'Chưa khai báo địa chỉ') + '</small></span><em>' + (hasPoint(item) ? 'Đã định vị' : 'Chưa có GPS') + '</em></button>').join('') || '<p class="map-empty">Chưa có dữ liệu cho lớp đang chọn.</p>';
        root.querySelectorAll('.map-list-item').forEach(btn => btn.addEventListener('click', () => {
            const item = all.find(x => String(x._id || x.id) === btn.dataset.id && x.layer === btn.dataset.layer);
            if (!item) return;
            if (hasPoint(item)) map.setView([Number(item.latitude), Number(item.longitude)], 16, { animate: true });
            if (item.layer === 'people') selectMemberForGps(item);
            else openEditor(item, true);
        }));
    }
    function openEditor(item = null, readonly = false) {
        editing = item && item.layer !== 'people' ? item : null;
        $('map-form').reset();
        $('map-form-title').textContent = editing ? 'Cập nhật địa điểm' : 'Thêm địa điểm';
        $('map-layer').value = editing?.layer || $('map-create-layer').value || 'grave';
        $('map-title').value = editing?.title || '';
        $('map-category').value = editing?.category || '';
        $('map-description').value = editing?.description || '';
        $('map-address').value = editing?.address || '';
        $('map-ward').value = editing?.ward || '';
        $('map-province').value = editing?.province || '';
        $('map-latitude').value = editing?.latitude ?? '';
        $('map-longitude').value = editing?.longitude ?? '';
        $('map-save').hidden = !!readonly;
        $('map-delete').hidden = !editing || !!readonly;
        $('map-editor').hidden = false;
        $('map-editor').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    function closeEditor() { $('map-editor').hidden = true; editing = null; }

    function ensureMemberGpsTools() {
        if ($('map-member-tools')) return;
        const stats = document.querySelector('.family-map-stats');
        if (!stats) return;
        const section = document.createElement('section');
        section.id = 'map-member-tools';
        section.className = 'family-map-member-tools';
        section.innerHTML = '<h3>Bổ sung GPS cho thành viên</h3>' +
            '<p>Tìm thành viên, chọn vị trí trên bản đồ hoặc nhập tọa độ lấy từ Google Maps. Chỉ lưu khi bạn xác nhận.</p>' +
            '<div class="family-map-member-search"><input id="map-member-search" type="search" placeholder="Nhập tên hoặc mã ID thành viên..." autocomplete="off" aria-label="Tìm thành viên để bổ sung GPS"><div id="map-member-results" class="family-map-member-results" hidden></div></div>' +
            '<div id="map-member-editor" class="family-map-member-editor" hidden>' +
            '<div class="family-map-selected-member"><strong id="map-member-name"></strong><span id="map-member-id"></span></div>' +
            '<div class="family-map-form-grid"><label>Vĩ độ (Latitude)<input id="map-member-latitude" type="number" step="any" min="-90" max="90" placeholder="Ví dụ: 16.0678"></label><label>Kinh độ (Longitude)<input id="map-member-longitude" type="number" step="any" min="-180" max="180" placeholder="Ví dụ: 108.2208"></label></div>' +
            '<p id="map-member-coordinate-hint">Bấm lên bản đồ để chọn tọa độ hoặc nhập thủ công.</p>' +
            '<div class="family-map-actions"><button type="button" id="map-member-use-device">Lấy GPS thiết bị hiện tại</button><button type="button" id="map-member-open-google">Mở Google Maps</button><button type="button" id="map-member-clear" hidden>Xóa tọa độ</button><button type="button" id="map-member-cancel">Bỏ chọn</button><button type="button" id="map-member-save" class="primary">Lưu tọa độ</button></div></div>';
        stats.insertAdjacentElement('afterend', section);
        const style = document.createElement('style');
        style.id = 'family-map-member-tools-style';
        style.textContent = '.family-map-member-tools{margin:18px 0;padding:16px;border:1px solid var(--app-border,#334155);border-radius:14px;background:var(--app-panel,#172033)}.family-map-member-tools h3{margin:0 0 6px;color:var(--app-text,#e5e7eb)}.family-map-member-tools>p,.family-map-member-editor>p{margin:0 0 12px;color:var(--app-muted,#94a3b8);font-size:13px}.family-map-member-search{position:relative;max-width:560px}.family-map-member-search>input{width:100%;min-height:42px;padding:9px 12px;border:1px solid var(--app-border,#475569);border-radius:9px;background:var(--app-surface,#0f172a);color:var(--app-text,#e5e7eb)}.family-map-member-results{position:absolute;z-index:1200;top:calc(100% + 4px);left:0;right:0;max-height:280px;overflow:auto;border:1px solid var(--app-border,#475569);border-radius:10px;background:var(--app-panel,#1e293b);box-shadow:0 12px 30px #0004}.family-map-member-results[hidden],.family-map-member-editor[hidden]{display:none!important}.family-map-member-results button{display:flex;width:100%;flex-direction:column;gap:3px;padding:10px 12px;text-align:left;border:0;border-bottom:1px solid var(--app-border,#334155);background:transparent;color:var(--app-text,#e5e7eb);cursor:pointer}.family-map-member-results button:hover{background:var(--app-hover,#334155)}.family-map-member-results small,.family-map-selected-member span{color:var(--app-muted,#94a3b8);font-size:12px}.family-map-member-editor{margin-top:14px;padding:14px;border:1px solid var(--app-border,#475569);border-radius:10px}.family-map-selected-member{display:flex;justify-content:space-between;gap:12px;align-items:center;margin-bottom:12px}.family-map-member-editor .family-map-form-grid{max-width:700px}@media(max-width:640px){.family-map-selected-member{align-items:flex-start;flex-direction:column;gap:3px}.family-map-member-editor .family-map-actions{flex-wrap:wrap}}';
        document.head.appendChild(style);
    }
    function renderMemberSearchResults() {
        const root = $('map-member-results');
        const query = $('map-member-search').value.trim().toLocaleLowerCase('vi');
        if (!query) { root.hidden = true; root.innerHTML = ''; return; }
        const matches = data.people.filter(member =>
            String(member.full_name || '').toLocaleLowerCase('vi').includes(query) ||
            String(member.id || '').toLocaleLowerCase('vi').includes(query)
        ).slice(0, 30);
        root.innerHTML = matches.map(member =>
            '<button type="button" data-map-member-id="' + escapeHtml(member.id) + '"><strong>' +
            escapeHtml(member.full_name) + '</strong><small>ID: ' + escapeHtml(member.id) +
            (hasPoint(member) ? ' · Đã có GPS' : ' · Chưa có GPS') + '</small></button>'
        ).join('') || '<p class="map-empty">Không tìm thấy thành viên phù hợp.</p>';
        root.hidden = false;
    }
    function selectMemberForGps(member) {
        selectedMember = member;
        $('map-member-search').value = member.full_name + ' (ID: ' + member.id + ')';
        $('map-member-results').hidden = true;
        $('map-member-editor').hidden = false;
        $('map-member-name').textContent = member.full_name;
        $('map-member-id').textContent = 'ID: ' + member.id;
        $('map-member-latitude').value = hasPoint(member) ? member.latitude : '';
        $('map-member-longitude').value = hasPoint(member) ? member.longitude : '';
        $('map-member-clear').hidden = !hasPoint(member);
        $('map-member-coordinate-hint').textContent = hasPoint(member)
            ? 'Đã có tọa độ. Bấm vị trí mới trên bản đồ hoặc nhập tọa độ để thay đổi.'
            : 'Chưa có GPS. Bấm vào vị trí cần đánh dấu trên bản đồ hoặc nhập tọa độ thủ công.';
        $('map-member-editor').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        if (hasPoint(member)) map.setView([Number(member.latitude), Number(member.longitude)], 16, { animate: true });
    }
    function clearMemberSelection() {
        selectedMember = null;
        $('map-member-search').value = '';
        $('map-member-editor').hidden = true;
        $('map-member-results').hidden = true;
    }
    async function saveMemberCoordinates() {
        if (!selectedMember) return;
        const latitude = $('map-member-latitude').value.trim();
        const longitude = $('map-member-longitude').value.trim();
        if (!latitude || !longitude || !Number.isFinite(Number(latitude)) || !Number.isFinite(Number(longitude)) ||
            Number(latitude) < -90 || Number(latitude) > 90 || Number(longitude) < -180 || Number(longitude) > 180) {
            return window.showToast?.('Vui lòng nhập đủ vĩ độ (-90 đến 90) và kinh độ (-180 đến 180).', 'warning');
        }
        try {
            const id = String(selectedMember.id);
            await request('/members/' + encodeURIComponent(id) + '/location', {
                method: 'POST', body: JSON.stringify({ latitude: Number(latitude), longitude: Number(longitude) })
            });
            await load();
            const updated = data.people.find(item => String(item.id) === id);
            if (updated) selectMemberForGps(updated);
            window.showToast?.('Đã lưu tọa độ GPS cho thành viên.', 'success');
        } catch (error) { window.showToast?.(error.message, 'error'); }
    }
    async function clearMemberCoordinates() {
        if (!selectedMember || !confirm('Xóa tọa độ GPS của thành viên này?')) return;
        try {
            const id = String(selectedMember.id);
            await request('/members/' + encodeURIComponent(id) + '/location', { method: 'DELETE' });
            await load();
            const updated = data.people.find(item => String(item.id) === id);
            if (updated) selectMemberForGps(updated);
            window.showToast?.('Đã xóa tọa độ GPS.', 'success');
        } catch (error) { window.showToast?.(error.message, 'error'); }
    }

    function bindEvents() {
        ensureMemberGpsTools();
        $('map-member-search').addEventListener('input', renderMemberSearchResults);
        $('map-member-results').addEventListener('click', event => {
            const button = event.target.closest('[data-map-member-id]');
            if (!button) return;
            const member = data.people.find(item => String(item.id) === button.dataset.mapMemberId);
            if (member) selectMemberForGps(member);
            $('map-member-results').hidden = true;
        });
        $('map-member-cancel').addEventListener('click', clearMemberSelection);
        $('map-member-save').addEventListener('click', saveMemberCoordinates);
        $('map-member-clear').addEventListener('click', clearMemberCoordinates);
        $('map-member-open-google').addEventListener('click', () => {
            const lat = $('map-member-latitude').value, lng = $('map-member-longitude').value;
            if (!lat || !lng) return window.showToast?.('Chưa có tọa độ để mở Google Maps.', 'warning');
            window.open('https://www.google.com/maps?q=' + encodeURIComponent(lat + ',' + lng), '_blank', 'noopener');
        });
        $('map-member-use-device').addEventListener('click', () => {
            if (!selectedMember) return;
            if (!navigator.geolocation) return window.showToast?.('Thiết bị không hỗ trợ định vị.', 'warning');
            navigator.geolocation.getCurrentPosition(position => {
                $('map-member-latitude').value = position.coords.latitude.toFixed(6);
                $('map-member-longitude').value = position.coords.longitude.toFixed(6);
                $('map-member-coordinate-hint').textContent = 'GPS thiết bị hiện tại. Chỉ lưu nếu đây đúng là vị trí cần ghi cho thành viên.';
                ensureMap(); map.setView([position.coords.latitude, position.coords.longitude], 16);
            }, error => window.showToast?.('Không lấy được GPS: ' + error.message, 'error'), { enableHighAccuracy: true, timeout: 15000 });
        });
        document.querySelectorAll('[data-map-layer]').forEach(button => button.addEventListener('change', () => {
            active[button.value] = button.checked;
            renderMarkers(); renderList();
        }));
        $('map-create-layer').addEventListener('change', () => {});
        $('map-add-feature').addEventListener('click', () => openEditor());
        $('map-cancel').addEventListener('click', closeEditor);
        $('map-form').addEventListener('submit', async event => {
            event.preventDefault();
            const payload = {
                layer: $('map-layer').value, title: $('map-title').value, category: $('map-category').value,
                description: $('map-description').value, address: $('map-address').value,
                ward: $('map-ward').value, province: $('map-province').value,
                latitude: $('map-latitude').value || null, longitude: $('map-longitude').value || null
            };
            try {
                await request(editing ? '/features/' + editing._id : '/features', { method: editing ? 'PUT' : 'POST', body: JSON.stringify(payload) });
                await load(); closeEditor(); window.showToast?.('Đã lưu địa điểm bản đồ.', 'success');
            } catch (error) { window.showToast?.(error.message, 'error'); }
        });
        $('map-delete').addEventListener('click', async () => {
            if (!editing || !confirm('Xóa địa điểm này khỏi bản đồ?')) return;
            try {
                await request('/features/' + editing._id, { method: 'DELETE' });
                await load(); closeEditor(); window.showToast?.('Đã xóa địa điểm.', 'success');
            } catch (error) { window.showToast?.(error.message, 'error'); }
        });
        $('map-locate-me').addEventListener('click', () => {
            if (!navigator.geolocation) return window.showToast?.('Thiết bị không hỗ trợ định vị.', 'warning');
            navigator.geolocation.getCurrentPosition(position => {
                const lat = position.coords.latitude.toFixed(6), lng = position.coords.longitude.toFixed(6);
                $('map-latitude').value = lat; $('map-longitude').value = lng;
                ensureMap(); map.setView([Number(lat), Number(lng)], 16);
                $('map-coordinate-hint').textContent = 'Vị trí thiết bị hiện tại. Kiểm tra trước khi lưu.';
            }, error => window.showToast?.('Không lấy được vị trí: ' + error.message, 'error'), { enableHighAccuracy: true, timeout: 12000 });
        });
        $('map-refresh').addEventListener('click', load);

    }
    function openEditorForItem(item) { openEditor(item, false); }
    async function load() {
        try {
            const [features, members] = await Promise.all([request('/features'), request('/members')]);
            data.grave = features.features.filter(x => x.layer === 'grave');
            data.heritage = features.features.filter(x => x.layer === 'heritage');
            data.people = members.members;
            renderMarkers(); renderList();
        } catch (error) {
            $('map-summary').textContent = error.message;
            window.showToast?.(error.message, 'error');
        }
    }
    document.addEventListener('DOMContentLoaded', () => {
        bindEvents();
        const sidebarButton = document.querySelector('[data-target="#family-map-tab"]');
        sidebarButton?.addEventListener('click', () => setTimeout(setTabVisible, 100));
        if (location.hash === '#family-map-tab') setTimeout(setTabVisible, 200);
    });
    window.openFamilyMap = () => { setTabVisible(); load(); };
    // Exposed only for editor button handlers; no implicit map mutations.
    window.openMapFeatureEditor = openEditorForItem;
    window.addEventListener('resize', () => map?.invalidateSize());
})();
