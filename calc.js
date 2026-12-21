// ===========================
// 家電の電気代・節約額シミュレーター — 計算ロジック（画面から切り離した純粋関数）
// 電力量は kWh、金額は円、単価は 円/kWh。内部は小数のまま計算し、丸めは表示側で行う
// ブラウザでは window.Calc、Node（テスト）では module.exports で使う
// ===========================
(function (root) {
  'use strict';

  var DAYS_PER_MONTH = 365 / 12;   // 待機電力は、使わない日も含めて 1 か月ずっと差しっぱなしとして数える

  function num(v) {
    var n = typeof v === 'number' ? v : parseFloat(v);
    return isFinite(n) && n > 0 ? n : 0;
  }

  /**
   * 1 か月の電力量（kWh）
   * item = { method: 'wh'（W×時間）| 'annual'（年間消費電力量）, watt, hours（時間/日）, days（日/月）,
   *          annualKwh, standbyW（待機電力 W。W×時間方式のときだけ使う）, qty（台数） }
   */
  function monthlyKwh(item) {
    var qty = num(item.qty) || 1;
    if (item.method === 'annual') return { use: num(item.annualKwh) / 12 * qty, standby: 0, total: num(item.annualKwh) / 12 * qty };
    var hours = Math.min(24, num(item.hours));
    var days = Math.min(31, num(item.days));
    var use = num(item.watt) * hours * days / 1000 * qty;
    // 待機: 1 か月の総時間から、使っている時間を引いた分
    var standbyHours = Math.max(0, 24 * DAYS_PER_MONTH - hours * days);
    var standby = num(item.standbyW) * standbyHours / 1000 * qty;
    return { use: use, standby: standby, total: use + standby };
  }

  function cost(kwh, unitPrice) { return kwh * num(unitPrice); }

  /** 品目ごとの月・年の電力量と金額、合計。金額の多い順に並べた ranking も返す */
  function summarize(items, unitPrice) {
    var rows = items.map(function (it, i) {
      var k = monthlyKwh(it);
      return {
        index: i, name: it.name || '家電', kwhMonth: k.total, standbyKwhMonth: k.standby,
        yenMonth: cost(k.total, unitPrice), yenYear: cost(k.total * 12, unitPrice),
      };
    });
    var total = rows.reduce(function (a, r) {
      return { kwhMonth: a.kwhMonth + r.kwhMonth, yenMonth: a.yenMonth + r.yenMonth, yenYear: a.yenYear + r.yenYear };
    }, { kwhMonth: 0, yenMonth: 0, yenYear: 0 });
    var ranking = rows.slice().sort(function (a, b) { return b.yenMonth - a.yenMonth; });
    return { rows: rows, total: total, ranking: ranking };
  }

  /** 元が取れる年数。年間の差額が 0 以下なら null（元は取れない） */
  function paybackYears(price, yearlySaving) {
    if (!(yearlySaving > 0)) return null;
    return num(price) / yearlySaving;
  }

  /**
   * 開いた時点の買い替えの例（yorozu-plans Q-2205）: 年間消費電力量で、今の製品 = newKwhYear ÷ (1 − 率)。率の両端（pct = [小, 大]、%）で 2 つ
   * 返り: { low, high }（率の小さい端・大きい端の replacement の返り。欄に同じ値を入れた時と同じ計算）
   */
  function replaceExample(newKwhYear, pct, unitPrice, price) {
    function at(rate) {
      return replacement({ method: 'annual', oldAnnualKwh: newKwhYear / (1 - rate / 100), newAnnualKwh: newKwhYear, qty: 1, price: price, unitPrice: unitPrice });
    }
    return { low: at(pct[0]), high: at(pct[1]) };
  }

  /**
   * 買い替え比較
   * p = { method: 'wh' | 'annual', oldWatt, newWatt, hours, days, oldAnnualKwh, newAnnualKwh, qty, price（購入価格）, unitPrice }
   */
  function replacement(p) {
    var base = { method: p.method, hours: p.hours, days: p.days, qty: p.qty };
    var oldK = monthlyKwh(Object.assign({}, base, { watt: p.oldWatt, annualKwh: p.oldAnnualKwh })).total * 12;
    var newK = monthlyKwh(Object.assign({}, base, { watt: p.newWatt, annualKwh: p.newAnnualKwh })).total * 12;
    var oldYen = cost(oldK, p.unitPrice), newYen = cost(newK, p.unitPrice);
    var saving = oldYen - newYen;
    return { oldKwhYear: oldK, newKwhYear: newK, oldYenYear: oldYen, newYenYear: newYen, savingYear: saving, kwhSavingYear: oldK - newK, years: paybackYears(p.price, saving) };
  }

  /**
   * 使い方の変更による年間の節約額（おすすめ施策。節約額の大きい順）
   * opts = { cutHours: 1 日に短くする時間 }
   * tips = constants.js の TIPS（品目の kind ごとの、出典つきの年間の節約電力量）
   */
  function usageChanges(items, unitPrice, tips, opts) {
    var cut = num((opts || {}).cutHours) || 1;
    var out = [];
    items.forEach(function (it, i) {
      var qty = num(it.qty) || 1;
      var name = it.name || '家電';
      if (it.method !== 'annual' && num(it.watt) > 0 && num(it.hours) > 0) {
        var h = Math.min(cut, num(it.hours));
        var kwh = num(it.watt) * h * Math.min(31, num(it.days)) * 12 / 1000 * qty;
        out.push({ index: i, kind: 'hours', title: name + 'の使用時間を 1 日 ' + h + ' 時間短くする', kwhYear: kwh, yenYear: cost(kwh, unitPrice) });
      }
      if (it.method !== 'annual' && num(it.standbyW) > 0) {
        var s = monthlyKwh(it).standby * 12;
        out.push({ index: i, kind: 'standby', title: name + 'の待機電力を切る（主電源を切る・コンセントを抜く）', kwhYear: s, yenYear: cost(s, unitPrice) });
      }
      (tips && it.kind && tips[it.kind] || []).forEach(function (t) {
        var k = t.kwhYear * qty;
        out.push({ index: i, kind: 'tip', title: name + '：' + t.label, note: t.condition, source: t.source, kwhYear: k, yenYear: cost(k, unitPrice) });
      });
    });
    return out.filter(function (x) { return x.kwhYear > 0; }).sort(function (a, b) { return b.yenYear - a.yenYear; });
  }

  // --- バックアップファイル（README「ツールを追加するとき」20。決定 D31） ---
  // 形式: { tool, version, exportedAt, data }。data はブラウザに保存しているものと同じ形
  var BACKUP_VERSION = 1;

  /** 書き出すファイル名: <ツール名>-backup-YYYYMMDD.json（日付は端末の時計） */
  function backupFileName(tool, date) {
    var d = date || new Date();
    return tool + '-backup-' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') + '.json';
  }

  /** 書き出す中身 */
  function buildBackup(tool, data, date) {
    return { tool: tool, version: BACKUP_VERSION, exportedAt: (date || new Date()).toISOString(), data: data };
  }

  /**
   * 読み込んだファイルの文字列を確かめる。中身の正規化は画面側の既存の関数で行う
   * @returns {{ok: true, data: object} | {ok: false, error: string}} error は画面にそのまま出す文
   */
  function parseBackup(text, tool, requiredKeys) {
    var o;
    try { o = JSON.parse(text); } catch (e) { o = null; }
    if (!o || typeof o !== 'object' || Array.isArray(o) || typeof o.tool !== 'string') {
      return { ok: false, error: 'ファイルを読み取れませんでした。このツールの「ファイルに書き出す」で作った .json ファイルを選んでください。' };
    }
    if (o.tool !== tool) {
      return { ok: false, error: 'ほかのツール（' + o.tool.slice(0, 40) + '）のファイルです。このツールで書き出したファイルを選んでください。' };
    }
    if (o.version !== BACKUP_VERSION) {
      return { ok: false, error: typeof o.version === 'number' && o.version > BACKUP_VERSION
        ? '新しい版のツールで書き出したファイルのため読み込めません。ページを再読み込みしてから、もう一度お試しください。'
        : 'ファイルの形式が正しくないため読み込めません。この道具の「ファイルに書き出す」で保存したファイルを選んでください。' };
    }
    var data = o.data;
    var missing = !data || typeof data !== 'object' || Array.isArray(data) ||
      (requiredKeys || []).some(function (k) { return data[k] === undefined || data[k] === null; });
    if (missing) return { ok: false, error: 'ファイルの中身が足りないため読み込めません。この道具の「ファイルに書き出す」で保存したファイルを選んでください。' };
    return { ok: true, data: data };
  }

  /**
   * 世帯の人数ごとの平均の図（横棒）と、この画面の 1 か月の額の縦の線の位置
   * rows = [{ label, yen }]（constants.js の HOUSEHOLD.rows）。軸の右端は棒のいちばん長いものを 5,000 円単位で切り上げた額
   * 線は家電が 1 件以上あるときだけ（hasItems）。額が軸の外なら右端に止め、clamped を立てる。0 円なら左端
   * 返り値の frac は 0〜1（軸の右端 = 1）
   */
  var AXIS_STEP = 5000;
  function householdChart(rows, monthYen, hasItems) {
    var max = rows.reduce(function (m, r) { return Math.max(m, r.yen); }, 0);
    var axisMax = Math.max(AXIS_STEP, Math.ceil(max / AXIS_STEP) * AXIS_STEP);
    var bars = rows.map(function (r) { return { label: r.label, yen: r.yen, frac: r.yen / axisMax }; });
    var line = null;
    if (hasItems) {
      var y = typeof monthYen === 'number' && isFinite(monthYen) && monthYen > 0 ? monthYen : 0;
      line = { yen: y, frac: Math.min(y, axisMax) / axisMax, clamped: y > axisMax };
    }
    return { axisMax: axisMax, bars: bars, line: line };
  }

  /**
   * 月ごとの平均の図（縦棒、1〜12 月）と、この画面の 1 か月の額の横の線の位置
   * data = constants.js の HOUSEHOLD_MONTHLY。label は系列の名前（無い名前なら先頭の系列）
   * month = 端末の今日の月（1〜12）。その月の棒に current を立てる
   * 軸の上端は全系列のいちばん高い額を 5,000 円単位で切り上げた額（系列を替えても軸は動かない）
   * 値の無い月は yen: null・frac: 0。線は householdChart と同じ決め（家電 0 件なら無し、軸の外は上端に止める）
   */
  function monthlyChart(data, label, month, monthYen, hasItems) {
    var s = data.series.filter(function (x) { return x.label === label; })[0] || data.series[0];
    var max = data.series.reduce(function (m, x) {
      return x.yen.reduce(function (mm, v) { return typeof v === 'number' && v > mm ? v : mm; }, m);
    }, 0);
    var axisMax = Math.max(AXIS_STEP, Math.ceil(max / AXIS_STEP) * AXIS_STEP);
    var bars = [];
    for (var m = 1; m <= 12; m++) {
      var i = -1;
      data.months.forEach(function (ym, k) { if (+ym.split('-')[1] === m) i = k; });
      var v = i >= 0 && typeof s.yen[i] === 'number' && isFinite(s.yen[i]) ? s.yen[i] : null;
      bars.push({ month: m, ym: i >= 0 ? data.months[i] : null, yen: v, frac: v === null ? 0 : v / axisMax, current: m === month });
    }
    var line = null;
    if (hasItems) {
      var y = typeof monthYen === 'number' && isFinite(monthYen) && monthYen > 0 ? monthYen : 0;
      line = { yen: y, frac: Math.min(y, axisMax) / axisMax, clamped: y > axisMax };
    }
    return { label: s.label, axisMax: axisMax, bars: bars, line: line };
  }

  /**
   * 月ごとの図の出典の期間（値のファイルの最初と最後の月）。'2025-10'〜'2026-09' → '2025年10月〜2026年9月'
   */
  function monthlyPeriod(months) {
    function ym(v) { var a = v.split('-'); return a[0] + '年' + (+a[1]) + '月'; }
    return ym(months[0]) + '〜' + ym(months[months.length - 1]);
  }

  // --- ランキングの棒の印（Q-511）: 印を動かすと、その家電の「時間/日」が変わる ---
  // 範囲と刻み（min・max・step）は画面の時間の欄の属性を渡す。額は summarize から取り、ここでは額を計算しない

  /** 棒の長さ（物差しの額を 1）。物差しが 0 なら 0。cap を渡すとそこで止める（動かしている間は物差しを変えないので 1 を超えることがある） */
  function rankFrac(yen, max, cap) {
    var f = max > 0 && yen > 0 ? yen / max : 0;
    return cap > 0 ? Math.min(cap, f) : f;
  }

  /** 時間を delta だけ動かす。刻みにそろえ、min と max で止める */
  function stepHours(hours, delta, min, max, step) {
    var h = num(hours) + delta;
    if (step > 0) h = Math.round(h / step) * step;
    h = Math.round(h * 1e6) / 1e6;
    return Math.min(max, Math.max(min, h));
  }

  /**
   * 引いた位置（棒の長さ frac）にいちばん近い時間。min〜maxH の刻みを全部試す
   * yenAt(h) は時間 h のときのその家電の月の額（画面が summarize を呼ぶ）。同じ近さなら今の時間 current に近いほう
   */
  function hoursAtFrac(frac, yenAt, max, min, maxH, step, current) {
    var cur = num(current), best = cur, bestD = Infinity;
    var n = step > 0 ? Math.round((maxH - min) / step) : 0;
    for (var k = 0; k <= n; k++) {
      var h = Math.round((min + k * step) * 1e6) / 1e6;
      var d = Math.abs(rankFrac(yenAt(h), max) - frac);
      if (d < bestD - 1e-12 || (Math.abs(d - bestD) <= 1e-12 && Math.abs(h - cur) < Math.abs(best - cur))) { best = h; bestD = d; }
    }
    return best;
  }

  var Calc = {
    rankFrac: rankFrac, stepHours: stepHours, hoursAtFrac: hoursAtFrac,
    householdChart: householdChart, monthlyChart: monthlyChart, monthlyPeriod: monthlyPeriod,
    DAYS_PER_MONTH: DAYS_PER_MONTH, monthlyKwh: monthlyKwh, cost: cost, summarize: summarize,
    paybackYears: paybackYears, replacement: replacement, replaceExample: replaceExample, usageChanges: usageChanges,
    backupFileName: backupFileName, buildBackup: buildBackup, parseBackup: parseBackup,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Calc;
  else root.Calc = Calc;
})(this);
