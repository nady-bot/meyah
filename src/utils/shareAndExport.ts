import { isNative, shareFile } from './nativeAlarm';
import type {
  ComputedSchedule,
  IrrigationPlan,
  MaghribOverrideCache,
} from '../types/irrigation';
import {
  formatCairoDateShort,
  formatCairoTime12,
  formatDurationMinutes,
  formatDurationVerbose,
  formatGhurubiFromAnchor,
  formatWeeklyRuleLabel,
} from './timeEngine';

export function buildWhatsAppText(
  plan: IrrigationPlan,
  schedule: ComputedSchedule,
  cache: MaghribOverrideCache | null,
  maghribOffsetMinutes: number
): string {
  const gFmt = (ms: number) => formatGhurubiFromAnchor(ms, schedule.anchorEpochMs);
  const lines: string[] = [];
  lines.push(`*${plan.name}*`);
  lines.push(`تتكرر أسبوعياً: ${formatWeeklyRuleLabel(plan.weeklyRule)}`);
  lines.push(
    `البداية: ${formatCairoDateShort(schedule.startEpochMs)} — الساعة ${gFmt(schedule.startEpochMs)}`
  );
  lines.push(`إجمالي الوقت: ${formatDurationVerbose(schedule.totalMinutes)}`);
  lines.push('━━━━━━━━━━━━━━');

  for (const turn of schedule.turns) {
    const startDay = formatCairoDateShort(turn.startEpochMs);
    const endDay = formatCairoDateShort(turn.endEpochMs);
    const sameDay = startDay === endDay;

    lines.push(
      `*${turn.index + 1}. ${turn.name}* (${formatDurationMinutes(turn.durationMinutes)})`
    );
    lines.push(
      `   من: ${startDay} — ${gFmt(turn.startEpochMs)}`
    );
    lines.push(
      `   إلى: ${sameDay ? startDay : endDay} — ${gFmt(turn.endEpochMs)}`
    );

    if (turn.subTurns.length > 0) {
      for (const sub of turn.subTurns) {
        lines.push(
          `   ↳ ${sub.name} (${formatDurationMinutes(sub.durationMinutes)}): ${gFmt(sub.startEpochMs)} ← ${gFmt(sub.endEpochMs)}`
        );
      }
    }
    if (turn.note) {
      lines.push(`   ملاحظة: ${turn.note}`);
    }
    lines.push('');
  }

  lines.push('━━━━━━━━━━━━━━');
  lines.push(
    `*نهاية الدورة:* ${formatCairoDateShort(schedule.endEpochMs)} — ${gFmt(schedule.endEpochMs)}`
  );
  lines.push('');
  lines.push('الساعة 12:00 ليلاً = بعد أذان المغرب بتوقيت القاهرة بـ 5 دقائق.');
  return lines.join('\n');
}

function icsEscape(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
}

function formatICSDateUTC(epochMs: number): string {
  const d = new Date(epochMs);
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}` +
    `T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`
  );
}

/**
 * ينشئ ملف تقويم .ics متوافق مع أندرويد (Google Calendar) للتنبيه المضمون
 * عند بداية مياه كل شخص (وكل اسم فرعي) حتى لو كان التطبيق مغلقاً بالكامل.
 */
export function buildScheduleICS(
  plan: IrrigationPlan,
  schedule: ComputedSchedule,
  cache: MaghribOverrideCache | null,
  maghribOffsetMinutes: number,
  warnBeforeEndMinutes: number
): string {
  const nowStamp = formatICSDateUTC(Date.now());
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Meyah ElDor//Irrigation Scheduler//AR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${icsEscape(plan.name)}`,
  ];

  const addEvent = (
    uid: string,
    title: string,
    description: string,
    startMs: number,
    endMs: number
  ) => {
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${uid}@meyah-eldor.local`);
    lines.push(`DTSTAMP:${nowStamp}`);
    lines.push(`DTSTART:${formatICSDateUTC(startMs)}`);
    lines.push(`DTEND:${formatICSDateUTC(Math.max(startMs + 60000, endMs))}`);
    lines.push(`SUMMARY:${icsEscape(title)}`);
    lines.push(`DESCRIPTION:${icsEscape(description)}`);
    lines.push('BEGIN:VALARM');
    lines.push('TRIGGER:PT0M');
    lines.push('ACTION:DISPLAY');
    lines.push(`DESCRIPTION:${icsEscape(title)}`);
    lines.push('END:VALARM');
    if (warnBeforeEndMinutes > 0) {
      lines.push('BEGIN:VALARM');
      lines.push(`TRIGGER:-PT${warnBeforeEndMinutes}M`);
      lines.push('ACTION:DISPLAY');
      lines.push(`DESCRIPTION:${icsEscape(`قرب موعد: ${title} بعد ${warnBeforeEndMinutes} دقيقة`)}`);
      lines.push('END:VALARM');
    }
    lines.push('END:VEVENT');
  };

  const gFmt = (ms: number) => formatGhurubiFromAnchor(ms, schedule.anchorEpochMs);
  for (const turn of schedule.turns) {
    const descLines = [
      `الخطة: ${plan.name}`,
      `المدة: ${formatDurationMinutes(turn.durationMinutes)}`,
      `البداية: ${formatCairoDateShort(turn.startEpochMs)} | ${gFmt(turn.startEpochMs)} (القاهرة: ${formatCairoTime12(turn.startEpochMs)})`,
      `النهاية: ${formatCairoDateShort(turn.endEpochMs)} | ${gFmt(turn.endEpochMs)} (القاهرة: ${formatCairoTime12(turn.endEpochMs)})`,
    ];
    if (turn.note) descLines.push(`ملاحظة: ${turn.note}`);
    addEvent(
      `turn-${plan.id}-${turn.id}-${turn.startEpochMs}`,
      `بداية مياه: ${turn.name}`,
      descLines.join('\n'),
      turn.startEpochMs,
      turn.endEpochMs
    );

    for (const sub of turn.subTurns) {
      addEvent(
        `sub-${plan.id}-${sub.id}-${sub.startEpochMs}`,
        `بداية مياه: ${sub.name} (${turn.name})`,
        `المدة: ${formatDurationMinutes(sub.durationMinutes)}\nالبداية: ${gFmt(sub.startEpochMs)} (القاهرة: ${formatCairoTime12(sub.startEpochMs)})`,
        sub.startEpochMs,
        sub.endEpochMs
      );
    }
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  if (isNative) {
    void shareFile(filename, content);
    return;
  }
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * يرسم صورة جدول ري عالية الدقة (PNG) بالكامل دون إنترنت عبر HTML5 Canvas
 * بالتوقيت الغروبي فقط لمنع أي لخبطة.
 */
export async function generateScheduleImageBlob(
  plan: IrrigationPlan,
  schedule: ComputedSchedule,
  cache: MaghribOverrideCache | null,
  maghribOffsetMinutes: number
): Promise<Blob | null> {
  try {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }
  } catch {
    // ignore
  }

  const width = 1000;
  const padX = 48;
  const headerH = 224;
  const colHeaderH = 56;
  const footerH = 148;
  const rowMainH = 84;
  const rowSubH = 54;

  let tableBodyH = 0;
  for (const t of schedule.turns) {
    tableBodyH += rowMainH + t.subTurns.length * rowSubH;
  }
  const height = headerH + colHeaderH + Math.max(120, tableBodyH) + footerH + 40;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#F7F8F6';
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = '#0D6E6E';
  ctx.fillRect(0, 0, width, headerH);

  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = '#CCFBF1';
  ctx.font = '600 22px "IBM Plex Sans Arabic", sans-serif';
  ctx.fillText('مياه الدور — جدول الري الأسبوعي', width - padX, 46);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 38px "Readex Pro", "IBM Plex Sans Arabic", sans-serif';
  ctx.fillText(plan.name, width - padX, 100);

  const gFmt = (ms: number) => formatGhurubiFromAnchor(ms, schedule.anchorEpochMs);
  ctx.fillStyle = '#E6F4F1';
  ctx.font = '500 23px "IBM Plex Sans Arabic", sans-serif';
  ctx.fillText(
    `البداية: ${formatCairoDateShort(schedule.startEpochMs)}  ·  الساعة ${gFmt(schedule.startEpochMs)}`,
    width - padX,
    154
  );

  ctx.fillStyle = '#FDE68A';
  ctx.font = '600 22px "IBM Plex Sans Arabic", sans-serif';
  ctx.fillText(
    `إجمالي الوقت: ${formatDurationVerbose(schedule.totalMinutes)}   ·   ${formatWeeklyRuleLabel(plan.weeklyRule)}`,
    width - padX,
    194
  );

  let y = headerH;
  ctx.fillStyle = '#E8ECE7';
  ctx.fillRect(0, y, width, colHeaderH);

  const colIdxX = width - padX;
  const colNameX = width - padX - 48;
  const colDurX = 430;
  const colTimeX = 205;

  ctx.fillStyle = '#31423C';
  ctx.font = '700 20px "IBM Plex Sans Arabic", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('#', colIdxX, y + colHeaderH / 2);
  ctx.fillText('الاسم واليوم', colNameX, y + colHeaderH / 2);
  ctx.textAlign = 'center';
  ctx.fillText('المدة', colDurX, y + colHeaderH / 2);
  ctx.fillStyle = '#92400E';
  ctx.fillText('من ← إلى', colTimeX, y + colHeaderH / 2);

  y += colHeaderH;

  for (let i = 0; i < schedule.turns.length; i++) {
    const turn = schedule.turns[i];
    ctx.fillStyle = i % 2 === 0 ? '#FFFFFF' : '#FBFDFB';
    ctx.fillRect(0, y, width, rowMainH);

    ctx.strokeStyle = '#DCE2DC';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padX, y + rowMainH);
    ctx.lineTo(width - padX, y + rowMainH);
    ctx.stroke();

    ctx.textAlign = 'right';
    ctx.fillStyle = '#0D6E6E';
    ctx.font = '700 22px "IBM Plex Mono", monospace';
    ctx.fillText(String(turn.index + 1), colIdxX, y + 32);

    ctx.fillStyle = '#14201C';
    ctx.font = '700 24px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText(turn.name, colNameX, y + 32);

    const startDay = formatCairoDateShort(turn.startEpochMs);
    const endDay = formatCairoDateShort(turn.endEpochMs);
    ctx.fillStyle = '#5B6B65';
    ctx.font = '500 18px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText(startDay === endDay ? startDay : `${startDay} ← ${endDay}`, colNameX, y + 62);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#14201C';
    ctx.font = '600 21px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText(formatDurationMinutes(turn.durationMinutes), colDurX, y + rowMainH / 2);

    ctx.fillStyle = '#92400E';
    ctx.font = '700 21px "IBM Plex Mono", "IBM Plex Sans Arabic", monospace';
    ctx.fillText(gFmt(turn.startEpochMs), colTimeX, y + 29);
    ctx.fillStyle = '#785028';
    ctx.font = '500 18px "IBM Plex Mono", "IBM Plex Sans Arabic", monospace';
    ctx.fillText(`إلى ${gFmt(turn.endEpochMs)}`, colTimeX, y + 60);

    y += rowMainH;

    for (const sub of turn.subTurns) {
      ctx.fillStyle = '#F3F6F3';
      ctx.fillRect(0, y, width, rowSubH);

      ctx.strokeStyle = '#E4E9E4';
      ctx.beginPath();
      ctx.moveTo(padX, y + rowSubH);
      ctx.lineTo(width - padX - 42, y + rowSubH);
      ctx.stroke();

      ctx.textAlign = 'right';
      ctx.fillStyle = '#33443E';
      ctx.font = '500 20px "IBM Plex Sans Arabic", sans-serif';
      ctx.fillText(`↳ ${sub.name}`, colNameX - 16, y + rowSubH / 2);

      ctx.textAlign = 'center';
      ctx.fillStyle = '#475A54';
      ctx.font = '500 18px "IBM Plex Sans Arabic", sans-serif';
      ctx.fillText(formatDurationMinutes(sub.durationMinutes), colDurX, y + rowSubH / 2);

      ctx.fillStyle = '#92400E';
      ctx.font = '600 17px "IBM Plex Mono", "IBM Plex Sans Arabic", monospace';
      ctx.fillText(`${gFmt(sub.startEpochMs)} ← ${gFmt(sub.endEpochMs)}`, colTimeX, y + rowSubH / 2);

      y += rowSubH;
    }
  }

  y += 20;
  ctx.fillStyle = '#14201C';
  ctx.fillRect(padX, y, width - padX * 2, 114);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#FDE68A';
  ctx.font = '600 20px "IBM Plex Sans Arabic", sans-serif';
  ctx.fillText('نهاية الدورة بالكامل', width - padX - 28, y + 36);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 27px "IBM Plex Sans Arabic", sans-serif';
  ctx.fillText(
    `${formatCairoDateShort(schedule.endEpochMs)}   ·   ${gFmt(schedule.endEpochMs)}`,
    width - padX - 28,
    y + 78
  );

  ctx.textAlign = 'center';
  ctx.fillStyle = '#5B6B65';
  ctx.font = '500 17px "IBM Plex Sans Arabic", sans-serif';
  ctx.fillText(
    'الساعة 12:00 ليلاً = بعد أذان المغرب بتوقيت القاهرة بـ 5 دقائق بالضبط',
    width / 2,
    height - 24
  );

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png', 1);
  });
}
