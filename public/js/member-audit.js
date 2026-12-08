let memberAuditCursor = null;

function memberAuditActionLabel(action) {
    return ({ create: 'Thêm mới', update: 'Chỉnh sửa', delete: 'Xóa', restore: 'Khôi phục' })[action] || 'Thay đổi';
}

async function loadMemberAudit(loadOlder = false) {
    const list = document.getElementById('member-audit-list');
    const moreButton = document.getElementById('member-audit-more');
    if (!list || typeof isAdmin !== 'function' || !isAdmin()) return;
    if (loadOlder && !memberAuditCursor) return;
    if (!loadOlder) {
        memberAuditCursor = null;
        list.innerHTML = '<p style="text-align:center;color:var(--app-muted,#9aaac0);padding:16px;">Đang tải nhật ký...</p>';
    } else if (moreButton) {
        moreButton.disabled = true;
        moreButton.textContent = 'Đang tải...';
    }

    try {
        const params = new URLSearchParams({ limit: '30', t: String(Date.now()) });
        const memberId = document.getElementById('member-audit-member-filter')?.value.trim();
        const actor = document.getElementById('member-audit-actor-filter')?.value.trim();
        const action = document.getElementById('member-audit-action-filter')?.value;
        const from = document.getElementById('member-audit-from-filter')?.value;
        const to = document.getElementById('member-audit-to-filter')?.value;
        if (memberId) params.set('member_id', memberId);
        if (actor) params.set('actor', actor);
        if (action) params.set('action_type', action);
        if (from) params.set('from', from);
        if (to) params.set('to', to);
        if (loadOlder && memberAuditCursor) {
            params.set('before', memberAuditCursor.before);
            params.set('beforeId', memberAuditCursor.beforeId);
        }

        const response = await fetch(`${API_URL}/api/member-audit?${params}`, {
            headers: getManagedUserAuthHeaders()
        });
        const data = await response.json();
        if (!response.ok || !data.success) throw new Error(data.message || 'Không thể tải nhật ký thay đổi.');

        if (!data.logs?.length && !loadOlder) {
            list.innerHTML = '<p style="text-align:center;color:var(--app-muted,#9aaac0);padding:16px;">Chưa có nhật ký thay đổi hồ sơ.</p>';
        } else if (data.logs?.length) {
            const html = data.logs.map(log => {
                const actionLabel = memberAuditActionLabel(log.action_type);
                const color = log.action_type === 'delete' ? '#dc2626'
                    : log.action_type === 'create' ? '#059669'
                    : log.action_type === 'restore' ? '#2563eb' : '#b7791f';
                const date = log.created_at ? new Date(log.created_at).toLocaleString('vi-VN') : '';
                const title = escapeManagedUserText(log.target_member_name || 'Không rõ tên');
                const summary = escapeManagedUserText(log.summary || '');
                const actor = escapeManagedUserText(log.actor_name || 'Không rõ');
                const id = escapeManagedUserText(String(log._id || ''));
                const restored = Boolean(log.restored_at);
                const restoreButton = !restored && ['create', 'update', 'delete'].includes(log.action_type)
                    ? `<button type="button" onclick="restoreMemberAudit('${id}')" style="border:1px solid var(--app-accent,#f1ad43);color:var(--app-accent,#f1ad43);background:transparent;border-radius:6px;padding:5px 9px;cursor:pointer;">Khôi phục</button>`
                    : restored ? '<span style="color:#059669;font-size:.82em;">Đã khôi phục</span>' : '';
                return `<article style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;border:1px solid var(--border-color,#e5e7eb);border-radius:9px;padding:11px 12px;background:var(--app-surface,#192436);color:var(--app-text,#e5edf7);">
                    <div style="min-width:0;flex:1;">
                        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                            <strong style="color:${color};">${actionLabel}</strong>
                            <strong>${title}</strong>
                            <span style="font-size:.82em;color:var(--app-muted,#9aaac0);">ID ${escapeManagedUserText(String(log.target_member_id || ''))}</span>
                        </div>
                        <div style="font-size:.9em;margin-top:4px;overflow-wrap:anywhere;">${summary}</div>
                        <div style="font-size:.8em;color:var(--app-muted,#9aaac0);margin-top:5px;">${actor} · ${date}</div>
                    </div>
                    <div style="display:flex;gap:7px;align-items:center;flex-wrap:wrap;">
                        <button type="button" onclick="openMemberAuditDetail('${id}')" style="border:1px solid var(--app-border,#3b4b61);border-radius:6px;padding:5px 9px;background:var(--app-surface-muted,#202d40);color:var(--app-text,#e5edf7);cursor:pointer;">Chi tiết</button>
                        ${restoreButton}
                    </div>
                </article>`;
            }).join('');
            if (loadOlder) list.insertAdjacentHTML('beforeend', html);
            else list.innerHTML = html;
        }
        memberAuditCursor = data.nextCursor || null;
        if (moreButton) {
            moreButton.hidden = !data.hasMore;
            moreButton.style.display = data.hasMore ? 'block' : 'none';
            moreButton.disabled = false;
            moreButton.textContent = 'Xem nhật ký cũ hơn';
        }
    } catch (error) {
        console.error('Lỗi tải nhật ký thay đổi:', error);
        if (!loadOlder) {
            list.innerHTML = `<p style="text-align:center;color:#dc2626;padding:16px;">${escapeManagedUserText(error.message || 'Không thể tải nhật ký.')}</p>`;
            if (moreButton) { moreButton.hidden = true; moreButton.style.display = 'none'; }
        } else if (moreButton) {
            moreButton.disabled = false;
            moreButton.textContent = 'Thử tải lại';
        }
    }
}

function formatMemberAuditValue(field, value) {
    if (value === null || value === undefined || value === '') return '—';
    if (field === 'image') return value ? 'Có ảnh đại diện' : 'Không có ảnh';
    if (field === 'is_live') return value === true || value === 1 || value === '1' ? 'Còn sống' : 'Đã mất';
    if (typeof value === 'object') return JSON.stringify(value);
    return String(value);
}

async function openMemberAuditDetail(logId) {
    try {
        const response = await fetch(`${API_URL}/api/member-audit/${encodeURIComponent(logId)}`, {
            headers: getManagedUserAuthHeaders()
        });
        const data = await response.json();
        if (!response.ok || !data.success) throw new Error(data.message || 'Không thể tải chi tiết nhật ký.');
        const log = data.log;
        const labels = {
            full_name: 'Họ tên', gender: 'Giới tính', birth_date: 'Ngày sinh', death_date: 'Ngày mất',
            is_live: 'Tình trạng', fid: 'Mã cha', mid: 'Mã mẹ', pid: 'Mã vợ/chồng',
            generation: 'Đời', order: 'Thứ tự', branch: 'Chi/phái', address: 'Địa chỉ',
            phone: 'Điện thoại', job: 'Nghề nghiệp', biography: 'Tiểu sử', note: 'Ghi chú',
            image: 'Ảnh đại diện', sheet_source: 'Nguồn dữ liệu'
        };
        const snapshotsHtml = (log.snapshots || []).map(snapshot => {
            const before = snapshot.before || {};
            const after = snapshot.after || {};
            const fields = [...new Set([...Object.keys(before), ...Object.keys(after)])]
                .filter(field => field !== '_id' && field !== '__v')
                .filter(field => JSON.stringify(before[field] ?? null) !== JSON.stringify(after[field] ?? null));
            const rows = fields.map(field => `<tr>
                <th style="text-align:left;padding:7px;border-bottom:1px solid var(--app-border,#2d3b50);color:var(--app-text,#e5edf7);">${escapeManagedUserText(labels[field] || field)}</th>
                <td style="padding:7px;border-bottom:1px solid var(--app-border,#2d3b50);overflow-wrap:anywhere;">${escapeManagedUserText(formatMemberAuditValue(field, before[field]))}</td>
                <td style="padding:7px;border-bottom:1px solid var(--app-border,#2d3b50);overflow-wrap:anywhere;">${escapeManagedUserText(formatMemberAuditValue(field, after[field]))}</td>
            </tr>`).join('');
            const beforeExists = Boolean(snapshot.before);
            const afterExists = Boolean(snapshot.after);
            return `<section style="margin:14px 0;">
                <h4 style="margin:0 0 7px;">ID ${escapeManagedUserText(String(snapshot.member_id))} · ${escapeManagedUserText(before.full_name || after.full_name || 'Thành viên')}</h4>
                ${beforeExists || afterExists
                    ? `<div style="overflow-x:auto;"><table style="width:100%;border-collapse:collapse;font-size:.9em;color:var(--app-text,#e5edf7);"><thead><tr><th></th><th style="text-align:left;padding:7px;">Trước</th><th style="text-align:left;padding:7px;">Sau</th></tr></thead><tbody>${rows || '<tr><td colspan="3" style="padding:8px;">Không có trường dữ liệu thay đổi.</td></tr>'}</tbody></table></div>`
                    : `<p style="font-size:.9em;color:var(--app-muted,#9aaac0);">${beforeExists ? 'Hồ sơ đã bị xóa.' : afterExists ? 'Hồ sơ được tạo mới.' : 'Không có dữ liệu hồ sơ.'}</p>`}
            </section>`;
        }).join('');
        const modal = document.createElement('div');
        modal.id = 'member-audit-detail-modal';
        modal.className = 'modal';
        modal.style.cssText = 'display:block;position:fixed;inset:0;z-index:1200;overflow:auto;background:rgba(2,8,18,.78);padding:20px;';
        const canRestore = !log.restored_at && ['create', 'update', 'delete'].includes(log.action_type);
        modal.innerHTML = `<div class="modal-content" style="max-width:900px;margin:3vh auto;padding:20px;border-radius:12px;max-height:90vh;overflow:auto;background:var(--app-surface,#192436);color:var(--app-text,#e5edf7);border:1px solid var(--app-border,#2d3b50);box-shadow:0 18px 60px rgba(0,0,0,.35);">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;">
                <div><h2 style="margin:0 0 5px;">Chi tiết nhật ký thay đổi</h2><p style="margin:0;color:var(--app-muted,#9aaac0);font-size:.9em;">${escapeManagedUserText(log.target_member_name || '')} · ID ${escapeManagedUserText(String(log.target_member_id || ''))}</p></div>
                <button type="button" onclick="closeMemberAuditDetail()" aria-label="Đóng" style="border:0;background:transparent;color:var(--app-text,#e5edf7);font-size:26px;cursor:pointer;">&times;</button>
            </div>
            <p style="font-size:.9em;color:var(--app-muted,#9aaac0);">${escapeManagedUserText(memberAuditActionLabel(log.action_type))} · ${escapeManagedUserText(log.actor_name || 'Không rõ')} · ${log.created_at ? new Date(log.created_at).toLocaleString('vi-VN') : ''}</p>
            <p>${escapeManagedUserText(log.summary || '')}</p>
            ${snapshotsHtml}
            ${log.restored_at ? '<p style="color:#059669;">Nhật ký này đã được khôi phục.</p>' : ''}
            <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:18px;">
                ${canRestore ? `<button type="button" onclick="restoreMemberAudit('${escapeManagedUserText(String(log._id))}')" class="btn btn-warning">Khôi phục dữ liệu</button>` : ''}
                <button type="button" onclick="closeMemberAuditDetail()" class="btn btn-secondary" style="background:var(--app-surface-muted,#202d40);border-color:var(--app-border,#2d3b50);color:var(--app-text,#e5edf7);">Đóng</button>
            </div>
        </div>`;
        document.getElementById('member-audit-detail-modal')?.remove();
        document.body.appendChild(modal);
        modal.addEventListener('click', event => { if (event.target === modal) closeMemberAuditDetail(); });
    } catch (error) {
        console.error('Lỗi tải chi tiết nhật ký:', error);
        alert(error.message || 'Không thể tải chi tiết nhật ký.');
    }
}

function closeMemberAuditDetail() {
    document.getElementById('member-audit-detail-modal')?.remove();
}

async function restoreMemberAudit(logId) {
    if (!confirm('Khôi phục phiên bản dữ liệu được chọn? Hệ thống sẽ kiểm tra xem hồ sơ có bị thay đổi sau thời điểm ghi nhật ký hay không. Nếu phát hiện xung đột, thao tác sẽ bị từ chối để tránh ghi đè dữ liệu mới.')) return;
    try {
        const response = await fetch(`${API_URL}/api/member-audit/${encodeURIComponent(logId)}/restore`, {
            method: 'POST',
            headers: getManagedUserAuthHeaders()
        });
        const data = await response.json();
        if (!response.ok || !data.success) throw new Error(data.message || 'Không thể khôi phục dữ liệu.');
        closeMemberAuditDetail();
        await loadMemberAudit();
        await loadRecentActivities();
        if (typeof loadAndRenderAll === 'function') await loadAndRenderAll();
        alert(data.message || 'Đã khôi phục dữ liệu.');
    } catch (error) {
        console.error('Lỗi khôi phục dữ liệu:', error);
        alert(error.message || 'Không thể khôi phục dữ liệu.');
    }
}
