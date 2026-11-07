const crypto = require('crypto');

const generateAccountPassword = () => String(crypto.randomInt(1000)).padStart(3, '0');

module.exports = generateAccountPassword;
