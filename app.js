/* User interface for the market-entry model. Data comes from data.js, scoring from model.js. */
(function () {
  'use strict';
  const D = window.DATA, M = D.model, model = window.createModel(M);
  const $ = id => document.getElementById(id);
  const el = (tag, attrs, html) => { const e = document.createElement(tag); if (attrs) Object.keys(attrs).forEach(k => e.setAttribute(k, attrs[k])); if (html !== undefined) e.innerHTML = html; return e; };
  const esc = s => String(s === null || s === undefined ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const C = {}; D.countries.forEach(c => { C[c.iso2] = c; });
  const S = {}; D.sources.forEach(s => { S[s.id] = s; });
  const OBS = {}; D.observations.forEach(o => { OBS[o[7]] = o; });
  const P = {}; M.pillars.forEach((p, i) => { P[p.id] = p; p.css = 'var(--s' + (i + 1) + ')'; });
  const SHORT = { demand: 'ביקוש', purchasing: 'כוח קנייה', scale: 'גודל שוק', foodservice: 'מסעדות', access: 'קלות כניסה', competition: 'מרחב תחרותי', policy: 'רגולציה' };
  const STATUS = { 0: 'שוק חדש', 1: 'נוכחות חלקית או בעבר', 2: 'שוק פעיל (מפיץ רשום)' };
  const TYPE_HE = { survey: 'סקר', market_data: 'נתוני שוק', official_stats: 'סטטיסטיקה רשמית', academic: 'מחקר אקדמי', company: 'פרסום חברה', regulation: 'רגולציה', report: 'דוח', news: 'עיתונות מקצועית', index: 'מדד בינלאומי', derived: 'חישוב עצמי' };
  const VSTATUS = { confirmed: 'אושר', partly_confirmed: 'אושר חלקית', contradicted: 'נסתר', not_found_in_source: 'לא נמצא במקור', source_unreachable: 'המקור לא נפתח', source_does_not_exist: 'המקור לא קיים' };
  const euSet = {}; D.countries.forEach(c => { if (c.eu) euSet[c.iso2] = true; });

  const state = {
    answers: {}, weights: Object.assign({}, M.balanced), manual: false,
    opts: { excludeActive: true, excludePartial: false, euOnly: false, minPop: M.minPopulation, shrink: true, geometric: false, disabled: {}, euSet },
    compare: [], country: null
  };

  const nf0 = new Intl.NumberFormat('he-IL', { maximumFractionDigits: 0 });
  const nf1 = new Intl.NumberFormat('he-IL', { maximumFractionDigits: 1 });
  const nf2 = new Intl.NumberFormat('he-IL', { maximumFractionDigits: 2 });
  const nfc = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
  function fmt(v) {
    if (v === null || v === undefined || isNaN(v)) return '—';
    const a = Math.abs(v);
    if (a >= 1e5) return nfc.format(v);
    if (a >= 100) return nf0.format(v);
    if (a >= 10) return nf1.format(v);
    return nf2.format(v);
  }
  const isFlag = i => /_flag$/.test(i.raw[0]) && i.unit_he.indexOf('2 =') < 0;
  const show = (i, v) => isFlag(i) ? (v ? 'כן' : 'לא') : fmt(v);
  const unitOf = i => isFlag(i) ? '' : i.unit_he;
  const num = v => '<span class="num">' + v + '</span>';
  const name = iso => C[iso] ? C[iso].he : iso;
  const srcLink = id => { const s = S[id]; if (!s) return ''; const t = esc(s.title.length > 70 ? s.title.slice(0, 68) + '…' : s.title); return s.url ? '<a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + t + '</a>' : t; };

  /* ------------------------------------------------------------------ tooltip */
  const tip = $('tooltip');
  document.addEventListener('mousemove', e => {
    const t = e.target.closest && e.target.closest('[data-tip]');
    if (!t) { tip.style.display = 'none'; return; }
    tip.innerHTML = t.getAttribute('data-tip'); tip.style.display = 'block';
    const w = tip.offsetWidth, x = Math.min(Math.max(8, e.clientX - w / 2), window.innerWidth - w - 8);
    tip.style.left = x + 'px'; tip.style.top = (e.clientY + 16) + 'px';
  });

  /* ------------------------------------------------------------------ tabs */
  function showTab(id) {
    document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === id));
    document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.id === 'tab-' + id));
    window.scrollTo(0, 0);
  }
  $('tabs').addEventListener('click', e => { if (e.target.dataset.tab) showTab(e.target.dataset.tab); });
  function openCountry(iso) { state.country = iso; $('country-select').value = iso; renderCountry(); showTab('country'); }

  /* ------------------------------------------------------------------ controls */
  function renderStats() {
    const pubs = new Set(D.sources.map(s => s.publisher)).size;
    const items = [[D.sources.length, 'מקורות מידע'], [nf0.format(D.observations.length), 'תצפיות במסד'], [D.indicators.length, 'מדדים שנאספו'],
      [M.indicators.length, 'מדדים במודל הניקוד'], [M.countries.length, 'מדינות מדורגות'], [pubs, 'גופים מפרסמים']];
    $('stats').innerHTML = items.map(i => '<div class="stat"><div class="v num">' + i[0] + '</div><div class="l">' + i[1] + '</div></div>').join('');
  }

  function renderQuestions() {
    $('questions').innerHTML = M.questions.map(q => '<div class="q"><div class="q-title">' + esc(q.he) + '</div>' +
      q.options.map((o, i) => '<label><input type="radio" name="q-' + q.id + '" value="' + i + '"' + (state.answers[q.id] === i ? ' checked' : '') + '>' + esc(o.he) + '</label>').join('') + '</div>').join('');
  }
  $('questions').addEventListener('change', e => {
    const id = e.target.name.slice(2); state.answers[id] = +e.target.value; state.manual = false;
    state.weights = model.questionnaireWeights(state.answers); renderWeights(); renderResults();
  });

  function renderWeights() {
    const w = model.normalise(state.weights);
    $('weights').innerHTML = M.pillars.map(p => '<div class="w-row" data-tip="' + esc(p.desc) + '"><span class="swatch" style="background:' + p.css + '"></span><span class="name">' + esc(p.he) + '</span><span class="pct num" id="pct-' + p.id + '">' + Math.round(w[p.id]) + '%</span>' +
      '<input type="range" min="0" max="50" step="1" value="' + Math.round(w[p.id]) + '" data-p="' + p.id + '" aria-label="' + esc(p.he) + '"></div>').join('');
  }
  $('weights').addEventListener('input', e => {
    if (!e.target.dataset.p) return;
    state.weights[e.target.dataset.p] = +e.target.value; state.manual = true;
    const w = model.normalise(state.weights);
    M.pillars.forEach(p => { $('pct-' + p.id).textContent = Math.round(w[p.id]) + '%'; });
    renderResults();
  });
  $('btn-reset').onclick = () => { state.answers = {}; state.weights = Object.assign({}, M.balanced); state.manual = false; renderQuestions(); renderWeights(); renderResults(); };
  $('btn-equal').onclick = () => { state.weights = Object.assign({}, M.balanced); state.manual = true; renderWeights(); renderResults(); };

  function renderOptions() {
    const o = state.opts;
    const cb = (k, label, small) => '<label class="opt"><input type="checkbox" data-o="' + k + '"' + (o[k] ? ' checked' : '') + '> ' + label + (small ? '<small>' + small + '</small>' : '') + '</label>';
    $('options').innerHTML =
      cb('excludeActive', 'להציג רק מדינות חדשות לחברה', 'מסיר מדינות שבהן רשום מפיץ באתר החברה') +
      cb('excludePartial', 'להסיר גם מדינות עם נוכחות חלקית או בעבר', 'שוודיה, פינלנד ולוקסמבורג') +
      cb('euOnly', 'רק מדינות האיחוד האירופי', 'מסיר את נורווגיה, שווייץ ובריטניה') +
      '<label class="opt">אוכלוסייה מינימלית <select data-o="minPop">' + [[0, 'ללא מינימום'], [1e6, 'מיליון'], [3e6, '3 מיליון'], [5e6, '5 מיליון'], [1e7, '10 מיליון']].map(x => '<option value="' + x[0] + '"' + (o.minPop === x[0] ? ' selected' : '') + '>' + x[1] + '</option>').join('') + '</select></label>' +
      cb('shrink', 'זהירות בנתונים חסרים', 'ממד עם נתונים חלקיים נמשך לציון ניטרלי של 50 במקום לקבל ציון קיצוני') +
      cb('geometric', 'להעדיף מדינות מאוזנות', 'ממוצע גיאומטרי: חולשה בממד אחד לא מתקזזת במלואה מול חוזק בממד אחר');
  }
  $('options').addEventListener('change', e => {
    const k = e.target.dataset.o; if (!k) return;
    state.opts[k] = e.target.type === 'checkbox' ? e.target.checked : +e.target.value; renderResults();
  });

  /* ------------------------------------------------------------------ radar */
  function radar(series, size) {
    const n = M.pillars.length, cx = size / 2, cy = size / 2, R = size / 2 - 58;
    const pt = (i, v) => { const a = -Math.PI / 2 + 2 * Math.PI * i / n; return [cx + R * v / 100 * Math.cos(a), cy + R * v / 100 * Math.sin(a)]; };
    let s = '<svg viewBox="0 0 ' + size + ' ' + size + '" width="100%" style="max-width:' + size + 'px" role="img" aria-label="ציוני הממדים">';
    [25, 50, 75, 100].forEach(g => { s += '<polygon fill="none" stroke="var(--grid)" stroke-width="1" points="' + M.pillars.map((p, i) => pt(i, g).join(',')).join(' ') + '"/>'; });
    M.pillars.forEach((p, i) => {
      const e = pt(i, 100), l = pt(i, 122);
      s += '<line x1="' + cx + '" y1="' + cy + '" x2="' + e[0] + '" y2="' + e[1] + '" stroke="var(--grid)"/>';
      s += '<text x="' + l[0] + '" y="' + (l[1] + 4) + '" text-anchor="middle">' + SHORT[p.id] + '</text>';
    });
    s += '<text x="' + (cx + 4) + '" y="' + (cy - R / 2 + 4) + '" style="font-size:10px">50</text><text x="' + (cx + 4) + '" y="' + (cy - R + 12) + '" style="font-size:10px">100</text>';
    series.forEach(sr => {
      const pts = M.pillars.map((p, i) => pt(i, sr.values[p.id]));
      s += '<polygon points="' + pts.map(x => x.join(',')).join(' ') + '" fill="' + sr.color + '" fill-opacity="0.10" stroke="' + sr.color + '" stroke-width="2" stroke-linejoin="round"' + (sr.dash ? ' stroke-dasharray="6 4"' : '') + '/>';
      if (!sr.dash) pts.forEach((x, i) => { s += '<circle cx="' + x[0] + '" cy="' + x[1] + '" r="5" fill="' + sr.color + '" stroke="var(--surface)" stroke-width="2" data-tip="' + esc(sr.name + ' · ' + P[M.pillars[i].id].he + ': ' + Math.round(sr.values[M.pillars[i].id])) + '"/>'; });
    });
    s += '</svg><div class="legend" style="justify-content:center">' + series.map(sr => '<span><span class="swatch" style="background:' + sr.color + (sr.dash ? ';opacity:.6' : '') + '"></span>' + esc(sr.name) + '</span>').join('') + '</div>';
    return s;
  }
  const vals = ps => { const o = {}; Object.keys(ps).forEach(p => { o[p] = ps[p].score; }); return o; };
  function median(list, pid) { const a = list.map(x => x.pillars[pid].score).sort((x, y) => x - y); const m = Math.floor(a.length / 2); return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; }

  /* ------------------------------------------------------------------ results */
  function driverLine(d, cls) {
    const i = d.indicator;
    return '<li class="' + cls + '"><span>' + esc(i.he) + ': </span><span class="val">' + num(show(i, d.value)) + '</span> <span class="meta">' + esc(unitOf(i)) + '</span>' +
      '<div class="meta">מקום ' + num(d.rank.place) + ' מתוך ' + num(d.rank.of) + ' מדינות · ' + (d.year || '') + ' · ' + srcLink(d.sourceId) + '</div>' +
      '<div class="meta">' + esc(i.why) + '</div></li>';
  }

  function renderResults() {
    const w = model.normalise(state.weights), ranking = model.rank(w, state.opts);
    if (!ranking.length) { $('hero').innerHTML = '<p>אין מדינות שעומדות בתנאי הסינון. הרחיבו את ההגדרות.</p>'; ['alts', 'alt-table', 'ranking', 'ranking-table', 'robust'].forEach(i => { $(i).innerHTML = ''; }); return; }
    const top = ranking[0], alts = model.alternatives(state.opts);
    const sims = alts.map(a => model.cosine(w, a.profile.weights)); const matchIdx = sims.indexOf(Math.max.apply(null, sims));
    const dr = model.drivers(top.iso, w, state.opts);
    const strengths = dr.filter(d => d.effect > 0).slice(0, 5), weak = dr.filter(d => d.effect < 0).slice(-3).reverse();
    const cov = M.pillars.reduce((a, p) => a + top.pillars[p.id].coverage, 0) / M.pillars.length;
    const med = {}; M.pillars.forEach(p => { med[p.id] = median(ranking, p.id); });
    const second = ranking[1];
    const altOf = alts.find(a => a.iso === top.iso);

    $('hero').innerHTML = '<div><div class="kicker">המדינה המומלצת לפי ההעדפות שנבחרו</div>' +
      '<div class="name">' + esc(name(top.iso)) + '<span class="tag ' + ((M.status[top.iso] || 0) === 0 ? 'new' : '') + '">' + STATUS[M.status[top.iso] || 0] + '</span></div>' +
      '<div class="score">ציון כולל <b class="num">' + nf1.format(top.score) + '</b> מתוך 100' + (second ? ' · פער של ' + num(nf1.format(top.score - second.score)) + ' נקודות מ' + esc(name(second.iso)) : '') +
      ' · כיסוי נתונים ' + num(Math.round(cov * 100) + '%') + (altOf ? ' · זו גם ' + esc(altOf.profile.he) : '') + '</div>' +
      '<div class="cols2"><div><h3>למה המדינה הזו</h3><ul class="reasons">' + strengths.map(d => driverLine(d, 'plus')).join('') + '</ul></div>' +
      '<div><h3>מה צריך לקחת בחשבון</h3><ul class="reasons">' + (weak.length ? weak.map(d => driverLine(d, 'minus')).join('') : '<li>לא נמצאו חולשות בולטות.</li>') + '</ul>' +
      '<p style="margin-top:10px"><button class="ghost" id="hero-open">לכרטיס המדינה המלא</button></p></div></div></div>' +
      '<div>' + radar([{ name: 'חציון המדינות המועמדות', color: 'var(--axis)', values: med, dash: true }, { name: name(top.iso), color: 'var(--s1)', values: vals(top.pillars) }], 320) + '</div>';
    $('hero-open').onclick = () => openCountry(top.iso);

    /* alternatives */
    $('alts').innerHTML = alts.map((a, k) => {
      const f = a.profile.focus, mine = a.pillars[f].score, others = alts.filter(x => x !== a).map(x => x.pillars[f].score);
      const d = model.drivers(a.iso, a.profile.weights, state.opts).filter(x => x.effect > 0).slice(0, 3);
      const wk = model.drivers(a.iso, a.profile.weights, state.opts).slice(-1)[0];
      return '<div class="alt' + (k === matchIdx ? ' match' : '') + '">' + (k === matchIdx ? '<div class="badge">הקרובה ביותר להעדפות שנבחרו</div>' : '') +
        '<div class="t">' + esc(a.profile.he) + '</div><div class="c">' + esc(name(a.iso)) + '</div><div class="tagline">' + esc(a.profile.tagline) + '</div>' +
        '<div class="lead">מובילה ב' + esc(P[f].he) + ': <b class="num">' + Math.round(mine) + '</b> לעומת ' + num(others.map(Math.round).join(' ו־')) + ' בשתי החלופות האחרות.</div>' +
        '<ul>' + d.map(x => '<li>' + esc(x.indicator.he) + ': <b>' + num(show(x.indicator, x.value)) + '</b> (מקום ' + num(x.rank.place) + ')</li>').join('') + '</ul>' +
        (wk && wk.effect < 0 ? '<div class="lead">נקודת תורפה: ' + esc(wk.indicator.he) + ' (' + num(show(wk.indicator, wk.value)) + ', מקום ' + num(wk.rank.place) + ' מתוך ' + num(wk.rank.of) + ').</div>' : '') +
        '<p style="margin:8px 0 0"><button class="ghost" data-open="' + a.iso + '">כרטיס מדינה</button></p></div>';
    }).join('');
    const bal = model.rank(M.balanced, state.opts), comp = bal.find(x => !alts.some(a => a.iso === x.iso));
    const cols = alts.map(a => ({ title: a.profile.he, iso: a.iso, ps: a.pillars }));
    if (comp) cols.push({ title: 'פשרה מאוזנת', iso: comp.iso, ps: comp.pillars });
    $('alt-table').innerHTML = '<table style="margin-top:14px"><thead><tr><th>ממד</th>' + cols.map(c => '<th class="n">' + esc(c.title) + '<br>' + esc(name(c.iso)) + '</th>').join('') + '</tr></thead><tbody>' +
      M.pillars.map(p => { const best = Math.max.apply(null, cols.map(c => c.ps[p.id].score)); return '<tr><td><span class="swatch" style="background:' + p.css + '"></span> ' + esc(p.he) + '</td>' + cols.map(c => '<td class="n' + (c.ps[p.id].score === best ? ' best' : '') + '">' + Math.round(c.ps[p.id].score) + '</td>').join('') + '</tr>'; }).join('') +
      '<tr><td>ציון לפי ההעדפות שנבחרו</td>' + cols.map(c => '<td class="n">' + nf1.format(model.total(c.ps, w, state.opts.geometric)) + '</td>').join('') + '</tr></tbody></table>' +
      (comp ? '<p class="hint" style="margin-top:8px">' + esc(name(comp.iso)) + ' היא המדינה הגבוהה ביותר במשקלות שווים שאינה אחת משלוש החלופות: אין לה ממד מוביל אחד, אבל גם אין לה חולשה חדה.</p>' : '');

    /* ranking bars */
    $('legend').innerHTML = M.pillars.map(p => '<span><span class="swatch" style="background:' + p.css + '"></span>' + esc(p.he) + '</span>').join('');
    $('ranking').innerHTML = ranking.map((r, k) => {
      const segs = M.pillars.map(p => { const c = w[p.id] * r.pillars[p.id].score / 100; return c > 0.05 ? '<div class="seg" style="width:' + c + '%;background:' + p.css + '" data-tip="' + esc(name(r.iso) + ' · ' + p.he + '<br>ציון הממד ' + Math.round(r.pillars[p.id].score) + ' × משקל ' + Math.round(w[p.id]) + '% = ' + nf1.format(c) + ' נק׳') + '"></div>' : ''; }).join('');
      return '<div class="bar-row" data-open="' + r.iso + '"><div class="lbl">' + num(k + 1) + '. ' + esc(name(r.iso)) + ((M.status[r.iso] || 0) === 1 ? ' <span class="tag">חלקית</span>' : '') + ((M.status[r.iso] || 0) === 2 ? ' <span class="tag">פעיל</span>' : '') + '</div><div class="track">' + segs + '</div><div class="val num">' + nf1.format(r.score) + '</div></div>';
    }).join('');
    $('ranking-table').innerHTML = '<table><thead><tr><th>#</th><th>מדינה</th><th class="n">ציון</th>' + M.pillars.map(p => '<th class="n">' + SHORT[p.id] + '</th>').join('') + '<th class="n">כיסוי נתונים</th><th>סטטוס החברה</th></tr></thead><tbody>' +
      ranking.map((r, k) => '<tr><td class="n">' + (k + 1) + '</td><td>' + esc(name(r.iso)) + '</td><td class="n best">' + nf1.format(r.score) + '</td>' + M.pillars.map(p => '<td class="n">' + Math.round(r.pillars[p.id].score) + '</td>').join('') + '<td class="n">' + Math.round(100 * M.pillars.reduce((a, p) => a + r.pillars[p.id].coverage, 0) / M.pillars.length) + '%</td><td>' + STATUS[M.status[r.iso] || 0] + '</td></tr>').join('') + '</tbody></table>';

    /* robustness */
    const rb = model.robustness(w, state.opts, 1000).filter(x => x.top3 > 0).slice(0, 7);
    $('robust').innerHTML = rb.map(x => '<div class="bar-row" data-open="' + x.iso + '"><div class="lbl">' + esc(name(x.iso)) + '</div><div class="track"><div class="mini" style="width:' + Math.max(0.5, x.first * 100) + '%;height:18px" data-tip="' + esc(name(x.iso) + ': ראשונה ב־' + Math.round(x.first * 100) + '% מההרצות, בשלישייה הראשונה ב־' + Math.round(x.top3 * 100) + '%') + '"></div></div><div class="val num">' + Math.round(x.first * 100) + '%</div></div>').join('') +
      '<p class="hint" style="margin-top:8px">' + esc(name(rb[0].iso)) + ' נשארת במקום הראשון ב־' + num(Math.round(rb[0].first * 100) + '%') + ' מההרצות ובשלישייה הראשונה ב־' + num(Math.round(rb[0].top3 * 100) + '%') + '.</p>';
  }
  document.addEventListener('click', e => { const t = e.target.closest('[data-open]'); if (t) openCountry(t.getAttribute('data-open')); });

  /* ------------------------------------------------------------------ compare */
  const CMP_COLORS = ['var(--s1)', 'var(--s2)', 'var(--s3)'];
  function renderCompare() {
    $('compare-pick').innerHTML = M.countries.slice().sort((a, b) => name(a).localeCompare(name(b), 'he')).map(iso => '<button class="chip' + (state.compare.includes(iso) ? ' on' : '') + ((M.status[iso] || 0) === 2 ? ' dim' : '') + '" data-c="' + iso + '">' + esc(name(iso)) + '</button>').join('');
    const sel = state.compare, o = Object.assign({}, state.opts), w = model.normalise(state.weights);
    const ps = sel.map(iso => model.pillars(iso, o));
    $('compare-radar').innerHTML = sel.length ? radar(sel.map((iso, k) => ({ name: name(iso), color: CMP_COLORS[k], values: vals(ps[k]) })), 420) : '';
    $('compare-pillars').innerHTML = sel.length ? '<table><thead><tr><th>ממד</th>' + sel.map((iso, k) => '<th class="n"><span class="swatch" style="background:' + CMP_COLORS[k] + '"></span> ' + esc(name(iso)) + '</th>').join('') + '</tr></thead><tbody>' +
      M.pillars.map(p => { const best = Math.max.apply(null, ps.map(x => x[p.id].score)); return '<tr><td data-tip="' + esc(p.desc) + '">' + esc(p.he) + '</td>' + ps.map(x => '<td class="n' + (x[p.id].score === best && sel.length > 1 ? ' best' : '') + '">' + Math.round(x[p.id].score) + '</td>').join('') + '</tr>'; }).join('') +
      '<tr><td>ציון לפי ההעדפות שנבחרו</td>' + ps.map(x => '<td class="n best">' + nf1.format(model.total(x, w, o.geometric)) + '</td>').join('') + '</tr>' +
      '<tr><td>סטטוס החברה</td>' + sel.map(iso => '<td class="n">' + STATUS[M.status[iso] || 0] + '</td>').join('') + '</tr></tbody></table>' : '';
    let h = '<table><thead><tr><th>מדד</th><th>יחידה</th>' + sel.map(iso => '<th class="n">' + esc(name(iso)) + '</th>').join('') + '</tr></thead><tbody>';
    M.pillars.forEach(p => {
      h += '<tr><th colspan="' + (2 + sel.length) + '"><span class="swatch" style="background:' + p.css + '"></span> ' + esc(p.he) + '</th></tr>';
      M.indicators.filter(i => i.pillar === p.id).forEach(i => {
        const sc = sel.map(iso => M.scores[i.id][iso]), best = Math.max.apply(null, sc.filter(x => x !== undefined));
        h += '<tr><td data-tip="' + esc(i.why) + '">' + esc(i.he) + (i.dir < 0 ? ' <span class="tag">נמוך עדיף</span>' : '') + '</td><td class="meta">' + esc(i.unit_he) + '</td>' +
          sel.map((iso, k) => { const v = M.inputs[i.id][iso]; return '<td class="n' + (sc[k] === best && sel.length > 1 ? ' best' : '') + '"' + (v ? ' data-tip="' + esc('ציון מנורמל ' + Math.round(sc[k]) + ' · ' + v[1] + ' · ' + (S[v[2]] ? S[v[2]].title : '')) + '"' : '') + '>' + (v ? fmt(v[0]) : '—') + '</td>'; }).join('') + '</tr>';
      });
    });
    $('compare-table').innerHTML = sel.length ? h + '</tbody></table>' : '<p class="hint">לא נבחרו מדינות.</p>';
  }
  $('compare-pick').addEventListener('click', e => {
    const iso = e.target.dataset.c; if (!iso) return;
    const i = state.compare.indexOf(iso);
    if (i >= 0) state.compare.splice(i, 1); else { if (state.compare.length >= 3) state.compare.shift(); state.compare.push(iso); }
    renderCompare();
  });

  /* ------------------------------------------------------------------ country card */
  function renderCountry() {
    const iso = state.country, c = C[iso], ps = model.pillars(iso, state.opts), w = model.normalise(state.weights);
    const all = M.countries.map(x => ({ iso: x, ps: model.pillars(x, state.opts) }));
    const n = D.observations.filter(o => o[0] === iso).length;
    let h = '<h2 style="font-size:26px">' + esc(c.he) + ' <span class="tag">' + STATUS[M.status[iso] || 0] + '</span></h2>' +
      '<p class="hint">' + esc(c.en) + ' · ' + esc(c.region_he || '') + ' · בירה: ' + esc(c.capital_he || c.capital) + ' · ' + (c.eu ? 'חברה באיחוד האירופי' : 'מחוץ לאיחוד האירופי') + ' · ' + (c.euro ? 'אירו' : 'מטבע מקומי') + ' · ' + num(nf0.format(n)) + ' תצפיות במסד</p>' +
      '<div class="compare-top"><div>' + radar([{ name: c.he, color: 'var(--s1)', values: vals(ps) }], 380) + '</div><div><table><thead><tr><th>ממד</th><th class="n">ציון</th><th class="n">מקום מתוך 30</th><th class="n">כיסוי נתונים</th></tr></thead><tbody>' +
      M.pillars.map(p => { const place = all.filter(x => x.ps[p.id].score > ps[p.id].score).length + 1; return '<tr><td data-tip="' + esc(p.desc) + '"><span class="swatch" style="background:' + p.css + '"></span> ' + esc(p.he) + '</td><td class="n best">' + Math.round(ps[p.id].score) + '<span class="cell-bar" style="width:' + ps[p.id].score * 0.6 + 'px;background:' + p.css + '"></span></td><td class="n">' + place + '</td><td class="n">' + Math.round(ps[p.id].coverage * 100) + '%</td></tr>'; }).join('') +
      '<tr><td>ציון לפי ההעדפות שנבחרו</td><td class="n best">' + nf1.format(model.total(ps, w, state.opts.geometric)) + '</td><td></td><td></td></tr></tbody></table></div></div>';
    h += '<h3>הנתונים שנכנסו למודל</h3><div class="scroll"><table><thead><tr><th>מדד</th><th class="n">ערך</th><th>יחידה</th><th class="n">שנה</th><th class="n">ציון 0–100</th><th class="n">מקום</th><th>מקור</th><th>הראיה במקור</th></tr></thead><tbody>';
    M.pillars.forEach(p => {
      h += '<tr><th colspan="8"><span class="swatch" style="background:' + p.css + '"></span> ' + esc(p.he) + '</th></tr>';
      M.indicators.filter(i => i.pillar === p.id).forEach(i => {
        const v = M.inputs[i.id][iso];
        if (!v) { h += '<tr><td>' + esc(i.he) + '</td><td class="n">—</td><td colspan="6" class="meta">אין נתון למדינה זו</td></tr>'; return; }
        const r = model.rankOf(i.id, iso), o = OBS[v[3]];
        h += '<tr><td data-tip="' + esc(i.why) + '">' + esc(i.he) + '</td><td class="n best">' + fmt(v[0]) + '</td><td class="meta">' + esc(i.unit_he) + '</td><td class="n">' + (v[1] || '') + '</td><td class="n">' + Math.round(M.scores[i.id][iso]) + '</td><td class="n">' + r.place + '/' + r.of + '</td><td>' + srcLink(v[2]) + '</td><td class="evidence">' + esc(o ? o[5] : '') + '</td></tr>';
      });
    });
    h += '</tbody></table></div><p style="margin-top:10px"><button class="ghost" id="country-all">כל ' + nf0.format(n) + ' התצפיות על ' + esc(c.he) + ' בדפדפן הנתונים</button></p>';
    $('country-body').innerHTML = h;
    $('country-all').onclick = () => { $('f-country').value = iso; $('f-model').checked = false; $('f-text').value = ''; $('f-source').value = ''; renderData(); showTab('data'); };
  }

  /* ------------------------------------------------------------------ data explorer */
  const modelRaw = new Set(); M.indicators.forEach(i => i.raw.forEach(r => modelRaw.add(r)));
  let filtered = [];
  function renderData() {
    const fc = $('f-country').value, fs = +$('f-source').value || 0, ft = $('f-text').value.trim().toLowerCase(), fm = $('f-model').checked;
    filtered = D.observations.filter(o => {
      if (fc && o[0] !== fc) return false;
      if (fs && o[4] !== fs) return false;
      const ind = D.indicators[o[1]];
      if (fm && !modelRaw.has(ind.id)) return false;
      if (ft && ind.id.indexOf(ft) < 0 && (ind.label || '').toLowerCase().indexOf(ft) < 0) return false;
      return true;
    });
    $('data-count').innerHTML = num(nf0.format(filtered.length)) + ' תצפיות' + (filtered.length > 400 ? ' · מוצגות 400 הראשונות' : '');
    $('data-table').innerHTML = '<table><thead><tr><th>מדינה</th><th>מדד</th><th class="n">ערך</th><th>יחידה</th><th class="n">שנה</th><th>מקור</th><th>הראיה במקור</th></tr></thead><tbody>' +
      filtered.slice(0, 400).map(o => { const ind = D.indicators[o[1]]; return '<tr><td>' + esc(name(o[0])) + '</td><td><span class="ltr">' + esc(ind.id) + '</span><div class="evidence">' + esc(ind.label || '') + '</div></td><td class="n best">' + fmt(o[2]) + '</td><td class="meta ltr">' + esc(ind.unit || '') + '</td><td class="n">' + (o[3] || '') + '</td><td>' + srcLink(o[4]) + '</td><td class="evidence">' + esc(o[5]) + (o[6] ? '<br><i>' + esc(o[6]) + '</i>' : '') + '</td></tr>'; }).join('') + '</tbody></table>';
  }
  ['f-country', 'f-source', 'f-model'].forEach(id => $(id).addEventListener('change', renderData));
  $('f-text').addEventListener('input', renderData);
  function download(nameFile, rows) {
    const csv = rows.map(r => r.map(x => '"' + String(x === null || x === undefined ? '' : x).replace(/"/g, '""') + '"').join(',')).join('\r\n');
    const a = el('a', { href: URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' })), download: nameFile }); document.body.appendChild(a); a.click(); a.remove();
  }
  $('btn-csv').onclick = () => download('observations_filtered.csv', [['country', 'indicator', 'value', 'unit', 'year', 'source', 'url', 'evidence', 'note']].concat(filtered.map(o => { const i = D.indicators[o[1]], s = S[o[4]]; return [o[0], i.id, o[2], i.unit, o[3], s.title, s.url, o[5], o[6]]; })));

  /* ------------------------------------------------------------------ SQL console */
  let db = null;
  const EXAMPLES = [
    ['עשרת המקורות הגדולים', 'SELECT s.title, s.publisher, COUNT(*) AS observations\nFROM observations o JOIN sources s ON s.source_id = o.source_id\nGROUP BY s.source_id ORDER BY observations DESC LIMIT 10;'],
    ['מי כבר אוכל פחות בשר', "SELECT c.name_en, o.value AS pct, o.year\nFROM observations o JOIN countries c ON c.iso2 = o.iso2\nWHERE o.indicator_id = 'buys_eats_less_meat_pct' AND o.year = 2025\nORDER BY o.value DESC;"],
    ['כוח קנייה מול מחיר הבשר', "SELECT c.name_en,\n  MAX(CASE WHEN m.indicator_id = 'consumption_per_capita' THEN m.value END) AS consumption_index,\n  MAX(CASE WHEN m.indicator_id = 'meat_price_level' THEN m.value END) AS meat_price_index\nFROM model_inputs m JOIN countries c ON c.iso2 = m.iso2\nGROUP BY c.iso2 ORDER BY consumption_index DESC;"],
    ['ציוני הממדים לכל מדינה', "SELECT c.name_en, s.pillar_id, ROUND(s.score, 1) AS score, ROUND(s.coverage * 100) AS coverage_pct\nFROM model_scores s JOIN countries c ON c.iso2 = s.iso2\nORDER BY s.pillar_id, s.score DESC;"],
    ['מע״מ על תחליפי בשר מול בשר', "SELECT c.name_en,\n  MAX(CASE WHEN o.indicator_id = 'vat_pbm_pct' THEN o.value END) AS vat_plant_based,\n  MAX(CASE WHEN o.indicator_id = 'vat_meat_pct' THEN o.value END) AS vat_meat\nFROM observations o JOIN countries c ON c.iso2 = o.iso2\nWHERE o.indicator_id IN ('vat_pbm_pct', 'vat_meat_pct')\nGROUP BY c.iso2 ORDER BY vat_plant_based - vat_meat DESC;"],
    ['כיסוי נתונים לפי מדינה', 'SELECT c.name_en, COUNT(*) AS observations, COUNT(DISTINCT o.indicator_id) AS indicators, COUNT(DISTINCT o.source_id) AS sources\nFROM observations o JOIN countries c ON c.iso2 = o.iso2\nGROUP BY c.iso2 ORDER BY observations DESC;']
  ];
  async function initDb() {
    if (db) return db;
    $('sql-status').textContent = 'טוען את המסד…';
    const bin = Uint8Array.from(atob(window.SQL_WASM_B64), ch => ch.charCodeAt(0));
    const SQL = await window.initSqlJs({ wasmBinary: bin });
    db = new SQL.Database();
    db.run('CREATE TABLE countries (iso2 TEXT PRIMARY KEY, name_en TEXT, name_he TEXT, in_model INT, region TEXT, eu_member INT, euro_area INT, capital TEXT, rm_presence_status INT, population REAL);' +
      'CREATE TABLE sources (source_id INT PRIMARY KEY, title TEXT, publisher TEXT, year INT, url TEXT, type TEXT, method TEXT, secondary INT, origin TEXT);' +
      'CREATE TABLE indicators (indicator_id TEXT PRIMARY KEY, label_en TEXT, unit TEXT);' +
      'CREATE TABLE observations (obs_id INT PRIMARY KEY, iso2 TEXT, indicator_id TEXT, value REAL, year INT, source_id INT, evidence TEXT, note TEXT);' +
      'CREATE TABLE model_indicators (indicator_id TEXT PRIMARY KEY, pillar_id TEXT, name_he TEXT, unit_he TEXT, direction INT, weight REAL);' +
      'CREATE TABLE model_inputs (iso2 TEXT, indicator_id TEXT, value REAL, year INT, source_id INT, score REAL);' +
      'CREATE TABLE model_scores (iso2 TEXT, pillar_id TEXT, score REAL, coverage REAL);');
    db.run('BEGIN');
    const ins = (sql, rows) => { const st = db.prepare(sql); rows.forEach(r => st.run(r)); st.free(); };
    ins('INSERT INTO countries VALUES (?,?,?,?,?,?,?,?,?,?)', D.countries.map(c => [c.iso2, c.en, c.he, c.in_model, c.region, c.eu, c.euro, c.capital, M.status[c.iso2] === undefined ? null : M.status[c.iso2], M.population[c.iso2] || null]));
    ins('INSERT INTO sources VALUES (?,?,?,?,?,?,?,?,?)', D.sources.map(s => [s.id, s.title, s.publisher, s.year, s.url, s.type, s.method, s.secondary, s.origin]));
    ins('INSERT INTO indicators VALUES (?,?,?)', D.indicators.map(i => [i.id, i.label, i.unit]));
    ins('INSERT INTO observations VALUES (?,?,?,?,?,?,?,?)', D.observations.map(o => [o[7], o[0], D.indicators[o[1]].id, o[2], o[3], o[4], o[5], o[6]]));
    ins('INSERT INTO model_indicators VALUES (?,?,?,?,?,?)', M.indicators.map(i => [i.id, i.pillar, i.he, i.unit_he, i.dir, i.w]));
    const mi = []; M.indicators.forEach(i => Object.keys(M.inputs[i.id]).forEach(iso => { const v = M.inputs[i.id][iso]; mi.push([iso, i.id, v[0], v[1], v[2], M.scores[i.id][iso]]); }));
    ins('INSERT INTO model_inputs VALUES (?,?,?,?,?,?)', mi);
    const ms = []; M.countries.forEach(iso => { const ps = model.pillars(iso, { shrink: true }); Object.keys(ps).forEach(p => ms.push([iso, p, ps[p].score, ps[p].coverage])); });
    ins('INSERT INTO model_scores VALUES (?,?,?,?)', ms);
    db.run('COMMIT');
    return db;
  }
  async function runSql() {
    try {
      const d = await initDb(), t0 = performance.now(), res = d.exec($('sql-text').value);
      if (!res.length) { $('sql-result').innerHTML = ''; $('sql-status').textContent = 'השאילתה רצה ללא תוצאות.'; return; }
      const r = res[res.length - 1];
      $('sql-status').innerHTML = num(nf0.format(r.values.length)) + ' שורות · ' + num(Math.round(performance.now() - t0)) + ' אלפיות שנייה';
      $('sql-result').innerHTML = '<table dir="ltr"><thead><tr>' + r.columns.map(c => '<th style="text-align:left">' + esc(c) + '</th>').join('') + '</tr></thead><tbody>' +
        r.values.slice(0, 1000).map(row => '<tr>' + row.map(v => '<td style="text-align:left">' + esc(typeof v === 'number' && !Number.isInteger(v) ? +v.toFixed(3) : v) + '</td>').join('') + '</tr>').join('') + '</tbody></table>';
    } catch (err) { $('sql-status').textContent = 'שגיאה: ' + err.message; }
  }
  $('btn-sql').onclick = runSql;
  $('sql-examples').innerHTML = EXAMPLES.map((e, i) => '<button class="chip" data-x="' + i + '">' + esc(e[0]) + '</button>').join('');
  $('sql-examples').addEventListener('click', e => { if (e.target.dataset.x !== undefined) { $('sql-text').value = EXAMPLES[+e.target.dataset.x][1]; runSql(); } });
  $('sql-text').value = EXAMPLES[0][1];

  /* ------------------------------------------------------------------ sources */
  function renderSources() {
    const ft = $('s-type').value, tx = $('s-text').value.trim().toLowerCase();
    const rows = D.sources.filter(s => (!ft || s.type === ft) && (!tx || (s.title + ' ' + (s.publisher || '')).toLowerCase().indexOf(tx) >= 0));
    $('sources-table').innerHTML = '<table><thead><tr><th class="n">#</th><th>מקור</th><th>מפרסם</th><th class="n">שנה</th><th>סוג</th><th class="n">תצפיות</th></tr></thead><tbody>' +
      rows.map(s => '<tr><td class="n">' + s.id + '</td><td>' + (s.url ? '<a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.title) + '</a>' : esc(s.title)) + (s.secondary ? ' <span class="tag">מקור משני</span>' : '') + '<div class="evidence">' + esc(s.method || '') + '</div></td><td>' + esc(s.publisher || '') + '</td><td class="n">' + (s.year || '') + '</td><td>' + (TYPE_HE[s.type] || esc(s.type || '')) + '</td><td class="n">' + nf0.format(s.n) + '</td></tr>').join('') + '</tbody></table>';
  }
  function initSources() {
    const types = {}; D.sources.forEach(s => { types[s.type] = (types[s.type] || 0) + 1; });
    const order = Object.keys(types).sort((a, b) => types[b] - types[a]);
    $('source-stats').innerHTML = '<div class="stat"><div class="v num">' + D.sources.length + '</div><div class="l">מקורות בסך הכול</div></div>' + order.map(t => '<div class="stat"><div class="v num">' + types[t] + '</div><div class="l">' + (TYPE_HE[t] || t) + '</div></div>').join('');
    $('s-type').innerHTML = '<option value="">הכול</option>' + order.map(t => '<option value="' + t + '">' + (TYPE_HE[t] || t) + '</option>').join('');
    $('s-type').onchange = renderSources; $('s-text').oninput = renderSources; renderSources();
  }

  /* ------------------------------------------------------------------ verification */
  function initVerify() {
    const counts = {}; D.verification.forEach(v => { counts[v.status] = (counts[v.status] || 0) + 1; });
    $('verify-stats').innerHTML = '<div class="stat"><div class="v num">' + D.verification.length + '</div><div class="l">טענות ומקורות שנבדקו</div></div>' + Object.keys(counts).map(s => '<div class="stat"><div class="v num">' + counts[s] + '</div><div class="l">' + (VSTATUS[s] || s) + '</div></div>').join('');
    $('v-status').innerHTML = '<option value="">הכול</option><option value="!confirmed">כל מה שלא אושר במלואו</option>' + Object.keys(counts).map(s => '<option value="' + s + '">' + (VSTATUS[s] || s) + '</option>').join('');
    const draw = () => {
      const f = $('v-status').value;
      const rows = D.verification.filter(v => !f || (f === '!confirmed' ? v.status !== 'confirmed' : v.status === f));
      $('verify-table').innerHTML = '<table><thead><tr><th class="n">#</th><th>סעיף</th><th>הטענה בדוח</th><th>סטטוס</th><th>מה כתוב במקור</th><th>ערך נכון / הערה</th></tr></thead><tbody>' +
        rows.map(v => '<tr><td class="n">' + v.id + '</td><td class="n">' + esc(v.section) + '</td><td class="evidence" style="color:var(--text)">' + esc(v.claim) + (v.url ? '<br><a href="' + esc(v.url) + '" target="_blank" rel="noopener">המקור שנבדק</a>' : '') + '</td><td>' + (VSTATUS[v.status] || esc(v.status)) + '</td><td class="evidence">' + esc(v.says) + '</td><td class="evidence">' + esc(v.correct) + (v.comment ? '<br>' + esc(v.comment) : '') + '</td></tr>').join('') + '</tbody></table>';
    };
    $('v-status').onchange = draw; $('v-status').value = '!confirmed'; draw();
  }

  /* ------------------------------------------------------------------ methodology */
  function renderMethod() {
    let h = '<h2 style="font-size:22px">איך המודל עובד</h2>' +
      '<p>המודל מדרג ' + M.countries.length + ' מדינות אירופיות (27 מדינות האיחוד, נורווגיה, שווייץ ובריטניה) כיעד כניסה ל-Redefine Meat. הוא בנוי מ-' + M.indicators.length + ' מדדים כמותיים, מקובצים ל-' + M.pillars.length + ' ממדים. כל מספר במודל נלקח ממקור שמופיע בלשונית "מקורות", ואפשר לראות את הציטוט שממנו נלקח.</p>' +
      '<h2>שלבי החישוב</h2><ol>' +
      '<li><b>בחירת הערך.</b> לכל מדד ולכל מדינה נבחר הערך העדכני ביותר משנת 2018 ואילך. במדדי סקר נבחר סקר אחד לכל מדד, כדי שכל המדינות יושוו על אותה שאלה.</li>' +
      '<li><b>נרמול ל-0 עד 100.</b> הערכים נחתכים באחוזון ה-5 וה-95 כדי שמדינה חריגה אחת לא תמתח את הסקאלה, ואז מומרים לסקאלה אחידה: 0 למדינה החלשה, 100 לחזקה. מדדי גודל (אוכלוסייה, שווקים) מושווים בסקאלה לוגריתמית. במדדים שבהם ערך נמוך עדיף, הסקאלה הפוכה.</li>' +
      '<li><b>ציון ממד.</b> ממוצע משוקלל של המדדים שיש להם נתון.</li>' +
      '<li><b>נתונים חסרים.</b> נתון חסר אינו מקבל ציון נמוך. ציון הממד נמשך לכיוון 50 (ניטרלי) בשיעור המשקל של המדדים החסרים: <code>ציון = כיסוי × ממוצע + (1 − כיסוי) × 50</code>. כך מדינה עם מעט נתונים לא מקבלת ציון קיצוני לשום כיוון. אפשר לכבות זאת בהגדרות.</li>' +
      '<li><b>ציון כולל.</b> ממוצע משוקלל של שבעת הממדים לפי משקלות המנכ״ל. באפשרות "להעדיף מדינות מאוזנות" הממוצע גיאומטרי.</li>' +
      '<li><b>שלוש החלופות.</b> שלושה פרופילי משקלות קבועים (פרימיום, ביקוש, נפח) מייצגים שלוש דרכים שונות לצמוח. המדינה הראשונה בכל פרופיל היא חלופה, וכל חלופה היא מדינה אחרת.</li>' +
      '<li><b>בדיקת יציבות.</b> 1,000 הרצות שבהן כל משקל מוכפל בגורם אקראי (סטיית תקן לוגריתמית 0.35). שיעור ההרצות שבהן מדינה נשארת ראשונה מראה כמה ההמלצה תלויה במשקלות המדויקים.</li></ol>' +
      '<h2>סינון המדינות</h2><p>כברירת מחדל המודל מדרג רק מדינות חדשות לחברה: מדינה שבה רשום מפיץ באתר החברה מוסרת. מדינות עם נוכחות חלקית או בעבר (שוודיה, פינלנד, לוקסמבורג) נשארות ומסומנות. מדינות עם פחות ממיליון תושבים מוסרות.</p>' +
      '<h2>הממדים והמדדים</h2>';
    M.pillars.forEach(p => {
      const inds = M.indicators.filter(i => i.pillar === p.id), tot = inds.reduce((a, i) => a + i.w, 0);
      h += '<h3 style="margin-top:14px"><span class="swatch" style="background:' + p.css + '"></span> ' + esc(p.he) + '</h3><p class="hint">' + esc(p.desc) + '</p><table><thead><tr><th>מדד</th><th>כיוון</th><th class="n">משקל בממד</th><th class="n">מדינות עם נתון</th><th>מקור</th><th>למה זה חשוב</th></tr></thead><tbody>' +
        inds.map(i => { const iso0 = Object.keys(M.inputs[i.id])[0]; return '<tr><td>' + esc(i.he) + '<div class="evidence">' + esc(i.unit_he) + '</div></td><td>' + (i.dir > 0 ? 'גבוה עדיף' : 'נמוך עדיף') + (i.log ? ' (לוג)' : '') + '</td><td class="n">' + Math.round(100 * i.w / tot) + '%</td><td class="n">' + Object.keys(M.inputs[i.id]).length + '</td><td>' + srcLink(M.inputs[i.id][iso0][2]) + '</td><td>' + esc(i.why) + '</td></tr>'; }).join('') + '</tbody></table>';
    });
    h += '<h2>פרופילי שלוש החלופות</h2><table><thead><tr><th>ממד</th>' + M.profiles.map(p => '<th class="n">' + esc(p.he) + '</th>').join('') + '</tr></thead><tbody>' +
      M.pillars.map(p => '<tr><td>' + esc(p.he) + '</td>' + M.profiles.map(pr => '<td class="n">' + pr.weights[p.id] + '%</td>').join('') + '</tr>').join('') + '</tbody></table>' +
      '<h2>מגבלות שחשוב להכיר</h2><ul>' +
      '<li>המודל מבוסס על מידע פומבי בלבד. אין בו נתוני מכירות, רווחיות או עלויות הפצה של החברה, ואלה יכולים לשנות את ההחלטה.</li>' +
      '<li>נתוני קופות על תחליפי בשר קיימים רק ל-13 מדינות, וסקרי הצרכנים המפורטים ל-10 עד 15 מדינות. במדינות אחרות ממד הביקוש נשען יותר על סקרי Eurobarometer ועל מדדים עקיפים.</li>' +
      '<li>נוכחות מתחרים נספרה לפי רשימות המדינות באתרי המותגים ובעיתונות המקצועית. מותג שלא נמצא לו תיעוד נספר כלא נוכח, ולכן הספירה היא רף תחתון.</li>' +
      '<li>כוונה מוצהרת להפחית בשר אינה רכישה. בפורטוגל, למשל, 63% מצהירים על כוונה להפחית בשר, אבל רק 5% מדווחים שהם כבר קונים ואוכלים פחות בשר.</li>' +
      '<li>המשקלות הם שיפוט מקצועי ולא אמת מדעית. לכן האתר מאפשר לשנות אותם, ובדיקת היציבות מראה כמה התוצאה רגישה להם.</li>' +
      '<li>המרחק מחושב בקו אווירי בין הבירות, כקירוב לעלות ההובלה מהמפעל בהולנד.</li></ul>';
    if (M.dropped.length) h += '<p class="hint">מדדים שהוגדרו אך לא נכנסו לניקוד כי נמצא להם נתון לפחות משמונה מדינות: <span class="ltr">' + esc(M.dropped.join(', ')) + '</span>. הנתונים שלהם נמצאים במסד.</p>';
    $('method-body').innerHTML = h;
  }

  /* ------------------------------------------------------------------ downloads */
  // Some browsers open a PDF in their viewer even with the download attribute; fetching the file
  // and saving it from a blob forces a real download. Opened from disk (file://) the fetch fails
  // and the normal link is used instead.
  document.querySelectorAll('.dl-menu a').forEach(a => a.addEventListener('click', async e => {
    if (location.protocol === 'file:') return;
    e.preventDefault();
    const label = a.querySelector('b'), text = label.textContent;
    label.textContent = text + ' · מוריד…';
    try {
      const r = await fetch(a.getAttribute('href'));
      if (!r.ok) throw new Error(r.status);
      const url = URL.createObjectURL(await r.blob());
      const t = el('a', { href: url, download: a.getAttribute('href').split('/').pop() });
      document.body.appendChild(t); t.click(); t.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err) { window.location.href = a.getAttribute('href'); }
    label.textContent = text;
  }));

  /* ------------------------------------------------------------------ start */
  function init() {
    renderStats(); renderQuestions(); renderWeights(); renderOptions();
    const sorted = M.countries.slice().sort((a, b) => name(a).localeCompare(name(b), 'he'));
    $('country-select').innerHTML = sorted.map(iso => '<option value="' + iso + '">' + esc(name(iso)) + '</option>').join('');
    $('country-select').onchange = e => { state.country = e.target.value; renderCountry(); };
    $('f-country').innerHTML = '<option value="">כל המדינות</option>' + D.countries.slice().sort((a, b) => a.he.localeCompare(b.he, 'he')).map(c => '<option value="' + c.iso2 + '">' + esc(c.he) + '</option>').join('');
    $('f-source').innerHTML = '<option value="">כל המקורות</option>' + D.sources.filter(s => s.n).map(s => '<option value="' + s.id + '">' + esc((s.title.length > 60 ? s.title.slice(0, 58) + '…' : s.title)) + '</option>').join('');
    renderResults();
    const alts = model.alternatives(state.opts);
    state.compare = alts.map(a => a.iso); state.country = alts[0] ? alts[0].iso : M.countries[0];
    $('country-select').value = state.country;
    renderCompare(); renderCountry(); renderData(); initSources(); initVerify(); renderMethod();
  }
  init();
})();
