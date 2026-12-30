import {Capacitor, registerPlugin} from '@capacitor/core';
import {Directory, Encoding, Filesystem} from '@capacitor/filesystem';
import {LocalNotifications} from '@capacitor/local-notifications';
import {Share} from '@capacitor/share';
import type {AppSettings, IrrigationPlan, MaghribOverrideCache} from '../types/irrigation';
import {computePlanSchedule} from './scheduler';
import {formatGhurubiFromAnchor} from './timeEngine';

export const isNative = Capacitor.isNativePlatform();

interface AlarmItem {id: number; at: number; title: string; body: string; sound: boolean; vibrate: boolean; tone: string; repeat: number}
type Permission = 'fullScreen' | 'overlay';
const Alarm = registerPlugin<{
  sync(o: {alarms: AlarmItem[]}): Promise<void>;
  test(o: {tone: string}): Promise<void>;
  status(): Promise<Record<Permission, boolean>>;
  openSettings(o: {kind: Permission}): Promise<void>;
}>('Alarm');

export const getTone = (): string => localStorage.getItem('alarm_tone') || 'chime';
export const setTone = (tone: string): void => localStorage.setItem('alarm_tone', tone);

async function allowed(): Promise<boolean> {
  let p = await LocalNotifications.checkPermissions();
  if (p.display !== 'granted') p = await LocalNotifications.requestPermissions();
  return p.display === 'granted';
}

let count = 0;
let queue: Promise<void> = Promise.resolve();

/** Registers the next weeks of water turns with the Android alarm clock. */
export function syncAlarms(plan: IrrigationPlan, cache: MaghribOverrideCache, settings: AppSettings): void {
  if (!isNative) return;
  queue = queue.then(async () => {
    await allowed();
    const cfg = settings.alerts;
    const now = Date.now();
    // one entry per instant: a group and its first name start together
    const events = new Map<string, {at: number; title: string; body: string; repeat: number}>();
    const add = (kind: 'start' | 'warn', at: number, title: string, body: string) => {
      if (at > now) events.set(`${kind}${at}`, {at, title, body, repeat: kind === 'warn' ? 12 : 0});
    };
    for (let week = 0; week <= 4; week++) {
      const s = computePlanSchedule(plan, now + week * 7 * 86400000, cache, settings.maghribOffsetMinutes);
      // same sunset-based time the app shows, followed by the phone (Cairo) time
      const clock = (ms: number) =>
        `${formatGhurubiFromAnchor(ms, s.anchorEpochMs)} (القاهرة ${new Date(ms).toLocaleTimeString('ar-EG', {hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Cairo'})})`;
      for (const turn of s.turns) {
        if (turn.durationMinutes <= 0) continue;
        if (cfg.alertOnStart) add('start', turn.startEpochMs, `بداية مياه: ${turn.name}`, `الساعة ${clock(turn.startEpochMs)} بتوقيت القاهرة`);
        if (cfg.alertOnSubStart)
          for (const sub of turn.subTurns)
            add('start', sub.startEpochMs, `بداية مياه: ${sub.name}`, `ضمن ${turn.name} · ${clock(sub.startEpochMs)}`);
        const warn = cfg.warnBeforeEndMinutes;
        if (warn > 0 && turn.durationMinutes > warn)
          add('warn', turn.endEpochMs - warn * 60000, `قرب انتهاء دور: ${turn.name}`, `متبقي ${warn} دقائق`);
      }
    }
    const list = [...events.values()]
      .sort((a, b) => a.at - b.at)
      .slice(0, 400)
      .map((e, i) => ({...e, id: i + 1, sound: cfg.soundEnabled, vibrate: cfg.vibrationEnabled, tone: getTone()}));
    await Alarm.sync({alarms: list});
    count = list.length;
  }).catch((e) => console.error(e));
}

export async function testAlarm(): Promise<string> {
  if (!(await allowed())) return 'فعّل إذن الإشعارات من إعدادات الهاتف';
  const status = await Alarm.status();
  const missing = (['fullScreen', 'overlay'] as const).find((k) => !status[k] && !localStorage.getItem(`asked_${k}`));
  if (missing) {
    localStorage.setItem(`asked_${missing}`, '1');
    await Alarm.openSettings({kind: missing});
    return 'فعّل الإذن لتطبيق مياه الدور ثم ارجع واضغط اختبار مرة أخرى';
  }
  await Alarm.test({tone: getTone()});
  await queue;
  return `المنبهات المسجّلة: ${count}. اقفل الشاشة، التجربة بعد دقيقة`;
}

export async function saveCustomTone(file: File): Promise<void> {
  const url = await new Promise<string>((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(r.result as string);
    r.onerror = () => fail(r.error);
    r.readAsDataURL(file);
  });
  await Filesystem.writeFile({path: 'custom_tone', data: url.slice(url.indexOf(',') + 1), directory: Directory.Data});
  localStorage.setItem('alarm_tone_name', file.name);
  setTone('custom');
}

/** Downloads do not work in the Android WebView: share the file instead. */
export async function shareFile(name: string, content: string | Blob): Promise<void> {
  let data = content as string;
  if (content instanceof Blob) {
    const url = await new Promise<string>((ok) => {
      const r = new FileReader();
      r.onload = () => ok(r.result as string);
      r.readAsDataURL(content);
    });
    data = url.slice(url.indexOf(',') + 1);
  }
  const {uri} = await Filesystem.writeFile({path: name, data, directory: Directory.Cache, ...(content instanceof Blob ? {} : {encoding: Encoding.UTF8})});
  await Share.share({title: name, files: [uri]}).catch(() => {});
}

export const shareText = (title: string, text: string) => Share.share({title, text}).then(() => {}).catch(() => {});
