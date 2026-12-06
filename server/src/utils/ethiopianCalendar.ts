/**
 * Ethiopian calendar (የኢትዮጵያ ዘመን አቆጣጠር).
 * Month 1 is Meskerem. Month 13 is Pagume (5 days, or 6 in a leap year).
 * A leap year is one where year % 4 === 3.
 * Conversion uses the Ethiopic epoch (JDN 1723856) from calendrical calculations.
 *
 * All calendar-date conversions and reporting boundaries explicitly use
 * Africa/Addis_Ababa, independent of the host/process OS timezone.
 */

export const ADDIS_ABABA_TIMEZONE = 'Africa/Addis_Ababa';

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

const addisDateFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: ADDIS_ABABA_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

function getZonedDateTimeParts(
  date: Date,
  timeZone: string = ADDIS_ABABA_TIMEZONE
): { year: number; month: number; day: number; hour: number; minute: number; second: number } {
  const formatter = timeZone === ADDIS_ABABA_TIMEZONE ? addisDateFormatter : new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const map: Record<string, number> = {};
  for (const p of parts) {
    if (p.type !== 'literal') {
      map[p.type] = Number.parseInt(p.value, 10);
    }
  }
  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour: map.hour === 24 ? 0 : map.hour,
    minute: map.minute,
    second: map.second,
  };
}

/**
 * Extract the Gregorian calendar date (year, month, day) in Africa/Addis_Ababa.
 */
export function getAddisAbabaDateParts(date: Date): GregorianDate {
  const parts = getZonedDateTimeParts(date, ADDIS_ABABA_TIMEZONE);
  return { year: parts.year, month: parts.month, day: parts.day };
}

/**
 * Convert an Africa/Addis_Ababa local midnight (00:00:00.000) for a Gregorian date
 * into an exact UTC Date instant, independent of host/process TZ.
 */
export function addisAbabaMidnightUtc(year: number, month: number, day: number): Date {
  const utcGuess = Date.UTC(year, month - 1, day, 0, 0, 0, 0);
  const zonedAtGuess = getZonedDateTimeParts(new Date(utcGuess), ADDIS_ABABA_TIMEZONE);
  const zonedAsUtc = Date.UTC(
    zonedAtGuess.year,
    zonedAtGuess.month - 1,
    zonedAtGuess.day,
    zonedAtGuess.hour,
    zonedAtGuess.minute,
    zonedAtGuess.second,
    0
  );
  const offsetMs = zonedAsUtc - utcGuess;
  return new Date(utcGuess - offsetMs);
}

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
  const g = getAddisAbabaDateParts(date);
  return jdnToEthiopian(gregorianToJdn(g.year, g.month, g.day));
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
  const utcMs = Date.UTC(2024, 8, 11) + delta * 86400000;
  const date = new Date(utcMs);
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}

export function currentEthiopian(now: Date = new Date()): EthiopianDate {
  return gregorianToEthiopian(now);
}

/**
 * Returns exact UTC instants for an Ethiopian month in Africa/Addis_Ababa:
 * - start: Addis Ababa 00:00:00.000 on day 1 of the month
 * - nextStart: Addis Ababa 00:00:00.000 on day 1 of the next Ethiopian month (use with `lt`)
 * - end: nextStart - 1ms (legacy inclusive convenience)
 */
export function ethiopianMonthBounds(
  year: number,
  month: number
): { start: Date; nextStart: Date; end: Date } {
  const startG = ethiopianToGregorian(year, month, 1);
  const nextMonth = month === 13 ? 1 : month + 1;
  const nextYear = month === 13 ? year + 1 : year;
  const nextStartG = ethiopianToGregorian(nextYear, nextMonth, 1);

  const start = addisAbabaMidnightUtc(startG.year, startG.month, startG.day);
  const nextStart = addisAbabaMidnightUtc(nextStartG.year, nextStartG.month, nextStartG.day);
  const end = new Date(nextStart.getTime() - 1);
  return { start, nextStart, end };
}

/**
 * Returns exact UTC instants for today in Africa/Addis_Ababa:
 * - start: Addis Ababa 00:00:00.000 today
 * - nextStart: Addis Ababa 00:00:00.000 tomorrow (use with `lt`)
 */
export function addisAbabaTodayBounds(now: Date = new Date()): { start: Date; nextStart: Date } {
  const g = getAddisAbabaDateParts(now);
  const start = addisAbabaMidnightUtc(g.year, g.month, g.day);
  const nextDayUtc = new Date(Date.UTC(g.year, g.month - 1, g.day + 1));
  const nextStart = addisAbabaMidnightUtc(
    nextDayUtc.getUTCFullYear(),
    nextDayUtc.getUTCMonth() + 1,
    nextDayUtc.getUTCDate()
  );
  return { start, nextStart };
}

export function formatEthiopianDate(input: Date | string | number, withTime = false): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return '—';
  const eth = gregorianToEthiopian(date);
  const datePart = `${eth.day} ${ethiopianMonthName(eth.month)} ${eth.year}`;
  if (!withTime) return datePart;
  const parts = getZonedDateTimeParts(date, ADDIS_ABABA_TIMEZONE);
  const hh = String(parts.hour).padStart(2, '0');
  const mm = String(parts.minute).padStart(2, '0');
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
