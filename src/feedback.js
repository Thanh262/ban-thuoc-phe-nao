// Rung nhẹ + tiếng "pop" nhỏ khi chạm. Cả hai đều tùy máy hỗ trợ, thiếu thì bỏ qua.
let audio;

function getAudio() {
  if (audio) return audio;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  audio = new Ctx();
  return audio;
}

function blip(freq, duration = 0.08, volume = 0.08) {
  const ctx = getAudio();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const now = ctx.currentTime;
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, now);
  osc.frequency.exponentialRampToValueAtTime(freq * 1.6, now + duration);
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration);
}

export function tap(step = 0) {
  navigator.vibrate?.(12);
  blip(420 + step * 40);
}

export function reveal() {
  navigator.vibrate?.([20, 40, 30]);
  blip(520, 0.12, 0.1);
  setTimeout(() => blip(780, 0.18, 0.1), 110);
}
