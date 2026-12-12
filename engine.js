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

// ---------- row steps
// Each technique returns rows bottom-up: {color: paletteIdx, label, steps:[[kind,text]], counts}
function runs(arr){ const out=[]; for (const t of arr){ if (out.length && out[out.length-1][0]===t) out[out.length-1][1]++; else out.push([t,1]); } return out; }

E.rows = (p, tech, opts) => {
  opts = opts || {};
  const lh = !!opts.leftHanded;
  const P = p.palette;
  if (tech === 'overlay' || tech === 'inset') {
    const m = E.mosaic(p), W = m.W, out = [];
    for (let k = 0; k < m.H; k++) {
      const color = k%2 ? m.b : m.a[k];
      const nm = P[color].name;
      if (k === 0) { out.push({color, steps:[['s',`With ${nm}, ch ${W+1}`,null],['s',`Sc in 2nd ch from hook and each ch across (${W} sc). Fasten off.`,[0,W-1]]], dc:0}); continue; }
      let ops = [];
      for (let j = 1; j < W-1; j++) ops.push(m.dc(k,j) ? 'd' : (tech === 'inset' && m.off(k,j) ? 'c' : 's'));
      if (!lh) ops.reverse();
      const rr = runs(ops);
      const colAt = i => lh ? 1 + i : W - 2 - i;
      const steps = [['s',`Join ${nm}, standing sc in first st`, lh ? [0,0] : [W-1,W-1]]];
      let i0 = 0;
      for (const [t,n] of rr) { const c1 = colAt(i0), c2 = colAt(i0+n-1); steps.push([t, t==='d' ? `dc ${n}` : t==='c' ? `ch ${n}, sk ${n}` : `sc ${n}`, [Math.min(c1,c2), Math.max(c1,c2)]]); i0 += n; }
      steps.push(['s','Sc in last st. Fasten off.', lh ? [W-1,W-1] : [0,0]]);
      out.push({color, steps, dc: ops.filter(x=>x==='d').length, ch: ops.filter(x=>x==='c').length});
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
    const st = p.stitch === 'hdc' ? 'hdc' : 'sc';
    if (k === 0) steps.push(['s', st === 'hdc' ? `With ${P[seq[0]].name}, ch ${W+2}. Hdc in 3rd ch from hook to start (the 2 skipped ch don't count).` : `With ${P[seq[0]].name}, ch ${W+1}. Sc in 2nd ch from hook to start.`, null]);
    else if (st === 'hdc') steps.push(['s', `Ch 2 (doesn't count as a stitch), turn. First hdc goes in the first stitch.`, null]);
    let i0 = 0; const colAt = i => rightToLeft ? W - 1 - i : i;
    for (const [c,n] of rr) { const c1 = colAt(i0), c2 = colAt(i0+n-1); steps.push(['s', `${P[c].name} ${st} ${n}`, [Math.min(c1,c2), Math.max(c1,c2)], c]); i0 += n; }
    out.push({color: seq[0], steps, dc: 0, dir: rightToLeft ? 'right to left' : 'left to right', colors: new Set(r).size});
  }
  return out;
};

// ---------- sizing
E.WEIGHTS = [
  {id:'thread10', name:'Crochet thread size 10', hook:'1.75 mm', sts:36, rows:40},
  {id:'fingering', name:'Fingering (1)', hook:'2.75 mm', sts:28, rows:32},
  {id:'sport', name:'Sport (2)', hook:'3.5 mm', sts:24, rows:27},
  {id:'dk', name:'DK (3)', hook:'4 mm', sts:20, rows:23},
  {id:'worsted', name:'Worsted (4)', hook:'5 mm', sts:16, rows:18},
  {id:'aran', name:'Aran (4)', hook:'5.5 mm', sts:15, rows:17},
  {id:'bulky', name:'Bulky (5)', hook:'6.5 mm', sts:12, rows:13},
  {id:'superbulky', name:'Super bulky (6)', hook:'9 mm', sts:8, rows:9}
];
// default gauge per 4 in for a technique (estimate)
E.gauge = (weightId, tech, p) => {
  const w = E.WEIGHTS.find(x => x.id === weightId) || E.WEIGHTS[3];
  if (tech === 'tapestry' && p && p.stitch === 'hdc') return {sts: +(w.sts*0.875).toFixed(1), rows: +(w.rows*0.855).toFixed(1)};
  if (tech === 'interlock') return {sts: +(w.sts/2).toFixed(1), rows: +(w.rows/2).toFixed(1)};
  if (tech === 'filet') return {sts: +(w.sts/3).toFixed(1), rows: +(w.rows/2).toFixed(1)};
  if (tech === 'overlay' || tech === 'inset') return {sts: w.sts, rows: +(w.rows*1.1).toFixed(1)};
  return {sts: w.sts, rows: w.rows};
};
E.chartSize = (p, tech) => {
  const H = p.grid.length, W = p.grid[0].length;
  if (tech === 'interlock') return {w: W, h: H};
  return {w: W, h: H};
};

// ---------- text to design
E.textToGrid = async (o) => {
  // o: {text, font, height (rows), spacing, lineGap, align, pad, width (0=auto), bold, threshold}
  const lines = o.text.split('\n');
  let bitmaps;
  if (o.font === 'block' || o.font === 'block-bold') {
    const s = Math.max(1, Math.round(o.height / 7));
    const sx = o.font === 'block-bold' ? s + Math.max(1, Math.round(s/2)) : s;
    bitmaps = lines.map(line => {
      const chars = Array.from(line.toUpperCase());
      const glyphs = chars.map(ch => window.BLOCK_FONT[ch] || window.BLOCK_FONT['?']);
      const rows = 7 * s; let width = 0;
      glyphs.forEach((g,i) => { width += g[0].length * sx + (i ? o.spacing : 0); });
      const bm = Array.from({length: rows}, () => new Array(Math.max(width,0)).fill(0));
      let x = 0;
      glyphs.forEach((g,i) => {
        if (i) x += o.spacing;
        for (let r = 0; r < 7; r++) for (let c = 0; c < g[r].length; c++) if (g[r][c] === '#')
          for (let yy = 0; yy < s; yy++) for (let xx = 0; xx < sx; xx++) bm[r*s+yy][x + c*sx + xx] = 1;
        x += g[0].length * sx;
      });
      return bm;
    });
  } else {
    const fam = o.font;
    try { await document.fonts.load(`80px "${fam}"`); } catch(e) {}
    const k = 8; // pixels per stitch when drawing
    const cvs = document.createElement('canvas'), cx = cvs.getContext('2d');
    bitmaps = lines.map(line => {
      cx.font = `100px "${fam}"`;
      const mH = cx.measureText('H');
      const capPx = mH.actualBoundingBoxAscent || 70;
      const size = 100 * (o.height * k) / capPx;
      cx.font = `${size}px "${fam}"`;
      const mt = cx.measureText(line || ' ');
      const asc = Math.ceil(mt.actualBoundingBoxAscent || size*0.8), desc = Math.ceil(mt.actualBoundingBoxDescent || size*0.2);
      const left = Math.ceil(mt.actualBoundingBoxLeft || 0), right = Math.ceil(mt.actualBoundingBoxRight || mt.width);
      const spaceExtra = o.spacing * k * Math.max(0, Array.from(line).length - 1);
      const wpx = left + right + spaceExtra + 2*k, hpx = asc + desc + 2;
      cvs.width = Math.max(k, wpx); cvs.height = Math.max(k, hpx);
      cx.fillStyle = '#fff'; cx.fillRect(0,0,cvs.width,cvs.height);
      cx.fillStyle = '#000'; cx.font = `${size}px "${fam}"`; cx.textBaseline = 'alphabetic';
      if (o.bold) { cx.strokeStyle = '#000'; cx.lineWidth = k * 0.9; }
      let x = left + k;
      if (o.spacing) {
        for (const ch of Array.from(line)) { cx.fillText(ch, x, asc + 1); if (o.bold) cx.strokeText(ch, x, asc + 1); x += cx.measureText(ch).width + o.spacing * k; }
      } else { cx.fillText(line, x, asc + 1); if (o.bold) cx.strokeText(line, x, asc + 1); }
      const img = cx.getImageData(0,0,cvs.width,cvs.height).data;
      const cols = Math.ceil(cvs.width / k), rows = Math.ceil(cvs.height / k);
      const bm = Array.from({length: rows}, () => new Array(cols).fill(0));
      const th = (o.threshold ?? 45) / 100;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        let dark = 0, n = 0;
        for (let y = r*k; y < Math.min((r+1)*k, cvs.height); y++) for (let xx = c*k; xx < Math.min((c+1)*k, cvs.width); xx++) { n++; if (img[(y*cvs.width+xx)*4] < 128) dark++; }
        bm[r][c] = n && dark/n >= th ? 1 : 0;
      }
      return trim(bm);
    });
  }
  // stack lines
  const lineW = bitmaps.map(b => b[0] ? b[0].length : 0);
  const contentW = Math.max(1, ...lineW);
  const pad = o.pad;
  const W = Math.max(o.width || 0, contentW + 2*pad);
  const out = [];
  const blank = () => new Array(W).fill(0);
  for (let i = 0; i < pad; i++) out.push(blank());
  bitmaps.forEach((bm, i) => {
    if (i) for (let g = 0; g < o.lineGap; g++) out.push(blank());
    const w = bm[0] ? bm[0].length : 0;
    let x0 = o.align === 'left' ? pad : o.align === 'right' ? W - pad - w : Math.floor((W - w)/2);
    for (const r of bm) { const row = blank(); r.forEach((v,j) => { if (v && x0+j >= 0 && x0+j < W) row[x0+j] = 1; }); out.push(row); }
  });
  for (let i = 0; i < pad; i++) out.push(blank());
  return out.map(r => r.join(''));
};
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
