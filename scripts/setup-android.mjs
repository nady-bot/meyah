// Run after "cap add android": adds the exact-alarm permission and the alert sound.
import fs from 'fs';

const manifest = 'android/app/src/main/AndroidManifest.xml';
let xml = fs.readFileSync(manifest, 'utf8');
if (!xml.includes('USE_EXACT_ALARM')) {
  xml = xml.replace('</manifest>', `    <uses-permission android:name="android.permission.USE_EXACT_ALARM" />
    <uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" android:maxSdkVersion="32" />
</manifest>`);
  fs.writeFileSync(manifest, xml);
}

// The app's four tones (same notes as src/utils/audio.ts): [freq, start, duration, volume, square]
const rate = 22050;
const alarmNotes = [0, 0.38, 0.76].flatMap((o) => [[987.77, o, 0.16, 0.5, 1], [1174.66, o + 0.16, 0.16, 0.5, 1]]);
const tones = {
  chime: [1.25, [[523.25, 0, 0.35, 0.8], [659.25, 0.18, 0.4, 0.85], [783.99, 0.36, 0.65, 0.95]]],
  bell: [1.35, [[880, 0, 0.55, 0.65], [1760, 0, 0.35, 0.25], [880, 0.52, 0.65, 0.65], [1760, 0.52, 0.4, 0.25]]],
  gentle: [1.2, [[440, 0, 0.45, 0.7], [554.37, 0.3, 0.6, 0.75]]],
  alarm: [1.25, alarmNotes],
};
fs.mkdirSync('android/app/src/main/res/raw', {recursive: true});
for (const [name, [seconds, notes]] of Object.entries(tones)) {
  const n = Math.round(rate * seconds);
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    let v = 0;
    for (const [freq, start, duration, volume, square] of notes) {
      const t = i / rate - start;
      if (t < 0 || t > duration) continue;
      const wave = Math.sin(2 * Math.PI * freq * t);
      const envelope = Math.min(1, t / 0.025) * Math.pow(0.02, t / duration);
      v += (square ? Math.sign(wave) * 0.6 : wave) * volume * envelope;
    }
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 30000), 44 + i * 2);
  }
  fs.writeFileSync(`android/app/src/main/res/raw/tone_${name}.wav`, buf);
}

// App icon and splash: same artwork as the web app
const res = 'android/app/src/main/res';
for (const dir of fs.readdirSync('android-res')) {
  if (dir.startsWith('mipmap-')) fs.cpSync(`android-res/${dir}`, `${res}/${dir}`, {recursive: true});
}
const color = fs.readFileSync('android-res/bg.txt', 'utf8').trim();
fs.writeFileSync(`${res}/values/ic_launcher_background.xml`,
  `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${color}</color>\n</resources>\n`);
for (const dir of fs.readdirSync(res)) {
  const splash = `${res}/${dir}/splash.png`;
  if (fs.existsSync(splash)) fs.copyFileSync('android-res/splash.png', splash);
}

// Native full screen alarm
fs.cpSync('android-src', 'android/app/src/main/java/com/meyah/eldor', {recursive: true});
let m = fs.readFileSync(manifest, 'utf8');
if (!m.includes('AlarmService')) {
  const perms = ['POST_NOTIFICATIONS', 'RECEIVE_BOOT_COMPLETED', 'VIBRATE', 'WAKE_LOCK', 'USE_FULL_SCREEN_INTENT',
    'SYSTEM_ALERT_WINDOW', 'FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_MEDIA_PLAYBACK'];
  m = m.replace('</application>', `    <service android:name=".AlarmService" android:exported="false" android:foregroundServiceType="mediaPlayback" />
        <activity android:name=".AlarmActivity" android:exported="false" android:launchMode="singleTop" android:excludeFromRecents="true" android:taskAffinity="" android:theme="@android:style/Theme.Material.NoActionBar" />
        <receiver android:name=".AlarmReceiver" android:exported="false">
            <intent-filter>
                <action android:name="android.intent.action.BOOT_COMPLETED" />
                <action android:name="android.intent.action.MY_PACKAGE_REPLACED" />
            </intent-filter>
        </receiver>
    </application>`);
  m = m.replace('</manifest>', perms.map((p) => `    <uses-permission android:name="android.permission.${p}" />\n`).join('') + '</manifest>');
  fs.writeFileSync(manifest, m);
}
