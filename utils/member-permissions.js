function isAdminOrOwner(user) {
    return user?.role === 'admin' || user?.role === 'owner';
}

function canEditMember(user, member) {
    if (isAdminOrOwner(user)) return true;
    return Boolean(
        user?.inputBranch
        && member
        && String(member.branch || '') === String(user.inputBranch)
    );
}

function canCreateMember(user, branch) {
    if (isAdminOrOwner(user)) return true;
    return Boolean(user?.inputBranch && String(branch || '') === String(user.inputBranch));
}

module.exports = { canEditMember, canCreateMember };
