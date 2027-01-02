// Endpoint đồng bộ thành viên với giaphatree (và đầu mối cấu hình khác).
// POST /api/member-sync       — nhận upsert/delete/full, hoặc pull dữ liệu về
// POST /api/member-sync/full  — admin bấm đồng bộ toàn bộ hai chiều
const express = require('express');
const Member = require('../models/Member');
const MemberTombstone = require('../models/MemberTombstone');
const {
    applySyncPayload,
    buildPullResponse,
    createMongoSyncStore,
    fullSyncWithPeers,
    isValidSyncSecret,
    syncInstanceId
} = require('../utils/member-sync');

function createMemberSyncRouter({ auth, adminOnly }) {
    const router = express.Router();
    const store = createMongoSyncStore(Member, MemberTombstone);

    router.post('/member-sync', async (req, res) => {
        if (!process.env.IMAGE_SYNC_SECRET) {
            return res.status(501).json({ ok: false, message: 'Chưa đặt IMAGE_SYNC_SECRET' });
        }
        if (!isValidSyncSecret(req)) {
            return res.status(401).json({ ok: false, message: 'Sai khóa đồng bộ' });
        }
        try {
            // Sự kiện do chính đầu mối này phát ra quay lại: bỏ qua.
            // (Render/Vercel cùng MongoDB nên không đặt peer lẫn nhau;
            // chống trùng chính vẫn là sync_event_id + LWW khi áp dụng.)
            if (process.env.SYNC_INSTANCE_ID
                && req.body?.source === 'family-app'
                && req.body?.origin === syncInstanceId()) {
                return res.json({ ok: true, skipped: 'self-origin' });
            }
            if (req.body?.mode === 'pull') {
                return res.json(await buildPullResponse(store));
            }
            const result = await applySyncPayload(req.body, store);
            console.log(
                `Đồng bộ nhận từ ${result.origin} (${result.mode}): `
                + `áp dụng ${result.counts.applied}, tạo ${result.counts.created}, `
                + `sửa ${result.counts.updated}, xóa ${result.counts.deleted}, `
                + `bỏ qua cũ/xung đột ${result.counts.conflict}, `
                + `trùng sự kiện ${result.counts.idempotent}, `
                + `từ chối ${result.counts.rejected}`
            );
            // Counts để cả ở cấp ngoài lẫn trong counts cho hai phía dễ đọc.
            return res.json({ ...result, ...result.counts });
        } catch (error) {
            if (error.status === 400) {
                return res.status(400).json({
                    ok: false,
                    message: error.message,
                    errors: error.validationErrors || []
                });
            }
            console.error('Lỗi nhận đồng bộ thành viên:', error);
            return res.status(500).json({ ok: false, message: 'Không thể áp dụng đồng bộ.' });
        }
    });

    router.post('/member-sync/full', auth, adminOnly, async (req, res) => {
        try {
            const report = await fullSyncWithPeers(store);
            if (!report.configured) {
                return res.status(501).json({ ok: false, message: report.error, ...report });
            }
            const anyOk = report.peers.some(peer => peer.pull.ok || peer.push.ok);
            return res.status(anyOk ? 200 : 502).json(report);
        } catch (error) {
            console.error('Lỗi đồng bộ toàn bộ với giaphatree:', error);
            return res.status(500).json({
                ok: false,
                message: 'Không thể đồng bộ toàn bộ: ' + error.message
            });
        }
    });

    return router;
}

module.exports = { createMemberSyncRouter };
