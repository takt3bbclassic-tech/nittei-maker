// 日時解釈の回帰テスト：node tests/run.js
const assert = require('assert');
const { parseNL, parseNLMulti, segFromParsed, genCandidates } = require('./load');
const golden = require('./golden.json');

let pass = 0, fail = 0;
function t(name, fn){
  try { fn(); pass++; }
  catch (e) { fail++; console.log('NG ' + name + '\n   ' + e.message.split('\n').slice(0, 8).join('\n   ')); }
}
const D = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const plain = o => JSON.parse(JSON.stringify(o));
// 文 → 候補の行（画面の「反映」と同じ流れ）
const lines = (text, now) => {
  const segs = parseNLMulti(text, D(now)).map(segFromParsed);
  return genCandidates(segs, [...new Set(segs.flatMap(s => s.excl))]);
};

// 1) 改修前の parseNL の出力と一致すること（golden.json は改修前のコードで作成）
//    意図して変えたもの：「祝」を含む曜日句で祝日の扱いが入るようになった
const CHANGED = {
  '土日祝13時から': r => assert.deepStrictEqual(r.holidayRule, { type: 'times', times: ['13:00'] }),
  '日曜と祝日は13時、平日19時': r => assert.deepStrictEqual(r.holidayRule, { type: 'times', times: ['13:00'] }),
};
for (const now of Object.keys(golden)) {
  for (const [phrase, expected] of Object.entries(golden[now])) {
    t(`golden ${now} 「${phrase}」`, () => {
      const r = plain(parseNL(phrase, D(now)));
      if (CHANGED[phrase]) {
        CHANGED[phrase](r);
        assert.deepStrictEqual({ ...r, holidayRule: null }, { ...expected, holidayRule: null });
      } else {
        assert.deepStrictEqual(r, expected);
      }
    });
    // 1期間の文は parseNLMulti でも同じ結果
    t(`single ${now} 「${phrase}」`, () => {
      const segs = parseNLMulti(phrase, D(now));
      assert.strictEqual(segs.length, 1);
      assert.deepStrictEqual(plain(segs[0]), plain(parseNL(phrase, D(now))));
    });
  }
}

// 2) 月ごとに条件が変わる文
t('11月平日夜、土日祝昼夜、12月平日夜：期間が2つ', () => {
  const segs = parseNLMulti('11月平日夜、土日祝昼夜、12月平日夜', D('2026-11-01')).map(segFromParsed);
  assert.strictEqual(segs.length, 2);
  assert.strictEqual(segs[0].start, '2026-11-01'); assert.strictEqual(segs[0].end, '2026-11-30');
  assert.strictEqual(segs[1].start, '2026-12-01'); assert.strictEqual(segs[1].end, '2026-12-31');
  assert.strictEqual(segs[0].holMode, 'weekend'); assert.strictEqual(segs[0].holVal, '昼,夜');
  assert.deepStrictEqual(segs[0].wd[6], { on: true, val: '昼,夜' });
  assert.deepStrictEqual(segs[1].wd[6], { on: false, val: '' });
  assert.strictEqual(segs[1].holMode, 'exclude');
});
t('11月平日夜、土日祝昼夜、12月平日夜：候補', () => {
  const L = lines('11月平日夜、土日祝昼夜、12月平日夜', '2026-11-01');
  assert.ok(L.includes('11/2(月) 夜'));
  assert.ok(L.includes('11/3(火祝) 昼') && L.includes('11/3(火祝) 夜'), '祝日(11/3)が昼夜で入る');
  assert.ok(L.includes('11/23(月祝) 昼') && L.includes('11/23(月祝) 夜'), '祝日(11/23)が昼夜で入る');
  assert.ok(L.includes('11/7(土) 昼') && L.includes('11/7(土) 夜'));
  assert.ok(L.includes('12/1(火) 夜') && L.includes('12/31(木) 夜'), '12月が入る');
  assert.ok(!L.some(l => /^12\/5\(土\)/.test(l)), '12月の土日は入らない');
  assert.ok(!L.includes('11/3(火祝) 夜') || L.filter(l => l.startsWith('11/3(')).length === 2, '祝日は平日扱いにならない');
  // 11月：平日19日×1＋土日9日×2＋祝日2日×2 = 19+18+4 = 41、12月：平日23日 → 64
  assert.strictEqual(L.length, 41 + 23);
});
t('12月平日19時、1月土日13時：年をまたぐ', () => {
  const segs = parseNLMulti('12月平日19時、1月土日13時', D('2026-11-30'));
  assert.strictEqual(segs.length, 2);
  assert.deepStrictEqual(plain(segs[1].start), { y: 2027, m: 1, d: 1 });
  const L = lines('12月平日19時、1月土日13時', '2026-11-30');
  assert.ok(L.includes('1/2(土) 13:00〜'));
  assert.ok(!L.includes('1/1(金祝) 19:00〜'), '1月は平日の条件がない');
});
t('期間の前に書いた句は最初の期間に入る', () => {
  const segs = parseNLMulti('平日19時、11月は土日13時も、12月は平日20時', D('2026-11-01'));
  assert.strictEqual(segs.length, 2);
});
t('「7月の15日まで」「8月末まで」は期間の区切りにしない', () => {
  assert.strictEqual(parseNLMulti('6月の明日以降の平日18時半から、18日は除く、7月の15日まで', D('2026-06-10')).length, 1);
  assert.strictEqual(parseNLMulti('明日から8月末までの平日16時から', D('2026-07-22')).length, 1);
  assert.strictEqual(parseNLMulti('6月18日と25日は除外、6月の平日19時', D('2026-06-10')).length, 1);
});
t('月ごとの除外日', () => {
  const L = lines('11月平日夜、18日は除く、12月平日夜', '2026-11-01');
  assert.ok(!L.some(l => l.startsWith('11/18(')));
  assert.ok(L.some(l => l.startsWith('12/18(')), '12/18 は除外しない');
});

// 3) 祝日
t('土日祝13時から：祝日が13時で入る', () => {
  const L = lines('11月の土日祝13時から', '2026-11-01');
  assert.ok(L.includes('11/3(火祝) 13:00〜') && L.includes('11/23(月祝) 13:00〜'));
  assert.ok(!L.some(l => l.startsWith('11/2(')));
});
t('土日祝日・土日と祝日も同じ', () => {
  for (const s of ['11月の土日祝日13時', '11月の土日と祝日は13時', '11月の土日・祝日13時']) {
    const L = lines(s, '2026-11-01');
    assert.ok(L.includes('11/3(火祝) 13:00〜'), s);
  }
});
t('平日夜、土日祝昼：祝日は平日扱いにならない', () => {
  const L = lines('11月の平日夜、土日祝昼', '2026-11-01');
  assert.deepStrictEqual(L.filter(l => l.startsWith('11/23(')), ['11/23(月祝) 昼']);
});
t('平日夜だけ：祝日は除外', () => {
  const L = lines('11月の平日夜', '2026-11-01');
  assert.ok(!L.some(l => l.startsWith('11/3(') || l.startsWith('11/23(')));
});
t('祝日は除く（従来どおり）', () => {
  const L = lines('11月の土日祝13時から、祝日は除く', '2026-11-01');
  assert.ok(!L.some(l => l.startsWith('11/3(')));
  assert.ok(L.includes('11/7(土) 13:00〜'));
});
t('月水金19時：祝日の指定がなければ曜日どおり（従来どおり）', () => {
  const L = lines('11月の月水金19時', '2026-11-01');
  assert.ok(L.includes('11/23(月祝) 19:00〜'));
});

// 4) 祝日の扱い「土日と同じ」
const mkSeg = (wd, holMode, holVal = '') => {
  const w = {}; for (let i = 0; i < 7; i++) w[i] = wd[i] || { on: false, val: '' };
  return { start: '2026-11-01', end: '2026-11-30', wd: w, holMode, holVal };
};
t('土日と同じ：土日の時刻で祝日が入る', () => {
  const L = genCandidates([mkSeg({ 1: { on: true, val: '夜' }, 0: { on: true, val: '13:00' }, 6: { on: true, val: '13:00' } }, 'weekend')], []);
  assert.deepStrictEqual(L.filter(l => l.startsWith('11/23(')), ['11/23(月祝) 13:00〜']);
  assert.deepStrictEqual(L.filter(l => l.startsWith('11/3(')), ['11/3(火祝) 13:00〜']);
});
t('土日と同じ：土日で違うときは日曜の設定', () => {
  const L = genCandidates([mkSeg({ 0: { on: true, val: '13:00' }, 6: { on: true, val: '10:00' } }, 'weekend')], []);
  assert.deepStrictEqual(L.filter(l => l.startsWith('11/23(')), ['11/23(月祝) 13:00〜']);
});
t('土日と同じ：日曜がオフなら土曜の設定', () => {
  const L = genCandidates([mkSeg({ 6: { on: true, val: '10:00' } }, 'weekend')], []);
  assert.deepStrictEqual(L.filter(l => l.startsWith('11/23(')), ['11/23(月祝) 10:00〜']);
});
t('土日と同じ：土日ともオフなら祝日も入らない', () => {
  const L = genCandidates([mkSeg({ 1: { on: true, val: '夜' } }, 'weekend')], []);
  assert.ok(!L.some(l => l.startsWith('11/23(')));
});
t('自然文「土日祝13時」は「土日と同じ」になる', () => {
  for (const s of ['11月の土日祝13時から', '11月の土日と祝日は13時', '11月の土日13時から、祝日もいれて']) {
    assert.strictEqual(segFromParsed(parseNL(s, D('2026-11-01'))).holMode, 'weekend', s);
  }
});
t('土日と祝日で条件が違えば「個別設定」のまま', () => {
  const seg = segFromParsed(parseNL('11月の土日13時、祝日は10時', D('2026-11-01')));
  assert.strictEqual(seg.holMode, 'custom'); assert.strictEqual(seg.holVal, '10:00');
  const seg2 = segFromParsed(parseNL('日曜と祝日は13時、平日19時', D('2026-11-01')));
  assert.strictEqual(seg2.holMode, 'custom');
});

// 5) スラッシュの日付と「〜」の範囲（2026-12-07 追加）
const range = (s, now = '2026-12-07') => parseNLMulti(s, D(now)).map(p => `${p.start.y}/${p.start.m}/${p.start.d}-${p.end.y}/${p.end.m}/${p.end.d}`).join(' ; ');
t('日付の範囲のいろいろな書き方', () => {
  for (const s of ['12/8~25の平日19時', '12/8〜25の平日19時', '12/8～25 平日19時', '12/8 〜 25 19時', '12/8〜12/25の平日19時',
                   '12/8-12/25の平日19時', '１２／８〜２５の平日１９時', '12月8日〜25日の平日19時', '12月8日〜12月25日の平日19時',
                   '8日〜25日の平日19時', '12/8から12/25まで平日19時', '2026/12/8〜2026/12/25の平日19時']) {
    assert.strictEqual(range(s), '2026/12/8-2026/12/25', s);
  }
});
t('12/8以降・12/28〜1/8', () => {
  assert.strictEqual(range('12/8以降の平日19時'), '2026/12/8-2026/12/31');
  assert.strictEqual(range('12/28〜1/8の平日19時'), '2026/12/28-2027/1/8');
});
t('範囲指定でも時刻は崩れない', () => {
  const p = parseNLMulti('12/8 〜 25 19時', D('2026-12-07'))[0];
  assert.deepStrictEqual(plain(p.rules[1]), { type: 'times', times: ['19:00'] });
  const q = parseNLMulti('12/8〜25の平日19時〜21時', D('2026-12-07'))[0];
  assert.deepStrictEqual(plain(q.rules[1]), plain(parseNL('平日19時〜21時', D('2026-12-07')).rules[1]));
});
t('12/18は除く', () => {
  const L = lines('12/8〜25の平日夜、12/18は除く', '2026-12-07');
  assert.ok(L.includes('12/8(火) 夜') && L.includes('12/25(金) 夜'));
  assert.ok(!L.some(l => l.startsWith('12/18(') || l.startsWith('12/7(') || l.startsWith('12/28(')));
});
t('範囲指定と月ごとの指定の組み合わせ', () => {
  assert.strictEqual(range('12/8〜25の平日夜、1月の平日夜'), '2026/12/8-2026/12/25 ; 2027/1/1-2027/1/31');
  assert.strictEqual(range('12/28〜1/8の平日19時'), '2026/12/28-2027/1/8');
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
