const ROLES = ['viewer', 'admin', 'owner'];
const BRANCHES = ['1', '2', '3', '4'];

const getInputBranch = user => {
    if (!user) return null;

    if (BRANCHES.includes(String(user.inputBranch || ''))) {
        return String(user.inputBranch);
    }

    const legacyBranchRole = /^branch_([1-4])$/.exec(user.role || '');
    return legacyBranchRole ? legacyBranchRole[1] : null;
};

const normalizeRole = role => {
    if (ROLES.includes(role)) return role;
    if (/^branch_[1-4]$/.test(role || '')) return 'viewer';
    return 'viewer';
};

const getPermissions = user => ({
    role: normalizeRole(user && user.role),
    inputBranch: getInputBranch(user)
});

module.exports = { BRANCHES, ROLES, getInputBranch, getPermissions, normalizeRole };
