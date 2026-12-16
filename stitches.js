// Crochet Hub stitch bank: special stitches for overlay mosaic charts.
// Each stitch is described by what lands in each column, so the pictures and steps are drawn from the same data.
// Columns are counted in the order you work them (0 = first). Right-handed starts at the right edge, left-handed at the left.
(function () {
const A = '#efe4cf', B = '#7b3f6e', HI = '#e2643c', INK = 'currentColor', MUT = 'var(--mut)';

// ---- pieces: sk = skipped, sc = single crochet on top, dc b>t = double crochet from base column b to top column t
const sk = c => ({ k: 'sk', c }), sc = c => ({ k: 'sc', c }), dc = (b, t) => ({ k: 'dc', b, t });
const st = (t, ...add) => ({ t, add });
const F = {
  skip1_2: { n: 2, s: [st('Skip 1 stitch.', sk(0)), st('Work 2 dc into the stitch after it.', dc(1, 0), dc(1, 1))] },
  two_skip1: { n: 2, s: [st('Work 2 dc into the next stitch.', dc(0, 0), dc(0, 1)), st('Skip 1 stitch, then carry on in the one after it.', sk(1))] },
  skip_3_skip: { n: 3, s: [st('Skip 1 stitch.', sk(0)), st('Work 3 dc into the stitch after it.', dc(1, 0), dc(1, 1), dc(1, 2)), st('Skip 1 stitch, then carry on in the one after it.', sk(2))] },
  three_skip2: { n: 3, s: [st('Work 3 dc into the next stitch.', dc(0, 0), dc(0, 1), dc(0, 2)), st('Skip 2 stitches, then carry on in the third.', sk(1), sk(2))] },
  skip2_3: { n: 3, s: [st('Skip 2 stitches.', sk(0), sk(1)), st('Work 3 dc into the third stitch.', dc(2, 0), dc(2, 1), dc(2, 2))] },
  diagA: { n: 2, s: [st('Sc in the next stitch.', sc(0)), st('Dc into the stitch straight below that sc. It leans over the next column.', dc(0, 1)), st('Skip 1 stitch, then carry on.', sk(1))] },
  diagB: { n: 2, s: [st('Skip 1 stitch.', sk(0)), st('Dc into the stitch after it. It leans back over the column you skipped.', dc(1, 0)), st('Sc straight above the base of that dc.', sc(1))] },
  ddiagA: { n: 3, s: [st('Sc in the next stitch.', sc(0)), st('Dc into the stitch straight below that sc.', dc(0, 1)), st('Dc into the next stitch along.', dc(1, 2)), st('Skip 1 stitch, then carry on.', sk(2))] },
  ddiagB: { n: 3, s: [st('Skip 1 stitch.', sk(0)), st('Dc into the stitch after it.', dc(1, 0)), st('Dc into the next stitch along.', dc(2, 1)), st('Sc straight above the base of that last dc.', sc(2))] },
  decA: { n: 2, s: [st('Sc in the next stitch.', sc(0)), st('Start a dc straight below that sc. Stop with 2 loops on the hook.', dc(0, 1)), st('Start a dc in the next stitch along. Stop with 3 loops on the hook.', dc(1, 1)), st('Yarn over and pull through all 3 loops. Both dc now share one top.')] },
  decB: { n: 2, s: [st('Start a dc in the next stitch. Stop with 2 loops on the hook.', dc(0, 0)), st('Start a dc in the stitch after it. Stop with 3 loops on the hook.', dc(1, 0)), st('Yarn over and pull through all 3 loops. Both dc now share one top.'), st('Sc straight above the base of the second dc.', sc(1))] },
  decC: { n: 3, s: [st('Sc in the next stitch.', sc(0)), st('Start a dc straight below that sc. Stop with 2 loops on the hook.', dc(0, 1)), st('Skip 1 stitch. Start a dc in the one after it. Stop with 3 loops on the hook.', sk(1), dc(2, 1)), st('Yarn over and pull through all 3 loops.'), st('Sc straight above the base of the second dc.', sc(2))] },
  dec3: { n: 3, s: [st('Sc in the next stitch.', sc(0)), st('Start a dc straight below that sc. Stop with 2 loops on the hook.', dc(0, 1)), st('Start a dc in the next stitch along. Stop with 3 loops on the hook.', dc(1, 1)), st('Start a dc in the next stitch along. Stop with 4 loops on the hook.', dc(2, 1)), st('Yarn over and pull through all 4 loops. All 3 dc share one top.'), st('Sc straight above the base of the last dc.', sc(2))] },
  tri: { n: 3, s: [st('Skip 1 stitch.', sk(0)), st('Dc into the stitch after it.', dc(1, 0)), st('Sc straight above the base of that dc.', sc(1)), st('Dc into the same base again, so the two dc make a V around the sc.', dc(1, 2)), st('Skip 1 stitch, then carry on.', sk(2))] }
};
const shift = (f, by) => f.s.map(s => ({ t: s.t, add: s.add.map(e => e.k === 'dc' ? dc(e.b + by, e.t + by) : { k: e.k, c: e.c + by }) }));
const join = (x, y, tx, ty) => ({ n: F[x].n + F[y].n, s: [{ t: tx, add: F[x].s.flatMap(s => s.add) }, { t: ty, add: shift(F[y], F[x].n).flatMap(s => s.add) }] });
const all = f => f.s.flatMap(s => s.add);

// ---- the bank. sym = chart squares left to right, bottom row last. r / l = right- and left-handed directions.
const G = { many: 'Dc in the same stitch', diag: 'Diagonals', dec: 'Decreases', tri: 'Triangles', combo: 'Combos', stack: 'Stacked and hidden', tex: 'Texture' };
const L = [
  { id: 'two-dc-skip-before', name: '2 dc, skip before', g: 'many', sym: [['2', '/']], r: F.skip1_2, l: F.two_skip1, sum: 'A 2 means 2 dc in one stitch. The slash beside it is the stitch you skip to make room.', back: 2, pg: 106 },
  { id: 'two-dc-skip-after', name: '2 dc, skip after', g: 'many', sym: [['\\', '2']], r: F.two_skip1, l: F.skip1_2, sum: 'The same 2 dc in one stitch, with the skip on the other side.', back: 2, pg: 107 },
  { id: 'three-dc-skip-both', name: '3 dc, skip before and after', g: 'many', sym: [['\\', '3', '/']], r: F.skip_3_skip, l: F.skip_3_skip, sum: 'A 3 means 3 dc in one stitch. Here you skip one on each side of it.', back: 3, pg: 108 },
  { id: 'three-dc-skip-two-after', name: '3 dc, skip 2 after', g: 'many', sym: [['\\', '\\', '3']], r: F.three_skip2, l: F.skip2_3, sum: '3 dc in one stitch, with both skips on the same side.', back: 3, pg: 109 },
  { id: 'three-dc-skip-two-before', name: '3 dc, skip 2 before', g: 'many', sym: [['3', '/', '/']], r: F.skip2_3, l: F.three_skip2, sum: '3 dc in one stitch, with both skips on the other side.', back: 3, pg: 110 },
  { id: 'diagonal-up', name: 'Diagonal up', g: 'diag', sym: [['DU', '']], r: F.diagA, l: F.diagB, sum: 'One slanted dc plus one sc. The short tick is the sc and the long line is the dc.', back: 1, pg: 110 },
  { id: 'diagonal-down', name: 'Diagonal down', g: 'diag', sym: [['DD', '']], r: F.diagB, l: F.diagA, sum: 'The mirror image of diagonal up.', back: 1, pg: 111 },
  { id: 'double-diagonal-up', name: 'Double diagonal up', g: 'diag', sym: [['\\', 'x', 'TR']], r: F.ddiagA, l: F.ddiagB, sum: 'A longer slant: a diagonal with one extra dc in the middle.', back: 1, pg: 112, fix: 'The book\'s second photo caption says to add a sc here. Its chart symbol, its left-handed steps and the stitch count all need a dc, so this uses a dc.' },
  { id: 'double-diagonal-down', name: 'Double diagonal down', g: 'diag', sym: [['TL', 'x', '/']], r: F.ddiagB, l: F.ddiagA, sum: 'The mirror image of double diagonal up.', back: 1, pg: 113 },
  { id: 'dc-dec-start-sc', name: 'Dc decrease, starting with sc', g: 'dec', sym: [['D', 'D-']], r: F.decA, l: F.decB, sum: 'Two dc joined at the top. A D with a line over it also gets a sc above it.', pg: 114, fix: 'The book\'s left-handed note ends with an extra skip. The chart only has room for the decrease and the sc, so there\'s no skip here.' },
  { id: 'dc-dec-end-sc', name: 'Dc decrease, ending with sc', g: 'dec', sym: [['D-', 'D']], r: F.decB, l: F.decA, sum: 'The same two joined dc, with the sc on the other side.', pg: 115 },
  { id: 'dc-dec-centered', name: 'Dc decrease, centered', g: 'dec', sym: [['D-', '\\', 'D-']], r: F.decC, l: F.decC, sum: 'Two dc that meet over a skipped stitch, with a sc on each side.', pg: 116 },
  { id: 'dc-dec-3-together', name: 'Dc decrease, 3 together', g: 'dec', sym: [['D-', 'D', 'D-']], r: F.dec3, l: F.dec3, sum: 'Three dc joined at the top, with a sc on each side.', pg: 117 },
  { id: 'triangle', name: 'Triangle', g: 'tri', sym: [['\\', 'V', '/']], r: F.tri, l: F.tri, sum: 'Two dc from one base with a sc sitting between them.', pg: 118 },
  { id: 'back-to-back-diagonals', name: 'Back-to-back diagonals', g: 'combo', sym: [['DD', '', 'DU', '']], r: join('diagA', 'diagB', 'Work a full diagonal: sc, dc straight below it, skip 1.', 'Go straight into the opposite diagonal: skip 1, dc, sc above it. That makes 2 skipped stitches in a row.'), sum: 'A diagonal up that runs right into a diagonal down.', pg: 119 },
  { id: 'back-to-back-decrease', name: 'Back-to-back dc decreases', g: 'combo', sym: [['D-', 'D', 'D', 'D-']], r: join('decA', 'decB', 'First decrease, starting with the sc: sc, then 2 dc joined together.', 'Second decrease, ending with the sc: 2 dc joined together, then sc.'), sum: 'Four Ds in a row are two separate decreases, not 4 dc together. The sc are on the outside.', pg: 119 },
  { id: 'decreases-sc-together', name: 'Dc decreases with sc side by side', g: 'combo', sym: [['D', 'D-', 'D-', 'D']], r: join('decB', 'decA', 'First decrease, ending with the sc: 2 dc joined together, then sc.', 'Second decrease, starting with the sc: sc, then 2 dc joined together. The 2 sc sit next to each other.'), sum: 'Also two separate decreases. This time the sc are in the middle.', pg: 119 },
  { id: 'dc-over-diagonal', name: 'Dc over a diagonal', g: 'stack', sym: [['x', ''], ['DD', '']], hid: [1, 0], below: [F.diagB, F.diagA], over: [{ n: 2, s: [st('Dc into that hidden sc.', dc(1, 1))] }, { n: 2, s: [st('Dc into that hidden sc.', dc(0, 0))] }], cover: 'diagonal', sum: 'A dc charted on top of a diagonal goes into a sc the diagonal is covering.', pg: 120 },
  { id: 'diagonal-over-diagonal', name: 'Diagonal over a diagonal', g: 'stack', sym: [['DD', ''], ['DD', '']], hid: [1, 0], below: [F.diagB, F.diagA], over: [F.diagB, F.diagA], cover: 'diagonal', sum: 'Two diagonals stacked. The second one starts from the hidden stitch under the first.', pg: 120 },
  { id: 'dc-over-triangle', name: 'Dc over a triangle', g: 'stack', sym: [['', 'x', ''], ['\\', 'V', '/']], hid: [1, 1], below: [F.tri, F.tri], over: [{ n: 3, s: [st('Dc into that hidden center stitch.', dc(1, 1))] }, { n: 3, s: [st('Dc into that hidden center stitch.', dc(1, 1))] }], cover: 'triangle', sum: 'The dc goes into the stitch hidden behind the middle of the triangle.', pg: 121 },
  { id: 'two-dc-over-decrease', name: '2 dc over a decrease', g: 'stack', sym: [['\\', '2'], ['D', 'D-']], hid: [0, 1], below: [F.decA, F.decB], over: [F.two_skip1, F.skip1_2], cover: 'decrease', sum: 'Both dc go into the stitch hidden under the sc of the decrease. The skip lands on top of the decrease.', pg: 121 },
  { id: 'three-dc-over-decrease', name: '3 dc over a decrease', g: 'stack', sym: [['3', '/', '/'], ['D-', 'D', 'x']], hid: [2, 0], below: [{ n: 3, s: [st('', dc(0, 0))].concat(shift(F.decB, 1)) }, { n: 3, s: F.decA.s.concat([st('', dc(2, 2))]) }], over: [F.skip2_3, F.three_skip2], cover: 'decrease', sum: 'All 3 dc go into the stitch hidden under the sc of the decrease, with 2 stitches skipped.', pg: 122 },
  { id: 'bobble', name: 'Bobble', g: 'tex', bob: true, sum: 'Four dc gathered into one stitch so it puffs out. Worked in the top row, back loops only.', pg: 122 }
];

// ---- chart symbol
function symbol(sym, s = 34) {
  if (!sym) return `<svg viewBox="0 0 ${s + 4} ${s + 4}" width="${s + 4}" height="${s + 4}" aria-hidden="true"><ellipse cx="${s / 2 + 2}" cy="${s / 2 + 2}" rx="${s * .36}" ry="${s * .42}" fill="none" stroke="#2a2230" stroke-width="2"/></svg>`;
  const H = sym.length, W = Math.max(...sym.map(r => r.length)); let b = '';
  sym.forEach((r, i) => r.forEach((t, j) => { b += `<rect x="${2 + j * s}" y="${2 + i * s}" width="${s}" height="${s}" fill="#fff" stroke="#b9afbd"/>`; }));
  const ln = (...p) => `<polyline points="${p.map(q => q.join(',')).join(' ')}" fill="none" stroke="#2a2230" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`;
  sym.forEach((r, i) => r.forEach((t, j) => {
    const x = 2 + j * s, y = 2 + i * s, X = f => x + s * f, Y = f => y + s * f;
    const tx = c => `<text x="${X(.5)}" y="${Y(.5) + s * .2}" font-size="${s * .58}" text-anchor="middle" fill="#2a2230">${c}</text>`;
    if (t === '/') b += ln([X(.68), Y(.2)], [X(.32), Y(.8)]);
    else if (t === '\\') b += ln([X(.32), Y(.2)], [X(.68), Y(.8)]);
    else if (t === 'x') b += ln([X(.3), Y(.25)], [X(.7), Y(.75)]) + ln([X(.7), Y(.25)], [X(.3), Y(.75)]);
    else if (t === 'D') b += tx('D');
    else if (t === 'D-') b += tx('D') + ln([X(.32), Y(.16)], [X(.68), Y(.16)]);
    else if (t === 'V') b += ln([X(.25), Y(.28)], [X(.75), Y(.28)], [X(.5), Y(.76)], [X(.25), Y(.28)]);
    else if (t === 'DU') b += ln([X(.04), Y(.08)], [X(1.5), Y(.82)], [X(1.5), Y(.25)]);
    else if (t === 'DD') b += ln([X(1.96), Y(.08)], [X(.5), Y(.82)], [X(.5), Y(.25)]);
    else if (t === 'TR') b += ln([X(.08), Y(.42)], [X(.6), Y(.76)], [X(.6), Y(.22)]);
    else if (t === 'TL') b += ln([X(.92), Y(.42)], [X(.4), Y(.76)], [X(.4), Y(.22)]);
    else if (t) b += tx(String(t).replace(/[&<>"]/g, ''));
  }));
  b += `<rect x="2" y="2" width="${W * s}" height="${H * s}" fill="none" stroke="#2a2230" stroke-width="3"/>`;
  return `<svg viewBox="0 0 ${W * s + 4} ${H * s + 4}" width="${W * s + 4}" height="${H * s + 4}" role="img" aria-label="Chart symbol">${b}</svg>`;
}

// ---- step pictures
const txt = (x, y, s, o = {}) => `<text x="${x}" y="${y}" fill="${o.c || INK}" font-size="${o.fs || 12}" text-anchor="${o.a || 'middle'}" font-weight="${o.b ? 600 : 400}">${s}</text>`;
const CW = 40, RH = 34;
// layers: [{color, els, hot}], drawn bottom to top; each layer reaches from its own-color row two below up to its own row
function picture(n, layers, lh, ring) {
  const cols = n + 2, W = cols * CW, x0 = (340 - W) / 2, rows = layers.length + 2, y0 = 30;
  const Y = r => y0 + (rows - 1 - r) * RH, X = c => lh ? x0 + (c + 1) * CW : x0 + (cols - 2 - c) * CW, mid = c => X(c) + CW / 2;
  const cell = (c, r, col, hot) => `<rect x="${X(c) + 2}" y="${Y(r) + 4}" width="${CW - 4}" height="${RH - 8}" rx="8" fill="${col}" stroke="${hot ? HI : 'rgba(0,0,0,.35)'}" stroke-width="${hot ? 3 : 1}"/><path d="M${mid(c) - 10} ${Y(r) + 10}L${mid(c)} ${Y(r) + RH - 11}L${mid(c) + 10} ${Y(r) + 10}" fill="none" stroke="${col === A ? 'rgba(0,0,0,.28)' : 'rgba(255,255,255,.4)'}" stroke-width="1.6"/>`;
  let b = '';
  for (let r = 0; r < 2; r++) for (let c = -1; c <= n; c++) b += cell(c, r, r % 2 ? A : B);
  layers.forEach((L, i) => {
    const r = i + 2, col = r % 2 ? A : B, edge = col === A ? 'rgba(0,0,0,.45)' : 'rgba(0,0,0,.55)';
    b += cell(-1, r, col); if (L.done) b += cell(n, r, col);
    const draw = (e, hot) => {
      if (e.k === 'sc') b += cell(e.c, r, col, hot);
      if (e.k === 'sk' && hot) b += `<rect x="${X(e.c) + 3}" y="${Y(r - 1) + 5}" width="${CW - 6}" height="${RH - 10}" rx="8" fill="rgba(255,255,255,.75)" stroke="${HI}" stroke-width="2.5" stroke-dasharray="5 4"/>${txt(mid(e.c), Y(r - 1) + RH / 2 + 4, 'skip', { c: '#8f3314', fs: 12, b: 1 })}`;
      if (e.k === 'dc') {
        const same = L.els.filter(q => q.k === 'dc' && q.b === e.b).length, dir = lh ? 1 : -1;
        const bx = mid(e.b) + (same > 1 ? (e.t - e.b) * 4 * dir : 0), by = Y(r - 2) + 9, x2 = mid(e.t), y2 = Y(r) + 12;
        b += `<line x1="${bx}" y1="${by}" x2="${x2}" y2="${y2}" stroke="${hot ? HI : edge}" stroke-width="${hot ? 18 : 15}" stroke-linecap="round"/><line x1="${bx}" y1="${by}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width="12" stroke-linecap="round"/>`;
        const ux = (x2 - bx), uy = (y2 - by), q = Math.hypot(ux, uy), px = -uy / q * 5, py = ux / q * 5, cx = bx + ux * .5, cy = by + uy * .5;
        b += `<line x1="${cx - px}" y1="${cy - py - 2}" x2="${cx + px}" y2="${cy + py + 2}" stroke="${col === A ? 'rgba(0,0,0,.35)' : 'rgba(255,255,255,.55)'}" stroke-width="2"/>`;
      }
    };
    const hot = L.hot || [];
    L.els.filter(e => !hot.includes(e)).forEach(e => draw(e, false)); L.els.filter(e => hot.includes(e)).forEach(e => draw(e, true));
  });
  if (ring != null) b += `<ellipse cx="${mid(ring)}" cy="${Y(1) + RH / 2}" rx="${CW / 2 + 2}" ry="${RH / 2 + 1}" fill="none" stroke="${HI}" stroke-width="3.5"/>`;
  const ax = lh ? [x0 + 6, x0 + 66] : [x0 + W - 6, x0 + W - 66], h = lh ? -7 : 7;
  b += `<path d="M${ax[0]} 14H${ax[1]}m${h} -5l${-h} 5l${h} 5" fill="none" stroke="${HI}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>${txt(lh ? ax[1] + 8 : ax[1] - 8, 18, 'work this way', { c: MUT, a: lh ? 'start' : 'end' })}`;
  return `<svg viewBox="0 0 340 ${y0 + rows * RH + 6}" role="img" xmlns="http://www.w3.org/2000/svg" style="font:12px Outfit,system-ui,sans-serif">${b}</svg>`;
}
function bobPic(stage, lh) {
  const n = 5, x0 = 70, y = 110, f = c => lh ? x0 + c * 40 : x0 + (n - 1 - c) * 40; let b = '';
  for (let c = 0; c < n; c++) b += `<rect x="${f(c) + 2}" y="${y}" width="36" height="26" rx="8" fill="${B}" stroke="rgba(0,0,0,.35)"/>`;
  for (let c = 0; c < (stage === 3 ? n : 2); c++) if (c !== 2) b += `<rect x="${f(c) + 2}" y="${y - 32}" width="36" height="26" rx="8" fill="${A}" stroke="rgba(0,0,0,.35)"/>`;
  const m = f(2) + 20;
  if (stage < 2) {
    for (let i = 0; i < 4; i++) { const o = (i - 1.5) * 9; b += `<path d="M${m} ${y + 8}Q${m + o * 2.4} ${y - 18} ${m + o * (stage ? .3 : 1)} ${y - 44}" fill="none" stroke="rgba(0,0,0,.45)" stroke-width="10" stroke-linecap="round"/><path d="M${m} ${y + 8}Q${m + o * 2.4} ${y - 18} ${m + o * (stage ? .3 : 1)} ${y - 44}" fill="none" stroke="${A}" stroke-width="7.5" stroke-linecap="round"/>`; }
    if (!stage) b += `<line x1="${m - 46}" y1="${y - 52}" x2="${m + 60}" y2="${y - 52}" stroke="#b8923a" stroke-width="7" stroke-linecap="round"/>` + [-22, -11, 0, 11, 22].map(o => `<ellipse cx="${m + o}" cy="${y - 52}" rx="4" ry="9" fill="none" stroke="${HI}" stroke-width="3"/>`).join('') + txt(170, 24, '5 loops on the hook', { b: 1 });
    else b += `<ellipse cx="${m}" cy="${y - 50}" rx="13" ry="6" fill="${A}" stroke="${HI}" stroke-width="3"/>` + txt(170, 24, 'ch 1 closes the top', { b: 1 });
  } else {
    b += `<ellipse cx="${m}" cy="${y - 16}" rx="24" ry="25" fill="${A}" stroke="${stage === 2 ? HI : 'rgba(0,0,0,.45)'}" stroke-width="${stage === 2 ? 3 : 1.2}"/>` + [-10, 0, 10].map(o => `<path d="M${m + o} ${y - 34}q${o * .5} 18 0 36" fill="none" stroke="rgba(0,0,0,.28)" stroke-width="2"/>`).join('');
    if (stage === 2) b += txt(170, 24, 'push it toward you', { b: 1 });
    else b += `<ellipse cx="${m}" cy="${y - 46}" rx="13" ry="6" fill="#fff" stroke="${HI}" stroke-width="3" stroke-dasharray="4 3"/>` + txt(170, 24, 'next row: skip the ch 1', { b: 1 }) + `<path d="M${m} 32V50m-5 -6l5 6l5 -6" fill="none" stroke="${HI}" stroke-width="2.5" stroke-linecap="round"/>`;
  }
  return `<svg viewBox="0 0 340 150" role="img" xmlns="http://www.w3.org/2000/svg" style="font:12px Outfit,system-ui,sans-serif">${b}</svg>`;
}

// steps(stitch, leftHanded) -> [{t, svg}]
function steps(s, lh) {
  if (s.bob) return ['Work 4 unfinished dc into the same stitch. For each one: yarn over, insert the hook, pull up a loop, yarn over, pull through 2. You end with 5 loops on the hook.', 'Yarn over, pull through all 5 loops, then ch 1 to close it.', 'Bobbles puff out toward the back. Push each one through to the front as you go.', 'On the next row, skip the ch 1 on top of each bobble (its second stitch) so your count stays the same.'].map((t, i) => ({ t, svg: bobPic(i, lh) }));
  if (s.below) {
    const h = lh ? 1 : 0, below = { els: all(s.below[h]), done: true }, f = s.over[h], out = [];
    out.push({ t: `Push the ${s.cover} aside to find the stitch it's covering (circled).`, svg: picture(f.n, [below], lh, s.hid[h]) });
    const els = []; f.s.forEach((q, i) => { els.push(...q.add); out.push({ t: q.t.replace(/into the (next|third) stitch|into the stitch after it|into the stitch straight below that sc/, 'into the hidden stitch'), svg: picture(f.n, [below, { els: els.slice(), hot: q.add, done: i === f.s.length - 1 }], lh) }); });
    return out;
  }
  const f = lh && s.l ? s.l : s.r, els = [];
  return f.s.map((q, i) => { els.push(...q.add); return { t: q.t, svg: picture(f.n, [{ els: els.slice(), hot: q.add.length ? q.add : els.filter(e => e.k === 'dc'), done: i === f.s.length - 1 }], lh) }; });
}
window.StitchBank = { list: L, groups: G, symbol, steps };
})();
