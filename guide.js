// Crochet Hub how-to pictures: step-by-step SVG drawings for each How-to section.
// window.GuideViz[id] = [{t: caption, svg: '<svg…>'}]. Colors work in light and dark mode.
(function () {
const A = '#efe4cf', B = '#7b3f6e', HI = '#e2643c', LN = 'var(--ln)', INK = 'currentColor', MUT = 'var(--mut)';
const svg = (w, h, body) => `<svg viewBox="0 0 ${w} ${h}" role="img" xmlns="http://www.w3.org/2000/svg" style="font:13px Outfit,system-ui,sans-serif">${body}</svg>`;
const txt = (x, y, s, o = {}) => `<text x="${x}" y="${y}" fill="${o.c || INK}" font-size="${o.fs || 13}" text-anchor="${o.a || 'middle'}" font-weight="${o.b ? 600 : 400}">${s}</text>`;
const badge = (x, y, n) => `<circle cx="${x}" cy="${y}" r="10" fill="${HI}"/>${txt(x, y + 4.5, n, { c: '#fff', fs: 12, b: 1 })}`;
const arrow = (x1, y1, x2, y2, c = HI) => { const a = Math.atan2(y2 - y1, x2 - x1), h = 8; return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="2.5" stroke-linecap="round"/><path d="M${x2} ${y2} L${x2 - h * Math.cos(a - .45)} ${y2 - h * Math.sin(a - .45)} L${x2 - h * Math.cos(a + .45)} ${y2 - h * Math.sin(a + .45)}Z" fill="${c}"/>`; };
const ring = (x, y, w, h, c = HI) => `<rect x="${x - 3}" y="${y - 3}" width="${w + 6}" height="${h + 6}" rx="7" fill="none" stroke="${c}" stroke-width="3"/>`;

// ---- fabric: rows bottom-up, each a string: s=sc, d=dc (drops in front of the row below), c=ch (sk), space=not made yet
// colors: array of hex per row. Returns svg body; x0,y0 = top-left; cw,ch cell size
function fabric(rows, colors, o = {}) {
  const cw = o.cw || 26, rh = o.rh || 20, x0 = o.x || 20, H = rows.length, W = rows[0].length;
  const y0 = (o.y || 10), Y = k => y0 + (H - 1 - k) * rh;
  let back = '', front = '';
  rows.forEach((r, k) => [...r].forEach((t, j) => {
    const x = x0 + j * cw, y = Y(k), col = colors[k];
    if (t === 's') back += `<rect x="${x + 1.5}" y="${y + 2}" width="${cw - 3}" height="${rh - 4}" rx="5" fill="${col}" stroke="rgba(0,0,0,.35)"/><path d="M${x + 6} ${y + 6} L${x + cw / 2} ${y + rh - 6} L${x + cw - 6} ${y + 6}" fill="none" stroke="rgba(0,0,0,.28)" stroke-width="1.5"/>`;
    if (t === 'c') back += `<path d="M${x} ${y + 5} q${cw / 4} -5 ${cw / 2} 0 t${cw / 2} 0" fill="none" stroke="${col}" stroke-width="4" stroke-linecap="round"/><path d="M${x} ${y + 5} q${cw / 4} -5 ${cw / 2} 0 t${cw / 2} 0" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="1"/>`;
    if (t === 'd') front += `<rect x="${x + 3}" y="${y + 2}" width="${cw - 6}" height="${rh * 2 - 4}" rx="5" fill="${col}" stroke="rgba(0,0,0,.45)" stroke-width="1.2"/><line x1="${x + 6}" y1="${y + rh}" x2="${x + cw - 6}" y2="${y + rh - 4}" stroke="rgba(0,0,0,.35)" stroke-width="1.5"/>`;
  }));
  let marks = '';
  (o.hl || []).forEach(([k, j, n, tall]) => { marks += ring(x0 + j * cw + 1, Y(k) + 1, cw * (n || 1) - 2, (tall ? rh * 2 : rh) - 2); });
  let lbl = '';
  if (o.nums !== false) rows.forEach((r, k) => { lbl += txt(x0 - 9, Y(k) + rh / 2 + 4, k + 1, { fs: 11, c: MUT, a: 'end' }); });
  return back + front + marks + lbl;
}
// little chart: cells bottom-up; v: 0 bg,1 motif; marks map 'x' dc, 'o' ring, '.' dot
function chart(cells, marks, o = {}) {
  const s = o.s || 22, x0 = o.x || 30, y0 = o.y || 10, H = cells.length;
  let b = '';
  cells.forEach((r, k) => [...r].forEach((v, j) => {
    const x = x0 + j * s, y = y0 + (H - 1 - k) * s;
    b += `<rect x="${x}" y="${y}" width="${s}" height="${s}" fill="${v === '1' ? B : A}" stroke="rgba(0,0,0,.25)"/>`;
    const m = marks[k] && marks[k][j], mc = v === '1' ? '#fff' : '#2a2230';
    if (m === 'x') b += `<path d="M${x + 6} ${y + 6}L${x + s - 6} ${y + s - 6}M${x + s - 6} ${y + 6}L${x + 6} ${y + s - 6}" stroke="${mc}" stroke-width="2"/>`;
    if (m === '.') b += `<circle cx="${x + s / 2}" cy="${y + s / 2}" r="2" fill="${mc}"/>`;
    if (m === 'o') b += `<circle cx="${x + s / 2}" cy="${y + s / 2}" r="5" fill="none" stroke="${mc}" stroke-width="1.8"/>`;
  }));
  if (o.nums !== false) cells.forEach((r, k) => { b += txt(x0 - 8, y0 + (H - 1 - k) * s + s / 2 + 4, k + 1, { fs: 11, c: MUT, a: 'end' }); });
  return b;
}
// phone-screen frame
const phone = (x, y, w, h, inner) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="16" fill="var(--paper)" stroke="${LN}" stroke-width="2"/><rect x="${x}" y="${y}" width="${w}" height="30" rx="16" fill="#2a2230"/><rect x="${x}" y="${y + 16}" width="${w}" height="14" fill="#2a2230"/>${txt(x + 12, y + 20, 'Crochet Hub', { c: '#fff', a: 'start', fs: 12, b: 1 })}${inner}`;
const box = (x, y, w, h, fill = 'var(--bg)', r = 8) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${LN}"/>`;
const pill = (x, y, w, s, on) => `<rect x="${x}" y="${y}" width="${w}" height="22" rx="11" fill="${on ? '#2a2230' : 'var(--paper)'}" stroke="${LN}"/>${txt(x + w / 2, y + 15, s, { fs: 11, c: on ? '#fff' : INK })}`;
const thumbGrid = (x, y, w, h) => { let b = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="var(--acc2)"/>`; const g = ['0110110', '1001001', '1001001', '0110110']; g.forEach((r, i) => [...r].forEach((v, j) => { if (v === '1') b += `<rect x="${x + w / 2 - 35 + j * 10}" y="${y + h / 2 - 20 + i * 10}" width="10" height="10" fill="${B}"/>`; })); return b; };

const V = {};

// ---------- Start here
V.start = [
  { t: 'Open the Library and tap a pattern\'s picture.', svg: svg(340, 230, phone(70, 8, 200, 214, `${txt(84, 58, 'Library', { a: 'start', b: 1 })}${box(84, 68, 82, 92, 'var(--paper)')}${thumbGrid(85, 69, 80, 56)}${txt(90, 142, 'READER', { a: 'start', fs: 11, b: 1 })}${box(174, 68, 82, 92, 'var(--paper)')}${thumbGrid(175, 69, 80, 56)}${txt(180, 142, 'Browns', { a: 'start', fs: 11, b: 1 })}${ring(85, 69, 80, 56)}${badge(70, 98, 1)}`)) },
  { t: 'Pick a technique at the top. Each one keeps its own place.', svg: svg(340, 230, phone(70, 8, 200, 214, `${txt(84, 58, 'READER', { a: 'start', b: 1 })}${pill(82, 70, 50, 'Overlay', 1)}${pill(136, 70, 40, 'Inset')}${pill(180, 70, 76, 'Interlocking')}${pill(82, 98, 64, 'Tapestry')}${ring(82, 70, 50, 22)}${badge(70, 81, 2)}${txt(84, 145, 'Work · Chart · Size · Notes', { a: 'start', fs: 11, c: MUT })}`)) },
  { t: 'Use the Work tab while you crochet: tap each step, then Row done.', svg: svg(340, 230, phone(70, 8, 200, 214, `${txt(84, 66, 'Row 3', { a: 'start', fs: 22, b: 1 })}${box(84, 78, 172, 22, A)}${txt(92, 93, 'Dark pink (A)', { a: 'start', fs: 11 })}${box(84, 108, 60, 24)}${txt(114, 124, 'dc 2', { fs: 11 })}${box(150, 108, 60, 24)}${txt(180, 124, 'sc 2', { fs: 11 })}${ring(84, 108, 60, 24)}${badge(72, 120, 3)}${box(84, 190, 50, 22, 'var(--paper)')}${txt(109, 205, 'Prev', { fs: 11 })}${box(186, 190, 70, 22, '#7b3f6e')}${txt(221, 205, 'Row done', { fs: 11, c: '#fff' })}`)) }
];

// ---------- Library
V.library = [
  { t: 'Each pattern card: tap the picture to open it, tap the name to rename it.', svg: svg(340, 200, `${box(90, 10, 160, 176, 'var(--paper)', 12)}${thumbGrid(91, 11, 158, 96)}${txt(102, 130, 'READER mosaic', { a: 'start', b: 1 })}${ring(98, 116, 110, 20)}${badge(84, 126, 1)}${txt(102, 150, 'Overlay · 3 of 11 rows', { a: 'start', fs: 11, c: MUT })}<rect x="102" y="162" width="136" height="6" rx="3" fill="${LN}"/><rect x="102" y="162" width="38" height="6" rx="3" fill="${B}"/>${badge(250, 165, 4)}<circle cx="206" cy="28" r="12" fill="var(--paper)" stroke="${LN}"/>${txt(206, 33, '⋮⋮', { fs: 12, c: MUT })}<circle cx="234" cy="28" r="12" fill="var(--paper)" stroke="${LN}"/>${txt(234, 33, '×', { fs: 15, c: MUT })}${badge(194, 50, 2)}${badge(250, 50, 3)}`) },
  { t: '1 rename · 2 drag the handle to reorder · 3 remove (Undo shows for a few seconds) · 4 rows done.', svg: svg(340, 120, `${[1, 2, 3, 4].map((n, i) => `${badge(30, 18 + i * 26, n)}${txt(48, 23 + i * 26, ['Tap the name, type, tap away to save', 'Hold ⋮⋮ and drag to a new spot', '× removes it; tap Undo to bring it back', 'Bar fills as you finish rows'][i], { a: 'start' })}`).join('')}`) }
];

// ---------- Work tab
V.work = [
  { t: '1 the row you\'re on (Row 1 is the bottom) · 2 the yarn to hold · 3 your next stitches, outlined in orange on the chart · 4 the next step has a purple outline; tap it when done · 5 Row done checks the whole row and moves on.', svg: svg(340, 290, `${box(20, 6, 300, 278, 'var(--paper)', 12)}${txt(36, 44, 'Row 5', { a: 'start', fs: 26, b: 1 })}${txt(122, 44, 'of 11', { a: 'start', c: MUT })}${badge(28, 20, 1)}<rect x="160" y="26" width="140" height="24" rx="12" fill="none" stroke="${LN}"/><circle cx="174" cy="38" r="7" fill="${A}" stroke="rgba(0,0,0,.3)"/>${txt(186, 43, 'Dark pink (A)', { a: 'start', fs: 12 })}${badge(306, 38, 2)}${chart(['0110110011', '1001001100', '0110110011'], {}, { x: 36, y: 62, s: 26, nums: false })}${ring(37 + 26 * 3, 89, 78, 24)}${badge(28, 100, 3)}${box(36, 150, 64, 30)}${txt(68, 170, '✓ dc 1')}<rect x="104" y="150" width="64" height="30" rx="8" fill="var(--bg)" stroke="#7b3f6e" stroke-width="2.5"/>${txt(136, 170, 'sc 2')}${box(172, 150, 64, 30)}${txt(204, 170, 'dc 2')}${badge(176, 194, 4)}${txt(36, 216, 'Steps checked: 1 of 9', { a: 'start', fs: 11, c: MUT })}${box(36, 236, 56, 34, 'var(--paper)')}${txt(64, 258, 'Prev')}${box(98, 236, 56, 34, 'var(--paper)')}${txt(126, 258, 'Next')}${box(214, 236, 92, 34, '#7b3f6e')}${txt(260, 258, 'Row done', { c: '#fff' })}${badge(310, 253, 5)}`) },
];

// ---------- Overlay mosaic
const RA = [A, B, A, B, A];
V.overlay = [
  { t: 'Look at the top of a stitch: it has two loops. The front loop is nearest you; the back loop is farther away.', svg: svg(340, 170, `<path d="M70 110 Q170 30 270 110" fill="none" stroke="${B}" stroke-width="16" stroke-linecap="round"/><path d="M70 130 Q170 60 270 130" fill="none" stroke="#a5679a" stroke-width="16" stroke-linecap="round"/>${txt(170, 24, 'Back loop', { b: 1 })}${arrow(170, 30, 170, 62)}${txt(170, 162, 'Front loop (closest to you)', { b: 1 })}${arrow(170, 148, 170, 112)}`) },
  { t: '"sc" = single crochet in the back loop only. Every plain stitch is worked this way.', svg: svg(340, 150, `${fabric(['ssssssssss', 'ssss      '], [A, B], { x: 40, y: 50, cw: 26, rh: 26 })}${ring(41 + 26 * 3, 51, 24, 24)}${arrow(160, 30, 133, 58)}${txt(200, 26, 'back loop only', { b: 1 })}${txt(170, 140, 'Row 2 (B): sc in the back loop of row 1', { c: MUT, fs: 12 })}`) },
  { t: '"dc" = double crochet in the front loop of the stitch 2 rows below. It drops in front of the row below and covers it. Skip the stitch behind it.', svg: svg(340, 170, `${fabric(['ssssssssss', 'ssssssssss', 'sssd  '], [A, B, A], { x: 40, y: 40, cw: 26, rh: 26 })}${ring(41 + 26 * 3, 41, 24, 50)}${txt(200, 26, 'dc drops over row 2', { b: 1 })}${arrow(196, 32, 150, 60)}${txt(170, 160, 'Row 3 (A): the dc covers row 2, so A shows there', { c: MUT, fs: 12 })}`) },
  { t: 'On the chart, an X is a dc. A dot is a plain sc. The X square and the square under it come out in that row\'s color.', svg: svg(340, 170, `${chart(['00000', '10101', '00000'], { 2: [0, 'x', '.', 'x', 0] }, { x: 40, y: 30, s: 30 })}${txt(115, 145, 'Chart', { b: 1 })}${arrow(200, 75, 226, 75)}${fabric(['sssss', 'sssss', 'sdsds'], [A, B, A], { x: 240, y: 30, cw: 18, rh: 30, nums: false })}${txt(285, 145, 'Fabric', { b: 1 })}`) },
  { t: 'Work every row from the right side, one color per row. Join at the start, fasten off at the end, and never switch colors mid-row.', svg: svg(340, 170, `${fabric(['ssssssssss', 'ssssssssss', 'ssssssssss', 'ssssssssss'], [A, B, A, B], { x: 60, y: 20, cw: 22, rh: 26 })}${[0, 1, 2, 3].map(k => arrow(268, 33 + (3 - k) * 26, 70, 33 + (3 - k) * 26, 'rgba(226,100,60,.55)')).join('')}${[0, 1, 2, 3].map(k => `<path d="M46 ${33 + k * 26} l-14 6" stroke="${k % 2 ? A : B}" stroke-width="3" stroke-linecap="round"/><path d="M282 ${33 + k * 26} l14 6" stroke="${k % 2 ? A : B}" stroke-width="3" stroke-linecap="round"/>`).join('')}${txt(170, 150, 'Right to left every row · tails at both ends', { c: MUT, fs: 12 })}`) }
];

// ---------- Inset mosaic
V.inset = [
  { t: 'Plain sc in inset mosaic go through both loops. "ch n, sk n": chain that many and skip that many stitches. The chain floats over the gap.', svg: svg(340, 150, `${fabric(['ssssssssss', 'ssssssssss', 'sssccsss  '], [A, B, A], { x: 40, y: 40, cw: 26, rh: 26 })}${ring(41 + 26 * 3, 41, 50, 24)}${txt(200, 26, 'ch 2, sk 2', { b: 1 })}${txt(170, 140, 'The skipped row 2 stitches stay open below the chain', { c: MUT, fs: 12 })}`) },
  { t: 'Next row in the other color: dc into those skipped stitches 2 rows below, in front of the chain. The gap fills in.', svg: svg(340, 150, `${fabric(['ssssssssss', 'ssssssssss', 'sssccsssss', 'ssssss    '], [A, B, A, B], { x: 40, y: 14, cw: 26, rh: 26 })}<rect x="${40 + 26 * 3 + 3}" y="${14 + 26 + 2}" width="20" height="48" rx="5" fill="${B}" stroke="rgba(0,0,0,.45)"/><rect x="${40 + 26 * 4 + 3}" y="${14 + 26 + 2}" width="20" height="48" rx="5" fill="${B}" stroke="rgba(0,0,0,.45)"/>${ring(41 + 26 * 3, 41, 50, 50)}${txt(170, 140, 'Row 4 (B): dc 2 into row 2, in front of the chain', { c: MUT, fs: 12 })}`) },
  { t: 'Chart rings mark ch-and-skip squares. The back is tidier than overlay but isn\'t the reversed picture.', svg: svg(340, 150, `${chart(['00000', '11111', '00000'], { 2: [0, 'o', 'o', 0, 0] }, { x: 90, y: 20, s: 30 })}${txt(260, 60, 'ring = ch, sk', { a: 'start', b: 1 })}${arrow(254, 56, 160, 36)}`) }
];

// ---------- Interlocking
const mesh = (x0, y0, n, m, col, s, off) => { let b = ''; for (let i = 0; i <= n; i++) b += `<line x1="${x0 + i * s}" y1="${y0}" x2="${x0 + i * s}" y2="${y0 + m * s}" stroke="${col}" stroke-width="6" stroke-linecap="round"/>`; for (let k = 0; k <= m; k++) b += `<line x1="${x0}" y1="${y0 + k * s}" x2="${x0 + n * s}" y2="${y0 + k * s}" stroke="${col}" stroke-width="${off ? 3 : 4}" stroke-linecap="round"/>`; return b; };
V.interlock = [
  { t: 'Each color is its own filet mesh: dc, ch 1 for every square.', svg: svg(340, 160, `${mesh(60, 20, 4, 3, '#b9a98e', 30)}${txt(120, 140, 'Mesh A', { b: 1 })}${mesh(200, 20, 4, 3, B, 30)}${txt(260, 140, 'Mesh B', { b: 1 })}`) },
  { t: 'The two meshes are woven through each other. Each chart square is one mesh square.', svg: svg(340, 160, `${mesh(100, 26, 4, 3, '#b9a98e', 30)}${mesh(115, 11, 4, 3, B, 30, 1)}${txt(170, 150, 'B mesh sits half a square up and over', { c: MUT, fs: 12 })}`) },
  { t: '"Front" = work that square in front of the other mesh, so its color shows. "Back" = work it behind.', svg: svg(340, 170, `<rect x="60" y="30" width="90" height="90" fill="#b9a98e" opacity=".45"/>${mesh(60, 30, 3, 3, '#b9a98e', 30)}<line x1="105" y1="20" x2="105" y2="130" stroke="${B}" stroke-width="7"/>${txt(105, 150, 'Front: B shows', { b: 1 })}${mesh(200, 30, 3, 3, '#b9a98e', 30)}<line x1="245" y1="20" x2="245" y2="130" stroke="${B}" stroke-width="7" opacity=".35" stroke-dasharray="6 5"/><line x1="200" y1="75" x2="290" y2="75" stroke="#b9a98e" stroke-width="5"/>${txt(245, 150, 'Back: B hides', { b: 1 })}`) },
  { t: 'The back shows the design mirrored with the colors swapped, so words read right only on the front.', svg: svg(340, 150, `${chart(['0110', '0010', '0010', '0110'], {}, { x: 60, y: 14, s: 26, nums: false })}${txt(112, 134, 'Front', { b: 1 })}${arrow(180, 66, 204, 66)}${chart(['0110', '0100', '0100', '0110'].map(r => [...r].map(c => c === '1' ? '0' : '1').join('')), {}, { x: 220, y: 14, s: 26, nums: false })}${txt(272, 134, 'Back', { b: 1 })}`) }
];

// ---------- Tapestry
V.tapestry = [
  { t: 'Lay the color you aren\'t using along the tops of the stitches and work your sc over it, so it hides inside.', svg: svg(340, 150, `${fabric(['ssssssssss', 'sssss     '], [A, A], { x: 40, y: 50, cw: 26, rh: 26, nums: false })}<path d="M40 56 H300" stroke="${B}" stroke-width="5" stroke-dasharray="${26 * 5} 0" opacity=".9"/>${txt(220, 40, 'carried yarn', { b: 1 })}${arrow(220, 44, 210, 54)}`) },
  { t: 'To change colors: on the last stitch before the change, finish the final yarn over with the new color.', svg: svg(340, 150, `${fabric(['ssssssssss', 'sssss     '], [A, A], { x: 40, y: 50, cw: 26, rh: 26, nums: false })}<rect x="${40 + 26 * 4 + 1.5}" y="52" width="23" height="22" rx="5" fill="${A}" stroke="${HI}" stroke-width="3"/>${arrow(230, 30, 160, 58, B)}${txt(250, 26, 'pull through with B', { b: 1 })}`) },
  { t: 'Steps list each color and how many sc. Rows go back and forth (turn each row) unless you turn that off.', svg: svg(340, 150, `${fabric(['sssssssss', 'sssssssss', 'sssssssss'], [A, A, A], { x: 70, y: 20, cw: 22, rh: 26 })}${[[0, 3, 3], [1, 2, 4], [2, 4, 2]].map(([k, j, n]) => `<rect x="${70 + j * 22 + 1.5}" y="${20 + (2 - k) * 26 + 2}" width="${n * 22 - 3}" height="22" rx="5" fill="${B}" opacity=".9"/>`).join('')}${arrow(290, 85, 80, 85, 'rgba(226,100,60,.6)')}${arrow(80, 59, 290, 59, 'rgba(226,100,60,.6)')}${arrow(290, 33, 80, 33, 'rgba(226,100,60,.6)')}`) }
];

// ---------- Reading the chart
V.chart = [
  { t: 'Row 1 is the bottom row. Read each row from right to left (left to right if you turn on Left-handed).', svg: svg(340, 190, `${chart(['0000000', '1101011', '0000000', '1111111', '0000000'], { 2: [0, 'x', '.', 'x', '.', 'x', 0], 4: [0, '.', 'x', '.', 'x', '.', 0] }, { x: 70, y: 14, s: 26 })}${arrow(270, 140, 270, 30)}${txt(296, 90, 'up', { fs: 12, c: MUT })}${arrow(240, 178, 80, 178)}${txt(160, 172, 'read this way', { fs: 12, c: MUT })}`) },
  { t: 'X = dc. Dot = plain sc in that row\'s color. Ring (inset only) = ch and skip.', svg: svg(340, 120, `${chart(['1'], { 0: ['x'] }, { x: 40, y: 20, s: 40, nums: false })}${txt(60, 90, 'dc', { b: 1 })}${chart(['0'], { 0: ['.'] }, { x: 150, y: 20, s: 40, nums: false })}${txt(170, 90, 'sc', { b: 1 })}${chart(['0'], { 0: ['o'] }, { x: 260, y: 20, s: 40, nums: false })}${txt(280, 90, 'ch, sk', { b: 1 })}`) },
  { t: 'A dot square can look like the other color: the next row\'s dc covers it. Stitch view colors each row with the yarn you\'re holding.', svg: svg(340, 150, `${chart(['00000', '10101', '00000'], { 2: [0, 'x', '.', 'x', 0], 1: [0, '.', '.', '.', 0] }, { x: 40, y: 20, s: 30 })}${txt(115, 135, 'Picture view', { b: 1 })}${chart(['00000', '11111', '00000'], {}, { x: 200, y: 20, s: 22, nums: false })}${txt(255, 135, 'Stitch view', { b: 1 })}`) }
];

// ---------- Sizes and gauge
V.sizing = [
  { t: 'Make a swatch a bit over 4 inches square in the technique you\'ll use.', svg: svg(340, 170, `${fabric(Array(6).fill('ssssssss'), [A, B, A, B, A, B], { x: 80, y: 10, cw: 22, rh: 22, nums: false })}<rect x="76" y="148" width="190" height="16" fill="#f2c94c" stroke="rgba(0,0,0,.3)"/>${[...Array(9)].map((_, i) => `<line x1="${80 + i * 22}" y1="148" x2="${80 + i * 22}" y2="${i % 2 ? 154 : 158}" stroke="#333"/>`).join('')}${txt(300, 160, '4 in', { b: 1 })}`) },
  { t: 'Count stitches and rows inside 4 inches, then type them in. The finished size updates.', svg: svg(340, 150, `${fabric(Array(5).fill('ssssssss'), [A, B, A, B, A], { x: 60, y: 10, cw: 22, rh: 22, nums: false })}${ring(60, 10, 176, 110)}${txt(280, 40, '8 sts', { b: 1, a: 'start' })}${txt(280, 70, '5 rows', { b: 1, a: 'start' })}${txt(170, 142, 'per 4 inches', { c: MUT, fs: 12 })}`) }
];

// ---------- Text to pattern
V.text = [
  { t: 'Letter height is in rows; spacing and margins are in stitches and rows.', svg: svg(340, 170, `${chart(['000000000000', '010100111000', '010100010000', '011100010000', '010100010000', '010100111000', '000000000000'], {}, { x: 60, y: 10, s: 18, nums: false })}<line x1="290" y1="28" x2="290" y2="118" stroke="${HI}" stroke-width="2.5"/>${txt(296, 78, '5 rows', { a: 'start', fs: 12, b: 1 })}<line x1="114" y1="150" x2="168" y2="150" stroke="${HI}" stroke-width="2.5"/>${txt(141, 166, 'spacing', { fs: 12, b: 1 })}`) }
];

// ---------- Chart images
V.image = [
  { t: 'Crop the screenshot to just the squares: no labels, numbers or toolbars.', svg: svg(340, 170, `${box(60, 10, 220, 150, 'var(--paper)')}${txt(80, 30, 'Pattern name · page 2', { a: 'start', fs: 11, c: MUT })}${chart(['0110110', '1001001', '1001001', '0110110'], {}, { x: 100, y: 46, s: 20, nums: false })}<rect x="96" y="42" width="148" height="88" fill="none" stroke="${HI}" stroke-width="3" stroke-dasharray="7 5"/>${txt(170, 150, 'crop to the dashed line', { fs: 12, b: 1 })}`) },
  { t: 'If the preview looks stretched or doubled, fix the squares across and down to match the chart.', svg: svg(340, 110, `${box(60, 20, 100, 34)}${txt(110, 42, 'Across: 7')}${box(180, 20, 100, 34)}${txt(230, 42, 'Down: 4')}${txt(170, 84, 'count the chart\'s squares if unsure', { fs: 12, c: MUT })}`) }
];

// ---------- Print
V.print = [
  { t: 'In Notes and print, tap Print tracker.', svg: svg(340, 200, phone(80, 6, 180, 188, `${txt(94, 60, 'Notes and print', { a: 'start', b: 1 })}${box(94, 140, 120, 30, '#7b3f6e')}${txt(154, 160, 'Print tracker', { c: '#fff' })}${ring(94, 140, 120, 30)}${badge(82, 155, 1)}`)) },
  { t: 'On iPhone: tap Share, then Print.', svg: svg(340, 200, phone(80, 6, 180, 188, `${box(90, 120, 160, 64, 'var(--bg)', 12)}${txt(120, 144, 'Copy', { fs: 11 })}${txt(170, 144, 'Print', { fs: 11, b: 1 })}${txt(220, 144, 'Save', { fs: 11 })}${ring(152, 130, 36, 22)}${badge(82, 140, 2)}`)) },
  { t: 'Pinch out on the preview, then Share it to save as a PDF.', svg: svg(340, 200, phone(80, 6, 180, 188, `${box(110, 50, 120, 120, 'var(--paper)')}${chart(['0110', '1001', '0110'], {}, { x: 134, y: 64, s: 18, nums: false })}${arrow(150, 130, 120, 160)}${arrow(190, 130, 220, 160)}${badge(82, 110, 3)}`)) }
];

// ---------- Filet crochet
// rows top-down, 'b' block / 'o' space; draws dc posts, ch-2 tops and filled blocks
function filetFab(rows, o = {}) {
  const s = o.s || 36, x0 = o.x || 40, y0 = o.y || 14, col = o.col || B, W = rows[0].length, H = rows.length;
  let b = '';
  rows.forEach((r, i) => { const y = y0 + i * s; [...r].forEach((t, j) => { const x = x0 + j * s;
    if (t === 'b') { b += `<rect x="${x}" y="${y + 3}" width="${s}" height="${s - 6}" fill="${col}" opacity=".18"/>`; for (const dx of [s / 3, 2 * s / 3]) b += `<line x1="${x + dx}" y1="${y + 5}" x2="${x + dx}" y2="${y + s - 2}" stroke="${col}" stroke-width="5" stroke-linecap="round"/>`; }
    b += `<path d="M${x} ${y + 3} q${s / 6} -5 ${s / 3} 0 t${s / 3} 0 t${s / 3} 0" fill="none" stroke="${col}" stroke-width="3.5" stroke-linecap="round"/>`;
  }); for (let j = 0; j <= W; j++) { const x = x0 + j * s; b += `<line x1="${x}" y1="${y + 3}" x2="${x}" y2="${y + s - 2}" stroke="${col}" stroke-width="5" stroke-linecap="round"/>`; } });
  (o.hl || []).forEach(([i, j, n]) => { b += ring(x0 + j * s, y0 + i * s, s * (n || 1), s); });
  if (o.nums !== false) rows.forEach((r, i) => { b += txt(x0 - 12, y0 + i * s + s / 2 + 4, H - i, { fs: 11, c: MUT, a: 'end' }); });
  return b;
}
V.filet = [
  { t: 'Filet is a mesh of squares in one yarn. Filled squares (blocks) make the picture; open squares (spaces) are the background.', svg: svg(340, 180, `${filetFab(['obobo', 'bbobb', 'obobo'], { x: 70, y: 18 })}${txt(170, 170, 'blocks + spaces = the picture', { c: MUT, fs: 12 })}`) },
  { t: 'Each square is a dc post plus 2 stitches. A block fills them with 2 dc. A space is ch 2, skipping 2. Neighbors share a post.', svg: svg(340, 170, `${filetFab(['bo'], { x: 110, y: 40, s: 56, nums: false })}${txt(138, 30, 'block', { b: 1 })}${txt(194, 30, 'space', { b: 1 })}${txt(138, 128, '2 dc + dc', { fs: 12, c: MUT })}${txt(194, 128, 'ch 2 + dc', { fs: 12, c: MUT })}${txt(170, 158, 'each row = 3 stitches per square + 1', { fs: 12, c: MUT })}`) },
  { t: 'Foundation: chain 3 × squares + 1, plus 2 if Row 1 starts with a block (dc in 4th ch from hook) or plus 4 if it starts with a space (dc in 8th ch from hook).', svg: svg(340, 150, `${[...Array(14)].map((_, i) => `<ellipse cx="${50 + i * 17}" cy="80" rx="8" ry="5" fill="none" stroke="${B}" stroke-width="3"/>`).join('')}<line x1="${50 + 13 * 17 + 8}" y1="80" x2="${50 + 13 * 17 + 26}" y2="72" stroke="#999" stroke-width="4" stroke-linecap="round"/>${txt(50 + 13 * 17 + 30, 66, 'hook', { fs: 11, c: MUT })}${ring(50 + 6 * 17 - 9, 71, 18, 18)}${arrow(170, 40, 157, 66)}${txt(190, 34, 'space first: dc in 8th ch', { b: 1 })}${txt(170, 125, '3 squares: 3×3 + 1 + 4 = 14 ch', { fs: 12, c: MUT })}`) },
  { t: 'Turn at the end of every row. Ch 3 starts a row that begins with a block (it counts as the first dc). Ch 5 starts a row that begins with a space (dc + ch 2).', svg: svg(340, 170, `${filetFab(['boo', 'obb'], { x: 90, y: 30, s: 44 })}<path d="M${90 + 3 * 44 + 6} ${30 + 44 + 30} q30 -20 0 -44" fill="none" stroke="${HI}" stroke-width="2.5"/>${txt(272, 82, 'turn', { b: 1 })}${txt(150, 22, 'Row 2 starts with a block: ch 3', { fs: 12, b: 1 })}`) },
  { t: 'A block over a space: put the 2 dc into the ch-2 space, then dc in the next dc. A space over a block: ch 2, skip 2 dc, dc in the next dc.', svg: svg(340, 170, `${filetFab(['bo', 'ob'], { x: 110, y: 30, s: 56 })}${ring(110, 30, 56, 56)}${arrow(60, 26, 108, 60)}${txt(60, 18, '2 dc in ch-2 sp', { fs: 12, b: 1 })}`) },
  { t: 'On the chart, a filled square is a block and an empty square is a space. Rows go up from the bottom and change direction each row.', svg: svg(340, 170, `${chart(['00100', '01110', '00100'], {}, { x: 30, y: 30, s: 26 })}${txt(95, 130, 'Chart', { b: 1 })}${arrow(175, 70, 200, 70)}${filetFab(['oobooo'.slice(0, 5), 'obbbo', 'oobooo'.slice(0, 5)], { x: 210, y: 30, s: 22, nums: false })}${txt(265, 130, 'Fabric', { b: 1 })}`) },
  { t: 'To make your own: New filet design, pick a size and a starting shape, then draw. Mirror draws both halves; Add a border frames it.', svg: svg(340, 190, `${chart(['1111111', '1000001', '1001001', '1011101', '1001001', '1000001', '1111111'], {}, { x: 90, y: 14, s: 22, nums: false })}<line x1="${90 + 3.5 * 22}" y1="8" x2="${90 + 3.5 * 22}" y2="174" stroke="${HI}" stroke-width="2" stroke-dasharray="5 4"/>${txt(170, 186, 'mirror line', { fs: 12, c: MUT })}`) }
];

window.GuideViz = V;
})();
