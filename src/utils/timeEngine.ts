import { STATIC_CAIRO_MAGHRIB_UTC2 } from '../data/cairoMaghribTable';
import type {
  CairoDateParts,
  GhurubiPeriod,
  GhurubiTimeParts,
  MaghribOverrideCache,
  WeeklyStartRule,
} from '../types/irrigation';

export const CAIRO_TIMEZONE = 'Africa/Cairo';
/** القاعدة المعتمدة: بعد أذان المغرب بتوقيت القاهرة بـ 5 دقائق تكون الساعة 12:00 غروبي بالضبط */
export const GHURUBI_AFTER_MAGHRIB_MINUTES = 5;

const ARABIC_DAYS = [
  'الأحد',
  'الإثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
  'السبت',
];

const ARABIC_MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

const cairoFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: CAIRO_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  weekday: 'short',
  hour12: false,
});

function pad2(n: number): string {
  return String(Math.floor(Math.abs(n))).padStart(2, '0');
}

/**
 * قانون التوقيت الصيفي المصري رقم 34 لسنة 2023 (مرجع احتياطي دقيق):
 * يبدأ آخر جمعة من أبريل الساعة 00:00 (تُقدّم الساعة إلى 01:00)
 * وينتهي آخر خميس من أكتوبر الساعة 24:00 (تُؤخّر الساعة ساعة واحدة).
 */
export function getEgyptDSTOffsetMinutesFallback(utcEpochMs: number): number {
  const probeWinter = new Date(utcEpochMs + 2 * 3600000);
  const year = probeWinter.getUTCFullYear();

  // Last Friday of April (00:00 EET = prev day 22:00 UTC)
  let lastApr = new Date(Date.UTC(year, 3, 30));
  while (lastApr.getUTCDay() !== 5) {
    lastApr = new Date(lastApr.getTime() - 86400000);
  }
  const dstStartUtc = Date.UTC(year, 3, lastApr.getUTCDate()) - 2 * 3600000;

  // Last Thursday of October end (24:00 EEST = 21:00 UTC on last Thursday)
  let lastOct = new Date(Date.UTC(year, 9, 31));
  while (lastOct.getUTCDay() !== 4) {
    lastOct = new Date(lastOct.getTime() - 86400000);
  }
  const dstEndUtc = Date.UTC(year, 9, lastOct.getUTCDate()) + 21 * 3600000;

  return utcEpochMs >= dstStartUtc && utcEpochMs < dstEndUtc ? 180 : 120;
}

/**
 * يعيد فرق توقيت القاهرة عن UTC بالدقائق (120 شتاءً، 180 صيفاً)
 */
export function getCairoOffsetMinutes(epochMs: number): number {
  try {
    const parts = cairoFormatter.formatToParts(new Date(epochMs));
    const map: Record<string, string> = {};
    for (const p of parts) {
      map[p.type] = p.value;
    }
    let hour = Number(map.hour);
    if (hour === 24) hour = 0;
    const asUtc = Date.UTC(
      Number(map.year),
      Number(map.month) - 1,
      Number(map.day),
      hour,
      Number(map.minute),
      Number(map.second)
    );
    const roundedEpoch = Math.floor(epochMs / 1000) * 1000;
    const diff = Math.round((asUtc - roundedEpoch) / 60000);
    if (diff === 120 || diff === 180) return diff;
  } catch {
    // Fallback below if browser lacks Africa/Cairo tzdata
  }
  return getEgyptDSTOffsetMinutesFallback(epochMs);
}

/**
 * يحوّل لحظة زمنية (UTC epoch ms) إلى مكونات اليوم والتاريخ والساعة بتوقيت القاهرة
 */
export function epochMsToCairoParts(epochMs: number): CairoDateParts {
  const offsetMin = getCairoOffsetMinutes(epochMs);
  const shifted = new Date(epochMs + offsetMin * 60000);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  const day = shifted.getUTCDate();
  const hour = shifted.getUTCHours();
  const minute = shifted.getUTCMinutes();
  const second = shifted.getUTCSeconds();
  const weekday = shifted.getUTCDay();

  // Cross-check weekday if Intl works
  let finalWeekday = weekday;
  try {
    const parts = cairoFormatter.formatToParts(new Date(epochMs));
    const wd = parts.find((p) => p.type === 'weekday')?.value;
    if (wd && wd in WEEKDAY_MAP) finalWeekday = WEEKDAY_MAP[wd];
  } catch {
    // Keep UTC-shifted weekday
  }

  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    weekday: finalWeekday,
    ymd: `${year}-${pad2(month)}-${pad2(day)}`,
    md: `${pad2(month)}-${pad2(day)}`,
    isDST: offsetMin === 180,
  };
}

/**
 * يحوّل تاريخ ووقت محلي بتوقيت القاهرة (HH:MM:SS) إلى UTC epoch ms بدقة تامة
 */
export function cairoWallTimeToEpochMs(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second = 0
): number {
  const naiveUtc = Date.UTC(year, month - 1, day, hour, minute, second);
  // Two-pass offset resolution for DST transition accuracy
  const off1 = getCairoOffsetMinutes(naiveUtc - 120 * 60000);
  const candidate = naiveUtc - off1 * 60000;
  const off2 = getCairoOffsetMinutes(candidate);
  return naiveUtc - off2 * 60000;
}

/** إضافة أيام لتاريخ YYYY-MM-DD */
export function addDaysToYMD(ymd: string, deltaDays: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

export function parseYMD(ymd: string): { year: number; month: number; day: number; md: string } {
  const [year, month, day] = ymd.split('-').map(Number);
  return { year, month, day, md: `${pad2(month)}-${pad2(day)}` };
}

/**
 * يعيد لحظة أذان المغرب (UTC epoch ms) ليوم معين بتوقيت القاهرة YYYY-MM-DD.
 * الأولوية:
 * 1) القيمة المحدّثة من الإنترنت والمخزنة محلياً (إن وجدت)
 * 2) الجدول السنوي الثابت المدمج (محسوب بالوقت الشتوي UTC+2 ثم يُحوّل بدقة)
 * مضافاً إليها التعديل اليدوي للمستخدم (± دقائق).
 */
export function getMaghribEpochMs(
  ymd: string,
  cache: MaghribOverrideCache | null,
  maghribOffsetMinutes = 0
): number {
  const cached = cache?.byDate?.[ymd];
  if (typeof cached === 'number' && Number.isFinite(cached)) {
    return cached + maghribOffsetMinutes * 60000;
  }
  const { year, month, day, md } = parseYMD(ymd);
  const timeStr = STATIC_CAIRO_MAGHRIB_UTC2[md] ?? '18:00:00';
  const [hh, mm, ss = 0] = timeStr.split(':').map(Number);
  // القيمة في الجدول المدمج هي بالتوقيت الشتوي القياسي UTC+2، لذا نحوّلها مباشرة إلى UTC
  const maghribUtc = Date.UTC(year, month - 1, day, hh, mm, ss) - 120 * 60000;
  return maghribUtc + maghribOffsetMinutes * 60000;
}

/**
 * يعيد لحظة بداية الساعة 12:00 غروبي لليوم المحدد = أذان المغرب + 5 دقائق + تعديل المستخدم
 */
export function getGhurubiAnchorEpochMs(
  ymd: string,
  cache: MaghribOverrideCache | null,
  maghribOffsetMinutes = 0
): number {
  return (
    getMaghribEpochMs(ymd, cache, maghribOffsetMinutes) +
    GHURUBI_AFTER_MAGHRIB_MINUTES * 60000
  );
}

/**
 * يحوّل أي لحظة زمنية (epoch ms) إلى التوقيت الغروبي الدقيق.
 * في لحظة (المغرب + 5 دقائق) بالضبط تكون الساعة 12:00:00 ليلاً.
 */
export function epochMsToGhurubi(
  epochMs: number,
  cache: MaghribOverrideCache | null,
  maghribOffsetMinutes = 0
): GhurubiTimeParts {
  const cairoDate = epochMsToCairoParts(epochMs);
  const todayAnchor = getGhurubiAnchorEpochMs(cairoDate.ymd, cache, maghribOffsetMinutes);

  let anchorEpochMs: number;
  let nextAnchorEpochMs: number;

  if (epochMs >= todayAnchor) {
    anchorEpochMs = todayAnchor;
    nextAnchorEpochMs = getGhurubiAnchorEpochMs(
      addDaysToYMD(cairoDate.ymd, 1),
      cache,
      maghribOffsetMinutes
    );
  } else {
    anchorEpochMs = getGhurubiAnchorEpochMs(
      addDaysToYMD(cairoDate.ymd, -1),
      cache,
      maghribOffsetMinutes
    );
    nextAnchorEpochMs = todayAnchor;
  }

  let elapsedMs = epochMs - anchorEpochMs;
  if (elapsedMs < 0) elapsedMs = 0;

  // في الأيام التي يتجاوز فيها الفاصل بين مغربين 24 ساعة بعدة ثوانٍ،
  // نثبت القراءة على 11:59:59 نهاراً حتى يحين فعلياً موعد المغرب+5 الجديد
  const maxBeforeNextCycleMs = 24 * 3600000 - 1;
  if (elapsedMs > maxBeforeNextCycleMs) {
    elapsedMs = maxBeforeNextCycleMs;
  }

  const totalSeconds = Math.floor(elapsedMs / 1000);
  const hour24 = Math.floor(totalSeconds / 3600);
  const minute = Math.floor((totalSeconds % 3600) / 60);
  const second = totalSeconds % 60;

  const period: GhurubiPeriod = hour24 < 12 ? 'night' : 'day';
  const periodLabel = period === 'night' ? 'ليلاً' : 'نهاراً';
  const mod12 = hour24 % 12;
  const hour12 = mod12 === 0 ? 12 : mod12;

  return {
    hour12,
    hour24,
    minute,
    second,
    period,
    periodLabel,
    anchorEpochMs,
    nextAnchorEpochMs,
    remainingToNextAnchorMs: Math.max(0, nextAnchorEpochMs - epochMs),
    cairoDate,
  };
}

/**
 * يحوّل إدخال المستخدم بالتوقيت الغروبي على يوم ميلادي طبيعي (YYYY-MM-DD) إلى UTC epoch ms.
 * - عند اختيار "ليلاً" (من المغرب+5 وحتى 11:59 بعدها): ينطلق من مغرب+5 لنفس اليوم المحدد.
 * - عند اختيار "نهاراً" (ساعات الصباح/النهار لليوم المحدد): ينطلق من مغرب+5 لليوم السابق + 12 ساعة.
 */
export function ghurubiInputToEpochMs(
  ymd: string,
  period: GhurubiPeriod,
  hour12: number,
  minute: number,
  cache: MaghribOverrideCache | null,
  maghribOffsetMinutes = 0
): number {
  const clampedH = Math.max(1, Math.min(12, Math.floor(hour12)));
  const clampedM = Math.max(0, Math.min(59, Math.floor(minute)));
  const hourOffsetInHalf = clampedH === 12 ? 0 : clampedH;

  if (period === 'night') {
    const anchor = getGhurubiAnchorEpochMs(ymd, cache, maghribOffsetMinutes);
    return anchor + (hourOffsetInHalf * 60 + clampedM) * 60000;
  } else {
    const prevAnchor = getGhurubiAnchorEpochMs(
      addDaysToYMD(ymd, -1),
      cache,
      maghribOffsetMinutes
    );
    return prevAnchor + ((12 + hourOffsetInHalf) * 60 + clampedM) * 60000;
  }
}

// --- أدوات التنسيق العربي الدقيق ---

export function getArabicDayName(weekday: number): string {
  return ARABIC_DAYS[weekday] ?? '';
}

export function getArabicMonthName(month1to12: number): string {
  return ARABIC_MONTHS[month1to12 - 1] ?? '';
}

/**
 * يحوّل القاعدة الأسبوعية (يوم الأسبوع + ساعة غروبي + دقيقة + ليلاً/نهاراً)
 * إلى أقرب دورة أسبوعية نشطة الآن، أو الدورة الأسبوعية القادمة إذا لم تبدأ بعد.
 */
export function resolveWeeklyCycleStartEpochMs(
  rule: WeeklyStartRule,
  totalMinutes: number,
  nowMs: number,
  cache: MaghribOverrideCache | null,
  maghribOffsetMinutes = 0
): number {
  const todayParts = epochMsToCairoParts(nowMs);
  const diffToTarget = ((rule.weekday - todayParts.weekday) % 7 + 7) % 7;
  const totalMs = Math.max(0, totalMinutes) * 60000;

  const candidates: number[] = [];
  for (const weekOffset of [-14, -7, 0, 7]) {
    const ymd = addDaysToYMD(todayParts.ymd, diffToTarget + weekOffset);
    const startMs = ghurubiInputToEpochMs(
      ymd,
      rule.period,
      rule.hour12,
      rule.minute,
      cache,
      maghribOffsetMinutes
    );
    candidates.push(startMs);
  }
  candidates.sort((a, b) => a - b);

  // 1) Active cycle right now: start <= now < start + totalMs
  if (totalMs > 0) {
    for (const startMs of candidates) {
      if (nowMs >= startMs && nowMs < startMs + totalMs) {
        return startMs;
      }
    }
  }

  // 2) Otherwise next upcoming weekly start
  for (const startMs of candidates) {
    if (startMs > nowMs) {
      return startMs;
    }
  }

  return candidates[candidates.length - 1];
}

export function formatWeeklyRuleLabel(rule: WeeklyStartRule): string {
  const day = getArabicDayName(rule.weekday);
  const periodLabel = rule.period === 'night' ? 'ليلاً' : 'نهاراً';
  return `كل ${day} · ${pad2(rule.hour12)}:${pad2(rule.minute)} ${periodLabel}`;
}

export const ARABIC_WEEKDAYS_ORDER: { value: number; label: string }[] = [
  { value: 6, label: 'السبت' },
  { value: 0, label: 'الأحد' },
  { value: 1, label: 'الإثنين' },
  { value: 2, label: 'الثلاثاء' },
  { value: 3, label: 'الأربعاء' },
  { value: 4, label: 'الخميس' },
  { value: 5, label: 'الجمعة' },
];

export function formatCairoDateFull(epochMs: number): string {
  const p = epochMsToCairoParts(epochMs);
  return `${getArabicDayName(p.weekday)} ${p.day} ${getArabicMonthName(p.month)} ${p.year}`;
}

export function formatCairoDateShort(epochMs: number): string {
  const p = epochMsToCairoParts(epochMs);
  return `${getArabicDayName(p.weekday)} ${p.day} ${getArabicMonthName(p.month)}`;
}

export function formatCairoTime12(epochMs: number, includeSeconds = false): string {
  const p = epochMsToCairoParts(epochMs);
  const period = p.hour < 12 ? 'ص' : 'م';
  const h12 = p.hour % 12 === 0 ? 12 : p.hour % 12;
  const base = `${pad2(h12)}:${pad2(p.minute)}`;
  return includeSeconds ? `${base}:${pad2(p.second)} ${period}` : `${base} ${period}`;
}

export function formatCairoTimeDigits(epochMs: number): {
  time: string;
  seconds: string;
  period: string;
  dayName: string;
  dateLabel: string;
  isDST: boolean;
} {
  const p = epochMsToCairoParts(epochMs);
  const period = p.hour < 12 ? 'صباحاً' : 'مساءً';
  const h12 = p.hour % 12 === 0 ? 12 : p.hour % 12;
  return {
    time: `${pad2(h12)}:${pad2(p.minute)}`,
    seconds: pad2(p.second),
    period,
    dayName: getArabicDayName(p.weekday),
    dateLabel: `${p.day} ${getArabicMonthName(p.month)} ${p.year}`,
    isDST: p.isDST,
  };
}

export function formatGhurubiTime12(
  epochMs: number,
  cache: MaghribOverrideCache | null,
  maghribOffsetMinutes = 0,
  includeSeconds = false
): string {
  const g = epochMsToGhurubi(epochMs, cache, maghribOffsetMinutes);
  const base = `${pad2(g.hour12)}:${pad2(g.minute)}`;
  return includeSeconds
    ? `${base}:${pad2(g.second)} ${g.periodLabel}`
    : `${base} ${g.periodLabel}`;
}

/**
 * يحسب قراءة التوقيت الغروبي الدقيقة اعتماداً على مرجع واحد ثابت لبداية الدورة (anchorEpochMs)
 * بنظام 24 ساعة بالضبط (1440 دقيقة)، بحيث لا ينقص أو يزيد أي دور دقيقة عند عبور أذان المغرب
 * في الأيام المتتالية (فمثلاً 01:27 نهاراً + 12 ساعة = 01:27 ليلاً دائماً، و10:44 نهاراً + 1:58 = 12:42 ليلاً).
 */
export function formatGhurubiFromAnchor(
  epochMs: number,
  anchorEpochMs: number
): string {
  const elapsedMinutes = Math.round((epochMs - anchorEpochMs) / 60000);
  const modDay = ((elapsedMinutes % 1440) + 1440) % 1440;
  const periodLabel = modDay < 720 ? 'ليلاً' : 'نهاراً';
  const hour24 = Math.floor(modDay / 60);
  const minute = modDay % 60;
  const mod12 = hour24 % 12;
  const hour12 = mod12 === 0 ? 12 : mod12;
  return `${pad2(hour12)}:${pad2(minute)} ${periodLabel}`;
}

export function formatGhurubiDigits(
  epochMs: number,
  cache: MaghribOverrideCache | null,
  maghribOffsetMinutes = 0
): {
  time: string;
  seconds: string;
  periodLabel: string;
  period: GhurubiPeriod;
  remainingText: string;
} {
  const g = epochMsToGhurubi(epochMs, cache, maghribOffsetMinutes);
  return {
    time: `${pad2(g.hour12)}:${pad2(g.minute)}`,
    seconds: pad2(g.second),
    periodLabel: g.periodLabel,
    period: g.period,
    remainingText: formatCountdownMs(g.remainingToNextAnchorMs, false),
  };
}

export function formatDurationMinutes(totalMinutes: number): string {
  const mTotal = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(mTotal / 60);
  const m = mTotal % 60;
  if (h === 0) return `${m} د`;
  if (m === 0) {
    if (h === 1) return 'ساعة واحدة';
    if (h === 2) return 'ساعتان';
    return `${h} س`;
  }
  return `${h} س ${m} د`;
}

export function formatDurationVerbose(totalMinutes: number): string {
  const mTotal = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(mTotal / 60);
  const m = mTotal % 60;
  const parts: string[] = [];
  if (h > 0) {
    if (h === 1) parts.push('ساعة');
    else if (h === 2) parts.push('ساعتان');
    else if (h <= 10) parts.push(`${h} ساعات`);
    else parts.push(`${h} ساعة`);
  }
  if (m > 0 || parts.length === 0) {
    if (m === 1) parts.push('دقيقة');
    else if (m === 2) parts.push('دقيقتان');
    else if (m <= 10) parts.push(`${m} دقائق`);
    else parts.push(`${m} دقيقة`);
  }
  return parts.join(' و');
}

export function formatCountdownMs(ms: number, includeSeconds = true): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (includeSeconds) {
    return `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
  }
  if (h === 0) return `${m} دقيقة`;
  return `${h} س ${pad2(m)} د`;
}

export function formatHoursMinutesInput(totalMinutes: number): { hours: number; minutes: number } {
  const safe = Math.max(0, Math.round(totalMinutes));
  return { hours: Math.floor(safe / 60), minutes: safe % 60 };
}

/**
 * تحديث جدول مواقيت أذان المغرب للقاهرة لسنة كاملة عند توفر إنترنت
 * من API الرسمي للهيئة المصرية العامة للمساحة (AlAdhan method=5).
 */
export async function fetchCairoMaghribYear(
  year: number,
  timeoutMs = 8000
): Promise<Record<string, number> | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const url = `https://api.aladhan.com/v1/calendar/${year}?latitude=30.0444&longitude=31.2357&method=5`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    const json = await res.json();
    const data = json?.data;
    if (!data || typeof data !== 'object') return null;

    const result: Record<string, number> = {};
    for (const monthKey of Object.keys(data)) {
      const days = data[monthKey];
      if (!Array.isArray(days)) continue;
      for (const dayItem of days) {
        const gregDate: string | undefined = dayItem?.date?.gregorian?.date; // DD-MM-YYYY
        const maghribRaw: string | undefined = dayItem?.timings?.Maghrib; // "17:05 (EET)"
        if (!gregDate || !maghribRaw) continue;
        const [ddStr, mmStr, yyyyStr] = gregDate.split('-');
        const y = Number(yyyyStr);
        const mo = Number(mmStr);
        const d = Number(ddStr);
        const timeMatch = maghribRaw.match(/(\d{1,2}):(\d{2})/);
        if (!timeMatch) continue;
        const hh = Number(timeMatch[1]);
        const mi = Number(timeMatch[2]);
        const ymd = `${y}-${pad2(mo)}-${pad2(d)}`;
        if (maghribRaw.includes('EEST')) {
          result[ymd] = Date.UTC(y, mo - 1, d, hh, mi, 0) - 180 * 60000;
        } else if (maghribRaw.includes('EET')) {
          result[ymd] = Date.UTC(y, mo - 1, d, hh, mi, 0) - 120 * 60000;
        } else {
          result[ymd] = cairoWallTimeToEpochMs(y, mo, d, hh, mi, 0);
        }
      }
    }
    return Object.keys(result).length >= 360 ? result : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
