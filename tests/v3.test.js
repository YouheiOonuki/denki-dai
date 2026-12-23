// 本館の見た目 v3 の頁の作り（Q-2404。yorozu-plans の docs/SCREEN.md 1.1）: 答えの面と必須の並び・例の値を保存しない事・条件の行・次の 1 文
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const html = read('index.html'), main = read('main.js');
const cut = (a, b) => { const i = main.indexOf(a), j = main.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return main.slice(i, j); };

test('答えの面 → 必須 → くわしく → 図の順。大きい数字は 1 つで、間に見出しや段落を挟まない', () => {
  const at = ['<h1', 'id="result-card"', 'id="req"', 'id="opts"', 'id="ranking"', 'id="x-result"', 'id="household"', 'id="monthly"', 'class="v3-end"'].map((s) => html.indexOf(s));
  assert.deepEqual(at, [...at].sort((a, b) => a - b));
  assert.ok(at[0] > 0);
  assert.equal((html.match(/class="v3-num"/g) || []).length, 1);
  assert.doesNotMatch(html.slice(html.indexOf('</fieldset>', at[2]), at[3]), /<h2|<p/);
});
test('皮の css は style.css の後、screen-v3.js は main.js の前に読む', () => {
  assert.ok(html.indexOf('./skin-v3.css') > html.indexOf('./style.css'));
  assert.ok(html.indexOf('./screen-v3.js') < html.indexOf('./main.js') && html.indexOf('./screen-v3.js') > 0);
});

const m = new Function(cut('  function mainField(', '  function defaults(') + cut('  function draftOf(', '  var shared =') + cut('  function fullOf(', '    return o;') + 'return o; }' +
  'return { isEx: isEx, draftOf: draftOf, fullOf: fullOf };')();
const st = () => ({ unitPrice: 31, exPrice: true, items: [
  { name: 'エアコン（6 畳用）', method: 'annual', annualKwh: 678, hours: 0, ex: true },
  { name: 'テレビ（液晶 50V 型）', method: 'wh', annualKwh: '', hours: 8, ex: false }] });
test('保存する形: 例のままの単価と欄を除き、触った行は値を残す', () => {
  const d = m.draftOf(st());
  assert.equal(d.unitPrice, undefined); assert.equal(d.exPrice, undefined);
  assert.equal(d.items[0].annualKwh, undefined); assert.equal(d.items[0].ex, true);
  assert.equal(d.items[1].hours, 8); assert.ok(!('ex' in d.items[1]));
});
test('ファイルに書き出す形: 見えている値を全部入れ、例の印は入れない', () => {
  const f = m.fullOf(st());
  assert.equal(f.unitPrice, 31); assert.equal(f.items[0].annualKwh, 678);
  assert.ok(!('exPrice' in f) && f.items.every((i) => !('ex' in i)));
});

const cond = (s) => new Function('state', 'price', cut('  function mainField(', '  function defaults(') + cut('  function splitName(', '  // 1 画面目の家電の行') + cut('  function condText(', '  // 次の 1 文') + 'return condText();')(s, () => +s.unitPrice);
test('条件の行: 全部が例なら「例:」、一部なら「一部は例:」、例が無ければ印なし', () => {
  const s = st();
  assert.equal(cond(s), '一部は例:\u00a0エアコン・テレビ、1kWh\u00a031円');
  s.items[1].ex = true;
  assert.match(cond(s), /^例:/);
  s.items.forEach((i) => { i.ex = false; }); s.exPrice = false;
  s.items.push({ name: '照明', method: 'wh', hours: 5 });
  assert.equal(cond(s), 'エアコン・テレビなど3種類、1kWh\u00a031円');
});

test('条件の行の「・ほか N 項目」: 「家電の追加・削除・変更」の欄（台数・W・日数）で 1 か月の額が変わる時に 1。使用時間・名前・足した家電は数えない（D2119）', () => {
  const Calc = require('../calc.js'), K = require('../constants.js'), V3 = require('../screen-v3.js');
  const run = (edit) => new Function('K', 'V3', 'Calc', 'edit', cut('  var PRESET = {};', '  var FIELDS =') + cut('  function num(', '  function kwh(') + 'var state = defaults(); function price() { return 31; }' +
    cut('  function calcItem(', '  function update(') + cut('  var DETAIL =', '  function condText(') + 'edit(state.items, fromPreset); return others();')(K, V3, Calc, edit);
  assert.equal(run(() => {}), '');
  assert.equal(run((it) => { it[0].hours = '3'; it[0].name = '寝室'; }), '');
  assert.equal(run((it, add) => { it.push(add('custom')); }), '');
  assert.equal(run((it) => { it[3].qty = '30'; }), '・ほか\u00a01\u00a0項目');
  assert.equal(run((it) => { it[0].watt = '900'; it[2].days = '3'; }), '・ほか\u00a01\u00a0項目');
  assert.match(main, /\$\('r-cond'\)\.textContent = condText\(\) \+ others\(\);/);
});

const next = (neu, diff, o) => {
  const els = {}, $ = (id) => els[id] || (els[id] = {}), n = (v) => Math.round(v).toLocaleString('ja-JP');
  const a = Object.assign({ diff, from: '600kWh', to: neu + 'kWh', example: false, saving: '年 9,734 円 安くなる' }, o);
  const save = new Function('$', 'state', 'num', 'repAnswer', 'yenT', 'yenNum', 'range', 'EX', cut('  function sameYen(', '  function diffRange(') + cut('  function renderNext(', '  // 内訳: 電力量、') + 'renderNext({ total: { yenYear: 35548 } }); return saveState();')(
    $, { items: [1], rep: { neu, qty: (o && o.qty) || 1 } }, Number, () => a, (v) => n(v) + '円', n, (p, q, f) => f(p) === f(q) ? f(p) : f(p) + '〜' + f(q), { hint: '冷蔵庫' });
  return o && o.save ? save : $('next-pre').textContent + $('next-yen').textContent + $('next-post').textContent;
};
test('次の 1 文: 買い替える製品が無ければ 1 年の額、在れば何を何に替えるといくら違うか', () => {
  assert.equal(next('', null), '1年では35,548円。');
  assert.equal(next(286, [9734, 9734]), '600kWhの家電を286kWhに替えると、年 9,734円 安くなる。');
  assert.equal(next(286, [1565, 2800], { from: '336〜376kWh', example: true }), '336〜376kWhの冷蔵庫を286kWhに替えると、年 1,565〜2,800円 安くなる。');
  assert.equal(next(700, [-300, -300]), '600kWhの家電を700kWhに替えると、年 300円 高くなる。');
  assert.equal(next(286, [19468, 19468], { qty: 2 }), '600kWhの家電2台を286kWhに替えると、年 19,468円 安くなる。');
  assert.equal(next(600, [0, 0]), '600kWhの家電を600kWhに替えると、変わらない。');
});
test('「買い替え・使い方で減る額」の右の字は、買い替えの 1 年の差', () => {
  assert.equal(next('', [1565, 2800], { save: 1, example: true }), '冷蔵庫の例で 年1,565円〜');
  assert.equal(next(286, [9734, 9734], { save: 1 }), '買い替えで 年9,734円');
  assert.equal(next(700, [-300, -300], { save: 1, saving: '年 300 円 高くなる' }), '買い替えで 年300円高くなる');
  assert.equal(next(600, [0, 0], { save: 1, saving: '変わらない' }), '買い替えで 変わらない');
  assert.equal(next(286, null, { save: 1, saving: '—' }), '買い替えは未入力');
});
const isMissing = new Function('num', cut('  function missingValue(', '\n  }\n') + '\n  }\nreturn missingValue;')((v) => Number(v) || 0);
test('空と 0 を分ける: 0 を入れた家電は「空」と言わない', () => {
  assert.equal(isMissing({ method: 'annual', annualKwh: '' }), true);
  assert.equal(isMissing({ method: 'annual', annualKwh: 0 }), false);
  assert.equal(isMissing({ method: 'wh', watt: '0' }), false);
  assert.equal(isMissing({ method: 'wh', watt: null }), true);
});

const parts = (names, pre) => new Function('$', 'state', 'kwh', 'yenT', cut('  function splitName(', '  // 1 画面目の家電の行') + cut('  function shortName(', '  function rankName(') + cut('  function partRows(', '  function renderResult(') + 'return partRows({ total: { kwhMonth: 95.6, yenYear: 35548 }, ranking: state.items });')(
  () => ({ textContent: pre }), { items: names.map((name, i) => ({ name, yenMonth: 900 - i * 100 })) }, (v) => v + ' kWh', (v) => v + '円');
test('内訳: 多い順に家電 4 つまで。1 年の額は、面の文に無い時（買い替えの差の時）だけ', () => {
  const five = ['エアコン（6 畳用）', '冷蔵庫（400L 台）', '照明（白熱電球）', '照明（電球形 LED ランプ）', '掃除機'];
  assert.deepEqual(parts(five, '1年では'), [['電力量（1か月）', '95.6kWh'], ['エアコン', '900円'], ['冷蔵庫', '800円'], ['照明（白熱電球）', '700円'], ['照明（電球形 LED ランプ）', '600円']]);
  assert.deepEqual(parts(five.slice(0, 1), '600kWhの家電を286kWhに替えると、'), [['電力量（1か月）', '95.6kWh'], ['1年の電気代', '35548円']]);
});
