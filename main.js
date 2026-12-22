// ===========================
// 家電の電気代・節約額シミュレーター — 画面の制御
// 計算は calc.js（純粋関数）、単価・目安値・出典は constants.js に置く
// ===========================
(function () {
  'use strict';

  var Calc = window.Calc;
  var K = window.Constants;

  // --- ブラウザへの保存（README「ツールを追加するとき」12） ---
  // キーは必ず "denki-dai_" で始める。全ツールが同じオリジンで localStorage を共有しているため
  var KEY_PREFIX = 'denki-dai_';
  var store = {
    get: function (name, fallback) {
      try {
        var v = localStorage.getItem(KEY_PREFIX + name);
        return v === null ? fallback : JSON.parse(v);
      } catch (e) { return fallback; }   // 保存できない環境（プライベートモードなど）でも動くように
    },
    set: function (name, value) {
      try { localStorage.setItem(KEY_PREFIX + name, JSON.stringify(value)); } catch (e) { /* 保存できなくても続ける */ }
    },
  };

  // --- 共有 URL（README「ツールを追加するとき」11） ---
  // 家電リストは "#" 以降に入れる（? クエリはサーバーとアクセス解析に届くので使わない）
  // リンクを短くするため、家電は [プリセットのキー, 方式, W, 時間, 日, 待機W, kWh/年, 台数, 名前（変えたときだけ）] の配列にする
  var MAX_SHARE = 4000;   // これより長いリンクは、送り先で切れることがあるので作らない
  function pack(st) {
    return {
      p: +st.unitPrice || 0, c: st.cutHours, t: st.tab === 'rep' ? 1 : 0,
      r: [st.rep.method === 'wh' ? 1 : 0, st.rep.old, st.rep.neu, st.rep.hours, st.rep.days, st.rep.qty, st.rep.price],
      i: st.items.map(function (it) {
        var a = [it.key, it.method === 'annual' ? 1 : 0, it.watt, it.hours, it.days, it.standbyW, it.annualKwh, it.qty];
        var preset = PRESET[it.key];
        if (!preset || it.name !== preset.name) a.push(it.name);
        return a;
      }),
    };
  }
  function unpack(o) {
    if (!o || !Array.isArray(o.i)) return o;   // 古い形（そのままの state）も読めるようにする
    var r = Array.isArray(o.r) ? o.r : [];
    return {
      unitPrice: o.p, cutHours: o.c, tab: o.t ? 'rep' : 'usage',
      rep: { method: r[0] ? 'wh' : 'annual', old: r[1], neu: r[2], hours: r[3], days: r[4], qty: r[5], price: r[6] },
      items: o.i.map(function (a) {
        a = Array.isArray(a) ? a : [];
        var preset = PRESET[a[0]];
        return { key: a[0], method: a[1] ? 'annual' : 'wh', watt: a[2], hours: a[3], days: a[4], standbyW: a[5], annualKwh: a[6], qty: a[7], name: a[8] || (preset && preset.name) };
      }),
    };
  }
  function toShareHash(st) {
    return '#s=' + encodeURIComponent(JSON.stringify(pack(st)));
  }
  function fromShareHash(hash) {
    var m = /^#s=(.+)$/.exec(hash || '');
    if (!m) return null;
    try { return unpack(JSON.parse(decodeURIComponent(m[1]))); } catch (e) { return null; }
  }

  // --- 状態 ---
  var PRESET = {};
  K.PRESETS.forEach(function (p) { PRESET[p.key] = p; });

  function fromPreset(key) {
    var p = PRESET[key] || PRESET.custom;
    return {
      key: p.key, kind: p.kind, name: p.name, method: p.method,
      watt: p.watt == null ? '' : p.watt, hours: p.hours == null ? '' : p.hours, days: p.days == null ? '' : p.days,
      standbyW: p.standbyW || 0, annualKwh: p.annualKwh == null ? '' : p.annualKwh, qty: p.qty || 1,
      ex: true,   // 1 画面目の欄（mainField）が例のまま
    };
  }
  // 1 画面目の家電の行に出す欄: 年間消費電力量の品目は kWh/年、W × 時間の品目は 1 日の使用時間
  function mainField(it) { return it.method === 'annual' ? 'annualKwh' : 'hours'; }
  function isEx(it) { return !!it.ex && it[mainField(it)] !== ''; }
  function defaults() {
    return {
      unitPrice: K.UNIT_PRICE.value, exPrice: true,
      items: ['aircon', 'fridge', 'tv', 'led_bulb'].map(fromPreset),
      cutHours: 1, tab: 'usage',
      rep: { method: 'annual', old: '', neu: '', hours: 8, days: 30, qty: 1, price: '' },
    };
  }
  var FIELDS = ['watt', 'hours', 'days', 'standbyW', 'annualKwh', 'qty'];
  function normalize(s) {
    var d = defaults();
    if (!s || typeof s !== 'object') return d;
    if (+s.unitPrice > 0) { d.unitPrice = +s.unitPrice; d.exPrice = false; }
    if (Array.isArray(s.items)) {
      d.items = s.items.slice(0, 40).map(function (it) {
        var base = fromPreset(it && it.key);
        base.name = String((it && it.name) || base.name).slice(0, 30);
        base.method = it && it.method === 'annual' ? 'annual' : 'wh';
        base.ex = !!(it && it.ex);   // 印の無い保存（前の形・リンク・ファイル）は、その人の値
        FIELDS.forEach(function (f) { if (it && it[f] !== undefined && it[f] !== null) base[f] = it[f] === '' ? '' : +it[f] || 0; });
        return base;
      });
    }
    if ([0.5, 1, 2].indexOf(+s.cutHours) >= 0) d.cutHours = +s.cutHours;
    if (s.tab === 'rep') d.tab = 'rep';
    if (s.rep && typeof s.rep === 'object') Object.keys(d.rep).forEach(function (k) { if (s.rep[k] !== undefined) d.rep[k] = s.rep[k]; });
    d.rep.method = d.rep.method === 'wh' ? 'wh' : 'annual';
    return d;
  }

  // 端末に保存する形: 例のままの単価と、家電の行の例のままの欄を除く（SCREEN.md 1.1「v3 の頁」）
  function draftOf(st) {
    var o = Object.assign({}, st, { items: st.items.map(function (it) {
      var c = Object.assign({}, it);
      if (isEx(it)) delete c[mainField(it)]; else delete c.ex;
      return c;
    }) });
    if (st.exPrice) delete o.unitPrice;
    delete o.exPrice;
    return o;
  }

  var shared = fromShareHash(location.hash);
  var saved = store.get('draft', null);
  var state = normalize(shared || saved);
  var opened = JSON.stringify(draftOf(state));   // 開いた時点の形。何も保存していない人は、これと同じ間は保存しない
  var fromShare = !!shared;

  function $(id) { return document.getElementById(id); }
  var V3 = window.ScreenV3;
  function num(v) { var n = parseFloat(v); return isFinite(n) ? n : 0; }
  function yen(v) { return Math.round(v).toLocaleString('ja-JP') + ' 円'; }
  function kwh(v) { return (Math.round(v * 10) / 10).toLocaleString('ja-JP') + ' kWh'; }
  function price() { return num(state.unitPrice) > 0 ? num(state.unitPrice) : K.UNIT_PRICE.value; }

  // --- 単価 ---
  $('unit-price').addEventListener('input', function (e) { state.unitPrice = e.target.value; state.exPrice = false; update(); });
  $('reset-price').addEventListener('click', function () { state.unitPrice = K.UNIT_PRICE.value; state.exPrice = true; $('unit-price').value = state.unitPrice; update(); });

  // --- プリセットのチップ ---
  K.PRESETS.forEach(function (p) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'chip'; b.textContent = '＋ ' + p.name;
    b.addEventListener('click', function () {
      state.items.push(fromPreset(p.key));
      renderItems();
      var last = $('items').lastElementChild;
      if (last) { var inp = last.querySelector('input'); if (inp) inp.focus(); }
      update();
    });
    $('presets').appendChild(b);
  });

  // --- 家電の行 ---
  function field(label, value, attrs, onInput, cls) {
    var wrap = document.createElement('label');
    wrap.className = 'mini' + (cls ? ' ' + cls : '');
    var span = document.createElement('span'); span.textContent = label;
    var inp = document.createElement('input');
    inp.type = attrs.type || 'number';
    Object.keys(attrs).forEach(function (k) { if (k !== 'type') inp.setAttribute(k, attrs[k]); });
    inp.value = value;
    inp.addEventListener('input', function () { onInput(inp.value); });
    wrap.appendChild(span); wrap.appendChild(inp);
    return wrap;
  }
  // 使用時間は「家の家電」（結果の前）と「品目を足す・数字を直す」（結果の後ろ）の 2 か所に出すので、片方を直したらもう片方にも写す
  function hoursField(it, i) {
    var w = field('時間/日', it.hours, { min: 0, max: 24, step: 0.25, inputmode: 'decimal', 'aria-label': it.name + 'の 1 日の使用時間' }, function (v) {
      it.hours = v; it.ex = false;
      document.querySelectorAll('input[data-hours="' + i + '"]').forEach(function (e) { if (e !== inp) e.value = v; });
      update();
    }, 'w4');
    var inp = w.querySelector('input');
    inp.setAttribute('data-hours', i);
    return w;
  }

  // 「エアコン（6 畳用）」→ 名と、（）の中
  function splitName(n) { var x = /^(.+?)（(.+)）$/.exec(n); return x ? [x[1], x[2]] : [n, '']; }
  // 1 画面目の家電の行（SCREEN.md 1.1 の必須の入力）: 名・欄 1 つ（kWh/年 か 1 日の使用時間）・型と 1 か月の電気代
  function renderQuick() {
    var box = $('quick');
    box.textContent = '';
    if (!state.items.length) {
      var p = document.createElement('p'); p.className = 'small'; p.textContent = '家電がありません。下の「家電を足す・消す・数字を直す」の品目を押して足してください。';
      box.appendChild(p);
    }
    state.items.forEach(function (it, i) {
      var annual = it.method === 'annual', nm = splitName(it.name);
      var row = document.createElement('div'); row.className = 'v3-f';
      var lab = document.createElement('label'); lab.htmlFor = 'q-' + i; lab.textContent = nm[0];
      var v = document.createElement('span'); v.className = 'v3-v';
      var inp = document.createElement('input');
      inp.type = 'number'; inp.id = 'q-' + i; inp.inputMode = 'decimal'; inp.min = 0; inp.step = annual ? 1 : 0.25;
      inp.value = it[mainField(it)];
      inp.dataset.box = i;
      inp.setAttribute('aria-label', it.name + (annual ? 'の年間消費電力量（kWh/年）' : 'の 1 日の使用時間'));
      if (!annual) { inp.max = 24; inp.setAttribute('data-hours', i); }
      inp.addEventListener('focus', function () { inp.select(); });
      inp.addEventListener('input', function () {
        it[mainField(it)] = inp.value; it.ex = false;
        document.querySelectorAll(annual ? 'input[data-annual="' + i + '"]' : 'input[data-hours="' + i + '"]').forEach(function (e) { if (e !== inp) e.value = inp.value; });
        update();
      });
      var unit = document.createElement('i'); unit.textContent = annual ? 'kWh/年' : '時間/日';
      v.appendChild(inp); v.appendChild(unit);
      var sub = document.createElement('p'); sub.className = 'v3-sub';
      sub.textContent = [nm[1].replace(/(\d) /g, '$1'), num(it.qty) > 1 ? it.qty + '台' : ''].filter(Boolean).concat('').join('・');
      var cost = document.createElement('span'); cost.id = 'qcost-' + i; cost.className = 'v3-nb';
      sub.appendChild(cost);
      row.appendChild(lab); row.appendChild(v); row.appendChild(sub);
      box.appendChild(row);
    });
  }

  function renderItems() {
    renderQuick();
    var box = $('items');
    box.textContent = '';
    if (!state.items.length) {
      var p = document.createElement('p'); p.className = 'small'; p.textContent = '家電がありません。上の品目を押して足してください。';
      box.appendChild(p);
    }
    state.items.forEach(function (it, i) {
      var row = document.createElement('div');
      row.className = 'item';
      var head = document.createElement('div'); head.className = 'item-head';
      var name = document.createElement('input');
      name.type = 'text'; name.value = it.name; name.maxLength = 30; name.className = 'item-name';
      name.setAttribute('aria-label', (i + 1) + ' 行目の品目名');
      name.addEventListener('input', function () { it.name = name.value; renderQuick(); update(); });
      var cost = document.createElement('span'); cost.className = 'item-cost'; cost.id = 'cost-' + i;
      var del = document.createElement('button');
      del.type = 'button'; del.className = 'icon-btn'; del.textContent = '×';
      del.setAttribute('aria-label', it.name + 'を消す');
      del.addEventListener('click', function () { state.items.splice(i, 1); renderItems(); update(); });
      head.appendChild(name); head.appendChild(cost); head.appendChild(del);
      row.appendChild(head);

      var body = document.createElement('div'); body.className = 'item-body';
      var sel = document.createElement('select');
      sel.setAttribute('aria-label', it.name + 'の計算方法');
      [['wh', 'W × 時間'], ['annual', '年間 kWh']].forEach(function (o) {
        var op = document.createElement('option'); op.value = o[0]; op.textContent = o[1]; sel.appendChild(op);
      });
      sel.value = it.method;
      sel.addEventListener('change', function () { it.method = sel.value; it.ex = false; renderItems(); update(); });
      body.appendChild(sel);
      var lab = it.name;
      if (it.method === 'annual') {
        body.appendChild(field('kWh/年', it.annualKwh, { min: 0, step: 1, inputmode: 'decimal', 'data-annual': i, 'aria-label': lab + 'の年間消費電力量（kWh/年）' }, function (v) { it.annualKwh = v; it.ex = false; $('q-' + i).value = v; update(); }, 'w6'));
      } else {
        body.appendChild(field('W', it.watt, { min: 0, step: 1, inputmode: 'decimal', 'aria-label': lab + 'の消費電力（W）' }, function (v) { it.watt = v; update(); }, 'w5'));
        body.appendChild(hoursField(it, i));
        body.appendChild(field('日/月', it.days, { min: 0, max: 31, step: 1, inputmode: 'numeric', 'aria-label': lab + 'の 1 か月の使用日数' }, function (v) { it.days = v; update(); }, 'w4'));
        body.appendChild(field('待機 W', it.standbyW, { min: 0, step: 0.1, inputmode: 'decimal', 'aria-label': lab + 'の待機電力（W）' }, function (v) { it.standbyW = v; update(); }, 'w4'));
      }
      body.appendChild(field('台数', it.qty, { min: 1, max: 99, step: 1, inputmode: 'numeric', 'aria-label': lab + 'の台数' }, function (v) { it.qty = v; renderQuick(); update(); }, 'w3'));
      row.appendChild(body);
      var p = PRESET[it.key];
      if (p && p.hint) {
        var hint = document.createElement('p'); hint.className = 'item-hint';
        hint.textContent = (it.method === 'annual' && p.method !== 'annual') ? '年間消費電力量（kWh/年）を入れてください' : p.hint;
        row.appendChild(hint);
      }
      box.appendChild(row);
    });
  }

  // --- 結果 ---
  function missingValue(it) {
    return it.method === 'annual' ? !(num(it.annualKwh) > 0) : !(num(it.watt) > 0);
  }
  function yenT(v) { return yen(v).replace(' ', ''); }   // 答えの面と 1 画面目の行の字は、数と単位の間を空けない
  // 答えの面の条件の 1 行。頭の「例:」は、全部が例なら「例:」、一部が例なら「一部は例:」（D2036）
  function condText() {
    var on = state.items.map(isEx).concat(!!state.exPrice);
    var names = [];
    state.items.forEach(function (it) { var n = splitName(it.name)[0]; if (names.indexOf(n) < 0) names.push(n); });
    var n = state.items.length;
    return (on.every(Boolean) ? '例:\u00a0' : on.some(Boolean) ? '一部は例:\u00a0' : '') +
      (n ? names.slice(0, 2).join('・') + (names.length > 2 ? 'など' + n + '品目' : '') : '家電なし') + '、1kWh\u00a0' + price() + '円';
  }
  // 次の 1 文（D2035）: 買い替える製品の値が入っていれば 1 年の差、入っていなければ 1 年の電気代
  function renderNext(sum) {
    var d = num(state.rep.neu) > 0 ? repAnswer().diff : null, pre = '1年では', b = yenT(sum.total.yenYear), post = '。';
    if (d) {
      pre = '買い替えると、年';
      if (d[0] >= 0) { b = range(d[0], d[1], yenNum) + '円'; post = ' 減る。'; }
      else if (d[1] <= 0) { b = range(-d[0], -d[1], yenNum) + '円'; post = ' 増える。'; }
      else { b = yenNum(-d[0]) + '円'; post = ' 増える〜' + yenNum(d[1]) + '円 減る。'; }
    }
    $('next').hidden = !d && !state.items.length;
    $('next-pre').textContent = pre; $('next-yen').textContent = b; $('next-post').textContent = post;
  }
  // 内訳: 電力量、1 年の電気代（次の 1 文が買い替えの差の時だけ。ほかの時は面の文に在る）、電気代の多い家電 4 つまで（1 つだけの時は面の数字と同じなので出さない）
  function partRows(sum) {
    var rows = [['電力量（1か月）', kwh(sum.total.kwhMonth).replace(' ', '')]];
    if ($('next-pre').textContent !== '1年では') rows.push(['1年の電気代', yenT(sum.total.yenYear)]);
    var top = sum.ranking.filter(function (r) { return r.yenMonth > 0; });
    if (top.length > 1) top.slice(0, 4).forEach(function (r) { rows.push([shortName(r.name), yenT(r.yenMonth)]); });
    return rows;
  }
  function renderResult(sum) {
    $('r-cond').textContent = condText();
    V3.num('k-month', yenNum(sum.total.yenMonth), '円');
    renderNext(sum);
    $('parts').textContent = '';
    partRows(sum).forEach(function (r) {
      ['dt', 'dd'].forEach(function (t, i) { var e = document.createElement(t); e.textContent = r[i]; $('parts').appendChild(e); });
    });
    state.items.forEach(function (it, i) { V3.example('q-' + i, isEx(it)); });
    V3.example('unit-price', !!state.exPrice);
    V3.sync();
    $('reset-price').hidden = price() === K.UNIT_PRICE.value;
    sum.rows.forEach(function (r) {
      var no = missingValue(state.items[r.index]), a = $('cost-' + r.index), q = $('qcost-' + r.index);
      if (a) a.textContent = no ? '値を入れてください' : '月 ' + yen(r.yenMonth);
      if (q) q.textContent = no ? '値を入れてください' : '1か月 ' + yenT(r.yenMonth);
    });
    var missing = state.items.filter(missingValue).map(function (it) { return it.name; });
    $('warnings').hidden = !missing.length;
    $('warnings').textContent = missing.length ? missing.join('・') + ' の消費電力（W）か年間消費電力量（kWh/年）が空のため、0 円として数えています。本体の表示やカタログの値を入れてください。' : '';
    renderRanking(sum);
    renderHousehold(sum);
    lastSum = sum;
    renderMonthly();
  }

  // 月ごとの平均（家計調査の月次）の縦棒と、この画面の 1 か月の額の横の線。系列は図の上で選ぶ（保存しない・計算に入れない）
  // 月は聞かない（端末の今日の月）。1 人の系列は無い（単身世帯の月次の表が無い）
  var lastSum = null;
  var monthlyLabel = K.HOUSEHOLD_MONTHLY.series[0].label;
  (function () {
    var pick = $('monthly-pick');
    K.HOUSEHOLD_MONTHLY.series.forEach(function (s) {
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = s.label; b.dataset.label = s.label;
      b.addEventListener('click', function () { monthlyLabel = s.label; renderMonthly(); });
      pick.appendChild(b);
    });
  })();
  function renderMonthly() {
    if (!lastSum) return;
    [].forEach.call($('monthly-pick').children, function (b) { b.setAttribute('aria-pressed', String(b.dataset.label === monthlyLabel)); });
    var box = $('monthly');
    box.textContent = '';
    var ch = Calc.monthlyChart(K.HOUSEHOLD_MONTHLY, monthlyLabel, new Date().getMonth() + 1, lastSum.total.yenMonth, state.items.length > 0);
    var W = 640, L = 8, R = 8, top = 60, plotH = 260, bottom = 40, H = top + plotH + bottom;
    var colW = (W - L - R) / 12, barW = colW * 0.62;
    var svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', '月ごとの 1 か月の電気代の平均（家計調査、' + ch.label + '）：' +
      ch.bars.map(function (b) { return b.month + '月 ' + (b.yen === null ? '—' : yen(b.yen)); }).join('、') + (ch.line ? '。この画面の 1 か月 ' + yen(ch.line.yen) : ''));
    function el(name, attrs, text) {
      var e = document.createElementNS(SVGNS, name);
      Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
      if (text !== undefined) e.textContent = text;
      svg.appendChild(e); return e;
    }
    var base = top + plotH;
    ch.bars.forEach(function (b, i) {
      var cx = L + colW * i + colW / 2;
      if (b.yen !== null) {
        var h = Math.max(2, plotH * b.frac);
        el('rect', { x: cx - barW / 2, y: base - h, width: barW, height: h, rx: 3, class: b.current ? 'bar current' : 'bar', 'data-month': b.month });
        if (b.current) {
          // 今日の月の印: 棒の上の下向きの三角と額
          var ty = base - h - 8;
          el('path', { d: 'M' + (cx - 11) + ' ' + (ty - 14) + ' L' + (cx + 11) + ' ' + (ty - 14) + ' L' + cx + ' ' + ty + ' Z', class: 'mark', 'data-month': b.month });
          el('text', { x: Math.min(Math.max(cx, 70), W - 70), y: ty - 22, 'text-anchor': 'middle', class: 'bar-value' }, yen(b.yen));
        }
      } else if (b.current) {
        el('path', { d: 'M' + (cx - 11) + ' ' + (base - 22) + ' L' + (cx + 11) + ' ' + (base - 22) + ' L' + cx + ' ' + (base - 8) + ' Z', class: 'mark', 'data-month': b.month });
      }
      el('text', { x: cx, y: base + 30, 'text-anchor': 'middle', class: b.current ? 'bar-label current' : 'bar-label' }, String(b.month));
    });
    if (ch.line) {
      var y = base - plotH * ch.line.frac;
      el('line', { x1: L, y1: y, x2: W - R, y2: y, class: 'you-line', 'data-frac': ch.line.frac });
      // 額の字は棒に重ねず、図の左上に線の見本と並べる
      el('line', { x1: L, y1: 18, x2: L + 36, y2: 18, class: 'you-line' });
      el('text', { x: L + 46, y: 26, class: 'you-label' }, 'この画面 ' + yen(ch.line.yen));
    }
    box.appendChild(svg);
  }

  // 世帯の人数ごとの平均（家計調査）の横棒と、この画面の 1 か月の額の縦の線。世帯の人数は聞かない
  function renderHousehold(sum) {
    var box = $('household');
    box.textContent = '';
    var ch = Calc.householdChart(K.HOUSEHOLD.rows, sum.total.yenMonth, state.items.length > 0);
    var W = 640, L = 130, R = 140, top = ch.line ? 40 : 6, rowH = 46, H = top + ch.bars.length * rowH + 6;
    var plot = W - L - R;
    var svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', '世帯の人数ごとの 1 か月の電気代の平均（家計調査 ' + K.HOUSEHOLD.year + ' 年）：' +
      ch.bars.map(function (b) { return b.label + ' ' + yen(b.yen); }).join('、') + (ch.line ? '。この画面の 1 か月 ' + yen(ch.line.yen) : ''));
    function el(name, attrs, text) {
      var e = document.createElementNS(SVGNS, name);
      Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
      if (text !== undefined) e.textContent = text;
      svg.appendChild(e); return e;
    }
    ch.bars.forEach(function (b, i) {
      var y = top + i * rowH;
      var w = Math.max(2, plot * b.frac);
      el('text', { x: L - 10, y: y + 30, 'text-anchor': 'end', class: 'bar-label' }, b.label);
      el('rect', { x: L, y: y + 8, width: w, height: 30, rx: 4, class: 'bar' });
      el('text', { x: L + w + 10, y: y + 30, class: 'bar-value' }, yen(b.yen));
    });
    if (ch.line) {
      var x = L + plot * ch.line.frac;
      el('line', { x1: x, y1: top - 6, x2: x, y2: H - 2, class: 'you-line', 'data-frac': ch.line.frac });
      el('text', { x: x, y: top - 14, 'text-anchor': ch.line.frac > 0.5 ? 'end' : 'start', class: 'you-label' }, 'この画面 ' + yen(ch.line.yen));
    }
    box.appendChild(svg);
  }

  var SVGNS = 'http://www.w3.org/2000/svg';
  // ランキング: 1 家電 1 本の横棒（物差しはいちばん額の多い家電）。W × 時間の家電は棒の右の端に印（Q-511）
  // 印を引く・← → で「時間/日」が変わる。動かしている間（引いている間と、印にフォーカスがある間）は並びと物差しを変えず、
  // 指を離した時・フォーカスが外れた時に並べ直す
  var BIG_STEP_HOURS = 1;    // Shift と ← → で動かす時間
  var BIG_STEP_PRICE = 10;   // Shift と ↑ ↓ で動かす、価格の欄の step の数（買い替えの図の印）
  var ROW_PX = 52;           // 1 行の高さ（画面の px）。印の当たり 44 px と、上下の間 8 px
  var rankHold = null;       // 動かしている間の並びと物差し
  var rankDrag = null;       // 引いている印
  var rankRebuilding = false;
  var lastRankSum = null;
  function markable(it) { return !!it && it.method !== 'annual' && num(it.watt) > 0; }
  function hoursAttrs(i) {
    var inp = document.querySelector('input[data-hours="' + i + '"]');
    return { min: num(inp && inp.min), max: num(inp && inp.max), step: num(inp && inp.step) };
  }
  function markLabel(i) { return state.items[i].name + 'の 1 日の使用時間 ' + num(state.items[i].hours) + ' 時間'; }
  // 家電の短い名: （）の前だけ。同じ名の家電が 2 つ以上在る時は、（）の中も出して見分ける
  function shortName(name) {
    var s = splitName(name)[0];
    return state.items.filter(function (it) { return splitName(it.name)[0] === s; }).length > 1 ? name : s;
  }
  function rankName(r) { var n = shortName(r.name); return n.length > 9 ? n.slice(0, 8) + '…' : n; }
  function setHours(i, h) {
    var it = state.items[i];
    if (num(it.hours) === h && it.hours !== '') return;
    it.hours = h; it.ex = false;
    document.querySelectorAll('input[data-hours="' + i + '"]').forEach(function (e) { e.value = h; });
    update();
  }
  function renderRanking(sum) {
    lastRankSum = sum;
    if (rankHold && rankHold.order.every(function (i) { return sum.rows[i]; }) && rankHold.count === sum.rows.length) { moveRanking(sum); return; }
    rankHold = null;
    var box = $('ranking');
    var focused = document.activeElement && document.activeElement.classList.contains('rank-mark') ? +document.activeElement.dataset.index : null;
    rankRebuilding = true;
    box.textContent = '';
    rankRebuilding = false;
    var rows = sum.ranking.filter(function (r) { return r.yenMonth > 0 || markable(state.items[r.index]); });
    if (!rows.length) { var p = document.createElement('p'); p.className = 'small'; p.textContent = '値を入れると、ここに多い順で並びます。'; box.appendChild(p); return; }
    // 1 行の高さは画面で ROW_PX 以上に（狭い画面では図が縮むので、そのぶん図の中の行を高くする）
    var W = 640, scale = (box.clientWidth || W) / W;
    var rowH = Math.max(ROW_PX, Math.ceil(ROW_PX / scale)), gap = Math.ceil((44 / 2 + 12) / scale);
    var L = 250, R = 140 + gap, H = rows.length * rowH + 6, plot = W - L - R;
    var g = { W: W, H: H, L: L, plot: plot, gap: gap, rowH: rowH, cap: (W - L - 8) / plot, max: rows[0].yenMonth, els: {} };
    var svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.setAttribute('role', 'img');
    function el(name, attrs, text) {
      var e = document.createElementNS(SVGNS, name);
      Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
      if (text !== undefined) e.textContent = text;
      svg.appendChild(e); return e;
    }
    rows.forEach(function (r, k) {
      var y = k * rowH + (rowH - 34) / 2 + 3;
      el('text', { x: L - 10, y: y + 26, 'text-anchor': 'end', class: 'bar-label' }, rankName(r));
      g.els[r.index] = {
        y: y,
        rect: el('rect', { x: L, y: y, width: 2, height: 34, rx: 5, class: 'bar', 'data-index': r.index }),
        text: el('text', { y: y + 26, class: 'bar-value' }),
      };
    });
    box.appendChild(svg);
    rows.forEach(function (r) {
      if (!markable(state.items[r.index])) return;
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'rank-mark'; b.dataset.index = r.index;
      b.style.top = ((g.els[r.index].y + 17) / H * 100) + '%';
      b.addEventListener('focus', onMarkFocus);
      b.addEventListener('blur', onMarkBlur);
      b.addEventListener('keydown', onMarkKey);
      b.addEventListener('pointerdown', onMarkDown);
      b.addEventListener('pointermove', onMarkMove);
      b.addEventListener('pointerup', onMarkUp);
      b.addEventListener('pointercancel', onMarkUp);
      box.appendChild(b);
      g.els[r.index].mark = b;
    });
    g.svg = svg;
    g.order = rows.map(function (r) { return r.index; });
    g.count = sum.rows.length;
    rankGeom = g;
    drawRanking(g, sum);
    if (focused !== null && g.els[focused] && g.els[focused].mark) g.els[focused].mark.focus();
  }
  var rankGeom = null;
  // 棒の長さ・額の字・印の位置だけを書き換える（並びと物差しは g のまま）
  function drawRanking(g, sum) {
    g.order.forEach(function (i) {
      var r = sum.rows[i], e = g.els[i];
      var w = Math.max(2, g.plot * Calc.rankFrac(r.yenMonth, g.max, g.cap));
      e.rect.setAttribute('width', w);
      e.text.setAttribute('x', g.L + w + g.gap);
      e.text.textContent = yen(r.yenMonth);
      if (e.mark) {
        e.mark.style.left = ((g.L + w) / g.W * 100) + '%';
        e.mark.setAttribute('aria-label', markLabel(i));
      }
    });
    g.svg.setAttribute('aria-label', '1 か月の電気代の多い順：' + g.order.map(function (i) { return sum.rows[i].name + ' ' + yen(sum.rows[i].yenMonth); }).join('、'));
  }
  function moveRanking(sum) { drawRanking(rankGeom, sum); }
  function onMarkFocus() { if (!rankHold && rankGeom) rankHold = rankGeom; }
  function onMarkBlur(e) {
    if (rankRebuilding || rankDrag) return;
    var next = e.relatedTarget && e.relatedTarget.classList && e.relatedTarget.classList.contains('rank-mark') ? +e.relatedTarget.dataset.index : null;
    rankHold = null;
    if (!lastRankSum) return;
    renderRanking(lastRankSum);
    if (next !== null && rankGeom.els[next] && rankGeom.els[next].mark) rankGeom.els[next].mark.focus();
  }
  function onMarkKey(e) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    var i = +this.dataset.index, a = hoursAttrs(i);
    var d = (e.shiftKey ? BIG_STEP_HOURS : a.step) * (e.key === 'ArrowRight' ? 1 : -1);
    setHours(i, Calc.stepHours(state.items[i].hours, d, a.min, a.max, a.step));
  }
  function onMarkDown(e) {
    if (e.button !== 0) return;
    try { this.setPointerCapture(e.pointerId); } catch (err) { /* 捕まえられなくても、印の上の動きで動かす */ }
    this.focus();
    rankDrag = { id: e.pointerId };
    e.preventDefault();
  }
  function onMarkMove(e) {
    if (!rankDrag || rankDrag.id !== e.pointerId || !rankGeom) return;
    var g = rankGeom, i = +this.dataset.index, a = hoursAttrs(i), it = state.items[i];
    var box = g.svg.getBoundingClientRect();
    var frac = Math.min(g.cap, Math.max(0, ((e.clientX - box.left) / box.width * g.W - g.L) / g.plot));
    var h = Calc.hoursAtFrac(frac, function (v) {
      return Calc.summarize([calcItem(Object.assign({}, it, { hours: v }))], price()).rows[0].yenMonth;
    }, g.max, a.min, a.max, a.step, it.hours);
    setHours(i, h);
  }
  function onMarkUp(e) {
    if (!rankDrag || rankDrag.id !== e.pointerId) return;
    rankDrag = null;
    var i = +this.dataset.index;
    rankHold = null;
    renderRanking(lastRankSum);   // 並べ直す。フォーカスは同じ家電の印に戻す
    if (rankGeom && rankGeom.els[i] && rankGeom.els[i].mark) rankGeom.els[i].mark.focus();
  }
  document.addEventListener('selectstart', function (e) { if (rankDrag) e.preventDefault(); });   // 引いている間に字を選ばない
  window.addEventListener('resize', function () { if (!rankHold && lastRankSum) renderRanking(lastRankSum); });

  // --- 使い方の見直し ---
  $('cut-hours').addEventListener('change', function (e) { state.cutHours = +e.target.value; update(); });
  function renderTips() {
    var list = Calc.usageChanges(state.items.map(function (it) { return Object.assign({}, it, { watt: num(it.watt), hours: num(it.hours), days: num(it.days), standbyW: num(it.standbyW), annualKwh: num(it.annualKwh), qty: num(it.qty) || 1 }); }), price(), K.TIPS, { cutHours: state.cutHours });
    var ol = $('tips');
    ol.textContent = '';
    if (!list.length) { var li0 = document.createElement('li'); li0.textContent = '家電を足すと、節約の方法が出ます。'; ol.appendChild(li0); return; }
    list.slice(0, 12).forEach(function (t) {
      var li = document.createElement('li');
      var strong = document.createElement('strong'); strong.textContent = '年 ' + yen(t.yenYear);
      li.appendChild(strong);
      li.appendChild(document.createTextNode(' ' + t.title + '（' + kwh(t.kwhYear) + '）'));
      if (t.note) {
        var s = document.createElement('span'); s.className = 'tip-note';
        var src = K.SOURCES[t.source];
        s.textContent = '条件：' + t.note + '。出典：' + (src ? src.publisher : '');
        li.appendChild(s);
      }
      ol.appendChild(li);
    });
  }

  // --- 買い替え ---
  var repIds = { old: 'rep-old', neu: 'rep-new', hours: 'rep-hours', days: 'rep-days', qty: 'rep-qty', price: 'rep-price' };
  Object.keys(repIds).forEach(function (k) { $(repIds[k]).addEventListener('input', function (e) { state.rep[k] = e.target.value; update(); }); });
  $('rep-method').addEventListener('change', function (e) { state.rep.method = e.target.value; syncRep(); update(); });
  function syncRep() {
    var wh = state.rep.method === 'wh';
    $('rep-wh').hidden = !wh;
    $('rep-old-label').textContent = '今の製品（' + (wh ? 'W' : 'kWh/年') + '）';
    $('rep-new-label').textContent = '買い替える製品（' + (wh ? 'W' : 'kWh/年') + '）';
  }
  // 開いた時点の買い替えの例（Q-2205・D1871）: 今の製品と買い替える製品の欄が両方空の間、上の一覧の品目の kWh/年 と、10 年前の製品との比較の率の両端で出す
  var EX = K.REPLACE_EXAMPLE;
  var EX_HINT = K.REPLACE_HINTS.filter(function (h) { return h.name === EX.hint; })[0];
  var EX_NEW = PRESET[EX.preset].annualKwh;
  function exOldKwh(rate) { return EX_NEW / (1 - rate / 100); }
  function range(a, b, f) { var x = f(Math.min(a, b)), y = f(Math.max(a, b)); return x === y ? x : x + '〜' + y; }
  function yenNum(v) { return Math.round(v).toLocaleString('ja-JP'); }
  function yearsNum(v) { return String(Math.round(v * 10) / 10); }
  function intStr(v) { return String(Math.round(v)); }
  // 差の幅（lo <= hi）: 両端とも安い・両端とも高い・片方ずつ
  function diffRange(lo, hi) {
    if (lo >= 0) return range(lo, hi, yenNum) + ' 円 安く';
    if (hi <= 0) return range(-lo, -hi, yenNum) + ' 円 高く';
    return yenNum(-lo) + ' 円 高く〜' + yenNum(hi) + ' 円 安く';
  }
  // 買い替えの答え（欄の値、または例）。結果の欄と、節約シミュレーションの買い替えのタブの両方がこれを出す
  function repAnswer() {
    var r = state.rep, wh = r.method === 'wh', p = num(r.price);
    var spanLabel = EX.years + ' 年ぶんの差';
    if (!(num(r.old) > 0) && !(num(r.neu) > 0)) {
      var ex = Calc.replaceExample(EX_NEW, EX_HINT.pct, price(), p);
      var lo = ex.low, hi = ex.high;
      return {
        example: true, filled: false, spanLabel: spanLabel, diff: null,
        head: '買い替えたら（' + EX.hint + 'の例）',
        saving: '年 ' + range(lo.savingYear, hi.savingYear, yenNum) + ' 円 安く',
        span: range(lo.savingYear * EX.years, hi.savingYear * EX.years, yenNum) + ' 円 安く',
        years: p > 0 ? range(lo.years, hi.years, yearsNum) + ' 年' : '価格を入れてください',
        detail: '10 年前の' + EX.hint + ' 年 ' + range(lo.oldKwhYear, hi.oldKwhYear, intStr) + ' kWh → ' + PRESET[EX.preset].name + ' 年 ' + Math.round(EX_NEW) + ' kWh。' + EX_HINT.text + '（' + K.SOURCES[EX_HINT.source].publisher.replace('資源エネルギー庁 ', '') + '）。単価 ' + price() + ' 円/kWh で計算。',
      };
    }
    function calc(oldV, newV) {
      return Calc.replacement({
        method: r.method, oldWatt: oldV, newWatt: newV, oldAnnualKwh: oldV, newAnnualKwh: newV,
        hours: num(r.hours), days: num(r.days), qty: num(r.qty) || 1, price: p, unitPrice: price(),
      });
    }
    // 今の製品の欄だけが空の間は、欄に見えている例の値（10 年前の冷蔵庫。率の両端）で出す（Q-2335。例は kWh/年 だけ）
    if (!wh && !(num(r.old) > 0)) {
      var a = calc(exOldKwh(EX_HINT.pct[0]), num(r.neu)), b = calc(exOldKwh(EX_HINT.pct[1]), num(r.neu));
      return {
        example: true, filled: false, spanLabel: spanLabel, diff: [a.savingYear, b.savingYear],
        head: '買い替えたら（今の製品は' + EX.hint + 'の例）',
        saving: '年 ' + diffRange(a.savingYear, b.savingYear),
        span: diffRange(a.savingYear * EX.years, b.savingYear * EX.years),
        years: b.years === null ? '元は取れない' : !(p > 0) ? '価格を入れてください' : a.years === null ? yearsNum(b.years) + ' 年〜元は取れない' : range(a.years, b.years, yearsNum) + ' 年',
        detail: '例の 10 年前の' + EX.hint + ' 年 ' + range(a.oldKwhYear, b.oldKwhYear, intStr) + ' kWh → 買い替える製品 年 ' + kwh(a.newKwhYear) + '。単価 ' + price() + ' 円/kWh で計算。',
      };
    }
    // 買い替える製品の欄だけが空の間は、欄に見えている例の値（一覧の冷蔵庫）で出す
    var exNew = !wh && !(num(r.neu) > 0);
    var res = calc(num(r.old), exNew ? EX_NEW : num(r.neu));
    var filled = num(r.old) > 0 && (exNew || num(r.neu) > 0);
    var s = res.savingYear;
    return {
      example: false, filled: filled, res: res, spanLabel: spanLabel, diff: filled ? [s, s] : null,
      head: exNew ? '買い替えたら（買い替える製品は' + EX.hint + 'の例）' : '買い替えたら',
      saving: filled ? (s >= 0 ? '年 ' + yen(s) + ' 安く' : '年 ' + yen(-s) + ' 高く') : '—',
      span: filled ? (s >= 0 ? yen(s * EX.years) + ' 安く' : yen(-s * EX.years) + ' 高く') : '—',
      years: !filled ? '—' : res.years === null ? '元は取れない' : !(p > 0) ? '価格を入れてください' : yearsNum(res.years) + ' 年',
      detail: exNew ? '今の製品 年 ' + kwh(res.oldKwhYear) + ' → 例の' + PRESET[EX.preset].name + ' 年 ' + kwh(res.newKwhYear) + '。単価 ' + price() + ' 円/kWh で計算。' : filled ? '今の製品 年 ' + yen(res.oldYenYear) + '（' + kwh(res.oldKwhYear) + '）→ 買い替え後 年 ' + yen(res.newYenYear) + '（' + kwh(res.newKwhYear) + '）。単価 ' + price() + ' 円/kWh で計算。' + (wh ? '' : ' 年間消費電力量は、カタログや本体の表示の値を入れてください。') : '今の製品と、買い替える製品の値を入れてください。',
    };
  }
  function renderRep() {
    var a = repAnswer(), wh = state.rep.method === 'wh';
    $('r-saving').textContent = a.saving;
    $('r-span-label').textContent = a.spanLabel;
    $('r-span').textContent = a.span;
    $('r-years').textContent = a.years;
    $('r-detail').textContent = a.detail;
    // 欄が空の間は、例の値を欄の初めの値として見せる（年間消費電力量のときだけ。例は kWh/年）
    $('rep-old').placeholder = wh ? '' : range(exOldKwh(EX_HINT.pct[0]), exOldKwh(EX_HINT.pct[1]), intStr);
    $('rep-new').placeholder = wh ? '' : String(Math.round(EX_NEW));
    // 結果の欄（折りたたみを開かずに見える所）
    $('x-head').textContent = a.head;
    $('x-saving').textContent = a.saving;
    $('x-span-label').textContent = a.spanLabel;
    $('x-span').textContent = a.span;
    $('x-years-box').hidden = !(num(state.rep.price) > 0) || !(a.example || a.filled);
    $('x-years').textContent = a.years;
    $('x-detail').textContent = a.detail;
    renderPayback(a.res, a.filled);
  }
  $('x-open').addEventListener('click', function (e) {
    e.preventDefault();
    $('opt-save').open = true;
    selectTab('rep');
    update();
    $('rep-old').focus();
  });

  // --- 買い替えの「元が取れるまで」の図（QUEUE Q-600）: 2 本の線と、買い替える線の左の端の印（価格） ---
  // 線の値と交わる年は replacement の返り（payback.js は形だけ）。印を引く・↑ ↓ で #rep-price が変わり、欄の入力と同じ道（update）で出し直す
  var PAY = { W: 640, H: 380, L: 150, R: 24, T: 64, B: 52 };
  var payHold = null;   // 印にフォーカスが在る間と引いている間の軸の端 { years, top, step }
  var payDrag = null;
  var payLast = null;   // 最後に描いた形（印を引く時の縦の端）
  var payBox = $('rep-chart');
  var paySvg = document.createElementNS(SVGNS, 'svg');
  paySvg.setAttribute('viewBox', '0 0 ' + PAY.W + ' ' + PAY.H);
  paySvg.setAttribute('role', 'img');
  payBox.appendChild(paySvg);
  var payMark = document.createElement('button');
  payMark.type = 'button'; payMark.className = 'pay-mark';
  payBox.appendChild(payMark);
  function labelName(id) { return $(id).textContent.replace(/（[^（）]*）$/, ''); }
  function priceAttrs() { var f = $('rep-price'); return { min: num(f.min), step: num(f.step) || 1 }; }
  function setPrice(p) {
    var f = $('rep-price');
    if (num(f.value) === p && f.value !== '') return;
    f.value = p; state.rep.price = String(p);
    update();
  }
  function renderPayback(res, filled) {
    payBox.hidden = !filled;
    if (!filled) return;
    var p = num(state.rep.price);
    var c = Payback.chart(res, p, K.PAYBACK_YEARS, payHold);
    payLast = c;
    var g = PAY, pw = g.W - g.L - g.R, ph = g.H - g.T - g.B;
    function X(t) { return g.L + t / c.years * pw; }
    function Y(v) { return g.T + ph - Math.min(v, c.top) / c.top * ph; }
    paySvg.textContent = '';
    function el(name, attrs, text) {
      var e = document.createElementNS(SVGNS, name);
      Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
      if (text !== undefined) e.textContent = text;
      paySvg.appendChild(e); return e;
    }
    c.ticks.forEach(function (v) {
      el('line', { x1: g.L, x2: g.W - g.R, y1: Y(v), y2: Y(v), class: v === 0 ? 'axis' : 'grid' });
      el('text', { x: g.L - 50, y: Y(v) + 8, 'text-anchor': 'end', class: 'tick' }, v === 0 ? '0' : (v / 10000) + ' 万円');
    });
    c.xTicks.forEach(function (t) {
      el('text', { x: X(t), y: g.H - 14, 'text-anchor': t === 0 ? 'start' : t === c.years ? 'end' : 'middle', class: 'tick' }, t + ' 年');
    });
    function pts(a) { return a.map(function (q) { return X(q[0]).toFixed(1) + ',' + Y(q[1]).toFixed(1); }).join(' '); }
    el('polyline', { points: pts(c.old), class: 'line-old' });
    el('polyline', { points: pts(c.neu), class: 'line-new' });
    // 線の名前（色だけで言わない: 実線と破線の見本を添える）
    var oldName = labelName('rep-old-label'), newName = labelName('rep-new-label');
    el('line', { x1: g.L, x2: g.L + 44, y1: 22, y2: 22, class: 'line-old' });
    el('text', { x: g.L + 54, y: 30, class: 'key' }, oldName);
    var kx = g.L + 54 + oldName.length * 24 + 36;
    el('line', { x1: kx, x2: kx + 44, y1: 22, y2: 22, class: 'line-new' });
    el('text', { x: kx + 54, y: 30, class: 'key' }, newName);
    if (c.cross !== null) {
      var cx = X(c.cross), cy = Y(c.cross * res.oldYenYear);
      el('line', { x1: cx, x2: cx, y1: g.T + ph, y2: cy, class: 'cross' });
      el('text', { x: cx, y: cy - 14, 'text-anchor': cx > g.W - g.R - 60 ? 'end' : 'middle', class: 'cross-label' }, $('r-years').textContent);
    }
    // 左の端の印と、そばの価格（欄の値から）
    var py = Y(p);
    el('text', { x: g.L + 30, y: py + (py < g.T + 30 ? 30 : -14), class: 'price-label' }, yen(p));
    payMark.style.left = (g.L / g.W * 100) + '%';
    payMark.style.top = (py / g.H * 100) + '%';
    payMark.setAttribute('aria-label', labelName('rep-price') + ' ' + yen(p));
    var years = c.old.length - 1;
    paySvg.setAttribute('aria-label', oldName + ' ' + years + ' 年で ' + yen(c.old[years][1]) + '、' + newName + ' ' + years + ' 年で ' + yen(c.neu[years][1]) + (c.cross !== null ? '、' + $('r-years').textContent : ''));
  }
  function payRelease() {
    payHold = null;
    renderRep();
  }
  payMark.addEventListener('focus', function () { if (payLast) payHold = { years: payLast.years, top: payLast.top, step: payLast.step }; });
  payMark.addEventListener('blur', function () { if (!payDrag) payRelease(); });
  payMark.addEventListener('keydown', function (e) {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    var a = priceAttrs();
    var d = a.step * (e.shiftKey ? BIG_STEP_PRICE : 1) * (e.key === 'ArrowUp' ? 1 : -1);
    setPrice(Calc.stepHours(state.rep.price, d, a.min, payLast.top, a.step));
  });
  payMark.addEventListener('pointerdown', function (e) {
    if (e.button !== 0) return;
    try { payMark.setPointerCapture(e.pointerId); } catch (err) { /* 捕まえられなくても、印の上の動きで動かす */ }
    payMark.focus();
    payDrag = { id: e.pointerId };
    e.preventDefault();
  });
  payMark.addEventListener('pointermove', function (e) {
    if (!payDrag || payDrag.id !== e.pointerId || !payLast) return;
    var box = paySvg.getBoundingClientRect(), g = PAY, ph = g.H - g.T - g.B, a = priceAttrs();
    var y = (e.clientY - box.top) / box.height * g.H;
    var v = (g.T + ph - y) / ph * payLast.top;
    setPrice(Calc.stepHours(Math.max(0, v), 0, a.min, payLast.top, a.step));
  });
  function payUp(e) {
    if (!payDrag || payDrag.id !== e.pointerId) return;
    payDrag = null;
    if (document.activeElement !== payMark) payRelease();
  }
  payMark.addEventListener('pointerup', payUp);
  payMark.addEventListener('pointercancel', payUp);
  document.addEventListener('selectstart', function (e) { if (payDrag) e.preventDefault(); });
  (function renderRepHints() {
    K.REPLACE_HINTS.forEach(function (h) { var li = document.createElement('li'); li.textContent = h.text; $('rep-hints').appendChild(li); });
    var li = document.createElement('li'); li.textContent = '出典：資源エネルギー庁 省エネポータルサイト「機器の買換で省エネ節約」';
    li.className = 'src'; $('rep-hints').appendChild(li);
  })();

  // --- タブ ---
  var tabs = [$('tab-usage'), $('tab-rep')];
  function selectTab(name) {
    state.tab = name;
    tabs.forEach(function (t) {
      var on = (t.id === 'tab-rep') === (name === 'rep');
      t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1;
      $(t.getAttribute('aria-controls')).hidden = !on;
    });
  }
  tabs.forEach(function (t) {
    t.addEventListener('click', function () { selectTab(t.id === 'tab-rep' ? 'rep' : 'usage'); update(); });
    t.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { selectTab(state.tab === 'rep' ? 'usage' : 'rep'); $(state.tab === 'rep' ? 'tab-rep' : 'tab-usage').focus(); update(); }
    });
  });

  // --- 共有リンク ---
  $('share').addEventListener('click', function () {
    var hash = toShareHash(state);
    if (hash.length > MAX_SHARE) { syncShare(); return; }
    var url = location.href.split('#')[0] + hash;
    history.replaceState(null, '', url);
    var msg = 'リンクをコピーしました。家電リストはリンクの「#」以降に入っていて、サーバーには送信されません。';
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(url).then(function () { $('share-msg').textContent = msg; }, function () { $('share-msg').textContent = 'アドレスバーのリンクをコピーしてください。'; });
    else $('share-msg').textContent = 'アドレスバーのリンクをコピーしてください。';
  });
  function syncShare() {
    var tooLong = toShareHash(state).length > MAX_SHARE;
    $('share').disabled = tooLong;
    if (tooLong) $('share-msg').textContent = '家電が多いためリンクが長くなりすぎます。品目を減らすと共有できます（この端末には自動で保存されています）。';
  }

  // --- ファイルへの書き出し・読み込み（README「ツールを追加するとき」20。決定 D31） ---
  // 中身はこの端末の中で作り、どこにも送信しない。機種変更のときはファイルを移して読み込む
  var TOOL = 'denki-dai';
  // 書き出す形: 見えている値を全部。例の印は入れない
  function fullOf(st) {
    var o = Object.assign({}, st, { items: st.items.map(function (it) { var c = Object.assign({}, it); delete c.ex; return c; }) });
    delete o.exPrice;
    return o;
  }
  $('backup-export').addEventListener('click', function () {
    var blob = new Blob([JSON.stringify(Calc.buildBackup(TOOL, { draft: fullOf(state) }), null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = Calc.backupFileName(TOOL);
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    $('share-msg').textContent = 'ファイルに書き出しました。機種変更のときは、このファイルを新しい端末に移して「ファイルから読み込む」を押してください。';
  });
  $('backup-import').addEventListener('click', function () { $('backup-file').click(); });
  $('backup-file').addEventListener('change', function () {
    var file = this.files && this.files[0];
    this.value = '';
    if (!file) return;
    if (file.size > 1024 * 1024) { $('share-msg').textContent = 'ファイルが大きすぎます。このツールで書き出したファイルを選んでください。'; return; }
    file.text().then(function (text) {
      var r = Calc.parseBackup(text, TOOL, ['draft']);
      if (!r.ok) { $('share-msg').textContent = r.error; return; }
      if (!window.confirm('ファイルの内容で、今の家電リストと単価を置き換えます。よろしいですか？')) return;
      state = normalize(r.data.draft); fromShare = false;
      fillForm(); update();
      $('share-msg').textContent = 'ファイルから読み込みました（家電 ' + state.items.length + ' 品目）。';
    }, function () { $('share-msg').textContent = 'ファイルを読み取れませんでした。'; });
  });

  // --- 上端の固定バーと「くわしく入れる」の状態表示（screen.js。yorozu-plans の SCREEN.md 1.1） ---
  // 読み込み時から結果が出ているので、スクロールか入力をするまではバーを出さない（CLS を出さない）
  var bar = window.YorozuScreen.fixedBar({ bar: 'fixbar', watch: 'result-main', jump: 'result-card', text: 'fixbar-text' });
  var barArmed = false, barText = '';
  function armBar() {
    if (barArmed) return;
    barArmed = true;
    window.removeEventListener('scroll', armBar);
    document.removeEventListener('input', armBar);
    document.removeEventListener('change', armBar);
    bar.set(barText);
  }
  window.addEventListener('scroll', armBar, { passive: true });
  document.addEventListener('input', armBar);
  document.addEventListener('change', armBar);

  function updateSummaries() {
    var missing = state.items.filter(missingValue).length;
    window.YorozuScreen.detailsSummary({
      'opt-items': state.items.length + ' 品目' + (missing ? '（' + missing + ' 品目は値が空）' : ''),
      'opt-save': $(state.tab === 'rep' ? 'tab-rep' : 'tab-usage').textContent,
    });
  }

  // --- 全体の更新 ---
  // summarize に渡す形（欄の字を数に）。ランキングの印を引く時も同じ形で額を取る
  function calcItem(it) { return { name: it.name, method: it.method, watt: num(it.watt), hours: num(it.hours), days: num(it.days), standbyW: num(it.standbyW), annualKwh: num(it.annualKwh), qty: num(it.qty) || 1 }; }
  function update() {
    var draft = draftOf(state);
    if (!fromShare && (saved || JSON.stringify(draft) !== opened)) { store.set('draft', draft); saved = draft; }
    renderResult(Calc.summarize(state.items.map(calcItem), price()));
    renderTips();
    renderRep();
    syncShare();
    updateSummaries();
    // 固定バーは「1 か月」の電気代（結果の見出しと同じ語）
    barText = state.items.length ? '1か月 ' + $('k-month').textContent + '円' : '';
    if (barArmed) bar.set(barText);
    window.yzUsed?.();
  }

  // 共有リンクから開いたときは、保存中の下書きを上書きしない（操作したら下書きとして保存し直す）
  ['input', 'change', 'click'].forEach(function (ev) {
    document.addEventListener(ev, function () { fromShare = false; }, { once: true, capture: true });
  });

  // 前提の時点
  (function () {
    $('asof-price').textContent = K.UNIT_PRICE.value + ' 円/kWh・' + K.SOURCES.eftc.publisher.replace('公益社団法人 ', '');
    var hc = K.HOUSEHOLD.checked.split('-');
    $('household-src').textContent = '出典: ' + K.SOURCES.kakei2p.publisher + ' 家計調査（' + K.HOUSEHOLD.year + ' 年平均）・確認日 ' + hc[0] + '年' + (+hc[1]) + '月' + (+hc[2]) + '日';
    var M = K.HOUSEHOLD_MONTHLY, mc = M.checked.split('-');
    $('monthly-src').textContent = '出典: ' + K.SOURCES[M.source].publisher + ' 家計調査（月次・' + Calc.monthlyPeriod(M.months) + '）・確認日 ' + mc[0] + '年' + (+mc[1]) + '月' + (+mc[2]) + '日';
    var d = K.CHECKED.split('-');
    var months = (new Date().getFullYear() - d[0]) * 12 + (new Date().getMonth() + 1 - d[1]);
    if (months >= K.STALE_MONTHS) {
      $('asof').classList.add('is-stale');
      $('asof').appendChild(document.createTextNode('。目安単価の確認から時間がたっています'));
    }
  })();

  // 入力欄を state に合わせる（起動時と、ファイルから読み込んだとき）
  function fillForm() {
    $('unit-price').value = state.unitPrice;
    $('cut-hours').value = String(state.cutHours);
    $('rep-method').value = state.rep.method;
    Object.keys(repIds).forEach(function (k) { $(repIds[k]).value = state.rep[k]; });
    syncRep();
    selectTab(state.tab);
    renderItems();
  }
  fillForm();
  update();
  document.documentElement.classList.remove('js-loading');
})();
