// Crochet Hub engine: turns a design grid into overlay mosaic, inset mosaic,
// interlocking and tapestry instructions. Grids are arrays of strings, top row first.
// Row numbers in instructions count from the bottom (Row 1 = bottom row).
(function(){
const E = {};

E.TECHS = {
  overlay: {name:'Overlay mosaic', short:'Overlay', unit:'stitches'},
  inset:   {name:'Inset mosaic', short:'Inset', unit:'stitches'},
  interlock:{name:'Interlocking', short:'Interlocking', unit:'squares'},
  tapestry:{name:'Tapestry / graphgan', short:'Tapestry', unit:'stitches'},
  filet:   {name:'Filet crochet', short:'Filet', unit:'squares'}
};

// ---------- helpers
E.counts = p => { const c = new Array(p.palette.length).fill(0); for (const r of p.grid) for (const ch of r) c[+ch]++; return c; };
E.mainColor = p => { const c = E.counts(p); let i = 0; c.forEach((v,k)=>{ if (v > c[i]) i = k; }); return i; };
// The motif color for mosaic/interlocking: saved choice, else the least-used color that appears.
E.motifColor = p => {
  if (p.b != null && p.b < p.palette.length) return p.b;
  if (p.mosaic && p.mosaic.b != null) return p.mosaic.b;
  const c = E.counts(p); let best = -1;
  c.forEach((v,k)=>{ if (v>0 && (best<0 || v < c[best])) best = k; });
  return best < 0 ? 0 : best;
};

// Filet: one yarn. Squares in the background color are open spaces; every other color is a solid block.
E.filetBg = p => (p.fbg != null && p.fbg < p.palette.length) ? p.fbg : E.mainColor(p);
E.filetYarn = p => { const bg = E.filetBg(p), c = E.counts(p); let best = -1; c.forEach((v,k)=>{ if (k!==bg && v>0 && (best<0 || v>c[best])) best = k; }); return best < 0 ? (bg===0?1:0) : best; };

// ---------- mosaic (overlay + inset share the same chart)
// Returns {H,W,cells:[bottom-up arrays of 0/1], a:[bottom-up bg palette idx], b, changed}
E.mosaic = p => {
  const H = p.grid.length, W = p.grid[0].length;
  if (p.mosaic && p.mosaic.rows && !p.dirty) {
    const cells = p.mosaic.rows.slice().reverse().map(r => Array.from(r, Number));
    const a = p.mosaic.a.slice().reverse();
    return finishMosaic({H,W,cells,a,b:p.mosaic.b,changed:countDiff(p,cells,p.mosaic.b)});
  }
  const b = E.motifColor(p);
  const T = p.grid.slice().reverse().map(r => Array.from(r, ch => +ch === b ? 1 : 0));
  // background color for each row = most common non-motif color in that row (or the row above it for B rows)
  const rowBg = p.grid.slice().reverse().map(r => {
    const c = {}; let best = null;
    for (const ch of r) { const v = +ch; if (v === b) continue; c[v] = (c[v]||0)+1; if (best===null || c[v] > c[best]) best = v; }
    return best;
  });
  let last = rowBg.find(v => v !== null); if (last == null) last = b === 0 ? 1 : 0;
  for (let k = 0; k < H; k++) { if (rowBg[k] === null) rowBg[k] = last; else last = rowBg[k]; }
  const a = new Array(H);
  for (let k = 0; k < H; k++) a[k] = k % 2 === 0 ? rowBg[k] : (k+1 < H ? rowBg[k+1] : rowBg[k]);
  const rc = k => k % 2; // 0 = background row, 1 = motif row
  const cells = Array.from({length:H}, () => new Array(W).fill(0));
  const INF = 1e9;
  for (let j = 0; j < W; j++) {
    const edge = j === 0 || j === W-1;
    let cost = [T[0][j] ? 3 : 0, INF];
    const back = [];
    for (let k = 1; k < H; k++) {
      const nc = [INF, INF], bk = [null, null];
      for (let v = 0; v < 2; v++) {
        if (edge && v !== rc(k)) continue;
        if (k === H-1 && v !== rc(k)) continue;
        for (let u = 0; u < 2; u++) {
          if (cost[u] >= INF) continue;
          if (u !== rc(k-1) && (v !== u)) continue;
          if (u !== rc(k-1) && v !== rc(k)) continue;
          const t = T[k][j];
          const c = cost[u] + (v === t ? 0 : (t ? 3 : 1)) * 10 + (v !== rc(k) ? 0 : 0);
          if (c < nc[v]) { nc[v] = c; bk[v] = u; }
        }
      }
      cost = nc; back.push(bk);
    }
    let v = cost[0] <= cost[1] ? 0 : 1;
    for (let k = H-1; k >= 1; k--) { cells[k][j] = v; v = back[k-1][v]; }
    cells[0][j] = v;
  }
  let changed = 0;
  for (let k = 0; k < H; k++) for (let j = 0; j < W; j++) if (cells[k][j] !== T[k][j]) changed++;
  return finishMosaic({H,W,cells,a,b,changed});
};
function countDiff(p, cells, b){
  let n = 0; const H = cells.length;
  for (let k = 0; k < H; k++){ const r = p.grid[H-1-k]; for (let j = 0; j < r.length; j++) if ((+r[j]===b?1:0) !== cells[k][j]) n++; }
  return n;
}
function finishMosaic(m){
  const {H,W,cells} = m;
  for (let k = 0; k < H; k++) { cells[k][0] = k%2; cells[k][W-1] = k%2; }
  const off = (k,j) => cells[k][j] !== k%2;
  m.off = off;
  m.dc = (k,j) => k >= 2 && off(k-1,j);
  // validate
  m.valid = true;
  for (let k = 0; k < H && m.valid; k++) for (let j = 0; j < W; j++) {
    if (off(k,j) && (k === H-1 || cells[k+1][j] !== cells[k][j])) { m.valid = false; break; }
    if (k > 0 && off(k-1,j) && off(k,j)) { m.valid = false; break; }
  }
  return m;
}

// ---------- special stitches (overlay): smooth stepped edges with stitches from the Stitch bank
// Returns per row k a list of {c1,c2,id,dir,els}. els: {sc:col} or {b:base col, t:top col}. Only used when p.special is on.
// Where a color gains 1 or 2 columns on a slant, its last dc becomes 2 or 3 dc in one stitch. Where a thin line shifts over, it becomes a diagonal.
E.segs = (p, m) => {
  if (!p.special) return null;
  if (m.segs) return m.segs;
  const {H,W} = m, out = Array.from({length:H}, () => []);
  const isDc = (k,j) => k >= 2 && k < H && j > 0 && j < W-1 && m.off(k-1,j);
  const open = (k,j) => j > 0 && j < W-1 && !m.off(k,j) && !isDc(k,j);
  // columns gained past the edge at column j going in direction d, 0 if none, 9 if it runs on or meets another run
  const gain = (k,j,d) => { let e = 0; while (e < 4 && open(k, j + d*(e+1))) e++; if (e > 2) return 9; const q = j + d*(e+1); return q <= 0 || q >= W-1 || isDc(k,q) ? 9 : e; };
  const end = (k,j,d) => { if (!isDc(k,j)) return null; while (isDc(k,j+d)) j += d; return j; };
  const slant = (k,j,d,e) => { // the same edge keeps moving the same way in the row pair above or below
    const up = end(k+2, j + d*e, d); if (up === j + d*e) { const g = gain(k+2, up, d); if (g === 1 || g === 2) return true; }
    for (const q of [1,2]) { const lo = end(k-2, j - d*q, d); if (lo === j - d*q && gain(k-2, lo, d) === q) return true; }
    return false;
  };
  for (let k = 2; k < H-1; k++) {
    const used = new Set(), add = g => { for (let c = g.c1; c <= g.c2; c++) if (used.has(c)) return; for (let c = g.c1; c <= g.c2; c++) used.add(c); out[k].push(g); };
    for (let a = 1; a < W-1; a++) {
      if (!isDc(k,a)) continue;
      const b = end(k,a,1), n = b - a + 1, eR = gain(k,b,1), eL = gain(k,a,-1);
      const R = (eR === 1 || eR === 2) && slant(k,b,1,eR) ? eR : 0, Lf = (eL === 1 || eL === 2) && slant(k,a,-1,eL) ? eL : 0;
      const moved = d => n <= 2 && isDc(k+2,a+d) && end(k+2,a+d,-1) === a+d && end(k+2,a+d,1) === b+d;
      if (eR === 1 && eL === 0 && moved(1)) add({c1:a, c2:b+1, id: n === 1 ? 'diagonal-down' : 'double-diagonal-down', n, dir:1, els:[{sc:a}, ...Array.from({length:n}, (_,i) => ({b:a+i, t:a+i+1}))]});
      else if (eL === 1 && eR === 0 && moved(-1)) add({c1:a-1, c2:b, id: n === 1 ? 'diagonal-up' : 'double-diagonal-up', n, dir:-1, els:[{sc:b}, ...Array.from({length:n}, (_,i) => ({b:a+i, t:a+i-1}))]});
      else if (n === 1 && R === 1 && Lf === 1) add({c1:a-1, c2:a+1, id:'three-dc-skip-both', n:3, dir:0, els:[{b:a,t:a-1},{b:a,t:a},{b:a,t:a+1}]});
      else {
        if (R) add({c1:b, c2:b+R, id: R === 1 ? 'two-dc-skip-before' : 'three-dc-skip-two-before', n:R+1, dir:1, els:Array.from({length:R+1}, (_,i) => ({b, t:b+i}))});
        if (Lf) add({c1:a-Lf, c2:a, id: Lf === 1 ? 'two-dc-skip-after' : 'three-dc-skip-two-after', n:Lf+1, dir:-1, els:Array.from({length:Lf+1}, (_,i) => ({b:a, t:a-i}))});
      }
      a = b;
    }
  }
  return (m.segs = out);
};
// written directions for one special stitch. first = the side you reach first is the side it leans toward
E.segText = (g, lh) => {
  const toward = lh ? g.dir < 0 : g.dir > 0; // reach the leaning side first
  if (g.id === 'three-dc-skip-both') return 'sk 1, 3 dc in next st, sk 1';
  if (/diagonal/.test(g.id)) return toward ? `sk 1, ${g.n === 1 ? 'dc in next st' : 'dc in each of next 2 sts'}, sc above the ${g.n === 1 ? '' : 'last '}dc` : `sc, dc in the st below that sc${g.n === 1 ? '' : ', dc in next st'}, sk 1`;
  const sk = `sk ${g.n-1}`, many = `${g.n} dc in next st`;
  return toward ? `${sk}, ${many}` : `${many}, ${sk}`;
};

// ---------- row steps
// Each technique returns rows bottom-up: {color: paletteIdx, label, steps:[[kind,text]], counts}
function runs(arr){ const out=[]; for (const t of arr){ if (out.length && out[out.length-1][0]===t) out[out.length-1][1]++; else out.push([t,1]); } return out; }

E.rows = (p, tech, opts) => {
  opts = opts || {};
  const lh = !!opts.leftHanded;
  const P = p.palette;
  if (tech === 'overlay' || tech === 'inset') {
    const m = E.mosaic(p), W = m.W, out = [], segs = tech === 'overlay' ? E.segs(p, m) : null;
    for (let k = 0; k < m.H; k++) {
      const color = k%2 ? m.b : m.a[k];
      const nm = P[color].name;
      if (k === 0) { out.push({color, steps:[['s',`With ${nm}, ch ${W+1}`,null],['s',`Sc in 2nd ch from hook and each ch across (${W} sc). Fasten off.`,[0,W-1]]], dc:0}); continue; }
      let ops = [];
      for (let j = 1; j < W-1; j++) { const g = segs && segs[k].find(q => j >= q.c1 && j <= q.c2); ops.push(g || (m.dc(k,j) ? 'd' : (tech === 'inset' && m.off(k,j) ? 'c' : 's'))); }
      if (!lh) ops.reverse();
      const rr = runs(ops);
      const colAt = i => lh ? 1 + i : W - 2 - i;
      const steps = [['s',`Join ${nm}, standing sc in first st`, lh ? [0,0] : [W-1,W-1]]];
      let i0 = 0;
      for (const [t,n] of rr) { const c1 = colAt(i0), c2 = colAt(i0+n-1); if (typeof t === 'object') { steps.push(['d', E.segText(t, lh), [t.c1, t.c2], null, t.id]); i0 += n; continue; }
        steps.push([t, t==='d' ? `dc ${n}` : t==='c' ? `ch ${n}, sk ${n}` : `sc ${n}`, [Math.min(c1,c2), Math.max(c1,c2)]]); i0 += n; }
      steps.push(['s','Sc in last st. Fasten off.', lh ? [W-1,W-1] : [0,0]]);
      out.push({color, steps, dc: ops.filter(x=>x==='d').length + (segs ? segs[k].reduce((v,g) => v + g.els.filter(e => e.t != null).length, 0) : 0), special: segs ? Array.from(new Set(segs[k].map(g => g.id))) : [], ch: ops.filter(x=>x==='c').length});
    }
    return out;
  }
  if (tech === 'interlock') {
    const b = E.motifColor(p), a = E.mainColor(p) === b ? (b===0?1:0) : E.mainColor(p);
    const H = p.grid.length, W = p.grid[0].length, out = [];
    for (let k = 0; k < H; k++) {
      const r = Array.from(p.grid[H-1-k], ch => +ch === b ? 1 : 0);
      const seq = lh ? r : r.slice().reverse();
      for (const [col, want] of [[a,0],[b,1]]) {
        const rr = runs(seq.map(v => v === want ? 'f' : 'b'));
        const steps = [['s', `${P[col].name} mesh, chart row ${k+1}`, null]];
        let i0 = 0; const colAt = i => lh ? i : W - 1 - i;
        for (const [t,n] of rr) { const c1 = colAt(i0), c2 = colAt(i0+n-1); steps.push([t==='f'?'d':'s', `${t==='f'?'front':'back'} ${n}`, [Math.min(c1,c2), Math.max(c1,c2)]]); i0 += n; }
        out.push({color: col, chartRow: k+1, steps, dc: 0});
      }
    }
    return out;
  }
  if (tech === 'filet') {
    const bg = E.filetBg(p), yarn = E.filetYarn(p);
    const H = p.grid.length, W = p.grid[0].length, out = [];
    const blk = (k, c) => +p.grid[H-1-k][c] !== bg;
    for (let k = 0; k < H; k++) {
      // Row 1 is worked back along the foundation chain (right to left for right-handers); then turn every row.
      let rightToLeft = (k % 2 === 0) ? !lh : lh;
      const cols = Array.from({length: W}, (_, i) => rightToLeft ? W - 1 - i : i);
      const seq = cols.map(c => blk(k, c) ? 'b' : 'o');
      const rr = runs(seq), steps = [];
      let i0 = 0;
      const span = (a, n) => { const c1 = cols[a], c2 = cols[a + n - 1]; return [Math.min(c1, c2), Math.max(c1, c2)]; };
      rr.forEach(([t, n], ri) => {
        let txt;
        if (ri === 0) {
          if (k === 0) {
            const ch = t === 'b' ? 3 * W + 3 : 3 * W + 5;
            steps.push(['s', `Ch ${ch} (foundation: 3 per square + 1, plus ${t === 'b' ? 2 : 4} to start).`, null]);
            if (t === 'b') txt = `${n} block${n > 1 ? 's' : ''}: dc in 4th ch from hook and next ${3 * n - 1} ch`;
            else txt = `First space: dc in 8th ch from hook` + (n > 1 ? `, then ${n - 1} more space${n > 2 ? 's' : ''}: (ch 2, sk 2 ch, dc in next ch) × ${n - 1}` : '');
          } else {
            if (t === 'b') txt = `Ch 3 (counts as first dc), turn. ` + (n > 1 ? `${n} blocks: 3 dc each (${3 * n} dc)` : '1 block: 3 dc');
            else txt = `Ch 5 (counts as dc + ch 2), turn, sk 2, dc in next dc` + (n > 1 ? `. ${n - 1} more space${n > 2 ? 's' : ''}: (ch 2, sk 2, dc in next dc) × ${n - 1}` : '');
          }
        } else if (t === 'b') {
          txt = k === 0 ? `${n} block${n > 1 ? 's' : ''}: dc in next ${3 * n} ch` : (n > 1 ? `${n} blocks: 3 dc each (${3 * n} dc)` : '1 block: 3 dc');
        } else {
          txt = k === 0 ? `${n} space${n > 1 ? 's' : ''}: (ch 2, sk 2 ch, dc in next ch) × ${n}` : `${n} space${n > 1 ? 's' : ''}: (ch 2, sk 2, dc in next dc) × ${n}`;
        }
        // a block sitting on a space below: the 2 filler dc go into the ch-2 space
        if (t === 'b' && k > 0) { let over = 0; for (let a = i0; a < i0 + n; a++) if (!blk(k - 1, cols[a])) over++; if (over) txt += over === n ? (n === 1 ? '. It sits over a space: 2 dc in the ch-2 space, then dc in the next dc' : '. All sit over spaces: 2 dc in each ch-2 space, then dc in the next dc') : `. ${over === 1 ? '1 of them sits over a space' : over + ' of them sit over spaces'}: put ${over === 1 ? 'its' : 'those'} 2 dc in the ch-2 space`; }
        steps.push([t === 'b' ? 'd' : 's', txt, span(i0, n)]);
        i0 += n;
      });
      steps.push(['s', k === 0 ? `${3 * W + 1} sts across. Turn.` : (k === H - 1 ? 'Last dc goes in the top of the turning ch. Fasten off.' : 'Last dc goes in the top of the turning ch.'), null]);
      const nb = seq.filter(x => x === 'b').length;
      out.push({color: yarn, steps, dc: 0, blocks: nb, spaces: W - nb, dir: rightToLeft ? 'right to left' : 'left to right'});
    }
    return out;
  }
  // tapestry
  const H = p.grid.length, W = p.grid[0].length, out = [];
  for (let k = 0; k < H; k++) {
    const r = Array.from(p.grid[H-1-k], Number);
    let rightToLeft = !lh;
    if (opts.turn && k % 2 === 1) rightToLeft = !rightToLeft;
    const seq = rightToLeft ? r.slice().reverse() : r;
    const rr = runs(seq);
    const steps = [];
    const st = E.STITCHES[p.stitch] ? p.stitch : 'sc';
    if (k === 0) steps.push(['s', st !== 'sc' ? `With ${P[seq[0]].name}, ch ${W+2}. ${st === 'dc' ? 'Dc' : 'Hdc'} in 3rd ch from hook to start (the 2 skipped ch don't count).` : `With ${P[seq[0]].name}, ch ${W+1}. Sc in 2nd ch from hook to start.`, null]);
    else if (st !== 'sc') steps.push(['s', `${opts.turn === false ? 'Join at the start of the row, ch 2' : 'Ch 2'} (doesn't count as a stitch)${opts.turn === false ? '' : ', turn'}. First ${st} goes in the first stitch.`, null]);
    let i0 = 0; const colAt = i => rightToLeft ? W - 1 - i : i;
    for (const [c,n] of rr) { const c1 = colAt(i0), c2 = colAt(i0+n-1); steps.push(['s', `${P[c].name} ${st} ${n}`, [Math.min(c1,c2), Math.max(c1,c2)], c]); i0 += n; }
    out.push({color: seq[0], steps, dc: 0, dir: rightToLeft ? 'right to left' : 'left to right', colors: new Set(r).size});
  }
  return out;
};

// ---------- sizing
E.WEIGHTS = [
  {id:'thread10', name:'Crochet thread size 10', hook:'1.75 mm', mm:1.75, sts:36, rows:40},
  {id:'fingering', name:'Fingering (1)', hook:'2.75 mm', mm:2.75, sts:28, rows:32},
  {id:'sport', name:'Sport (2)', hook:'3.5 mm', mm:3.5, sts:24, rows:27},
  {id:'dk', name:'DK (3)', hook:'4 mm', mm:4, sts:20, rows:23},
  {id:'worsted', name:'Worsted (4)', hook:'5 mm', mm:5, sts:16, rows:18},
  {id:'aran', name:'Aran (4)', hook:'5.5 mm', mm:5.5, sts:15, rows:17},
  {id:'bulky', name:'Bulky (5)', hook:'6.5 mm', mm:6.5, sts:12, rows:13},
  {id:'superbulky', name:'Super bulky (6)', hook:'9 mm', mm:9, sts:8, rows:9}
];
// hooks (mm, US label). A bigger hook than the suggested one makes bigger stitches.
E.HOOKS = [[1.75,'steel 6'],[2.25,'B'],[2.75,'C'],[3.25,'D'],[3.5,'E'],[3.75,'F'],[4,'G'],[4.5,'7'],[5,'H'],[5.5,'I'],[6,'J'],[6.5,'K'],[8,'L'],[9,'M/N'],[10,'N/P'],[12,'P'],[15,'Q']];
E.hookName = mm => { const h = E.HOOKS.find(x => x[0] === +mm); return h ? `${h[0]} mm (${h[1]})` : `${mm} mm`; };
E.hookOf = (weightId, p) => { const hk = p && (p.hook || (p.size && p.size.hook)); const w = E.WEIGHTS.find(x => x.id === weightId) || E.WEIGHTS[3]; return hk ? +hk : w.mm; };
// common finished sizes in inches (width x length); all estimates
E.SIZES = [
  // [id, name, width in, length in, group]
  ['coaster','Coaster',4,4,'Small and home'],['washcloth','Washcloth',8,8,'Small and home'],['dishcloth','Dishcloth',9,9,'Small and home'],['lovey','Lovey',12,12,'Small and home'],
  ['placemat','Placemat',18,12,'Small and home'],['pillow14','Pillow cover, small',14,14,'Small and home'],['pillow','Pillow cover',16,16,'Small and home'],['pillow18','Pillow cover, large',18,18,'Small and home'],
  ['tote','Tote bag panel',14,16,'Small and home'],['bathmat','Bath mat',20,32,'Small and home'],['runner','Table runner',14,72,'Small and home'],['scarf','Scarf',8,60,'Small and home'],
  ['f4x6','4 × 6 frame',4,6,'Wall hangings (frame sizes)'],['f5x7','5 × 7 frame',5,7,'Wall hangings (frame sizes)'],['f8x8','8 × 8 frame',8,8,'Wall hangings (frame sizes)'],['f8x10','8 × 10 frame',8,10,'Wall hangings (frame sizes)'],
  ['f85x11','8.5 × 11 (letter) frame',8.5,11,'Wall hangings (frame sizes)'],['f10x10','10 × 10 frame',10,10,'Wall hangings (frame sizes)'],['f11x14','11 × 14 frame',11,14,'Wall hangings (frame sizes)'],['f12x12','12 × 12 frame',12,12,'Wall hangings (frame sizes)'],
  ['f12x16','12 × 16 frame',12,16,'Wall hangings (frame sizes)'],['f12x18','12 × 18 frame',12,18,'Wall hangings (frame sizes)'],['f16x20','16 × 20 frame',16,20,'Wall hangings (frame sizes)'],['f18x24','18 × 24 frame',18,24,'Wall hangings (frame sizes)'],
  ['f20x20','20 × 20 frame',20,20,'Wall hangings (frame sizes)'],['f20x24','20 × 24 frame',20,24,'Wall hangings (frame sizes)'],['f20x30','20 × 30 frame',20,30,'Wall hangings (frame sizes)'],['f24x24','24 × 24 frame',24,24,'Wall hangings (frame sizes)'],
  ['f24x30','24 × 30 frame',24,30,'Wall hangings (frame sizes)'],['f24x36','24 × 36 (poster) frame',24,36,'Wall hangings (frame sizes)'],['f30x40','30 × 40 frame',30,40,'Wall hangings (frame sizes)'],['f36x48','36 × 48 frame',36,48,'Wall hangings (frame sizes)'],
  ['tap','Tapestry banner',24,36,'Wall hangings (frame sizes)'],
  ['preemie','Preemie / car seat blanket',18,24,'Baby'],['security','Security blanket',14,17,'Baby'],['stroller','Stroller blanket',30,35,'Baby'],['receiving','Receiving blanket',40,40,'Baby'],['baby','Baby blanket',36,42,'Baby'],['crib','Crib blanket',45,60,'Baby'],
  ['lapghan','Lapghan',36,48,'Blankets'],['throw','Throw',50,60,'Blankets'],['largethrow','Large throw',60,72,'Blankets'],['twin','Twin',66,90,'Blankets'],['twinxl','Twin XL',66,96,'Blankets'],['full','Full',80,90,'Blankets'],
  ['queen','Queen',90,100,'Blankets'],['king','King',108,100,'Blankets'],['calking','California king',104,108,'Blankets']
];

// tapestry stitches: size compared with sc in the same yarn
E.STITCHES = {sc:{name:'Single crochet (sc)', w:1, h:1}, hdc:{name:'Half double crochet (hdc)', w:0.875, h:0.611}, dc:{name:'Double crochet (dc)', w:0.85, h:0.46}};
// default gauge per 4 in for a technique (estimate)
E.gauge = (weightId, tech, p) => {
  const w = E.WEIGHTS.find(x => x.id === weightId) || E.WEIGHTS[3];
  const f = Math.max(0.5, Math.min(2, w.mm / E.hookOf(weightId, p))); // hook bigger than suggested = fewer stitches per 4 in
  const r = v => +(v * f).toFixed(1);
  if (tech === 'tapestry' && p && p.stitch && p.stitch !== 'sc' && E.STITCHES[p.stitch]) { const z = E.STITCHES[p.stitch]; return {sts: r(w.sts*z.w), rows: r(w.rows*z.h)}; }
  if (tech === 'interlock') return {sts: r(w.sts/2), rows: r(w.rows/2)};
  if (tech === 'filet') return {sts: r(w.sts/3), rows: r(w.rows/2)};
  if (tech === 'overlay' || tech === 'inset') return {sts: r(w.sts), rows: r(w.rows*1.1)};
  return {sts: r(w.sts), rows: r(w.rows)};
};
// what each technique is worked in (mosaic, interlocking and filet stitches come with the technique)
E.techStitch = (tech, st) => tech === 'tapestry' ? (E.STITCHES[st] || E.STITCHES.sc).name
  : tech === 'overlay' ? 'Sc in back loops, with dc dropped into the front loop 2 rows below'
  : tech === 'inset' ? 'Sc through both loops, with ch-and-skip and dc dropped 2 rows below'
  : tech === 'interlock' ? 'Two filet meshes (dc, ch 1), one per color'
  : 'Dc posts with 2-dc blocks or ch-2 spaces';
// foundation chain and stitches per row, so every stitch in the chart is counted
E.rowCount = (tech, W, st) => {
  if (tech === 'filet') return {perRow: 3*W + 1, chain: `${3*W+3} to ${3*W+5}`, unit: 'stitches (3 per square + 1)'};
  if (tech === 'interlock') return {perRow: W, chain: null, unit: 'mesh squares per color'};
  if (tech === 'tapestry' && st && st !== 'sc') return {perRow: W, chain: W + 2, unit: st};
  return {perRow: W, chain: W + 1, unit: tech === 'tapestry' ? 'sc' : 'stitches'};
};
// a target size in inches (or cm) -> stitches and rows. Mosaic needs an odd number of rows.
E.toStitches = (wIn, hIn, g, tech) => {
  const W = Math.max(3, Math.round(wIn / 4 * g.sts)); let H = Math.max(3, Math.round(hIn / 4 * g.rows));
  return {W, H: E.oddRows(H, tech)};
};
E.oddRows = (H, tech) => (tech === 'overlay' || tech === 'inset') && H % 2 === 0 ? H - 1 : H;
E.chartSize = (p, tech) => {
  const H = p.grid.length, W = p.grid[0].length;
  if (tech === 'interlock') return {w: W, h: H};
  return {w: W, h: H};
};

// ---------- text to design
// o.ratio = how tall a row is compared with how wide a stitch is, so letters keep their shape in tall stitches
// Block letters at any height (7 rows and up). Strokes stay an even thickness: the extra rows and columns go into
// the open parts of the letters (between the bars, inside the bowls), not into the bars themselves.
function blockLine(o, line) {
  const h = Math.max(7, Math.round(o.height)), ratio = o.ratio > 1.15 ? o.ratio : 1, bold = o.font === 'block-bold';
  const F = o.font === 'block-chunky' ? Object.assign({}, window.BLOCK_FONT, window.CHUNKY_FONT) : window.BLOCK_FONT;
  const glyphs = Array.from(line.toUpperCase()).map(ch => F[ch] || F['?']);
  const base = Math.max(1, Math.round(h / 7));
  // split n cells over bands: "bar" bands (the strokes) get the stroke size, the open bands share what's left
  const split = (n, size, ink, stroke, order, odd) => {
    const mx = Math.max(...ink), bar = [...Array(size).keys()].map(i => mx > 0 && ink[i] >= mx * 0.6), nb = bar.filter(Boolean).length, no = size - nb;
    if (!no || !nb) { const out = new Array(size).fill(Math.floor(n / size)); let x = n - out[0] * size; const rk = [...Array(size).keys()].sort((a, b) => ink[a] - ink[b] || order(a) - order(b)); for (let i = 0; x > 0; i = (i + 1) % size, x--) out[rk[i]]++; return out; }
    let b = Math.max(1, stroke); if (odd && b % 2 === 0) b = n - nb * (b + 1) >= no ? b + 1 : b - 1;
    while (b > 1 && n - nb * b < no) b -= odd ? 2 : 1;
    b = Math.max(1, b);
    const out = bar.map(x => x ? b : 0), openIdx = [...Array(size).keys()].filter(i => !bar[i]).sort((a, b2) => ink[a] - ink[b2] || order(a) - order(b2));
    let rest = n - nb * b; openIdx.forEach(i => { out[i] = 1; }); rest -= no;
    if (odd) { for (let i = 0; rest >= 2; i = (i + 1) % no, rest -= 2) out[openIdx[i]] += 2; if (rest > 0) { out[openIdx[0]] += rest; rest = 0; } }
    else { for (let i = 0; rest > 0; i = (i + 1) % no, rest--) out[openIdx[i]]++; }
    return out;
  };
  // rows: one set for the whole line so letters line up
  const rowInk = new Array(7).fill(0); glyphs.forEach(g => g.forEach((r, i) => { for (const ch of r) if (ch === '#') rowInk[i]++; }));
  const pref = [1, 5, 2, 4, 3, 0, 6], rowH = split(h, 7, rowInk, base, a => pref.indexOf(a), !!o.odd);
  const rowY = [0]; rowH.forEach(v => rowY.push(rowY[rowY.length - 1] + v));
  const colsFor = g => { const n = g[0].length, k = (h / 7) * ratio * (bold ? 1.5 : 1), want = Math.max(n, Math.round(n * k)), ink = [...Array(n).keys()].map(c => g.reduce((v, r) => v + (r[c] === '#'), 0)); return split(want, n, ink, Math.max(1, Math.round(k)), a => Math.abs(a - (n - 1) / 2), false); };
  const colW = glyphs.map(colsFor);
  let width = 0; colW.forEach((cw, i) => { width += cw.reduce((a, b) => a + b, 0) + (i ? o.spacing : 0); });
  const bm = Array.from({length: h}, () => new Array(width).fill(0));
  let x = 0;
  glyphs.forEach((g, i) => {
    if (i) x += o.spacing;
    const on = (r, c) => r >= 0 && r < 7 && c >= 0 && c < g[r].length && g[r][c] === '#', cw = colW[i];
    let cx0 = x;
    for (let c = 0; c < g[0].length; c++) {
      for (let r = 0; r < 7; r++) for (let yy = 0; yy < rowH[r]; yy++) for (let xx = 0; xx < cw[c]; xx++) {
        let v = on(r, c);
        if (!v && o.smooth && base >= 2 && cw[c] >= 2) { // cut across the notch where two squares only touch at a corner
          const u = (xx + .5) / cw[c], w = (yy + .5) / rowH[r], R = on(r,c+1), L = on(r,c-1), U = on(r-1,c), D = on(r+1,c);
          if (R && D && !on(r+1,c+1) && u + w > 1.02) v = true;
          else if (L && D && !on(r+1,c-1) && (1-u) + w > 1.02) v = true;
          else if (R && U && !on(r-1,c+1) && u + (1-w) > 1.02) v = true;
          else if (L && U && !on(r-1,c-1) && (1-u) + (1-w) > 1.02) v = true;
        }
        if (v) bm[rowY[r] + yy][cx0 + xx] = 1;
      }
      cx0 += cw[c];
    }
    x = cx0;
  });
  return bm;
}
const cvsA = () => { const c = document.createElement('canvas'); return [c, c.getContext('2d', {willReadFrequently: true})]; };
let tcv = null;
// draws one line big, then samples it into stitches. Returns {bm, ref:{data,w,h}}
function fontLine(o, line, k, wantRef) {
  if (SCRIPT[o.font]) o = {...o, spacing: 0}; // script letters stay joined
  tcv = tcv || cvsA(); const [cvs, cx] = tcv, fam = o.font, kx = k / (o.ratio || 1); // kx = pixels per stitch across
  cx.setTransform(1,0,0,1,0,0); cx.font = `100px "${fam}"`;
  const capPx = cx.measureText('H').actualBoundingBoxAscent || 70, size = 100 * (o.height * k) / capPx;
  cx.font = `${size}px "${fam}"`;
  const mt = cx.measureText(line || ' ');
  const asc = Math.ceil(mt.actualBoundingBoxAscent || size*0.8), desc = Math.ceil(mt.actualBoundingBoxDescent || size*0.2);
  const left = Math.ceil(mt.actualBoundingBoxLeft || 0), right = Math.ceil(mt.actualBoundingBoxRight || mt.width);
  const chars = Array.from(line), extra = o.spacing * kx * Math.max(0, chars.length - 1);
  cvs.width = Math.max(k, Math.ceil(left + right + extra + 4*kx)); cvs.height = Math.max(k, asc + desc + 2);
  const hair = THIN[fam] || 0; // fonts with hairline strokes get a light outline so thin parts still make a stitch
  const draw = (bold, boost = true) => {
    cx.fillStyle = '#fff'; cx.fillRect(0,0,cvs.width,cvs.height); cx.fillStyle = cx.strokeStyle = '#000'; cx.font = `${size}px "${fam}"`; cx.textBaseline = 'alphabetic'; cx.lineWidth = bold ? k * 0.9 + (boost ? hair * kx : 0) : hair * kx; bold = bold || (boost && hair > 0);
    let x = left + kx;
    const put = t => { cx.fillText(t, x, asc + 1); if (bold) cx.strokeText(t, x, asc + 1); };
    if (o.spacing) chars.forEach((ch,i) => { x = left + kx + cx.measureText(chars.slice(0,i).join('')).width + i * o.spacing * kx; put(ch); }); else put(line);
    const px = cx.getImageData(0,0,cvs.width,cvs.height).data, d = new Uint8Array(cvs.width*cvs.height); for (let i = 0; i < d.length; i++) d[i] = px[i*4] < 128 ? 1 : 0;
    return d;
  };
  const W = cvs.width, H = cvs.height, d = draw(o.bold), cols = Math.ceil(W / kx), rows = Math.ceil(H / k), th = (o.threshold ?? 45) / 100;
  const bm = Array.from({length: rows}, () => new Array(cols).fill(0));
  let err = 0, ink = 0;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    let dark = 0, n = 0; const x1 = Math.min(W, Math.round((c+1)*kx));
    for (let y = r*k; y < Math.min((r+1)*k, H); y++) for (let x = Math.round(c*kx); x < x1; x++) { n++; dark += d[y*W+x]; }
    const cov = n ? dark/n : 0, v = n && cov >= th ? 1 : 0; bm[r][c] = v; ink += cov; err += Math.abs(cov - v);
  }
  return {bm: trim(bm), err: ink ? err/ink : 1, ref: wantRef ? {d: o.bold || hair ? draw(false, false) : d, w: W, h: H, min: k*kx*0.12, cell: k*kx} : null};
}
// ---------- letter thickness and style, always inside each letter's own box so the size and spacing never change
// k = -1 thinner, 0 as drawn, 1-4 = that many stitches thicker
E.thicken = (bm, k) => {
  if (!k || !bm.length || !bm[0].length) return bm;
  const H = bm.length, W = bm[0].length;
  if (k < 0) { // trim 1 stitch off strokes that are 3 or more wide; thinner strokes stay as they are
    const out = bm.map(r => r.slice());
    for (let r = 0; r < H; r++) { let c = 0; while (c < W) { if (!bm[r][c]) { c++; continue; } let e = c; while (e + 1 < W && bm[r][e+1]) e++; if (e - c + 1 >= 3) out[r][e] = 0; c = e + 1; } }
    for (let c = 0; c < W; c++) { let r = 0; while (r < H) { if (!bm[r][c]) { r++; continue; } let e = r; while (e + 1 < H && bm[e+1][c]) e++; if (e - r + 1 >= 3) out[e][c] = 0; r = e + 1; } }
    return out;
  }
  // label each piece of a letter and keep its box
  const lab = bm.map(r => r.map(() => -1)), box = [];
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    if (!bm[r][c] || lab[r][c] >= 0) continue;
    const id = box.length, b = {t: r, b: r, l: c, r: c}, st = [[r, c]]; lab[r][c] = id;
    while (st.length) { const [y, x] = st.pop(); b.t = Math.min(b.t, y); b.b = Math.max(b.b, y); b.l = Math.min(b.l, x); b.r = Math.max(b.r, x);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const Y = y+dy, X = x+dx; if (Y >= 0 && X >= 0 && Y < H && X < W && bm[Y][X] && lab[Y][X] < 0) { lab[Y][X] = id; st.push([Y, X]); } } }
    box.push(b);
  }
  let cur = bm.map(r => r.slice()), L = lab;
  for (let s = 0; s < k; s++) { // each step adds one stitch: alternately toward the right/bottom and the left/top
    const nx = cur.map(r => r.slice()), nl = L.map(r => r.slice()), dir = s % 2 ? 1 : -1;
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
      if (cur[r][c]) continue;
      for (const [y, x] of [[r, c + dir], [r + dir, c]]) {
        if (y < 0 || x < 0 || y >= H || x >= W || !cur[y][x]) continue;
        const b = box[L[y][x]]; if (r < b.t || r > b.b || c < b.l || c > b.r) continue;
        nx[r][c] = 1; nl[r][c] = L[y][x]; break;
      }
    }
    cur = nx; L = nl;
  }
  return cur;
};
// look: 'solid', 'outline' (hollow letters), 'outline2' (filled, outline in a 3rd color), 'shadow' (3rd color, done on the whole chart)
E.letterLook = (bm, o) => {
  const look = o.look || 'solid', k = +o.thick || 0;
  if (look !== 'outline' && look !== 'outline2') return E.thicken(bm, k);
  if (look === 'outline2') bm = E.thicken(bm, k); // filled letters get thicker; the outline stays 1 stitch
  const H = bm.length, W = bm[0].length, ow = look === 'outline2' ? 1 : 1 + Math.max(0, k); // hollow letters: thickness = line width
  let core = bm.map(r => r.slice());
  for (let s = 0; s < ow; s++) core = core.map((row, r) => row.map((v, c) => v && r > 0 && r < H - 1 && c > 0 && c < W - 1 && core[r-1][c] && core[r+1][c] && core[r][c-1] && core[r][c+1] ? 1 : 0));
  return bm.map((row, r) => row.map((v, c) => !v ? 0 : core[r][c] ? (look === 'outline2' ? 1 : 0) : (look === 'outline2' ? 2 : 1)));
};
E.shadowOn = (out, o) => {
  const d = Math.max(1, +o.shadow || Math.round((o.height || 7) / 10)), H = out.length, W = out[0].length, src = out.map(r => r.slice());
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) { if (src[r][c] !== 1) continue; for (let s = 1; s <= d; s++) { const y = r + s, x = c + s; if (y < H && x < W && !src[y][x] && !out[y][x]) out[y][x] = 2; } }
  return out;
};
// margins on each side (top, bottom, left, right); o.pad is the fallback for any side not set
E.margins = o => { const v = (x) => x == null || x === '' || isNaN(+x) ? (+o.pad || 0) : Math.max(0, Math.round(+x)); return {t: v(o.padT), b: v(o.padB), l: v(o.padL), r: v(o.padR)}; };
// spacing that grows with the letters: about one letter-stroke between letters, a third of a letter between lines
E.autoSpacing = (font, h) => {
  const block = font.startsWith('block');
  return {spacing: SCRIPT[font] ? 0 : block ? Math.max(1, Math.round(h / 7)) : Math.max(1, Math.round(h / 12)), lineGap: Math.max(1, Math.round(h * 0.35))};
};
E.textToGrid = async (o) => {
  // o: {text, font, height (rows), spacing, lineGap, align, pad, width (0=auto), bold, threshold, ratio, smooth}
  const lines = o.lines || o.text.split('\n');
  const block = o.font.startsWith('block');
  if (!block) { try { await document.fonts.load(`80px "${o.font}"`, lines.join(' ')); } catch(e) {} }
  const hs = lines.map((_, i) => Math.max(5, Math.round((o.heights && o.heights[i]) || o.height)));
  const lineO = i => ({...o, height: hs[i], spacing: o.autoSp ? E.autoSpacing(o.font, hs[i]).spacing : o.spacing});
  const bitmaps = lines.map((line, i) => { const oi = lineO(i); return block ? blockLine(oi, line) : line.trim() ? fontLine(oi, line, 8).bm : Array.from({length: oi.height}, () => [0]); }).map((b, i) => E.letterLook(b, lineO(i)));
  const oddUp = v => o.odd && v % 2 === 0 ? v + 1 : v; // mosaic: every solid band an odd number of rows
  const gapAt = i => oddUp(Math.max(o.odd ? 1 : 0, o.autoSp ? E.autoSpacing(o.font, Math.min(hs[i-1], hs[i])).lineGap : o.lineGap));
  // stack lines
  const lineW = bitmaps.map(b => b[0] ? b[0].length : 0);
  const contentW = Math.max(1, ...lineW);
  const M = E.margins(o); if (o.odd) { M.t = oddUp(M.t); M.b = oddUp(M.b); }
  const W = Math.max(o.width || 0, contentW + M.l + M.r);
  const out = [];
  const blank = () => new Array(W).fill(0);
  for (let i = 0; i < M.t; i++) out.push(blank());
  bitmaps.forEach((bm, i) => {
    if (i) for (let g = 0; g < gapAt(i); g++) out.push(blank());
    const w = bm[0] ? bm[0].length : 0;
    let x0 = o.align === 'left' ? M.l : o.align === 'right' ? W - M.r - w : M.l + Math.floor((W - M.l - M.r - w)/2);
    for (const r of bm) { const row = blank(); r.forEach((v,j) => { if (v && x0+j >= 0 && x0+j < W) row[x0+j] = v; }); out.push(row); }
  });
  for (let i = 0; i < M.b; i++) out.push(blank());
  if (o.look === 'shadow') E.shadowOn(out, o);
  return out.map(r => r.join(''));
};
// ---------- which fonts work: compares the stitched letters with the real letter shapes
// pieces = separate blobs, holes = closed counters (a, e, o...). If those change, the word stops reading right.
function shape(d, w, h, min, cell) {
  const seen = new Uint8Array(w*h), st = []; let pieces = 0, holes = 0, tiny = 0;
  for (let s0 = 0; s0 < w*h; s0++) {
    if (seen[s0]) continue; const v = d[s0]; let area = 0, edge = false; st.push(s0); seen[s0] = 1;
    while (st.length) {
      const i = st.pop(), x = i % w, y = (i - x) / w; area++;
      if (x === 0 || y === 0 || x === w-1 || y === h-1) edge = true;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if ((!dx && !dy) || (!v && dx && dy)) continue; const X = x+dx, Y = y+dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        const q = Y*w+X; if (!seen[q] && d[q] === v) { seen[q] = 1; st.push(q); }
      }
    }
    if (area < (min || 0)) continue; if (v) pieces++; else if (!edge) { if (cell && area < cell * 1.6) tiny++; else holes++; } // tiny = too small to matter either way
  }
  return {pieces, holes, tiny};
}
// long text can have a couple of letters touch or a small gap close and still read fine
const same = (got, want, slack) => Math.abs(got.pieces - want.pieces) + Math.max(0, want.holes - got.holes, got.holes - want.holes - want.tiny) <= (slack || 0);
const flat = rows => { const w = rows[0].length + 2, h = rows.length + 2, d = new Uint8Array(w*h); rows.forEach((r,y) => r.forEach((v,x) => { d[(y+1)*w+x+1] = v ? 1 : 0; })); return [d,w,h]; };
const hasGlyphs = (fam, text) => { const [, cx] = cvsA(); return Array.from(new Set(text.replace(/\s/g,''))).every(ch => { cx.font = `60px "${fam}", monospace`; const a = cx.measureText(ch).width; cx.font = `60px "${fam}", serif`; const b = cx.measureText(ch).width; if (Math.abs(a-b) > .01) return false; return true; }); };
E.CHG = 0.2; // how many squares mosaic may have to move
E.ERR = 0.26; // how much of the letter shape can be lost to rounding
// joined-up fonts: thin loops can close without hurting, but they need a sensible minimum height
const SCRIPT = {'Pacifico':16, 'Lobster':20, 'Dancing Script':24, 'Satisfy':20, 'Great Vibes':36};
E.SCRIPT = SCRIPT;
// fonts that are hard to read small: thin hairlines, stencil gaps or fine detail. Hairline boost (in stitches) and a minimum letter height.
const THIN = {'Abril Fatface':0.7, 'Graduate':0.4, 'Stardos Stencil':0.45, 'Patrick Hand':0.45, 'Great Vibes':0.35, 'Dancing Script':0.3, 'Satisfy':0.3};
const MINH = {'Abril Fatface':26, 'Graduate':20, 'Stardos Stencil':24, 'Patrick Hand':20, 'Press Start 2P':16, 'Ultra':18, 'Bungee':16, 'Bowlby One':16, 'Alfa Slab One':16};
E.THIN = THIN; E.MINH = MINH;
const fitMemo = new Map();
E.fontFit = async (o, tech) => {
  const key = JSON.stringify([o.odd, o.text, o.font, o.height, o.spacing, o.bold, o.threshold, o.ratio, o.smooth, o.width, o.pad, o.padT, o.padB, o.padL, o.padR, o.thick, o.autoSp, tech]);
  if (fitMemo.has(key)) return fitMemo.get(key);
  if (o.autoSp) o = {...o, spacing: E.autoSpacing(o.font, o.height).spacing};
  const block = o.font.startsWith('block'), lines = o.text.split('\n').filter(l => l.trim()), bad = (why, hard) => ({ok:false, why, hard});
  const run = async () => {
    if (block) { if (Array.from(o.text.toUpperCase()).some(c => c !== '\n' && !window.BLOCK_FONT[c])) return bad('is missing a character you typed', true); if (o.height < 7) return bad('too small'); }
    else {
      try { await document.fonts.load(`80px "${o.font}"`, o.text); } catch(e) {}
      if (!document.fonts.check(`80px "${o.font}"`, 'a') || !Array.from(document.fonts).some(f => f.family.replace(/["']/g,'') === o.font && f.status === 'loaded')) return bad('didn\'t load', true);
      if (!hasGlyphs(o.font, o.text)) return bad('is missing a character you typed', true);
    }
    if (SCRIPT[o.font] && o.height < SCRIPT[o.font] * (tech === 'overlay' || tech === 'inset' ? 1.25 : 1)) return bad('too small');
    if (MINH[o.font] && o.height < MINH[o.font] * (tech === 'overlay' || tech === 'inset' ? 1.2 : 1)) return bad('too small');
    for (const line of lines) {
      const r = block ? {bm: blockLine(o, line), err: 0} : fontLine(o, line, 6, true);
      const slack = block ? 0 : Math.floor(line.replace(/\s/g,'').length / (SCRIPT[o.font] ? 3 : 6));
      const want = block ? shape(...flat(r.bm)) : shape(r.ref.d, r.ref.w, r.ref.h, r.ref.min, r.ref.cell);
      if (o.width && r.bm[0].length + E.margins(o).l + E.margins(o).r > o.width) return bad('too wide', true);
      let bm = E.thicken(r.bm, +o.thick || 0); const small = (+o.thick || 0) > 0 ? 'too thick for these letters' : 'too small';
      if (!block) { const got = shape(...flat(bm)); if (!same(got, want, slack)) return bad(small); if (r.err > E.ERR) return bad('too small'); }
      else if (o.thick) { if (!same(shape(...flat(bm)), want, 0)) return bad(small); }
      if (tech === 'overlay' || tech === 'inset') {
        const w = bm[0].length, pad = Math.max(3, o.pad) | 1, g = [...Array(pad).fill('0'.repeat(w+6)), ...bm.map(q => '000' + q.join('') + '000'), ...Array(pad).fill('0'.repeat(w+6))];
        const m = E.mosaic({grid: g, palette: [{},{}], b: 1, dirty: true});
        const cells = m.cells.slice().reverse().map(q => q.slice(1, -1)), got = shape(...flat(cells));
        if (!same(got, want, slack)) return bad(small);
        const ink = bm.reduce((v,q) => v + q.reduce((x,y) => x+y, 0), 0); if (m.changed / ink > E.CHG) return bad('too small');
      }
    }
    return {ok:true};
  };
  const res = await run(); if (fitMemo.size > 4000) fitMemo.clear(); fitMemo.set(key, res); return res;
};
// smallest letter height (rows) from here up where the font works and keeps working
E.fontMin = async (o, tech, alive) => {
  for (let h = o.height + 1; h <= 90; h++) { if (alive && !alive()) return null; const r = await E.fontFit({...o, height: h}, tech); if (r.hard) return 0; if (r.ok) return h; if (h % 4 === 0) await new Promise(q => setTimeout(q, 0)); }
  return 0;
};
// ---------- automatic layout: which words go on which line, and how tall each line is
const wMemo = new Map();
const lineWidth = async (o, s, h) => { // stitches across for one line at letter height h, no margins
  const key = JSON.stringify([s, h, o.font, o.spacing, o.autoSp, o.ratio, o.threshold, o.bold, o.smooth, o.odd]);
  if (!wMemo.has(key)) { const g = await E.textToGrid({...o, lines: [s], heights: null, height: h, pad: 0, padT: 0, padB: 0, padL: 0, padR: 0, width: 0, look: 'solid', thick: 0}); if (wMemo.size > 3000) wMemo.clear(); wMemo.set(key, g[0].length); }
  return wMemo.get(key);
};
// try every way to break the words into lines; keep the one with the biggest letters inside W x H
E.layout = async (o, W, H, fill) => {
  const words = o.text.split(/\s+/).filter(Boolean), n = words.length;
  if (n < 2 || n > 12) return null;
  const M = E.margins(o), Wi = W - M.l - M.r, Hi = H - M.t - M.b, h0 = 28; if (Wi < 5 || Hi < 5) return null;
  const gap = o.autoSp ? 0.35 : 0, fixedGap = o.autoSp ? 0 : o.lineGap;
  const cands = [], typed = o.text.split('\n').map(l => l.trim().split(/\s+/).filter(Boolean).join(' ')).filter(Boolean).join('\n');
  for (let mask = 0; mask < 1 << (n - 1); mask++) {
    const lines = []; let cur = [words[0]];
    for (let i = 1; i < n; i++) { if ((mask >> (i - 1)) & 1) { lines.push(cur.join(' ')); cur = [words[i]]; } else cur.push(words[i]); }
    lines.push(cur.join(' ')); const k = lines.length; if (k > 8) continue;
    const ws = []; for (const l of lines) ws.push(await lineWidth(o, l, h0));
    let hs;
    if (fill) { hs = ws.map(w => Wi * h0 / w); const sum = hs.reduce((a, b) => a + b, 0), need = sum + gap * (sum - Math.max(...hs)) + (k - 1) * fixedGap; if (need > Hi) { const f = (Hi - (k - 1) * fixedGap) / (sum + gap * (sum - Math.max(...hs))); hs = hs.map(v => v * f); } }
    else { const h = Math.min(Wi * h0 / Math.max(...ws), (Hi - (k - 1) * fixedGap) / (k + gap * (k - 1))); hs = lines.map(() => h); }
    const score = fill ? (Math.min(...hs) + 0.15 * hs.reduce((a, b) => a + b, 0) / k) : Math.min(...hs);
    const tall = hs.reduce((a, b) => a + b, 0) + (o.autoSp ? gap * (hs.reduce((a, b) => a + b, 0) - Math.max(...hs)) : (k - 1) * fixedGap); // rows the words take up
    cands.push({lines, hs, score, use: Math.min(1, tall / Hi), mine: lines.join('\n') === typed});
  }
  // the biggest letters win; when layouts are about as good (within 4%), keep the user's own line breaks, then use more of the height, then fewer lines
  const top = Math.max(...cands.map(c => c.score)), near = cands.filter(c => c.score >= top * 0.96);
  near.sort((a, b) => (b.mine - a.mine) || (b.use - a.use) || (a.lines.length - b.lines.length) || (b.score - a.score));
  return near[0];
};
// line heights that make every line the same width (short lines get bigger letters), then fit them inside W x H
E.fillHeights = async (o, lines, W, H, h, scale) => {
  if (lines.length < 2) return null;
  const ws = []; for (const l of lines) ws.push(l.trim() ? await lineWidth(o, l, h) : 0);
  const wide = Math.max(...ws); if (!wide) return null;
  let hs = ws.map(w => w ? Math.min(h * 3, h * wide / w) : h);
  if (W && H) { // grow or shrink as a group until it just fits
    const fits = async f => { const g = await E.textToGrid({...o, lines, heights: hs.map(v => v * f), width: 0}); return g[0].length <= W && g.length <= H; };
    let lo = 0.2, hi = 3; if (!(await fits(lo))) return hs.map(() => 5);
    for (let i = 0; i < 12; i++) { const mid = (lo + hi) / 2; if (await fits(mid)) lo = mid; else hi = mid; }
    hs = hs.map(v => v * lo);
  }
  if (scale && scale < 100) hs = hs.map(v => v * scale / 100);
  return hs.map(v => Math.max(o.font.startsWith('block') ? 7 : 5, Math.floor(v)));
};
// biggest letter height whose words fit inside W stitches x H rows (with the margin)
const fhMemo = new Map();
E.fitHeight = async (o, W, H) => {
  const key = JSON.stringify([o.odd, o.text, o.font, o.spacing, o.lineGap, o.pad, o.padT, o.padB, o.padL, o.padR, o.bold, o.threshold, o.ratio, o.smooth, o.thick, o.look, o.autoSp, W, H]);
  if (fhMemo.has(key)) return fhMemo.get(key);
  const fits = async h => { const g = await E.textToGrid({...o, height: h, width: 0}); return g[0].length <= W && g.length <= H; };
  const block = o.font.startsWith('block');
  let lo = block ? 7 : 5, hi = Math.min(120, H), best = 0;
  if (await fits(lo)) { best = lo; while (lo < hi) { const mid = Math.ceil((lo + hi) / 2); if (await fits(mid)) { best = mid; lo = mid; } else hi = mid - 1; } }
  if (fhMemo.size > 2000) fhMemo.clear(); fhMemo.set(key, best); return best;
};
// smallest letter height that reads clearly with this font (0 if none up to 90)
E.fontLeast = async (o, tech, alive) => {
  const block = o.font.startsWith('block');
  for (let h = block ? 7 : 5; h <= 90; h++) { if (alive && !alive()) return null; const r = await E.fontFit({...o, height: h, width: 0}, tech); if (r.hard) return 0; if (r.ok) return h; if (h % 4 === 0) await new Promise(q => setTimeout(q, 0)); }
  return 0;
};
// put a text grid in the middle of exactly W x H, background filling the rest
E.placeIn = (grid, W, H, odd) => { const out = grid.map(r => r.length < W ? r.padEnd(W, '0') : r.slice(0, W)); const extra = H - out.length; let top = Math.max(0, Math.floor(extra / 2)); if (odd && top % 2 === 1) top = top + 1 <= extra ? top + 1 : top - 1; top = Math.max(0, top); const blank = '0'.repeat(W); return [...Array(top).fill(blank), ...out, ...Array(Math.max(0, extra - top)).fill(blank)].slice(0, H); }; // mosaic: added rows come in pairs on top so the bands keep their odd heights
// empty rows and columns of one color around a chart
E.marginsOf = (grid, bg) => { const c = String(bg), H = grid.length, W = grid[0].length, rowE = r => [...grid[r]].every(x => x === c), colE = j => grid.every(r => r[j] === c); let t = 0, b = 0, l = 0, r = 0; while (t < H && rowE(t)) t++; if (t === H) return {t: H, b: 0, l: W, r: 0}; while (rowE(H-1-b)) b++; while (colE(l)) l++; while (colE(W-1-r)) r++; return {t, b, l, r}; };
function trim(bm){
  let top = 0, bot = bm.length - 1, l = Infinity, r = -1;
  const has = row => row.some(v => v);
  while (top < bm.length && !has(bm[top])) top++;
  while (bot > top && !has(bm[bot])) bot--;
  if (top > bot) return [[0]];
  for (let y = top; y <= bot; y++) bm[y].forEach((v,x) => { if (v) { l = Math.min(l,x); r = Math.max(r,x); } });
  return bm.slice(top, bot+1).map(row => row.slice(l, r+1));
}

// ---------- image to design
E.detectPitch = (gray, w, h) => {
  // gray: Float32Array; returns {cols, rows} estimate via autocorrelation of edge profiles
  const est = (len, get) => {
    const prof = new Float32Array(len);
    for (let i = 1; i < len; i++) prof[i] = get(i);
    let mean = 0; for (const v of prof) mean += v; mean /= len;
    for (let i = 0; i < len; i++) prof[i] -= mean;
    let best = 0, bp = 0;
    for (let p = 4; p < Math.min(80, len/3); p += 0.25) {
      let s = 0, cnt = 0;
      for (let i = 0; i + p < len; i++) { s += prof[i] * prof[Math.round(i+p)]; cnt++; }
      s /= cnt; if (s > best) { best = s; bp = p; }
    }
    return bp ? Math.round(len / bp) : 0;
  };
  const cols = est(w, x => { let s = 0; for (let y = 0; y < h; y += 2) s += Math.abs(gray[y*w+x] - gray[y*w+x-1]); return s; });
  const rows = est(h, y => { let s = 0; for (let x = 0; x < w; x += 2) s += Math.abs(gray[y*w+x] - gray[(y-1)*w+x]); return s; });
  return {cols, rows};
};
E.imageToGrid = (imgData, w, h, cols, rows, k) => {
  const samples = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const cx = Math.floor((c + 0.5) * w / cols), cy = Math.floor((r + 0.5) * h / rows);
    let R=0,G=0,B=0,n=0; const rad = Math.max(1, Math.floor(Math.min(w/cols, h/rows) * 0.2));
    for (let y = cy-rad; y <= cy+rad; y++) for (let x = cx-rad; x <= cx+rad; x++) {
      if (x<0||y<0||x>=w||y>=h) continue; const i = (y*w+x)*4; R+=imgData[i]; G+=imgData[i+1]; B+=imgData[i+2]; n++;
    }
    samples.push([R/n, G/n, B/n]);
  }
  // k-means
  let cents = [];
  const sorted = samples.slice().sort((a,b)=>(a[0]+a[1]+a[2])-(b[0]+b[1]+b[2]));
  for (let i = 0; i < k; i++) cents.push(sorted[Math.floor((i+0.5)*sorted.length/k)].slice());
  let assign = new Array(samples.length).fill(0);
  for (let it = 0; it < 15; it++) {
    samples.forEach((s,i) => { let bi = 0, bd = Infinity; cents.forEach((c,j) => { const d = (s[0]-c[0])**2+(s[1]-c[1])**2+(s[2]-c[2])**2; if (d < bd) { bd = d; bi = j; } }); assign[i] = bi; });
    const sums = cents.map(() => [0,0,0,0]);
    samples.forEach((s,i) => { const a = sums[assign[i]]; a[0]+=s[0]; a[1]+=s[1]; a[2]+=s[2]; a[3]++; });
    cents = cents.map((c,j) => sums[j][3] ? [sums[j][0]/sums[j][3], sums[j][1]/sums[j][3], sums[j][2]/sums[j][3]] : c);
  }
  const hex = c => '#' + c.map(v => Math.round(v).toString(16).padStart(2,'0')).join('');
  const grid = [];
  for (let r = 0; r < rows; r++) { let s = ''; for (let c = 0; c < cols; c++) s += assign[r*cols+c]; grid.push(s); }
  return {grid, palette: cents.map((c,i) => ({hex: hex(c), name: 'Color ' + (i+1)}))};
};

// ---------- resize helpers
E.pad = (grid, t, r, b, l, fill) => {
  const W = grid[0].length + l + r, f = String(fill);
  const line = f.repeat(W);
  return [...Array(t).fill(line), ...grid.map(row => f.repeat(l) + row + f.repeat(r)), ...Array(b).fill(line)];
};
E.trimEdges = (grid, t, r, b, l) => grid.slice(t, grid.length - b).map(row => row.slice(l, row.length - r));
E.scale = (grid, sx, sy) => {
  const out = [];
  for (const row of grid) { const s = Array.from(row).map(ch => ch.repeat(sx)).join(''); for (let i = 0; i < sy; i++) out.push(s); }
  return out;
};

window.Engine = E;
})();
