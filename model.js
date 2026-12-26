/* The scoring model. Pure functions over window.DATA.model so the same file runs in the browser
   and in Node (see model/check_js.mjs, which compares it with the Python build). */
(function (root) {
  'use strict';

  function create(M) {
    const pillarIds = M.pillars.map(p => p.id);
    const byPillar = {};
    pillarIds.forEach(p => { byPillar[p] = M.indicators.filter(i => i.pillar === p); });

    /* Pillar score for one country: weighted mean of the 0-100 indicator scores that exist.
       With shrink on, a pillar with partial data is pulled towards the neutral 50 in proportion
       to the weight of the missing indicators, so missing data is neither a penalty nor a bonus. */
    function pillars(iso, opts) {
      const off = (opts && opts.disabled) || {};
      const shrink = !opts || opts.shrink !== false;
      const out = {};
      pillarIds.forEach(p => {
        const inds = byPillar[p].filter(i => !off[i.id]);
        let total = 0, got = 0, sum = 0;
        inds.forEach(i => {
          total += i.w;
          const s = M.scores[i.id][iso];
          if (s !== undefined) { got += i.w; sum += i.w * s; }
        });
        if (!total || !got) { out[p] = { score: 50, coverage: 0 }; return; }
        const raw = sum / got, cov = got / total;
        out[p] = { score: shrink ? cov * raw + (1 - cov) * 50 : raw, coverage: cov };
      });
      return out;
    }

    function total(ps, weights, geometric) {
      let wsum = 0, acc = 0;
      pillarIds.forEach(p => { wsum += weights[p] || 0; });
      if (!wsum) return 0;
      if (geometric) {
        pillarIds.forEach(p => { acc += (weights[p] || 0) * Math.log(Math.max(ps[p].score, 1)); });
        return Math.exp(acc / wsum);
      }
      pillarIds.forEach(p => { acc += (weights[p] || 0) * ps[p].score; });
      return acc / wsum;
    }

    function eligible(opts) {
      return M.countries.filter(iso => {
        const st = M.status[iso] || 0;
        if (opts.excludeActive && st >= 2) return false;
        if (opts.excludePartial && st === 1) return false;
        if (opts.euOnly && !opts.euSet[iso]) return false;
        if ((M.population[iso] || 0) < opts.minPop) return false;
        return true;
      });
    }

    function rank(weights, opts) {
      return eligible(opts).map(iso => {
        const ps = pillars(iso, opts);
        return { iso, pillars: ps, score: total(ps, weights, opts.geometric) };
      }).sort((a, b) => b.score - a.score);
    }

    /* The three strategy alternatives: the best country under each profile, each a different country. */
    function alternatives(opts) {
      const taken = {}, out = [];
      M.profiles.forEach(prof => {
        const r = rank(prof.weights, opts);
        const pick = r.find(x => !taken[x.iso]);
        if (pick) { taken[pick.iso] = true; out.push({ profile: prof, iso: pick.iso, score: pick.score, pillars: pick.pillars, ranking: r }); }
      });
      return out;
    }

    function questionnaireWeights(answers) {
      const pts = {};
      pillarIds.forEach(p => { pts[p] = M.basePoints; });
      M.questions.forEach(q => {
        const a = answers[q.id];
        if (a === undefined || a === null) return;
        const add = q.options[a].add;
        Object.keys(add).forEach(p => { pts[p] += add[p]; });
      });
      return normalise(pts);
    }

    function normalise(w) {
      let s = 0; pillarIds.forEach(p => { s += w[p] || 0; });
      const out = {};
      pillarIds.forEach(p => { out[p] = s ? 100 * (w[p] || 0) / s : 100 / pillarIds.length; });
      return out;
    }

    function cosine(a, b) {
      let ab = 0, aa = 0, bb = 0;
      pillarIds.forEach(p => { ab += (a[p] || 0) * (b[p] || 0); aa += (a[p] || 0) ** 2; bb += (b[p] || 0) ** 2; });
      return aa && bb ? ab / Math.sqrt(aa * bb) : 0;
    }

    /* Deterministic pseudo-random numbers so the stability test gives the same answer every time. */
    function rng(seed) {
      let s = seed >>> 0;
      return function () {
        s += 0x6D2B79F5; let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }

    function robustness(weights, opts, runs) {
      const list = eligible(opts).map(iso => ({ iso, ps: pillars(iso, opts) }));
      const first = {}, top3 = {};
      list.forEach(c => { first[c.iso] = 0; top3[c.iso] = 0; });
      const rand = rng(20261226), n = runs || 1000;
      for (let k = 0; k < n; k++) {
        const w = {};
        pillarIds.forEach(p => {
          const u1 = Math.max(rand(), 1e-12), u2 = rand();
          const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
          w[p] = (weights[p] || 0) * Math.exp(0.35 * z);
        });
        const scored = list.map(c => ({ iso: c.iso, s: total(c.ps, w, opts.geometric) })).sort((a, b) => b.s - a.s);
        if (scored[0]) first[scored[0].iso]++;
        scored.slice(0, 3).forEach(x => { top3[x.iso]++; });
      }
      return list.map(c => ({ iso: c.iso, first: first[c.iso] / n, top3: top3[c.iso] / n }))
        .sort((a, b) => b.first - a.first || b.top3 - a.top3);
    }

    /* What drives a country's score: each indicator's distance from the neutral 50, scaled by its
       weight in the pillar and the pillar's weight in the total. */
    function drivers(iso, weights, opts) {
      const off = (opts && opts.disabled) || {};
      const w = normalise(weights), out = [];
      pillarIds.forEach(p => {
        const inds = byPillar[p].filter(i => !off[i.id]);
        const tot = inds.reduce((a, i) => a + i.w, 0);
        inds.forEach(i => {
          const s = M.scores[i.id][iso];
          if (s === undefined) return;
          const input = M.inputs[i.id][iso];
          out.push({ indicator: i, score: s, value: input[0], year: input[1], sourceId: input[2], obsId: input[3],
            effect: (w[p] / 100) * (i.w / tot) * (s - 50), rank: rankOf(i.id, iso) });
        });
      });
      return out.sort((a, b) => b.effect - a.effect);
    }

    function rankOf(indId, iso) {
      const sc = M.scores[indId], mine = sc[iso];
      let better = 0, n = 0;
      Object.keys(sc).forEach(k => { n++; if (sc[k] > mine) better++; });
      return { place: better + 1, of: n };
    }

    return { pillarIds, pillars, total, eligible, rank, alternatives, questionnaireWeights, normalise, cosine, robustness, drivers, rankOf };
  }

  root.createModel = create;
  if (typeof module !== 'undefined') module.exports = { createModel: create };
})(typeof window !== 'undefined' ? window : globalThis);
