const { getPermissions } = require('./permissions');

const canViewGenealogy = user => {
    const role = getPermissions(user).role;
    return role === 'admin' || role === 'owner' || user?.accessApproved === true;
};

module.exports = { canViewGenealogy };
