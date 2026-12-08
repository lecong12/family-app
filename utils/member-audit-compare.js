const normalizeForCompare = value => {
    if (value === null || value === undefined) return value;
    if (value instanceof Date) return value.toISOString();
    if (Array.isArray(value)) return value.map(normalizeForCompare);
    if (typeof value === 'object') {
        const out = {};
        Object.keys(value).sort().forEach(key => {
            if (key === '_id' || key === '__v') return;
            out[key] = normalizeForCompare(value[key]);
        });
        return out;
    }
    return value;
};

const sameMemberData = (left, right) =>
    JSON.stringify(normalizeForCompare(left)) === JSON.stringify(normalizeForCompare(right));

module.exports = { normalizeForCompare, sameMemberData };
