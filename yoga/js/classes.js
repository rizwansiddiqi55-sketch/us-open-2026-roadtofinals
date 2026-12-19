// Class catalogue and automatic sequence builder (any category x any duration).
import { POSE_BY_ID } from './poses.js';
export const DURATIONS = [5, 10, 15, 20, 30, 45, 60];
export const CATS = [
  { id: 'morning', name: 'Morning Yoga', icon: '🌅', level: 'Beginner', hold: 30, blurb: 'Wake the body gently and set a positive tone for the day.', pool: ['tadasana', 'urdhvahastasana', 'uttanasana', 'catcow', 'downdog', 'cobra', 'warrior1', 'warrior2', 'chair', 'paschimottanasana'] },
  { id: 'evening', name: 'Evening Relaxation', icon: '🌙', level: 'Beginner', hold: 45, blurb: 'Slow stretches to release the day and prepare for sleep.', pool: ['balasana', 'catcow', 'paschimottanasana', 'setubandha', 'pigeon', 'uttanasana'] },
  { id: 'weight', name: 'Weight Management', icon: '🔥', level: 'Intermediate', hold: 30, blurb: 'Heat-building sequences that burn calories and build lean strength.', pool: ['chair', 'warrior1', 'warrior2', 'plank', 'navasana', 'downdog', 'chair', 'trikonasana', 'plank', 'cobra'] },
  { id: 'flex', name: 'Flexibility Training', icon: '🤸', level: 'Beginner', hold: 45, blurb: 'Long, patient holds to open hamstrings, hips and shoulders.', pool: ['uttanasana', 'downdog', 'paschimottanasana', 'pigeon', 'trikonasana', 'extsideangle', 'cobra', 'balasana'] },
  { id: 'strength', name: 'Strength Yoga', icon: '💪', level: 'Intermediate', hold: 30, blurb: 'Build muscle with standing power poses, planks and arm balance prep.', pool: ['chair', 'warrior2', 'warrior1', 'plank', 'navasana', 'ardhachandrasana', 'downdog', 'crow'] },
  { id: 'stress', name: 'Stress Relief', icon: '🍃', level: 'Beginner', hold: 40, blurb: 'Calming poses and soft breathing to settle the nervous system.', pool: ['balasana', 'catcow', 'uttanasana', 'paschimottanasana', 'setubandha', 'pigeon'] },
  { id: 'back', name: 'Back Pain Relief', icon: '🩹', level: 'Beginner', hold: 40, blurb: 'Gentle mobility and decompression for a tired lower back. Not a medical treatment.', pool: ['catcow', 'balasana', 'cobra', 'setubandha', 'paschimottanasana', 'pigeon'] },
  { id: 'beginner', name: 'Beginner Yoga', icon: '🌱', level: 'Beginner', hold: 35, blurb: 'Learn the foundations with clear, slow demonstrations.', pool: ['tadasana', 'catcow', 'downdog', 'cobra', 'vrksasana', 'setubandha', 'paschimottanasana', 'balasana'] },
  { id: 'advanced', name: 'Advanced Yoga', icon: '🧗', level: 'Advanced', hold: 25, blurb: 'Inversions, arm balances and deep backbends for experienced practitioners.', pool: ['downdog', 'warrior2', 'crow', 'headstand', 'shoulderstand', 'wheel', 'forearmstand', 'astavakrasana', 'kingpigeon'] },
  { id: 'meditation', name: 'Meditation', icon: '🧘', level: 'Beginner', hold: 90, blurb: 'Seated stillness, breath awareness and deep relaxation.', pool: ['breathing', 'mindfulness', 'lotus', 'nidra'] },
  { id: 'power', name: 'Power Yoga', icon: '⚡', level: 'Intermediate', hold: 22, blurb: 'Fast, strong and sweaty: continuous flow with athletic poses.', pool: ['urdhvahastasana', 'uttanasana', 'plank', 'cobra', 'downdog', 'warrior1', 'warrior2', 'chair', 'navasana', 'crow'] },
  { id: 'vinyasa', name: 'Vinyasa Flow', icon: '🌊', level: 'Intermediate', hold: 20, blurb: 'Breath-led flow that links one pose to the next.', pool: ['urdhvahastasana', 'uttanasana', 'plank', 'cobra', 'downdog', 'warrior1', 'warrior2', 'trikonasana', 'extsideangle', 'balasana'] },
  { id: 'hatha', name: 'Hatha Yoga', icon: '🪷', level: 'Beginner', hold: 45, blurb: 'Traditional, steady pace with longer holds.', pool: ['tadasana', 'vrksasana', 'trikonasana', 'warrior2', 'cobra', 'paschimottanasana', 'setubandha', 'savasana'] },
  { id: 'yin', name: 'Yin Yoga', icon: '🌾', level: 'Beginner', hold: 90, blurb: 'Deep, passive stretches held for minutes to release connective tissue.', pool: ['balasana', 'pigeon', 'paschimottanasana', 'setubandha', 'uttanasana', 'easypose'] },
];
export const CAT_BY_ID = Object.fromEntries(CATS.map(c => [c.id, c]));
const ASYM = new Set(['vrksasana', 'warrior1', 'warrior2', 'trikonasana', 'ardhachandrasana', 'extsideangle', 'pigeon', 'kingpigeon', 'astavakrasana']);
export const isAsym = id => ASYM.has(id);
export function buildClass(catId, minutes) {
  const c = CAT_BY_ID[catId], total = Math.round(minutes * 60), steps = [];
  const open = Math.min(90, Math.max(20, Math.round(total * 0.08))), close = Math.min(c.id === 'meditation' ? 240 : 180, Math.max(25, Math.round(total * 0.12)));
  const add = (id, dur, o = {}) => steps.push({ pose: id, dur: Math.round(dur), ...o });
  if (c.id === 'meditation') {
    const mid = total; const n = Math.max(2, Math.min(c.pool.length + (minutes >= 20 ? 2 : 0), Math.round(mid / 90)));
    const order = minutes >= 20 ? ['breathing', 'mindfulness', 'lotus', 'mindfulness', 'breathing', 'nidra'] : ['breathing', 'mindfulness', 'nidra'];
    const seq = order.slice(0, Math.max(2, Math.min(order.length, n))); if (seq[seq.length - 1] !== 'nidra') seq[seq.length - 1] = 'nidra';
    const closeD = Math.max(40, Math.round(total * 0.25)), rest = total - closeD, per = rest / (seq.length - 1);
    seq.forEach((id, i) => add(id, i === seq.length - 1 ? closeD : per)); steps[steps.length - 1].dur += total - steps.reduce((a, x) => a + x.dur, 0); return steps;
  }
  add(c.id === 'yin' ? 'easypose' : 'easypose', open, { note: 'Arrive and settle' });
  const mid = total - open - close, hold = c.hold; let n = Math.max(2, Math.round(mid / hold));
  const seq = []; for (let i = 0; i < n; i++) { const id = c.pool[i % c.pool.length]; seq.push(id); }
  // asymmetric poses are done on both sides
  const units = seq.map(id => isAsym(id) ? 2 : 1), unitTotal = units.reduce((a, b) => a + b, 0), per = mid / unitTotal;
  seq.forEach((id, i) => { if (isAsym(id)) { add(id, per, { side: 'Left' }); add(id, per, { side: 'Right', mirror: true }); } else add(id, per); });
  add(c.id === 'yin' || c.id === 'stress' || c.id === 'evening' ? 'savasana' : 'savasana', close, { note: 'Final relaxation' });
  // fix rounding drift so the class equals the chosen length
  const sum = steps.reduce((a, s) => a + s.dur, 0); steps[steps.length - 1].dur += total - sum;
  return steps;
}
export function describe(catId, minutes) { const s = buildClass(catId, minutes); return { steps: s, poses: new Set(s.map(x => x.pose)).size, total: s.reduce((a, b) => a + b.dur, 0) }; }
export function cueFor(step, idx, steps) {
  const P = POSE_BY_ID[step.pose], side = step.side ? `${step.side} side. ` : '';
  return `${side}${P.name}${step.side ? '' : ''}. ${P.inst[0]}`;
}
