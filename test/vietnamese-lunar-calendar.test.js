const test = require('node:test');
const assert = require('node:assert/strict');
const { lunarToSolar, solarToLunar } = require('../public/js/vietnamese-lunar-calendar');

test('converts Vietnamese lunar new year dates to their solar dates', () => {
    assert.deepEqual(lunarToSolar(1, 1, 2024), { day: 10, month: 2, year: 2024 });
    assert.deepEqual(lunarToSolar(1, 1, 2025), { day: 29, month: 1, year: 2025 });
    assert.deepEqual(lunarToSolar(1, 1, 2026), { day: 17, month: 2, year: 2026 });
});

test('round-trips solar dates and distinguishes leap lunar months', () => {
    const lunarDate = solarToLunar(22, 3, 2023);
    assert.deepEqual(lunarDate, { day: 1, month: 2, year: 2023, isLeapMonth: true });
    assert.deepEqual(lunarToSolar(1, 2, 2023, true), { day: 22, month: 3, year: 2023 });
    assert.deepEqual(lunarToSolar(1, 2, 2023), { day: 20, month: 2, year: 2023 });
});

test('rejects invalid lunar dates and dates outside the supported range', () => {
    assert.equal(lunarToSolar(31, 2, 2024), null);
    assert.equal(lunarToSolar(30, 1, 2023), null);
    assert.equal(lunarToSolar(1, 1, 1199), null);
});

test('provides Vietnamese Can-Chi labels for day, month and year', () => {
    const { getCanChiYear, getCanChiDay, lunarMonthCanChi, formatLunar } = require('../public/js/vietnamese-lunar-calendar');
    assert.equal(getCanChiYear(2024), 'Giáp Thìn');
    assert.equal(lunarMonthCanChi(1, 2024), 'Bính Dần');
    assert.match(getCanChiDay(10, 2, 2024), /^\\S+ \\S+$/);
    assert.equal(formatLunar({ day: 1, month: 1, year: 2024, isLeapMonth: false }), '1/1 ÂL năm Giáp Thìn');
});
