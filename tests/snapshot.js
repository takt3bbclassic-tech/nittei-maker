// 改修前の parseNL の出力を保存（node tests/snapshot.js > tests/golden.json）
const { parseNL } = require('./load');
const phrases = require('./phrases');
const nows = ['2026-06-10', '2026-07-22', '2026-11-30'];
const out = {};
for (const n of nows) {
  const [y, m, d] = n.split('-').map(Number);
  const now = new Date(y, m - 1, d);
  out[n] = {};
  for (const p of phrases) {
    const r = parseNL(p, now);
    out[n][p] = JSON.parse(JSON.stringify({ ...r, rules: r.rules }));
  }
}
console.log(JSON.stringify(out, null, 1));
