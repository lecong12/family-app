const crypto = require('crypto');

const MIN_PASSWORD_LENGTH = 6;
const generatePassword = () => String(crypto.randomInt(100000, 1000000));
const isValidPassword = password =>
    typeof password === 'string' && password.trim().length >= MIN_PASSWORD_LENGTH;

module.exports = { MIN_PASSWORD_LENGTH, generatePassword, isValidPassword };
