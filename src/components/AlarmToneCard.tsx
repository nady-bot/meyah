import {useState} from 'react';
import {saveCustomTone, getTone, setTone} from '../utils/nativeAlarm';

const TONES = [['chime', 'رنين هادئ'], ['bell', 'جرس'], ['gentle', 'نغمة خفيفة'], ['alarm', 'منبه قوي']];

export function AlarmToneCard({onChange}: {onChange: () => void}) {
  const [, refresh] = useState(0);
  const [error, setError] = useState('');
  const current = getTone();
  const done = () => { refresh((n) => n + 1); onChange(); };
  const style = (on: boolean) =>
    `rounded-xl border px-3 py-2.5 text-sm font-semibold ${on ? 'bg-[#0D6E6E] border-[#0D6E6E] text-white' : 'border-[#D4DCD7] dark:border-[#2C3F39]'}`;
  return (
    <div className="space-y-2">
      <div className="text-xs font-semibold">نغمة المنبه</div>
      <div className="grid grid-cols-2 gap-2">
        {TONES.map(([id, label]) => (
          <button key={id} type="button" className={style(current === id)} onClick={() => { setTone(id); done(); }}>{label}</button>
        ))}
      </div>
      <label className={`block cursor-pointer text-center ${style(current === 'custom')}`}>
        {current === 'custom' ? `نغمتك: ${localStorage.getItem('alarm_tone_name')}` : 'اختيار نغمة من ملفات الهاتف'}
        <input type="file" accept="audio/*" className="hidden" onChange={async (e) => {
          const input = e.target;
          const file = input.files?.[0];
          input.value = '';
          if (!file) return;
          if (file.size > 10 * 1024 * 1024) return setError('الملف أكبر من 10 ميجا');
          try { await saveCustomTone(file); setError(''); done(); } catch { setError('تعذّر حفظ الملف'); }
        }} />
      </label>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
