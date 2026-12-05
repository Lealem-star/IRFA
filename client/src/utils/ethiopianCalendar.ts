/**
 * Ethiopian calendar (የኢትዮጵያ ዘመን አቆጣጠር).
 * Month 1 is Meskerem. Month 13 is Pagume (5 days, or 6 in a leap year).
 */

export interface EthiopianDate {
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

export function currentEthiopian(now: Date = new Date()): EthiopianDate {
  return gregorianToEthiopian(now);
}

export function ethiopianMonthName(month: number, language: 'en' | 'am' = 'en'): string {
  const monthInfo = ETHIOPIAN_MONTHS[month - 1];
  if (!monthInfo) return language === 'am' ? `ወር ${month}` : `Month ${month}`;
  return monthInfo[language];
}

export function formatPeriod(month: number, year: number, language: 'en' | 'am' = 'en'): string {
  return `${ethiopianMonthName(month, language)} ${year}`;
}

export function formatEthiopianDate(
  input: Date | string | number | null | undefined,
  withTime = false,
  language: 'en' | 'am' = 'en',
): string {
  if (input == null || input === '') return '—';
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return '—';
  const eth = gregorianToEthiopian(date);
  const datePart = `${eth.day} ${ethiopianMonthName(eth.month, language)} ${eth.year}`;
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
