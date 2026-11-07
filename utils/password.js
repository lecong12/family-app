const crypto = require('crypto');

const generatePassword = () => String(crypto.randomInt(1000)).padStart(3, '0');

module.exports = generatePassword;
