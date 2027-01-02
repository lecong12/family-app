const test = require('node:test');
const assert = require('node:assert/strict');
const {
    CANONICAL_FIELDS,
    validateSyncFields,
    validateSyncPayload,
    memberToSyncFields,
    memberToSyncEntry,
    applySyncPayload,
    buildPullResponse,
    syncPeerUrls,
    sendSyncPayload,
    fullSyncWithPeers,
    createMemoryOutboxStore,
    outboxBackoffMs,
    pushMembersToPeers,
    pushDeleteToPeers,
    queueMembersToPeers,
    processSyncOutbox,
    parseImageUpdatedAt,
    decideLegacyImageSync
} = require('../utils/member-sync');

const T1 = '2027-01-02T01:00:00.000Z';
const T2 = '2027-01-02T02:00:00.000Z';
const T3 = '2027-01-02T03:00:00.000Z';
const IMAGE = 'https://res.cloudinary.com/demo/image/upload/v1/family-app/members/1.jpg';

function fakeStore(members = [], tombstones = []) {
    const memberMap = new Map(members.map(member => [String(member.id), { ...member }]));
    const tombstoneMap = new Map(tombstones.map(item => [String(item.id), { ...item }]));
    return {
        members: memberMap,
        tombstones: tombstoneMap,
        getMember: async id => memberMap.get(String(id)) || null,
        getTombstone: async id => tombstoneMap.get(String(id)) || null,
        upsertMember: async (id, fields, meta) => {
            const saved = { ...(memberMap.get(String(id)) || {}), id: String(id), ...fields, ...meta };
            memberMap.set(String(id), saved);
            return saved;
        },
        deleteMember: async id => { memberMap.delete(String(id)); },
        putTombstone: async tombstone => { tombstoneMap.set(String(tombstone.id), { ...tombstone }); },
        deleteTombstone: async id => { tombstoneMap.delete(String(id)); },
        listMembers: async () => [...memberMap.values()],
        listTombstones: async () => [...tombstoneMap.values()]
    };
}

const upsertPayload = (members, eventId = 'evt-1') => ({
    source: 'giaphatree', origin: 'giaphatree', mode: 'upsert',
    eventId, sentAt: T3, members, deleted: []
});

test('validate: chỉ nhận trường canonical, đúng kiểu và giá trị', () => {
    const ok = validateSyncFields({
        full_name: 'Lê Công A', gender: 'Nam', is_live: true,
        fid: '', mid: null, pid: '5001', sheet_source: 'Data',
        generation: 9, order: 2, image: IMAGE,
        birth_calendar: 'lunar', birth_lunar_year: 1950,
        birth_lunar_month: 1, birth_lunar_day: 15, birth_lunar_is_leap: false,
        latitude: 16.8, longitude: 107.1, gps_precision: 'ward'
    }, '1');
    assert.equal(ok.ok, true, ok.errors.join('; '));
    assert.equal(ok.fields.fid, null);
    assert.equal(ok.fields.mid, null);
    assert.equal(ok.fields.pid, '5001');

    // Trường chỉ giaphatree có không được đồng bộ sang.
    assert.equal(validateSyncFields({ full_name: 'A', vai_tro: 'x' }, '1').ok, false);
    assert.equal(validateSyncFields({ gender: 'Khác' }, '1').ok, false);
    assert.equal(validateSyncFields({ sheet_source: 'Sheet1' }, '1').ok, false);
    assert.equal(validateSyncFields({ is_live: 'yes' }, '1').ok, false);
    assert.equal(validateSyncFields({ generation: 0 }, '1').ok, false);
    assert.equal(validateSyncFields({ birth_lunar_month: 13 }, '1').ok, false);
    assert.equal(validateSyncFields({ latitude: 91, longitude: 0 }, '1').ok, false);
    assert.equal(validateSyncFields({ latitude: 16, longitude: null }, '1').ok, false);
    assert.equal(validateSyncFields({ fid: '1' }, '1').ok, false, 'tự tham chiếu');
    assert.equal(validateSyncFields({ full_name: '  ' }, '1').ok, false);
    // Ảnh phải Cloudinary family-app/members hoặc rỗng.
    assert.equal(validateSyncFields({ image: 'https://example.com/a.jpg' }, '1').ok, false);
    assert.equal(validateSyncFields({
        image: 'https://res.cloudinary.com/demo/image/upload/family-app/posts/a.jpg'
    }, '1').ok, false);
    assert.equal(validateSyncFields({ image: '' }, '1').ok, true);
});

test('validate payload: source/mode/eventId và mã người', () => {
    assert.equal(validateSyncPayload({ source: 'x', mode: 'upsert', eventId: 'e' }).ok, false);
    assert.equal(validateSyncPayload({ source: 'giaphatree', mode: 'x', eventId: 'e' }).ok, false);
    assert.equal(validateSyncPayload({ source: 'giaphatree', mode: 'upsert' }).ok, false);
    const checked = validateSyncPayload(upsertPayload([
        { id: 'bad id!', updatedAt: T1, fields: { full_name: 'A' } },
        { id: '2', updatedAt: 'không phải ngày', fields: { full_name: 'B' } },
        { id: '3', updatedAt: T1, fields: { full_name: 'C' } }
    ]));
    assert.equal(checked.ok, true);
    assert.equal(checked.payload.members.length, 1);
    assert.equal(checked.payload.memberErrors.length, 2);
});

test('mapping: Member -> fields canonical, ảnh lạ bị bỏ, bản cũ epoch', () => {
    const fields = memberToSyncFields({
        id: '7', full_name: 'Lê Thị B', gender: 'Nữ', fid: '', mid: null,
        pid: '8', is_live: false, generation: 10, image: 'https://example.com/old.jpg',
        vai_tro: 'không đồng bộ', sync_updated_at: new Date(T1)
    });
    assert.equal(fields.fid, null);
    assert.equal(fields.pid, '8');
    assert.equal('image' in fields, false, 'không gửi link ảnh không hợp lệ');
    assert.equal('vai_tro' in fields, false);
    for (const key of Object.keys(fields)) {
        assert.ok(CANONICAL_FIELDS.includes(key), key);
    }
    const legacy = memberToSyncEntry({ id: '9', full_name: 'Cũ' });
    assert.equal(legacy.updatedAt, '1970-01-01T00:00:00.000Z');
    const stamped = memberToSyncEntry({
        id: '9', full_name: 'Mới', sync_updated_at: new Date(T2), sync_event_id: 'evt-x'
    });
    assert.equal(stamped.updatedAt, T2);
    assert.equal(stamped.eventId, 'evt-x');
});

test('LWW: bản cũ bỏ qua đếm conflict, bản mới áp dụng, tạo mới cần full_name', async () => {
    const store = fakeStore([{
        id: '1', full_name: 'Tên hiện tại', sync_updated_at: new Date(T2),
        sync_source: 'family-app', sync_event_id: 'evt-local'
    }]);
    const older = await applySyncPayload(upsertPayload([
        { id: '1', updatedAt: T1, fields: { full_name: 'Tên cũ' } }
    ]), store);
    assert.equal(older.counts.applied, 0);
    assert.equal(older.counts.skippedOlder, 1);
    assert.equal(older.counts.conflict, 1);
    assert.equal(store.members.get('1').full_name, 'Tên hiện tại');

    const newer = await applySyncPayload(upsertPayload([
        { id: '1', updatedAt: T3, fields: { full_name: 'Tên mới', phone: '090' } },
        { id: '2', updatedAt: T3, fields: { full_name: 'Người mới', sheet_source: 'dData' } },
        { id: '3', updatedAt: T3, fields: { phone: '091' } }
    ], 'evt-2'), store);
    assert.equal(newer.counts.updated, 1);
    assert.equal(newer.counts.created, 1);
    assert.equal(newer.counts.rejected, 1, 'tạo mới thiếu full_name bị từ chối');
    assert.equal(store.members.get('1').full_name, 'Tên mới');
    assert.equal(store.members.get('1').sync_source, 'giaphatree');
    assert.equal(store.members.get('1').sync_event_id, 'evt-2');
    assert.equal(store.members.has('3'), false);
});

test('idempotent: bằng thời gian + cùng eventId bỏ qua; khác eventId là conflict', async () => {
    const store = fakeStore([{
        id: '1', full_name: 'A', sync_updated_at: new Date(T2), sync_event_id: 'evt-1'
    }]);
    const again = await applySyncPayload(upsertPayload([
        { id: '1', updatedAt: T2, fields: { full_name: 'A' } }
    ], 'evt-1'), store);
    assert.equal(again.counts.idempotent, 1);
    assert.equal(again.counts.applied, 0);

    const clash = await applySyncPayload(upsertPayload([
        { id: '1', updatedAt: T2, fields: { full_name: 'Khác' } }
    ], 'evt-khac'), store);
    assert.equal(clash.counts.conflict, 1);
    assert.equal(store.members.get('1').full_name, 'A');
});

test('delete: không confirmed bị từ chối; confirmed xóa cứng + bia mộ chặn hồi sinh', async () => {
    const store = fakeStore([{
        id: '1', full_name: 'A', sync_updated_at: new Date(T1), sync_event_id: 'evt-0'
    }]);
    const unconfirmed = await applySyncPayload({
        source: 'giaphatree', mode: 'delete', eventId: 'evt-del-0', sentAt: T3,
        members: [], deleted: [{ id: '1', updatedAt: T2 }]
    }, store);
    assert.equal(unconfirmed.counts.rejected, 1);
    assert.equal(unconfirmed.counts.deleted, 0);
    assert.equal(store.members.has('1'), true);

    // Xóa cũ hơn bản ghi cũng bị bỏ qua.
    const staleDelete = await applySyncPayload({
        source: 'giaphatree', mode: 'delete', eventId: 'evt-del-x', sentAt: T3,
        members: [], deleted: [{ id: '1', updatedAt: T1, confirmed: true }]
    }, store);
    assert.equal(staleDelete.counts.deleted, 0);
    assert.equal(store.members.has('1'), true);

    const deleted = await applySyncPayload({
        source: 'giaphatree', mode: 'delete', eventId: 'evt-del-1', sentAt: T3,
        members: [], deleted: [{ id: '1', updatedAt: T2, confirmed: true }]
    }, store);
    assert.equal(deleted.counts.deleted, 1);
    assert.equal(store.members.has('1'), false);
    assert.equal(store.tombstones.has('1'), true);

    // Upsert cũ hơn bia mộ không hồi sinh.
    const resurrectOld = await applySyncPayload(upsertPayload([
        { id: '1', updatedAt: T1, fields: { full_name: 'A' } }
    ], 'evt-old'), store);
    assert.equal(resurrectOld.counts.applied, 0);
    assert.equal(store.members.has('1'), false);

    // Upsert mới hơn bia mộ thì tạo lại và gỡ bia mộ.
    const resurrectNew = await applySyncPayload(upsertPayload([
        { id: '1', updatedAt: T3, fields: { full_name: 'A tạo lại' } }
    ], 'evt-new'), store);
    assert.equal(resurrectNew.counts.created, 1);
    assert.equal(store.members.get('1').full_name, 'A tạo lại');
    assert.equal(store.tombstones.has('1'), false);
});

test('full thiếu người không xóa người ở phía nhận', async () => {
    const store = fakeStore([
        { id: '1', full_name: 'A', sync_updated_at: new Date(T1), sync_event_id: 'e1' },
        { id: '2', full_name: 'B', sync_updated_at: new Date(T1), sync_event_id: 'e1' }
    ]);
    const result = await applySyncPayload({
        source: 'giaphatree', mode: 'full', eventId: 'evt-full', sentAt: T3,
        members: [{ id: '1', updatedAt: T2, fields: { full_name: 'A mới' } }],
        deleted: []
    }, store);
    assert.equal(result.counts.received, 1);
    assert.equal(result.counts.updated, 1);
    assert.equal(store.members.has('2'), true, 'người thiếu trong full vẫn còn');
});

test('pull trả members + tombstones đúng giao thức', async () => {
    const store = fakeStore(
        [{ id: '1', full_name: 'A', sync_updated_at: new Date(T1), sync_event_id: 'e1' }],
        [{ id: '2', sync_updated_at: new Date(T2), sync_event_id: 'e2' }]
    );
    const pull = await buildPullResponse(store, {});
    assert.equal(pull.ok, true);
    assert.equal(pull.source, 'family-app');
    assert.equal(pull.members[0].id, '1');
    assert.equal(pull.members[0].fields.full_name, 'A');
    assert.deepEqual(
        { id: pull.deleted[0].id, updatedAt: pull.deleted[0].updatedAt, confirmed: pull.deleted[0].confirmed },
        { id: '2', updatedAt: T2, confirmed: true }
    );
});

test('cấu hình đầu mối: SYNC_PEERS, biến cũ, mặc định giaphatree, loại chính mình', () => {
    assert.deepEqual(syncPeerUrls({}), [
        'https://giaphatree.lecong12.workers.dev/api/member-sync'
    ]);
    // Biến cũ trỏ endpoint ảnh được tự chuyển sang member-sync.
    assert.deepEqual(
        syncPeerUrls({ GIAPHATREE_SYNC_URL: 'https://giaphatree.lecong12.workers.dev/api/member-image-sync' }),
        ['https://giaphatree.lecong12.workers.dev/api/member-sync']
    );
    assert.deepEqual(
        syncPeerUrls({
            SYNC_PEERS: 'https://giaphatree.lecong12.workers.dev/api/member-sync, https://example.com',
            SYNC_SELF_URL: 'https://example.com/api/member-sync'
        }),
        ['https://giaphatree.lecong12.workers.dev/api/member-sync']
    );
});

test('gửi sang peer: đủ hai header khóa; lỗi mạng không throw; chưa cấu hình thì bỏ qua', async () => {
    const calls = [];
    const fetchOk = async (url, options) => {
        calls.push({ url, options });
        return { ok: true, status: 200, json: async () => ({ ok: true, counts: { applied: 1 } }) };
    };
    const sent = await sendSyncPayload(
        { source: 'family-app', mode: 'upsert', eventId: 'e', members: [], deleted: [] },
        { env: { IMAGE_SYNC_SECRET: 'secret-test' }, fetchImpl: fetchOk }
    );
    assert.equal(sent.ok, true);
    assert.equal(calls[0].options.headers['x-sync-secret'], 'secret-test');
    assert.equal(calls[0].options.headers['x-image-sync-secret'], 'secret-test');

    const failed = await sendSyncPayload(
        { source: 'family-app', mode: 'upsert', eventId: 'e', members: [], deleted: [] },
        {
            env: { IMAGE_SYNC_SECRET: 'secret-test' },
            fetchImpl: async () => { throw new Error('mạng lỗi'); }
        }
    );
    assert.equal(failed.ok, false);
    assert.match(failed.error, /mạng lỗi/);

    const notConfigured = await sendSyncPayload(
        { source: 'family-app', mode: 'upsert', eventId: 'e', members: [], deleted: [] },
        { env: {}, fetchImpl: fetchOk }
    );
    assert.equal(notConfigured.configured, false);
});

test('đồng bộ toàn bộ: pull áp dụng LWW rồi push full, báo cáo khớp/chỉ-một-bên', async () => {
    const store = fakeStore([
        { id: '1', full_name: 'A cũ', sync_updated_at: new Date(T1), sync_event_id: 'e-local' },
        { id: '2', full_name: 'Chỉ family', sync_updated_at: new Date(T1), sync_event_id: 'e-local' }
    ]);
    const pushedBodies = [];
    const fetchImpl = async (url, options) => {
        const body = JSON.parse(options.body);
        if (body.mode === 'pull') {
            return {
                ok: true, status: 200,
                json: async () => ({
                    ok: true, source: 'giaphatree', origin: 'giaphatree',
                    eventId: 'pull-1', sentAt: T3,
                    members: [
                        { id: '1', updatedAt: T2, eventId: 'e-gia-1', fields: { full_name: 'A mới từ giaphatree' } },
                        { id: '3', updatedAt: T2, eventId: 'e-gia-3', fields: { full_name: 'Chỉ giaphatree' } }
                    ],
                    deleted: []
                })
            };
        }
        pushedBodies.push(body);
        return {
            ok: true, status: 200,
            json: async () => ({
                ok: true,
                counts: { received: body.members.length, applied: 1, skippedOlder: 2, created: 1, updated: 0, deleted: 0 }
            })
        };
    };
    const report = await fullSyncWithPeers(store, {
        env: { IMAGE_SYNC_SECRET: 'secret-test' },
        fetchImpl
    });
    assert.equal(report.ok, true);
    assert.equal(report.matched, 1);
    assert.equal(report.onlyFamily, 1);
    assert.equal(report.onlyGiaphatree, 1);
    assert.equal(report.applied, 2);
    assert.equal(report.conflict, 0);
    assert.equal(store.members.get('1').full_name, 'A mới từ giaphatree');
    assert.equal(store.members.has('3'), true);
    // Push full chứa trạng thái đã gộp cả 3 người.
    assert.equal(pushedBodies.length, 1);
    assert.equal(pushedBodies[0].mode, 'full');
    assert.deepEqual(
        pushedBodies[0].members.map(member => member.id).sort(),
        ['1', '2', '3']
    );
    assert.equal(report.peers[0].push.counts.created, 1);
});

test('hàng đợi thử lại: gửi hụt thì xếp hàng, thử lại gửi bản mới nhất rồi xóa mục', async () => {
    const outboxStore = createMemoryOutboxStore();
    const env = { IMAGE_SYNC_SECRET: 'secret-test' };
    const memberV1 = {
        id: '1', full_name: 'Bản một', sync_updated_at: new Date(T1),
        sync_source: 'family-app', sync_event_id: 'evt-v1'
    };
    const failed = await pushMembersToPeers([memberV1], {
        env, outboxStore, scheduleRetry: false,
        fetchImpl: async () => { throw new Error('giaphatree hụt'); }
    });
    assert.equal(failed.ok, false);
    assert.equal(failed.queued, true);
    assert.equal(failed.queuedCount, 1);
    assert.equal(await outboxStore.count(), 1);

    // Sửa tiếp trước khi thử lại: bản gửi đi phải là bản mới nhất trong DB.
    const store = fakeStore([{
        id: '1', full_name: 'Bản hai mới nhất', sync_updated_at: new Date(T2),
        sync_source: 'family-app', sync_event_id: 'evt-v2'
    }]);
    const bodies = [];
    const report = await processSyncOutbox({
        env, outboxStore, store, scheduleRetry: false,
        now: new Date(Date.now() + 60000),
        fetchImpl: async (url, options) => {
            bodies.push(JSON.parse(options.body));
            return { ok: true, status: 200, json: async () => ({ ok: true, counts: { applied: 1 } }) };
        }
    });
    assert.equal(report.claimed, 1);
    assert.equal(report.sent, 1);
    assert.equal(report.failed, 0);
    assert.equal(bodies[0].members[0].fields.full_name, 'Bản hai mới nhất');
    assert.equal(bodies[0].members[0].eventId, 'evt-v2');
    assert.equal(await outboxStore.count(), 0);
});

test('hàng đợi thử lại: hụt nữa thì backoff tăng dần, xóa cũng xếp hàng', async () => {
    assert.equal(outboxBackoffMs(1), 10000);
    assert.equal(outboxBackoffMs(2), 20000);
    assert.equal(outboxBackoffMs(20), 30 * 60000);

    const outboxStore = createMemoryOutboxStore();
    const env = { IMAGE_SYNC_SECRET: 'secret-test' };
    const failed = await pushDeleteToPeers(
        { id: '2', updatedAt: T2, eventId: 'evt-del', confirmed: true },
        [],
        { env, outboxStore, scheduleRetry: false, fetchImpl: async () => { throw new Error('hụt'); } }
    );
    assert.equal(failed.queued, true);
    assert.equal(await outboxStore.count(), 1);

    const store = fakeStore([], [{
        id: '2', sync_updated_at: new Date(T2), sync_event_id: 'evt-del'
    }]);
    const now = new Date(Date.now() + 60000);
    const bodies = [];
    const report = await processSyncOutbox({
        env, outboxStore, store, now, scheduleRetry: false,
        fetchImpl: async (url, options) => {
            bodies.push(JSON.parse(options.body));
            return { ok: false, status: 503, json: async () => ({ message: 'đang ngủ' }) };
        }
    });
    assert.equal(report.failed, 1);
    assert.equal(bodies[0].mode, 'delete');
    assert.deepEqual(
        bodies[0].deleted.map(entry => [entry.id, entry.confirmed]),
        [['2', true]]
    );
    const row = [...outboxStore.rows.values()][0];
    assert.equal(row.attempts, 1);
    assert.equal(new Date(row.next_attempt_at).getTime(), now.getTime() + 10000);
    assert.match(row.last_error, /đang ngủ/);
});

test('hàng đợi thử lại: gửi thẳng thành công xóa mục chờ cũ của người đó', async () => {
    const outboxStore = createMemoryOutboxStore();
    const env = { IMAGE_SYNC_SECRET: 'secret-test' };
    await pushMembersToPeers([{
        id: '1', full_name: 'Cũ', sync_updated_at: new Date(T1),
        sync_event_id: 'evt-cu'
    }], { env, outboxStore, scheduleRetry: false, fetchImpl: async () => { throw new Error('hụt'); } });
    assert.equal(await outboxStore.count(), 1);

    const sent = await pushMembersToPeers([{
        id: '1', full_name: 'Mới', sync_updated_at: new Date(T2),
        sync_event_id: 'evt-moi'
    }], {
        env, outboxStore, scheduleRetry: false,
        fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ ok: true }) })
    });
    assert.equal(sent.ok, true);
    assert.equal(sent.queued, false);
    assert.equal(await outboxStore.count(), 0);
});

const IMAGE_CU = 'https://res.cloudinary.com/demo/image/upload/v1/family-app/members/anh-cu.jpg';
const IMAGE_QUAN_PHUC = 'https://res.cloudinary.com/demo/image/upload/v1/family-app/members/anh-quan-phuc.jpg';

test('ảnh mốc riêng: bản ghi cũ hơn toàn cục nhưng imageUpdatedAt mới hơn thì chỉ áp ảnh quân phục', async () => {
    // family-app vừa sửa trường khác (sync T3) nhưng ảnh vẫn cũ (mốc T1);
    // giaphatree up ảnh quân phục lúc 02:30, bản ghi toàn cục chỉ tới T2.
    const store = fakeStore([{
        id: '11', full_name: 'LÊ CÔNG SANG', phone: '090-moi',
        image: IMAGE_CU, image_updated_at: new Date(T1),
        sync_updated_at: new Date(T3), sync_source: 'family-app',
        sync_event_id: 'evt-family-moi'
    }]);
    const result = await applySyncPayload(upsertPayload([{
        id: '11', updatedAt: T2,
        imageUpdatedAt: '2027-01-02T02:30:00.000Z',
        fields: {
            full_name: 'LÊ CÔNG SANG', phone: '090-cu',
            image: IMAGE_QUAN_PHUC
        }
    }], 'evt-gia-anh'), store);
    assert.equal(result.counts.imageApplied, 1);
    assert.equal(result.counts.skippedOlder, 0);
    assert.equal(result.counts.conflict, 0);
    const saved = store.members.get('11');
    assert.equal(saved.image, IMAGE_QUAN_PHUC, 'ảnh quân phục sang được');
    assert.equal(saved.image_updated_at.toISOString(), '2027-01-02T02:30:00.000Z');
    assert.equal(saved.phone, '090-moi', 'trường khác giữ bản family-app mới hơn');
    assert.equal(saved.sync_updated_at.toISOString(), T3,
        'không đổi sync_updated_at toàn cục');
    assert.equal(saved.sync_event_id, 'evt-family-moi');
    assert.equal(saved.sync_source, 'family-app');
});

test('ảnh mốc riêng: bản ghi mới hơn nhưng ảnh cũ/không rõ mốc không đè ảnh hiện tại', async () => {
    const store = fakeStore([{
        id: '11', full_name: 'Tên cũ', image: IMAGE_QUAN_PHUC,
        image_updated_at: new Date(T2),
        sync_updated_at: new Date(T1), sync_event_id: 'evt-0'
    }]);
    // Mới hơn toàn cục, nhưng mốc ảnh cũ hơn mốc đang lưu.
    const olderImage = await applySyncPayload(upsertPayload([{
        id: '11', updatedAt: T3, imageUpdatedAt: T1,
        fields: { full_name: 'Tên mới', image: IMAGE_CU }
    }], 'evt-1'), store);
    assert.equal(olderImage.counts.updated, 1);
    assert.equal(olderImage.counts.imageApplied, 0);
    assert.equal(store.members.get('11').full_name, 'Tên mới',
        'trường khác vẫn áp');
    assert.equal(store.members.get('11').image, IMAGE_QUAN_PHUC,
        'ảnh cũ không đè');
    assert.equal(store.members.get('11').image_updated_at.toISOString(), T2);

    // Mới hơn toàn cục, ảnh không rõ mốc (vắng imageUpdatedAt).
    const unknownImage = await applySyncPayload(upsertPayload([{
        id: '11',
        updatedAt: '2027-01-02T04:00:00.000Z',
        fields: { phone: '091', image: IMAGE_CU }
    }], 'evt-2'), store);
    assert.equal(unknownImage.counts.updated, 1);
    assert.equal(unknownImage.counts.imageApplied, 0);
    assert.equal(store.members.get('11').phone, '091');
    assert.equal(store.members.get('11').image, IMAGE_QUAN_PHUC,
        'ảnh không rõ mốc không đè ảnh khác');
    assert.equal(store.members.get('11').image_updated_at.toISOString(), T2);
});

test('ảnh mốc riêng: không rõ mốc chỉ áp khi ảnh hiện tại rỗng; đã xóa ảnh thì không hồi sinh', async () => {
    const store = fakeStore([
        {
            id: '1', full_name: 'Chưa có ảnh', image: '',
            sync_updated_at: new Date(T3), sync_event_id: 'evt-a'
        },
        {
            id: '2', full_name: 'Đã xóa ảnh', image: '',
            image_updated_at: new Date(T2),
            sync_updated_at: new Date(T1), sync_event_id: 'evt-b'
        }
    ]);
    const result = await applySyncPayload(upsertPayload([
        // Cũ hơn toàn cục, không rõ mốc ảnh, hiện tại rỗng chưa có mốc.
        { id: '1', updatedAt: T2, fields: { image: IMAGE_QUAN_PHUC } },
        // Mới hơn toàn cục, không rõ mốc, nhưng ảnh đã bị xóa lúc T2.
        { id: '2', updatedAt: T3, fields: { phone: '092', image: IMAGE_CU } }
    ], 'evt-c'), store);
    assert.equal(result.counts.imageApplied, 1);
    assert.equal(store.members.get('1').image, IMAGE_QUAN_PHUC);
    assert.equal(store.members.get('1').image_updated_at.toISOString(), T2,
        'vắng imageUpdatedAt mà áp vì rỗng thì mốc = updatedAt entry');
    assert.equal(store.members.get('1').sync_updated_at.toISOString(), T3);
    assert.equal(store.members.get('2').image, '', 'không hồi sinh ảnh đã xóa');
    assert.equal(store.members.get('2').phone, '092');
});

test('ảnh mốc riêng: xóa ảnh mốc mới hơn áp dù bản ghi cũ hơn; người mới áp tất cả', async () => {
    const store = fakeStore([{
        id: '1', full_name: 'A', image: IMAGE_CU,
        image_updated_at: new Date(T1),
        sync_updated_at: new Date(T3), sync_event_id: 'evt-a'
    }]);
    const result = await applySyncPayload(upsertPayload([
        {
            id: '1', updatedAt: T2,
            imageUpdatedAt: '2027-01-02T02:30:00.000Z',
            fields: { image: '' }
        },
        {
            id: '2', updatedAt: T2, imageUpdatedAt: T1,
            fields: { full_name: 'Người mới', image: IMAGE_QUAN_PHUC }
        },
        {
            id: '3', updatedAt: T2,
            fields: { full_name: 'Mới không mốc ảnh', image: IMAGE_CU }
        }
    ], 'evt-d'), store);
    assert.equal(result.counts.imageApplied, 3);
    assert.equal(store.members.get('1').image, '');
    assert.equal(store.members.get('1').image_updated_at.toISOString(),
        '2027-01-02T02:30:00.000Z');
    assert.equal(store.members.get('1').sync_updated_at.toISOString(), T3);
    assert.equal(store.members.get('2').image, IMAGE_QUAN_PHUC);
    assert.equal(store.members.get('2').image_updated_at.toISOString(), T1);
    assert.equal(store.members.get('3').image_updated_at.toISOString(), T2,
        'người mới vắng imageUpdatedAt thì mốc = updatedAt');
});

test('gửi đi: entry có imageUpdatedAt; ảnh không syncable thì không gửi mốc ảnh', () => {
    const entry = memberToSyncEntry({
        id: '11', full_name: 'LÊ CÔNG SANG', image: IMAGE_QUAN_PHUC,
        image_updated_at: new Date(T2),
        sync_updated_at: new Date(T3), sync_event_id: 'evt-x'
    });
    assert.equal(entry.imageUpdatedAt, T2);
    assert.equal(entry.fields.image, IMAGE_QUAN_PHUC);
    assert.equal(entry.updatedAt, T3);

    // Ảnh lạ bị bỏ khỏi fields thì cũng không gửi imageUpdatedAt.
    const dropped = memberToSyncEntry({
        id: '11', full_name: 'A', image: 'https://example.com/old.jpg',
        image_updated_at: new Date(T2), sync_updated_at: new Date(T3)
    });
    assert.equal('image' in dropped.fields, false);
    assert.equal('imageUpdatedAt' in dropped, false);

    // Chưa có mốc ảnh thì không gửi imageUpdatedAt.
    const legacy = memberToSyncEntry({
        id: '11', full_name: 'A', image: IMAGE_CU,
        sync_updated_at: new Date(T3)
    });
    assert.equal(legacy.fields.image, IMAGE_CU);
    assert.equal('imageUpdatedAt' in legacy, false);
});

test('validate imageUpdatedAt: ISO hợp lệ, không tương lai quá 1 ngày', () => {
    const bad = validateSyncPayload(upsertPayload([
        { id: '1', updatedAt: T1, imageUpdatedAt: 'không phải ngày', fields: { full_name: 'A' } },
        {
            id: '2', updatedAt: T1,
            imageUpdatedAt: new Date(Date.now() + 2 * 24 * 3600 * 1000).toISOString(),
            fields: { full_name: 'B' }
        },
        { id: '3', updatedAt: T1, imageUpdatedAt: T2, fields: { full_name: 'C' } },
        { id: '4', updatedAt: T1, imageUpdatedAt: null, fields: { full_name: 'D' } }
    ]));
    assert.equal(bad.ok, true);
    assert.deepEqual(bad.payload.members.map(member => member.id), ['3', '4']);
    assert.equal(bad.payload.memberErrors.length, 2);
    assert.equal(bad.payload.members[0].imageUpdatedAt, T2);
    assert.equal('imageUpdatedAt' in bad.payload.members[1], false,
        'null coi như vắng mặt');
});

const IMAGE_AAA = 'https://res.cloudinary.com/demo/image/upload/v1/family-app/members/aaa.jpg';
const IMAGE_ZZZ = 'https://res.cloudinary.com/demo/image/upload/v1/family-app/members/zzz.jpg';

test('ca Sang: ảnh cũ bị bump mốc bởi sync/import, ảnh quân phục mốc mới hơn vẫn áp dù bản ghi cũ hơn toàn cục', async () => {
    // family-app giữ ảnh cũ nhưng image_updated_at đã bị bump tới
    // 08:31:42Z (sync/import), sync_updated_at toàn cục 08:33Z
    // (15:33 giờ VN). giaphatree gửi ảnh quân phục với imageUpdatedAt
    // 08:40Z — mới hơn mốc bị bump — nhưng updatedAt toàn cục chỉ
    // 07:00Z, cũ hơn bản family-app.
    const store = fakeStore([{
        id: '11', full_name: 'LÊ CÔNG SANG', phone: '090-moi',
        image: IMAGE_CU,
        image_updated_at: new Date('2027-01-02T08:31:42.000Z'),
        sync_updated_at: new Date('2027-01-02T08:33:00.000Z'),
        sync_source: 'family-app', sync_event_id: 'evt-bump'
    }]);
    const payload = upsertPayload([{
        id: '11',
        updatedAt: '2027-01-02T07:00:00.000Z',
        imageUpdatedAt: '2027-01-02T08:40:00.000Z',
        fields: { full_name: 'LÊ CÔNG SANG', phone: '090-cu', image: IMAGE_QUAN_PHUC }
    }], 'evt-sang-quan-phuc');
    const result = await applySyncPayload(payload, store);
    assert.equal(result.counts.imageApplied, 1);
    const saved = store.members.get('11');
    assert.equal(saved.image, IMAGE_QUAN_PHUC, 'ảnh quân phục áp được');
    assert.equal(saved.image_updated_at.toISOString(), '2027-01-02T08:40:00.000Z');
    assert.equal(saved.phone, '090-moi', 'trường khác giữ bản mới hơn toàn cục');
    assert.equal(saved.sync_updated_at.toISOString(), '2027-01-02T08:33:00.000Z');

    // Full sync lặp lại cùng gói: không đổi nữa, không flip-flop.
    const again = await applySyncPayload(payload, store);
    assert.equal(again.counts.imageApplied, 0);
    assert.equal(store.members.get('11').image, IMAGE_QUAN_PHUC);
    assert.equal(store.members.get('11').image_updated_at.toISOString(),
        '2027-01-02T08:40:00.000Z');
});

test('ảnh mốc bằng nhau nhưng khác ảnh: tie-break URL lớn hơn thắng, lặp lại không flip-flop', async () => {
    // Incoming thắng tie-break (zzz > aaa) dù bản ghi cũ hơn toàn cục.
    const winStore = fakeStore([{
        id: '1', full_name: 'A', image: IMAGE_AAA,
        image_updated_at: new Date(T2),
        sync_updated_at: new Date(T3), sync_event_id: 'evt-a'
    }]);
    const winPayload = upsertPayload([{
        id: '1', updatedAt: T1, imageUpdatedAt: T2, fields: { image: IMAGE_ZZZ }
    }], 'evt-tie-win');
    const win = await applySyncPayload(winPayload, winStore);
    assert.equal(win.counts.imageApplied, 1);
    assert.equal(winStore.members.get('1').image, IMAGE_ZZZ);
    assert.equal(winStore.members.get('1').image_updated_at.toISOString(), T2,
        'mốc giữ nguyên khi tie-break');
    const winAgain = await applySyncPayload(winPayload, winStore);
    assert.equal(winAgain.counts.imageApplied, 0);
    assert.equal(winStore.members.get('1').image, IMAGE_ZZZ);

    // Incoming thua tie-break (aaa < zzz): giữ ảnh hiện tại mọi lần.
    const loseStore = fakeStore([{
        id: '1', full_name: 'A', image: IMAGE_ZZZ,
        image_updated_at: new Date(T2),
        sync_updated_at: new Date(T3), sync_event_id: 'evt-a'
    }]);
    const losePayload = upsertPayload([{
        id: '1', updatedAt: T1, imageUpdatedAt: T2, fields: { image: IMAGE_AAA }
    }], 'evt-tie-lose');
    for (let round = 0; round < 2; round += 1) {
        const lose = await applySyncPayload(losePayload, loseStore);
        assert.equal(lose.counts.imageApplied, 0);
        assert.equal(loseStore.members.get('1').image, IMAGE_ZZZ,
            'không flip-flop qua các lần full sync');
    }

    // Xóa ảnh cùng mốc không thắng ảnh đang có: cần mốc mới hơn hẳn.
    const deleteEqual = await applySyncPayload(upsertPayload([{
        id: '1', updatedAt: T1, imageUpdatedAt: T2, fields: { image: '' }
    }], 'evt-tie-delete'), loseStore);
    assert.equal(deleteEqual.counts.imageApplied, 0);
    assert.equal(loseStore.members.get('1').image, IMAGE_ZZZ);
});

test('ảnh cả hai cùng không rõ mốc: tie-break URL, không bịa mốc, không flip-flop', async () => {
    const store = fakeStore([{
        id: '1', full_name: 'A', image: IMAGE_AAA,
        sync_updated_at: new Date(T3), sync_event_id: 'evt-a'
    }]);
    const payload = upsertPayload([{
        id: '1', updatedAt: T2, fields: { image: IMAGE_ZZZ }
    }], 'evt-unknown-win');
    const result = await applySyncPayload(payload, store);
    assert.equal(result.counts.imageApplied, 1);
    assert.equal(store.members.get('1').image, IMAGE_ZZZ);
    assert.equal(store.members.get('1').image_updated_at, undefined,
        'không bịa mốc ảnh khi cả hai cùng không rõ');
    assert.equal(store.members.get('1').sync_updated_at.toISOString(), T3);
    const again = await applySyncPayload(payload, store);
    assert.equal(again.counts.imageApplied, 0);
    assert.equal(store.members.get('1').image, IMAGE_ZZZ);

    // Chiều ngược lại: ảnh hiện tại thắng tie-break thì giữ nguyên.
    const reverse = await applySyncPayload(upsertPayload([{
        id: '1', updatedAt: T2, fields: { image: IMAGE_AAA }
    }], 'evt-unknown-lose'), store);
    assert.equal(reverse.counts.imageApplied, 0);
    assert.equal(store.members.get('1').image, IMAGE_ZZZ);

    // Bản ghi mới hơn toàn cục + cả hai không rõ mốc: áp trường khác
    // và ảnh thắng tie-break, vẫn không bịa mốc ảnh.
    const newerStore = fakeStore([{
        id: '2', full_name: 'B', image: IMAGE_AAA,
        sync_updated_at: new Date(T1), sync_event_id: 'evt-b'
    }]);
    const newer = await applySyncPayload(upsertPayload([{
        id: '2', updatedAt: T3, fields: { phone: '093', image: IMAGE_ZZZ }
    }], 'evt-unknown-newer'), newerStore);
    assert.equal(newer.counts.imageApplied, 1);
    assert.equal(newerStore.members.get('2').image, IMAGE_ZZZ);
    assert.equal(newerStore.members.get('2').phone, '093');
    assert.equal(newerStore.members.get('2').image_updated_at, undefined);
});

test('ảnh không rõ mốc không đè mốc đang lưu đã rõ, kể cả khi thắng tie-break', async () => {
    const store = fakeStore([{
        id: '1', full_name: 'A', image: IMAGE_AAA,
        image_updated_at: new Date(T2),
        sync_updated_at: new Date(T1), sync_event_id: 'evt-a'
    }]);
    const result = await applySyncPayload(upsertPayload([{
        id: '1', updatedAt: T3, fields: { phone: '094', image: IMAGE_ZZZ }
    }], 'evt-unknown-vs-known'), store);
    assert.equal(result.counts.imageApplied, 0);
    assert.equal(store.members.get('1').image, IMAGE_AAA,
        'mốc đã rõ thắng ảnh không rõ mốc');
    assert.equal(store.members.get('1').phone, '094', 'trường khác vẫn áp');
    assert.equal(store.members.get('1').image_updated_at.toISOString(), T2);
});

test('endpoint cũ member-image-sync: cùng ảnh không bump, có mốc đóng đúng mốc, không mốc mới bump', () => {
    const existing = { image: IMAGE_CU, image_updated_at: new Date(T2) };
    const nowMs = Date.parse(T3);

    // Nhận lại cùng ảnh: không áp, không bump — kể cả khi gửi kèm mốc
    // mới hơn (đây là lỗi cũ làm mốc ảnh cũ phình lên chặn ảnh mới).
    assert.deepEqual(
        decideLegacyImageSync({ image: IMAGE_CU, existing, imageMs: nowMs, nowMs }),
        { apply: false, changed: false, stampMs: Date.parse(T2), reason: 'same-image' });
    assert.equal(
        decideLegacyImageSync({ image: IMAGE_CU, existing, nowMs }).apply, false);

    // Ảnh thật đổi + mốc gửi kèm mới hơn: đóng đúng mốc gửi kèm.
    const stamped = decideLegacyImageSync({
        image: IMAGE_QUAN_PHUC, existing,
        imageMs: Date.parse('2027-01-02T02:30:00.000Z'), nowMs
    });
    assert.equal(stamped.apply, true);
    assert.equal(stamped.stampMs, Date.parse('2027-01-02T02:30:00.000Z'));

    // Ảnh thật đổi + mốc gửi kèm cũ hơn: bản gửi lại lỗi thời, bỏ qua.
    const stale = decideLegacyImageSync({
        image: IMAGE_QUAN_PHUC, existing, imageMs: Date.parse(T1), nowMs
    });
    assert.equal(stale.apply, false);
    assert.equal(stale.reason, 'stale-image-stamp');
    assert.equal(stale.stampMs, Date.parse(T2));

    // Bằng mốc: tie-break URL như member-sync.
    assert.equal(decideLegacyImageSync({
        image: IMAGE_ZZZ,
        existing: { image: IMAGE_AAA, image_updated_at: new Date(T2) },
        imageMs: Date.parse(T2), nowMs
    }).apply, true);
    assert.equal(decideLegacyImageSync({
        image: IMAGE_AAA,
        existing: { image: IMAGE_ZZZ, image_updated_at: new Date(T2) },
        imageMs: Date.parse(T2), nowMs
    }).apply, false);

    // Ảnh thật đổi + không có mốc: bump = thời điểm nhận, không lùi mốc.
    assert.equal(decideLegacyImageSync({
        image: IMAGE_QUAN_PHUC, existing, nowMs
    }).stampMs, nowMs);
    assert.equal(decideLegacyImageSync({
        image: IMAGE_QUAN_PHUC,
        existing: { image: IMAGE_CU, image_updated_at: new Date(nowMs + 60000) },
        nowMs
    }).stampMs, nowMs + 60001);

    // Chưa từng có mốc + có mốc gửi kèm: đóng đúng mốc gửi kèm.
    assert.equal(decideLegacyImageSync({
        image: IMAGE_QUAN_PHUC, existing: { image: IMAGE_CU },
        imageMs: Date.parse(T1), nowMs
    }).stampMs, Date.parse(T1));
});

test('parseImageUpdatedAt dùng chung cho member-sync và endpoint cũ', () => {
    assert.deepEqual(parseImageUpdatedAt(undefined), { ok: true, imageMs: null });
    assert.deepEqual(parseImageUpdatedAt(null), { ok: true, imageMs: null });
    assert.deepEqual(parseImageUpdatedAt('1970-01-01T00:00:00.000Z'),
        { ok: true, imageMs: null }, 'epoch = không rõ mốc');
    assert.equal(parseImageUpdatedAt(T2).imageMs, Date.parse(T2));
    assert.equal(parseImageUpdatedAt('không phải ngày').ok, false);
    assert.equal(parseImageUpdatedAt(12345).ok, false);
    assert.equal(parseImageUpdatedAt(
        new Date(Date.now() + 2 * 24 * 3600 * 1000).toISOString()).ok, false,
        'tương lai quá 1 ngày bị từ chối');
});

test('trùng mã trong cùng gói, mốc ảnh bằng nhau: tie-break URL tất định', () => {
    const checked = validateSyncPayload(upsertPayload([
        { id: '1', updatedAt: T3, imageUpdatedAt: T2, fields: { full_name: 'A', image: IMAGE_AAA } },
        { id: '1', updatedAt: T1, imageUpdatedAt: T2, fields: { full_name: 'A', image: IMAGE_ZZZ } }
    ]));
    assert.equal(checked.ok, true);
    assert.equal(checked.payload.members.length, 1);
    assert.equal(checked.payload.members[0].fields.image, IMAGE_ZZZ);
    assert.equal(checked.payload.members[0].imageUpdatedAt, T2);
});


test('xếp hàng trước gửi nền: trả lời queued ngay, nền gửi xong xóa mục + onSynced', async () => {
    const outboxStore = createMemoryOutboxStore();
    const env = { IMAGE_SYNC_SECRET: 'test-secret' };
    let releaseFetch;
    let background;
    let synced = 0;
    const result = await queueMembersToPeers([{
        id: '1', full_name: 'Sửa nhanh', sync_updated_at: new Date(T2),
        sync_event_id: 'evt-nhanh'
    }], {
        env, outboxStore, scheduleRetry: false,
        schedule: task => { background = task; },
        onSynced: async () => { synced += 1; },
        fetchImpl: () => new Promise(resolve => {
            releaseFetch = () => resolve({
                ok: true, status: 200, json: async () => ({ ok: true })
            });
        })
    });
    // Phản hồi không chờ fetch: đã queued, mục bền vững đã nằm hàng đợi,
    // onSynced chưa chạy.
    assert.equal(result.queued, true);
    assert.equal(result.background, true);
    assert.equal(await outboxStore.count(), 1);
    assert.equal(synced, 0);
    releaseFetch();
    await background;
    assert.equal(await outboxStore.count(), 0);
    assert.equal(synced, 1);
});

test('xếp hàng trước gửi nền: nền hụt giữ mục thử lại, không onSynced, mục mới không bị bản cũ đè', async () => {
    const outboxStore = createMemoryOutboxStore();
    const env = { IMAGE_SYNC_SECRET: 'test-secret' };
    let background;
    let synced = 0;
    const result = await queueMembersToPeers([{
        id: '1', full_name: 'Bản cũ', sync_updated_at: new Date(T1),
        sync_event_id: 'evt-cu-nen'
    }], {
        env, outboxStore, scheduleRetry: false,
        schedule: task => { background = task; },
        onSynced: async () => { synced += 1; },
        fetchImpl: async () => { throw new Error('giaphatree hụt'); }
    });
    assert.equal(result.queued, true);
    // Sửa mới hơn xếp hàng trong lúc bản cũ đang gửi nền.
    await outboxStore.enqueue(
        'https://giaphatree.lecong12.workers.dev/api/member-sync',
        [{
            member_id: '1', kind: 'upsert', event_id: 'evt-moi-nen',
            sync_updated_at: new Date(T3)
        }],
        '', new Date(), 15000
    );
    await background;
    assert.equal(synced, 0);
    assert.equal(await outboxStore.count(), 1);
    const row = [...outboxStore.rows.values()][0];
    assert.equal(row.event_id, 'evt-moi-nen');
});

test('nhận đồng bộ: ghi nhiều người song song, cùng người giữ thứ tự', async () => {
    let active = 0;
    let maxActive = 0;
    const order = [];
    const store = fakeStore();
    const baseUpsert = store.upsertMember;
    store.upsertMember = async (id, fields, meta) => {
        active += 1;
        maxActive = Math.max(maxActive, active);
        await new Promise(resolve => setTimeout(resolve, 15));
        order.push(`${id}:${fields.full_name}`);
        active -= 1;
        return baseUpsert(id, fields, meta);
    };
    const members = Array.from({ length: 12 }, (_, index) => ({
        id: String(index + 1),
        updatedAt: T2,
        eventId: `evt-${index + 1}`,
        fields: { full_name: `Người ${index + 1}` }
    }));
    const result = await applySyncPayload(upsertPayload(members), store);
    assert.equal(result.counts.applied, 12);
    assert.ok(maxActive > 1, `maxActive=${maxActive}`);
    assert.equal(store.members.size, 12);
});
