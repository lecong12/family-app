/* Gia Phả Họ Lê Công - PWA Service Worker
 * Chỉ lưu cache tài nguyên giao diện tĩnh; không cache HTML, API,
 * phiên đăng nhập, hồ sơ thành viên, ảnh cá nhân hoặc dữ liệu gia phả.
 */
const CACHE_PREFIX = 'family-le-cong-static-';
const CACHE_NAME = CACHE_PREFIX + 'v2';
const STATIC_ASSET_PATTERN = /\.(?:css|js|mjs|woff2?|ttf|otf)$/i;

self.addEventListener('install', event => {
    // Kích hoạt worker mới; không thay đổi dữ liệu hay luồng chạy của website.
    event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', event => {
    event.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(
            keys
                .filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
                .map(key => caches.delete(key))
        );
        await self.clients.claim();
    })());
});

self.addEventListener('fetch', event => {
    const request = event.request;
    if (request.method !== 'GET') return;

    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;

    // Tuyệt đối không can thiệp API, trang HTML hoặc tệp có thể chứa dữ liệu riêng tư.
    if (url.pathname.startsWith('/api/') ||
        url.pathname === '/api' ||
        url.pathname.endsWith('.html') ||
        url.pathname === '/' ||
        !STATIC_ASSET_PATTERN.test(url.pathname)) {
        return;
    }

    // Network-first: website luôn lấy bản mới từ máy chủ khi có mạng.
    // Cache chỉ là phương án dự phòng cho CSS/JS/font khi ngoại tuyến.
    event.respondWith((async () => {
        const cache = await caches.open(CACHE_NAME);
        try {
            const response = await fetch(request);
            const cacheControl = response.headers.get('Cache-Control') || '';
            if (response.ok && response.type === 'basic' && !/no-store/i.test(cacheControl)) {
                await cache.put(request, response.clone());
            }
            return response;
        } catch (error) {
            const cached = await cache.match(request);
            if (cached) return cached;
            throw error;
        }
    })());
});
