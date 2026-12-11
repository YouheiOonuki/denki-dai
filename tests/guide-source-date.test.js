// 出典ごとの確かめた日を、画面の確認日と突き合わせる（yorozu-plans D1633〜D1635・Q-1979・Q-1980・Q-1982・Q-1985）。
// 正本は youheioonuki.github.io の tools/common/guide-source-date.test.js。各 repo の tests/ の写しは手で直さない（tools/sync-common.mjs の WHOLE）。
// このファイルは repo の値を持たない。頁と値の対応は、同じフォルダの guide-source-date.values.json だけが持つ。
//   (1) 使い方の頁の出典の一覧: 頁の日付（id="basis" の「最終確認日」。2 つ以上あればいちばん古い日）より新しい日に確かめた出典の行にだけ、
//       「確認日 <time datetime="その日">その日</time>」が在る。同じ日の行には日付を置かない（日付の無い行は、頁の日付に確かめた行）。
//       頁の日付より古い行が在れば落ちる（頁の日付は、いちばん古い確かめた日。D1634）。1 つの行が複数の値の出典なら、古いほう（D1635）
//   (2) 計算の画面の 1 つの確認日: その頁の出典のうち、いちばん古い確かめた日と同じ
// 行の日付の決め方は 2 つの書き方のどちらか（rows の頁ごと）:
//   値のファイルの形 … { values: [値のファイル] }。値の木の中で url を持つ物が出典。自分の checked を持つ出典はその日、
//                      持たない出典は頁の日付に確かめた物（同じ行に在れば、その行は頁の日付）
//   枝の名前の形     … { values: [値のファイル], branches: [最上位の名前] }。名前の値（配列なら 1 つずつ）が url と checked を持ち、
//                      その sources の url も同じ checked。同じ url を複数の枝が持つ repo（gengo の e-Gov の民法など）は、この形で頁と枝を結ぶ。
//                      一覧に在る値のファイルの url は、どれかの枝が持たないと落ちる。枝ごとに、その url の行が一覧に要る
// guide-source-date.values.json の名前:
//   scan    … 値のファイルを探すフォルダかファイル（repo の最上位から）。ここに在る、自分の checked を持つ出典の url を href に持つ頁は、rows か skip に無いと落ちる
//   rows    … 使い方の頁 → { values, branches?, drawn?: 一覧を script が描く先の id, under?: { 頁に行の無い url: その出典を出す行の url } }
//             drawn が無ければ、一覧は HTML の id="basis" の節の <ul> の字。drawn があれば、値のファイルと頁の script を最小の DOM で動かした字
//   screens … 計算の画面 → [値のファイル]（その出典のいちばん古い日。自分の checked を持たない出典が在ればファイルの CHECKED も）
//             か、対になる使い方の頁の名前（rows の名前。その頁の出典のいちばん古い日）。画面の「確認日」の後の日付が全部その日
//   skip    … 出典の url を href に持つ（同じフォルダに guide-date.test.js の無い repo では「最終確認日は」を持つ）が、ここで見ない頁 → 理由
// 頁の最終確認日とファイル全体の CHECKED の突き合わせは guide-date.test.js（正本の写し）が持つ。それの無い repo では、
// 「最終確認日は」を持つ頁の見落としもここで見る（screens か skip に無いと落ちる）
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const V = JSON.parse(fs.readFileSync(path.join(__dirname, 'guide-source-date.values.json'), 'utf8'));
const KEYS = ['scan', 'rows', 'screens', 'skip'];
const ROW_KEYS = ['values', 'branches', 'drawn', 'under'];
const SKIP_DIRS = new Set(['node_modules', 'tests', 'test', 'tools', '.git', '.github']);
const HAS_GUIDE_DATE = fs.existsSync(path.join(__dirname, 'guide-date.test.js'));
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const DATE = String.raw`\d{4}-\d{2}-\d{2}|\d{4} ?年 ?\d{1,2} ?月 ?\d{1,2} ?日`;
const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const pad = (n) => String(n).padStart(2, '0');
const isoOf = (s) => {
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return s;
  m = s.match(/^(\d{4}) ?年 ?(\d{1,2}) ?月 ?(\d{1,2}) ?日$/);
  return m ? `${m[1]}-${pad(m[2])}-${pad(m[3])}` : null;
};
const unamp = (u) => u.replace(/&amp;/g, '&');
const oldestOf = (ds) => [...ds].sort()[0];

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

// 枝の名前 → url を持つ物の並び（配列なら 1 つずつ）。urls は自分の url と sources の url
function branch(values, name) {
  const has = values.filter((f) => { const t = require(path.join(ROOT, f)); return t && Object.hasOwn(t, name); });
  assert.equal(has.length, 1, `枝 ${name} を持つ値のファイルが ${has.length} 個（${values.join('・')}）`);
  const v = require(path.join(ROOT, has[0]))[name];
  assert.ok(v && typeof v === 'object', `${has[0]} の枝 ${name} が物でない`);
  return (Array.isArray(v) ? v : [v]).map((o) => {
    assert.match(o.url || '', /^https?:\/\//, `${name} に url が無い`);
    assert.match(o.checked || '', ISO, `${name} の checked`);
    return { checked: o.checked, urls: [...new Set([o.url, ...(o.sources || []).map((s) => s.url)])] };
  });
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
function drawn(p, values, id) {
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
  return { list: toHtml(byId[id]), byId };
}
function basisOf(p) {
  const h = read(p);
  const i = h.indexOf('id="basis"');
  assert.ok(i >= 0, `${p} に id="basis" の節が無い`);
  return h.slice(i, h.indexOf('</article>', i));
}
function handList(p) {
  const uls = [...basisOf(p).matchAll(/<ul\b[^>]*>([\s\S]*?)<\/ul>/g)].map((m) => m[1]);
  assert.ok(uls.length, `${p} の id="basis" に出典の一覧（<ul>）が無い`);
  return uls.join('\n');
}
// 頁の日付: id="basis" の「最終確認日」の日付（手書きか、script が id の <time> に描いた日）。2 つ以上あればいちばん古い日
function pageDate(p, byId = {}) {
  const ds = [];
  for (const m of basisOf(p).matchAll(new RegExp(String.raw`最終確認日\s?(?:<time\b([^>]*)>)?(${DATE})?`, 'g'))) {
    const at = m[1] || '';
    const dt = (at.match(/datetime="([^"]*)"/) || [])[1];
    const id = (at.match(/id="([^"]*)"/) || [])[1];
    const d = id && byId[id] && byId[id].dateTime ? byId[id].dateTime : dt || (m[2] && isoOf(m[2]));
    if (d) ds.push(d);
  }
  assert.ok(ds.length, `${p} の id="basis" に最終確認日が無い`);
  for (const d of ds) assert.match(d, ISO, `${p} の最終確認日 ${d}`);
  return oldestOf(ds);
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
        const u = unamp(a[1]);
        assert.ok(!(u in found), `${u} の行に確認日が 2 つ`);
        found[u] = m[1];
      }
    });
  }
  return { found, times };
}

const rows = V.rows || {}, screens = V.screens || {}, skip = V.skip || {};

// 頁の行の url → その行の確かめた日（いちばん古い日）。plain は頁の日付に確かめた行の url（値のファイルの形で、自分の checked を持たない出典）
function rowDates(p) {
  const { values, branches, under = {} } = rows[p];
  const want = {}, plain = new Set();
  const put = (u, d) => { if (!(u in want) || d < want[u]) want[u] = d; };
  if (branches) {
    for (const name of branches) for (const o of branch(values, name)) for (const u of o.urls) put(u, o.checked);
  } else {
    for (const f of values) for (const s of sourcesOf(f).sources) {
      const u = under[s.url] || s.url;
      if (s.checked) { assert.match(s.checked, ISO, `${f} の ${s.url} の checked`); put(u, s.checked); } else plain.add(u);
    }
  }
  return { want, plain };
}
// 値のファイルの出典の確かめた日の全部（自分の checked を持たない出典が在るか、出典が無ければファイルの CHECKED も）
function filesDates(values) {
  const dates = [];
  for (const f of values) {
    const { CHECKED, sources } = sourcesOf(f);
    assert.match(CHECKED, ISO, `${f} の CHECKED`);
    if (!sources.length || sources.some((s) => !s.checked)) dates.push(CHECKED);
    for (const s of sources) if (s.checked) dates.push(s.checked);
  }
  return dates;
}

test('guide-source-date.values.json は決まった名前だけを、決まった形で持つ', () => {
  for (const k of Object.keys(V)) assert.ok(KEYS.includes(k), `名前 ${k}`);
  for (const [p, r] of Object.entries(rows)) {
    assert.ok(r && typeof r === 'object' && !Array.isArray(r), `rows の ${p} は { values, … }`);
    for (const k of Object.keys(r)) assert.ok(ROW_KEYS.includes(k), `rows の ${p} の ${k}`);
    assert.ok(Array.isArray(r.values) && r.values.length, `rows の ${p} の values`);
    if (r.branches) {
      assert.ok(Array.isArray(r.branches) && r.branches.length, `rows の ${p} の branches`);
      assert.ok(!r.under, `rows の ${p}: branches と under は一緒に書かない（枝の sources に url を足す）`);
      for (const n of r.branches) branch(r.values, n);
    }
  }
  for (const [p, s] of Object.entries(screens)) {
    if (typeof s === 'string') assert.ok(s in rows, `screens の ${p} の対 ${s} が rows に無い`);
    else assert.ok(Array.isArray(s) && s.length, `screens の ${p}`);
  }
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
  const hit = [], dated = [];
  (function walk(d) {
    for (const e of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) {
      if (SKIP_DIRS.has(e.name) || e.name.startsWith('.')) continue;
      const p = d ? `${d}/${e.name}` : e.name;
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.html')) {
        const h = read(p);
        if ([...urls].some((u) => h.includes(`href="${u}"`))) hit.push(p);
        if (/最終確認日は/.test(h)) dated.push(p);
      }
    }
  })('');
  for (const p of hit) assert.ok(p in rows || p in skip, `${p} は自分の checked を持つ出典を挙げるが、rows にも skip にも無い`);
  if (!HAS_GUIDE_DATE) for (const p of dated) assert.ok(p in screens || p in skip, `${p} は「最終確認日は」を持つが、screens にも skip にも無い`);
});

for (const p of Object.keys(rows)) {
  test(`${p}: 頁の日付より新しい日に確かめた出典の行にだけ、その確認日が在る（古い行は無い）`, () => {
    const { values, branches, drawn: id } = rows[p];
    const { want, plain } = rowDates(p);
    assert.ok(Object.keys(want).length, `${p}: 自分の checked を持つ出典が無い（rows から外す）`);
    for (const [u, d] of Object.entries(want)) assert.ok(d <= today(), `${u} の checked ${d} が今日 ${today()} より先`);
    const got = id ? drawn(p, values, id) : { list: handList(p), byId: {} };
    const pd = pageDate(p, got.byId);
    const hrefs = new Set([...got.list.matchAll(/href="(https?:\/\/[^"]+)"/g)].map((m) => unamp(m[1])));
    let listed;
    if (branches) {
      const all = new Set();
      for (const f of values) for (const s of sourcesOf(f).sources) all.add(s.url);
      for (const u of hrefs) if (all.has(u)) assert.ok(u in want, `${p} の一覧の ${u} は値のファイルの出典だが、branches のどの枝も持たない`);
      for (const name of branches) {
        assert.ok(branch(values, name).some((o) => o.urls.some((u) => hrefs.has(u))), `${p} の一覧に枝 ${name} の url の行が無い（branches から外す）`);
      }
      listed = Object.fromEntries(Object.entries(want).filter(([u]) => hrefs.has(u)));
    } else {
      for (const u of Object.keys(want)) assert.ok(hrefs.has(u), `${p} の出典の一覧に ${u} の行が無い（under に書く）`);
      // 自分の checked を持たない出典が同じ行に在れば、その行は頁の日付に確かめた行（1 行に複数なら古いほう。D1635）
      listed = Object.fromEntries(Object.entries(want).map(([u, d]) => [u, plain.has(u) && pd < d ? pd : d]));
    }
    for (const [u, d] of Object.entries(listed)) assert.ok(d >= pd, `${p} の ${u} の行は ${d} に確かめた出典で、頁の最終確認日 ${pd} より古い（頁の日付を古いほうに合わせる）`);
    const expect = Object.fromEntries(Object.entries(listed).filter(([, d]) => d > pd));
    const { found, times } = datesInList(got.list);
    assert.deepEqual(found, expect, `${p}: 頁の最終確認日 ${pd}`);
    assert.equal(times, Object.keys(found).length, `${p}: 出典の一覧に「確認日」の付かない <time> が在る`);
  });
}

for (const [p, s] of Object.entries(screens)) {
  test(`${p}: 画面の確認日が、出典のいちばん古い確かめた日と同じ`, () => {
    let dates;
    if (typeof s !== 'string') dates = filesDates(s);
    else if (rows[s].branches) dates = rows[s].branches.flatMap((n) => branch(rows[s].values, n).map((o) => o.checked));
    else dates = filesDates(rows[s].values);
    const oldest = oldestOf(dates);
    const shown = [...read(p).matchAll(new RegExp(String.raw`確認日は?\s?(?:<(?:span|time)\b[^>]*>)?(${DATE})`, 'g'))].map((m) => isoOf(m[1]));
    assert.ok(shown.length, `${p} に確認日が無い`);
    assert.deepEqual(shown, shown.map(() => oldest), `${p}: 画面の確認日 ${shown.join('・')}、出典のいちばん古い確かめた日 ${oldest}`);
  });
}
