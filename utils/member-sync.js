// Đồng bộ tất cả trường thành viên giữa giaphatree (Supabase) và
// family-app (MongoDB). family-app chạy ở Render và Vercel với CÙNG code
// và CÙNG một MongoDB, nên cả hai chỉ báo về giaphatree và cùng nhận từ
// giaphatree — không đặt peer Render <-> Vercel. Chống trùng/vòng lặp
// bằng LWW (last-write-wins) theo sync_updated_at + sync_event_id:
// bên nhận không bao giờ báo ngược lại sự kiện vừa nhận.
//
// Giao thức: POST /api/member-sync, header x-sync-secret (hoặc
// x-image-sync-secret cũ) = IMAGE_SYNC_SECRET dùng chung.
// Body: { source, origin, eventId, sentAt, mode, members, deleted }
//   mode: 'upsert' | 'delete' | 'pull' | 'full'
//   members: [{ id, updatedAt, imageUpdatedAt?, eventId?,
//               fields: { ...canonical } }]
//   deleted: [{ id, updatedAt, eventId?, confirmed: true }]
//
// Riêng trường image có mốc LWW riêng (imageUpdatedAt <->
// Member.image_updated_at), độc lập với updatedAt toàn bản ghi: bản ghi
// cũ hơn toàn cục nhưng ảnh mới hơn thì chỉ áp ảnh; bản ghi mới hơn
// nhưng ảnh cũ/không rõ mốc thì áp trường khác và giữ ảnh hiện tại.
// imageUpdatedAt vắng mặt = mốc không rõ (0). Mốc đang lưu đã rõ thì
// thắng ảnh không rõ mốc (kể cả đã xóa ảnh: không hồi sinh). Hai ca
// không phân định được bằng mốc — mốc bằng nhau nhưng ảnh khác, và cả
// hai bên cùng không rõ mốc mà ảnh khác — dùng tie-break tất định:
// URL ảnh lớn hơn theo thứ tự từ điển thắng (rỗng luôn thua ảnh có
// link, nên xóa ảnh cần mốc mới hơn hẳn mới thắng). Quy tắc chỉ phụ
// thuộc cặp URL nên hai phía áp cùng quy tắc sẽ hội tụ về một ảnh và
// các lần full sync sau là no-op, không flip-flop qua lại; phía gửi
// muốn ảnh của mình thắng chắc chắn thì gửi imageUpdatedAt mới hơn.
const crypto = require('crypto');
const { MEMBER_ID_RE, isSyncableImage, safeEqual } = require('./image-sync');

const SYNC_SOURCE = 'family-app';
const DEFAULT_PEER_URL = 'https://giaphatree.lecong12.workers.dev/api/member-sync';
const EPOCH_ISO = '1970-01-01T00:00:00.000Z';
const MAX_MEMBERS_PER_PAYLOAD = 5000;
const MAX_DELETED_PER_PAYLOAD = 5000;

// Trường canonical đồng bộ hai chiều. Trường chỉ giaphatree có
// (vai_tro, thong_tin_chong, noi_cong_tac, hoc_vi, hoc_ham, giai_thuong,
// ngay_gio_am, chua_xac_minh, hien_thi_in, xac_nhan, noi_an_tang,
// link_ban_do) không nằm trong danh sách này nên không bị ghi đè.
const CANONICAL_FIELDS = [
    'full_name', 'other_names', 'gender', 'birth_date', 'death_date',
    'is_live', 'fid', 'mid', 'pid', 'sheet_source', 'generation', 'order',
    'branch', 'address', 'phone', 'job', 'biography', 'note', 'image',
    'birth_calendar', 'birth_lunar_year', 'birth_lunar_month',
    'birth_lunar_day', 'birth_lunar_is_leap',
    'death_calendar', 'death_lunar_year', 'death_lunar_month',
    'death_lunar_day', 'death_lunar_is_leap',
    'death_anniv_lunar_month', 'death_anniv_lunar_day',
    'death_anniv_lunar_is_leap',
    'latitude', 'longitude', 'gps_province', 'gps_province_code',
    'gps_ward', 'gps_ward_code', 'gps_hamlet', 'gps_precision'
];
const CANONICAL_FIELD_SET = new Set(CANONICAL_FIELDS);

const STRING_FIELD_MAX = {
    full_name: 200, other_names: 500, birth_date: 50, death_date: 50,
    branch: 200, address: 1000, phone: 50, job: 500,
    biography: 50000, note: 20000, image: 1000,
    gps_province: 120, gps_province_code: 12, gps_ward: 120,
    gps_ward_code: 12, gps_hamlet: 180
};
const RELATION_FIELDS = ['fid', 'mid', 'pid'];
const BOOLEAN_FIELDS = [
    'is_live', 'birth_lunar_is_leap', 'death_lunar_is_leap',
    'death_anniv_lunar_is_leap'
];
const INT_FIELD_RANGE = {
    generation: [1, 50], order: [0, 1000],
    birth_lunar_year: [1200, 2200], birth_lunar_month: [1, 12],
    birth_lunar_day: [1, 30],
    death_lunar_year: [1200, 2200], death_lunar_month: [1, 12],
    death_lunar_day: [1, 30],
    death_anniv_lunar_month: [1, 12], death_anniv_lunar_day: [1, 30]
};
const ENUM_FIELDS = {
    gender: ['Nam', 'Nữ'],
    sheet_source: ['Data', 'dData'],
    birth_calendar: ['solar', 'lunar', ''],
    death_calendar: ['solar', 'lunar', ''],
    gps_precision: ['ward', 'exact', '']
};
// Enum được phép rỗng nghĩa là "chưa biết": bỏ trường thay vì ghi rỗng
// (schema MongoDB không nhận gender/sheet_source rỗng).
const EMPTY_ENUM_OMITTED = new Set(['gender', 'sheet_source']);

const newSyncEventId = () => crypto.randomUUID();

/** Dấu sửa cục bộ: đặt khi create/update/image/import ở family-app. */
function localSyncStamp(eventId = newSyncEventId(), now = new Date()) {
    return {
        sync_updated_at: now,
        sync_source: SYNC_SOURCE,
        sync_event_id: eventId
    };
}

/** Dấu mốc ảnh: đặt khi family-app tự đổi/xóa ảnh của một người. */
function localImageStamp(now = new Date()) {
    return { image_updated_at: now };
}

/** Không cho client tự ghi trường đồng bộ qua form sửa thành viên. */
function stripSyncFields(data) {
    if (!data || typeof data !== 'object') return data;
    delete data.sync_updated_at;
    delete data.sync_source;
    delete data.sync_event_id;
    delete data.image_updated_at;
    return data;
}

/** Định danh đầu mối này (vd family-app-render / family-app-vercel). */
function syncInstanceId(env = process.env) {
    return String(env.SYNC_INSTANCE_ID || SYNC_SOURCE).trim() || SYNC_SOURCE;
}

function normalizePeerUrl(raw) {
    let url;
    try {
        url = new URL(String(raw || '').trim());
    } catch {
        return '';
    }
    if (!['http:', 'https:'].includes(url.protocol)) return '';
    // Biến cũ trỏ endpoint đồng bộ ảnh: tự chuyển sang member-sync.
    if (url.pathname.endsWith('/member-image-sync')) {
        url.pathname = url.pathname.replace(/\/member-image-sync$/, '/member-sync');
    } else if (url.pathname === '/' || url.pathname === '') {
        url.pathname = '/api/member-sync';
    }
    url.search = '';
    url.hash = '';
    return url.toString();
}

/**
 * Danh sách đầu mối cần báo. Ưu tiên SYNC_PEERS (các URL /api/member-sync
 * cách nhau dấu phẩy), sau đó GIAPHATREE_SYNC_URL cũ, cuối cùng mặc định
 * giaphatree. Render và Vercel dùng chung MongoDB nên SYNC_PEERS ở cả hai
 * chỉ chứa giaphatree; SYNC_SELF_URL (nếu đặt) bị loại khỏi danh sách để
 * không tự báo cho chính mình.
 */
function syncPeerUrls(env = process.env) {
    const rawList = String(env.SYNC_PEERS || '').split(',')
        .map(item => item.trim()).filter(Boolean);
    const candidates = rawList.length
        ? rawList
        : [env.GIAPHATREE_SYNC_URL || DEFAULT_PEER_URL];
    const selfUrl = normalizePeerUrl(env.SYNC_SELF_URL || '');
    const urls = [];
    for (const candidate of candidates) {
        const url = normalizePeerUrl(candidate);
        if (url && url !== selfUrl && !urls.includes(url)) urls.push(url);
    }
    return urls;
}

function isMemberSyncConfigured(env = process.env) {
    return Boolean(env.IMAGE_SYNC_SECRET) && syncPeerUrls(env).length > 0;
}

const parseSyncTime = value => {
    if (value instanceof Date) return value.getTime();
    if (typeof value !== 'string' || !value.trim()) return NaN;
    return Date.parse(value);
};

const storedTimeMs = member => {
    const ms = member?.sync_updated_at
        ? new Date(member.sync_updated_at).getTime()
        : NaN;
    // Bản ghi cũ chưa từng đồng bộ: coi như cũ nhất.
    return Number.isFinite(ms) ? ms : 0;
};

/** Mốc ảnh đang lưu; chưa có (bản ghi cũ) = 0, tức không rõ/cũ nhất. */
const storedImageTimeMs = member => {
    const ms = member?.image_updated_at
        ? new Date(member.image_updated_at).getTime()
        : NaN;
    return Number.isFinite(ms) && ms > 0 ? ms : 0;
};

const MAX_IMAGE_FUTURE_MS = 24 * 60 * 60 * 1000;

/**
 * Kiểm tra + chuẩn hóa một imageUpdatedAt nhận được (member-sync và
 * endpoint cũ member-image-sync dùng chung). Vắng mặt/null/mốc epoch
 * hoặc trước epoch = mốc không rõ (imageMs null). Sai định dạng hoặc ở
 * tương lai quá 1 ngày = lỗi. Trả { ok, imageMs, message? }.
 */
function parseImageUpdatedAt(value, nowMs = Date.now()) {
    if (value === undefined || value === null) return { ok: true, imageMs: null };
    const parsedMs = parseSyncTime(value);
    if (!Number.isFinite(parsedMs)) {
        return { ok: false, imageMs: null, message: 'imageUpdatedAt phải là thời gian ISO hợp lệ' };
    }
    if (parsedMs > nowMs + MAX_IMAGE_FUTURE_MS) {
        return { ok: false, imageMs: null, message: 'imageUpdatedAt không được ở tương lai quá 1 ngày' };
    }
    return { ok: true, imageMs: parsedMs > 0 ? parsedMs : null };
}

/**
 * Tie-break tất định khi mốc ảnh không phân định được (bằng nhau, hoặc
 * cả hai cùng không rõ) mà hai ảnh khác nhau: URL lớn hơn theo thứ tự
 * từ điển thắng. Chỉ phụ thuộc cặp URL, không phụ thuộc hướng gửi,
 * nên không flip-flop giữa các lần full sync.
 */
const imageTieBreakWins = (incoming, current) => incoming > current;

/**
 * Kiểm tra + chuẩn hóa fields nhận được. Chỉ nhận trường canonical,
 * đúng kiểu/giá trị; fid/mid/pid rỗng thành null; image phải là link
 * Cloudinary family-app/members hoặc rỗng.
 * Trả { ok, fields, errors }.
 */
function validateSyncFields(rawFields, memberId) {
    const errors = [];
    const fields = {};
    if (!rawFields || typeof rawFields !== 'object' || Array.isArray(rawFields)) {
        return { ok: false, fields, errors: ['fields phải là object'] };
    }
    for (const key of Object.keys(rawFields)) {
        if (!CANONICAL_FIELD_SET.has(key)) {
            errors.push(`trường không được đồng bộ: ${key}`);
        }
    }
    for (const field of CANONICAL_FIELDS) {
        if (!(field in rawFields) || rawFields[field] === undefined) continue;
        const value = rawFields[field];

        if (RELATION_FIELDS.includes(field)) {
            if (value === null || value === '') {
                fields[field] = null;
            } else if (typeof value === 'string' && MEMBER_ID_RE.test(value.trim())) {
                const relationId = value.trim();
                if (memberId && relationId === String(memberId)) {
                    errors.push(`${field} không được tự tham chiếu chính mình`);
                } else {
                    fields[field] = relationId;
                }
            } else {
                errors.push(`${field} không phải mã người hợp lệ`);
            }
            continue;
        }

        if (BOOLEAN_FIELDS.includes(field)) {
            if (typeof value === 'boolean') fields[field] = value;
            else if (value === 0 || value === 1) fields[field] = value === 1;
            else errors.push(`${field} phải là boolean`);
            continue;
        }

        if (field in INT_FIELD_RANGE) {
            if (value === null || value === '') {
                fields[field] = null;
            } else if (Number.isInteger(value)) {
                const [min, max] = INT_FIELD_RANGE[field];
                if (value < min || value > max) {
                    errors.push(`${field} nằm ngoài khoảng ${min}-${max}`);
                } else {
                    fields[field] = value;
                }
            } else {
                errors.push(`${field} phải là số nguyên hoặc null`);
            }
            continue;
        }

        if (field === 'latitude' || field === 'longitude') {
            const max = field === 'latitude' ? 90 : 180;
            if (value === null || value === '') {
                fields[field] = null;
            } else if (typeof value === 'number' && Number.isFinite(value)
                && Math.abs(value) <= max) {
                fields[field] = value;
            } else {
                errors.push(`${field} phải là số trong khoảng ±${max} hoặc null`);
            }
            continue;
        }

        if (field in ENUM_FIELDS) {
            if (typeof value !== 'string' || !ENUM_FIELDS[field].includes(value)) {
                if (value === '' && EMPTY_ENUM_OMITTED.has(field)) continue;
                errors.push(`${field} không hợp lệ`);
            } else if (value === '' && EMPTY_ENUM_OMITTED.has(field)) {
                continue;
            } else {
                fields[field] = value;
            }
            continue;
        }

        // Còn lại là trường chuỗi.
        if (value === null) {
            fields[field] = '';
            continue;
        }
        if (typeof value !== 'string') {
            errors.push(`${field} phải là chuỗi`);
            continue;
        }
        if (value.length > (STRING_FIELD_MAX[field] || 1000)) {
            errors.push(`${field} quá dài`);
            continue;
        }
        if (field === 'full_name' && !value.trim()) {
            errors.push('full_name không được rỗng');
            continue;
        }
        if (field === 'image' && !isSyncableImage(value.trim())) {
            errors.push('image phải là link Cloudinary family-app/members hoặc rỗng');
            continue;
        }
        fields[field] = (field === 'image' || field === 'full_name')
            ? value.trim()
            : value;
    }
    if ('latitude' in fields && 'longitude' in fields
        && (fields.latitude === null) !== (fields.longitude === null)) {
        errors.push('latitude/longitude phải cùng có hoặc cùng null');
    }
    return { ok: errors.length === 0, fields, errors };
}

/**
 * Kiểm tra payload ở mức gói tin. Lỗi từng thành viên được gom vào
 * memberErrors/deletedErrors để các thành viên còn lại vẫn áp dụng được.
 */
function validateSyncPayload(body) {
    const errors = [];
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return { ok: false, errors: ['body phải là object JSON'] };
    }
    const source = String(body.source || '').trim();
    if (!['giaphatree', 'family-app'].includes(source)) {
        errors.push('source phải là giaphatree hoặc family-app');
    }
    const mode = String(body.mode || '').trim();
    if (!['upsert', 'delete', 'pull', 'full'].includes(mode)) {
        errors.push('mode phải là upsert, delete, pull hoặc full');
    }
    const eventId = String(body.eventId || '').trim();
    if (!eventId || eventId.length > 128) {
        errors.push('eventId bắt buộc, tối đa 128 ký tự');
    }
    const origin = String(body.origin || source).trim().slice(0, 128);
    let sentAt = new Date().toISOString();
    if (body.sentAt !== undefined) {
        const sentMs = parseSyncTime(body.sentAt);
        if (!Number.isFinite(sentMs)) errors.push('sentAt phải là thời gian ISO hợp lệ');
        else sentAt = new Date(sentMs).toISOString();
    }
    const rawMembers = body.members === undefined ? [] : body.members;
    const rawDeleted = body.deleted === undefined ? [] : body.deleted;
    if (!Array.isArray(rawMembers)) errors.push('members phải là mảng');
    if (!Array.isArray(rawDeleted)) errors.push('deleted phải là mảng');
    if (Array.isArray(rawMembers) && rawMembers.length > MAX_MEMBERS_PER_PAYLOAD) {
        errors.push(`members tối đa ${MAX_MEMBERS_PER_PAYLOAD} bản ghi mỗi gói`);
    }
    if (Array.isArray(rawDeleted) && rawDeleted.length > MAX_DELETED_PER_PAYLOAD) {
        errors.push(`deleted tối đa ${MAX_DELETED_PER_PAYLOAD} bản ghi mỗi gói`);
    }
    if (errors.length) return { ok: false, errors };

    const memberErrors = [];
    const membersById = new Map();
    for (const raw of rawMembers) {
        const id = String(raw?.id ?? '').trim();
        if (!MEMBER_ID_RE.test(id)) {
            memberErrors.push({ id: id || null, message: 'mã người không hợp lệ' });
            continue;
        }
        const updatedMs = parseSyncTime(raw.updatedAt);
        if (!Number.isFinite(updatedMs)) {
            memberErrors.push({ id, message: 'updatedAt phải là thời gian ISO hợp lệ' });
            continue;
        }
        // imageUpdatedAt tùy chọn: vắng mặt/null = mốc ảnh không rõ.
        const parsedImage = parseImageUpdatedAt(raw.imageUpdatedAt);
        if (!parsedImage.ok) {
            memberErrors.push({ id, message: parsedImage.message });
            continue;
        }
        const imageMs = parsedImage.imageMs;
        const checked = validateSyncFields(raw.fields, id);
        if (!checked.ok) {
            memberErrors.push({ id, message: checked.errors.join('; ') });
            continue;
        }
        const entry = {
            id,
            updatedAt: new Date(updatedMs).toISOString(),
            updatedMs,
            ...(imageMs !== null
                ? { imageUpdatedAt: new Date(imageMs).toISOString(), imageMs }
                : {}),
            eventId: String(raw.eventId || eventId).trim().slice(0, 128) || eventId,
            fields: checked.fields
        };
        // Trùng mã trong cùng gói: giữ bản mới nhất toàn cục (bằng nhau
        // giữ bản sau), nhưng ảnh của bản còn lại thắng nếu mốc ảnh của
        // nó mới hơn — ảnh quyết định theo mốc riêng.
        const previous = membersById.get(id);
        if (!previous) {
            membersById.set(id, entry);
        } else {
            const [winner, loser] = entry.updatedMs >= previous.updatedMs
                ? [entry, previous]
                : [previous, entry];
            if ('image' in loser.fields
                && (!('image' in winner.fields)
                    || (loser.imageMs || 0) > (winner.imageMs || 0)
                    // Mốc ảnh bằng nhau/cùng không rõ: tie-break URL
                    // như decideImageApply để kết quả tất định.
                    || ((loser.imageMs || 0) === (winner.imageMs || 0)
                        && imageTieBreakWins(loser.fields.image, winner.fields.image)))) {
                winner.fields = { ...winner.fields, image: loser.fields.image };
                if (loser.imageMs) {
                    winner.imageMs = loser.imageMs;
                    winner.imageUpdatedAt = loser.imageUpdatedAt;
                } else {
                    delete winner.imageMs;
                    delete winner.imageUpdatedAt;
                }
            }
            membersById.set(id, winner);
        }
    }

    const deletedErrors = [];
    const deletedById = new Map();
    for (const raw of rawDeleted) {
        const id = String(raw?.id ?? '').trim();
        if (!MEMBER_ID_RE.test(id)) {
            deletedErrors.push({ id: id || null, message: 'mã người không hợp lệ' });
            continue;
        }
        const updatedMs = parseSyncTime(raw.updatedAt);
        if (!Number.isFinite(updatedMs)) {
            deletedErrors.push({ id, message: 'updatedAt phải là thời gian ISO hợp lệ' });
            continue;
        }
        const entry = {
            id,
            updatedAt: new Date(updatedMs).toISOString(),
            updatedMs,
            eventId: String(raw.eventId || eventId).trim().slice(0, 128) || eventId,
            confirmed: raw.confirmed === true
        };
        const previous = deletedById.get(id);
        if (!previous || entry.updatedMs >= previous.updatedMs) {
            deletedById.set(id, entry);
        }
    }

    return {
        ok: true,
        errors: [],
        payload: {
            source, origin, mode, eventId, sentAt,
            members: [...membersById.values()],
            deleted: [...deletedById.values()],
            memberErrors, deletedErrors
        }
    };
}

/** Chuyển một bản ghi Member (MongoDB) thành fields canonical để gửi đi. */
function memberToSyncFields(member) {
    const fields = {};
    for (const field of CANONICAL_FIELDS) {
        const value = member?.[field];
        if (value === undefined) continue;
        if (RELATION_FIELDS.includes(field)) {
            fields[field] = value ? String(value) : null;
            continue;
        }
        if (field === 'image') {
            const image = String(value || '').trim();
            // Ảnh cũ không thuộc Cloudinary family-app/members: bỏ trường
            // để không ghi đè/xóa ảnh phía bên kia bằng link không hợp lệ.
            if (image && !isSyncableImage(image)) continue;
            fields[field] = image;
            continue;
        }
        if (BOOLEAN_FIELDS.includes(field)) {
            fields[field] = value === true || value === 1;
            continue;
        }
        if (field in INT_FIELD_RANGE || field === 'latitude' || field === 'longitude') {
            fields[field] = (typeof value === 'number' && Number.isFinite(value))
                ? value
                : null;
            continue;
        }
        if (field in ENUM_FIELDS) {
            if (ENUM_FIELDS[field].includes(value)) {
                if (!(value === '' && EMPTY_ENUM_OMITTED.has(field))) {
                    fields[field] = value;
                }
            }
            continue;
        }
        fields[field] = value === null ? '' : String(value);
    }
    return fields;
}

function memberToSyncEntry(member) {
    const ms = storedTimeMs(member);
    const fields = memberToSyncFields(member);
    const imageMs = storedImageTimeMs(member);
    return {
        id: String(member.id),
        updatedAt: ms > 0 ? new Date(ms).toISOString() : EPOCH_ISO,
        // Chỉ gửi mốc ảnh khi ảnh được gửi kèm: ảnh không syncable bị
        // memberToSyncFields bỏ thì cũng không gửi imageUpdatedAt.
        ...('image' in fields && imageMs > 0
            ? { imageUpdatedAt: new Date(imageMs).toISOString() }
            : {}),
        ...(member.sync_event_id ? { eventId: String(member.sync_event_id) } : {}),
        fields
    };
}

function tombstoneToSyncEntry(tombstone) {
    const ms = storedTimeMs(tombstone);
    return {
        id: String(tombstone.id),
        updatedAt: ms > 0 ? new Date(ms).toISOString() : EPOCH_ISO,
        ...(tombstone.sync_event_id
            ? { eventId: String(tombstone.sync_event_id) }
            : {}),
        confirmed: true
    };
}

function buildSyncPayload({ mode, members = [], deleted = [], eventId, env } = {}) {
    return {
        source: SYNC_SOURCE,
        origin: syncInstanceId(env),
        eventId: eventId || newSyncEventId(),
        sentAt: new Date().toISOString(),
        mode,
        members: members.map(member =>
            (member && member.fields ? member : memberToSyncEntry(member))),
        deleted: deleted.map(entry =>
            (entry && entry.confirmed === true && entry.updatedAt
                ? entry
                : tombstoneToSyncEntry(entry)))
    };
}

/**
 * Quyết định riêng cho trường image của một entry so với bản đang lưu.
 * Trả { apply, stampMs, changed, counted } (counted: tính vào
 * counts.imageApplied; stampMs null = áp ảnh nhưng không đổi mốc ảnh):
 * - Không có trường image trong entry: không đụng ảnh/mốc ảnh.
 * - Người mới: áp tất cả; mốc = imageUpdatedAt, vắng mặt thì updatedAt.
 * - Ảnh trùng hiện tại: chỉ áp khi mốc ảnh gửi tới mới hơn mốc đang
 *   lưu (ghi lại cùng ảnh + mốc mới để bản ảnh cũ hơn không đè sau này).
 * - Ảnh khác, có mốc: áp khi mốc mới hơn mốc ảnh đang lưu; mốc cũ hơn
 *   thì giữ ảnh hiện tại. Mốc BẰNG mốc đang lưu (và đã rõ): tie-break
 *   URL lớn hơn thắng, mốc giữ nguyên — không kẹt vĩnh viễn, không
 *   flip-flop vì thắng/thua chỉ phụ thuộc cặp URL.
 * - Ảnh khác, không rõ mốc gửi tới:
 *   + Mốc đang lưu đã rõ (> 0): giữ ảnh hiện tại, kể cả ảnh hiện tại
 *     rỗng do đã xóa (không hồi sinh). Bên gửi muốn thắng phải gửi
 *     imageUpdatedAt mới hơn mốc đang lưu.
 *   + Cả hai cùng không rõ mốc: ảnh hiện tại rỗng thì áp ảnh gửi tới,
 *     mốc ghi = updatedAt của entry; cả hai cùng có ảnh khác nhau thì
 *     tie-break URL lớn hơn thắng và KHÔNG bịa mốc mới (stampMs null,
 *     mốc vẫn không rõ) để lần sync sau vẫn phân định tất định như cũ
 *     thay vì một mốc tự chế chặn ảnh thật mới hơn sau này.
 */
function decideImageApply(entry, existing) {
    if (!('image' in entry.fields)) return { apply: false };
    const incoming = entry.fields.image;
    if (!existing) {
        return {
            apply: true,
            stampMs: entry.imageMs || entry.updatedMs,
            changed: incoming !== '', counted: incoming !== ''
        };
    }
    const current = String(existing.image || '').trim();
    const storedMs = storedImageTimeMs(existing);
    if (incoming === current) {
        return entry.imageMs && entry.imageMs > storedMs
            ? { apply: true, stampMs: entry.imageMs, changed: false, counted: true }
            : { apply: false };
    }
    if (entry.imageMs) {
        if (entry.imageMs > storedMs) {
            return { apply: true, stampMs: entry.imageMs, changed: true, counted: true };
        }
        if (entry.imageMs === storedMs
            && imageTieBreakWins(incoming, current)) {
            return { apply: true, stampMs: entry.imageMs, changed: true, counted: true };
        }
        return { apply: false };
    }
    if (storedMs > 0) return { apply: false };
    if (current === '') {
        return { apply: true, stampMs: entry.updatedMs, changed: true, counted: true };
    }
    return imageTieBreakWins(incoming, current)
        ? { apply: true, stampMs: null, changed: true, counted: true }
        : { apply: false };
}

/**
 * Quyết định cho endpoint cũ POST /member-image-sync (chỉ một ảnh).
 * Trả { apply, changed, stampMs, reason }:
 * - Nhận lại đúng ảnh hiện tại: không áp, KHÔNG bump image_updated_at
 *   (dù có gửi kèm mốc) — endpoint cũ từng đóng now kể cả khi nhận lại
 *   ảnh cũ, làm mốc ảnh cũ phình lên chặn ảnh mới thật ở full sync sau.
 * - Ảnh thật đổi + có imageUpdatedAt gửi kèm: đóng đúng mốc đó, nhưng
 *   chỉ áp khi mốc mới hơn mốc đang lưu; bằng mốc thì tie-break URL
 *   như decideImageApply; mốc cũ hơn là bản gửi lại đã lỗi thời, bỏ qua
 *   để không kéo ảnh/mốc lùi lại.
 * - Ảnh thật đổi + không có mốc gửi kèm: bump mốc = thời điểm nhận,
 *   nhưng không bao giờ lùi mốc (max(now, mốc đang lưu + 1ms)) để ảnh
 *   vừa đổi thắng các bản sync mang mốc cũ hơn.
 */
function decideLegacyImageSync({ image, existing, imageMs = null, nowMs = Date.now() }) {
    const current = String(existing?.image || '').trim();
    const storedMs = storedImageTimeMs(existing);
    if (image === current) {
        return { apply: false, changed: false, stampMs: storedMs || null, reason: 'same-image' };
    }
    if (imageMs) {
        if (imageMs > storedMs) {
            return { apply: true, changed: true, stampMs: imageMs, reason: 'newer-image-stamp' };
        }
        if (imageMs === storedMs && imageTieBreakWins(image, current)) {
            return { apply: true, changed: true, stampMs: imageMs, reason: 'tie-break' };
        }
        return { apply: false, changed: false, stampMs: storedMs || null, reason: 'stale-image-stamp' };
    }
    return {
        apply: true, changed: true,
        stampMs: Math.max(nowMs, storedMs + 1),
        reason: 'image-changed-no-stamp'
    };
}

/**
 * Áp dụng một gói upsert/delete/full vào store theo LWW.
 * store cần: getMember, getTombstone, upsertMember, deleteMember,
 * putTombstone, deleteTombstone; tùy chọn preload(ids) để nạp hàng loạt,
 * listMembers, listTombstones cho pull/full.
 * Không báo ngược sang đầu mối nào (chống vòng lặp).
 */
async function applySyncPayload(body, store) {
    const checked = validateSyncPayload(body);
    if (!checked.ok) {
        const error = new Error(checked.errors.join('; '));
        error.status = 400;
        error.validationErrors = checked.errors;
        throw error;
    }
    const payload = checked.payload;
    const counts = {
        received: payload.members.length + payload.deleted.length
            + payload.memberErrors.length + payload.deletedErrors.length,
        receivedMembers: payload.members.length,
        receivedDeleted: payload.deleted.length,
        applied: 0, created: 0, updated: 0, deleted: 0,
        skippedOlder: 0, conflict: 0, idempotent: 0, imageApplied: 0,
        rejected: payload.memberErrors.length + payload.deletedErrors.length,
        tombstoned: 0
    };
    const errors = [...payload.memberErrors, ...payload.deletedErrors].slice(0, 50);
    const noteError = (id, message) => {
        if (errors.length < 50) errors.push({ id, message });
    };

    const ids = [...new Set([
        ...payload.members.map(member => member.id),
        ...payload.deleted.map(entry => entry.id)
    ])];
    const cache = store.preload ? await store.preload(ids) : null;
    // Quyết định LWW chạy nối tiếp trên cache (đúng thứ tự gói), nhưng
    // ghi MongoDB gom lại chạy song song theo từng người: người khác
    // nhau ghi cùng lúc, cùng một người giữ nguyên thứ tự. Gói 1 người
    // không đổi; gói full/pull gần nghìn người không còn chờ từng
    // round-trip nối tiếp.
    const writeOps = [];
    const queueWrite = (id, run) => writeOps.push({ id: String(id), run });
    const getMember = async id => (cache
        ? (cache.members.get(id) || null)
        : store.getMember(id));
    const getTombstone = async id => (cache
        ? (cache.tombstones.get(id) || null)
        : store.getTombstone(id));

    for (const entry of payload.members) {
        const existing = await getMember(entry.id);
        const tombstone = await getTombstone(entry.id);
        if (tombstone && entry.updatedMs <= storedTimeMs(tombstone)) {
            // Bia mộ chặn bản upsert cũ/equal hồi sinh người đã xóa.
            if (entry.updatedMs === storedTimeMs(tombstone)
                && entry.eventId === tombstone.sync_event_id) {
                counts.idempotent += 1;
            } else {
                counts.skippedOlder += 1;
                counts.conflict += 1;
            }
            continue;
        }
        // Ảnh quyết định riêng theo imageUpdatedAt, tách khỏi LWW toàn
        // bản ghi bên dưới.
        const imageDecision = decideImageApply(entry, existing);
        let fieldsToApply = entry.fields;
        let meta;
        if (existing) {
            const existingMs = storedTimeMs(existing);
            if (entry.updatedMs <= existingMs) {
                if (!imageDecision.apply) {
                    if (entry.updatedMs === existingMs
                        && entry.eventId === existing.sync_event_id) {
                        counts.idempotent += 1;
                    } else {
                        counts.skippedOlder += 1;
                        counts.conflict += 1;
                    }
                    continue;
                }
                // Bản ghi cũ/bằng toàn cục nhưng ảnh mới hơn: chỉ áp
                // image + image_updated_at, không đè trường khác và
                // không đổi sync_updated_at/sync_source/sync_event_id.
                // stampMs null (tie-break cả hai không rõ mốc): chỉ áp
                // image, mốc ảnh giữ nguyên không rõ.
                fieldsToApply = { image: entry.fields.image };
                meta = imageDecision.stampMs
                    ? { image_updated_at: new Date(imageDecision.stampMs) }
                    : {};
            } else {
                // Bản ghi mới hơn toàn cục: áp trường khác; ảnh chỉ áp
                // khi mốc ảnh thắng, không thì giữ image + mốc ảnh cũ.
                meta = {
                    sync_updated_at: new Date(entry.updatedMs),
                    sync_source: payload.source,
                    sync_event_id: entry.eventId
                };
                if (imageDecision.apply) {
                    if (imageDecision.stampMs) {
                        meta.image_updated_at = new Date(imageDecision.stampMs);
                    }
                } else if ('image' in entry.fields) {
                    fieldsToApply = { ...entry.fields };
                    delete fieldsToApply.image;
                }
            }
        } else {
            if (!entry.fields.full_name) {
                counts.rejected += 1;
                noteError(entry.id, 'tạo mới từ đồng bộ cần full_name');
                continue;
            }
            // Người mới: áp tất cả, kể cả ảnh.
            meta = {
                sync_updated_at: new Date(entry.updatedMs),
                sync_source: payload.source,
                sync_event_id: entry.eventId
            };
            if (imageDecision.apply) {
                meta.image_updated_at = new Date(imageDecision.stampMs);
            }
        }
        queueWrite(entry.id, () => store.upsertMember(
            entry.id, fieldsToApply, meta, !existing
        ));
        if (cache) {
            cache.members.set(entry.id, {
                ...existing, id: entry.id, ...fieldsToApply, ...meta
            });
            cache.tombstones.delete(entry.id);
        }
        if (imageDecision.apply && imageDecision.counted) {
            counts.imageApplied += 1;
        }
        if (tombstone) queueWrite(entry.id, () => store.deleteTombstone(entry.id));
        if (existing) counts.updated += 1;
        else counts.created += 1;
        counts.applied += 1;
    }

    for (const entry of payload.deleted) {
        if (entry.confirmed !== true) {
            counts.rejected += 1;
            noteError(entry.id, 'xóa từ đồng bộ cần confirmed=true');
            continue;
        }
        const existing = await getMember(entry.id);
        const tombstone = await getTombstone(entry.id);
        if (existing && entry.updatedMs <= storedTimeMs(existing)) {
            if (entry.updatedMs === storedTimeMs(existing)
                && entry.eventId === existing.sync_event_id) {
                counts.idempotent += 1;
            } else {
                counts.skippedOlder += 1;
                counts.conflict += 1;
            }
            continue;
        }
        if (tombstone && entry.updatedMs <= storedTimeMs(tombstone)) {
            if (entry.updatedMs === storedTimeMs(tombstone)
                && entry.eventId === tombstone.sync_event_id) {
                counts.idempotent += 1;
            } else {
                counts.skippedOlder += 1;
                counts.conflict += 1;
            }
            continue;
        }
        if (existing) {
            queueWrite(entry.id, () => store.deleteMember(entry.id));
            counts.deleted += 1;
            counts.applied += 1;
            if (cache) cache.members.delete(entry.id);
        }
        const savedTombstone = {
            id: entry.id,
            sync_updated_at: new Date(entry.updatedMs),
            sync_source: payload.source,
            sync_event_id: entry.eventId,
            deleted_at: new Date()
        };
        queueWrite(entry.id, () => store.putTombstone(savedTombstone));
        counts.tombstoned += 1;
        if (cache) cache.tombstones.set(entry.id, savedTombstone);
    }

    await runQueuedWrites(writeOps);

    return {
        ok: true,
        source: payload.source,
        origin: payload.origin,
        mode: payload.mode,
        eventId: payload.eventId,
        counts,
        errors
    };
}

/** Chạy các ghi đã gom: song song tối đa 16 người, cùng người nối tiếp.
 *  Một ghi hụt không chặn các ghi khác; xong hết mới throw lỗi đầu tiên
 *  để bên gửi thử lại cả gói (LWW + event_id làm lần thử lại an toàn). */
async function runQueuedWrites(writeOps) {
    if (!writeOps.length) return;
    const byId = new Map();
    for (const op of writeOps) {
        if (!byId.has(op.id)) byId.set(op.id, []);
        byId.get(op.id).push(op.run);
    }
    const groups = [...byId.values()];
    let next = 0;
    let firstError = null;
    const worker = async () => {
        while (next < groups.length) {
            const group = groups[next];
            next += 1;
            for (const run of group) {
                try {
                    await run();
                } catch (error) {
                    if (!firstError) firstError = error;
                    break;
                }
            }
        }
    };
    await Promise.all(
        Array.from({ length: Math.min(16, groups.length) }, worker)
    );
    if (firstError) throw firstError;
}

/** Dữ liệu trả cho mode pull: toàn bộ thành viên + bia mộ. */
async function buildPullResponse(store, env = process.env) {
    const [members, tombstones] = await Promise.all([
        store.listMembers(),
        store.listTombstones()
    ]);
    return {
        ok: true,
        source: SYNC_SOURCE,
        origin: syncInstanceId(env),
        eventId: newSyncEventId(),
        sentAt: new Date().toISOString(),
        members: members.map(memberToSyncEntry),
        deleted: tombstones.map(tombstoneToSyncEntry)
    };
}

// Chỉ lấy trường đồng bộ cần (bỏ _id/__v và trường ngoài canonical)
// để gói pull/full và preload nhẹ hơn.
const MEMBER_SYNC_SELECT = [
    'id', ...CANONICAL_FIELDS,
    'sync_updated_at', 'image_updated_at', 'sync_source', 'sync_event_id'
].join(' ') + ' -_id';
const TOMBSTONE_SYNC_SELECT = 'id sync_updated_at sync_source sync_event_id -_id';

/** Store MongoDB thật từ hai model Member + MemberTombstone. */
function createMongoSyncStore(Member, MemberTombstone) {
    return {
        async preload(ids) {
            const [members, tombstones] = await Promise.all([
                Member.find({ id: { $in: ids } }).select(MEMBER_SYNC_SELECT).lean(),
                MemberTombstone.find({ id: { $in: ids } })
                    .select(TOMBSTONE_SYNC_SELECT).lean()
            ]);
            return {
                members: new Map(members.map(member => [String(member.id), member])),
                tombstones: new Map(tombstones.map(item => [String(item.id), item]))
            };
        },
        getMember: id => Member.findOne({ id }).select(MEMBER_SYNC_SELECT).lean(),
        getTombstone: id => MemberTombstone.findOne({ id })
            .select(TOMBSTONE_SYNC_SELECT).lean(),
        async upsertMember(id, fields, meta, isNew) {
            const set = { ...fields, ...meta };
            if (isNew && !set.sheet_source) {
                const numericId = Number(id);
                set.sheet_source = Number.isFinite(numericId) && numericId > 5000
                    ? 'dData'
                    : 'Data';
            }
            // updateOne thay findOneAndUpdate(new): không cần đọc lại
            // bản ghi vừa ghi (cache quyết định đã có sẵn).
            await Member.updateOne(
                { id },
                { $set: set },
                { upsert: true, runValidators: true }
            );
            return null;
        },
        deleteMember: id => Member.deleteOne({ id }),
        putTombstone: tombstone => MemberTombstone.updateOne(
            { id: tombstone.id },
            { $set: tombstone },
            { upsert: true, runValidators: true }
        ),
        deleteTombstone: id => MemberTombstone.deleteOne({ id }),
        listMembers: () => Member.find().select(MEMBER_SYNC_SELECT).lean(),
        listTombstones: () => MemberTombstone.find()
            .select(TOMBSTONE_SYNC_SELECT).lean(),
        // Full sync chỉ cần danh sách mã để đếm khớp/lệch, không tải
        // toàn bộ hồ sơ hai lần.
        listMemberIds: async () => {
            const rows = await Member.find().select('id -_id').lean();
            return rows.map(row => String(row.id));
        }
    };
}

/**
 * Gửi một gói tới MỌI đầu mối cấu hình. Không bao giờ throw: lỗi đồng bộ
 * không được làm hỏng thao tác chính, chỉ ghi log + trả trạng thái.
 * ok=true chỉ khi mọi đầu mối đều nhận (để quyết định xóa file ảnh cũ).
 */
async function sendSyncPayload(payload, options = {}) {
    const env = options.env || process.env;
    const secret = env.IMAGE_SYNC_SECRET || '';
    const peers = options.peers || syncPeerUrls(env);
    if (!secret || peers.length === 0) {
        return {
            ok: false, configured: false, peers: [],
            error: !secret ? 'Chưa đặt IMAGE_SYNC_SECRET' : 'Chưa cấu hình đầu mối đồng bộ'
        };
    }
    const fetchImpl = options.fetchImpl || fetch;
    const timeoutMs = options.timeoutMs
        || (payload.mode === 'full' || payload.mode === 'pull' ? 30000 : 8000);
    const results = await Promise.all(peers.map(async url => {
        try {
            const res = await fetchImpl(url, {
                method: 'POST',
                headers: {
                    'content-type': 'application/json',
                    'x-sync-secret': secret,
                    'x-image-sync-secret': secret
                },
                body: JSON.stringify(payload),
                signal: AbortSignal.timeout(timeoutMs)
            });
            let result = null;
            try {
                result = await res.json();
            } catch {
                result = null;
            }
            if (!res.ok) {
                console.error(`Đồng bộ sang ${url} bị từ chối (${res.status}):`,
                    result?.message || result?.error || '');
            }
            return {
                url, ok: res.ok, status: res.status, result,
                counts: result?.counts || null,
                error: res.ok ? null : (result?.message || `HTTP ${res.status}`)
            };
        } catch (error) {
            console.error(`Không đồng bộ được sang ${url}:`, error.message);
            return { url, ok: false, status: null, result: null, counts: null, error: error.message };
        }
    }));
    return {
        ok: results.every(peer => peer.ok),
        configured: true,
        peers: results,
        error: results.every(peer => peer.ok)
            ? null
            : results.filter(peer => !peer.ok)
                .map(peer => `${peer.url}: ${peer.error}`).join('; ')
    };
}

// --- Hàng đợi thử lại (SyncOutbox) -------------------------------------
// Gửi sang giaphatree hụt (mạng, 5xx, đầu mối đang ngủ...) thì xếp hàng
// bền vững trong MongoDB theo từng người + đầu mối, thử lại backoff
// 10 giây -> 30 phút. Lúc thử lại đọc bản MỚI NHẤT từ Member/tombstone
// nên không gửi bản cũ. Render và Vercel chung MongoDB nên chung hàng
// đợi; claim nguyên tử bằng next_attempt_at + lock_token chống hai nơi
// cùng gửi một mục (trùng vẫn vô hại nhờ LWW + sync_event_id).
const OUTBOX_INITIAL_DELAY_MS = 10000;
const OUTBOX_MAX_DELAY_MS = 30 * 60000;
const OUTBOX_LEASE_MS = 5 * 60000;
const OUTBOX_BATCH_LIMIT = 500;

function outboxBackoffMs(attempts) {
    const exponent = Math.max(0, Math.min(10, (attempts || 1) - 1));
    return Math.min(OUTBOX_MAX_DELAY_MS, OUTBOX_INITIAL_DELAY_MS * (2 ** exponent));
}

function payloadOutboxEntries(payload) {
    const entries = [];
    for (const member of payload.members || []) {
        entries.push({
            member_id: String(member.id), kind: 'upsert',
            event_id: String(member.eventId || payload.eventId || ''),
            sync_updated_at: member.updatedAt ? new Date(member.updatedAt) : null
        });
    }
    for (const deleted of payload.deleted || []) {
        entries.push({
            member_id: String(deleted.id), kind: 'delete',
            event_id: String(deleted.eventId || payload.eventId || ''),
            sync_updated_at: deleted.updatedAt ? new Date(deleted.updatedAt) : null
        });
    }
    return entries;
}

/** Hàng đợi trong bộ nhớ: dùng cho test, không dùng production. */
function createMemoryOutboxStore() {
    const rows = new Map();
    const keyOf = (peerUrl, memberId) => `${peerUrl}\n${memberId}`;
    return {
        rows,
        async enqueue(peerUrl, entries, error, now = new Date(),
            delayMs = OUTBOX_INITIAL_DELAY_MS) {
            let queued = 0;
            for (const entry of entries) {
                const key = keyOf(peerUrl, entry.member_id);
                const previous = rows.get(key);
                // Không để lần gửi cũ hụt đè mục của lần sửa mới hơn
                // đã xếp hàng trong lúc gửi.
                const previousMs = previous?.sync_updated_at
                    ? new Date(previous.sync_updated_at).getTime() : 0;
                const entryMs = entry.sync_updated_at
                    ? new Date(entry.sync_updated_at).getTime() : 0;
                if (previous && previousMs > entryMs) continue;
                rows.set(key, {
                    _id: previous?._id || key,
                    peer_url: peerUrl,
                    ...entry,
                    attempts: 0,
                    next_attempt_at: new Date(now.getTime() + delayMs),
                    lock_token: '',
                    last_error: String(error || '').slice(0, 500)
                });
                queued += 1;
            }
            return queued;
        },
        async clear(peerUrl, entries) {
            let cleared = 0;
            for (const entry of entries) {
                const key = keyOf(peerUrl, entry.member_id);
                const row = rows.get(key);
                if (!row) continue;
                const queuedMs = row.sync_updated_at
                    ? new Date(row.sync_updated_at).getTime() : 0;
                const sentMs = entry.sync_updated_at
                    ? new Date(entry.sync_updated_at).getTime() : 0;
                if (queuedMs <= sentMs) {
                    rows.delete(key);
                    cleared += 1;
                }
            }
            return cleared;
        },
        async claimDue(now = new Date(), limit = OUTBOX_BATCH_LIMIT) {
            const token = newSyncEventId();
            const claimed = [];
            for (const row of rows.values()) {
                if (claimed.length >= limit) break;
                if (new Date(row.next_attempt_at).getTime() > now.getTime()) continue;
                row.lock_token = token;
                row.next_attempt_at = new Date(now.getTime() + OUTBOX_LEASE_MS);
                claimed.push({ ...row });
            }
            return claimed;
        },
        async complete(entry) {
            const key = keyOf(entry.peer_url, entry.member_id);
            const row = rows.get(key);
            if (row && row.lock_token === entry.lock_token
                && row.event_id === entry.event_id) {
                rows.delete(key);
                return true;
            }
            return false;
        },
        async fail(entry, error, nextAttemptAt) {
            const key = keyOf(entry.peer_url, entry.member_id);
            const row = rows.get(key);
            if (row && row.lock_token === entry.lock_token
                && row.event_id === entry.event_id) {
                row.attempts = (row.attempts || 0) + 1;
                row.next_attempt_at = nextAttemptAt;
                row.lock_token = '';
                row.last_error = String(error || '').slice(0, 500);
                return true;
            }
            return false;
        },
        async completeMany(entries) {
            let done = 0;
            for (const entry of entries) {
                if (await this.complete(entry)) done += 1;
            }
            return done;
        },
        async failMany(entries, error, nextAttemptAtOf) {
            let done = 0;
            for (const entry of entries) {
                if (await this.fail(entry, error, nextAttemptAtOf(entry))) {
                    done += 1;
                }
            }
            return done;
        },
        count: async () => rows.size
    };
}

/** Hàng đợi MongoDB thật từ model SyncOutbox. */
function createMongoOutboxStore(SyncOutbox) {
    return {
        async enqueue(peerUrl, entries, error, now = new Date(),
            delayMs = OUTBOX_INITIAL_DELAY_MS) {
            if (!entries.length) return 0;
            const nextAttemptAt = new Date(now.getTime() + delayMs);
            try {
                await SyncOutbox.bulkWrite(entries.map(entry => ({
                    updateOne: {
                        // Chỉ ghi đè mục cũ hơn/bằng: lần gửi cũ hụt
                        // không được đè mục của lần sửa mới hơn đã xếp
                        // hàng trong lúc gửi. Mục mới hơn làm filter
                        // trượt và upsert chạm unique index (11000) —
                        // đúng ý muốn giữ mục mới, bỏ qua lỗi trùng đó.
                        filter: {
                            peer_url: peerUrl,
                            member_id: entry.member_id,
                            $or: [
                                { sync_updated_at: null },
                                {
                                    sync_updated_at: {
                                        $lte: entry.sync_updated_at
                                            || new Date(0)
                                    }
                                }
                            ]
                        },
                        update: {
                            $set: {
                                kind: entry.kind,
                                event_id: entry.event_id,
                                sync_updated_at: entry.sync_updated_at,
                                attempts: 0,
                                next_attempt_at: nextAttemptAt,
                                lock_token: '',
                                last_error: String(error || '').slice(0, 500)
                            }
                        },
                        upsert: true
                    }
                })), { ordered: false });
            } catch (bulkError) {
                const writeErrors = bulkError.writeErrors || [];
                const onlyDuplicates = writeErrors.length > 0
                    && writeErrors.every(item => item.code === 11000);
                if (!onlyDuplicates) throw bulkError;
            }
            return entries.length;
        },
        async clear(peerUrl, entries) {
            if (!entries.length) return 0;
            const result = await SyncOutbox.bulkWrite(entries.map(entry => ({
                deleteOne: {
                    filter: {
                        peer_url: peerUrl,
                        member_id: entry.member_id,
                        $or: [
                            { sync_updated_at: null },
                            {
                                sync_updated_at: {
                                    $lte: entry.sync_updated_at || new Date(0)
                                }
                            }
                        ]
                    }
                }
            })), { ordered: false });
            return result.deletedCount || 0;
        },
        async claimDue(now = new Date(), limit = OUTBOX_BATCH_LIMIT) {
            const due = await SyncOutbox.find({ next_attempt_at: { $lte: now } })
                .select('_id').sort({ next_attempt_at: 1 }).limit(limit).lean();
            if (!due.length) return [];
            const token = newSyncEventId();
            const leaseUntil = new Date(now.getTime() + OUTBOX_LEASE_MS);
            // Claim hàng loạt nguyên tử từng bản ghi: updateMany chỉ
            // đổi được mục còn đến hạn; nơi khác claim trước thì mục
            // đó đã có hạn thuê tương lai nên không bị đổi nữa. Đọc
            // lại theo lock_token riêng của lần claim này.
            await SyncOutbox.updateMany(
                {
                    _id: { $in: due.map(row => row._id) },
                    next_attempt_at: { $lte: now }
                },
                { $set: { next_attempt_at: leaseUntil, lock_token: token } }
            );
            return SyncOutbox.find({ lock_token: token }).lean();
        },
        async complete(entry) {
            const result = await SyncOutbox.deleteOne({
                _id: entry._id,
                lock_token: entry.lock_token,
                event_id: entry.event_id
            });
            return result.deletedCount > 0;
        },
        async fail(entry, error, nextAttemptAt) {
            const result = await SyncOutbox.updateOne(
                {
                    _id: entry._id,
                    lock_token: entry.lock_token,
                    event_id: entry.event_id
                },
                {
                    $inc: { attempts: 1 },
                    $set: {
                        next_attempt_at: nextAttemptAt,
                        lock_token: '',
                        last_error: String(error || '').slice(0, 500)
                    }
                }
            );
            return result.modifiedCount > 0;
        },
        async completeMany(entries) {
            if (!entries.length) return 0;
            const result = await SyncOutbox.bulkWrite(entries.map(entry => ({
                deleteOne: {
                    filter: {
                        _id: entry._id,
                        lock_token: entry.lock_token,
                        event_id: entry.event_id
                    }
                }
            })), { ordered: false });
            return result.deletedCount || 0;
        },
        async failMany(entries, error, nextAttemptAtOf) {
            if (!entries.length) return 0;
            const result = await SyncOutbox.bulkWrite(entries.map(entry => ({
                updateOne: {
                    filter: {
                        _id: entry._id,
                        lock_token: entry.lock_token,
                        event_id: entry.event_id
                    },
                    update: {
                        $inc: { attempts: 1 },
                        $set: {
                            next_attempt_at: nextAttemptAtOf(entry),
                            lock_token: '',
                            last_error: String(error || '').slice(0, 500)
                        }
                    }
                }
            })), { ordered: false });
            return result.modifiedCount || 0;
        },
        count: () => SyncOutbox.countDocuments()
    };
}

let defaultOutboxStore = null;
function resolveOutboxStore(options = {}) {
    if (options.outbox === false) return null;
    if (options.outboxStore) return options.outboxStore;
    try {
        const mongoose = require('mongoose');
        if (mongoose.connection.readyState !== 1) return null;
        if (!defaultOutboxStore) {
            defaultOutboxStore = createMongoOutboxStore(require('../models/SyncOutbox'));
        }
        return defaultOutboxStore;
    } catch (error) {
        console.error('Không mở được hàng đợi đồng bộ:', error.message);
        return null;
    }
}

function resolveMemberStore(options = {}) {
    if (options.store) return options.store;
    const Member = require('../models/Member');
    const MemberTombstone = require('../models/MemberTombstone');
    return createMongoSyncStore(Member, MemberTombstone);
}

// Hẹn thử lại ngay trong tiến trình khi đến hạn backoff đầu tiên,
// thay vì chờ worker mỗi phút: hụt thoáng qua tự lành sau ~10 giây.
// Timer unref + gộp nhiều lần hẹn thành một; không đánh thức Render
// (chỉ chạy khi tiến trình đang thức; Render ngủ thì worker lúc thức
// dậy + hàng đợi chung MongoDB vẫn xử lý, Vercel dựa vào Render đó).
let outboxRetryTimer = null;
function scheduleOutboxRetry(options = {}, delayMs = OUTBOX_INITIAL_DELAY_MS) {
    if (options.scheduleRetry === false || outboxRetryTimer) return;
    outboxRetryTimer = setTimeout(() => {
        outboxRetryTimer = null;
        const { onSynced, schedule, ...retryOptions } = options;
        processSyncOutbox(retryOptions).catch(error => {
            console.error('Lỗi thử lại đồng bộ theo hẹn:', error.message);
        });
    }, delayMs);
    if (outboxRetryTimer.unref) outboxRetryTimer.unref();
}

/** Chạy tác vụ nền sau phản hồi: Vercel dùng waitUntil để hàm không
 *  bị đóng băng giữa chừng; Render tiến trình dài hạn chạy thẳng. */
function scheduleBackground(task, options = {}) {
    const guarded = Promise.resolve(task).catch(error => {
        console.error('Lỗi đồng bộ nền:', error.message);
    });
    if (options.schedule) {
        options.schedule(guarded);
        return guarded;
    }
    if (process.env.VERCEL) {
        try {
            require('@vercel/functions').waitUntil(guarded);
        } catch {
            // Không có waitUntil: tác vụ vẫn chạy, hàng đợi bền vững
            // là lưới an toàn nếu tiến trình bị đóng băng.
        }
    }
    return guarded;
}

/**
 * Gửi gói + xếp hàng thử lại cho đầu mối gửi hụt; đầu mối nhận được thì
 * xóa mục chờ cũ của đúng những người đó. Không throw vì lỗi hàng đợi.
 */
async function sendWithOutbox(payload, options = {}) {
    const result = await sendSyncPayload(payload, options);
    result.queued = false;
    result.queuedCount = 0;
    if (!result.configured || payload.mode === 'pull') return result;
    const outbox = resolveOutboxStore(options);
    if (!outbox) return result;
    const entries = payloadOutboxEntries(payload);
    if (!entries.length) return result;
    try {
        for (const peer of result.peers) {
            if (peer.ok) {
                await outbox.clear(peer.url, entries);
            } else {
                result.queuedCount += await outbox.enqueue(
                    peer.url, entries, peer.error || result.error
                );
            }
        }
        result.queued = result.queuedCount > 0;
        if (result.queued) scheduleOutboxRetry(options);
    } catch (error) {
        console.error('Không xếp hàng thử lại đồng bộ được:', error.message);
        result.queueError = error.message;
    }
    return result;
}

// Xếp hàng trước, gửi nền ngay sau: hạn thử lại dự phòng nếu tiến
// trình chết trước khi gửi nền xong (worker nơi còn lại nhặt được).
const QUEUE_FIRST_SAFETY_DELAY_MS = 15000;

/**
 * Đường sửa một người: xếp hàng bền vững vào sync_outbox TRƯỚC (một
 * bulkWrite) rồi trả lời ngay, gửi sang giaphatree ở nền ngay lập tức
 * (không chờ hạn dự phòng). Phản hồi không còn chờ fetch sang đầu mối
 * (thường vài trăm ms, hụt thì tới timeout 8 giây) + xóa hàng đợi;
 * không mất sửa vì mục đã nằm trong MongoDB trước khi trả lời, gửi
 * nền hụt thì backoff thử lại như cũ, tiến trình chết thì worker
 * Render/Vercel còn lại xử lý mục đến hạn. onSynced chạy khi mọi đầu
 * mối đã nhận (vd xóa file ảnh cũ). Chưa cấu hình/hàng đợi không dùng
 * được thì quay về gửi thẳng chờ kết quả như trước.
 */
async function queueSyncPayload(payload, options = {}) {
    const env = options.env || process.env;
    const peers = options.peers || syncPeerUrls(env);
    if (!env.IMAGE_SYNC_SECRET || peers.length === 0) {
        return {
            ok: false, configured: false, queued: false, queuedCount: 0,
            background: false, peers: [],
            error: !env.IMAGE_SYNC_SECRET
                ? 'Chưa đặt IMAGE_SYNC_SECRET'
                : 'Chưa cấu hình đầu mối đồng bộ'
        };
    }
    const entries = payloadOutboxEntries(payload);
    const outbox = entries.length ? resolveOutboxStore(options) : null;
    if (!outbox) {
        const result = await sendWithOutbox(payload, options);
        if (result.ok && options.onSynced) await options.onSynced(result);
        return { ...result, background: false };
    }
    try {
        await Promise.all(peers.map(url => outbox.enqueue(
            url, entries, '', new Date(), QUEUE_FIRST_SAFETY_DELAY_MS
        )));
    } catch (error) {
        console.error('Không xếp hàng đồng bộ trước được, gửi thẳng:',
            error.message);
        const result = await sendWithOutbox(payload, options);
        if (result.ok && options.onSynced) await options.onSynced(result);
        return { ...result, background: false, queueError: error.message };
    }
    scheduleBackground((async () => {
        const result = await sendWithOutbox(payload, options);
        if (result.ok && options.onSynced) await options.onSynced(result);
        return result;
    })(), options);
    return {
        ok: false, configured: true, queued: true,
        queuedCount: entries.length * peers.length,
        background: true, peers: [], error: null
    };
}

/**
 * Xử lý các mục đến hạn thử lại: gom theo đầu mối, đọc bản mới nhất của
 * từng người (thành viên hoặc bia mộ, cái nào mới hơn) rồi gửi một gói.
 * Thành công xóa mục; hụt nữa tăng attempts + backoff. Không throw.
 */
async function processSyncOutbox(options = {}) {
    const env = options.env || process.env;
    const report = { claimed: 0, sent: 0, failed: 0, skipped: 0, peers: [] };
    if (!env.IMAGE_SYNC_SECRET) return { ...report, configured: false };
    const outbox = resolveOutboxStore(options);
    if (!outbox) return { ...report, configured: true, unavailable: true };
    const now = options.now || new Date();
    let claimed;
    try {
        claimed = await outbox.claimDue(now, options.limit || OUTBOX_BATCH_LIMIT);
    } catch (error) {
        console.error('Không đọc được hàng đợi đồng bộ:', error.message);
        return { ...report, configured: true, error: error.message };
    }
    report.claimed = claimed.length;
    if (!claimed.length) return { ...report, configured: true };

    const store = resolveMemberStore(options);
    const byPeer = new Map();
    for (const entry of claimed) {
        if (!byPeer.has(entry.peer_url)) byPeer.set(entry.peer_url, []);
        byPeer.get(entry.peer_url).push(entry);
    }

    // Các đầu mối độc lập nhau: xử lý song song (thường chỉ giaphatree).
    await Promise.all([...byPeer].map(async ([peerUrl, entries]) => {
        const ids = entries.map(entry => String(entry.member_id));
        let membersById;
        let tombstonesById;
        if (store.preload) {
            const preloaded = await store.preload(ids);
            membersById = preloaded.members;
            tombstonesById = preloaded.tombstones;
        } else {
            membersById = new Map();
            tombstonesById = new Map();
            for (const id of ids) {
                const [member, tombstone] = await Promise.all([
                    store.getMember(id), store.getTombstone(id)
                ]);
                if (member) membersById.set(id, member);
                if (tombstone) tombstonesById.set(id, tombstone);
            }
        }
        const memberEntries = [];
        const deletedEntries = [];
        const obsolete = [];
        for (const entry of entries) {
            const id = String(entry.member_id);
            const member = membersById.get(id);
            const tombstone = tombstonesById.get(id);
            if (member && (!tombstone
                || storedTimeMs(member) >= storedTimeMs(tombstone))) {
                memberEntries.push(memberToSyncEntry(member));
            } else if (tombstone) {
                deletedEntries.push(tombstoneToSyncEntry(tombstone));
            } else {
                obsolete.push(entry);
            }
        }
        if (obsolete.length) {
            report.skipped += outbox.completeMany
                ? await outbox.completeMany(obsolete)
                : (await Promise.all(
                    obsolete.map(entry => outbox.complete(entry))
                )).filter(Boolean).length;
        }
        const active = entries.filter(entry => !obsolete.includes(entry));
        if (!active.length) return;
        const payload = buildSyncPayload({
            mode: deletedEntries.length ? 'delete' : 'upsert',
            members: memberEntries,
            deleted: deletedEntries,
            env
        });
        const sent = await sendSyncPayload(payload, {
            ...options, peers: [peerUrl], timeoutMs: options.timeoutMs || 30000
        });
        const peerResult = sent.peers[0] || { ok: false, error: sent.error };
        if (peerResult.ok) {
            report.sent += outbox.completeMany
                ? await outbox.completeMany(active)
                : (await Promise.all(
                    active.map(entry => outbox.complete(entry))
                )).filter(Boolean).length;
        } else {
            const nextAttemptAtOf = entry => new Date(
                now.getTime() + outboxBackoffMs((entry.attempts || 0) + 1)
            );
            report.failed += outbox.failMany
                ? await outbox.failMany(active, peerResult.error, nextAttemptAtOf)
                : (await Promise.all(active.map(entry => outbox.fail(
                    entry, peerResult.error, nextAttemptAtOf(entry)
                )))).filter(Boolean).length;
            if (report.failed) scheduleOutboxRetry(options,
                outboxBackoffMs(Math.min(
                    ...active.map(entry => (entry.attempts || 0) + 1)
                )));
        }
        report.peers.push({
            url: peerUrl, ok: peerResult.ok,
            count: active.length, error: peerResult.error || null
        });
    }));
    return { ...report, configured: true };
}

let outboxWorkerTimer = null;
/** Worker thử lại mỗi phút (Render chạy dài hạn; Vercel serverless vẫn
 *  xếp hàng vào cùng MongoDB để Render xử lý). Chỉ một timer mỗi tiến trình. */
function startSyncOutboxWorker(options = {}) {
    if (outboxWorkerTimer) return outboxWorkerTimer;
    const intervalMs = options.intervalMs || 60000;
    const tick = async () => {
        try {
            const mongoose = require('mongoose');
            if (mongoose.connection.readyState !== 1) return;
            const report = await processSyncOutbox(options);
            if (report.claimed) {
                console.log(
                    `Hàng đợi đồng bộ: thử lại ${report.claimed}, `
                    + `gửi được ${report.sent}, còn hụt ${report.failed}`
                );
            }
        } catch (error) {
            console.error('Lỗi worker hàng đợi đồng bộ:', error.message);
        }
    };
    outboxWorkerTimer = setInterval(tick, intervalMs);
    if (outboxWorkerTimer.unref) outboxWorkerTimer.unref();
    tick();
    return outboxWorkerTimer;
}

async function pushMembersToPeers(members, options = {}) {
    const list = (members || []).filter(Boolean);
    if (!list.length) return { ok: true, configured: isMemberSyncConfigured(options.env), peers: [], error: null, queued: false, queuedCount: 0 };
    return sendWithOutbox(
        buildSyncPayload({ mode: 'upsert', members: list, env: options.env }),
        options
    );
}

/** Báo xóa một người (confirmed) kèm các thành viên liên quan vừa sửa. */
async function pushDeleteToPeers(deletedEntry, relatedMembers = [], options = {}) {
    return sendWithOutbox(
        buildSyncPayload({
            mode: 'delete',
            members: (relatedMembers || []).filter(Boolean),
            deleted: [deletedEntry],
            env: options.env
        }),
        options
    );
}

/** Như pushMembersToPeers nhưng xếp hàng trước + gửi nền (đường sửa
 *  một người): trả lời nhanh, vẫn bền vững nhờ sync_outbox. */
async function queueMembersToPeers(members, options = {}) {
    const list = (members || []).filter(Boolean);
    if (!list.length) return { ok: true, configured: isMemberSyncConfigured(options.env), peers: [], error: null, queued: false, queuedCount: 0, background: false };
    return queueSyncPayload(
        buildSyncPayload({ mode: 'upsert', members: list, env: options.env }),
        options
    );
}

/** Như pushDeleteToPeers nhưng xếp hàng trước + gửi nền. */
async function queueDeleteToPeers(deletedEntry, relatedMembers = [], options = {}) {
    return queueSyncPayload(
        buildSyncPayload({
            mode: 'delete',
            members: (relatedMembers || []).filter(Boolean),
            deleted: [deletedEntry],
            env: options.env
        }),
        options
    );
}

/** Push toàn bộ (full) từ store: mọi thành viên + bia mộ. Thiếu người ở
 *  phía bên kia không bị xóa (full không phải replace-all). */
async function pushFullToPeers(store, options = {}) {
    const [members, tombstones] = await Promise.all([
        store.listMembers(),
        store.listTombstones()
    ]);
    return sendWithOutbox(
        buildSyncPayload({
            mode: 'full', members, deleted: tombstones, env: options.env
        }),
        { ...options, store }
    );
}

/**
 * Đồng bộ toàn bộ với từng đầu mối: pull về áp dụng LWW trước, rồi push
 * full trạng thái đã gộp. Trả báo cáo từng peer: khớp / chỉ-family /
 * chỉ-peer / applied / conflict + counts phía push.
 */
async function fullSyncWithPeers(store, options = {}) {
    const env = options.env || process.env;
    const peers = options.peers || syncPeerUrls(env);
    if (!env.IMAGE_SYNC_SECRET || peers.length === 0) {
        return {
            ok: false, configured: false, peers: [],
            error: !env.IMAGE_SYNC_SECRET
                ? 'Chưa đặt IMAGE_SYNC_SECRET'
                : 'Chưa cấu hình đầu mối đồng bộ'
        };
    }
    const peerReports = [];
    for (const url of peers) {
        // Chỉ cần mã người để đếm khớp/lệch; lấy song song với pull
        // thay vì tải toàn bộ hồ sơ nối tiếp trước đó.
        const [localIdList, pullSent] = await Promise.all([
            store.listMemberIds
                ? store.listMemberIds()
                : store.listMembers()
                    .then(rows => rows.map(member => String(member.id))),
            sendSyncPayload(
                buildSyncPayload({ mode: 'pull', env }),
                { ...options, peers: [url] }
            )
        ]);
        const localIds = new Set(localIdList);
        const pullPeer = pullSent.peers[0] || { ok: false, error: pullSent.error };
        const report = {
            url,
            pull: { ok: pullPeer.ok, error: pullPeer.error || null, counts: null },
            push: { ok: false, error: null, counts: null },
            matched: null, onlyFamily: null, onlyPeer: null,
            applied: 0, conflict: 0
        };
        if (pullPeer.ok && pullPeer.result) {
            const pulled = pullPeer.result;
            const pulledMembers = Array.isArray(pulled.members) ? pulled.members : [];
            const pulledIds = new Set(pulledMembers.map(member => String(member.id)));
            report.matched = [...localIds].filter(id => pulledIds.has(id)).length;
            report.onlyFamily = [...localIds].filter(id => !pulledIds.has(id)).length;
            report.onlyPeer = [...pulledIds].filter(id => !localIds.has(id)).length;
            try {
                const appliedResult = await applySyncPayload({
                    source: pulled.source === 'family-app' ? 'family-app' : 'giaphatree',
                    origin: pulled.origin || url,
                    mode: 'full',
                    eventId: pulled.eventId || newSyncEventId(),
                    sentAt: pulled.sentAt,
                    // Thiếu eventId từng người: suy ra ổn định từ updatedAt
                    // để pull lại lần sau là idempotent, không báo conflict giả.
                    members: pulledMembers.map(member => ({
                        ...member,
                        eventId: member.eventId
                            || `pull:${member.id}:${member.updatedAt}`
                    })),
                    deleted: (Array.isArray(pulled.deleted) ? pulled.deleted : [])
                        .map(entry => ({
                            ...entry,
                            eventId: entry.eventId
                                || `pull-delete:${entry.id}:${entry.updatedAt}`
                        }))
                }, store);
                report.pull.counts = appliedResult.counts;
                report.pull.errors = appliedResult.errors;
                report.applied = appliedResult.counts.applied;
                report.conflict = appliedResult.counts.conflict;
            } catch (error) {
                report.pull.ok = false;
                report.pull.error = `Dữ liệu pull không hợp lệ: ${error.message}`;
            }
        }
        const pushSent = await pushFullToPeers(store, { ...options, peers: [url] });
        const pushPeer = pushSent.peers[0] || { ok: false, error: pushSent.error };
        report.push = {
            ok: pushPeer.ok,
            error: pushPeer.error || null,
            counts: pushPeer.counts || null,
            queued: Boolean(pushSent.queued),
            queuedCount: pushSent.queuedCount || 0
        };
        report.ok = report.pull.ok && report.push.ok;
        peerReports.push(report);
    }
    const first = peerReports[0] || {};
    return {
        ok: peerReports.every(peer => peer.ok),
        configured: true,
        // Số liệu peer đầu tiên (thường chỉ có giaphatree) để UI đọc nhanh.
        matched: first.matched ?? null,
        onlyFamily: first.onlyFamily ?? null,
        onlyPeer: first.onlyPeer ?? null,
        onlyGiaphatree: first.onlyPeer ?? null,
        applied: peerReports.reduce((sum, peer) => sum + (peer.applied || 0), 0),
        conflict: peerReports.reduce((sum, peer) => sum + (peer.conflict || 0), 0),
        peers: peerReports
    };
}

/** Kiểm tra khóa đồng bộ từ header (x-sync-secret hoặc header cũ). */
function isValidSyncSecret(req, env = process.env) {
    const secret = env.IMAGE_SYNC_SECRET || '';
    if (!secret) return false;
    return safeEqual(req.header('x-sync-secret'), secret)
        || safeEqual(req.header('x-image-sync-secret'), secret);
}

module.exports = {
    CANONICAL_FIELDS,
    SYNC_SOURCE,
    DEFAULT_PEER_URL,
    EPOCH_ISO,
    newSyncEventId,
    localSyncStamp,
    localImageStamp,
    stripSyncFields,
    syncInstanceId,
    normalizePeerUrl,
    syncPeerUrls,
    isMemberSyncConfigured,
    validateSyncFields,
    validateSyncPayload,
    parseImageUpdatedAt,
    decideImageApply,
    decideLegacyImageSync,
    memberToSyncFields,
    memberToSyncEntry,
    tombstoneToSyncEntry,
    buildSyncPayload,
    applySyncPayload,
    buildPullResponse,
    createMongoSyncStore,
    createMemoryOutboxStore,
    createMongoOutboxStore,
    outboxBackoffMs,
    sendSyncPayload,
    sendWithOutbox,
    processSyncOutbox,
    startSyncOutboxWorker,
    pushMembersToPeers,
    pushDeleteToPeers,
    queueSyncPayload,
    queueMembersToPeers,
    queueDeleteToPeers,
    pushFullToPeers,
    fullSyncWithPeers,
    isValidSyncSecret
};
