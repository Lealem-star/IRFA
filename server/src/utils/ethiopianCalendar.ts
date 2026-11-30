/**
 * Ethiopian calendar (የኢትዮጵያ ዘመን አቆጣጠር).
 * Month 1 is Meskerem. Month 13 is Pagume (5 days, or 6 in a leap year).
 * A leap year is one where year % 4 === 3.
 * Conversion uses the Ethiopic epoch (JDN 1723856) from calendrical calculations.
 */

export interface EthiopianDate {
  year: number;
  month: number;
  day: number;
}

export interface GregorianDate {
  year: number;
  month: number;
  day: number;
}

export const ETHIOPIAN_MONTHS = [
  { index: 1, en: 'Meskerem', am: 'መስከረም' },
  { index: 2, en: 'Tikimt', am: 'ጥቅምት' },
  { index: 3, en: 'Hidar', am: 'ኅዳር' },
  { index: 4, en: 'Tahsas', am: 'ታኅሣሥ' },
  { index: 5, en: 'Tir', am: 'ጥር' },
  { index: 6, en: 'Yekatit', am: 'የካቲት' },
  { index: 7, en: 'Megabit', am: 'መጋቢት' },
  { index: 8, en: 'Miazia', am: 'ሚያዝያ' },
  { index: 9, en: 'Ginbot', am: 'ግንቦት' },
  { index: 10, en: 'Sene', am: 'ሰኔ' },
  { index: 11, en: 'Hamle', am: 'ሐምሌ' },
  { index: 12, en: 'Nehase', am: 'ነሐሴ' },
  { index: 13, en: 'Pagume', am: 'ጳጉሜ' },
] as const;

const ETHIOPIC_EPOCH = 1723856;

export function isEthiopianLeapYear(year: number): boolean {
  return year % 4 === 3;
}

export function daysInEthiopianMonth(year: number, month: number): number {
  if (month < 1 || month > 13) return 0;
  if (month === 13) return isEthiopianLeapYear(year) ? 6 : 5;
  return 30;
}

export function ethiopianMonthName(month: number): string {
  return ETHIOPIAN_MONTHS[month - 1]?.en || `Month ${month}`;
}

export function formatPeriod(month: number, year: number): string {
  return `${ethiopianMonthName(month)} ${year}`;
}

function gregorianToJdn(year: number, month: number, day: number): number {
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  return day + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) - 32045;
}

function jdnToEthiopian(jdn: number): EthiopianDate {
  const r = (jdn - ETHIOPIC_EPOCH) % 1461;
  const n = (r % 365) + 365 * Math.floor(r / 1460);
  const year = 4 * Math.floor((jdn - ETHIOPIC_EPOCH) / 1461) + Math.floor(r / 365) - Math.floor(r / 1460);
  const month = Math.floor(n / 30) + 1;
  const day = (n % 30) + 1;
  return { year, month, day };
}

export function gregorianToEthiopian(date: Date): EthiopianDate {
  return jdnToEthiopian(gregorianToJdn(date.getFullYear(), date.getMonth() + 1, date.getDate()));
}

/** Days elapsed since Meskerem 1, year 1. Leap years are those with year % 4 === 3. */
function ethiopianSerial(year: number, month: number, day: number): number {
  const leapsBeforeYear = year > 3 ? Math.floor((year - 4) / 4) + 1 : 0;
  return (year - 1) * 365 + leapsBeforeYear + (month - 1) * 30 + (day - 1);
}

export function ethiopianToGregorian(year: number, month: number, day: number): GregorianDate {
  // Anchor verified by the forward conversion: Meskerem 1, 2017 EC = 11 September 2024 GC.
  const anchorSerial = ethiopianSerial(2017, 1, 1);
  const delta = ethiopianSerial(year, month, day) - anchorSerial;
  const date = new Date(2024, 8, 11);
  date.setDate(date.getDate() + delta);
  return { year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() };
}

export function currentEthiopian(now: Date = new Date()): EthiopianDate {
  return gregorianToEthiopian(now);
}

export function ethiopianMonthBounds(year: number, month: number): { start: Date; end: Date } {
  const startG = ethiopianToGregorian(year, month, 1);
  const endG = ethiopianToGregorian(year, month, daysInEthiopianMonth(year, month));
  return {
    start: new Date(startG.year, startG.month - 1, startG.day, 0, 0, 0, 0),
    end: new Date(endG.year, endG.month - 1, endG.day, 23, 59, 59, 999),
  };
}

export function formatEthiopianDate(input: Date | string | number, withTime = false): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return '—';
  const eth = gregorianToEthiopian(date);
  const datePart = `${eth.day} ${ethiopianMonthName(eth.month)} ${eth.year}`;
  if (!withTime) return datePart;
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${datePart}, ${hh}:${mm}`;
}

export function ethiopianYearChoices(spanPast = 1, spanFuture = 2, now: Date = new Date()): number[] {
  const current = currentEthiopian(now).year;
  const years: number[] = [];
  for (let year = current - spanPast; year <= current + spanFuture; year += 1) {
    years.push(year);
  }
  return years;
}
