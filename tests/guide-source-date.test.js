// 出典ごとの確かめた日を、画面の確認日と突き合わせる（yorozu-plans D1633・Q-1979）。
//   (1) 使い方の頁の出典の一覧: 自分の checked を持つ出典（値の木の中で url と checked を両方持つもの）の行にだけ、
//       「確認日 <time datetime="その日">その日</time>」が在る。持たない出典の行には日付を置かない
//   (2) 計算の画面の 1 つの確認日: その頁の出典のうち、いちばん古い確かめた日（出典ごとの checked、無ければファイルの CHECKED）と同じ
// 頁の確認日とファイル全体の CHECKED の突き合わせは guide-date.test.js（正本の写し。手で直さない）が持つ。これは repo だけの確かめで、
// 頁と値のファイルの対応は同じフォルダの guide-source-date.values.json だけが持つ:
//   scan    … 値のファイルを探すフォルダかファイル（repo の最上位から）。ここに在る出典の url を href に持つ頁は、rows か skip に無いと落ちる
//   rows    … 使い方の頁 → { values: [値のファイル], drawn?: 一覧を script が描く先の id, under?: { 頁に行の無い url: その出典を出す行の url } }
//             drawn が無ければ、一覧は HTML の id="basis" の節の <ul> の字
//   screens … 計算の画面 → [値のファイル]。頁の「確認日」の後の日付が全部、出典のいちばん古い確かめた日と同じ
//   skip    … 出典の url を href に持つが、(1) で見ない頁 → 理由
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const V = JSON.parse(fs.readFileSync(path.join(__dirname, 'guide-source-date.values.json'), 'utf8'));
const KEYS = ['scan', 'rows', 'screens', 'skip'];
const SKIP_DIRS = new Set(['node_modules', 'tests', 'test', 'tools', '.git', '.github']);
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const pad = (n) => String(n).padStart(2, '0');
const isoOf = (s) => {
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return s;
  m = s.match(/^(\d{4}) ?年 ?(\d{1,2}) ?月 ?(\d{1,2}) ?日$/);
  return m ? `${m[1]}-${pad(m[2])}-${pad(m[3])}` : null;
};

// 値の木の中の、url を持つもの（出典）。checked は自分の checked（無ければ null）
function sourcesOf(file) {
  const tree = require(path.join(ROOT, file));
  const out = [], seen = new Set();
  (function walk(o) {
    if (!o || typeof o !== 'object' || seen.has(o)) return;
    seen.add(o);
    if (typeof o.url === 'string' && /^https?:\/\//.test(o.url)) out.push({ url: o.url, checked: typeof o.checked === 'string' ? o.checked : null });
    Object.values(o).forEach(walk);
  })(tree);
  return { CHECKED: tree.CHECKED, sources: out };
}

// script が描く一覧を、最小の DOM で動かして字にする（a・time・字だけ）
function el(tag) {
  return {
    tagName: tag, children: [], dataset: {}, style: {}, href: '', textContent: '', dateTime: '',
    appendChild(c) { this.children.push(c); return c; },
    setAttribute(k, v) { this[k] = v; },
  };
}
const toHtml = (n) => n.tagName === undefined ? n.textContent
  : n.tagName === 'a' ? `<a href="${n.href}">${n.textContent}</a>`
  : n.tagName === 'time' ? `<time datetime="${n.dateTime}">${n.textContent}</time>`
  : `<${n.tagName}>${n.children.map(toHtml).join('')}</${n.tagName}>`;
function drawnList(p, values, id) {
  const h = read(p);
  const byId = {};
  const ctx = vm.createContext({});
  ctx.window = ctx;
  ctx.document = {
    getElementById: (x) => (byId[x] ||= el(x === id ? 'ul' : 'div')),
    querySelector: () => el('div'),
    querySelectorAll: () => [],
    createElement: (t) => el(t),
    createTextNode: (t) => ({ textContent: t }),
  };
  for (const f of values) vm.runInContext(read(f), ctx, { filename: f });
  for (const m of h.matchAll(/<script>([\s\S]*?)<\/script>/g)) vm.runInContext(m[1], ctx, { filename: p });
  assert.ok(byId[id] && byId[id].children.length, `${p} の #${id} に何も描かれない`);
  return toHtml(byId[id]);
}
function handList(p) {
  const h = read(p);
  const i = h.indexOf('id="basis"');
  assert.ok(i >= 0, `${p} に id="basis" の節が無い`);
  const basis = h.slice(i, h.indexOf('</article>', i));
  const uls = [...basis.matchAll(/<ul\b[^>]*>([\s\S]*?)<\/ul>/g)].map((m) => m[1]);
  assert.ok(uls.length, `${p} の id="basis" に出典の一覧（<ul>）が無い`);
  return uls.join('\n');
}

// 一覧の字から、行ごと・href ごとの「確認日」を拾う。区切りは href から次の <a か行の終わりまで
function datesInList(list) {
  const found = {};
  let times = 0;
  for (const li of list.match(/<li\b[\s\S]*?<\/li>/g) || []) {
    times += (li.match(/<time\b/g) || []).length;
    const as = [...li.matchAll(/<a\b[^>]*href="(https?:\/\/[^"]+)"/g)];
    as.forEach((a, k) => {
      const seg = li.slice(a.index, k + 1 < as.length ? as[k + 1].index : li.length);
      for (const m of seg.matchAll(/確認日 <time datetime="([^"]*)">([^<]*)<\/time>/g)) {
        assert.equal(isoOf(m[2]), m[1], `行の日付「${m[2]}」が datetime ${m[1]} と違う`);
        assert.ok(!(a[1] in found), `${a[1]} の行に確認日が 2 つ`);
        found[a[1]] = m[1];
      }
    });
  }
  return { found, times };
}

const rows = V.rows || {}, screens = V.screens || {}, skip = V.skip || {};

test('guide-source-date.values.json は決まった名前だけを、決まった形で持つ', () => {
  for (const k of Object.keys(V)) assert.ok(KEYS.includes(k), `名前 ${k}`);
  for (const [p, r] of Object.entries(rows)) {
    for (const k of Object.keys(r)) assert.ok(['values', 'drawn', 'under'].includes(k), `rows の ${p} の ${k}`);
    assert.ok(Array.isArray(r.values) && r.values.length, `rows の ${p} の values`);
  }
  for (const [p, vs] of Object.entries(screens)) assert.ok(Array.isArray(vs) && vs.length, `screens の ${p}`);
  for (const [p, why] of Object.entries(skip)) assert.ok(typeof why === 'string' && why, `skip の ${p} に理由が無い`);
});

test('自分の checked を持つ出典の url を href に持つ頁は、全部 rows か skip にある（増えたらここに足す）', () => {
  const files = [];
  for (const s of V.scan || []) {
    const full = path.join(ROOT, s);
    if (fs.statSync(full).isDirectory()) for (const f of fs.readdirSync(full)) { if (f.endsWith('.js')) files.push(`${s}/${f}`); }
    else files.push(s);
  }
  const urls = new Set();
  for (const f of files) {
    let got;
    try { got = sourcesOf(f); } catch { continue; }   // ブラウザでしか動かないファイル（window が要る）は値のファイルではない
    for (const s of got.sources) if (s.checked) urls.add(s.url);
  }
  const hit = [];
  (function walk(d) {
    for (const e of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) {
      if (SKIP_DIRS.has(e.name) || e.name.startsWith('.')) continue;
      const p = d ? `${d}/${e.name}` : e.name;
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.html')) { const h = read(p); if ([...urls].some((u) => h.includes(`href="${u}"`))) hit.push(p); }
    }
  })('');
  for (const p of hit) assert.ok(p in rows || p in skip, `${p} は自分の checked を持つ出典を挙げるが、rows にも skip にも無い`);
});

for (const [p, { values, drawn, under = {} }] of Object.entries(rows)) {
  test(`${p}: 自分の checked を持つ出典の行にだけ、その確認日が在る`, () => {
    const want = {};
    for (const f of values) for (const s of sourcesOf(f).sources) {
      if (!s.checked) continue;
      assert.match(s.checked, ISO, `${f} の ${s.url} の checked`);
      assert.ok(s.checked <= today(), `${s.checked} が今日 ${today()} より先`);
      const u = under[s.url] || s.url;
      if (!(u in want) || s.checked < want[u]) want[u] = s.checked;   // 1 つの行に 2 つなら古いほう
    }
    assert.ok(Object.keys(want).length, `${p}: values に自分の checked を持つ出典が無い（rows から外す）`);
    const list = drawn ? drawnList(p, values, drawn) : handList(p);
    for (const u of Object.keys(want)) assert.ok(list.includes(`href="${u}"`), `${p} の出典の一覧に ${u} の行が無い（under に書く）`);
    const { found, times } = datesInList(list);
    assert.deepEqual(found, want);
    assert.equal(times, Object.keys(found).length, `${p}: 出典の一覧に「確認日」の付かない <time> が在る`);
  });
}

for (const [p, values] of Object.entries(screens)) {
  test(`${p}: 画面の確認日が、出典のいちばん古い確かめた日と同じ`, () => {
    const dates = [];
    for (const f of values) {
      const { CHECKED, sources } = sourcesOf(f);
      assert.match(CHECKED, ISO, `${f} の CHECKED`);
      if (!sources.length || sources.some((s) => !s.checked)) dates.push(CHECKED);
      for (const s of sources) if (s.checked) dates.push(s.checked);
    }
    const oldest = dates.sort()[0];
    const shown = [...read(p).matchAll(/確認日は?\s?(?:<(?:span|time)\b[^>]*>)?(\d{4}-\d{2}-\d{2}|\d{4} ?年 ?\d{1,2} ?月 ?\d{1,2} ?日)/g)].map((m) => isoOf(m[1]));
    assert.ok(shown.length, `${p} に確認日が無い`);
    assert.deepEqual(shown, shown.map(() => oldest), `${p}: 画面の確認日 ${shown.join('・')}、出典のいちばん古い確かめた日 ${oldest}`);
  });
}
