(function (root) {
    const TIME_ZONE = 7;
    const SYNODIC_MONTH = 29.530588853;
    const PI = Math.PI;

    const julianDayFromDate = (day, month, year) => {
        const a = Math.floor((14 - month) / 12);
        const y = year + 4800 - a;
        const m = month + 12 * a - 3;
        let jd = day + Math.floor((153 * m + 2) / 5) + 365 * y
            + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) - 32045;
        if (jd < 2299161) {
            jd = day + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - 32083;
        }
        return jd;
    };

    const newMoon = k => {
        const t = k / 1236.85;
        const t2 = t * t;
        const t3 = t2 * t;
        const dr = PI / 180;
        let jd = 2415020.75933 + 29.53058868 * k + 0.0001178 * t2 - 0.000000155 * t3;
        jd += 0.00033 * Math.sin((166.56 + 132.87 * t - 0.009173 * t2) * dr);
        const m = 359.2242 + 29.10535608 * k - 0.0000333 * t2 - 0.00000347 * t3;
        const mPrime = 306.0253 + 385.81691806 * k + 0.0107306 * t2 + 0.00001236 * t3;
        const f = 21.2964 + 390.67050646 * k - 0.0016528 * t2 - 0.00000239 * t3;
        let correction = (0.1734 - 0.000393 * t) * Math.sin(m * dr)
            + 0.0021 * Math.sin(2 * m * dr)
            - 0.4068 * Math.sin(mPrime * dr)
            + 0.0161 * Math.sin(2 * mPrime * dr)
            - 0.0004 * Math.sin(3 * mPrime * dr)
            + 0.0104 * Math.sin(2 * f * dr)
            - 0.0051 * Math.sin((m + mPrime) * dr)
            - 0.0074 * Math.sin((m - mPrime) * dr)
            + 0.0004 * Math.sin((2 * f + m) * dr)
            - 0.0004 * Math.sin((2 * f - m) * dr)
            - 0.0006 * Math.sin((2 * f + mPrime) * dr)
            + 0.0010 * Math.sin((2 * f - mPrime) * dr)
            + 0.0005 * Math.sin((2 * mPrime + m) * dr);
        const deltaT = t < -11
            ? 0.001 + 0.000839 * t + 0.0002261 * t2 - 0.00000845 * t3 - 0.000000081 * t2 * t2
            : -0.000278 + 0.000265 * t + 0.000262 * t2;
        return jd + correction - deltaT;
    };

    const newMoonDay = k => Math.floor(newMoon(k) + 0.5 + TIME_ZONE / 24);

    const sunLongitudeSector = dayNumber => {
        const t = (dayNumber - 2451545.5 - TIME_ZONE / 24) / 36525;
        const t2 = t * t;
        const m = 357.52910 + 35999.05030 * t - 0.0001559 * t2 - 0.00000048 * t2 * t;
        const l0 = 280.46645 + 36000.76983 * t + 0.0003032 * t2;
        const dl = (1.914600 - 0.004817 * t - 0.000014 * t2) * Math.sin(m * PI / 180)
            + (0.019993 - 0.000101 * t) * Math.sin(2 * m * PI / 180)
            + 0.000290 * Math.sin(3 * m * PI / 180);
        let longitude = (l0 + dl) * PI / 180;
        longitude -= 2 * PI * Math.floor(longitude / (2 * PI));
        return Math.floor(longitude / PI * 6);
    };

    const lunarMonth11 = year => {
        const off = julianDayFromDate(31, 12, year) - 2415021;
        const k = Math.floor(off / SYNODIC_MONTH);
        let monthStart = newMoonDay(k);
        if (sunLongitudeSector(monthStart) >= 9) monthStart = newMoonDay(k - 1);
        return monthStart;
    };

    const leapMonthOffset = a11 => {
        const k = Math.floor(0.5 + (a11 - 2415021.076998695) / SYNODIC_MONTH);
        let last = 0;
        let i = 1;
        let arc = sunLongitudeSector(newMoonDay(k + i));
        do {
            last = arc;
            i += 1;
            arc = sunLongitudeSector(newMoonDay(k + i));
        } while (arc !== last && i < 14);
        return i - 1;
    };

    const solarToLunar = (day, month, year) => {
        if (!isValidSolarDate(day, month, year) || year < 1200 || year > 2200) return null;
        const dayNumber = julianDayFromDate(day, month, year);
        const k = Math.floor((dayNumber - 2415021.076998695) / SYNODIC_MONTH);
        let monthStart = newMoonDay(k + 1);
        if (monthStart > dayNumber) monthStart = newMoonDay(k);

        let a11 = lunarMonth11(year);
        let b11 = a11;
        let lunarYear;
        if (a11 >= monthStart) {
            lunarYear = year;
            a11 = lunarMonth11(year - 1);
        } else {
            lunarYear = year + 1;
            b11 = lunarMonth11(year + 1);
        }

        const lunarDay = dayNumber - monthStart + 1;
        const diff = Math.floor((monthStart - a11) / 29);
        let lunarMonth = diff + 11;
        let isLeapMonth = false;
        if (b11 - a11 > 365) {
            const leapOff = leapMonthOffset(a11);
            let leapMonth = leapOff - 2;
            if (leapMonth < 0) leapMonth += 12;
            if (diff >= leapOff) {
                lunarMonth = diff + 10;
                if (diff === leapOff) isLeapMonth = true;
            }
        }
        if (lunarMonth > 12) lunarMonth -= 12;
        if (lunarMonth >= 11 && diff < 4) lunarYear -= 1;
        return { day: lunarDay, month: lunarMonth, year: lunarYear, isLeapMonth };
    };

    const lunarToSolar = (day, month, year, isLeapMonth = false) => {
        if (!Number.isInteger(day) || !Number.isInteger(month) || !Number.isInteger(year)
            || day < 1 || day > 30 || month < 1 || month > 12 || year < 1200 || year > 2200) {
            return null;
        }
        let a11;
        let b11;
        if (month < 11) {
            a11 = lunarMonth11(year - 1);
            b11 = lunarMonth11(year);
        } else {
            a11 = lunarMonth11(year);
            b11 = lunarMonth11(year + 1);
        }
        const offset = (month - 11 + 12) % 12;
        let monthOffset = offset;
        if (b11 - a11 > 365) {
            const leapOff = leapMonthOffset(a11);
            let leapMonth = leapOff - 2;
            if (leapMonth < 0) leapMonth += 12;
            if (isLeapMonth && month !== leapMonth) return null;
            if (isLeapMonth || offset >= leapOff) monthOffset += 1;
        } else if (isLeapMonth) {
            return null;
        }
        const k = Math.floor(0.5 + (a11 - 2415021.076998695) / SYNODIC_MONTH);
        const monthStart = newMoonDay(k + monthOffset);
        const nextMonthStart = newMoonDay(k + monthOffset + 1);
        if (day > nextMonthStart - monthStart) return null;
        const date = dateFromJulianDay(monthStart + day - 1);
        return date && isValidSolarDate(date.day, date.month, date.year) ? date : null;
    };

    const dateFromJulianDay = jd => {
        let a;
        if (jd > 2299160) {
            const alpha = Math.floor((jd - 1867216.25) / 36524.25);
            a = jd + 1 + alpha - Math.floor(alpha / 4);
        } else {
            a = jd;
        }
        const b = a + 1524;
        const c = Math.floor((b - 122.1) / 365.25);
        const d = Math.floor(365.25 * c);
        const e = Math.floor((b - d) / 30.6001);
        const day = b - d - Math.floor(30.6001 * e);
        const month = e < 14 ? e - 1 : e - 13;
        const year = month > 2 ? c - 4716 : c - 4715;
        return { day, month, year };
    };

    const isValidSolarDate = (day, month, year) => {
        if (!Number.isInteger(day) || !Number.isInteger(month) || !Number.isInteger(year)
            || year < 1 || year > 9999 || month < 1 || month > 12) return false;
        const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
        const daysInMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
        return day >= 1 && day <= daysInMonth[month - 1];
    };

    const CAN = ["Giáp","Ất","Bính","Đinh","Mậu","Kỷ","Canh","Tân","Nhâm","Quý"];
    const CHI = ["Tý","Sửu","Dần","Mão","Thìn","Tỵ","Ngọ","Mùi","Thân","Dậu","Tuất","Hợi"];
    const getCanChiYear = year => `${CAN[(year + 6) % 10]} ${CHI[(year + 8) % 12]}`;
    const getCanChiDay = (day, month, year) => {
        const jd = julianDayFromDate(day, month, year);
        return `${CAN[(jd + 9) % 10]} ${CHI[(jd + 1) % 12]}`;
    };
    const lunarMonthCanChi = (month, year) => {
        const yearCan = (year + 6) % 10;
        return `${CAN[(yearCan * 2 + month + 1) % 10]} ${CHI[(month + 1) % 12]}`;
    };
    const formatLunar = value => {
        if (!value) return "";
        const leap = value.isLeapMonth ? " nhuận" : "";
        return `${value.day}/${value.month}${leap} ÂL${value.year ? " năm " + getCanChiYear(value.year) : ""}`;
    };
    const calendar = { solarToLunar, lunarToSolar, getCanChiYear, getCanChiDay, lunarMonthCanChi, formatLunar, julianDayFromDate };
    if (typeof module !== 'undefined' && module.exports) module.exports = calendar;
    if (root) root.VietnameseLunarCalendar = calendar;
})(typeof globalThis !== 'undefined' ? globalThis : this);
