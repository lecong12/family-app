const crypto = require('crypto');

const PASSWORD_DIGITS = '0123456789';
const PASSWORD_UPPERCASE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const PASSWORD_CHARACTERS = PASSWORD_DIGITS + PASSWORD_UPPERCASE;

const generatePassword = () => {
    const characters = [
        PASSWORD_DIGITS[crypto.randomInt(PASSWORD_DIGITS.length)],
        PASSWORD_UPPERCASE[crypto.randomInt(PASSWORD_UPPERCASE.length)],
        PASSWORD_CHARACTERS[crypto.randomInt(PASSWORD_CHARACTERS.length)]
    ];
    for (let index = characters.length - 1; index > 0; index--) {
        const swapIndex = crypto.randomInt(index + 1);
        [characters[index], characters[swapIndex]] = [characters[swapIndex], characters[index]];
    }
    return characters.join('');
};

module.exports = generatePassword;
