// Crochet Hub mockups: draws the finished fabric stitch by stitch, in yarn, at the real proportions.
// Mock.draw(canvas, pattern, technique, {w, gauge, back, region, ruler, turn, fringe}) ; Mock.region(...) picks a close-up area.
(function () {
const E = window.Engine;
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (h, t, f) => { const a = rgb(h), b = t ? [255, 255, 255] : [14, 8, 20]; return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * f)).join(',')})`; };
const lum = h => { const v = rgb(h); return (v[0] * .3 + v[1] * .59 + v[2] * .11) / 255; };
const shades = {};
const sh = h => shades[h] || (shades[h] = (l => ({ edge: mix(h, 0, l > .6 ? .26 : .5), dark: mix(h, 0, l > .6 ? .16 : .3), base: h, hi: mix(h, 1, l > .6 ? .6 : .28), hole: mix(h, 0, l > .6 ? .2 : .42) }))(lum(h)));

// one strand of yarn along a curve: edge, body, light side, then the ply twist
function strand(cx, p, w, hex) {
  const c = sh(hex), q = p.length === 4 ? [p[0], p[1], (p[0] + p[2]) / 2, (p[1] + p[3]) / 2, p[2], p[3]] : p;
  const path = (dx, dy) => { cx.beginPath(); cx.moveTo(q[0] + dx, q[1] + dy); cx.quadraticCurveTo(q[2] + dx, q[3] + dy, q[4] + dx, q[5] + dy); };
  cx.lineCap = 'round';
  cx.strokeStyle = c.edge; cx.lineWidth = w; path(0, 0); cx.stroke();
  cx.strokeStyle = c.base; cx.lineWidth = w * .8; path(0, 0); cx.stroke();
  if (w < 2.2) return;
  cx.strokeStyle = c.hi; cx.globalAlpha = .55; cx.lineWidth = w * .24; path(-w * .13, -w * .13); cx.stroke(); cx.globalAlpha = 1;
  if (w < 4) return;
  const len = Math.hypot(q[4] - q[0], q[5] - q[1]), n = Math.max(2, Math.round(len / (w * .5)));
  cx.strokeStyle = c.dark; cx.lineWidth = Math.max(.6, w * .09); cx.globalAlpha = .75;
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t, x = u * u * q[0] + 2 * u * t * q[2] + t * t * q[4], y = u * u * q[1] + 2 * u * t * q[3] + t * t * q[5];
    let tx = 2 * u * (q[2] - q[0]) + 2 * t * (q[4] - q[2]), ty = 2 * u * (q[3] - q[1]) + 2 * t * (q[5] - q[3]); const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    const a = w * .34, b = w * .24; cx.beginPath(); cx.moveTo(x - ty * a - tx * b, y + tx * a - ty * b); cx.lineTo(x + ty * a + tx * b, y - tx * a + ty * b); cx.stroke();
  }
  cx.globalAlpha = 1;
}
// a double crochet post: two plies with the yarn-over wrapping across them
function post(cx, x1, y1, x2, y2, w, hex) {
  const l = Math.hypot(x2 - x1, y2 - y1) || 1, nx = -(y2 - y1) / l, ny = (x2 - x1) / l, o = w * .25, at = t => [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t];
  cx.strokeStyle = sh(hex).edge; cx.lineWidth = w; cx.lineCap = 'round'; cx.beginPath(); cx.moveTo(x1, y1); cx.lineTo(x2, y2); cx.stroke();
  strand(cx, [x1 - nx * o * .7, y1 - ny * o * .7, at(.5)[0] - nx * o * 1.3, at(.5)[1] - ny * o * 1.3, x2 - nx * o, y2 - ny * o], w * .54, hex);
  strand(cx, [x1 + nx * o * .7, y1 + ny * o * .7, at(.5)[0] + nx * o * 1.3, at(.5)[1] + ny * o * 1.3, x2 + nx * o, y2 + ny * o], w * .54, hex);
  if (l > w * 1.3) { const a = at(.36), b = at(.56); strand(cx, [a[0] - nx * w * .42, a[1] - ny * w * .42, b[0] + nx * w * .42, b[1] + ny * w * .42], w * .4, hex); }
}
// stitch pictures; box is w wide, h tall, origin top left
const ART = {
  v(cx, w, h, c) { cx.fillStyle = sh(c).hole; cx.fillRect(0, 0, w, h); const t = Math.min(w * .42, h * .5); strand(cx, [w * .1, h * .12, w * .2, h * .6, w * .47, h * .95], t, c); strand(cx, [w * .9, h * .12, w * .8, h * .6, w * .53, h * .95], t, c); },
  blo(cx, w, h, c) { ART.v(cx, w, h, c); strand(cx, [w * -.05, h * .14, w * .5, h * .3, w * 1.05, h * .14], Math.min(w, h) * .27, c); },
  bump(cx, w, h, c) { cx.fillStyle = sh(c).hole; cx.fillRect(0, 0, w, h); const t = Math.min(w, h) * .4; strand(cx, [w * .12, h * .85, w * .25, h * .55, w * .4, h * .5], t * .9, c); strand(cx, [w * .88, h * .85, w * .75, h * .55, w * .6, h * .5], t * .9, c); strand(cx, [w * -.02, h * .3, w * .5, h * .06, w * 1.02, h * .3], t, c); },
  hdc(cx, w, h, c) { cx.fillStyle = sh(c).hole; cx.fillRect(0, 0, w, h); const t = w * .36; strand(cx, [w * .2, h * .3, w * .24, h * .7, w * .46, h * .97], t, c); strand(cx, [w * .8, h * .3, w * .76, h * .7, w * .54, h * .97], t, c); strand(cx, [w * .14, h * .5, w * .5, h * .34, w * .86, h * .42], t * .8, c); strand(cx, [w * -.04, h * .12, w * .5, h * .26, w * 1.04, h * .12], t * .8, c); },
  dc(cx, w, h, c) { cx.fillStyle = sh(c).hole; cx.fillRect(0, 0, w, h); post(cx, w * .5, h * .97, w * .5, h * .2, w * .92, c); strand(cx, [w * -.04, h * .1, w * .5, h * .18, w * 1.04, h * .1], w * .3, c); },
  drop(cx, w, h, c) { post(cx, w * .5, h * .93, w * .5, h * .18, w * .98, c); strand(cx, [w * .02, h * .07, w * .5, h * .15, w * .98, h * .07], w * .3, c); },
  chain(cx, w, h, c) { const t = Math.min(w, h) * .3; strand(cx, [0, h * .4, w * .5, h * .12, w, h * .4], t, c); strand(cx, [0, h * .46, w * .5, h * .72, w, h * .46], t, c); }
};
const PAD = .16; // room around a stitch so yarn can overlap its neighbors
function sprites(k) {
  const memo = {};
  return (name, w, h, col) => {
    const id = name + col; if (memo[id]) return memo[id];
    const s = Math.max(1, Math.min(4, 28 / (w * k))), c = document.createElement('canvas'); // draw bigger, then shrink, so small stitches stay crisp
    c.width = Math.max(1, Math.ceil(w * (1 + 2 * PAD) * k * s)); c.height = Math.max(1, Math.ceil(h * (1 + 2 * PAD) * k * s));
    const cx = c.getContext('2d'); cx.setTransform(c.width / (w * (1 + 2 * PAD)), 0, 0, c.height / (h * (1 + 2 * PAD)), 0, 0); cx.translate(w * PAD, h * PAD);
    const u = k * s; cx.scale(1 / u, 1 / u); ART[name](cx, w * u, h * u, col);
    return (memo[id] = c);
  };
}
const M = {};
M.size = (p, g) => ({ w: p.grid[0].length / g.sts * 4, h: p.grid.length / g.rows * 4 });
M.cell = g => g.sts / g.rows; // row height when a stitch is 1 wide
// a close-up window: about `cols` stitches, aimed at the busiest edge (special stitches first)
M.region = (p, tech, g, cols = 24) => {
  const H = p.grid.length, W = p.grid[0].length; cols = Math.min(cols, W); const rows = Math.min(H, Math.max(6, Math.round(cols * .7 / M.cell(g))));
  const score = p.grid.map((r, y) => Array.from(r, (c, x) => (x && r[x - 1] !== c ? 1 : 0) + (y && p.grid[y - 1][x] !== c ? 1 : 0)));
  if (tech === 'overlay') { const m = E.mosaic(p), sg = E.segs(p, m); if (sg) sg.forEach((l, k) => l.forEach(q => { for (let c = q.c1; c <= q.c2; c++) score[H - 1 - k][c] += 6; })); }
  const S = Array.from({ length: H + 1 }, () => new Float64Array(W + 1)); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) S[y + 1][x + 1] = score[y][x] + S[y][x + 1] + S[y + 1][x] - S[y][x];
  let best = [-1, 0, 0]; for (let y = 0; y + rows <= H; y++) for (let x = 0; x + cols <= W; x++) { const v = S[y + rows][x + cols] - S[y][x + cols] - S[y + rows][x] + S[y][x]; if (v > best[0]) best = [v, y, x]; }
  return { r0: best[1], c0: best[2], rows, cols };
};
M.draw = (cv, p, tech, o) => {
  const H = p.grid.length, W = p.grid[0].length, P = p.palette.map(c => c.hex), g = o.gauge, R = o.region || { r0: 0, c0: 0, rows: H, cols: W };
  const pad = o.ruler === false ? 4 : 30, fr = o.fringe && (tech === 'overlay' || tech === 'inset') && !o.region ? 1 : 0;
  let cw = (o.w - pad - 6) / (R.cols + (fr ? 10 : 0)); const asp = M.cell(g); let dpr = Math.min(2, window.devicePixelRatio || 1);
  if (o.maxH) cw = Math.min(cw, o.maxH / (R.rows * asp));
  const ch = cw * asp, fw = fr ? cw * 5 : 0, X0 = pad + fw, Y0 = pad, cssW = X0 + R.cols * cw + fw + 6, cssH = Y0 + R.rows * ch + 8;
  dpr = Math.min(dpr, Math.sqrt(13e6 / (cssW * cssH)), 8000 / Math.max(cssW, cssH));
  cv.width = Math.ceil(cssW * dpr); cv.height = Math.ceil(cssH * dpr); cv.style.width = cssW + 'px'; cv.style.height = cssH + 'px';
  const cx = cv.getContext('2d'); cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.imageSmoothingQuality = 'high';
  const sp = sprites(dpr), back = !!o.back, x = c => X0 + ((back ? W - 1 - c : c) - R.c0) * cw, y = k => Y0 + (H - 1 - k - R.r0) * ch;
  const put = (n, k, c, col, rows = 1) => { const h = ch * rows, im = sp(n, cw, h, col); cx.drawImage(im, x(c) - cw * PAD, y(k) - h * PAD, cw * (1 + 2 * PAD), h * (1 + 2 * PAD)); };
  cx.save(); cx.shadowColor = 'rgba(0,0,0,.35)'; cx.shadowBlur = 10; cx.shadowOffsetY = 3; cx.fillStyle = tech === 'filet' || tech === 'interlock' ? 'rgba(0,0,0,.001)' : '#888'; cx.fillRect(X0 + 1, Y0 + 1, R.cols * cw - 2, R.rows * ch - 2); cx.restore();
  cx.save(); if (o.region || !fr) { cx.beginPath(); cx.rect(X0 - 1, Y0 - 1, R.cols * cw + 2, R.rows * ch + 2); cx.clip(); }
  const k0 = Math.max(0, H - R.r0 - R.rows - 2), k1 = Math.min(H - 1, H - 1 - R.r0 + 2), a0 = back ? W - R.c0 - R.cols : R.c0, c0 = Math.max(0, a0 - 1), c1 = Math.min(W - 1, a0 + R.cols);
  if (tech === 'overlay' || tech === 'inset') {
    const m = E.mosaic(p), sg = tech === 'overlay' ? E.segs(p, m) : null, own = k => P[k % 2 ? m.b : m.a[k]];
    for (let k = k0; k <= k1; k++) {
      const col = own(k), S = sg ? sg[k] : [], inS = c => S.find(q => c >= q.c1 && c <= q.c2);
      if (fr) for (const s of [0, 1]) for (let i = 0; i < 2; i++) { const bx = s ? X0 + W * cw : X0, d = s ? 1 : -1, yy = y(k) + ch * (.35 + i * .3), v = ((k * 37 + i * 17 + s * 11) % 9 - 4) / 4; strand(cx, [bx, yy, bx + d * fw * .5, yy + v * ch * .5, bx + d * fw * (.86 + .1 * Math.abs(v)), yy + v * ch], Math.min(cw, ch) * .34, col); }
      if (back) { for (let c = c0; c <= c1; c++) put('bump', k, c, col); continue; }
      for (let c = c0; c <= c1; c++) put(tech === 'inset' ? (m.off(k, c) && k < H - 1 && k > 0 ? 'chain' : 'v') : 'blo', k, c, col);
      if (k < 2) continue;
      for (let c = c0; c <= c1; c++) if (m.dc(k, c) && !inS(c)) { const h = ch * 2, im = sp('drop', cw, h, col); cx.drawImage(im, x(c) - cw * PAD, y(k) - h * PAD, cw * (1 + 2 * PAD), h * (1 + 2 * PAD)); }
      for (const q of S) { if (q.c2 < c0 || q.c1 > c1) continue;
        const fan = q.els.filter(e => e.t != null);
        for (const e of fan) { const many = fan.filter(z => z.b === e.b).length > 1, sx = x(e.b) + cw * (.5 + (many ? (e.t - e.b) * .12 : 0)); post(cx, sx, y(k) + ch * 1.86, x(e.t) + cw * .5, y(k) + ch * .42, cw * .9, col); strand(cx, [x(e.t) + cw * .02, y(k) + ch * .15, x(e.t) + cw * .5, y(k) + ch * .3, x(e.t) + cw * .98, y(k) + ch * .15], Math.min(cw, ch) * .3, col); }
        for (const e of q.els) if (e.sc != null) put('blo', k, e.sc, col);
      }
    }
  } else if (tech === 'interlock') {
    const b = E.motifColor(p), mn = E.mainColor(p), a = mn === b ? (b === 0 ? 1 : 0) : mn, t = Math.min(cw, ch) * .3;
    for (let k = k0; k <= k1; k++) for (let c = c0; c <= c1; c++) {
      let isB = +p.grid[H - 1 - k][c] === b; if (back) isB = !isB; const X = x(c), Y = y(k);
      const mesh = (col, dx, dy, f) => { strand(cx, [X + cw * dx, Y, X + cw * dx, Y + ch], t * f, col); strand(cx, [X, Y + ch * dy, X + cw / 2, Y + ch * (dy - .06), X + cw, Y + ch * dy], t * f, col); };
      cx.fillStyle = sh(P[isB ? b : a]).hole; cx.fillRect(X, Y, cw + .5, ch + .5);
      const A = [P[a], .28, .22], B = [P[b], .74, .72]; mesh(...(isB ? A : B), .5); mesh(...(isB ? B : A), 1.25); post(cx, X + cw * (isB ? .74 : .28), Y + ch, X + cw * (isB ? .74 : .28), Y, t * 2, P[isB ? b : a]);
    }
  } else if (tech === 'filet') {
    const bg = E.filetBg(p), yn = P[E.filetYarn(p)], t = Math.min(cw, ch) * .17;
    cx.fillStyle = Math.abs(lum(yn) - lum(P[bg])) < .25 ? (lum(yn) > .5 ? '#5b4a63' : '#f2ece4') : P[bg]; cx.fillRect(X0, Y0, R.cols * cw, R.rows * ch);
    for (let k = k0; k <= k1; k++) for (let c = c0; c <= c1; c++) {
      const X = x(c), Y = y(k), blk = +p.grid[H - 1 - k][c] !== bg;
      const bw = blk ? cw * .27 : t * 1.3, bar = f => post(cx, X + cw * f, Y + ch * .98, X + cw * f, Y + ch * .1 + bw * .5, bw, yn);
      bar(0); bar(1); if (blk) { bar(1 / 3); bar(2 / 3); }
      const n = blk ? 3 : 2; for (let i = 0; i < n; i++) { const u = X + cw * i / n, v = cw / n; strand(cx, [u, Y + ch * .08, u + v / 2, Y + ch * (blk ? .12 : .0), u + v, Y + ch * .08], t, yn); if (!blk) strand(cx, [u, Y + ch * .08, u + v / 2, Y + ch * .18, u + v, Y + ch * .08], t * .8, yn); }
      if (k === 0) strand(cx, [X, Y + ch * .97, X + cw, Y + ch * .97], t * 1.2, yn);
    }
  } else {
    const st = p.stitch === 'hdc' || p.stitch === 'dc' ? p.stitch : 'v';
    for (let k = k0; k <= k1; k++) for (let c = c0; c <= c1; c++) { const ws = (o.turn !== false && k % 2 === 1) !== back; put(st === 'v' ? (ws ? 'bump' : 'v') : st, k, c, P[+p.grid[H - 1 - k][c]]); }
  }
  cx.restore();
  if (o.ruler === false) return { cw, ch };
  // rulers in inches
  const ink = getComputedStyle(document.body).color, inX = cw * g.sts / 4, inY = ch * g.rows / 4; cx.fillStyle = cx.strokeStyle = ink; cx.lineWidth = 1; cx.font = '11px Outfit, sans-serif';
  const nice = px => [1, 2, 3, 4, 6, 12, 24].find(n => n * px >= 24) || 48, sX = nice(inX), sY = nice(inY), wIn = R.cols * cw / inX, hIn = R.rows * ch / inY;
  cx.textAlign = 'center'; cx.textBaseline = 'alphabetic'; cx.beginPath(); cx.moveTo(X0, 24.5); cx.lineTo(X0 + R.cols * cw, 24.5);
  for (let i = 0; i <= wIn + .01; i++) { if (inX < 4 && i % sX) continue; const q = X0 + i * inX, big = i % sX === 0; cx.moveTo(q, 24.5); cx.lineTo(q, big ? 17 : 21); if (big) cx.fillText(i + (i ? '' : ' in'), q + (i ? 0 : 5), 13); }
  cx.textAlign = 'right'; cx.textBaseline = 'middle'; const rx = 24.5; cx.moveTo(rx, Y0); cx.lineTo(rx, Y0 + R.rows * ch);
  for (let i = 0; i <= hIn + .01; i++) { if (inY < 4 && i % sY) continue; const q = Y0 + i * inY, big = i % sY === 0; cx.moveTo(rx, q); cx.lineTo(big ? 17 : 21, q); if (big && i) cx.fillText(i, 14, q); }
  cx.stroke();
  return { cw, ch };
};
window.Mock = M;
})();
