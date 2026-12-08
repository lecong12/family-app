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
            $('map-latitude').value = lat;
            $('map-longitude').value = lng;
            $('map-coordinate-hint').textContent = 'Đã chọn vị trí trên bản đồ: ' + lat + ', ' + lng;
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
                (item.layer === 'people' ? '<button type="button" class="map-edit-location" data-member-id="' + escapeHtml(item.id) + '">Cập nhật tọa độ</button>' : '<button type="button" class="map-edit-feature" data-feature-id="' + escapeHtml(item._id) + '">Sửa địa điểm</button>') +
                '</div>');
            marker.on('popupopen', event => {
                const root = event.popup.getElement();
                const btn = root?.querySelector('.map-edit-location, .map-edit-feature');
                if (btn) btn.addEventListener('click', () => openEditor(item));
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
            if (item.layer !== 'people') openEditor(item, true);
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
    function bindEvents() {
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
        document.addEventListener('click', event => {
            const target = event.target.closest('.map-edit-location');
            if (!target) return;
            const member = data.people.find(x => String(x.id) === target.dataset.memberId);
            if (!member || !navigator.geolocation) return window.showToast?.('Không thể định vị thiết bị.', 'warning');
            navigator.geolocation.getCurrentPosition(async position => {
                try {
                    await request('/members/' + encodeURIComponent(member.id) + '/location', {
                        method: 'POST', body: JSON.stringify({ latitude: position.coords.latitude, longitude: position.coords.longitude })
                    });
                    await load(); window.showToast?.('Đã cập nhật tọa độ thành viên.', 'success');
                } catch (error) { window.showToast?.(error.message, 'error'); }
            }, error => window.showToast?.('Không lấy được vị trí: ' + error.message, 'error'));
        });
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
