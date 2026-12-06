const express = require('express');
const router = express.Router();
const Member = require('../models/Member');
const MemberSequence = require('../models/MemberSequence');
const ArchiveItem = require('../models/ArchiveItem');
const ClanBookContent = require('../models/ClanBookContent');
const DeploymentVersion = require('../models/DeploymentVersion');
const {
    emptyClanBookContent,
    normalizeClanBookContent
} = require('../utils/clan-book-content');
const {
    formatDeploymentVersion,
    getLatestProductionDeployment,
    getVercelDeployments,
    countSuccessfulDeploymentsSince,
    countObservedDeployments
} = require('../utils/vercel-deployment-version');
const {
    MEMBER_SHEET_ID_BOUNDARY,
    getMemberSheetName,
    isSpouseMember,
    getMemberSequenceFloor,
    findMemberSheetRows,
    orderMembersBySheetRows,
    classifyMembersBySheetIds
} = require('../utils/member-sheets');
const { getSpouseSequenceFloor, isValidSpouseMemberId } = require('../utils/member-id');
const { syncArchiveItemsToSheet, ARCHIVE_SHEET_NAME } = require('../utils/archive-sheets');
const { ensureBiographyHeaders } = require('../utils/biography-sheets');
const Post = require('../models/Post'); // Thêm Model Post
const ContributionRequest = require('../models/ContributionRequest');
const fs = require('fs');
const axios = require('axios');
const { exportToGEDCOM } = require('../utils/api');
const { normalizeImagePath } = require('../utils/image-path');
const { extractMemberImagePublicId } = require('../utils/cloudinary-member-image');
const {
    describeMemberImageChange,
    shortenMemberImageUrlsInDescription
} = require('../utils/member-activity');
const { validateGenealogy } = require('../utils/genealogy-validation');
const { toGenealogyDiagnosticsCsv } = require('../utils/genealogy-report');
const { hasMemberIdentity, validateReplacementMembers } = require('../utils/import-safety');
const { canEditMember, canCreateMember } = require('../utils/member-permissions');
const {
    answerGenealogyQuestion,
    getRelevantGenealogyMembers,
    isUnsupportedGenealogyAnswer
} = require('../utils/genealogy-assistant');
const { answerWithOpenAI } = require('../utils/openai-genealogy');
const { findRelationship } = require('../utils/genealogy-relationships');
const { areBloodRelated } = require('../utils/blood-relationship');
const auth = require('../middleware/auth');
const { cloudinary } = require('../middleware/cloudinary');
const { waitUntil } = require('@vercel/functions');

// --- FIX: Safe Require cho csv-parse (Tránh sập server nếu thiếu thư viện) ---
let parse;
try {
    parse = require('csv-parse/sync').parse;
} catch (e) {
    console.warn('⚠️ CẢNH BÁO: Chưa cài đặt "csv-parse". Tính năng Import Google Sheets sẽ không hoạt động.');
}

// --- Safe Require cho googleapis ---
let google;
try {
    const googleApis = require('googleapis');
    google = googleApis.google;
} catch (e) {
    console.warn('⚠️ CẢNH BÁO: Chưa cài đặt "googleapis".');
}

const mongoose = require('mongoose');

console.log('✅ API Router đang khởi động...'); // Log kiểm tra phiên bản mới

// Nạp importers an toàn (nếu lỗi thì tính năng import file sẽ báo lỗi, nhưng web vẫn chạy)
let importCSV, importExcel, importGedcom;
try {
    const importers = require('../utils/importers');
    importCSV = importers.importCSV;
    importExcel = importers.importExcel;
    importGedcom = importers.importGedcom;
} catch (e) {
    console.error('❌ Lỗi nạp importers:', e.message);
    const dummyImporter = async () => { throw new Error('Module importers lỗi: ' + e.message); };
    importCSV = importExcel = importGedcom = dummyImporter;
}

// Xử lý riêng cho Middleware
let uploadMemberPhoto, uploadFile;
try {
    ({ uploadMemberPhoto, uploadFile } = require('../middleware/upload'));
} catch (e) {
    const passThroughUpload = { single: () => (req, res, next) => next() };
    uploadMemberPhoto = uploadFile = passThroughUpload;
    console.error('Lỗi upload:', e.message);
}

// --- Activity Model & Helper ---
const ActivitySchema = new mongoose.Schema({
    actor_name: String,
    actor_role: String,
    action_type: { type: String, enum: ['create', 'update', 'delete'] },
    description: String,
    created_at: { type: Date, default: Date.now }
});
const Activity = mongoose.models.Activity || mongoose.model('Activity', ActivitySchema);
const VisitCounterSchema = new mongoose.Schema({
    _id: { type: String, default: 'site' },
    count: { type: Number, default: 0 }
}, { collection: 'visit_counters' });
const VisitCounter = mongoose.models.VisitCounter
    || mongoose.model('VisitCounter', VisitCounterSchema);

const logToDB = async (req, action, description) => {
    try {
        const actor_name = (req.user && req.user.username) ? req.user.username : 'Unknown';
        const actor_role = (req.user && req.user.role) ? req.user.role : 'viewer';
        const actorPhrase = `${actor_name} đã `;
        const actorPrefix = `${actor_name.toLocaleLowerCase('vi') === 'admin' ? 'Admin' : actor_name} đã `;
        const loggedDescription = description.toLocaleLowerCase('vi').startsWith(actorPhrase.toLocaleLowerCase('vi'))
            ? `${actorPrefix}${description.slice(actorPhrase.length)}`
            : `${actorPrefix}${description}`;
        await Activity.create({ actor_name, actor_role, action_type: action, description: loggedDescription });
    } catch (e) {
        console.error('Log Error:', e);
    }
};

const formatMemberDetails = async member => {
    const fields = [
        ['gender', 'giới tính'],
        ['birth_date', 'ngày sinh'],
        ['death_date', 'ngày mất âm lịch'],
        ['is_live', 'trạng thái'],
        ['fid', 'cha'],
        ['mid', 'mẹ'],
        ['pid', 'vợ/chồng'],
        ['generation', 'đời thứ'],
        ['order', 'thứ tự con'],
        ['branch', 'phái'],
        ['address', 'địa chỉ'],
        ['phone', 'số điện thoại'],
        ['job', 'nghề nghiệp'],
        ['note', 'ghi chú'],
        ['image', 'ảnh đại diện']
    ];
    const relationIds = fields
        .filter(([field]) => ['fid', 'mid', 'pid'].includes(field))
        .map(([field]) => member[field])
        .filter(value => value != null && String(value).trim() !== '')
        .map(String);
    let relationNames = new Map();
    if (relationIds.length > 0) {
        try {
            const relatedMembers = await Member.find({ id: { $in: relationIds } }).select('id full_name').lean();
            relationNames = new Map(relatedMembers.map(related => [String(related.id), related.full_name]));
        } catch (error) {
            console.error('Lỗi tra cứu quan hệ khi ghi lịch sử thành viên:', error);
        }
    }

    const values = fields.flatMap(([field, label]) => {
        const value = member[field];
        if (field === 'is_live') {
            const isLive = value === true || value === 1 || value === '1' || value === 'true';
            return [`${label}: ${isLive ? 'Còn sống' : 'Đã mất'}`];
        }
        if (field === 'image') {
            return value ? [`${label}: đã có ảnh`] : [];
        }
        if (['fid', 'mid', 'pid'].includes(field)) {
            if (value == null || String(value).trim() === '') return [];
            return [`${label}: ${relationNames.get(String(value)) || value}`];
        }
        if (value == null || String(value).trim() === '') return [];
        return [`${label}: ${String(value).trim()}`];
    });

    return values.length ? ` (${values.join('; ')})` : '';
};

const logMemberChanges = async (req, before, after) => {
    const fields = [
        ['full_name', 'họ tên'],
        ['gender', 'giới tính'],
        ['birth_date', 'ngày sinh'],
        ['death_date', 'ngày mất âm lịch'],
        ['is_live', 'trạng thái'],
        ['fid', 'cha'],
        ['mid', 'mẹ'],
        ['pid', 'vợ/chồng'],
        ['generation', 'đời thứ'],
        ['order', 'thứ tự con'],
        ['branch', 'phái'],
        ['address', 'địa chỉ'],
        ['phone', 'số điện thoại'],
        ['job', 'nghề nghiệp'],
        ['note', 'ghi chú'],
        ['image', 'ảnh đại diện']
    ];
    const normalize = (field, value) => {
        if (field === 'is_live') {
            return value === true || value === 1 || value === '1' || value === 'true';
        }
        return value == null ? '' : String(value).trim();
    };
    const changedFields = fields.filter(([field]) =>
        normalize(field, before[field]) !== normalize(field, after[field])
    );

    if (changedFields.length === 0) return;

    const relationIds = changedFields
        .filter(([field]) => ['fid', 'mid', 'pid'].includes(field))
        .flatMap(([field]) => [before[field], after[field]])
        .filter(value => value != null && String(value).trim() !== '')
        .map(String);
    let relationNames = new Map();
    if (relationIds.length > 0) {
        try {
            const relatedMembers = await Member.find({ id: { $in: relationIds } }).select('id full_name').lean();
            relationNames = new Map(relatedMembers.map(member => [String(member.id), member.full_name]));
        } catch (error) {
            console.error('Lỗi tra cứu tên thành viên khi ghi lịch sử:', error);
        }
    }

    const memberName = before.full_name || after.full_name || 'Không rõ';
    const displayValue = (field, value) => {
        if (field === 'is_live') return normalize(field, value) ? 'Còn sống' : 'Đã mất';
        if (['fid', 'mid', 'pid'].includes(field)) {
            if (value == null || String(value).trim() === '') return 'chưa có';
            return relationNames.get(String(value)) || String(value);
        }
        const normalized = normalize(field, value);
        return normalized === '' ? 'chưa có' : normalized;
    };

    const changes = changedFields.map(([field, label]) => {
        const oldValue = before[field];
        const newValue = after[field];
        if (field === 'image') {
            return describeMemberImageChange(oldValue, newValue);
        }
        if (field === 'full_name') {
            return `đổi họ tên thành ${displayValue(field, newValue)}`;
        }
        if (field === 'gender') {
            return `đổi giới tính từ ${displayValue(field, oldValue)} sang ${displayValue(field, newValue)}`;
        }
        return `đổi ${label} từ ${displayValue(field, oldValue)} thành ${displayValue(field, newValue)}`;
    });

    const changeSummary = changes.length === 1
        ? changes[0]
        : `${changes.slice(0, -1).join(', ')} và ${changes[changes.length - 1]}`;
    await logToDB(req, 'update', `chỉnh sửa thông tin thành viên ${memberName}: ${changeSummary}`);
};

const scheduleMemberChangeLog = (req, before, after) => {
    if (process.env.VERCEL) {
        try {
            waitUntil(logMemberChanges(req, before, after).catch(error => {
                console.error('Lỗi ghi lịch sử chỉnh sửa thành viên:', error);
            }));
            return;
        } catch (error) {
            console.error('Không thể đưa lịch sử chỉnh sửa vào tác vụ nền:', error);
        }
    }
    return logMemberChanges(req, before, after);
};

// --- Middleware phân quyền Admin ---
const adminOnly = (req, res, next) => {
    if (req.user && (req.user.role === 'admin' || req.user.role === 'owner')) {
        next(); 
    } else {
        res.status(403).json({ success: false, message: 'Bạn không có quyền thực hiện hành động này.' });
    }
};

router.get('/clan-book-content', auth, async (req, res) => {
    try {
        const savedContent = await ClanBookContent.findById('main')
            .populate('updated_by', 'username')
            .lean();
        const content = emptyClanBookContent();
        Object.keys(content).forEach(field => {
            content[field] = savedContent?.[field] || '';
        });
        content.updated_at = savedContent?.updated_at || null;
        content.updated_by = savedContent?.updated_by?.username || '';
        res.json({
            success: true,
            content
        });
    } catch (error) {
        console.error('Lỗi tải nội dung sổ gia phả:', error);
        res.status(500).json({ success: false, message: 'Không thể tải nội dung sổ gia phả.' });
    }
});

router.put('/clan-book-content', auth, adminOnly, async (req, res) => {
    let content;
    try {
        content = normalizeClanBookContent(req.body);
    } catch (error) {
        return res.status(400).json({ success: false, message: error.message });
    }

    try {
        const savedContent = await ClanBookContent.findByIdAndUpdate(
            'main',
            {
                $set: {
                    ...content,
                    updated_at: new Date(),
                    updated_by: req.user.id
                }
            },
            { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
        ).lean();
        await logToDB(req, 'update', 'cập nhật nội dung sổ gia phả');
        res.json({
            success: true,
            message: 'Đã lưu nội dung sổ gia phả.',
            content: {
                ...content,
                updated_at: savedContent.updated_at,
                updated_by: req.user.username
            }
        });
    } catch (error) {
        console.error('Lỗi lưu nội dung sổ gia phả:', error);
        res.status(500).json({ success: false, message: 'Không thể lưu nội dung sổ gia phả.' });
    }
});

const authorizeMemberEdit = async (req, res, next) => {
    try {
        const member = await Member.findOne({ id: req.params.id })
            .select('id branch image full_name')
            .lean();
        if (!member) {
            return res.status(404).json({ message: 'Không tìm thấy thành viên' });
        }
        if (!canEditMember(req.user, member)) {
            return res.status(403).json({ message: 'Bạn không có quyền sửa thành viên thuộc phái này.' });
        }
        req.memberToEdit = member;
        next();
    } catch (error) {
        console.error('Lỗi kiểm tra quyền sửa thành viên:', error);
        res.status(500).json({ message: 'Không thể xác minh quyền sửa thành viên.' });
    }
};

const authorizeMemberCreate = (req, res, next) => {
    if (!canCreateMember(req.user, req.query.branch)) {
        return res.status(403).json({ message: 'Bạn không có quyền thêm thành viên vào phái này.' });
    }
    next();
};

const cleanupUnauthorizedMemberUpload = async req => {
    if (!req.file) return true;

    const publicId = extractMemberImagePublicId(req.file.path, cloudinary.config().cloud_name);
    if (!publicId) {
        console.error('Không thể xác minh ảnh tải lên để dọn sau khi từ chối quyền.');
        return false;
    }

    try {
        const result = await cloudinary.uploader.destroy(publicId);
        if (result.result === 'ok' || result.result === 'not found') return true;
        console.error(`Không thể dọn ảnh tải lên không được phép (${publicId}):`, result);
    } catch (error) {
        console.error(`Lỗi dọn ảnh tải lên không được phép (${publicId}):`, error);
    }
    return false;
};

const validateCreatedMemberBranch = async (req, res, next) => {
    if (canCreateMember(req.user, req.body.branch)) return next();

    const cleanedUp = await cleanupUnauthorizedMemberUpload(req);
    return res.status(403).json({
        message: 'Phái của thành viên mới không khớp với quyền được cấp.',
        ...(cleanedUp ? {} : { imageCleanupWarning: 'Không thể xác minh hoặc dọn ảnh vừa tải lên.' })
    });
};

const validateEditedMemberBranch = async (req, res, next) => {
    if (req.body.branch === undefined || canCreateMember(req.user, req.body.branch)) return next();

    const cleanedUp = await cleanupUnauthorizedMemberUpload(req);
    return res.status(403).json({
        message: 'Bạn không có quyền chuyển thành viên sang phái khác.',
        ...(cleanedUp ? {} : { imageCleanupWarning: 'Không thể xác minh hoặc dọn ảnh vừa tải lên.' })
    });
};

router.get('/activities', auth, async (req, res) => {
    try {
        const pageSize = 100;
        const { before, beforeId } = req.query;
        const filter = {};

        if (before !== undefined || beforeId !== undefined) {
            const beforeDate = new Date(before);
            if (
                typeof before !== 'string'
                || !Number.isFinite(beforeDate.getTime())
                || typeof beforeId !== 'string'
                || !mongoose.isValidObjectId(beforeId)
            ) {
                return res.status(400).json({ success: false, message: 'Mốc lịch sử hoạt động không hợp lệ.' });
            }

            filter.$or = [
                { created_at: { $lt: beforeDate } },
                { created_at: beforeDate, _id: { $lt: new mongoose.Types.ObjectId(beforeId) } }
            ];
        }

        const logs = await Activity.find(filter)
            .sort({ created_at: -1, _id: -1 })
            .limit(pageSize + 1)
            .lean();
        const hasMore = logs.length > pageSize;
        if (hasMore) logs.pop();

        const lastLog = logs[logs.length - 1];
        const nextCursor = hasMore && lastLog
            ? { before: lastLog.created_at, beforeId: lastLog._id }
            : null;

        const displayLogs = logs.map(log => ({
            ...log,
            description: shortenMemberImageUrlsInDescription(log.description)
        }));
        res.json({ success: true, logs: displayLogs, hasMore, nextCursor });
    } catch (error) {
        console.error('Lỗi tải hoạt động:', error);
        res.status(500).json({ success: false, message: 'Không thể tải lịch sử hoạt động.' });
    }
});

router.delete('/activities', auth, adminOnly, async (req, res) => {
    try {
        await Activity.deleteMany({});
        res.json({ success: true });
    } catch (error) {
        console.error('Lỗi xóa hoạt động:', error);
        res.status(500).json({ success: false, message: 'Không thể xóa lịch sử hoạt động.' });
    }
});

router.get('/version', auth, async (req, res) => {
    const isNonProductionDeployment = process.env.VERCEL_ENV
        && process.env.VERCEL_ENV !== 'production';
    const isLocalDevelopment = process.env.NODE_ENV !== 'production'
        && !process.env.VERCEL_ACCESS_TOKEN;
    if (isNonProductionDeployment || isLocalDevelopment) {
        return res.json({ success: true, version: formatDeploymentVersion(0) });
    }

    const deploymentId = process.env.VERCEL_DEPLOYMENT_ID
        || process.env.VERCEL_URL
        || process.env.VERCEL_GIT_COMMIT_SHA;
    const getObservedVersion = async warning => {
        const patch = await countObservedDeployments({ DeploymentVersion, deploymentId });
        return {
            success: true,
            version: formatDeploymentVersion(patch),
            source: 'observed',
            warning
        };
    };
    const accessToken = process.env.VERCEL_ACCESS_TOKEN;
    const projectId = process.env.VERCEL_PROJECT_ID;
    if (!accessToken || !projectId) {
        try {
            return res.json(await getObservedVersion(
                'Số phiên bản dựa trên các bản production đã được truy cập; bản chưa có lượt truy cập có thể chưa được tính.'
            ));
        } catch (error) {
            console.error('Lỗi ghi nhận phiên bản production đã truy cập:', error);
            return res.status(503).json({
                success: false,
                message: 'Không thể xác định phiên bản deploy. Vui lòng kiểm tra mã triển khai production.'
            });
        }
    }

    try {
        const teamId = process.env.VERCEL_TEAM_ID;
        let baseline = await DeploymentVersion.findById('site').lean();

        if (!baseline) {
            const deployments = await getVercelDeployments({
                accessToken,
                projectId,
                teamId,
                maxPages: 1
            });
            const productionDeployment = getLatestProductionDeployment(deployments);

            try {
                baseline = await DeploymentVersion.findOneAndUpdate(
                    { _id: 'site' },
                    {
                        $setOnInsert: {
                            baselineDeployId: productionDeployment.uid,
                            baselineCreatedAt: new Date(productionDeployment.created)
                        }
                    },
                    { upsert: true, new: true, setDefaultsOnInsert: true }
                ).lean();
            } catch (error) {
                if (error.code !== 11000) throw error;
                baseline = await DeploymentVersion.findById('site').lean();
                if (!baseline) throw error;
            }
        }

        const deployments = await getVercelDeployments({
            accessToken,
            projectId,
            teamId,
            since: baseline.baselineCreatedAt.getTime()
        });
        const patch = countSuccessfulDeploymentsSince(deployments, {
            id: baseline.baselineDeployId,
            createdAt: baseline.baselineCreatedAt
        });

        res.json({ success: true, version: formatDeploymentVersion(patch), source: 'vercel' });
    } catch (error) {
        console.error('Lỗi xác định phiên bản từ lịch sử deploy Vercel:', error);
        try {
            return res.json(await getObservedVersion(
                'Bộ đếm Vercel API không khả dụng; số phiên bản dựa trên các bản production đã được truy cập và có thể chưa gồm bản chưa được mở.'
            ));
        } catch (fallbackError) {
            console.error('Lỗi ghi nhận phiên bản production dự phòng:', fallbackError);
            return res.status(503).json({
                success: false,
                message: 'Không thể xác định phiên bản deploy. Vui lòng kiểm tra cấu hình Vercel API và mã triển khai production.'
            });
        }
    }
});

router.get('/stats/visit', auth, async (req, res) => {
    try {
        const counter = req.query.increment === 'true'
            ? await VisitCounter.findOneAndUpdate(
                { _id: 'site' },
                { $inc: { count: 1 } },
                { new: true, upsert: true, setDefaultsOnInsert: true }
            )
            : await VisitCounter.findById('site').lean();

        res.json({ success: true, count: counter ? counter.count : 0 });
    } catch (error) {
        console.error('Lỗi cập nhật lượt truy cập:', error);
        res.status(500).json({ success: false, message: 'Không thể tải lượt truy cập.' });
    }
});

router.get('/contributions', auth, async (req, res) => {
    try {
        const isAdminUser = req.user && (req.user.role === 'admin' || req.user.role === 'owner');
        const filter = isAdminUser ? {} : { created_by: req.user.id };
        const contributions = await ContributionRequest.find(filter)
            .sort({ created_at: -1 })
            .lean();

        res.json({ success: true, data: contributions });
    } catch (error) {
        console.error('Lỗi tải đề nghị cập nhật gia phả:', error);
        res.status(500).json({ success: false, message: 'Không thể tải danh sách đề nghị.' });
    }
});

router.post('/contributions', auth, async (req, res) => {
    try {
        const title = String(req.body.title || '').trim();
        const summary = String(req.body.summary || '').trim();
        const requestType = String(req.body.request_type || 'edit').trim();
        if (!title) {
            return res.status(400).json({ success: false, message: 'Vui lòng nhập tiêu đề đề nghị.' });
        }
        if (!summary) {
            return res.status(400).json({ success: false, message: 'Vui lòng mô tả nội dung cần đề nghị cập nhật.' });
        }

        const validTypes = ['edit', 'add', 'document', 'relationship'];
        if (!validTypes.includes(requestType)) {
            return res.status(400).json({ success: false, message: 'Loại đề nghị không hợp lệ.' });
        }

        const contributorRole = String(req.user.role || 'viewer');
        const contributorBranch = req.user.inputBranch ? String(req.user.inputBranch) : (
            contributorRole.startsWith('branch_') ? contributorRole.replace('branch_', '') : ''
        );

        const contribution = await ContributionRequest.create({
            request_type: requestType,
            title,
            member_id: String(req.body.member_id || '').trim(),
            member_name: String(req.body.member_name || '').trim(),
            summary,
            reason: String(req.body.reason || '').trim(),
            evidence: String(req.body.evidence || '').trim(),
            created_by: String(req.user.id || ''),
            created_by_name: String(req.user.username || 'Người dùng'),
            contributor_name: String(req.user.username || 'Người dùng'),
            contributor_role: contributorRole,
            contributor_branch: contributorBranch,
            status: 'pending'
        });

        res.status(201).json({ success: true, data: contribution });
    } catch (error) {
        console.error('Lỗi tạo đề nghị cập nhật gia phả:', error);
        res.status(500).json({ success: false, message: 'Không thể gửi đề nghị cập nhật gia phả.' });
    }
});

router.put('/contributions/:id', auth, adminOnly, async (req, res) => {
    try {
        const { status, review_note } = req.body;
        const validStatus = ['pending', 'under_review', 'approved', 'rejected', 'needs_info'];
        if (!validStatus.includes(status)) {
            return res.status(400).json({ success: false, message: 'Trạng thái duyệt không hợp lệ.' });
        }

        const contribution = await ContributionRequest.findById(req.params.id);
        if (!contribution) {
            return res.status(404).json({ success: false, message: 'Không tìm thấy đề nghị cần xử lý.' });
        }

        contribution.status = status;
        contribution.review_note = String(review_note || '').trim();
        contribution.reviewed_by = String(req.user.username || 'Admin');
        await contribution.save();

        res.json({ success: true, data: contribution });
    } catch (error) {
        console.error('Lỗi cập nhật trạng thái đề nghị gia phả:', error);
        res.status(500).json({ success: false, message: 'Không thể cập nhật trạng thái đề nghị.' });
    }
});

router.delete('/contributions/:id', auth, adminOnly, async (req, res) => {
    try {
        const contribution = await ContributionRequest.findById(req.params.id);
        if (!contribution) {
            return res.status(404).json({ success: false, message: 'Không tìm thấy đề nghị cần xóa.' });
        }
        if (!['approved', 'rejected'].includes(contribution.status)) {
            return res.status(409).json({ success: false, message: 'Chỉ có thể xóa đề nghị đã duyệt hoặc từ chối.' });
        }

        await contribution.deleteOne();
        res.json({ success: true });
    } catch (error) {
        console.error('Lỗi xóa đề nghị gia phả:', error);
        res.status(500).json({ success: false, message: 'Không thể xóa đề nghị.' });
    }
});

function mapMemberToRow(m, type) {
    const fmtLive = (v) => {
        if (v === true || v === 'true' || v === 1 || v === '1') return '1';
        return '0';
    };
    const val = (v) => (v === null || v === undefined) ? '' : String(v);

    // --- FIX: Hàm làm sạch ID cha/mẹ (loại bỏ ngày tháng bị lưu nhầm và đời 1) ---
    const valParent = (v) => {
        const s = val(v);
        if (m.generation == 1) return ''; // Đời 1 không có cha mẹ
        if (s.includes('/')) return '';   // Nếu chứa dấu '/' (ngày tháng) thì bỏ
        return s;
    };

    if (type === 'Data') {
        // Sheet Data (16 cột cơ bản: A -> P); biography is written to its header column.
        return [
            val(m.id), val(m.full_name), val(m.gender),
            valParent(m.fid), valParent(m.mid),
            val(m.birth_date), val(m.death_date), fmtLive(m.is_live),
            val(m.branch), val(m.generation), val(m.order),
            val(m.phone), val(m.address), val(m.job), val(m.note), val(m.image)
        ];
    } else {
        // Sheet dData (15 cột cơ bản: A -> O); biography is written to its header column.
        return [
            val(m.id), val(m.full_name), val(m.gender), val(m.pid),
            val(m.birth_date), val(m.death_date), fmtLive(m.is_live),
            val(m.branch), val(m.generation), val(m.order), val(m.phone), val(m.address), val(m.job), val(m.note), val(m.image)
        ];
    }
}

async function syncToSheetRealtime(member) {
    if (!process.env.GOOGLE_SHEET_ID && !process.env.GOOGLE_CLIENT_EMAIL && !process.env.GOOGLE_PRIVATE_KEY) {
        return true;
    }
    try {
        let PRIVATE_KEY = process.env.GOOGLE_PRIVATE_KEY;
        if (PRIVATE_KEY) {
            if (PRIVATE_KEY.startsWith('"') && PRIVATE_KEY.endsWith('"')) PRIVATE_KEY = PRIVATE_KEY.slice(1, -1);
            PRIVATE_KEY = PRIVATE_KEY.replace(/\\n/g, '\n');
        }
        const auth = new google.auth.GoogleAuth({
            credentials: { client_email: process.env.GOOGLE_CLIENT_EMAIL, private_key: PRIVATE_KEY },
            scopes: ['https://www.googleapis.com/auth/spreadsheets'],
        });
        const sheets = google.sheets({ version: 'v4', auth });
        const SHEET_ID = process.env.GOOGLE_SHEET_ID;

        const sheetName = getMemberSheetName(member);
        const isData = sheetName === 'Data';
        const id = String(member.id ?? '').trim();
        if (!id) return false;
        const biographyColumns = await ensureBiographyHeaders(sheets, SHEET_ID, [sheetName]);
        const rowData = mapMemberToRow(member, sheetName);

        const res = await sheets.spreadsheets.values.get({ spreadsheetId: SHEET_ID, range: `${sheetName}!A:A` });
        const rows = res.data.values || [];
        const matchingRows = findMemberSheetRows(rows, id);
        if (matchingRows.length > 1) {
            throw new Error(`Mã thành viên "${id}" xuất hiện nhiều lần trong sheet ${sheetName}.`);
        }
        const rowIndex = matchingRows[0] || -1;

        if (rowIndex > 0) {
            const rangeEnd = isData ? 'P' : 'O';
            await sheets.spreadsheets.values.batchUpdate({
                spreadsheetId: SHEET_ID,
                requestBody: {
                    valueInputOption: 'USER_ENTERED',
                    data: [
                        { range: `${sheetName}!A${rowIndex}:${rangeEnd}${rowIndex}`, values: [rowData] },
                        { range: `${sheetName}!${biographyColumns[sheetName]}${rowIndex}`, values: [[member.biography || '']] }
                    ]
                }
            });
            console.log(`✅ [Real-time] Đã cập nhật ID ${id} tại dòng ${rowIndex} sheet ${sheetName}`);
        } else {
            const response = await sheets.spreadsheets.values.append({
                spreadsheetId: SHEET_ID,
                range: `${sheetName}!A:${isData ? 'P' : 'O'}`,
                valueInputOption: 'USER_ENTERED',
                requestBody: { values: [rowData] }
            });
            const appendedRange = response.data.updates?.updatedRange || '';
            const appendedRow = appendedRange.match(/![A-Z]+(\d+):/i)?.[1];
            if (!appendedRow) throw new Error('Không xác định được dòng vừa thêm vào Google Sheets.');
            await sheets.spreadsheets.values.update({
                spreadsheetId: SHEET_ID,
                range: `${sheetName}!${biographyColumns[sheetName]}${appendedRow}`,
                valueInputOption: 'USER_ENTERED',
                requestBody: { values: [[member.biography || '']] }
            });
            console.log(`✅ [Real-time] Đã thêm mới ID ${id} vào sheet ${sheetName}`);
        }
        return true;
    } catch (e) {
        console.error('❌ [Real-time] Lỗi:', e.message);
        return false;
    }
}

async function syncMembersBeforeResponse(res, members) {
    const hasGoogleConfig = process.env.GOOGLE_SHEET_ID
        || process.env.GOOGLE_CLIENT_EMAIL
        || process.env.GOOGLE_PRIVATE_KEY;
    if (!hasGoogleConfig) return;

    const syncPromise = Promise.all(members.map(async member => ({
        id: String(member.id),
        success: await syncToSheetRealtime(member)
    }))).then(results => {
        const failedIds = results.filter(result => !result.success).map(result => result.id);
        if (failedIds.length) {
            console.error(`Không thể đồng bộ thành viên lên Google Sheets: ${failedIds.join(', ')}`);
        }
        return failedIds.length === 0;
    }).catch(error => {
        console.error('Lỗi đồng bộ thành viên lên Google Sheets:', error);
        return false;
    });

    if (process.env.VERCEL) {
        try {
            waitUntil(syncPromise);
            res.set('X-Sheet-Sync-Pending', 'true');
            return;
        } catch (error) {
            console.error('Không thể đặt lịch đồng bộ Google Sheets chạy nền:', error);
        }
    }

    if (!await syncPromise) {
        res.set('X-Sheet-Sync-Warning', 'true');
    }
}

async function deleteMemberFromSheetRealtime(member) {
    const hasAnyGoogleConfig = process.env.GOOGLE_SHEET_ID
        || process.env.GOOGLE_CLIENT_EMAIL
        || process.env.GOOGLE_PRIVATE_KEY;
    if (!hasAnyGoogleConfig) {
        return true;
    }
    if (!google || !process.env.GOOGLE_SHEET_ID || !process.env.GOOGLE_CLIENT_EMAIL || !process.env.GOOGLE_PRIVATE_KEY) {
        throw new Error('Cấu hình Google Sheets chưa đầy đủ.');
    }

    let PRIVATE_KEY = process.env.GOOGLE_PRIVATE_KEY;
    if (PRIVATE_KEY.startsWith('"') && PRIVATE_KEY.endsWith('"')) PRIVATE_KEY = PRIVATE_KEY.slice(1, -1);
    PRIVATE_KEY = PRIVATE_KEY.replace(/\\n/g, '\n');
    const auth = new google.auth.GoogleAuth({
        credentials: { client_email: process.env.GOOGLE_CLIENT_EMAIL, private_key: PRIVATE_KEY },
        scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    });
    const sheets = google.sheets({ version: 'v4', auth });
    const SHEET_ID = process.env.GOOGLE_SHEET_ID;
    const sheetName = getMemberSheetName(member);
    const id = String(member.id ?? '').trim();
    const response = await sheets.spreadsheets.values.get({
        spreadsheetId: SHEET_ID,
        range: `${sheetName}!A:A`
    });
    const matchingRows = findMemberSheetRows(response.data.values || [], id);

    if (matchingRows.length > 1) {
        throw new Error(`Mã thành viên "${id}" xuất hiện nhiều lần trong sheet ${sheetName}.`);
    }
    if (matchingRows.length === 0) return true;

    await sheets.spreadsheets.values.clear({
        spreadsheetId: SHEET_ID,
        range: `${sheetName}!A${matchingRows[0]}:${sheetName === 'Data' ? 'Q' : 'P'}${matchingRows[0]}`
    });
    return true;
}

// --- Logic Xử lý Trực tiếp (Thay thế memberController) ---

const getMembers = async (req, res) => {
    try {
        const members = await Member.find().sort({ generation: 1, order: 1 });
        res.json(members.map(member => {
            const memberData = member.toObject();
            memberData.image = normalizeImagePath(memberData.image);
            return memberData;
        }));
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

router.post('/assistant/query', auth, async (req, res) => {
    const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    if (!question || question.length > 500) {
        return res.status(400).json({
            success: false,
            message: 'Câu hỏi phải có từ 1 đến 500 ký tự.'
        });
    }

    let members;
    let localAnswer;
    try {
        members = await Member.find()
            .select('id full_name gender fid mid pid generation branch birth_date death_date is_live image job order')
            .lean();
        localAnswer = answerGenealogyQuestion(question, members);
    } catch (error) {
        console.error('Lỗi tra cứu dữ liệu trợ lý gia phả:', error.message);
        return res.status(500).json({
            success: false,
            message: 'Không thể tra cứu gia phả lúc này. Vui lòng thử lại sau.'
        });
    }

    if (!isUnsupportedGenealogyAnswer(localAnswer)) {
        return res.json({ success: true, answer: localAnswer, mode: 'genealogy-data' });
    }

    if (!process.env.OPENAI_API_KEY) {
        return res.status(503).json({
            success: false,
            message: 'Câu hỏi này cần ChatGPT nhưng máy chủ chưa được cấu hình OPENAI_API_KEY.'
        });
    }

    try {
        const relevantMembers = getRelevantGenealogyMembers(question, members);
        const answer = await answerWithOpenAI(question, relevantMembers);
        return res.json({ success: true, answer, mode: 'openai' });
    } catch (error) {
        console.error('Lỗi tra cứu bằng ChatGPT:', error.message);
        const status = error.status;
        const message = status === 401 || status === 403
            ? 'OpenAI từ chối API key hoặc quyền truy cập. Hãy kiểm tra OPENAI_API_KEY trên máy chủ.'
            : status === 429
                ? 'OpenAI API đang hết hạn mức hoặc vượt giới hạn yêu cầu. Hãy kiểm tra billing và usage của OpenAI API.'
                : status === 404
                    ? 'Model OpenAI không khả dụng. Hãy kiểm tra biến OPENAI_MODEL hoặc dùng model mặc định.'
                    : status >= 500
                        ? 'Dịch vụ OpenAI đang gặp sự cố. Vui lòng thử lại sau.'
                        : 'Không thể nhận câu trả lời từ ChatGPT lúc này. Hãy kiểm tra log máy chủ để biết chi tiết.';
        res.status(502).json({
            success: false,
            message
        });
    }
});

const getGenealogyDiagnostics = async (req, res) => {
    try {
        const members = await Member.find()
            .select('id full_name fid mid pid generation birth_date death_date is_live')
            .lean();
        const diagnostics = validateGenealogy(members);
        const issueLimit = 200;
        res.json({
            ...diagnostics,
            issues: diagnostics.issues.slice(0, issueLimit),
            truncatedIssueCount: Math.max(0, diagnostics.issues.length - issueLimit)
        });
    } catch (err) {
        console.error('Lỗi kiểm tra tính nhất quán gia phả:', err);
        res.status(500).json({ success: false, message: 'Không thể kiểm tra dữ liệu gia phả.' });
    }
};

const exportGenealogyDiagnostics = async (req, res) => {
    try {
        const members = await Member.find()
            .select('id full_name fid mid pid generation birth_date death_date is_live')
            .lean();
        const { issues } = validateGenealogy(members);
        const date = new Date().toISOString().slice(0, 10);
        res.set('Content-Type', 'text/csv; charset=utf-8');
        res.set('Content-Disposition', `attachment; filename="genealogy-diagnostics-${date}.csv"`);
        res.send(toGenealogyDiagnosticsCsv(issues));
    } catch (err) {
        console.error('Lỗi xuất báo cáo tính nhất quán gia phả:', err);
        res.status(500).json({ success: false, message: 'Không thể xuất báo cáo dữ liệu gia phả.' });
    }
};

const createMember = async (req, res) => {
    try {
        const newPid = req.body.pid || null;
        const newMemberData = { ...req.body, pid: newPid };
        const isSpouse = isSpouseMember(newMemberData);
        const newSheetName = isSpouse ? 'dData' : 'Data';
        const sequenceId = `member-${newSheetName}`;
        const existingIds = await Member.find().select('id').lean();
        // Phối ngẫu luôn dùng dData và dãy ID riêng bắt đầu sau 5000.
        // Lấy mốc lớn nhất từ toàn bộ ID phối ngẫu đã tồn tại để tránh trùng
        // kể cả khi bộ đếm sequence bị cũ hoặc bị lệch.
        const sequenceFloor = isSpouse
            ? getSpouseSequenceFloor(existingIds)
            : getMemberSequenceFloor(existingIds, newSheetName);
        if (newSheetName === 'Data' && sequenceFloor >= MEMBER_SHEET_ID_BOUNDARY) {
            return res.status(409).json({
                message: 'Đã hết mã thành viên dành cho sheet Data (ID phải nhỏ hơn 5001).'
            });
        }
        await MemberSequence.findOneAndUpdate(
            { _id: sequenceId },
            { $max: { value: sequenceFloor } },
            { upsert: true, new: true, setDefaultsOnInsert: false }
        );
        let sequence = await MemberSequence.findOneAndUpdate(
            { _id: sequenceId },
            { $inc: { value: 1 } },
            { new: true }
        );
        let newId = String(sequence.value);
        while (await Member.exists({ id: newId })) {
            sequence = await MemberSequence.findOneAndUpdate(
                { _id: sequenceId },
                { $inc: { value: 1 } },
                { new: true }
            );
            newId = String(sequence.value);
        }
        if (newSheetName === 'Data' && Number(newId) > MEMBER_SHEET_ID_BOUNDARY) {
            return res.status(409).json({
                message: 'Đã hết mã thành viên dành cho sheet Data (ID phải nhỏ hơn 5001).'
            });
        }
        if (isSpouse && !isValidSpouseMemberId(newId, newPid, existingIds)) {
            return res.status(409).json({
                message: 'Không thể cấp mã phối ngẫu hợp lệ. Mã phải lớn hơn 5000 và không được trùng với bất kỳ thành viên nào. Vui lòng thử lại.'
            });
        }
        const allowMultipleWives = (req.body.allow_multiple_wives === true
            || req.body.allow_multiple_wives === 'true')
            && req.body.gender === 'Nữ';
        if (newPid) {
            const selectedSpouse = await Member.findOne({ id: newPid }).select('id pid gender').lean();
            if (!selectedSpouse) {
                return res.status(400).json({ message: 'Không tìm thấy người được chọn để liên kết vợ/chồng.' });
            }

            // Kiểm tra huyết thống ở máy chủ; cờ đa thê không được phép bỏ qua bước này.
            const existingGenealogy = await Member.find().select('id fid mid').lean();
            const proposedMember = { ...req.body, id: newId };
            if (areBloodRelated(newId, newPid, [...existingGenealogy, proposedMember])) {
                return res.status(409).json({
                    message: 'Không thể liên kết vợ/chồng: hai người có quan hệ huyết thống theo dữ liệu cha/mẹ đã ghi nhận.'
                });
            }

            const isAllowedPolygamy = allowMultipleWives && selectedSpouse.gender === 'Nam';
            if (selectedSpouse.pid && !isAllowedPolygamy) {
                return res.status(409).json({ message: 'Người được chọn đã có liên kết PID. Vui lòng chọn người chưa có PID.' });
            }
        }
        const memberData = { ...req.body };
        delete memberData.allow_multiple_wives;
        
        // Xử lý ảnh upload
        let imagePath = '';
        if (req.file) {
            imagePath = normalizeImagePath(req.file.path);
        }
        console.log('📸 Dữ liệu tạo thành viên:', { ...req.body, image: imagePath });

        const newMember = new Member({
            ...memberData,
            sheet_source: newSheetName,
            image: imagePath, // Lưu đường dẫn ảnh
            id: newId
        });
        await newMember.save();

        // Nếu có gán vợ/chồng, xử lý quan hệ 2 chiều và ngắt các liên kết cũ
        const relatedMembersBefore = [];
        if (newPid) {
            // Tìm người vợ/chồng mới được gán
            const spouse = await Member.findOne({ id: newPid });
            if (spouse) relatedMembersBefore.push(spouse.toObject());
            // Nếu người đó đang có vợ/chồng khác, ngắt liên kết đó trước
            const preserveExistingWife = allowMultipleWives && spouse?.gender === 'Nam';
            if (spouse && spouse.pid && !preserveExistingWife) {
                const previousSpouse = await Member.findOne({ id: spouse.pid });
                if (previousSpouse) relatedMembersBefore.push(previousSpouse.toObject());
                await Member.updateOne({ id: spouse.pid }, { $set: { pid: null } });
            }
            // Tạo liên kết 2 chiều mới
            await Member.updateOne({ id: newPid }, { $set: { pid: newId } });
        }

        const details = await formatMemberDetails(newMember);
        await logToDB(req, 'create', `thêm thành viên: ${newMember.full_name}${details}`);
        const relatedMembersAfter = await Member.find({
            id: { $in: relatedMembersBefore.map(member => member.id) }
        }).lean();
        const relatedMembersAfterById = new Map(relatedMembersAfter.map(member => [String(member.id), member]));
        for (const previousMember of relatedMembersBefore) {
            const updatedMember = relatedMembersAfterById.get(String(previousMember.id));
            if (updatedMember) await logMemberChanges(req, previousMember, updatedMember);
        }
        await syncMembersBeforeResponse(res, [newMember, ...relatedMembersAfterById.values()]);
        res.status(201).json(newMember);
    } catch (err) {
        res.status(400).json({ message: "Lỗi tạo thành viên: " + err.message });
    }
};

const updateMember = async (req, res) => {
    try {
        const { id } = req.params; // ID của member đang sửa (M)
        const newPid = req.body.pid || null; // ID của vợ/chồng mới (S_new)
        
        // Xử lý ảnh upload (nếu có)
        let updateData = { ...req.body };
        // Lấy trạng thái cũ của M để biết vợ/chồng cũ (S_old)
        const memberM_before = await Member.findOne({ id: id });
        if (!memberM_before) return res.status(404).json({ message: "Không tìm thấy thành viên" });
        const removeImage = req.body.remove_image === true || req.body.remove_image === 'true';
        delete updateData.remove_image;
        if (req.file) {
            updateData.image = normalizeImagePath(req.file.path);
        } else if (removeImage) {
            updateData.image = '';
        } else if (memberM_before.image) {
            updateData.image = normalizeImagePath(memberM_before.image);
        }
        const oldPid = memberM_before.pid || null;
        const allowMultipleWives = (req.body.allow_multiple_wives === true
            || req.body.allow_multiple_wives === 'true')
            && req.body.gender === 'Nữ';
        delete updateData.allow_multiple_wives;
        const selectedSpouseForValidation = newPid
            ? await Member.findOne({ id: newPid }).select('id pid gender').lean()
            : null;
        if (newPid && !selectedSpouseForValidation) {
            return res.status(400).json({ message: 'Không tìm thấy người được chọn để liên kết vợ/chồng.' });
        }
        if (newPid && String(newPid) !== String(oldPid || '')) {
            // Dùng dữ liệu cha/mẹ sau chỉnh sửa để không thể lách kiểm tra huyết thống.
            const existingGenealogy = await Member.find().select('id fid mid').lean();
            const proposedMember = {
                ...memberM_before.toObject(),
                ...req.body,
                id: String(id)
            };
            if (areBloodRelated(id, newPid, [
                ...existingGenealogy.filter(member => String(member.id) !== String(id)),
                proposedMember
            ])) {
                return res.status(409).json({
                    message: 'Không thể liên kết vợ/chồng: hai người có quan hệ huyết thống theo dữ liệu cha/mẹ đã ghi nhận.'
                });
            }
        }
        const isAllowedPolygamy = allowMultipleWives && selectedSpouseForValidation?.gender === 'Nam';
        if (selectedSpouseForValidation?.pid &&
            String(selectedSpouseForValidation.pid) !== String(id) &&
            !isAllowedPolygamy) {
            return res.status(409).json({ message: 'Người được chọn đã có liên kết PID. Vui lòng chọn người chưa có PID.' });
        }
        const spouseAlreadyLinked = Boolean(
            newPid
            && String(newPid) !== String(oldPid || '')
            && await Member.exists({ id: newPid, pid: id })
        );

        // Nếu quan hệ vợ/chồng không đổi, chỉ cần cập nhật và thoát
        if (oldPid === newPid || spouseAlreadyLinked) {
            if (spouseAlreadyLinked) delete updateData.pid;
            const updatedMember = await Member.findOneAndUpdate({ id: id }, updateData, { new: true });
            await scheduleMemberChangeLog(req, memberM_before, updatedMember);
            await cleanupPreviousMemberImage(memberM_before, updatedMember, res);
            await syncMembersBeforeResponse(res, [updatedMember]);
            return res.json(updatedMember);
        }

        // Ngắt liên kết của vợ/chồng cũ (S_old)
        const relatedMembersBefore = [];
        if (oldPid) {
            const oldSpouse = await Member.findOne({ id: oldPid });
            if (oldSpouse) relatedMembersBefore.push(oldSpouse.toObject());
            await Member.updateOne({ id: oldPid }, { $set: { pid: null } });
        }

        // Ngắt liên kết của vợ/chồng hiện tại của S_new (nếu có) và gán liên kết mới
        if (newPid) {
            const memberS_new = await Member.findOne({ id: newPid });
            if (memberS_new) relatedMembersBefore.push(memberS_new.toObject());
            const preserveExistingWife = allowMultipleWives && memberS_new?.gender === 'Nam';
            if (memberS_new && memberS_new.pid && !preserveExistingWife) {
                const previousSpouse = await Member.findOne({ id: memberS_new.pid });
                if (previousSpouse) relatedMembersBefore.push(previousSpouse.toObject());
                await Member.updateOne({ id: memberS_new.pid }, { $set: { pid: null } });
            }
            await Member.updateOne({ id: newPid }, { $set: { pid: id } }); // Gán S_new trỏ về M
        }

        // Cập nhật M với pid mới và các thông tin khác
        const updatedMember = await Member.findOneAndUpdate(
            { id: id }, 
            updateData, 
            { new: true } // Trả về dữ liệu mới sau khi update
        );
        await cleanupPreviousMemberImage(memberM_before, updatedMember, res);

        await logMemberChanges(req, memberM_before, updatedMember);
        const relatedMembersAfter = await Member.find({
            id: { $in: [...new Set(relatedMembersBefore.map(member => String(member.id)))].filter(memberId => memberId !== String(id)) }
        }).lean();
        const relatedMembersAfterById = new Map(relatedMembersAfter.map(member => [String(member.id), member]));
        const relatedMembersLogged = new Set();
        for (const previousMember of relatedMembersBefore) {
            const memberId = String(previousMember.id);
            if (relatedMembersLogged.has(memberId) || memberId === String(id)) continue;
            relatedMembersLogged.add(memberId);
            const relatedMember = relatedMembersAfterById.get(memberId);
            if (relatedMember) await scheduleMemberChangeLog(req, previousMember, relatedMember);
        }
        await syncMembersBeforeResponse(res, [updatedMember, ...relatedMembersAfterById.values()]);
        res.json(updatedMember);
    } catch (err) {
        res.status(400).json({ message: "Lỗi cập nhật: " + err.message });
    }
};

const updateMemberImage = async (req, res) => {
    if (!req.file) {
        return res.status(400).json({ message: 'Vui lòng chọn ảnh thành viên.' });
    }

    const newImage = normalizeImagePath(req.file.path);
    try {
        const updatedMember = await Member.findOneAndUpdate(
            { id: req.params.id },
            { $set: { image: newImage } },
            { new: true, runValidators: true }
        );
        if (!updatedMember) {
            await cleanupMemberImageIfUnused(newImage, req.params.id, res);
            return res.status(404).json({ message: 'Không tìm thấy thành viên' });
        }

        await cleanupPreviousMemberImage(req.memberToEdit, updatedMember, res);
        syncToSheetRealtime(updatedMember);
        await logToDB(req, 'update', `cập nhật ảnh thành viên ${updatedMember.full_name}`);
        return res.json(updatedMember);
    } catch (error) {
        await cleanupMemberImageIfUnused(newImage, req.params.id, res);
        console.error('Lỗi cập nhật ảnh thành viên:', error);
        return res.status(500).json({ message: 'Không thể lưu ảnh thành viên.' });
    }
};

const deleteMember = async (req, res) => {
    try {
        const { id } = req.params;
        const memberToDelete = await Member.findOne({ id: id });
        if (!memberToDelete) {
            return res.status(404).json({ message: "Không tìm thấy thành viên để xóa" });
        }

        const affectedMembers = await Member.find({
            $or: [{ fid: id }, { mid: id }, { pid: id }]
        }).lean();

        // Xóa thành viên khỏi database
        await Member.deleteOne({ id: id });
        await cleanupMemberImageIfUnused(memberToDelete.image, id, res);

        // Cập nhật lại các thành viên khác có liên quan (gỡ bỏ liên kết)
        await Member.updateMany({ fid: id }, { $set: { fid: null } }); // Gỡ liên kết cha
        await Member.updateMany({ mid: id }, { $set: { mid: null } }); // Gỡ liên kết mẹ
        await Member.updateMany({ pid: id }, { $set: { pid: null } }); // Gỡ liên kết vợ/chồng

        const updatedRelatedMembers = await Member.find({
            id: { $in: affectedMembers.map(member => member.id) }
        }).lean();
        const updatedRelatedById = new Map(updatedRelatedMembers.map(member => [String(member.id), member]));
        let sheetSyncWarning = '';
        try {
            await deleteMemberFromSheetRealtime(memberToDelete);
        } catch (error) {
            console.error('Lỗi xóa thành viên khỏi Google Sheets:', error);
            sheetSyncWarning = ' Không thể xóa thành viên khỏi Google Sheets; hãy đồng bộ lên Sheets trước khi nạp dữ liệu từ Sheets.';
        }
        for (const previousMember of affectedMembers) {
            const updatedMember = updatedRelatedById.get(String(previousMember.id));
            if (updatedMember) {
                await logMemberChanges(req, previousMember, updatedMember);
                if (!await syncToSheetRealtime(updatedMember)) {
                    sheetSyncWarning = ' Không thể cập nhật đầy đủ Google Sheets; hãy đồng bộ lên Sheets trước khi nạp dữ liệu từ Sheets.';
                }
            }
        }

        await logToDB(req, 'delete', `xóa thành viên: ${memberToDelete.full_name}`);
        res.json({ message: `Đã xóa thành viên "${memberToDelete.full_name}".${sheetSyncWarning}` });
    } catch (err) {
        console.error("Lỗi xóa thành viên:", err);
        res.status(500).json({ message: "Lỗi server khi xóa thành viên: " + err.message });
    }
};

async function cleanupPreviousMemberImage(previousMember, updatedMember, res) {
    if (previousMember.image && previousMember.image !== updatedMember.image) {
        await cleanupMemberImageIfUnused(previousMember.image, previousMember.id, res);
    }
}

async function cleanupMemberImageIfUnused(imageUrl, excludedMemberId, res) {
    const cloudName = cloudinary.config().cloud_name;
    const publicId = extractMemberImagePublicId(imageUrl, cloudName);
    if (!publicId) return;

    try {
        const stillReferenced = await Member.exists({
            id: { $ne: excludedMemberId },
            image: imageUrl
        });
        if (stillReferenced) return;

        const result = await cloudinary.uploader.destroy(publicId);
        if (result.result !== 'ok' && result.result !== 'not found') {
            console.error(`Không thể xóa ảnh thành viên trên Cloudinary (${publicId}):`, result);
            res.set('X-Image-Cleanup-Warning', 'true');
        }
    } catch (error) {
        console.error(`Lỗi xóa ảnh thành viên trên Cloudinary (${publicId}):`, error);
        res.set('X-Image-Cleanup-Warning', 'true');
    }
}

const exportToCSV = async (req, res) => {
    try {
        const members = await Member.find().lean(); // .lean() for performance

        // Define headers based on user request, correcting typos
        const headers = [
            'id', 'full_name', 'gender', 'fid', 'mid', 'pid',
            'birth_date', 'death_date', 'is_live', 'branch',
            'generation', 'order', 'phone', 'address', 'job', 'note', 'image', 'biography'
        ];

        // Helper to escape commas, quotes, and newlines
        const escapeCsvValue = (value) => {
            if (value === null || value === undefined) {
                return '';
            }
            const strValue = String(value);
            if (strValue.includes(',') || strValue.includes('"') || strValue.includes('\n')) {
                return `"${strValue.replace(/"/g, '""')}"`;
            }
            return strValue;
        };

        // Create CSV content, starting with the header
        let csvContent = headers.join(',') + '\n';

        for (const member of members) {
            const row = headers.map(header => {
                let val = member[header];
                // --- FIX: Chuẩn hóa giới tính (Nam/Nữ) ---
                if (header === 'gender') {
                    const s = String(val || '').trim().toLowerCase();
                    if (s === 'nữ' || s === 'nu' || s === 'female' || s === 'f') val = 'Nữ';
                    else val = 'Nam';
                }
                
                // --- FIX: Chuẩn hóa trạng thái (1/0) ---
                if (header === 'is_live') {
                    if (val === undefined || val === null) val = true;
                    val = (val === true || val === 'true' || val === 1 || val === '1') ? '1' : '0';
                }

                return escapeCsvValue(val);
            });
            csvContent += row.join(',') + '\n';
        }

        res.header('Content-Type', 'text/csv; charset=utf-8');
        res.header('Content-Disposition', `attachment; filename="giapha_export_${new Date().toISOString().slice(0, 10)}.csv"`);
        res.send('\ufeff' + csvContent); // Add BOM for Excel to correctly open UTF-8
    } catch (error) {
        console.error('Lỗi khi xuất CSV:', error);
        res.status(500).json({ message: 'Lỗi server khi xuất file CSV: ' + error.message });
    }
};

// --- Logic Xuất ngược lên Google Sheets (Sync Up) ---
const exportToGoogleSheets = async (req, res) => {
    let sheetsStage = 'kết nối Google Sheets';
    try {
        if (!google) return res.status(500).json({ message: "Server thiếu thư viện 'googleapis'." });

        // 1. Kiểm tra cấu hình môi trường
        const SHEET_ID = process.env.GOOGLE_SHEET_ID;
        const CLIENT_EMAIL = process.env.GOOGLE_CLIENT_EMAIL;
        let PRIVATE_KEY = process.env.GOOGLE_PRIVATE_KEY;
        if (PRIVATE_KEY) {
            if (PRIVATE_KEY.startsWith('"') && PRIVATE_KEY.endsWith('"')) PRIVATE_KEY = PRIVATE_KEY.slice(1, -1);
            PRIVATE_KEY = PRIVATE_KEY.replace(/\\n/g, '\n');
        }

        if (!SHEET_ID || !CLIENT_EMAIL || !PRIVATE_KEY) {
            return res.status(500).json({ 
                message: `Thiếu cấu hình: ${!SHEET_ID ? 'SHEET_ID ' : ''}${!CLIENT_EMAIL ? 'CLIENT_EMAIL ' : ''}${!PRIVATE_KEY ? 'PRIVATE_KEY' : ''}. Xem Terminal để biết chi tiết.` 
            });
        }

        // 2. Lấy dữ liệu từ MongoDB
        const members = await Member.find().select('-__v -_id').lean();
        if (members.length === 0) {
            return res.status(400).json({ message: 'Database trống, không có gì để đồng bộ.' });
        }
        const archiveItems = await ArchiveItem.find().select('-__v').lean();

        // 3. Kết nối và đối chiếu mã thành viên trên hai sheet đã khôi phục
        const auth = new google.auth.GoogleAuth({
            credentials: {
                client_email: CLIENT_EMAIL,
                private_key: PRIVATE_KEY,
            },
            scopes: ['https://www.googleapis.com/auth/spreadsheets'],
        });

        const sheets = google.sheets({ version: 'v4', auth });
        sheetsStage = 'đọc danh sách thành viên hiện có trên hai sheet';
        const [existingDataIds, existingDDataIds] = await Promise.all([
            sheets.spreadsheets.values.get({
                spreadsheetId: SHEET_ID,
                range: 'Data!A2:B'
            }),
            sheets.spreadsheets.values.get({
                spreadsheetId: SHEET_ID,
                range: 'dData!A2:B'
            })
        ]);
        const getRows = response => response.data.values || [];
        const dataRowCount = existingDataIds.data.values?.length || 0;
        const dDataRowCount = existingDDataIds.data.values?.length || 0;
        let groups;
        try {
            groups = classifyMembersBySheetIds(
                members,
                getRows(existingDataIds),
                getRows(existingDDataIds)
            );
        } catch (error) {
            return res.status(409).json({
                message: `Đã dừng đồng bộ an toàn: ${error.message} Không có sheet nào bị thay đổi.`
            });
        }
        const dataMembers = orderMembersBySheetRows(groups.Data, getRows(existingDataIds));
        const dDataMembers = orderMembersBySheetRows(groups.dData, getRows(existingDDataIds));

        const rowsData = dataMembers.map(m => mapMemberToRow(m, 'Data'));
        const rowsdData = dDataMembers.map(m => mapMemberToRow(m, 'dData'));
        const biographyColumns = await ensureBiographyHeaders(sheets, SHEET_ID, ['Data', 'dData']);
        const updates = [];
        if (rowsData.length) {
            updates.push({ range: 'Data!A2', values: rowsData });
            updates.push({ range: `Data!${biographyColumns.Data}2`, values: dataMembers.map(member => [member.biography || '']) });
        }
        if (rowsdData.length) {
            updates.push({ range: 'dData!A2', values: rowsdData });
            updates.push({ range: `dData!${biographyColumns.dData}2`, values: dDataMembers.map(member => [member.biography || '']) });
        }

        if (updates.length) {
            sheetsStage = 'ghi dữ liệu đồng thời vào hai sheet';
            await sheets.spreadsheets.values.batchUpdate({
                spreadsheetId: SHEET_ID,
                requestBody: {
                    valueInputOption: 'USER_ENTERED',
                    data: updates
                }
            });
        }

        const staleRanges = [];
        if (dataRowCount > rowsData.length) {
            const firstStaleRow = rowsData.length + 2;
            const lastStaleRow = dataRowCount + 1;
            staleRanges.push(`Data!A${firstStaleRow}:P${lastStaleRow}`);
            staleRanges.push(`Data!${biographyColumns.Data}${firstStaleRow}:${biographyColumns.Data}${lastStaleRow}`);
        }
        if (dDataRowCount > rowsdData.length) {
            const firstStaleRow = rowsdData.length + 2;
            const lastStaleRow = dDataRowCount + 1;
            staleRanges.push(`dData!A${firstStaleRow}:O${lastStaleRow}`);
            staleRanges.push(`dData!${biographyColumns.dData}${firstStaleRow}:${biographyColumns.dData}${lastStaleRow}`);
        }
        if (staleRanges.length) {
            sheetsStage = 'xóa các dòng dữ liệu cũ dư ra trên hai sheet';
            await sheets.spreadsheets.values.batchClear({
                spreadsheetId: SHEET_ID,
                requestBody: { ranges: staleRanges }
            });
        }

        sheetsStage = `đồng bộ ${ARCHIVE_SHEET_NAME}`;
        await syncArchiveItemsToSheet(sheets, SHEET_ID, archiveItems);

        const sheetSourceById = new Map([
            ...dataMembers.map(member => [member.id, 'Data']),
            ...dDataMembers.map(member => [member.id, 'dData'])
        ]);
        await Member.bulkWrite(members.map(member => ({
            updateOne: {
                filter: { id: member.id },
                update: { $set: { sheet_source: sheetSourceById.get(member.id) } }
            }
        })), { ordered: true });

        await logToDB(req, 'update', `đồng bộ ${members.length} thành viên và ${archiveItems.length} tư liệu lên Google Sheets`);
        res.json({
            success: true,
            message: `Đã đồng bộ ${dataMembers.length} dòng vào Data, ${dDataMembers.length} dòng vào dData và ${archiveItems.length} tư liệu vào sheet "${ARCHIVE_SHEET_NAME}".`
        });

    } catch (error) {
        console.error('Google Sheets Export Error:', error);
        const statusCode = Number(error.code || error.response?.status);
        if (statusCode === 403) {
            const clientEmail = process.env.GOOGLE_CLIENT_EMAIL || 'chưa cấu hình GOOGLE_CLIENT_EMAIL';
            const googleError = error.response?.data?.error;
            const googleReasons = Array.isArray(googleError?.errors)
                ? googleError.errors.map(detail =>
                    [detail.reason, detail.location, detail.message].filter(Boolean).join(': ')
                ).filter(Boolean)
                : [];
            const googleDetails = googleReasons.length
                ? ` Chi tiết Google: ${googleReasons.join('; ')}.`
                : '';
            const permissionHint = sheetsStage === 'đọc danh sách thành viên hiện có trên hai sheet'
                ? 'Kiểm tra tài khoản dịch vụ còn quyền truy cập tệp và GOOGLE_SHEET_ID có trỏ đúng tệp không.'
                : sheetsStage === 'ghi dữ liệu đồng thời vào hai sheet'
                    ? 'Google từ chối ghi dữ liệu. Kiểm tra dung lượng Google Drive, quyền chỉnh sửa và vùng '
                        + 'được bảo vệ trên cả hai sheet.'
                    : `Google đang từ chối thao tác "${sheetsStage}". Kiểm tra quyền chỉnh sửa và vùng dữ liệu `
                        + 'được bảo vệ trên sheet tương ứng.';
            return res.status(403).json({
                message: `Google từ chối yêu cầu tại bước "${sheetsStage}". ${permissionHint} `
                    + `Email tài khoản dịch vụ hiện tại: "${clientEmail}". Chi tiết: ${error.message}.${googleDetails}`
            });
        }
        res.status(500).json({ message: 'Lỗi khi ghi lên Google Sheets: ' + error.message });
    }
};

const importSheets = async (req, res) => {
    const clean = (v) => v ? String(v).replace(/[^\w]/g, '').trim() : "";
    
    // Hàm hỗ trợ lấy dữ liệu linh hoạt
    const getCol = (row, keys, defaultValue = null) => {
        // row là object { normalized_header: value }
        for (const key of keys) {
            const searchKey = String(key).trim().toLowerCase().replace(/[\s_]+/g, '');
            if (row[searchKey] !== undefined && row[searchKey] !== null && String(row[searchKey]).trim() !== '') {
                return String(row[searchKey]).trim();
            }
        }
        return defaultValue;
    };

    const normalizeGender = (val) => {
        const s = (val || '').trim().toLowerCase();
        if (s === 'nữ' || s === 'nu' || s === 'female' || s === 'f' || s.includes('gái') || s.includes('bà') || s.includes('mẹ')) {
            return 'Nữ';
        }
        // Mặc định là "Nam" cho tất cả các trường hợp còn lại để đảm bảo dữ liệu hợp lệ.
        // Điều này xử lý các trường hợp: 'nam', 'male', chuỗi trống, hoặc các giá trị không xác định khác.
        return 'Nam';
    };

    try {
        if (!google) return res.status(500).json({ message: "Server thiếu thư viện 'googleapis'." });

        const SHEET_ID = process.env.GOOGLE_SHEET_ID;
        const CLIENT_EMAIL = process.env.GOOGLE_CLIENT_EMAIL;
        let PRIVATE_KEY = process.env.GOOGLE_PRIVATE_KEY;
        if (PRIVATE_KEY) {
            if (PRIVATE_KEY.startsWith('"') && PRIVATE_KEY.endsWith('"')) PRIVATE_KEY = PRIVATE_KEY.slice(1, -1);
            PRIVATE_KEY = PRIVATE_KEY.replace(/\\n/g, '\n');
        }

        if (!SHEET_ID || !CLIENT_EMAIL || !PRIVATE_KEY) {
            return res.status(500).json({ message: 'Chưa cấu hình Google Credentials trong file .env' });
        }

        const auth = new google.auth.GoogleAuth({
            credentials: { client_email: CLIENT_EMAIL, private_key: PRIVATE_KEY },
            scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
        });
        const sheets = google.sheets({ version: 'v4', auth });

        // Hàm đọc sheet
        const readSheet = async (sheetName) => {
            try {
                const res = await sheets.spreadsheets.values.get({
                    spreadsheetId: SHEET_ID,
                    range: `'${sheetName}'!A:Z`,
                    valueRenderOption: 'UNFORMATTED_VALUE',
                });
                const rows = res.data.values;
                if (!rows || rows.length < 2) return [];
                
                const headers = rows[0].map(h => h.toString().trim().toLowerCase().replace(/[\s_]+/g, ''));
                return rows.slice(1).map(row => {
                    const obj = {};
                    headers.forEach((header, index) => {
                        if (header) obj[header] = row[index] !== undefined ? row[index] : '';
                    });
                    return obj;
                });
            } catch (error) {
                throw new Error(`Không thể đọc sheet "${sheetName}": ${error.message}`);
            }
        };

        const [dataSheetRows, spouseRecords, existingBiographies] = await Promise.all([
            readSheet('Data'),
            readSheet('dData'),
            Member.find().select('id biography').lean()
        ]);
        const biographiesById = new Map(existingBiographies.map(member => [String(member.id), member.biography || '']));

        const allPeople = [
            ...dataSheetRows.filter(hasMemberIdentity).map(r => ({
                sheet_source: 'Data',
                id: getCol(r, ['id', 'mã', 'ma', 'code', 'stt', 'mã thành viên']) || ('M' + Date.now() + Math.random().toString(36).substr(2, 5)),
                fid: getCol(r, ['fid', 'father_id', 'cha', 'id cha', 'ma cha', 'mã cha', 'bố', 'id bố', 'mã bố', 'bo']),
                mid: getCol(r, ['mid', 'mother_id', 'mẹ', 'id mẹ', 'ma me', 'mã mẹ', 'ma mẹ']),
                // Sheet Data không có pid, nhưng nếu có thì vẫn đọc
                full_name: getCol(r, ['full_name', 'fullname', 'họ tên', 'tên', 'hoten', 'name']) || '',
                is_live: getCol(r, ['is_live', 'is_alive', 'alive', 'còn sống', 'con song'], '1') !== '0',
                gender: normalizeGender(getCol(r, ['gender', 'sex', 'giới tính', 'phái'])),
                birth_date: getCol(r, ['birth_date', 'birth', 'ngày sinh', 'ngay sinh', 'dob'], ''),
                death_date: getCol(r, ['death_date', 'death', 'ngày mất', 'ngay mat', 'dod'], ''),
                branch: getCol(r, ['branch', 'nhánh', 'chi'], 'Gốc'),
                address: getCol(r, ['address', 'adress', 'địa chỉ', 'dia chi'], ''),
                phone: getCol(r, ['phone', 'mobile', 'sđt', 'số điện thoại', 'tel'], ''),
                job: getCol(r, ['job', 'nghề nghiệp', 'nghe nghiep', 'công việc'], ''),
                biography: getCol(r, ['biography', 'life_story', 'lifestory', 'tiểu sử', 'tiểusử', 'tieusu', 'tiểu sử cuộc đời', 'tiểusửcuộcđời', 'tieusucuocdoi'], biographiesById.get(String(getCol(r, ['id', 'mã', 'ma', 'code', 'stt', 'mã thành viên']))) || ''),
                note: getCol(r, ['note', 'ghi chú', 'ghi chu', 'notes'], ''),
                image: getCol(r, ['image', 'photo', 'avatar', 'ảnh', 'anh', 'hình', 'hinh', 'url'], ''),
                generation: parseInt(getCol(r, ['generation', 'gen', 'đời', 'thế hệ'], 1)) || 1,
                order: parseInt(getCol(r, ['order', 'stt', 'thứ tự'], 1)) || 1,
                temp_id: `blood_${clean(r.id)}`
            })),
            ...spouseRecords.filter(hasMemberIdentity).map(r => ({
                sheet_source: 'dData',
                id: getCol(r, ['id', 'mã', 'ma', 'code', 'stt', 'mã thành viên']) || ('S' + Date.now() + Math.random().toString(36).substr(2, 5)),
                // Sheet dData có pid
                pid: getCol(r, ['pid', 'partner_id', 'vợ/chồng', 'id vợ/chồng', 'ma vo chong', 'mã vợ chồng']),
                full_name: getCol(r, ['full_name', 'fullname', 'họ tên', 'tên', 'hoten', 'name']) || '',
                is_live: getCol(r, ['is_live', 'is_alive', 'alive', 'còn sống', 'con song'], '1') !== '0',
                gender: normalizeGender(getCol(r, ['gender', 'sex', 'giới tính', 'phái'])),
                birth_date: getCol(r, ['birth_date', 'birth', 'ngày sinh', 'ngay sinh', 'dob'], ''),
                death_date: getCol(r, ['death_date', 'death', 'ngày mất', 'ngay mat', 'dod'], ''),
                branch: getCol(r, ['branch', 'nhánh', 'chi'], 'Gốc'),
                address: getCol(r, ['address', 'adress', 'địa chỉ', 'dia chi'], ''),
                phone: getCol(r, ['phone', 'mobile', 'sđt', 'số điện thoại', 'tel'], ''),
                job: getCol(r, ['job', 'nghề nghiệp', 'nghe nghiep', 'công việc'], ''),
                biography: getCol(r, ['biography', 'life_story', 'lifestory', 'tiểu sử', 'tiểusử', 'tieusu', 'tiểu sử cuộc đời', 'tiểusửcuộcđời', 'tieusucuocdoi'], biographiesById.get(String(getCol(r, ['id', 'mã', 'ma', 'code', 'stt', 'mã thành viên']))) || ''),
                note: getCol(r, ['note', 'ghi chú', 'ghi chu', 'notes'], ''),
                image: getCol(r, ['image', 'photo', 'avatar', 'ảnh', 'anh', 'hình', 'hinh', 'url'], ''),
                generation: parseInt(getCol(r, ['generation', 'gen', 'đời', 'thế hệ'], 1)) || 1,
                order: parseInt(getCol(r, ['order', 'stt', 'thứ tự'], 1)) || 1,
                temp_id: `spouse_${clean(r.id)}`
            }))
        ];

        const uniquePeople = validateReplacementMembers(allPeople);

        let replacedMemberCount = 0;
        let docs = [];
        const session = await mongoose.startSession();
        try {
            await session.withTransaction(async () => {
                replacedMemberCount = await Member.countDocuments({}).session(session);
                const existingMembers = await Member.find({ id: { $in: uniquePeople.map(person => person.id) } })
                    .select('id')
                    .session(session)
                    .lean();
                await Member.deleteMany({}, { session });
                docs = await Member.insertMany(uniquePeople, { session, ordered: true });
            });
        } finally {
            await session.endSession();
        }
        await logToDB(
            req,
            'update',
            `thay thế danh sách bằng dữ liệu Google Sheets (xóa ${replacedMemberCount} thành viên cũ, nạp ${docs.length} thành viên mới)`
        );
        res.json({ message: `Đã nạp thành công ${docs.length} thành viên từ Google Sheets!` });
    } catch (error) {
        console.error('Google Sheets Import Error:', error);
        res.status(500).json({ message: 'Lỗi khi nạp dữ liệu từ Google Sheets: ' + error.message });
    }
};

// --- Định nghĩa Routes ---

// Lấy danh sách thành viên (Có thể để công khai hoặc bảo vệ tùy bạn)
router.get('/members/diagnostics', auth, adminOnly, getGenealogyDiagnostics);
router.get('/members/diagnostics.csv', auth, adminOnly, exportGenealogyDiagnostics);
router.get('/members/relationship', auth, async (req, res) => {
    const firstId = typeof req.query.firstId === 'string' ? req.query.firstId.trim() : '';
    const secondId = typeof req.query.secondId === 'string' ? req.query.secondId.trim() : '';
    if (!firstId || !secondId || firstId.length > 160 || secondId.length > 160) {
        return res.status(400).json({
            success: false,
            message: 'Hãy chọn hai thành viên hợp lệ để tra cứu.'
        });
    }

    try {
        const members = await Member.find()
            .select('id full_name gender generation order branch fid mid')
            .lean();
        const result = findRelationship(firstId, secondId, members);
        if (result.status === 'member-not-found') {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy một trong hai thành viên đã chọn.'
            });
        }
        res.json({ success: true, ...result });
    } catch (error) {
        console.error('Lỗi tra cứu quan hệ giữa hai thành viên:', error);
        res.status(500).json({
            success: false,
            message: 'Không thể tra cứu quan hệ lúc này.'
        });
    }
});
router.get('/members', auth, getMembers);

// Thêm thành viên mới (Cần đăng nhập)
router.post(
    '/members',
    auth,
    authorizeMemberCreate,
    uploadMemberPhoto.single('image'),
    validateCreatedMemberBranch,
    createMember
);

// Cập nhật thành viên (Sửa)
router.put(
    '/members/:id',
    auth,
    authorizeMemberEdit,
    uploadMemberPhoto.single('image'),
    validateEditedMemberBranch,
    updateMember
);

router.post(
    '/members/:id/image',
    auth,
    authorizeMemberEdit,
    uploadMemberPhoto.single('image'),
    updateMemberImage
);

// Xóa thành viên
router.delete('/members/:id', auth, authorizeMemberEdit, deleteMember);

// Import Google Sheets
router.post('/import-sheets', auth, adminOnly, importSheets);

// Export to Google Sheets (Sync Up)
router.post('/export-sheets', auth, adminOnly, exportToGoogleSheets);

// THÊM MỚI: Route để xuất dữ liệu ra file CSV
router.get('/export-csv', auth, adminOnly, exportToCSV);

// Export family data in GEDCOM format
router.get('/export-gedcom', auth, adminOnly, exportToGEDCOM);

// THÊM MỚI: Route để import từ file CSV do người dùng tải lên
router.post('/import-csv', auth, adminOnly, uploadFile.single('csvfile'), async (req, res) => {
    // 'csvfile' phải khớp với tên field trong FormData ở frontend
    if (!req.file) {
        return res.status(400).json({ message: 'Vui lòng tải lên một file CSV.' });
    }

    const filePath = req.file.path;

    try {
        // Gọi hàm importCSV từ utils/importers.js đã có sẵn
        const result = await importCSV(filePath);
        let message = `Nhập dữ liệu thành công! Đã thêm/cập nhật ${result.total} thành viên.`;
        if (result.orphans > 0) {
            message += `\n\n⚠️ Cảnh báo: Phát hiện ${result.orphans} thành viên không có liên kết cha/mẹ. Vui lòng kiểm tra lại các cột 'fid' và 'mid' trong file CSV.`;
        }
        res.json({ message });
    } catch (error) {
        console.error('Lỗi khi import CSV:', error);
        res.status(500).json({ message: 'Lỗi xử lý file CSV: ' + error.message });
    } finally {
        // Xóa file tạm sau khi xử lý xong để dọn dẹp server
        fs.unlink(filePath, (err) => {
            if (err) console.error("Lỗi xóa file tạm:", err);
        });
    }
});

module.exports = router;