(() => {
'use strict';
const E = window.Engine;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const app = $('#app');
const LS = 'crochetHub.v1';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => 'p' + Math.random().toString(36).slice(2, 10);
const TECH_KEYS = ['overlay', 'inset', 'interlock', 'tapestry', 'filet'];

// ---------------------------------------------------------------- state
let S = { patterns: [], links: [], progress: {}, ui: {}, settings: { syncUrl: '', weight: 'worsted', lh: false }, t: {} };
try { Object.assign(S, JSON.parse(localStorage.getItem(LS) || '{}')); } catch (e) {}
S.settings = Object.assign({ syncUrl: '', weight: 'worsted', lh: false }, S.settings);
const pending = new Set();
let saveTimer = null;
function persist() {
  try { localStorage.setItem(LS, JSON.stringify(S)); }
  catch (e) { toast('This browser is out of storage space. Set up Google Sheet sync in Settings to keep everything.'); }
}
function save(...keys) {
  keys.forEach(k => { S.t[k] = Date.now(); pending.add(k); });
  persist();
  clearTimeout(saveTimer); saveTimer = setTimeout(push, 1200);
}
const pat = id => S.patterns.find(p => p.id === id);
const keyFor = p => 'p:' + p.id;
const UI_DEF = { tech: 'overlay', tab: 'work', zoom: 0, marks: true, sv: false, back: false, turn: true, paint: 1, flip: true };
const ui = id => { const u = S.ui[id] || (S.ui[id] = {}); if (!('tech' in u)) { const p = S.patterns.find(x => x.id === id); if (p && p.defaultTech) u.tech = p.defaultTech; } for (const k in UI_DEF) if (!(k in u)) u[k] = UI_DEF[k]; return u; };
const prog = (id, tech) => { S.progress[id] = S.progress[id] || {}; return (S.progress[id][tech] = S.progress[id][tech] || { cur: 1, done: {}, steps: {} }); };

// ---------------------------------------------------------------- sync (Google Sheet web app)
const dot = $('#sync');
function syncState(s, title) { dot.className = 'sync ' + (s || ''); dot.title = title || ''; }
function valueFor(key) {
  if (key.startsWith('p:')) { const p = pat(key.slice(2)); return p ? { _t: S.t[key], data: p } : null; }
  if (key === 'index') return { _t: S.t[key], data: S.patterns.map(p => p.id) };
  if (key === 'links') return { _t: S.t[key], data: S.links };
  if (key === 'progress') return { _t: S.t[key], data: S.progress };
  if (key === 'stitches') return { _t: S.t[key], data: SB() };
  if (key === 'prefs') return { _t: S.t[key], data: { weight: S.settings.weight, lh: S.settings.lh, guide: S.settings.guide && { open: S.settings.guide.open, min: S.settings.guide.min, sec: S.settings.guide.sec } } };
  return null;
}
async function push() {
  const url = S.settings.syncUrl; if (!url || !pending.size) return;
  const items = [];
  for (const k of pending) { const v = valueFor(k); items.push(v ? { key: k, value: JSON.stringify(v) } : { key: k, remove: true }); }
  pending.clear();
  syncState('busy', 'Saving to your Google Sheet');
  try {
    await fetch(url, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ items }) });
    syncState('ok', 'Saved to your Google Sheet');
  } catch (e) { items.forEach(i => pending.add(i.key)); syncState('err', 'Could not reach your Google Sheet'); }
}
async function pull(showToast) {
  const url = S.settings.syncUrl; if (!url) { syncState('', 'Sync is off'); return false; }
  syncState('busy', 'Loading from your Google Sheet');
  try {
    const res = await fetch(url, { method: 'GET' });
    const js = await res.json();
    if (!js.ok) throw new Error(js.error || 'bad reply');
    const data = js.data || {}; let changed = false;
    const remoteIds = [];
    for (const [key, row] of Object.entries(data)) {
      let v; try { v = JSON.parse(row.value); } catch (e) { continue; }
      if (key.startsWith('p:')) remoteIds.push(key.slice(2));
      if ((v._t || 0) <= (S.t[key] || 0)) continue;
      S.t[key] = v._t; changed = true;
      if (key.startsWith('p:')) {
        const i = S.patterns.findIndex(p => p.id === v.data.id);
        if (i >= 0) S.patterns[i] = v.data; else S.patterns.push(v.data);
      } else if (key === 'links') S.links = v.data;
      else if (key === 'progress') S.progress = v.data;
      else if (key === 'stitches') S.stitches = v.data;
      else if (key === 'prefs') { const gd = v.data.guide; delete v.data.guide; Object.assign(S.settings, v.data); if (gd) Object.assign(G(), gd); }
      else if (key === 'index') {
        const order = v.data;
        S.patterns = S.patterns.filter(p => order.includes(p.id) || !remoteIds.includes(p.id));
        S.patterns.sort((a, b) => (order.indexOf(a.id) + 1 || 1e9) - (order.indexOf(b.id) + 1 || 1e9));
      }
    }
    persist(); syncState('ok', 'In sync with your Google Sheet');
    if (changed) { memo.clear(); render(); }
    if (showToast) toast(changed ? 'Loaded your latest changes' : 'Everything is already up to date');
    return true;
  } catch (e) { syncState('err', 'Could not reach your Google Sheet'); if (showToast) toast('Could not reach your Google Sheet. Check the link in Settings.'); return false; }
}

// ---------------------------------------------------------------- toast with undo
let toastTimer;
function toast(msg, undo) {
  const t = $('#toast'); t.hidden = false; t.innerHTML = `<span>${esc(msg)}</span>` + (undo ? '<button type="button">Undo</button>' : '');
  if (undo) $('button', t).onclick = () => { undo(); t.hidden = true; };
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, undo ? 7000 : 3500);
}

// ---------------------------------------------------------------- computed rows (memo)
const memo = new Map();
function rowsFor(p, tech) {
  const u = ui(p.id);
  const k = [p.id, p.v || 0, tech, S.settings.lh, u.turn].join('|');
  if (!memo.has(k)) memo.set(k, E.rows(p, tech, { leftHanded: S.settings.lh, turn: u.turn }));
  return memo.get(k);
}
function mosaicFor(p) {
  const k = [p.id, p.v || 0, 'mosaic'].join('|');
  if (!memo.has(k)) memo.set(k, E.mosaic(p));
  return memo.get(k);
}
function touch(p) { p.v = (p.v || 0) + 1; p.updated = Date.now(); }
function editGrid(p, grid, msg) {
  const before = { grid: p.grid, mosaic: p.mosaic, dirty: p.dirty };
  p.grid = grid; p.dirty = true; p.mosaic = null; touch(p); save(keyFor(p)); render();
  toast(msg, () => { Object.assign(p, before); touch(p); save(keyFor(p)); render(); });
}

// ---------------------------------------------------------------- drawing
function cellColor(p, tech, view) {
  // returns fn(rowTopDown, col) -> hex
  const P = p.palette.map(c => c.hex);
  if (tech === 'overlay' || tech === 'inset') {
    const m = mosaicFor(p), H = m.H;
    return (r, c) => {
      const k = H - 1 - r;
      if (view && view.sv) return P[k % 2 ? m.b : m.a[k]];
      return m.cells[k][c] ? P[m.b] : P[k % 2 ? m.a[Math.min(k + 1, H - 1)] : m.a[k]];
    };
  }
  if (tech === 'interlock') {
    const b = E.motifColor(p), a0 = E.mainColor(p), a = a0 === b ? (b === 0 ? 1 : 0) : a0;
    const W = p.grid[0].length;
    return (r, c) => {
      const cc = view && view.back ? W - 1 - c : c;
      let isB = +p.grid[r][cc] === b; if (view && view.back) isB = !isB;
      return P[isB ? b : a];
    };
  }
  if (tech === 'filet') {
    const bg = E.filetBg(p), y = E.filetYarn(p);
    const lum = h => { const v = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
    // light thread on a light chart would vanish: draw blocks dark enough to see
    const blockHex = Math.abs(lum(P[y]) - lum(P[bg])) < .25 ? (lum(P[bg]) > .5 ? '#5b4a63' : '#f2ece4') : P[y];
    return (r, c) => +p.grid[r][c] === bg ? P[bg] : blockHex;
  }
  return (r, c) => P[+p.grid[r][c]];
}
function drawChart(cv, p, tech, cs, view, rowFrom, rowTo, hl) {
  const H = p.grid.length, W = p.grid[0].length;
  rowFrom = rowFrom ?? 0; rowTo = rowTo ?? H - 1;
  const n = rowTo - rowFrom + 1, lab = hl && hl.noLabels ? 0 : 34;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.ceil((W * cs + lab) * dpr); cv.height = Math.ceil(n * cs * dpr);
  cv.style.width = (W * cs + lab) + 'px'; cv.style.height = (n * cs) + 'px';
  const cx = cv.getContext('2d'); cx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const col = cellColor(p, tech, view);
  const mos = (tech === 'overlay' || tech === 'inset') ? mosaicFor(p) : null;
  // mirror = draw the chart as seen from the back (left and right swap); row numbers stay on the right
  cx.save(); if (view && view.mirror) { cx.translate(W * cs, 0); cx.scale(-1, 1); }
  for (let r = rowFrom; r <= rowTo; r++) {
    const y = (r - rowFrom) * cs;
    for (let c = 0; c < W; c++) { cx.fillStyle = col(r, c); cx.fillRect(c * cs, y, cs, cs); }
  }
  if (cs >= 6) {
    cx.strokeStyle = 'rgba(0,0,0,.12)'; cx.lineWidth = 0.5; cx.beginPath();
    for (let c = 0; c <= W; c++) { cx.moveTo(c * cs, 0); cx.lineTo(c * cs, n * cs); }
    for (let r = 0; r <= n; r++) { cx.moveTo(0, r * cs); cx.lineTo(W * cs, r * cs); }
    cx.stroke();
  }
  if (mos && view && view.marks && !view.sv && cs >= 6) {
    const P = p.palette.map(c => c.hex), segs = tech === 'overlay' ? E.segs(p, mos) : null;
    for (let r = rowFrom; r <= rowTo; r++) {
      const k = H - 1 - r, y = (r - rowFrom) * cs;
      const inSeg = new Set();
      for (const q of segs ? segs[k] : []) { for (let c = q.c1; c <= q.c2; c++) inSeg.add(c); chartSeg(cx, q, y, cs, k % 2 ? 'rgba(255,255,255,.95)' : 'rgba(0,0,0,.7)'); }
      for (let c = 0; c < W; c++) {
        if (inSeg.has(c)) continue;
        if (mos.dc(k, c)) {
          cx.strokeStyle = k % 2 ? 'rgba(255,255,255,.85)' : 'rgba(0,0,0,.55)'; cx.lineWidth = Math.max(1, cs / 9);
          const q = cs * .25; cx.beginPath(); cx.moveTo(c * cs + q, y + q); cx.lineTo(c * cs + cs - q, y + cs - q); cx.moveTo(c * cs + cs - q, y + q); cx.lineTo(c * cs + q, y + cs - q); cx.stroke();
        } else if (mos.off(k, c)) {
          cx.fillStyle = P[k % 2 ? mos.b : mos.a[k]];
          if (tech === 'inset') { cx.strokeStyle = cx.fillStyle; cx.lineWidth = Math.max(1, cs / 8); cx.beginPath(); cx.arc(c * cs + cs / 2, y + cs / 2, cs * .22, 0, 7); cx.stroke(); }
          else { cx.beginPath(); cx.arc(c * cs + cs / 2, y + cs / 2, Math.max(1, cs * .17), 0, 7); cx.fill(); }
        }
      }
    }
  }
  if (hl && hl.fadeOthers && hl.row != null) { // every row but the one being worked is faded
    cx.fillStyle = getComputedStyle(cv.parentNode).backgroundColor || '#fff'; cx.globalAlpha = .6;
    const y = (hl.row - rowFrom) * cs; if (y > 0) cx.fillRect(0, 0, W * cs, y); cx.fillRect(0, y + cs, W * cs, (rowTo - rowFrom + 1) * cs - y - cs); cx.globalAlpha = 1;
  }
  if (hl) {
    if (hl.row != null && hl.row >= rowFrom && hl.row <= rowTo) {
      const y = (hl.row - rowFrom) * cs; cx.strokeStyle = '#e2643c'; cx.lineWidth = Math.max(2, cs / 4); cx.strokeRect(1, y, W * cs - 2, cs);
      if (hl.cols) { cx.fillStyle = 'rgba(226,100,60,.35)'; cx.fillRect(hl.cols[0] * cs, y - 2, (hl.cols[1] - hl.cols[0] + 1) * cs, cs + 4); cx.strokeStyle = '#e2643c'; cx.lineWidth = 2; cx.strokeRect(hl.cols[0] * cs, y - 2, (hl.cols[1] - hl.cols[0] + 1) * cs, cs + 4); }
    }
  }
  if (hl && hl.fadeAbove != null) { cx.fillStyle = getComputedStyle(cv.parentNode).backgroundColor || '#fff'; cx.globalAlpha = .62; const yy = Math.max(0, hl.fadeAbove - rowFrom) * cs; if (yy > 0) cx.fillRect(0, 0, W * cs, yy); cx.globalAlpha = 1; }
  cx.restore();
  const ink = getComputedStyle(document.body).color;
  cx.fillStyle = ink; cx.font = `${Math.max(9, Math.min(12, cs * .9))}px Outfit, sans-serif`; cx.textBaseline = 'middle';
  const every = cs < 5 ? 10 : cs < 9 ? 5 : 1;
  if (!(hl && hl.noLabels)) for (let r = rowFrom; r <= rowTo; r++) { const num = H - r; if (num % every === 0 || num === 1 || (hl && hl.row === r)) { cx.fillStyle = hl && hl.row === r ? '#e2643c' : ink; cx.fillText(num, W * cs + 5, (r - rowFrom) * cs + cs / 2); } }
  return { cs, lab };
}
// Stitch bank symbols on the chart: numbers for dc in one stitch, slashes for skips, long lines for diagonals
function chartSeg(cx, q, y, cs, ink) {
  const X = c => c * cs, ln = pts => { cx.beginPath(); pts.forEach(([a, b], i) => i ? cx.lineTo(a, b) : cx.moveTo(a, b)); cx.stroke(); };
  cx.strokeStyle = cx.fillStyle = ink; cx.lineWidth = Math.max(1, cs / 9);
  const base = new Set(q.els.filter(e => e.b != null).map(e => e.b));
  if (/diagonal/.test(q.id)) {
    const sc = q.els.find(e => e.sc != null).sc, d = q.dir, bx = X(sc) + cs / 2;
    const far = q.els.filter(e => e.t != null).reduce((m, e) => d > 0 ? Math.max(m, e.t) : Math.min(m, e.t), q.els[1].t);
    ln([[bx, y + cs * .25], [bx, y + cs * .8], [d > 0 ? X(far) + cs * .9 : X(far) + cs * .1, y + cs * .1]]);
    return;
  }
  cx.font = `600 ${Math.round(cs * .8)}px Outfit, sans-serif`; cx.textAlign = 'center'; cx.textBaseline = 'middle';
  for (let c = q.c1; c <= q.c2; c++) if (base.has(c)) cx.fillText(q.n, X(c) + cs / 2, y + cs * .55); else { const s = c > Math.max(...base) ? 1 : -1; ln([[X(c) + cs * (s > 0 ? .7 : .3), y + cs * .2], [X(c) + cs * (s > 0 ? .3 : .7), y + cs * .8]]); }
  cx.textAlign = 'left';
}
function thumb(cv, p) {
  const H = p.grid.length, W = p.grid[0].length, P = p.palette.map(c => c.hex);
  cv.width = W; cv.height = H; const cx = cv.getContext('2d');
  const img = cx.createImageData(W, H);
  const rgb = P.map(h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) { const v = rgb[+p.grid[r][c]] || [200, 200, 200], i = (r * W + c) * 4; img.data[i] = v[0]; img.data[i + 1] = v[1]; img.data[i + 2] = v[2]; img.data[i + 3] = 255; }
  cx.putImageData(img, 0, 0);
}

// ---------------------------------------------------------------- reorder by dragging a handle
function sortable(container, itemSel, onDone) {
  $$('.handle', container).forEach(h => {
    h.addEventListener('pointerdown', ev => {
      const item = h.closest(itemSel); if (!item) return;
      ev.preventDefault(); item.classList.add('dragging');
      const move = e => {
        const el = document.elementFromPoint(e.clientX, e.clientY); const over = el && el.closest(itemSel);
        if (!over || over === item || over.parentNode !== container) return;
        const r = over.getBoundingClientRect();
        const after = (container.classList.contains('lib') || container.classList.contains('bank')) ? (e.clientX > r.left + r.width / 2 || e.clientY > r.bottom) : e.clientY > r.top + r.height / 2;
        container.insertBefore(item, after ? over.nextSibling : over);
      };
      const up = () => { item.classList.remove('dragging'); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); onDone($$(itemSel, container).map(x => x.dataset.id)); };
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    });
  });
}
// tap-to-rename in place; saves when you tap off or press Enter
function editable(el, onSave) {
  el.contentEditable = 'plaintext-only'; if (el.contentEditable !== 'plaintext-only') el.contentEditable = 'true';
  el.spellcheck = false;
  el.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); el.blur(); } });
  el.addEventListener('blur', () => { const v = el.textContent.trim(); if (v) onSave(v); else el.textContent = el.dataset.old || ''; });
  el.addEventListener('focus', () => { el.dataset.old = el.textContent; });
}

// ---------------------------------------------------------------- router
const nav = () => { const h = location.hash.replace(/^#\/?/, ''); return h.split('/'); };
window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });
function render() {
  const [a, b, c] = nav();
  $$('.topnav a').forEach(x => x.classList.toggle('on', (x.dataset.nav === 'lib' && !a) || (a === 'new' && x.dataset.nav === b) || x.dataset.nav === a));
  if (a === 'p' && pat(b)) return renderPattern(pat(b), c);
  if (a === 'new' && b === 'text') return renderText();
  if (a === 'new' && b === 'image') return renderImage();
  if (a === 'new' && b === 'filet') return renderFilet();
  if (a === 'settings') return renderSettings();
  if (a === 'howto') return renderHowto(b);
  if (a === 'stitches') return b && stitch(b) ? renderStitch(stitch(b)) : renderStitches();
  renderLibrary();
}

// ---------------------------------------------------------------- library
function pctDone(p) {
  const u = ui(p.id), pr = (S.progress[p.id] || {})[u.tech]; if (!pr) return 0;
  const total = u.tech === 'interlock' ? p.grid.length * 2 : p.grid.length;
  return Math.round(Object.values(pr.done).filter(Boolean).length / total * 100);
}
function renderLibrary() {
  document.title = 'Crochet Hub';
  app.innerHTML = `
  <h1>Your patterns</h1>
  <p class="mut"><a href="#/howto">How to use Crochet Hub</a></p>
  <div class="row" style="margin:12px 0 18px">
    <a class="btn pri" href="#/new/text">New from text</a>
    <a class="btn" href="#/new/image">New from chart image</a>
    <a class="btn" href="#/new/filet">New filet design</a>
    <button class="btn" type="button" id="blank">Blank grid</button>
  </div>
  <div class="lib" id="lib">${S.patterns.map(p => `
    <article class="pcard" data-id="${esc(p.id)}">
      <canvas aria-label="Open ${esc(p.name)}" data-open="${esc(p.id)}"></canvas>
      <div class="tools"><span class="handle" aria-label="Drag to reorder" title="Drag to reorder">⋮⋮</span><button class="x" type="button" data-del="${esc(p.id)}" aria-label="Remove ${esc(p.name)}">×</button></div>
      <div class="meta"><span class="nm" data-name="${esc(p.id)}">${esc(p.name)}</span>
        <span class="small mut">${p.grid[0].length} × ${p.grid.length} · ${p.palette.length} colors · ${E.TECHS[ui(p.id).tech].short}</span>
        <div class="bar-p" aria-label="${pctDone(p)}% done"><i style="width:${pctDone(p)}%"></i></div></div>
    </article>`).join('')}</div>
  ${S.patterns.length ? '' : '<p class="note">Start with text or a chart image above.</p>'}
  <h2>Saved links</h2>
  <div class="links" id="links">${linkItems(S.links)}</div>
  <form class="row" id="addlink" style="margin-top:10px">
    <input class="grow" name="t" placeholder="Title" aria-label="Link title" style="flex:1 1 140px;min-height:44px;padding:0 10px;border-radius:10px;border:1px solid var(--ln);background:var(--paper)">
    <input name="u" type="url" placeholder="https://" aria-label="Link address" style="flex:2 1 200px;min-height:44px;padding:0 10px;border-radius:10px;border:1px solid var(--ln);background:var(--paper)">
    <button class="btn" type="submit">Add link</button>
  </form>`;
  $$('canvas[data-open]').forEach(cv => { thumb(cv, pat(cv.dataset.open)); cv.onclick = () => location.hash = '#/p/' + cv.dataset.open; });
  $$('[data-name]').forEach(el => editable(el, v => { const p = pat(el.dataset.name); p.name = v; touch(p); save(keyFor(p)); }));
  $$('[data-del]').forEach(b => b.onclick = () => {
    const i = S.patterns.findIndex(p => p.id === b.dataset.del), p = S.patterns[i];
    S.patterns.splice(i, 1); save('p:' + p.id, 'index'); renderLibrary();
    toast(`Removed ${p.name}`, () => { S.patterns.splice(i, 0, p); save(keyFor(p), 'index'); renderLibrary(); });
  });
  sortable($('#lib'), '.pcard', ids => { S.patterns.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)); save('index'); });
  wireLinks($('#links'), S.links, () => save('links'), renderLibrary);
  $('#addlink').onsubmit = e => { e.preventDefault(); const f = e.target; const u = f.u.value.trim(); if (!u) { f.u.focus(); return; } S.links.push({ id: uid(), title: f.t.value.trim() || u, url: u }); save('links'); renderLibrary(); };
  $('#blank').onclick = () => { const p = newPattern('Blank grid', Array(40).fill('0'.repeat(60)), [{ hex: '#f2ece4', name: 'Background' }, { hex: '#7b3f6e', name: 'Motif' }]); ui(p.id).tab = 'chart'; ui(p.id).edit = true; location.hash = '#/p/' + p.id + '/chart'; };
}
function linkItems(list) {
  return list.map(l => `<div class="link" data-id="${esc(l.id)}"><span class="handle" aria-label="Drag to reorder">⋮⋮</span>
    <div class="body"><span class="t" data-lt="${esc(l.id)}">${esc(l.title)}</span><a class="u" href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.url)}</a></div>
    <button class="x" type="button" data-ld="${esc(l.id)}" aria-label="Remove link">×</button></div>`).join('');
}
function wireLinks(box, list, saveFn, rerender) {
  $$('[data-lt]', box).forEach(el => editable(el, v => { list.find(l => l.id === el.dataset.lt).title = v; saveFn(); }));
  $$('[data-ld]', box).forEach(b => b.onclick = () => { const i = list.findIndex(l => l.id === b.dataset.ld), l = list[i]; list.splice(i, 1); saveFn(); rerender(); toast('Link removed', () => { list.splice(i, 0, l); saveFn(); rerender(); }); });
  sortable(box, '.link', ids => { list.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)); saveFn(); });
}
function newPattern(name, grid, palette, extra) {
  const p = Object.assign({ id: uid(), name, grid, palette, notes: '', links: [], created: Date.now(), v: 1, dirty: true }, extra || {});
  S.patterns.unshift(p); save(keyFor(p), 'index'); return p;
}

// ---------------------------------------------------------------- pattern view
const TECH_NOTE = {
  overlay: 'Right side only, one color per row. Cut the yarn at the end of each row. sc = back loop only. dc = front loop of the matching stitch 2 rows below. First and last stitch: sc through both loops.',
  inset: 'Right side only, one color per row. sc = through both loops. "ch n, sk n" leaves gaps; the next row of the other color works its dc into those skipped stitches 2 rows below, in front of the chains. Best for designs without big solid areas; use overlay for those.',
  interlock: 'Two filet meshes (dc, ch 1 per square), one per color, woven together. Each chart row = one row of each mesh. Front = work that square in front of the other mesh; back = behind it. The back of the blanket shows the design mirrored with the colors swapped.',
  tapestry: 'Change colors mid-row and carry the unused yarn inside your stitches. Every square can be any color in the palette.',
  filet: 'One yarn or thread. Every square is a dc plus 2 more stitches: a block fills them with 2 dc, a space is ch 2. Each row is 3 stitches per square plus 1. Turn at the end of every row; ch 3 starts a row that begins with a block, ch 5 a row that begins with a space.'
};
function techWarn(p, tech) {
  const n = p.palette.length;
  if (tech === 'interlock' && n > 2) return `Interlocking uses 2 colors. ${esc(p.palette[E.motifColor(p)].name)} is the motif; every other color becomes ${esc(p.palette[E.mainColor(p) === E.motifColor(p) ? 0 : E.mainColor(p)].name)}. Change the motif color in the Chart tab.`;
  if ((tech === 'overlay' || tech === 'inset') && n > 2) return `Mosaic shows 2 colors per row. ${esc(p.palette[E.motifColor(p)].name)} is the motif color on every other row; the background rows use each row's main color, so background colors become horizontal bands.`;
  if (tech === 'filet' && n > 2) return `Filet uses one yarn. ${esc(p.palette[E.filetBg(p)].name)} squares are open spaces; every other color becomes a solid block. Change which color is open in the Chart tab.`;
  return '';
}
function renderPattern(p, tabArg) {
  const u = ui(p.id); if (tabArg) u.tab = tabArg;
  document.title = p.name + ' · Crochet Hub';
  const tech = u.tech;
  const mosaicInfo = (tech === 'overlay' || tech === 'inset') ? mosaicFor(p) : null;
  app.innerHTML = `
  <div class="phead"><a class="btn sm" href="#/">Library</a><h1 id="pname">${esc(p.name)}</h1></div>
  <div class="row small mut">${p.grid[0].length} × ${p.grid.length} · ${p.palette.map(c => `<span class="chip" style="padding:2px 8px;font-size:13px"><i style="background:${esc(c.hex)};width:12px;height:12px"></i>${esc(c.name)}</span>`).join(' ')}</div>
  <div class="techs" role="group" aria-label="Technique">${TECH_KEYS.map(k => `<button type="button" data-tech="${k}" aria-pressed="${k === tech}" title="${E.TECHS[k].name}">${E.TECHS[k].short}</button>`).join('')}</div>
  <p class="small"><a href="#/howto/${tech}">How ${E.TECHS[tech].name.toLowerCase()} works</a> · <button type="button" class="linkbtn" data-guide="${tech}">Keep the guide open while I work</button>${techWarn(p, tech) ? ` · <span class="mut">${techWarn(p, tech)}</span>` : ''}${mosaicInfo && mosaicInfo.changed ? ` · <span class="mut">${mosaicInfo.changed} squares adjusted for mosaic</span>` : ''}</p>
  <nav class="tabs">${['work', 'mockup', 'chart', 'size', 'notes'].map(t => `<a href="#/p/${esc(p.id)}/${t}" class="${u.tab === t ? 'on' : ''}">${{ work: 'Work', mockup: 'Mockup', chart: 'Chart', size: 'Size', notes: 'Notes and print' }[t]}</a>`).join('')}</nav>
  <div id="tab"></div>`;
  editable($('#pname'), v => { p.name = v; touch(p); save(keyFor(p)); });
  $$('[data-tech]').forEach(b => b.onclick = () => { u.tech = b.dataset.tech; persist(); const g = G(); if (g.open && TECH_KEYS.includes(g.sec) && g.sec !== u.tech) { g.sec = u.tech; saveGuide(); renderGuide(); } renderPattern(p); });
  ({ work: tabWork, mockup: tabMock, chart: tabChart, size: tabSize, notes: tabNotes }[u.tab] || tabWork)(p, $('#tab'));
}

// ----- Work tab
const lastSide = {};
// keyboard for the Work tab (set by tabWork, used only while its steps are on screen)
let workKeys = null;
document.addEventListener('keydown', e => {
  if (!workKeys || !document.body.contains(workKeys.box) || !$('#steps')) return;
  const el = e.target, typing = el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
  if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); workKeys.checkNext(); }
  else if (e.key === 'Backspace') { e.preventDefault(); workKeys.undoLast(); }
  else if (e.key === 'ArrowRight') { e.preventDefault(); workKeys.next(); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); workKeys.prev(); }
}, true);
function tabWork(p, box) {
  const u = ui(p.id), tech = u.tech, rows = rowsFor(p, tech), pr = prog(p.id, tech);
  const N = rows.length; pr.cur = Math.min(Math.max(1, pr.cur), N);
  const k = pr.cur - 1, row = rows[k];
  const skey = pr.cur + (S.settings.lh ? 'L' : 'R') + (tech === 'tapestry' && u.turn ? 't' : '');
  const on = pr.steps[skey] || [];
  const nextIdx = row.steps.findIndex((_, i) => !on.includes(i));
  const H = p.grid.length;
  const chartRowTD = tech === 'interlock' ? H - row.chartRow : H - 1 - k; // top-down index of the chart row
  const P = p.palette;
  // which side of the fabric faces you: rows worked back and forth show the back on every other row
  const turns = (tech === 'tapestry' && u.turn) || tech === 'inset' || tech === 'filet';
  const backRow = turns && k % 2 === 1, mirror = backRow && u.flip;
  const sideKey = p.id + '|' + tech, flipped = lastSide[sideKey] != null && lastSide[sideKey] !== mirror; lastSide[sideKey] = mirror;
  const doneCount = Object.values(pr.done).filter(Boolean).length;
  const label = tech === 'interlock' ? `Chart row ${row.chartRow} · ${esc(P[row.color].name)} mesh` : `${esc(P[row.color].name)}${(tech === 'overlay' || tech === 'inset') ? (k % 2 ? ' (motif)' : ' (background)') : ''}`;
  const counts = tech === 'overlay' || tech === 'inset'
    ? (k === 0 ? `${p.grid[0].length} sc` : `${p.grid[0].length} sts: ${row.dc} dc${tech === 'inset' ? `, ${row.ch} ch-sk` : ''}, all in ${esc(P[row.color].name)}`)
    : tech === 'tapestry' ? `${p.grid[0].length} ${E.STITCHES[p.stitch] ? p.stitch : 'sc'} in ${row.colors} color${row.colors > 1 ? 's' : ''}, working ${row.dir}`
    : tech === 'filet' ? `${p.grid[0].length} squares (${p.grid[0].length * 3 + 1} sts): ${row.blocks} block${row.blocks === 1 ? '' : 's'}, ${row.spaces} space${row.spaces === 1 ? '' : 's'}, working ${row.dir}` : `${p.grid[0].length} squares`;
  box.innerHTML = `
  <div class="work">
    <div class="card rowcard">
      <div class="row"><span class="rn">${tech === 'interlock' ? 'Step' : 'Row'} ${pr.cur}</span><span class="mut">of ${N}</span>
        <span class="chip"><i style="background:${esc(P[row.color].hex)}"></i>${label}</span></div>
      ${turns ? `<div class="side ${backRow ? 'bk' : 'fr'}"><span class="sidedot"></span>${backRow ? `Back side facing you${u.flip ? '. The picture is flipped to match.' : '.'}` : 'Front side facing you.'}</div>` : ''}
      <div class="whole${flipped ? ' flipnow' : ''}" id="wholebox"><canvas id="whole" role="img" aria-label="The whole piece${mirror ? ', flipped to show the back' : ''}. Finished rows are bright, the current row is outlined."></canvas></div>
      <div class="strip" id="stripbox" style="margin-top:10px"><canvas id="strip"></canvas></div>
      <div class="steps" role="list" id="steps">${row.steps.map(([t, txt, , c], i) => `<button type="button" role="listitem" class="stp ${t}${on.includes(i) ? ' on' : ''}${i === nextIdx ? ' next' : ''}" data-i="${i}" aria-pressed="${on.includes(i)}"><span class="bx">${on.includes(i) ? '✓' : ''}</span><span class="n">${i + 1}</span>${c != null ? `<span class="sw" style="background:${esc(P[c].hex)}"></span>` : ''}${esc(txt)}</button>`).join('')}</div>
      <p class="small mut">${counts}. Steps checked: ${on.length} of ${row.steps.length}.${S.settings.lh ? ' Left-handed: reading left to right.' : ''}</p>
      ${row.special && row.special.length ? `<p class="small">Special stitches in this row: ${row.special.map(id => `<button type="button" class="linkbtn" data-guide="st:${esc(id)}">${esc((stitch(id) || { name: id }).name)}</button>`).join(', ')}. Tap one to see how.</p>` : ''}
      ${tech === 'tapestry' ? `<label class="tg"><input type="checkbox" id="turn" ${u.turn ? 'checked' : ''}> Turn each row (back and forth)</label>` : ''}
      ${turns ? `<label class="tg"><input type="checkbox" id="flip" ${u.flip ? 'checked' : ''}> Flip the picture on back-side rows</label>` : ''}
      <div class="prog"><i style="width:${doneCount / N * 100}%"></i></div>
      <p class="small mut">${doneCount} of ${N} ${tech === 'interlock' ? 'mesh rows' : 'rows'} done</p>
    </div>
  </div>
  <div class="dock">
    <button class="btn" type="button" id="pv">Prev</button>
    <button class="btn" type="button" id="nx">Next</button>
    <label class="small mut row" style="gap:6px"><span class="golbl">Go to</span> <input id="jr" type="number" min="1" max="${N}" inputmode="numeric" placeholder="${pr.cur}" aria-label="Go to ${tech === 'interlock' ? 'step' : 'row'}"></label>
    <span class="grow"></span>
    <button class="btn" type="button" id="dn">${pr.done[pr.cur] ? 'Uncheck row' : 'Row done'}</button>
    <button class="btn pri" type="button" id="cknext" title="Enter or Space">${nextIdx >= 0 ? `Check step ${nextIdx + 1}` : pr.cur < N ? 'Next row' : 'All rows done'} <span class="kbd">Enter</span></button>
  </div>
  <p class="small mut keyhelp">Keyboard: <span class="kbd">Enter</span> or <span class="kbd">Space</span> checks the next step (and moves to the next row once the row is done), <span class="kbd">Backspace</span> unchecks the last one, <span class="kbd">←</span> <span class="kbd">→</span> change rows.</p>`;
  // strip around the current chart row
  const span = 5, from = Math.max(0, chartRowTD - span), to = Math.min(H - 1, chartRowTD + span);
  const nxt = row.steps[nextIdx >= 0 ? nextIdx : row.steps.length - 1];
  const view = { marks: u.marks, sv: false, mirror };
  const W = p.grid[0].length;
  const cs = Math.max(8, Math.min(16, Math.floor(($('#stripbox').clientWidth - 40) / W)));
  drawChart($('#strip'), p, tech, cs, view, from, to, { row: chartRowTD, cols: nxt && nxt[2], fadeOthers: true });
  if (nxt && nxt[2]) { const c0 = mirror ? W - 1 - nxt[2][1] : nxt[2][0], sb = $('#stripbox'); sb.scrollLeft = Math.max(0, c0 * cs - sb.clientWidth / 2 + (nxt[2][1] - nxt[2][0]) * cs / 2); }
  // whole piece: rows not worked yet are faded, the current row outlined
  const wcs = Math.max(1, Math.min(10, Math.floor(($('#wholebox').clientWidth - 40) / W), Math.floor(240 / H)));
  drawChart($('#whole'), p, tech, wcs, { marks: false, sv: false, mirror }, 0, H - 1, { row: chartRowTD, noLabels: true, fadeAbove: tech === 'interlock' ? null : chartRowTD });
  $('#whole').onclick = () => { location.hash = '#/p/' + p.id + '/chart'; };
  $('#strip').onclick = () => { location.hash = '#/p/' + p.id + '/chart'; };
  const go = n => { pr.cur = Math.min(Math.max(1, n), N); save('progress'); tabWork(p, box); };
  $('#pv').onclick = () => go(pr.cur - 1);
  $('#nx').onclick = () => go(pr.cur + 1);
  $('#jr').onchange = e => { const v = Math.round(+e.target.value); if (v >= 1 && v <= N) go(v); };
  $('#dn').onclick = () => { pr.done[pr.cur] = !pr.done[pr.cur]; pr.steps[skey] = pr.done[pr.cur] ? row.steps.map((_, i) => i) : []; save('progress'); if (pr.done[pr.cur] && pr.cur < N) go(pr.cur + 1); else tabWork(p, box); };
  // one-key working: check the next step, or go on to the next row when this one is done
  const checkNext = () => {
    if (nextIdx >= 0) { const list = [...(pr.steps[skey] || []), nextIdx]; pr.steps[skey] = list; pr.done[pr.cur] = list.length === row.steps.length; save('progress'); tabWork(p, box); }
    else if (pr.cur < N) go(pr.cur + 1);
  };
  const undoLast = () => { const list = pr.steps[skey] || []; if (!list.length) return; pr.steps[skey] = list.slice(0, -1); pr.done[pr.cur] = false; save('progress'); tabWork(p, box); };
  $('#cknext').onclick = checkNext;
  workKeys = { checkNext, undoLast, prev: () => go(pr.cur - 1), next: () => go(pr.cur + 1), box };
  $('#steps').onclick = e => {
    const b = e.target.closest('.stp'); if (!b) return; const i = +b.dataset.i;
    let list = pr.steps[skey] || []; list = list.includes(i) ? list.filter(x => x !== i) : [...list, i];
    pr.steps[skey] = list; pr.done[pr.cur] = list.length === row.steps.length; save('progress'); tabWork(p, box);
    const nb = $(`.stp.next`); if (nb) nb.focus({ preventScroll: true });
  };
  const t = $('#turn'); if (t) t.onchange = () => { u.turn = t.checked; persist(); tabWork(p, box); };
  const f = $('#flip'); if (f) f.onchange = () => { u.flip = f.checked; persist(); tabWork(p, box); };
}

// ----- Chart tab
let paintUndo = null;
function tabChart(p, box) {
  const u = ui(p.id), tech = u.tech, H = p.grid.length, W = p.grid[0].length;
  const isMos = tech === 'overlay' || tech === 'inset';
  const fit = Math.max(2, Math.floor((Math.min(app.clientWidth, 1180) - 50) / W));
  const cs = u.zoom || fit;
  box.innerHTML = `
  <div class="tools">
    <label class="tg">Zoom <input type="range" id="zm" min="2" max="24" step="1" value="${cs}" style="width:140px;accent-color:var(--acc)"></label>
    ${isMos ? `<label class="tg"><input type="checkbox" id="mk" ${u.marks ? 'checked' : ''}> X and dot marks</label><label class="tg"><input type="checkbox" id="sv" ${u.sv ? 'checked' : ''}> Stitch view (yarn per row)</label>` : ''}
    ${tech === 'overlay' ? `<label class="tg"><input type="checkbox" id="csp" ${p.special ? 'checked' : ''}> Special stitches</label>` : ''}
    ${tech === 'interlock' ? `<label class="tg"><input type="checkbox" id="bk" ${u.back ? 'checked' : ''}> Show the back</label>` : ''}
    <label class="tg"><input type="checkbox" id="ed" ${u.edit ? 'checked' : ''}> Edit design</label>
  </div>
  ${u.edit ? `<div class="card" style="margin-bottom:12px">
    <div class="pal" id="pal">${p.palette.map((c, i) => `<div class="swatch ${u.paint === i ? 'sel' : ''}" data-pi="${i}"><input type="color" value="${esc(c.hex)}" data-ci="${i}" aria-label="Change ${esc(c.name)}"><span class="nm" data-cn="${i}">${esc(c.name)}</span>${p.palette.length > 2 ? `<button class="x" type="button" data-cx="${i}" aria-label="Remove ${esc(c.name)}">×</button>` : ''}</div>`).join('')}
      <button class="btn sm" type="button" id="addc">Add color</button></div>
    <div class="row" style="margin-top:10px"><button class="btn sm" type="button" id="undo">Undo last stroke</button>
      <label class="tg"><input type="checkbox" id="mir" ${u.mirror ? 'checked' : ''}> Mirror left and right</label>
      <label class="tg"><input type="checkbox" id="mirv" ${u.mirrorV ? 'checked' : ''}> Mirror top and bottom</label>
      <button class="btn sm" type="button" id="bord">Add a border</button>
      ${tech === 'filet' ? '<button class="btn sm" type="button" id="inv">Swap blocks and spaces</button>' : ''}</div>
  </div>` : ''}
  ${tech === 'filet' && p.palette.length >= 2 ? `<label class="field" style="max-width:320px;margin-bottom:10px">Open squares (spaces) are
    <select id="fbg">${p.palette.map((c, i) => `<option value="${i}" ${E.filetBg(p) === i ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>` : ''}
  ${(p.palette.length > 2 && tech !== 'filet') || isMos || tech === 'interlock' ? `<label class="field" style="max-width:320px;margin-bottom:10px">Motif color (mosaic and interlocking)
    <select id="motif">${p.palette.map((c, i) => `<option value="${i}" ${E.motifColor(p) === i ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>` : ''}
  <div class="chartwrap" id="cw"><canvas id="cv"></canvas></div>
  <p class="small"><a href="#/howto/chart">Reading the chart</a></p>`;
  const cv = $('#cv');
  const draw = () => drawChart(cv, p, tech, u.zoom || fit, { marks: u.marks, sv: u.sv, back: u.back }, 0, H - 1, { row: tech === 'interlock' ? H - Math.ceil(prog(p.id, tech).cur / 2) : H - prog(p.id, tech).cur });
  draw();
  $('#zm').oninput = e => { u.zoom = +e.target.value; persist(); draw(); };
  const mk = $('#mk'); if (mk) mk.onchange = () => { u.marks = mk.checked; persist(); draw(); };
  const sv = $('#sv'); if (sv) sv.onchange = () => { u.sv = sv.checked; persist(); draw(); };
  const csp = $('#csp'); if (csp) csp.onchange = () => setSpecial(p, csp.checked);
  const bk = $('#bk'); if (bk) bk.onchange = () => { u.back = bk.checked; persist(); draw(); };
  $('#ed').onchange = e => { u.edit = e.target.checked; persist(); tabChart(p, box); };
  const fb = $('#fbg'); if (fb) fb.onchange = () => { p.fbg = +fb.value; touch(p); save(keyFor(p)); renderPattern(p); };
  const mo = $('#motif'); if (mo) mo.onchange = () => { p.b = +mo.value; p.dirty = true; p.mosaic = null; touch(p); save(keyFor(p)); renderPattern(p); };
  const cellAt = e => { const r = cv.getBoundingClientRect(), z = u.zoom || fit; return [Math.floor((e.clientY - r.top) / z), Math.floor((e.clientX - r.left) / z)]; };
  if (u.edit) {
    let painting = false, stroke = null;
    const set1 = (r, c) => { const row = p.grid[r]; if (+row[c] === u.paint) return false; p.grid[r] = row.slice(0, c) + u.paint + row.slice(c + 1); return true; };
    const paint = e => { const [r, c] = cellAt(e); if (r < 0 || r >= H || c < 0 || c >= W) return; let ch = set1(r, c);
      if (u.mirror) ch = set1(r, W - 1 - c) || ch; if (u.mirrorV) ch = set1(H - 1 - r, c) || ch; if (u.mirror && u.mirrorV) ch = set1(H - 1 - r, W - 1 - c) || ch; if (ch) draw(); };
    cv.style.touchAction = 'none';
    cv.onpointerdown = e => { painting = true; stroke = p.grid.slice(); cv.setPointerCapture(e.pointerId); paint(e); };
    cv.onpointermove = e => { if (painting) paint(e); };
    cv.onpointerup = cv.onpointercancel = () => { if (!painting) return; painting = false; paintUndo = stroke; p.dirty = true; p.mosaic = null; touch(p); memo.clear(); save(keyFor(p)); draw(); };
    $$('[data-pi]').forEach(s => s.onclick = e => { if (e.target.closest('input,[data-cn],.x')) return; u.paint = +s.dataset.pi; persist(); tabChart(p, box); });
    $$('[data-ci]').forEach(inp => inp.oninput = () => { p.palette[+inp.dataset.ci].hex = inp.value; touch(p); memo.clear(); save(keyFor(p)); draw(); });
    $$('[data-cn]').forEach(el => editable(el, v => { p.palette[+el.dataset.cn].name = v; touch(p); save(keyFor(p)); }));
    $$('[data-cx]').forEach(b => b.onclick = () => {
      const i = +b.dataset.cx; const before = { grid: p.grid, palette: p.palette.slice() };
      const repl = i === 0 ? 1 : 0;
      p.grid = p.grid.map(r => Array.from(r, ch => { let v = +ch; if (v === i) v = repl; if (v > i) v--; return v; }).join(''));
      p.palette.splice(i, 1); if (u.paint >= p.palette.length) u.paint = 0; p.dirty = true; p.mosaic = null; p.b = null; touch(p); save(keyFor(p)); renderPattern(p);
      toast('Color removed', () => { Object.assign(p, before); p.dirty = true; touch(p); save(keyFor(p)); renderPattern(p); });
    });
    $('#addc').onclick = () => { if (p.palette.length >= 10) { toast('Up to 10 colors'); return; } p.palette.push({ hex: '#888888', name: 'Color ' + (p.palette.length + 1) }); u.paint = p.palette.length - 1; touch(p); save(keyFor(p)); tabChart(p, box); };
    $('#mir').onchange = e => { u.mirror = e.target.checked; persist(); };
    $('#mirv').onchange = e => { u.mirrorV = e.target.checked; persist(); };
    $('#bord').onclick = () => { const k = String(u.paint ?? 1), row = k.repeat(W + 2); editGrid(p, [row, ...p.grid.map(r => k + r + k), row], 'Border added in ' + p.palette[+k].name); };
    const iv = $('#inv'); if (iv) iv.onclick = () => { const bg = E.filetBg(p), y = E.filetYarn(p); editGrid(p, p.grid.map(r => Array.from(r, ch => +ch === bg ? y : bg).join('')), 'Blocks and spaces swapped'); };
    $('#undo').onclick = () => { if (!paintUndo) { toast('Nothing to undo'); return; } p.grid = paintUndo; paintUndo = null; p.dirty = true; touch(p); memo.clear(); save(keyFor(p)); draw(); };
  } else {
    cv.onclick = e => {
      const [r] = cellAt(e); if (r < 0 || r >= H) return;
      const pr = prog(p.id, tech); pr.cur = tech === 'interlock' ? (H - r) * 2 - 1 : H - r; save('progress'); u.tab = 'work'; location.hash = '#/p/' + p.id + '/work';
    };
  }
}

// ----- Size tab
function tabSize(p, box) {
  const u = ui(p.id), tech = u.tech, H = p.grid.length, W = p.grid[0].length;
  p.size = p.size || {};
  const wt = p.size.weight || S.settings.weight;
  const wObj = E.WEIGHTS.find(w => w.id === wt) || E.WEIGHTS[3];
  const est = E.gauge(wt, tech, p);
  const g = (p.size.gauge && p.size.gauge[tech]) || est;
  const unit = tech === 'interlock' || tech === 'filet' ? 'squares' : 'stitches';
  const win = W / g.sts * 4, hin = H / g.rows * 4;
  const fmt = v => v.toFixed(v < 10 ? 1 : 0);
  const bg = E.mainColor(p), rc = E.rowCount(tech, W, p.stitch), mg = E.marginsOf(p.grid, bg);
  box.innerHTML = `
  <div class="sizebox">
    <div class="card"><div class="small mut">Finished size (estimate)</div><div class="big">${fmt(win)} × ${fmt(hin)} in</div><div class="small mut">${fmt(win * 2.54)} × ${fmt(hin * 2.54)} cm</div></div>
    <div class="card"><div class="small mut">Chart</div><div class="big">${W} × ${H}</div><div class="small mut">${unit} wide × ${tech === 'interlock' ? 'chart rows' : 'rows'}</div></div>
  </div>
  <h2>Yarn, hook and stitch</h2>
  <div class="grid2">
    <label class="field">Yarn weight<select id="wt">${E.WEIGHTS.map(w => `<option value="${w.id}" ${w.id === wt ? 'selected' : ''}>${w.name}</option>`).join('')}</select></label>
    <label class="field">Hook${hookPick('hk', wt, p.size.hook)}</label>
    ${tech === 'tapestry' ? `<label class="field">Stitch${stitchPick('tst', p.stitch)}</label>` : ''}
    <label class="field">${unit[0].toUpperCase() + unit.slice(1)} per 4 in<input id="gs" type="number" step="0.5" min="1" value="${g.sts}" inputmode="decimal"></label>
    <label class="field">Rows per 4 in<input id="gr" type="number" step="0.5" min="1" value="${g.rows}" inputmode="decimal"></label>
  </div>
  ${tech === 'tapestry' ? '' : `<p class="small mut">Stitches: ${E.techStitch(tech)}. That comes with the technique.</p>`}
  <p class="small"><button class="btn sm" type="button" id="greset">Use estimate</button> <a href="#/howto/sizing">About sizes and gauge</a></p>
  <p class="small mut">Every row is ${rc.perRow} ${rc.unit}${rc.chain ? `, starting from a chain of ${rc.chain}` : ''}. ${H} rows, ${(W * H).toLocaleString()} squares in all.</p>

  <h2>Make it a certain size</h2>
  <div class="grid2">
    <div style="grid-column:1/-1"><div class="techs" role="group" aria-label="Size by" style="margin:0">${[['preset', 'Standard size'], ['measure', 'Measurement'], ['count', 'Stitch count']].map(([k, n]) => `<button type="button" data-tm="${k}" aria-pressed="${k === 'preset'}">${n}</button>`).join('')}</div>
    <select id="tm" hidden><option value="preset" selected>Standard size</option><option value="measure">Measurement</option><option value="count">Stitch count</option></select></div>
    <div id="tpl" style="display:grid;gap:8px;grid-column:1/-1">${presetChips('tp', 'throw')}<label class="tg"><input type="checkbox" id="tland"> Turn it sideways (wider than tall)</label></div>
    <label class="field" id="twl"><span id="twu">Target width (in)</span><input id="tw" type="number" min="1" step="0.5" inputmode="decimal" value="${Math.round(win)}"></label>
    <label class="field" id="thl"><span id="thu">Target height (in)</span><input id="th" type="number" min="1" step="0.5" inputmode="decimal" value="${Math.round(hin)}"></label>
  </div>
  <p id="tinfo" class="note"></p>
  <div class="row"><button class="btn" type="button" id="fitpad">Add background to reach this size</button><button class="btn" type="button" id="fitscale">Scale design to fit</button></div>

  <h2>Margins</h2>
  <p class="small mut">Background around the design on each side, in ${unit} and rows. Change any of them and tap Set margins.</p>
  <div class="grid2" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,110px),1fr))">
    ${[['t', 'Top (rows)'], ['b', 'Bottom (rows)'], ['l', `Left (${unit})`], ['r', `Right (${unit})`]].map(([k, n]) => `<label class="field">${n}<input id="mg${k}" data-mg type="number" min="0" step="1" inputmode="numeric" value="${mg[k]}"></label>`).join('')}
  </div>
  <div class="row" style="margin-top:10px"><label class="tg"><input type="checkbox" id="msame"> Same on all sides</label><button class="btn" type="button" id="setmg">Set margins</button></div>

  <h2>Resize the chart</h2>
  <div class="grid2">
    <label class="field">Center in this many ${unit} wide<input id="cw" type="number" min="${W}" step="1" inputmode="numeric" placeholder="${W}"></label>
    <label class="field">Scale across<select id="sx">${[1, 2, 3, 4].map(n => `<option>${n}</option>`).join('')}</select></label>
    <label class="field">Scale up<select id="sy">${[1, 2, 3, 4].map(n => `<option>${n}</option>`).join('')}</select></label>
  </div>
  <div class="row" style="margin-top:10px"><button class="btn" type="button" id="apply">Apply</button><button class="btn" type="button" id="trim">Trim empty margins</button></div>
  <p class="small mut">New space uses ${esc(p.palette[bg].name)}.</p>`;
  // target in stitches x rows, whichever way it was asked for
  const want = () => {
    const m = $('#tm').value;
    if (m === 'count') return { nw: Math.round(+$('#tw').value), nh: E.oddRows(Math.round(+$('#th').value), tech), asked: Math.round(+$('#th').value) };
    if (m === 'preset') { const z = E.SIZES.find(x => x[0] === $('#tp').value) || E.SIZES[0]; const [zw, zh] = $('#tland').checked ? [z[3], z[2]] : [z[2], z[3]]; const r = E.toStitches(zw, zh, g, tech); return { nw: r.W, nh: r.H, asked: Math.round(zh / 4 * g.rows), label: `${z[1]}${$('#tland').checked ? ', sideways' : ''}: ${zw} × ${zh} in` }; }
    const r = E.toStitches(+$('#tw').value, +$('#th').value, g, tech); return { nw: r.W, nh: r.H, asked: Math.round(+$('#th').value / 4 * g.rows), label: `${$('#tw').value} × ${$('#th').value} in` };
  };
  const tmode = () => {
    const m = $('#tm').value; $('#tpl').hidden = m !== 'preset'; $('#twl').hidden = $('#thl').hidden = m === 'preset';
    $('#twu').textContent = m === 'count' ? `${unit[0].toUpperCase() + unit.slice(1)} across` : 'Target width (in)'; $('#thu').textContent = m === 'count' ? 'Rows' : 'Target height (in)';
  };
  $('#tm').onchange = () => { const m = $('#tm').value; if (m === 'count') { $('#tw').value = W; $('#th').value = H; } else if (m === 'measure') { $('#tw').value = Math.round(win); $('#th').value = Math.round(hin); } tmode(); tinfo(); };
  const tinfo = () => {
    const { nw, nh, asked, label } = want(); if (!nw || !nh) return;
    const s = Math.max(1, Math.min(Math.floor(nw / W), Math.floor(nh / H)));
    $('#tinfo').textContent = `${label ? label + ' needs' : 'That is'} ${nw} ${unit} × ${nh} rows (about ${fmt(nw / g.sts * 4)} × ${fmt(nh / g.rows * 4)} in). ` + (nw >= W && nh >= H ? `Adding background adds ${nw - W} ${unit} and ${nh - H} rows so every stitch is in the chart. Scaling by ${s} gives ${W * s} × ${H * s}${s > 1 || nw > W * s || nh > H * s ? ', then background fills the rest' : ''}.` : `That's smaller than the chart (${W} × ${H}). Use a lighter yarn or smaller hook, or trim the margins.`) + ((tech === 'overlay' || tech === 'inset') && asked && asked !== nh ? ` Mosaic needs an odd number of rows, so it's ${nh}.` : '');
  };
  $$('[data-tm]', box).forEach(b => b.onclick = () => { $('#tm').value = b.dataset.tm; $$('[data-tm]', box).forEach(x => x.setAttribute('aria-pressed', x === b)); $('#tm').onchange(); });
  wireChips(box, () => tinfo());
  tmode(); tinfo(); $('#tw').oninput = tinfo; $('#th').oninput = tinfo; $('#tland').onchange = tinfo;
  $('#hk').onchange = e => { const w = E.WEIGHTS.find(x => x.id === wt); if (+e.target.value === w.mm) delete p.size.hook; else p.size.hook = +e.target.value; if (p.size.gauge) delete p.size.gauge[tech]; save(keyFor(p)); tabSize(p, box); };
  $('#wt').onchange = e => { p.size.weight = e.target.value; delete p.size.hook; if (p.size.gauge) delete p.size.gauge[tech]; save(keyFor(p)); tabSize(p, box); };
  const ts = $('#tst'); if (ts) ts.onchange = () => { p.stitch = ts.value; if (p.size.gauge) delete p.size.gauge.tapestry; touch(p); save(keyFor(p)); tabSize(p, box); };
  const setG = () => { p.size.gauge = p.size.gauge || {}; p.size.gauge[tech] = { sts: +$('#gs').value || est.sts, rows: +$('#gr').value || est.rows }; save(keyFor(p)); tabSize(p, box); };
  $('#gs').onchange = setG; $('#gr').onchange = setG;
  $('#greset').onclick = () => { if (p.size.gauge) delete p.size.gauge[tech]; save(keyFor(p)); tabSize(p, box); };
  const padTo = (grid, nw, nh) => { const w = grid[0].length, h = grid.length; const l = Math.floor((nw - w) / 2), t = Math.floor((nh - h) / 2); return E.pad(grid, Math.max(0, t), Math.max(0, nw - w - l), Math.max(0, nh - h - t), Math.max(0, l), bg); };
  $('#fitpad').onclick = () => { const { nw, nh } = want(); if (nw < W || nh < H) { toast('The target is smaller than the chart.'); return; } editGrid(p, padTo(p.grid, nw, nh), `Now ${nw} × ${nh}`); };
  $('#fitscale').onclick = () => { const { nw, nh } = want(); const s = Math.max(1, Math.min(Math.floor(nw / W), Math.floor(nh / H))); const sc = E.scale(p.grid, s, s); const fw = Math.max(nw, sc[0].length), fh = E.oddRows(Math.max(nh, sc.length), tech) < sc.length ? sc.length : E.oddRows(Math.max(nh, sc.length), tech); editGrid(p, padTo(sc, fw, fh), `Scaled by ${s} and filled to ${fw} × ${fh}`); };
  $('#apply').onclick = () => {
    let gr = p.grid; const sx = +$('#sx').value, sy = +$('#sy').value;
    if (sx > 1 || sy > 1) gr = E.scale(gr, sx, sy);
    const cw = Math.round(+$('#cw').value || 0);
    if (cw) { if (cw < gr[0].length) { toast(`Use at least ${gr[0].length} ${unit}`); return; } const l = Math.floor((cw - gr[0].length) / 2); gr = E.pad(gr, 0, cw - gr[0].length - l, 0, l, bg); }
    if (gr === p.grid) { toast('Nothing to change'); return; }
    editGrid(p, gr, `Now ${gr[0].length} × ${gr.length}`);
  };
  $$('[data-mg]', box).forEach(el => el.addEventListener('input', () => { if ($('#msame').checked) $$('[data-mg]', box).forEach(x => { if (x !== el) x.value = el.value; }); }));
  $('#msame').onchange = e => { if (e.target.checked) { const v = $('#mgt').value; $$('[data-mg]', box).forEach(x => { x.value = v; }); } };
  $('#setmg').onclick = () => {
    if (mg.t === H) { toast('The chart is all background'); return; }
    const nv = k => Math.max(0, Math.round(+$('#mg' + k).value || 0)), d = { t: nv('t') - mg.t, b: nv('b') - mg.b, l: nv('l') - mg.l, r: nv('r') - mg.r };
    if (!d.t && !d.b && !d.l && !d.r) { toast('Margins are already like that'); return; }
    let gr = E.trimEdges(p.grid, Math.max(0, -d.t), Math.max(0, -d.r), Math.max(0, -d.b), Math.max(0, -d.l));
    gr = E.pad(gr, Math.max(0, d.t), Math.max(0, d.r), Math.max(0, d.b), Math.max(0, d.l), bg);
    let extra = '';
    if ((tech === 'overlay' || tech === 'inset') && gr.length % 2 === 0) { gr = E.pad(gr, 0, 0, 1, 0, bg); extra = ' (1 row added at the bottom: mosaic needs an odd number of rows)'; }
    editGrid(p, gr, `Margins set. Now ${gr[0].length} × ${gr.length}${extra}`);
  };
  $('#trim').onclick = () => {
    const isBg = s => Array.from(s).every(ch => +ch === bg);
    let t = 0, b = p.grid.length - 1; while (t < b && isBg(p.grid[t])) t++; while (b > t && isBg(p.grid[b])) b--;
    let l = 0, r = W - 1; const colBg = c => p.grid.every(row => +row[c] === bg);
    while (l < r && colBg(l)) l++; while (r > l && colBg(r)) r--;
    const m = 1; t = Math.max(0, t - m); b = Math.min(H - 1, b + m); l = Math.max(0, l - m); r = Math.min(W - 1, r + m);
    const gr = p.grid.slice(t, b + 1).map(row => row.slice(l, r + 1));
    if (gr.length === H && gr[0].length === W) { toast('No empty margins to trim'); return; }
    editGrid(p, gr, `Trimmed to ${gr[0].length} × ${gr.length}`);
  };
}

// ----- Notes and print tab
function tabNotes(p, box) {
  p.links = p.links || [];
  box.innerHTML = `
  <label class="field">Notes (saves as you type)<textarea id="nt" placeholder="Yarn, hook, changes you made">${esc(p.notes || '')}</textarea></label>
  <h2>Links for this pattern</h2>
  <div class="links" id="plinks">${linkItems(p.links)}</div>
  <form class="row" id="paddlink" style="margin-top:10px">
    <input name="t" placeholder="Title" aria-label="Link title" style="flex:1 1 140px;min-height:44px;padding:0 10px;border-radius:10px;border:1px solid var(--ln);background:var(--paper)">
    <input name="u" type="url" placeholder="https://" aria-label="Link address" style="flex:2 1 200px;min-height:44px;padding:0 10px;border-radius:10px;border:1px solid var(--ln);background:var(--paper)">
    <button class="btn" type="submit">Add link</button></form>
  <h2>Print or save as PDF</h2>
  <p class="small"><a href="#/howto/print">How printing works</a></p>
  <div class="row"><button class="btn pri" type="button" id="pr">Print tracker</button><button class="btn" type="button" id="dup">Duplicate pattern</button>
  <label class="tg"><input type="checkbox" id="lhs" ${S.settings.lh ? 'checked' : ''}> Left-handed</label></div>`;
  let nt; $('#nt').oninput = e => { clearTimeout(nt); nt = setTimeout(() => { p.notes = e.target.value; save(keyFor(p)); }, 500); };
  wireLinks($('#plinks'), p.links, () => save(keyFor(p)), () => tabNotes(p, box));
  $('#paddlink').onsubmit = e => { e.preventDefault(); const f = e.target; const u = f.u.value.trim(); if (!u) { f.u.focus(); return; } p.links.push({ id: uid(), title: f.t.value.trim() || u, url: u }); save(keyFor(p)); tabNotes(p, box); };
  $('#pr').onclick = () => printPattern(p);
  $('#dup').onclick = () => { const c = JSON.parse(JSON.stringify(p)); c.id = uid(); c.name = p.name + ' copy'; S.patterns.splice(S.patterns.indexOf(p) + 1, 0, c); save(keyFor(c), 'index'); location.hash = '#/p/' + c.id; };
  $('#lhs').onchange = e => { S.settings.lh = e.target.checked; memo.clear(); save('prefs'); };
}
function printPattern(p) {
  const u = ui(p.id), tech = u.tech, rows = rowsFor(p, tech), H = p.grid.length, W = p.grid[0].length;
  const cs = Math.max(3, Math.min(10, Math.floor(1400 / W)));
  const cv = document.createElement('canvas'); drawChart(cv, p, tech, cs, { marks: true }, 0, H - 1, null);
  const img = cv.toDataURL('image/png');
  const P = p.palette;
  $('#print').innerHTML = `<div class="pg"><h1>${esc(p.name)}</h1>
    <p>${E.TECHS[tech].name} · ${W} × ${H} · ${P.map(c => esc(c.name)).join(', ')}</p><p>${esc(TECH_NOTE[tech])}</p>
    <img src="${img}" alt="Chart"></div>
    ${rows.map((r, i) => `<div class="pr-row"><b>☐ ${tech === 'interlock' ? `Chart row ${r.chartRow}, ${esc(P[r.color].name)} mesh` : `Row ${i + 1} · ${esc(P[r.color].name)}`}</b>
      <div class="pr-steps">${r.steps.map(s => `<span>${esc(s[1])}</span>`).join('')}</div></div>`).join('')}`;
  setTimeout(() => window.print(), 100);
}

// ---------------------------------------------------------------- mockup previews
// The design pages share this: Mockup (whole piece in yarn), Close-up (a few inches, big) and Chart (squares and symbols).
let pvView = 'mock';
const PV = [['mock', 'Mockup'], ['close', 'Close-up'], ['chart', 'Chart']];
const pvHtml = () => `<div class="techs" role="group" aria-label="Preview" style="margin:0 0 10px">${PV.map(([k, n]) => `<button type="button" data-pv="${k}" aria-pressed="${k === pvView}">${n}</button>`).join('')}</div><div class="preview"><canvas id="pv" role="img" aria-label="Preview of the finished piece"></canvas></div><p class="small mut" id="pvcap"></p>`;
const wirePv = redraw => $$('[data-pv]').forEach(b => b.onclick = () => { pvView = b.dataset.pv; $$('[data-pv]').forEach(x => x.setAttribute('aria-pressed', x === b)); redraw(); });
function drawPv(p, tech, weight) {
  const cv = $('#pv'), w = Math.max(240, $('.preview').clientWidth - 2), W = p.grid[0].length, H = p.grid.length, g = E.gauge(weight, tech, p);
  if (pvView === 'chart') { drawChart(cv, p, tech, Math.max(2, Math.min(22, Math.floor((w - 40) / W))), { marks: true }, 0, H - 1, null); $('#pvcap').textContent = 'One square per stitch. Symbols match the Stitch bank and the How to page.'; return; }
  const region = pvView === 'close' ? Mock.region(p, tech, g, tech === 'filet' || tech === 'interlock' ? 12 : w < 420 ? 16 : 22) : null;
  Mock.draw(cv, p, tech, { w, gauge: g, region, maxH: region ? 0 : 760 });
  $('#pvcap').textContent = region ? `About ${(region.cols / g.sts * 4).toFixed(1)} in of the finished piece, up close.` : 'Drawn stitch by stitch at the estimated size. Yarn and tension will change the look a little.';
}
const stitchPick = (id, v) => `<select id="${id}">${Object.entries(E.STITCHES).map(([k, z]) => `<option value="${k}" ${k === (v || 'sc') ? 'selected' : ''}>${z.name}</option>`).join('')}</select>`;
// names and counts of the special stitches a pattern uses
function specialUse(p) {
  if (!p.special) return [];
  const n = {}; E.segs(p, p.id === 'preview' ? E.mosaic(p) : mosaicFor(p)).forEach(r => r.forEach(s => { n[s.id] = (n[s.id] || 0) + 1; }));
  return Object.entries(n).sort((a, b) => b[1] - a[1]).map(([id, c]) => ({ id, c, name: (stitch(id) || { name: id }).name }));
}
const specialLine = p => { const u = specialUse(p); return u.length ? `Special stitches: ${u.map(s => `<button type="button" class="linkbtn" data-guide="st:${esc(s.id)}">${esc(s.name)}</button> × ${s.c}`).join(', ')}.` : 'No edges here need special stitches.'; };

// ----- Mockup tab on a pattern
function tabMock(p, box) {
  const u = ui(p.id), tech = u.tech, g = (p.size && p.size.gauge && p.size.gauge[tech]) || E.gauge((p.size && p.size.weight) || S.settings.weight, tech, p), W = p.grid[0].length;
  const mos = tech === 'overlay' || tech === 'inset', v = u.mv || (u.mv = { view: 'mock', zoom: 1 });
  const views = [['mock', 'Front'], ...(tech === 'inset' ? [] : [['back', 'Back']]), ['close', 'Close-up']]; if (!views.some(x => x[0] === v.view)) v.view = 'mock';
  box.innerHTML = `<div class="techs" role="group" aria-label="Mockup view">${views.map(([k, n]) => `<button type="button" data-mv="${k}" aria-pressed="${k === v.view}">${n}</button>`).join('')}</div>
  <div class="tools">${v.view === 'close' ? '' : `<label class="tg">Zoom <input type="range" id="mz" min="1" max="6" step="0.5" value="${v.zoom}" style="width:140px;accent-color:var(--acc)"></label>`}
    ${mos && v.view !== 'close' ? `<label class="tg"><input type="checkbox" id="mf" ${v.fringe ? 'checked' : ''}> Leave yarn tails as fringe</label>` : ''}
    ${tech === 'overlay' ? `<label class="tg"><input type="checkbox" id="msp" ${p.special ? 'checked' : ''}> Smooth edges with special stitches</label>` : ''}
    <button class="btn sm" type="button" id="msave">Save picture</button></div>
  ${tech === 'overlay' && p.special ? `<p class="small">${specialLine(p)}</p>` : ''}
  <div class="chartwrap" id="mw" style="max-height:78vh"><canvas id="mc" role="img" aria-label="Mockup of ${esc(p.name)}"></canvas></div>
  <p class="small mut" id="mcap"></p>`;
  const draw = () => {
    const w = $('#mw').clientWidth - 2, big = v.view !== 'close' && W * p.grid.length > 20000 ? Math.max(1, v.zoom) : v.zoom;
    const region = v.view === 'close' ? Mock.region(p, tech, g, tech === 'filet' || tech === 'interlock' ? 14 : w < 420 ? 16 : 30) : null;
    Mock.draw($('#mc'), p, tech, { w: region ? Math.min(w, 900) : Math.min(w, 900) * big, gauge: g, region, back: v.view === 'back', fringe: v.fringe, turn: u.turn });
    const z = Mock.size(p, g); $('#mcap').textContent = region ? `About ${(region.cols / g.sts * 4).toFixed(1)} in wide, up close.` : `${z.w.toFixed(0)} × ${z.h.toFixed(0)} in with the yarn in the Size tab (estimate).${v.view === 'back' && tech === 'overlay' ? ' The back of overlay mosaic is plain stripes.' : ''}`;
  };
  draw();
  $$('[data-mv]').forEach(b => b.onclick = () => { v.view = b.dataset.mv; persist(); tabMock(p, box); });
  const on = (s, f) => { const e = $(s); if (e) e.onchange = f; };
  on('#mz', e => { v.zoom = +e.target.value; persist(); draw(); }); on('#mf', e => { v.fringe = e.target.checked; persist(); draw(); }); on('#msp', e => setSpecial(p, e.target.checked));
  $('#msave').onclick = () => $('#mc').toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = p.name.replace(/[^\w -]+/g, '').trim().replace(/\s+/g, '-') + '-mockup.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); });
}
// switching special stitches changes the step list, so ticked steps in unfinished rows are cleared; finished rows stay finished
function setSpecial(p, on) {
  const was = !!p.special, pr = prog(p.id, 'overlay'), old = JSON.parse(JSON.stringify(pr.steps));
  const set = (v, st) => { p.special = v; touch(p); pr.steps = st; save(keyFor(p), 'progress'); renderPattern(p); };
  const fresh = () => { p.special = on; const rows = E.rows(p, 'overlay', { leftHanded: S.settings.lh }), o = {}; Object.keys(pr.done).forEach(k => { if (pr.done[k] && rows[k - 1]) for (const h of ['L', 'R']) if (old[k + h]) o[k + h] = rows[k - 1].steps.map((_, i) => i); }); return o; };
  set(on, fresh()); toast(on ? 'Edges smoothed with special stitches' : 'Back to plain sc and dc', () => set(was, old));
}

// ---------------------------------------------------------------- text designer
const FONTS = [['block', 'Block letters (built in)'], ['block-bold', 'Bold block letters (built in)'], ['block-chunky', 'Chunky sign letters (built in, like the No Weenies Allowed sign)'], ['Bebas Neue', 'Bebas Neue (tall)'], ['Anton', 'Anton (heavy)'], ['Archivo Black', 'Archivo Black (wide)'], ['Fredoka', 'Fredoka (rounded)'], ['Pacifico', 'Pacifico (script)'], ['Lobster', 'Lobster (script)'], ['Dancing Script', 'Dancing Script (script)'], ['Satisfy', 'Satisfy (script)'], ['Great Vibes', 'Great Vibes (fancy script)'], ['Silkscreen', 'Silkscreen (pixel capitals)'], ['Pixelify Sans', 'Pixelify Sans (pixel)'], ['Press Start 2P', 'Press Start 2P (retro pixel)'], ['Graduate', 'Graduate (varsity)'], ['Alfa Slab One', 'Alfa Slab One (slab)'], ['Ultra', 'Ultra (heavy slab)'], ['Abril Fatface', 'Abril Fatface (serif)'], ['Bungee', 'Bungee (chunky)'], ['Bowlby One', 'Bowlby One (chunky)'], ['Baloo 2', 'Baloo (rounded bold)'], ['Patrick Hand', 'Patrick Hand (handwritten)'], ['Stardos Stencil', 'Stardos Stencil (stencil)']];
const LOOKS = [['solid', 'Solid'], ['outline', 'Outline only (hollow letters)'], ['outline2', 'Solid with an outline in a 3rd color'], ['shadow', 'Drop shadow in a 3rd color']];
const THICK = [[-1, 'Thinner'], [0, 'As drawn'], [1, '1 stitch thicker'], [2, '2 stitches thicker'], [3, '3 stitches thicker'], [4, '4 stitches thicker']];
const fontName = f => (FONTS.find(x => x[0] === f) || [f, f])[1].replace(/ \(.*/, '');
let textState = null;
// shared pickers: yarn, hook (suggested one marked), stitch per technique
const hookPick = (id, weightId, hook) => { const w = E.WEIGHTS.find(x => x.id === weightId) || E.WEIGHTS[3], cur = hook ? +hook : w.mm, i0 = E.HOOKS.findIndex(h => h[0] === w.mm), near = E.HOOKS.filter((_, i) => Math.abs(i - i0) <= 2), far = E.HOOKS.filter((_, i) => Math.abs(i - i0) > 2), opt = ([mm]) => `<option value="${mm}" ${mm === cur ? 'selected' : ''}>${E.hookName(mm)}${mm === w.mm ? ' · suggested' : ''}</option>`; return `<select id="${id}"><optgroup label="Usual for this yarn">${near.map(opt).join('')}</optgroup><optgroup label="Other hooks">${far.map(opt).join('')}</optgroup></select>`; };
const sizePick = (id, v) => `<select id="${id}">${[...new Set(E.SIZES.map(z => z[4]))].map(gp => `<optgroup label="${esc(gp)}">${E.SIZES.filter(z => z[4] === gp).map(([k, n, w, h]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${n}${n.includes(' frame') ? '' : ` · ${w} × ${h} in`}</option>`).join('')}</optgroup>`).join('')}</select>`;
// tap-to-pick standard sizes: a row of groups, then the sizes in that group (a hidden select keeps the value)
const presetChips = (id, v) => { const z = E.SIZES.find(x => x[0] === v) || E.SIZES.find(x => x[0] === 'throw'), groups = [...new Set(E.SIZES.map(x => x[4]))];
  return `<div class="pchips" data-for="${id}"><div class="techs" role="group" aria-label="Kind of piece" style="margin:0">${groups.map(gp => `<button type="button" data-pg="${esc(gp)}" aria-pressed="${gp === z[4]}">${esc(gp.replace(/ \(.*/, ''))}</button>`).join('')}</div>
  <div class="chips" role="group" aria-label="Sizes">${E.SIZES.filter(x => x[4] === z[4]).map(chipBtn(z[0])).join('')}</div>${sizePick(id, z[0]).replace('<select', '<select hidden')}</div>`; };
const chipBtn = cur => ([k, n, w, h]) => `<button type="button" data-ps="${k}" aria-pressed="${k === cur}">${n.includes(' frame') ? n.replace(' frame', '') : `${n} <span class="mut">${w} × ${h}</span>`}</button>`;
function wireChips(root, onPick) {
  $$('.pchips', root).forEach(box => {
    const sel = box.querySelector('select'), chips = box.querySelector('.chips');
    const paint = () => { const z = E.SIZES.find(x => x[0] === sel.value); $$('[data-pg]', box).forEach(b => b.setAttribute('aria-pressed', b.dataset.pg === z[4])); $$('[data-ps]', box).forEach(b => b.setAttribute('aria-pressed', b.dataset.ps === sel.value)); };
    box.addEventListener('click', e => {
      const g = e.target.closest('[data-pg]'), c = e.target.closest('[data-ps]');
      if (g) { const list = E.SIZES.filter(x => x[4] === g.dataset.pg); chips.innerHTML = list.map(chipBtn(sel.value)).join(''); $$('[data-pg]', box).forEach(b => b.setAttribute('aria-pressed', b === g)); if (!list.some(x => x[0] === sel.value)) { sel.value = list[0][0]; onPick(); paint(); } }
      if (c) { sel.value = c.dataset.ps; paint(); onPick(); }
    });
  });
}
const SIZE_MODES = [['fit', 'Fit to the words (the font decides)'], ['preset', 'Standard size'], ['count', 'Stitch count'], ['measure', 'Measurement']];
function renderText() {
  document.title = 'Text to pattern · Crochet Hub';
  const t = textState = textState || { text: 'Hello\nfriend', font: 'block', height: 21, spacing: 3, lineGap: 9, align: 'center', pad: 9, padT: 9, padB: 9, padL: 9, padR: 9, same: true, width: 0, bold: false, threshold: 45, thick: 0, look: 'solid', bg: '#f2ece4', fg: '#7b3f6e', ac: '#e0a33b', bgName: 'Background', fgName: 'Letters', acName: 'Outline', tech: 'overlay', weight: S.settings.weight, hook: 0, gs: '', gr: '', name: '', stitch: 'sc', special: true, smooth: true, mode: 'fit', auto: true, scale: 100, step: 1, breaks: 'auto', fill: false, autoSp: true, autoM: true, preset: 'throw', sw: 200, sh: 241, mw: 50, mh: 60, unit: 'in' };
  app.innerHTML = `
  <h1>Text to pattern</h1>
  <p class="small"><a href="#/howto/text">Tips for text patterns</a></p>
  <div class="designer">
    <div class="card" style="display:grid;gap:10px">
      <details class="step" data-step="1" ${t.step === 1 ? 'open' : ''}><summary><b>1. Technique, yarn and hook</b><span class="recap" id="rc1"></span></summary><div class="stepbody">
      <p class="small mut" style="margin:0">The technique decides which stitches, colors and letter styles you can use, so it comes first.</p>
      <div class="grid2">
        <label class="field">Technique<select id="tc">${TECH_KEYS.map(k => `<option value="${k}" ${k === t.tech ? 'selected' : ''}>${E.TECHS[k].name}</option>`).join('')}</select></label>
        <label class="field">Yarn weight<select id="yw">${E.WEIGHTS.map(w => `<option value="${w.id}" ${w.id === t.weight ? 'selected' : ''}>${w.name}</option>`).join('')}</select></label>
        <label class="field">Hook<span id="hkbox">${hookPick('hk', t.weight, t.hook)}</span></label>
        <label class="field" id="stl">Stitch${stitchPick('sti', t.stitch)}</label>
      </div>
      <p class="small mut" id="stnote"></p>
      <details class="how"><summary>I made a swatch (optional)</summary><div class="grid2" style="margin-top:8px">
        <label class="field"><span id="gsl">Stitches</span> per 4 in<input id="gs" type="number" step="0.5" min="1" inputmode="decimal" value="${t.gs}" placeholder="estimate"></label>
        <label class="field">Rows per 4 in<input id="gr" type="number" step="0.5" min="1" inputmode="decimal" value="${t.gr}" placeholder="estimate"></label>
      </div></details>
      <p class="small mut" id="gnote"></p>
      <div class="row"><button class="btn sm" type="button" data-next="2">Next: Words</button></div>
      </div></details>
      <details class="step" data-step="2" ${t.step === 2 ? 'open' : ''}><summary><b>2. Words</b><span class="recap" id="rc2"></span></summary><div class="stepbody">
      <label class="field">Text (each line becomes a row of words)<textarea id="tx">${esc(t.text)}</textarea></label>
      <p class="small mut" style="margin:0">Your words decide which sizes are big enough, so they come before size.</p>
      <div class="row"><button class="btn sm" type="button" data-next="3">Next: Size</button></div>
      </div></details>
      <details class="step" data-step="3" ${t.step === 3 ? 'open' : ''}><summary><b>3. Size and margins</b><span class="recap" id="rc3"></span></summary><div class="stepbody">
      <div class="techs" role="group" aria-label="Size by" style="margin:0">${SIZE_MODES.map(([k, n]) => `<button type="button" data-smd="${k}" aria-pressed="${k === t.mode}">${n.replace(/ \(.*/, '')}</button>`).join('')}</div>
      <select id="smd" hidden>${SIZE_MODES.map(([k, n]) => `<option value="${k}" ${k === t.mode ? 'selected' : ''}>${n}</option>`).join('')}</select>
      <p id="m-fit" class="small mut" style="margin:0">The piece will be just big enough for your words. You can set the letter height in step 4.</p>
      <div id="m-preset" style="display:grid;gap:8px">${presetChips('pre', t.preset)}<span class="small mut" id="psnote"></span><label class="tg"><input type="checkbox" id="land" ${t.land ? 'checked' : ''}> Turn it sideways (wider than tall)</label></div>
      <div id="m-count" class="grid2"><label class="field"><span id="swl">Stitches</span> across<input id="sw" type="number" min="5" max="800" inputmode="numeric" value="${t.sw}"></label><label class="field">Rows<input id="sh" type="number" min="5" max="1000" inputmode="numeric" value="${t.sh}"></label></div>
      <div id="m-measure" class="grid2"><label class="field">Width<input id="mw" type="number" min="1" step="0.5" inputmode="decimal" value="${t.mw}"></label><label class="field">Height<input id="mh" type="number" min="1" step="0.5" inputmode="decimal" value="${t.mh}"></label><label class="field">Units<select id="un"><option value="in" ${t.unit === 'in' ? 'selected' : ''}>inches</option><option value="cm" ${t.unit === 'cm' ? 'selected' : ''}>cm</option></select></label></div>
      <label class="tg"><input type="checkbox" id="amg" ${t.autoM ? 'checked' : ''}> Automatic margins (in proportion to the piece)</label>
      <div class="field"><span id="pdl">Margins (stitches and rows of background)</span>
        <div class="grid2" style="grid-template-columns:repeat(2,minmax(0,1fr))">
          ${[['padT', 'Top'], ['padB', 'Bottom'], ['padL', 'Left'], ['padR', 'Right']].map(([k, n]) => `<label class="field">${n}<input id="${k}" data-mg type="number" min="0" max="200" value="${t[k] != null ? t[k] : t.pad}" inputmode="numeric"></label>`).join('')}
        </div>
        <label class="tg"><input type="checkbox" id="msame" ${t.same ? 'checked' : ''}> Same on all sides</label>
      </div>
      <p class="note" id="sznote" style="margin:0"></p>
      <div class="row"><button class="btn sm" type="button" data-next="4">Next: Lines and font</button></div>
      </div></details>
      <details class="step" data-step="4" ${t.step === 4 ? 'open' : ''}><summary><b>4. Lines and font</b><span class="recap" id="rc4"></span></summary><div class="stepbody">
      <div class="field" id="brw">Lines<div class="techs" role="group" aria-label="Lines" style="margin:0"><button type="button" data-br="auto" aria-pressed="${t.breaks === 'auto'}">Best fit for my size</button><button type="button" data-br="mine" aria-pressed="${t.breaks === 'mine'}">As I typed them</button></div><span class="small mut" id="brnote"></span></div>
      <label class="tg"><input type="checkbox" id="fll" ${t.fill ? 'checked' : ''}> Make shorter lines bigger so every line fills the width (poster style)</label>
      <label class="field">Font<select id="fo">${FONTS.map(([v, n]) => `<option value="${esc(v)}" ${v === t.font ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
      <div class="small mut" id="fnote" aria-live="polite"></div>
      <div class="grid2">
        <label class="tg" id="autl" style="grid-column:1/-1"><input type="checkbox" id="aut" ${t.auto ? 'checked' : ''}> Smallest letters this font reads clearly at</label>
        <label class="field" id="lhl">Letter height (rows)<input id="lh" type="number" min="5" max="120" step="1" value="${t.height}" inputmode="numeric"></label>
      </div>
      <label class="field" id="scl">Letter size (the piece stays the same size)<input id="sc" type="range" min="20" max="100" step="5" value="${t.scale}" style="accent-color:var(--acc)"><span class="small mut" id="scv"></span></label>
      <div id="lockw"><button class="btn sm" type="button" id="lock">Keep this size so I can scale the letters</button></div>
      <details class="how"><summary>Spacing and alignment</summary><div style="display:grid;gap:10px;margin-top:8px">
      <label class="tg"><input type="checkbox" id="asp" ${t.autoSp ? 'checked' : ''}> Automatic spacing (grows and shrinks with the letters)</label>
      <div class="grid2">
        <label class="field">Space between letters<input id="ls" type="number" min="0" max="40" value="${t.spacing}" inputmode="numeric"></label>
        <label class="field">Space between lines<input id="lg" type="number" min="0" max="80" value="${t.lineGap}" inputmode="numeric"></label>
      </div>
      <div class="grid2">
        <label class="field">Line alignment<select id="al">${['left', 'center', 'right'].map(a => `<option ${a === t.align ? 'selected' : ''}>${a}</option>`).join('')}</select></label>
      </div>
      </div></details>
      <div class="row"><button class="btn sm" type="button" data-next="5">Next: Look and colors</button></div>
      </div></details>
      <details class="step" data-step="5" ${t.step === 5 ? 'open' : ''}><summary><b>5. Look and colors</b><span class="recap" id="rc5"></span></summary><div class="stepbody">
      <div class="grid2">
        <label class="field">Letter thickness<select id="thk">${THICK.map(([v, n]) => `<option value="${v}" ${v === +t.thick ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <label class="field">Letter style<select id="lk"></select></label>
      </div>
      <p class="small mut" style="margin:0">Thickness and style stay inside each letter, so the size of the piece and the space between letters don't change.</p>
      <div id="fontopts" class="grid2" ${t.font.startsWith('block') ? 'hidden' : ''}>
        <label class="field">Detail (left = fuller, right = crisper)<input id="thr" type="range" min="20" max="70" value="${t.threshold}" style="accent-color:var(--acc)"></label>
      </div>
      <div class="grid2">
        <label class="swatch"><input type="color" id="bgc" value="${t.bg}" aria-label="Background color"><span class="nm" id="bgn">${esc(t.bgName)}</span></label>
        <label class="swatch"><input type="color" id="fgc" value="${t.fg}" aria-label="Letter color"><span class="nm" id="fgn">${esc(t.fgName)}</span></label>
        <label class="swatch" id="acw"><input type="color" id="acc" value="${t.ac}" aria-label="Outline or shadow color"><span class="nm" id="acn">${esc(t.acName)}</span></label>
      </div>
      <label class="tg" id="spl"><input type="checkbox" id="spc" ${t.special ? 'checked' : ''}> Smooth edges with special stitches</label>
      <label class="tg" id="sml"><input type="checkbox" id="smo" ${t.smooth ? 'checked' : ''}> Round the corners of block letters</label>
      </div></details>
      <label class="field">Pattern name<input id="nm" value="${esc(t.name)}" placeholder="Name it (or leave blank to use the words)"></label>
      <button class="btn pri" type="button" id="mk">Make pattern</button>
    </div>
    <div>
      <div class="row" style="margin-bottom:8px"><span class="big" id="sz"></span></div>
      <p class="small mut" id="szinfo"></p>
      ${pvHtml()}
      <p class="small mut" id="mos"></p>
    </div>
  </div>`;
  let grid = null, timer, run = 0, last = null, gUsed = null;
  const three = () => t.look === 'outline2' || t.look === 'shadow';
  const pal = () => [{ hex: t.bg, name: t.bgName }, { hex: t.fg, name: t.fgName }, ...(three() ? [{ hex: t.ac, name: t.acName }] : [])];
  const fmt = v => v.toFixed(v < 10 ? 1 : 0);
  const gaugeNow = () => { const est = E.gauge(t.weight, t.tech, t); return { est, g: { sts: +t.gs || est.sts, rows: +t.gr || est.rows } }; };
  // target stitches x rows for the chosen size, or null when the words decide
  const target = g => {
    if (t.mode === 'count') return { W: Math.max(5, Math.round(t.sw)), H: E.oddRows(Math.max(5, Math.round(t.sh)), t.tech), asked: Math.round(t.sh) };
    if (t.mode === 'preset') { const z = E.SIZES.find(x => x[0] === t.preset) || E.SIZES.find(x => x[0] === 'throw'); const [zw, zh] = t.land ? [z[3], z[2]] : [z[2], z[3]]; const r = E.toStitches(zw, zh, g, t.tech); return { ...r, asked: Math.round(zh / 4 * g.rows), label: `${z[1]}${t.land ? ', sideways' : ''} (${zw} × ${zh} in)` }; }
    if (t.mode === 'measure') { const k = t.unit === 'cm' ? 1 / 2.54 : 1; const r = E.toStitches(t.mw * k, t.mh * k, g, t.tech); return { ...r, asked: Math.round(t.mh * k / 4 * g.rows) }; }
    return null;
  };
  const fontNote = async (fit, used, o, alive, tg) => {
    const el = $('#fnote'), soft = fit.no.filter(x => !x.hard), hard = fit.no.filter(x => x.hard);
    if (tg) { el.innerHTML = !fit.ok.length ? `No font reads clearly at this size. Make it bigger, use a lighter yarn, or shorten the words.` : `${fit.ok.length} of ${FONTS.length} fonts read clearly at this size. The biggest letters that fit are ${fit.h[used]} rows tall; use Letter size to make them smaller.${soft.length ? ` Won't read clearly at this size: ${soft.map(x => esc(fontName(x.f))).join(', ')}.` : ''}`; return; }
    if (t.auto) { el.innerHTML = `${esc(fontName(used))} needs ${fit.h[used]} rows to read clearly, so that's the letter height. Pick another font to see its size.${hard.length ? ` Not available: ${hard.map(x => esc(fontName(x.f))).join(', ')}.` : ''}`; return; }
    const head = !fit.ok.length ? `No font reads clearly with these words at ${t.height} rows. Try taller letters.` : `${fit.ok.length} of ${FONTS.length} fonts read clearly with these words at ${t.height} rows${used !== t.font ? `. ${esc(fontName(t.font))} isn't one of them, so this shows ${esc(fontName(used))}` : ''}.${E.SCRIPT[used] ? ' Script letters stay joined, so letter spacing is off.' : ''}`;
    el.innerHTML = head;
    if (!soft.length) return;
    const mins = []; for (const x of soft) { const m = await E.fontMin({ ...o, font: x.f }, t.tech, alive); if (!alive()) return; if (m) mins.push([x.f, m]); }
    if (!alive() || !$('#fnote')) return; mins.sort((a, b) => a[1] - b[1]);
    const open = el.querySelector('details') && el.querySelector('details').open;
    el.innerHTML = head + (mins.length ? `<details class="how" ${open ? 'open' : ''}><summary>Taller letters unlock more fonts</summary><div class="row">${mins.map(([f, m]) => `<button class="btn sm" type="button" data-ff="${esc(f)}" data-fh="${m}">${esc(fontName(f))}: ${m} rows</button>`).join('')}</div></details>` : '');
    $$('[data-ff]', el).forEach(b => b.onclick = () => { t.font = b.dataset.ff; $('#lh').value = b.dataset.fh; upd(true); });
  };
  const show = () => {
    const unit = t.tech === 'interlock' || t.tech === 'filet' ? 'Squares' : 'Stitches';
    $('#stl').hidden = t.tech !== 'tapestry'; $('#spl').hidden = t.tech !== 'overlay';
    const looks = LOOKS.filter(([k]) => t.tech === 'tapestry' || (k !== 'outline2' && k !== 'shadow')); if (!looks.some(([k]) => k === t.look)) t.look = 'solid';
    $('#lk').innerHTML = looks.map(([k, n]) => `<option value="${k}" ${k === t.look ? 'selected' : ''}>${n}</option>`).join('') + (t.tech === 'tapestry' ? '' : '<option disabled>3rd-color styles: tapestry only</option>');
    $('#acw').hidden = !(t.look === 'outline2' || t.look === 'shadow'); $('#acn').textContent = t.acName = t.look === 'shadow' ? (t.acName === 'Outline' ? 'Shadow' : t.acName) : (t.acName === 'Shadow' ? 'Outline' : t.acName);
    $('#stnote').textContent = t.tech === 'tapestry' ? 'Sc is the most square; hdc and dc are taller, so letters get stretched across to keep their shape.' : `Stitches: ${E.techStitch(t.tech)}. That comes with the technique.`;
    $('#gsl').textContent = unit; $('#swl').textContent = unit;
    SIZE_MODES.forEach(([k]) => { $('#m-' + k).hidden = k !== t.mode; });
    $('#autl').hidden = t.mode !== 'fit'; $('#lhl').hidden = t.mode !== 'fit' || t.auto; $('#brw').hidden = t.mode === 'fit'; $('#ls').disabled = $('#lg').disabled = t.autoSp; $$('[data-mg]').forEach(x => { x.disabled = t.autoM; }); $('#msame').disabled = t.autoM; $('#scl').hidden = t.mode === 'fit'; $('#lockw').hidden = t.mode !== 'fit'; $('#pdl').textContent = t.mode === 'fit' ? 'Margins (stitches and rows of background)' : 'Smallest margins (extra space is shared so the words stay centered between them)';
  };
  // after each preview: grey out choices that can't work with what's picked above them
  const paintSmall = box => $$('[data-ps]', box).forEach(b => { const s = (box._small || {})[b.dataset.ps]; b.classList.toggle('toosmall', !!s); b.title = s ? 'Too small for these words in this technique and yarn' : ''; });
  const narrowLater = async (o, h, g, alive) => {
    // thickness: options that would close up these letters
    for (const op of $$('#thk option')) { const k = +op.value; if (!k) { op.disabled = false; continue; } const r = await E.fontFit({ ...o, height: h, thick: k, width: 0 }, t.tech); if (!alive()) return; op.disabled = !r.ok && k !== +t.thick; op.textContent = (THICK.find(x => x[0] === k) || [0, ''])[1] + (r.ok ? '' : k < 0 ? ' (breaks these letters)' : ' (closes up these letters)'); }
    // sizes: which standard sizes are too small for these words in this technique and yarn
    const box = $('.pchips[data-for="pre"]'); if (!box || !t.text.trim()) return;
    const ob = { ...o, font: 'block', autoSp: true }, least = await E.fontLeast({ ...ob, height: 7 }, t.tech, alive); if (!alive() || !least) return;
    const tooSmall = {};
    for (const [k, , w, hh] of E.SIZES) {
      const [zw, zh] = t.land ? [hh, w] : [w, hh], z = E.toStitches(zw, zh, g, t.tech);
      const L = await E.layout(ob, z.W, z.H, false); if (!alive()) return;
      let best = L ? Math.min(...L.hs) : 0;
      if (!L) { const one = await E.fitHeight({ ...ob, height: 7 }, z.W, z.H); if (!alive()) return; best = one; }
      tooSmall[k] = best < least;
    }
    box._small = tooSmall; paintSmall(box);
    if (!box._wired) { box._wired = true; box.addEventListener('click', () => setTimeout(() => paintSmall(box), 0)); }
    const n = Object.values(tooSmall).filter(Boolean).length; const note = $('#psnote'); if (note) note.textContent = n ? `Crossed-out sizes are too small for these words with this technique and yarn, even in block letters.` : '';
  };
  const upd = async keep => {
    if (!$('#tx') || !$('#smd')) return;
    const me = ++run, alive = () => me === run && !!$('#tx');
    t.text = $('#tx').value; if (keep !== true && last && $('#fo').value !== last) t.font = $('#fo').value; t.height = +$('#lh').value || 7; t.spacing = +$('#ls').value || 0; t.lineGap = +$('#lg').value || 0; ['padT', 'padB', 'padL', 'padR'].forEach(k => { t[k] = Math.max(0, +$('#' + k).value || 0); }); t.same = $('#msame').checked; t.pad = t.padT; t.align = $('#al').value;
    t.bold = false; t.thick = +$('#thk').value; t.look = $('#lk').value || 'solid'; t.ac = $('#acc').value; t.threshold = +$('#thr').value; t.bg = $('#bgc').value; t.fg = $('#fgc').value; t.tech = $('#tc').value; t.name = $('#nm').value;
    if ($('#yw').value !== t.weight) { t.weight = $('#yw').value; t.hook = 0; t.gs = t.gr = ''; $('#hkbox').innerHTML = hookPick('hk', t.weight, 0); $('#hk').onchange = later; $('#gs').value = $('#gr').value = ''; }
    else { const w = E.WEIGHTS.find(x => x.id === t.weight); t.hook = +$('#hk').value === w.mm ? 0 : +$('#hk').value; }
    t.gs = $('#gs').value; t.gr = $('#gr').value;
    t.stitch = $('#sti').value; t.special = $('#spc').checked; t.smooth = $('#smo').checked;
    t.autoSp = $('#asp').checked; t.autoM = $('#amg').checked; t.fill = $('#fll').checked; t.mode = $('#smd').value; t.auto = $('#aut').checked; t.scale = +$('#sc').value || 100; t.preset = $('#pre').value; t.land = $('#land').checked; t.sw = +$('#sw').value || 0; t.sh = +$('#sh').value || 0; t.mw = +$('#mw').value || 0; t.mh = +$('#mh').value || 0; t.unit = $('#un').value;
    show();
    const { est, g } = gaugeNow(); gUsed = g;
    $('#gnote').textContent = `${+t.gs || +t.gr ? 'Your swatch' : 'Estimated gauge'}: ${g.sts} ${t.tech === 'interlock' || t.tech === 'filet' ? 'squares' : 'stitches'} × ${g.rows} rows per 4 in with a ${E.hookName(E.hookOf(t.weight, t))} hook.${+t.gs || +t.gr ? '' : ' Swatch to check.'}`;
    const wn = E.WEIGHTS.find(w => w.id === t.weight).name, ti = E.TECHS[t.tech].short;
    $('#rc2').textContent = t.text.trim() ? `"${t.text.replace(/\s+/g, ' ').trim().slice(0, 48)}"` : 'No words yet';
    $('#rc1').textContent = `${ti} · ${wn} · ${E.hookName(E.hookOf(t.weight, t))}${t.tech === 'tapestry' ? ' · ' + t.stitch : ''}`;
    const lookName = (LOOKS.find(x => x[0] === t.look) || LOOKS[0])[1].replace(/ \(.*/, ''), thName = (THICK.find(x => x[0] === +t.thick) || THICK[1])[1];
    $('#rc5').textContent = `${lookName} · ${thName.toLowerCase()}`;
    if (!t.text.trim()) { grid = null; window.__textGrid = null; const cv = $('#pv'); if (cv) cv.getContext('2d').clearRect(0, 0, cv.width, cv.height); $('#sz').textContent = ''; $('#szinfo').textContent = ''; $('#mos').textContent = 'Type some words to see a preview.'; $('#fnote').textContent = ''; $('#sznote').textContent = ''; return; }
    const mosaic = t.tech === 'overlay' || t.tech === 'inset', o = { ...t, thick: 0, look: 'solid', width: 0, ratio: g.sts / g.rows, smooth: t.smooth && !mosaic, odd: mosaic }, oLook = { ...o, thick: t.thick, look: t.look }; // size and fonts are picked from the letters as drawn; thickness and style never change them
    const tg = target(g);
    const setM = m => { m = Math.max(1, Math.round(m)); ['padT', 'padB', 'padL', 'padR'].forEach(k => { t[k] = o[k] = oLook[k] = m; const el = $('#' + k); if (el) el.value = m; }); t.pad = o.pad = oLook.pad = m; };
    if (t.autoM && tg) setM(Math.max(2, Math.min(tg.W, tg.H) * 0.06));
    if (tg && (tg.W < 5 || tg.H < 5)) { $('#sznote').textContent = 'That size is too small for this yarn.'; return; }
    // which words go on which line
    let lines = t.text.split('\n');
    if (tg && t.breaks === 'auto') { const L = await E.layout({ ...o, font: t.font }, tg.W, tg.H, t.fill); if (!alive()) return; if (L) lines = L.lines; }
    o.text = oLook.text = lines.join('\n');
    $('#brnote').textContent = tg && t.breaks === 'auto' ? `Lines: ${lines.join(' / ')}` : '';
    $('#fnote').textContent = 'Checking which fonts fit…';
    // one font: its letter height (as big as the size allows, or the smallest it reads clearly at) and whether it reads clearly there
    const fit = { ok: [], no: [], h: {} };
    const check = async f => {
      let h = t.height;
      if (tg) { // biggest that fits; if that height doesn't read clearly, try a few rows smaller
        const top = await E.fitHeight({ ...o, font: f }, tg.W, tg.H); if (!top) return { f, ok: false, why: 'too big for this size' };
        for (h = top; h >= Math.max(f.startsWith('block') ? 7 : 5, Math.floor(top * 0.8)); h--) { const r = await E.fontFit({ ...o, font: f, height: h, width: tg.W }, t.tech); if (r.ok || r.hard) return { f, h, ...r }; if (!alive()) return null; }
        return { f, h: top, ok: false, why: 'too small' };
      }
      else if (t.auto) { h = await E.fontLeast({ ...o, font: f }, t.tech, alive); if (h === null) return null; if (!h) return { f, ok: false, why: 'is not available', hard: true }; }
      const r = await E.fontFit({ ...o, font: f, height: h, width: tg ? tg.W : 0 }, t.tech);
      return { f, h, ...r };
    };
    const add = c => { if (!c) return; if (c.h) fit.h[c.f] = c.h; if (c.ok) fit.ok.push(c.f); else fit.no.push(c); };
    // the preview comes first: try the chosen font, then the others in order until one works
    let used = null; const tried = new Set();
    for (const f of [t.font, ...FONTS.map(x => x[0]).filter(x => x !== t.font)]) { if (!alive()) return; const c = await check(f); if (!alive()) return; tried.add(f); add(c); if (c && c.ok) { used = f; break; } }
    let tooSmall = null;
    if (!used && !tg) { used = t.font; fit.h[used] = t.height; } // size comes from the words: keep the chosen font and height, the note below says it may not read clearly
    if (!used) { // nothing fits: show the words at the smallest size block letters read clearly, and say how big the piece needs to be
      used = 'block'; const least = await E.fontLeast({ ...o, font: 'block', height: 7 }, t.tech, alive); if (!alive()) return; fit.h.block = least || 7; tooSmall = true;
    }
    const fontList = () => { $('#fo').innerHTML = FONTS.filter(([f]) => fit.ok.includes(f) || f === used).map(([v, n]) => `<option value="${esc(v)}" ${v === used ? 'selected' : ''}>${esc(n)}${tg && fit.h[v] && !tooSmall ? ` · up to ${fit.h[v]} rows` : ''}</option>`).join(''); last = used; };
    fontList();
    $('#fontopts').hidden = used.startsWith('block'); $('#ls').disabled = t.autoSp || !!E.SCRIPT[used]; $('#ls').title = E.SCRIPT[used] ? 'Script letters stay joined, so spacing is off' : ''; $('#sml').hidden = !used.startsWith('block') || mosaic;
    let hUse = tg || t.auto ? (fit.h[used] || 7) : t.height, scaleOk = true;
    if (tg && t.scale < 100 && !tooSmall) { // smaller letters in the same size piece
      const blk = used.startsWith('block'), lo = blk ? 7 : 5; let h = Math.max(lo, Math.round(hUse * t.scale / 100));
      hUse = Math.min(hUse, h); scaleOk = (await E.fontFit({ ...o, font: used, height: hUse, width: tg.W }, t.tech)).ok; if (!alive()) return;
    }
    let heights = null;
    if (t.fill && lines.length > 1 && !tooSmall) { heights = await E.fillHeights({ ...o, font: used }, lines, tg ? tg.W : 0, tg ? tg.H : 0, tg ? (fit.h[used] || hUse) : hUse, tg ? t.scale : 100); if (!alive()) return; }
    if (heights && scaleOk) { scaleOk = (await E.fontFit({ ...o, font: used, height: Math.min(...heights), width: 0 }, t.tech)).ok; if (!alive()) return; }
    const hText = heights && Math.min(...heights) !== Math.max(...heights) ? `${Math.min(...heights)} to ${Math.max(...heights)} rows tall` : heights ? `${heights[0]} rows tall` : `${hUse} rows tall`;
    if (tg) $('#scv').textContent = tooSmall ? '' : `${hText}${t.scale < 100 ? ` (${t.scale}% of the biggest that fits, ${fit.h[used]} rows)` : ' (the biggest that fits)'}.`;
    if (tg || t.auto) $('#lh').value = hUse;
    if (t.autoM && !tg) setM(Math.max(2, hUse * 0.4));
    let made = await E.textToGrid({ ...oLook, font: used, height: hUse, heights, width: tg && !tooSmall ? tg.W : 0 }); if (!alive()) return;
    if (tooSmall) { // never cut letters off: grow the chart to hold them, and say so
      const needW = made[0].length, needH = E.oddRows(made.length, t.tech) < made.length ? made.length + 1 : made.length;
      const M = E.margins(t), bare = await E.textToGrid({ ...oLook, font: used, height: hUse, heights: null, width: 0, pad: 0, padT: 0, padB: 0, padL: 0, padR: 0 }); if (!alive()) return;
      const fitsBare = bare[0].length <= tg.W && bare.length <= tg.H;
      tooSmall = { needW, needH, inW: (needW / g.sts * 4), inH: (needH / g.rows * 4), fitsBare, M };
      made = E.placeIn(made, Math.max(needW, tg.W), Math.max(needH, tg.H), mosaic);
      tg.W = made[0].length; tg.H = made.length;
    }
    const thickOk = !t.thick || (await E.fontFit({ ...oLook, font: used, height: hUse, width: tg ? tg.W : 0, look: 'solid' }, t.tech)).ok; if (!alive()) return;
    if (tg && !tooSmall) made = E.placeIn(made, tg.W, tg.H, mosaic);
    else if (mosaic && made.length % 2 === 0) made.push('0'.repeat(made[0].length)); // an odd number of rows ends on the background color, not a stripe
    grid = made; window.__textGrid = grid; // read by the self-test
    const p = { id: 'preview', grid, palette: pal(), b: 1, dirty: true, v: Date.now(), stitch: t.stitch, hook: t.hook || undefined, special: t.special && t.tech === 'overlay' };
    const W = grid[0].length, H = grid.length, win = W / g.sts * 4, hin = H / g.rows * 4, rc = E.rowCount(t.tech, W, t.stitch);
    $('#sz').textContent = `${fmt(win)} × ${fmt(hin)} in · ${fmt(win * 2.54)} × ${fmt(hin * 2.54)} cm`;
    $('#rc3').textContent = `${(SIZE_MODES.find(x => x[0] === t.mode) || SIZE_MODES[0])[1].replace(/ \(.*/, '')}${tg && tg.label ? ': ' + tg.label.replace(/ \(.*/, '') : ''} · ${W} × ${H} · ${fmt(win)} × ${fmt(hin)} in · margins ${t.padT}/${t.padB}/${t.padL}/${t.padR}`;
    $('#rc4').textContent = `${lines.join(' / ').slice(0, 44)} · ${fontName(used)} · ${hText}`;
    $('#szinfo').textContent = `${W} ${t.tech === 'interlock' || t.tech === 'filet' ? 'squares' : 'stitches'} × ${H} rows in ${E.WEIGHTS.find(w => w.id === t.weight).name.toLowerCase()} yarn with a ${E.hookName(E.hookOf(t.weight, t))} hook (estimate).`;
    $('#sznote').innerHTML = (tg && tg.label ? `${esc(tg.label)}: ` : '') + `every row is ${rc.perRow} ${rc.unit}${rc.chain ? `, starting from a chain of ${rc.chain}` : ''}, and there are ${H} rows. The chart uses all ${(W * H).toLocaleString()} squares${tg ? ': the words sit inside your margins and the background fills every stitch around them' : ''}.` + (tg && tg.asked && tg.asked !== H && mosaic ? ` Mosaic needs an odd number of rows, so it's ${H} instead of ${tg.asked}.` : '');
    if (tg && !t.fill && lines.length > 1 && $('#brnote')) { const M = E.margins(t), used2 = made.filter(r => /[^0]/.test(r)).length; if (used2 < 0.6 * (H - M.t - M.b)) $('#brnote').textContent += '. Tip: tick poster style below to make the shorter lines bigger.'; }
    drawPv(p, t.tech, t.weight);
    if (mosaic) { const m = E.mosaic(p); $('#mos').innerHTML = (m.changed ? `${m.changed} squares get adjusted for mosaic.` : 'No adjustments needed for mosaic.') + (p.special ? ' ' + specialLine(p) : ''); }
    else $('#mos').textContent = '';
    if (tooSmall) {
      $('#fnote').innerHTML = `<b>These words don't fit this size, even in block letters at ${hUse} rows (the smallest that read clearly here). They need about ${fmt(tooSmall.inW)} × ${fmt(tooSmall.inH)} in (${tooSmall.needW} × ${tooSmall.needH}), so the preview is that size. Pick a bigger size, a lighter yarn or smaller hook, ${tooSmall.fitsBare ? 'smaller margins, ' : ''}${t.breaks === 'mine' && lines.length < t.text.split(/\s+/).filter(Boolean).length ? 'Best fit lines, ' : ''}or fewer words.</b>${tooSmall.fitsBare && !t.autoM ? ' <button class="btn sm" type="button" id="shrinkm">Shrink the margins to fit</button>' : ''}`;
      $('#sznote').innerHTML = `<b>Too small for these words.</b> ` + $('#sznote').innerHTML;
      const sb = $('#shrinkm'); if (sb) sb.onclick = async () => { // biggest equal margin that still fits
        for (let m = Math.max(tooSmall.M.t, tooSmall.M.l); m >= 0; m--) { const g2 = await E.textToGrid({ ...oLook, font: used, height: hUse, heights: null, width: 0, pad: m, padT: m, padB: m, padL: m, padR: m }); if (g2[0].length <= target(g).W && g2.length <= target(g).H) { $$('[data-mg]').forEach(x => { x.value = m; }); toast(`Margins set to ${m}`); upd(); return; } }
      };
      narrowLater({ ...o, font: used }, hUse, g, alive);
      return;
    }
    $('#fnote').textContent = 'Checking the other fonts…';
    (async () => { // rest of the font list
      for (const [f] of FONTS) { if (tried.has(f)) continue; const c = await check(f); if (!alive()) return; add(c); }
      fontList(); await fontNote(fit, used, { ...o, height: hUse }, alive, tg); if (!alive()) return;
      if (!scaleOk && $('#fnote')) $('#fnote').insertAdjacentHTML('afterbegin', `<b>${heights ? 'The smallest line' : 'Letters this small'} won't read clearly in ${esc(fontName(used))}. ${heights ? 'Untick poster style, ' : 'Slide Letter size up, '}or pick another font.</b> `);
      if (!thickOk && $('#fnote')) $('#fnote').insertAdjacentHTML('afterbegin', `<b>At this size, ${t.thick > 0 ? 'this thickness closes up some letters (like the holes in A, B or O)' : 'thinner strokes break some letters'}. Try ${t.thick > 0 ? 'a thinner setting' : 'As drawn'} or bigger letters.</b> `);
      narrowLater({ ...o, font: used }, heights ? Math.min(...heights) : hUse, g, alive);
    })();
  };
  wirePv(() => upd());
  const later = () => { clearTimeout(timer); timer = setTimeout(upd, 200); };
  $$('input,select,textarea', app).forEach(el => { el.addEventListener('input', later); el.addEventListener('change', later); });
  $('#fo').addEventListener('change', () => { t.font = $('#fo').value; });
  $$('details.step').forEach(d => d.addEventListener('toggle', () => { if (d.open) { t.step = +d.dataset.step; $$('details.step').forEach(x => { if (x !== d) x.open = false; }); } }));
  $$('[data-next]').forEach(b => b.onclick = () => { const d = $(`details.step[data-step="${b.dataset.next}"]`); d.open = true; d.scrollIntoView({ block: 'start', behavior: 'smooth' }); });
  $$('[data-smd]').forEach(b => b.onclick = () => { $('#smd').value = b.dataset.smd; $$('[data-smd]').forEach(x => x.setAttribute('aria-pressed', x === b)); upd(); });
  wireChips(app, () => upd());
  $$('[data-br]').forEach(b => b.onclick = () => { t.breaks = b.dataset.br; $$('[data-br]').forEach(x => x.setAttribute('aria-pressed', x === b)); upd(); });
  $('#lock').onclick = () => { if (!grid) return; $('#smd').value = 'count'; $$('[data-smd]').forEach(x => x.setAttribute('aria-pressed', x.dataset.smd === 'count')); $('#sw').value = grid[0].length; $('#sh').value = grid.length; t.scale = 100; $('#sc').value = 100; upd(); toast(`Size kept at ${grid[0].length} × ${grid.length}. Slide Letter size to scale the letters.`); };
  $$('[data-mg]').forEach(el => el.addEventListener('input', () => { if ($('#msame').checked) $$('[data-mg]').forEach(x => { if (x !== el) x.value = el.value; }); }));
  $('#msame').addEventListener('change', e => { if (e.target.checked) { const v = $('#padT').value; $$('[data-mg]').forEach(x => { x.value = v; }); } });
  editable($('#bgn'), v => { t.bgName = v; }); editable($('#fgn'), v => { t.fgName = v; }); editable($('#acn'), v => { t.acName = v; });
  $('#mk').onclick = async () => {
    await upd(); if (!grid) { toast('Type some words first'); $('#tx').focus(); return; }
    const name = t.name.trim() || t.text.split('\n').join(' ').trim().slice(0, 40);
    const size = { weight: t.weight }; if (t.hook) size.hook = t.hook; if (+t.gs || +t.gr) size.gauge = { [t.tech]: gUsed };
    const p = newPattern(name, grid, pal(), { b: 1, size, stitch: t.tech === 'tapestry' ? t.stitch : undefined, special: t.tech === 'overlay' && t.special });
    ui(p.id).tech = t.tech; persist(); textState = null; location.hash = '#/p/' + p.id;
  };
  show(); upd();
}

// ---------------------------------------------------------------- filet maker
const FILET_STARTS = [['blank', 'Blank mesh'], ['border', 'Border only'], ['diamond', 'Diamond'], ['heart', 'Heart'], ['check', 'Checkerboard'], ['stripes', 'Block stripes']];
function filetStart(kind, W, H) {
  const g = Array.from({ length: H }, () => Array(W).fill(0));
  const cx = (W - 1) / 2, cy = (H - 1) / 2;
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const edge = r === 0 || c === 0 || r === H - 1 || c === W - 1;
    let v = 0;
    if (kind === 'border') v = edge;
    if (kind === 'diamond') { const d = Math.abs(c - cx) / (W / 2 - 1) + Math.abs(r - cy) / (H / 2 - 1); v = edge || (d <= 1 && d > 0.62) || d < 0.18; }
    if (kind === 'heart') { const x = (c - cx) / (W * 0.36), y = -(r - cy) / (H * 0.36) + 0.15; v = edge || Math.pow(x * x + y * y - 1, 3) - x * x * y * y * y <= 0; }
    if (kind === 'check') v = edge || ((Math.floor((r - 1) / 3) + Math.floor((c - 1) / 3)) % 2 === 0 && !(r % 3 === 0 || c % 3 === 0));
    if (kind === 'stripes') v = edge || (r % 4 === 2);
    g[r][c] = v ? 1 : 0;
  }
  return g.map(r => r.join(''));
}
let filetState = null;
function renderFilet() {
  document.title = 'Filet design · Crochet Hub';
  const t = filetState = filetState || { w: 31, h: 31, start: 'diamond', weight: 'thread10', thread: '#7b3f6e', threadName: 'Thread', space: '#fbf7f0', name: '' };
  app.innerHTML = `
  <h1>New filet design</h1>
  <p class="small"><a href="#/howto/filet">How filet crochet works</a> · <button type="button" class="linkbtn" data-guide="filet">Keep the guide open while I work</button></p>
  <div class="designer">
    <div class="card" style="display:grid;gap:12px">
      <div class="grid2">
        <label class="field">Squares across<input id="fw" type="number" min="3" max="300" value="${t.w}" inputmode="numeric"></label>
        <label class="field">Rows<input id="fh" type="number" min="3" max="300" value="${t.h}" inputmode="numeric"></label>
      </div>
      <label class="field">Start from<select id="fs">${FILET_STARTS.map(([v, n]) => `<option value="${v}" ${v === t.start ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label class="field">Thread or yarn<select id="fy">${E.WEIGHTS.map(w => `<option value="${w.id}" ${w.id === t.weight ? 'selected' : ''}>${w.name} · ${w.hook}</option>`).join('')}</select></label>
      <div class="grid2">
        <label class="swatch"><input type="color" id="ftc" value="${t.thread}" aria-label="Thread color"><span class="nm" id="ftn">${esc(t.threadName)}</span></label>
      </div>
      <label class="field">Pattern name<input id="fnm" value="${esc(t.name)}" placeholder="Filet design"></label>
      <button class="btn pri" type="button" id="mk">Make pattern and start drawing</button>
      <p class="small mut">You'll land in the Chart tab with drawing on. Tap or drag squares to fill blocks, turn on Mirror to draw both halves at once, and add a border with one tap. Or start from <a href="#/new/text">text</a> or a <a href="#/new/image">chart image</a> and pick Filet as the technique.</p>
    </div>
    <div><div class="row" style="margin-bottom:8px"><span class="big" id="sz"></span></div><p class="small mut" id="szinfo"></p>${pvHtml()}</div>
  </div>`;
  let grid;
  const pal = () => [{ hex: t.space, name: 'Space (open)' }, { hex: t.thread, name: t.threadName }];
  const upd = () => {
    t.w = Math.min(300, Math.max(3, Math.round(+$('#fw').value) || 31)); t.h = Math.min(300, Math.max(3, Math.round(+$('#fh').value) || 31));
    t.start = $('#fs').value; t.weight = $('#fy').value; t.thread = $('#ftc').value; t.name = $('#fnm').value;
    grid = filetStart(t.start, t.w, t.h);
    const g = E.gauge(t.weight, 'filet'), win = t.w / g.sts * 4, hin = t.h / g.rows * 4;
    $('#sz').textContent = `${win.toFixed(win < 10 ? 1 : 0)} × ${hin.toFixed(hin < 10 ? 1 : 0)} in`;
    $('#szinfo').textContent = `${t.w} squares × ${t.h} rows · foundation chain about ${t.w * 3 + 3}–${t.w * 3 + 5} · ${t.w * 3 + 1} stitches per row (estimate; swatch to check).`;
    const p = { id: 'filetprev', grid, palette: pal(), fbg: 0, v: Date.now() };
    drawPv(p, 'filet', t.weight);
  };
  $$('input,select', app).forEach(el => { el.addEventListener('input', upd); el.addEventListener('change', upd); });
  editable($('#ftn'), v => { t.threadName = v; }); wirePv(upd);
  $('#mk').onclick = () => {
    upd();
    const p = newPattern(t.name.trim() || 'Filet design', grid, pal(), { fbg: 0, defaultTech: 'filet', size: { weight: t.weight } });
    const u = ui(p.id); u.tech = 'filet'; u.tab = 'chart'; u.edit = true; u.paint = 1; u.mirror = true; persist(); filetState = null;
    location.hash = '#/p/' + p.id + '/chart';
  };
  upd();
}

// ---------------------------------------------------------------- image import
let imgState = null;
function renderImage() {
  document.title = 'Chart image to pattern · Crochet Hub';
  app.innerHTML = `
  <h1>Chart image to pattern</h1>
  <p class="small"><a href="#/howto/image">Tips for chart images</a></p>
  <div class="designer">
    <div class="card" style="display:grid;gap:12px">
      <label class="field">Chart image<input type="file" id="fi" accept="image/*"></label>
      <div class="grid2">
        <label class="field">Squares across<input id="cols" type="number" min="2" max="600" inputmode="numeric"></label>
        <label class="field">Squares down<input id="rows" type="number" min="2" max="600" inputmode="numeric"></label>
        <label class="field">Colors<select id="k">${[2, 3, 4, 5, 6, 7, 8].map(n => `<option ${n === 2 ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <label class="field">Technique<select id="itc"><option value="">Best fit</option>${TECH_KEYS.map(k => `<option value="${k}">${E.TECHS[k].name}</option>`).join('')}</select></label>
        <label class="field">Yarn weight<select id="iyw">${E.WEIGHTS.map(w => `<option value="${w.id}" ${w.id === S.settings.weight ? 'selected' : ''}>${w.name}</option>`).join('')}</select></label>
        <label class="field" id="istl">Stitch${stitchPick('ist', 'sc')}</label>
      </div>
      <label class="tg" id="ispl"><input type="checkbox" id="isp" checked> Smooth edges with special stitches</label>
      <label class="field">Pattern name<input id="nm" placeholder="My chart"></label>
      <button class="btn pri" type="button" id="mk">Make pattern</button>
    </div>
    <div><div class="row" style="margin-bottom:8px"><span class="big" id="sz"></span></div>${pvHtml()}<p class="small mut" id="info">No image yet.</p></div>
  </div>`;
  let data = null, w = 0, h = 0, result = null;
  const pick = () => $('#itc').value || (result && result.palette.length > 2 ? 'tapestry' : 'overlay');
  const extras = () => ({ stitch: pick() === 'tapestry' ? $('#ist').value : undefined, special: pick() === 'overlay' && $('#isp').checked });
  const opts = () => { $('#istl').hidden = pick() !== 'tapestry'; $('#ispl').hidden = pick() !== 'overlay'; };
  const run = () => {
    if (!data) return;
    const cols = +$('#cols').value, rows = +$('#rows').value, k = +$('#k').value;
    if (!(cols >= 2 && rows >= 2)) { $('#info').textContent = 'Enter how many squares across and down.'; return; }
    result = E.imageToGrid(data, w, h, cols, rows, k);
    const p = { id: 'preview', grid: result.grid, palette: result.palette, dirty: true, v: Date.now(), ...extras() }, tech = pick(), z = Mock.size(p, E.gauge($('#iyw').value, tech, p));
    opts(); drawPv(p, tech, $('#iyw').value); $('#sz').textContent = `${z.w.toFixed(0)} × ${z.h.toFixed(0)} in`;
    $('#info').textContent = `${cols} × ${rows} squares, ${k} colors. Rename colors and fix any squares in the Chart tab after you make it.`;
  };
  $('#fi').onchange = e => {
    const f = e.target.files[0]; if (!f) return;
    const im = new Image(); im.onload = () => {
      const max = 1400, s = Math.min(1, max / Math.max(im.width, im.height));
      w = Math.round(im.width * s); h = Math.round(im.height * s);
      const c = document.createElement('canvas'); c.width = w; c.height = h; const cx = c.getContext('2d'); cx.drawImage(im, 0, 0, w, h);
      data = cx.getImageData(0, 0, w, h).data;
      const gray = new Float32Array(w * h); for (let i = 0; i < w * h; i++) gray[i] = (data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2]) / 3;
      const d = E.detectPitch(gray, w, h);
      $('#cols').value = d.cols || 40; $('#rows').value = d.rows || 40;
      if (!$('#nm').value) $('#nm').value = f.name.replace(/\.[^.]+$/, '');
      run(); URL.revokeObjectURL(im.src);
    };
    im.src = URL.createObjectURL(f);
  };
  opts(); wirePv(run);
  ['cols', 'rows', 'k', 'itc', 'iyw', 'ist', 'isp'].forEach(id => $('#' + id).onchange = run);
  $('#mk').onclick = () => {
    if (!result) { toast('Pick a chart image first'); return; }
    const p = newPattern($('#nm').value.trim() || 'Chart', result.grid, result.palette, { size: { weight: $('#iyw').value }, ...extras() });
    ui(p.id).tech = pick(); ui(p.id).tab = 'chart'; persist();
    location.hash = '#/p/' + p.id + '/chart';
  };
}

// ---------------------------------------------------------------- settings + sync setup guide
const GUIDE = [
  ['Make a new Google Sheet', 'On your computer, go to sheets.new (or tap + in the Google Sheets app). Name it Crochet Hub.', `<div class="fake">sheets.new</div><div class="fake tap"><span class="num">1</span>Untitled spreadsheet → Crochet Hub</div>`],
  ['Open Apps Script', 'In the sheet, tap Extensions in the top menu, then Apps Script. A code editor opens in a new tab.', `<div class="row small"><span class="fake">File</span><span class="fake">Edit</span><span class="fake">View</span><span class="fake tap"><span class="num">2</span>Extensions</span></div><div class="fake" style="margin-left:40%">Apps Script</div>`],
  ['Paste the code', 'Select everything in the editor and delete it. Then tap Copy code below and paste it in. Tap the save icon.', `<div class="fake">Code.gs</div><div class="fake tap" style="min-height:90px"><span class="num">3</span>Paste the Crochet Hub code here</div>`],
  ['Deploy it', 'Tap Deploy (blue button, top right), then New deployment. Tap the gear next to Select type and pick Web app. Set Execute as: Me, and Who has access: Anyone. Tap Deploy, then Authorize access and pick your Google account.', `<div class="fake">Select type: Web app</div><div class="fake">Execute as: Me</div><div class="fake tap"><span class="num">4</span>Who has access: Anyone</div><div class="fake" style="text-align:right">Deploy</div>`],
  ['Copy the web app link', 'Google shows a Web app URL that starts with https://script.google.com/macros/s/ and ends with /exec. Tap Copy.', `<div class="fake">Web app</div><div class="fake tap"><span class="num">5</span>https://script.google.com/macros/s/AKfy…/exec · Copy</div>`],
  ['Paste it here', 'Paste the whole link into the Sync link box on this page and tap Connect. The dot in the top bar turns green when it\'s connected. Do the same on your phone and computer and they\'ll match.', `<div class="fake tap"><span class="num">6</span>Sync link: paste here</div><div class="fake" style="display:inline-block">Connect</div>`]
];
function renderSettings() {
  document.title = 'Settings · Crochet Hub';
  let gi = 0;
  app.innerHTML = `
  <h1>Settings</h1>
  <h2>Google Sheet sync</h2>
  <p class="small"><a href="#/howto/sync">What sync does</a></p>
  <div class="row"><input id="su" type="url" value="${esc(S.settings.syncUrl)}" placeholder="https://script.google.com/macros/s/…/exec" aria-label="Sync link" style="flex:1 1 280px;min-height:44px;padding:0 10px;border-radius:10px;border:1px solid var(--ln);background:var(--paper)">
  <button class="btn pri" type="button" id="conn">Connect</button><button class="btn" type="button" id="now">Sync now</button></div>
  <p class="small mut" id="sst"></p>
  <div class="card stepper" style="margin-top:14px">
    <div class="row"><b id="gt"></b><span class="mut small" id="gc" style="margin-left:auto"></span></div>
    <p id="gd"></p><div class="screen" id="gs"></div>
    <div class="row" style="margin-top:10px"><button class="btn" type="button" id="gb">Back</button><button class="btn" type="button" id="gn">Next</button><button class="btn" type="button" id="copy">Copy code</button></div>
  </div>
  <details style="margin-top:10px"><summary>See the code</summary><pre id="code">Loading…</pre></details>
  <h2>Defaults</h2>
  <div class="grid2"><label class="field">Yarn weight for new patterns<select id="dw">${E.WEIGHTS.map(w => `<option value="${w.id}" ${w.id === S.settings.weight ? 'selected' : ''}>${w.name}</option>`).join('')}</select></label>
  <label class="tg"><input type="checkbox" id="dlh" ${S.settings.lh ? 'checked' : ''}> Left-handed (read rows left to right)</label></div>
  <h2>Backup</h2>
  <div class="row"><button class="btn" type="button" id="exp">Download backup</button><label class="btn">Restore from backup<input type="file" id="imp" accept="application/json" hidden></label><button class="btn" type="button" id="seed">Add the starter patterns again</button></div>`;
  const step = () => { const [t, d, s] = GUIDE[gi]; $('#gt').textContent = t; $('#gd').textContent = d; $('#gs').innerHTML = s; $('#gc').textContent = `Step ${gi + 1} of ${GUIDE.length}`; };
  step(); $('#gb').onclick = () => { if (gi > 0) { gi--; step(); } }; $('#gn').onclick = () => { if (gi < GUIDE.length - 1) { gi++; step(); } };
  let code = ''; fetch('Code.gs').then(r => r.text()).then(t => { code = t; $('#code').textContent = t; }).catch(() => { $('#code').textContent = 'Open Code.gs in the GitHub repository to copy it.'; });
  $('#copy').onclick = async () => { try { await navigator.clipboard.writeText(code); toast('Code copied'); } catch (e) { $('details').open = true; toast('Copy was blocked. Select the code below instead.'); } };
  $('#conn').onclick = async () => {
    const v = $('#su').value.trim();
    if (v && !/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec$/.test(v)) { $('#sst').textContent = 'That doesn\'t look like a web app link. It should start with https://script.google.com/macros/s/ and end with /exec.'; return; }
    S.settings.syncUrl = v; persist();
    if (!v) { syncState('', 'Sync is off'); $('#sst').textContent = 'Sync is off.'; return; }
    $('#sst').textContent = 'Connecting…';
    const ok = await pull(false);
    if (ok) { S.patterns.forEach(p => pending.add(keyFor(p))); ['index', 'links', 'progress', 'prefs', 'stitches'].forEach(k => pending.add(k)); await push(); $('#sst').textContent = 'Connected. Everything on this device is saved to your sheet.'; }
    else $('#sst').textContent = 'Couldn\'t reach that link. Check that Who has access is set to Anyone, then copy the link again.';
  };
  $('#now').onclick = async () => { await push(); await pull(true); };
  $('#dw').onchange = e => { S.settings.weight = e.target.value; save('prefs'); };
  $('#dlh').onchange = e => { S.settings.lh = e.target.checked; memo.clear(); save('prefs'); };
  $('#exp').onclick = () => { const blob = new Blob([JSON.stringify({ patterns: S.patterns, links: S.links, progress: S.progress, stitches: SB() }, null, 1)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'crochet-hub-backup.json'; a.click(); };
  $('#imp').onchange = e => { const f = e.target.files[0]; if (!f) return; f.text().then(t => { try { const d = JSON.parse(t); (d.patterns || []).forEach(p => { if (!pat(p.id)) S.patterns.push(p); pending.add(keyFor(p)); }); S.links = S.links.concat((d.links || []).filter(l => !S.links.some(x => x.id === l.id))); Object.assign(S.progress, d.progress || {}); if (d.stitches) { const m = SB(); m.custom = m.custom.concat((d.stitches.custom || []).filter(c => !m.custom.some(x => x.id === c.id))); m.ed = Object.assign({}, d.stitches.ed, m.ed); } save('index', 'links', 'progress', 'stitches'); toast('Backup restored'); } catch (err) { toast('That file isn\'t a Crochet Hub backup'); } }); };
  $('#seed').onclick = async () => { const n = await seed(true); toast(n ? `Added ${n} starter patterns` : 'The starter patterns are already here'); };
}


// ---------------------------------------------------------------- how to
const HOWTO = [
 ['start','Start here',`<p>Crochet Hub keeps your crochet charts in one place and turns any design into row-by-row directions for four techniques. Everything saves on its own as you go. There are no Save buttons.</p>
  <ol><li>Open the <a href="#/">Library</a> and tap a pattern's picture.</li><li>Pick a technique at the top: Overlay, Inset, Interlocking or Tapestry.</li><li>Use the Work tab while you crochet: check off each step, then tap Next.</li></ol>
  <p>To make a new pattern, use <a href="#/new/text">Text</a> to type words, <a href="#/new/image">Image</a> to turn a chart screenshot into a pattern, or Blank grid in the Library to draw one.</p>`],
 ['library','Library and links',`<ul><li>Tap a picture to open the pattern. Tap a name to rename it right there; it saves when you tap away.</li><li>Drag the ⋮⋮ handle to reorder patterns or links.</li><li>The × removes a pattern or link. Undo shows for a few seconds after.</li><li>The bar under each pattern shows how many rows you've finished in the technique you picked last.</li><li>Saved links at the bottom are for any crochet link you want to keep. Each pattern also has its own links in its Notes and print tab.</li></ul>`],
 ['work','Working a row',`<ul><li>The Work tab shows one row at a time: the row number, which yarn to hold, and a strip of the chart with your next step outlined in orange.</li><li>Tap each step as you finish it. The next one gets a purple outline. When every step is checked, the row counts as done.</li><li>The big button at the bottom checks your next step, so you can keep tapping one spot. On a keyboard, Enter or Space does the same, and once the row is done it moves to the next row. Backspace unchecks the last step, and the left and right arrows change rows.</li><li>Row done checks the whole row and moves to the next one. Prev, Next and Go to move around without changing anything.</li><li>Each technique keeps its own progress, so you can switch to look at another technique without losing your place.</li><li>Left-handed (in Notes and print, or Settings) flips the steps to read left to right.</li></ul>`],
 ['overlay','Overlay mosaic',`<ul><li>Worked from the right side only, one color per row. Cut the yarn at the end of each row; the tails can become fringe or get covered by a border.</li><li>Odd rows are the background color and even rows are the motif color. Every stitch in a row uses that row's color. You never switch colors mid-row.</li><li><b>sc</b> = single crochet in the back loop only. <b>dc</b> = double crochet in the front loop of the matching stitch 2 rows below; skip the stitch behind it. First and last stitch: sc through both loops.</li><li>Mosaic has one rule that changes designs: a solid block of either color has to be an odd number of rows tall. Crochet Hub moves a few squares to follow it and tells you how many. The first and last stitches show thin stripes; that's normal.</li><li>Best for: bold shapes and letters, big solid areas.</li></ul>`],
 ['inset','Inset mosaic',`<ul><li>Same chart and same row colors as overlay, worked from the right side only.</li><li><b>sc</b> = single crochet through both loops (not back loop only like overlay).</li><li><b>ch n, sk n</b> = chain that many and skip that many stitches. The next row of the other color works its dc into those skipped stitches 2 rows below, in front of the chains.</li><li>The back is neater than overlay, but it isn't the reversed picture.</li><li>Big solid areas turn into long chains, so overlay is easier for those.</li></ul>`],
 ['interlock','Interlocking',`<ul><li>Two filet meshes, one in each color (dc, ch 1 for each square), woven through each other. Each chart square is one mesh square.</li><li>Each chart row has two steps in the tracker: first one color's mesh, then the other's. <b>Front</b> = work that square in front of the other mesh. <b>Back</b> = work it behind.</li><li>The back of the blanket shows the design mirrored with the colors swapped, so words read correctly only on the front. Turn on Show the back in the Chart tab to see it.</li><li>Interlocking uses 2 colors. With more, the motif color (picked in the Chart tab) is one mesh and everything else is the other.</li><li>No odd-row rule here: designs come out exactly as drawn.</li><li><b>Getting started:</b> before Row 1, you set up the bottom edge so the two meshes are locked together. Crocheters do this a few different ways: some start with one row of sc in one color, others make two small mesh strips first. Crochet Hub's steps begin after that setup, so pick one starting method from a tutorial and use it once at the beginning: <a href="https://stitchesnscraps.com/tutorial-intermeshing-crochet-basics/" target="_blank" rel="noopener">Intermeshing crochet basics (sc starting edge)</a> or <a href="https://illhookyouup.blogspot.com/2013/08/a-beginners-guide-to-interlock-crochet.html" target="_blank" rel="noopener">A beginner's guide to interlock crochet</a>.</li></ul>`],
 ['tapestry','Tapestry / graphgan',`<ul><li>Change colors mid-row and carry the unused yarn inside your stitches. Every square can be any color in the palette.</li><li>Work it in sc, hdc or dc. Change the stitch in the Size tab; the size, steps and mockup all update.</li><li>Steps list each color and how many stitches. A little swatch shows the color.</li><li>Turn each row (back and forth) is on by default; turn it off to work right side only.</li></ul>`],
 ['filet','Filet crochet',`<ul><li><b>What it is:</b> a mesh of open squares (<b>spaces</b>) and filled squares (<b>blocks</b>), made in one yarn or thread. The picture comes from solid against open, not from color, so it shows best held up to light or over a contrasting background.</li><li><b>Every square</b> is a dc post plus 2 stitches across. A <b>block</b> fills those 2 with dc. A <b>space</b> is ch 2 with 2 stitches skipped. Squares share their posts, so a row is 3 stitches per square, plus 1.</li><li><b>Foundation chain:</b> 3 × squares + 1, then add 2 if Row 1 starts with a block (first dc goes in the 4th ch from the hook), or add 4 if it starts with a space (first dc goes in the 8th ch from the hook). The Work tab gives you the exact number.</li><li><b>Starting each row:</b> turn, then ch 3 (counts as the first dc) if the row starts with a block, or ch 5 (counts as dc + ch 2) if it starts with a space.</li><li><b>Block over a space:</b> work the 2 dc into the ch-2 space, then dc in the next dc. <b>Space over a block:</b> ch 2, skip 2 dc, dc in the next dc. The Work tab tells you when a block sits over a space.</li><li><b>Direction:</b> Row 1 is the bottom row. You turn every row, so Row 1 reads right to left, Row 2 left to right, and so on (flipped if you turn on Left-handed).</li><li><b>Thread or yarn:</b> size 10 crochet thread with a 1.75 mm hook is traditional for doilies, curtains and table runners. Worsted yarn makes big squares for blankets and wall hangings. Pick it in the Size tab to see the finished size.</li><li><b>Finishing:</b> wet-block it flat and pin it square. Filet stretches out of shape easily until it's blocked.</li></ul><h3>Making a filet pattern</h3><ul><li><b>New filet design</b> (Library, or Filet in the top bar): pick squares across and rows, choose a starting shape, and tap Make pattern. You land in the Chart tab with drawing on.</li><li><b>Drawing:</b> tap or drag to fill blocks. Pick the space color in the palette to erase. <b>Mirror left and right</b> draws both halves at once, which is how most filet designs are made. <b>Add a border</b> puts a row of blocks all the way around. <b>Swap blocks and spaces</b> turns the design inside out.</li><li><b>Words:</b> use <a href="#/new/text">Text</a> and choose Filet crochet as the technique.</li><li><b>Existing charts:</b> any pattern can switch to Filet at the top. With more than 2 colors, pick which color is open in the Chart tab; every other color becomes a block.</li><li>Leave at least one row of spaces or a border around the design so the edges hold their shape.</li></ul>`],
 ['chart','Reading the chart',`<ul><li>Row numbers count up from the bottom: Row 1 is the bottom row. Tap a row to jump to it in the Work tab.</li><li>In mosaic: <b>X</b> = a dc. <b>Dot</b> = a plain sc in that row's color; the square only looks like the other color because the next row's dc covers it. In inset, a <b>ring</b> = ch and skip.</li><li>Stitch view colors each row with the yarn you're holding, which helps when a chart looks confusing.</li><li>Edit design: pick a color, then tap or drag on the chart to paint. Tap a color's name to rename it; tap its swatch to change it. Undo last stroke takes back your last drag.</li><li>The motif color decides what the mosaic and interlocking versions treat as the design.</li></ul>`],
 ['stitchbank','Stitch bank',`<ul><li>The <a href="#/stitches">Stitch bank</a> holds special stitches you'll see as symbols on overlay mosaic charts. Tap one for a picture of each step.</li><li>Search by name, or pick tags to narrow it down.</li><li>Left-handed switches the pictures and the steps.</li><li>Tap a name to rename it, drag ⋮⋮ to reorder, × to remove (with Undo). Add a stitch puts your own in the bank.</li><li>Read while I work keeps a stitch open in the small window while you crochet.</li></ul>`],
 ['sizing','Sizes and gauge',`<ul><li>Start with yarn, hook and stitch. Pick a yarn weight and the suggested hook is chosen for you; pick a bigger or smaller hook and the gauge estimate changes with it. Tapestry can be sc, hdc or dc. Mosaic, interlocking and filet come with their own stitches. Every size in Crochet Hub is an estimate until you swatch.</li><li>Make a 4-inch swatch in the technique you'll use, count stitches and rows, and type them in. The finished size updates.</li><li>Make it a certain size: pick a standard size (coasters, pillows, wall hangings in frame sizes like 8 × 10 and 16 × 20, baby blankets, throws up to California king), type a measurement, or type an exact stitch count. Mosaic always gets an odd number of rows. Add background keeps the design the same and adds space around it. Scale design to fit makes the design bigger, then fills the rest.</li><li>Margins: in Text to pattern, Automatic margins (on to start) keeps the border in proportion: about 6% of a set size, or 40% of the letter height when the words decide the size. Untick it to type your own. The Size tab shows how much background is on the top, bottom, left and right. Type new numbers (or tick Same on all sides) and tap Set margins.</li><li>Resize the chart: center it in an exact number of stitches (for a chain you already have), or scale it 2–4 times. Every change has Undo.</li><li>For mosaic, scaling by 3 keeps every block an odd number of rows, so letters stay crisp.</li></ul>`],
 ['text','Text to pattern',`<ul><li>Each line of text becomes a line of words. Block letters are built in and always available; the other fonts load from Google Fonts.</li><li>Work top to bottom: yarn, hook and stitch first, then size and margins, then the words.</li><li><b>Lines: Best fit for my size</b> tries every way of splitting your words into lines and picks the one with the biggest letters for the size you chose. <b>As I typed them</b> uses your lines exactly. (When the size comes from the words, your lines are always used as typed.)</li><li><b>Poster style</b> makes shorter lines bigger so every line runs the full width. <b>Automatic spacing</b> (under Spacing and alignment) keeps the gaps between letters and lines in proportion to the letters.</li><li>Size by: <b>Fit to the words</b> makes the piece just big enough for the smallest letters your font reads clearly at. <b>Standard size</b>, <b>Stitch count</b> and <b>Measurement</b> make the letters as big as that size allows, center them, and fill every other stitch with background.</li><li><b>Block letters</b> now come in any height (not just steps of 7), with even strokes: the extra rows go into the open parts of each letter. <b>Letter size</b> (Standard size, Stitch count or Measurement) scales the letters up or down, height and width together, while the piece stays the same size. In Fit to the words, tap Keep this size first.</li><li><b>Letter thickness</b> makes strokes thinner or up to 4 stitches thicker, and <b>Letter style</b> makes letters hollow, outlined in a 3rd color, or adds a drop shadow (3rd-color styles are tapestry only). Both stay inside each letter, so the piece and the spacing stay the same size. If thick letters close up their holes, that font drops off the list.</li><li>Letter height is in rows. Spacing and margins are in stitches and rows. Each side's margin (top, bottom, left, right) can be different; tick Same on all sides to change them together.</li><li>The Font list only shows fonts that stay readable with your words, size and technique. Open Taller letters unlock more fonts to see how many rows each one needs.</li><li>Mockup shows the finished piece in yarn with a ruler, Close-up shows a few inches, and Chart shows the squares.</li><li>Smooth edges with special stitches (overlay only) uses stitches from the <a href="#/stitches">Stitch bank</a> where a letter slants or curves: 2 or 3 dc in one stitch, and diagonals.</li><li>Thicker strokes and Detail only apply to the Google fonts.</li><li>For mosaic, try a few letter heights and margins. The count of adjusted squares updates as you go, and lower is cleaner.</li><li>Total width 0 fits the words. Type a number to set an exact width, like a chain you already have.</li></ul>`],
 ['image','Chart images',`<ul><li>Use a screenshot of a pixel or bead chart where every square is the same size. Crop out labels and toolbars first for the best result.</li><li>It guesses squares across and down from the grid lines. If the preview looks stretched or doubled, fix those two numbers.</li><li>Colors: pick how many colors the chart really has. Rename and fix colors or squares in the Chart tab after.</li></ul>`],
 ['print','Printing and PDFs',`<ul><li>Print tracker (in Notes and print) prints the chart and every row with a checkbox for each step, in the technique you have picked.</li><li>On iPhone: tap Share, then Print, then pinch out on the preview to save it as a PDF.</li></ul>`],
 ['sync','Google Sheet sync and backups',`<ul><li>Without sync, everything saves in this browser only. With sync, your patterns, links and progress save to a Google Sheet you own, so your phone and computer match.</li><li>Set it up once in <a href="#/settings">Settings</a>; the walkthrough there shows each screen. Then paste the same link on each device.</li><li>The dot in the top bar shows sync: green is saved, yellow is saving, red means it couldn't reach your sheet.</li><li>Download backup saves everything as a file; Restore brings it back.</li></ul>`]
];
// ----- how-to pictures: step-by-step drawings (guide.js)
function vizHtml(id) {
  const fr = (window.GuideViz || {})[id]; if (!fr || !fr.length) return '';
  const f = fr[0];
  return `<figure class="viz" data-viz="${id}" data-i="0"><div class="vframe">${f.svg}</div><figcaption>${esc(f.t)}</figcaption>${fr.length > 1 ? `<div class="vnav"><button class="btn sm" type="button" data-v="-1" disabled>Back</button><span class="small mut vcount">Step 1 of ${fr.length}</span><button class="btn sm" type="button" data-v="1">Next</button></div>` : ''}</figure>`;
}
function vizStep(fig, d) {
  const fr = window.GuideViz[fig.dataset.viz], i = Math.min(Math.max(0, +fig.dataset.i + d), fr.length - 1);
  fig.dataset.i = i; fig.querySelector('.vframe').innerHTML = fr[i].svg; fig.querySelector('figcaption').textContent = fr[i].t;
  fig.querySelector('.vcount').textContent = `Step ${i + 1} of ${fr.length}`;
  fig.querySelector('[data-v="-1"]').disabled = i === 0; fig.querySelector('[data-v="1"]').disabled = i === fr.length - 1;
}
function wireDoc(doc) {
  doc.addEventListener('click', e => {
    const v = e.target.closest('[data-v]'); if (v) { vizStep(v.closest('.viz'), +v.dataset.v); return; }
    const g = e.target.closest('[data-guide]'); if (g) { openGuide(g.dataset.guide); return; }
    if (doc !== document) { const a = e.target.closest('a[href^="#"]'); if (a) { e.preventDefault(); location.hash = a.getAttribute('href'); window.focus(); } }
  });
}
wireDoc(document);

function renderHowto(sec) {
  document.title = 'How to · Crochet Hub';
  app.innerHTML = `<h1>How to use Crochet Hub</h1>
  <p class="small mut" style="max-width:820px">Each part has pictures you can step through. Tap Read while I work to keep a part open in a small window on any page.</p>
  <nav class="row small" style="margin:8px 0 6px">${HOWTO.map(([id, t]) => `<a class="btn sm" href="#/howto/${id}">${esc(t)}</a>`).join('')}</nav>
  ${HOWTO.map(([id, t, html]) => `<section class="card howsec" id="h-${id}" style="margin-top:14px;max-width:820px"><div class="row" style="justify-content:space-between"><h2 style="margin:0">${esc(t)}</h2><button class="btn sm" type="button" data-guide="${id}">Read while I work</button></div><div class="howgrid"><div>${html}</div>${vizHtml(id)}</div></section>`).join('')}`;
  if (sec) { const el = $('#h-' + sec); if (el) setTimeout(() => el.scrollIntoView({ block: 'start' }), 0); }
}

// ---------------------------------------------------------------- stitch bank
// built-in stitches live in stitches.js; your names, notes, tags, order and own stitches save here and sync as one item
const BANK = window.StitchBank;
const SB = () => { const d = S.stitches = S.stitches || {}; d.ed = d.ed || {}; d.custom = d.custom || []; d.hidden = d.hidden || []; d.order = d.order || []; return d; };
const sbUI = { q: '', tags: [] };
function stitch(id) {
  const d = SB(), base = BANK.list.find(x => x.id === id) || d.custom.find(x => x.id === id); if (!base) return null;
  const s = Object.assign({ tags: base.g ? [BANK.groups[base.g]] : [], notes: '' }, base, d.ed[id]); s.own = !base.g; return s;
}
function stitchList() {
  const d = SB(), ids = BANK.list.map(x => x.id).concat(d.custom.map(x => x.id)), pos = id => { const i = d.order.indexOf(id); return i < 0 ? 1e6 + ids.indexOf(id) : i; };
  return ids.filter(id => !d.hidden.includes(id)).sort((a, b) => pos(a) - pos(b)).map(stitch);
}
const setStitch = (id, o) => { const d = SB(); d.ed[id] = Object.assign({}, d.ed[id], o); save('stitches'); };
const symOf = s => s.own ? BANK.symbol(s.symText ? s.symText.split('\n').map(r => r.trim().split(/\s+/)) : [['?']]) : BANK.symbol(s.sym);
const allTags = () => Array.from(new Set(Object.values(BANK.groups).concat(stitchList().flatMap(s => s.tags)))).filter(Boolean);
function stitchFrames(s) {
  if (!s.own) return BANK.steps(s, S.settings.lh);
  return [];
}
function stitchViz(s) {
  const fr = stitchFrames(s), k = 'st:' + s.id;
  if (!fr.length) { const l = (s.stepText || '').split('\n').filter(x => x.trim()); return l.length ? `<ol>${l.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : ''; }
  window.GuideViz[k] = fr; return vizHtml(k);
}
const tagMenu = (id, label, on) => `<details class="tagdd" data-dd="${id}"><summary class="btn sm">${esc(label)}</summary><div class="tagpop">${allTags().map(t => `<label class="tg"><input type="checkbox" value="${esc(t)}" ${on.includes(t) ? 'checked' : ''}> ${esc(t)}</label>`).join('')}${id === 'edit' ? '<input class="tagnew" placeholder="New tag, then tap off" aria-label="New tag">' : ''}</div></details>`;
document.addEventListener('click', e => $$('.tagdd[open]').forEach(d => { if (!d.contains(e.target)) d.open = false; }));

function renderStitches() {
  document.title = 'Stitch bank · Crochet Hub';
  app.innerHTML = `<h1>Stitch bank</h1>
  <p class="small mut" style="max-width:820px">Special stitches for overlay mosaic charts. Tap one to see it step by step. Here, sc is in the back loop only and dc is in the front loop 2 rows below, the same as <a href="#/howto/overlay">overlay mosaic</a>.</p>
  <div class="row" style="margin:10px 0 14px"><input id="sq" type="search" class="sinput" placeholder="Search stitches" aria-label="Search stitches" value="${esc(sbUI.q)}">
    ${tagMenu('filter', sbUI.tags.length ? `Tags (${sbUI.tags.length})` : 'Tags', sbUI.tags)}
    <label class="tg"><input type="checkbox" id="slh" ${S.settings.lh ? 'checked' : ''}> Left-handed</label>
    <button class="btn sm" type="button" id="sadd">Add a stitch</button>
    ${SB().hidden.length ? `<button class="btn sm" type="button" id="sback">Bring back removed (${SB().hidden.length})</button>` : ''}</div>
  <div class="bank" id="bank"></div>`;
  const draw = () => {
    const q = sbUI.q.trim().toLowerCase();
    const list = stitchList().filter(s => (!sbUI.tags.length || s.tags.some(t => sbUI.tags.includes(t))) && (!q || [s.name, s.sum, s.notes, s.stepText, s.tags.join(' ')].join(' ').toLowerCase().includes(q)));
    $('#bank').innerHTML = list.map(s => `<article class="scard" data-id="${esc(s.id)}"><a class="ssym" href="#/stitches/${esc(s.id)}" aria-label="Open ${esc(s.name)}">${symOf(s)}</a>
      <div class="smeta"><span class="nm" data-sname="${esc(s.id)}">${esc(s.name)}</span><span class="small mut">${esc(s.sum || '')}</span><a class="small" href="#/stitches/${esc(s.id)}">See the steps</a></div>
      <div class="stools"><span class="handle" aria-label="Drag to reorder" title="Drag to reorder">⋮⋮</span><button class="x" type="button" data-sdel="${esc(s.id)}" aria-label="Remove ${esc(s.name)}">×</button></div></article>`).join('') || '<p class="note">No stitches match. Clear the search or the tags.</p>';
    $$('[data-sname]').forEach(el => editable(el, v => setStitch(el.dataset.sname, { name: v })));
    $$('[data-sdel]').forEach(b => b.onclick = () => removeStitch(b.dataset.sdel));
    sortable($('#bank'), '.scard', ids => {
      const full = stitchList().map(s => s.id), slots = full.map((id, i) => ids.includes(id) ? i : -1).filter(i => i >= 0);
      slots.forEach((i, n) => { full[i] = ids[n]; }); SB().order = full; save('stitches');
    });
  };
  draw();
  $('#sq').oninput = e => { sbUI.q = e.target.value; draw(); };
  $$('[data-dd=filter] input').forEach(i => i.onchange = () => { sbUI.tags = $$('[data-dd=filter] input:checked').map(x => x.value); $('[data-dd=filter] summary').textContent = sbUI.tags.length ? `Tags (${sbUI.tags.length})` : 'Tags'; draw(); });
  $('#slh').onchange = e => { S.settings.lh = e.target.checked; memo.clear(); save('prefs'); renderGuide(); };
  $('#sadd').onclick = () => { const c = { id: 's' + uid(), name: 'New stitch', symText: '', stepText: '', sum: '' }; SB().custom.push(c); save('stitches'); location.hash = '#/stitches/' + c.id; };
  if ($('#sback')) $('#sback').onclick = () => { SB().hidden = []; save('stitches'); renderStitches(); };
}
function removeStitch(id) {
  const s = stitch(id), d = SB(); d.hidden.push(id); save('stitches');
  if (nav()[1] === id) location.hash = '#/stitches'; else renderStitches();
  toast(`Removed ${s.name}`, () => { d.hidden = SB().hidden = SB().hidden.filter(x => x !== id); save('stitches'); render(); });
}
function renderStitch(s) {
  document.title = s.name + ' · Stitch bank';
  const list = stitchList(), i = list.findIndex(x => x.id === s.id), pv = list[i - 1], nx = list[i + 1], fr = stitchFrames(s);
  app.innerHTML = `<div class="phead"><a class="btn sm" href="#/stitches">Stitch bank</a><h1 id="snm">${esc(s.name)}</h1><button class="x" type="button" id="sdel" aria-label="Remove ${esc(s.name)}">×</button></div>
  <div class="row small" style="margin:8px 0 14px"><label class="tg"><input type="checkbox" id="slh" ${S.settings.lh ? 'checked' : ''}> Left-handed</label><button class="btn sm" type="button" data-guide="st:${esc(s.id)}">Read while I work</button>
    ${tagMenu('edit', s.tags.length ? s.tags.join(', ') : 'Add tags', s.tags)}</div>
  <div class="sdetail">
    <section class="card"><h2 style="margin-top:0">On the chart</h2><div class="ssym big">${symOf(s)}</div>
      ${s.own ? `<label class="field">Chart symbol: one character per square with spaces between, new line for a second row<textarea id="ssy" style="min-height:64px" placeholder="/ 2">${esc(s.symText)}</textarea></label>
      <label class="field" style="margin-top:10px">What it is<textarea id="ssu" style="min-height:64px">${esc(s.sum)}</textarea></label>`
      : `<p>${esc(s.sum)}</p>${s.bob ? '<p class="small mut">Your pages don\'t show a chart symbol for this one, so the oval is just a stand-in.</p>' : ''}${s.back ? `<p class="small mut">On the back, ${s.back} stitch${s.back > 1 ? 'es get' : ' gets'} skipped.</p>` : ''}
      ${s.fix ? `<p class="note small">${esc(s.fix)}</p>` : ''}<p class="small mut">Page ${s.pg} in your book's Special Stitches section.</p>`}</section>
    <section class="card"><h2 style="margin-top:0">Steps</h2>
      ${s.own ? `<label class="field">One step per line<textarea id="sst2" style="min-height:160px">${esc(s.stepText)}</textarea></label>` : `${stitchViz(s)}<ol>${fr.map(f => `<li>${esc(f.t)}</li>`).join('')}</ol>`}</section>
    <section class="card"><h2 style="margin-top:0">Your notes</h2><label class="field"><textarea id="snt" aria-label="Your notes" placeholder="Saves when you tap off">${esc(s.notes)}</textarea></label></section>
  </div>
  <div class="row" style="margin-top:14px;justify-content:space-between">${pv ? `<a class="btn sm" href="#/stitches/${esc(pv.id)}">Previous: ${esc(pv.name)}</a>` : '<span></span>'}${nx ? `<a class="btn sm" href="#/stitches/${esc(nx.id)}">Next: ${esc(nx.name)}</a>` : ''}</div>`;
  editable($('#snm'), v => setStitch(s.id, { name: v }));
  $('#sdel').onclick = () => removeStitch(s.id);
  $('#slh').onchange = e => { S.settings.lh = e.target.checked; memo.clear(); save('prefs'); renderStitch(stitch(s.id)); renderGuide(); };
  const bind = (sel, k) => { const el = $(sel); if (el) el.onchange = () => { setStitch(s.id, { [k]: el.value }); if (k === 'symText') $('.ssym.big').innerHTML = symOf(stitch(s.id)); }; };
  bind('#snt', 'notes'); bind('#ssy', 'symText'); bind('#ssu', 'sum'); bind('#sst2', 'stepText');
  const dd = $('[data-dd=edit]');
  dd.addEventListener('change', e => {
    let tags = $$('input:checked', dd).map(x => x.value);
    if (e.target.classList.contains('tagnew')) { const v = e.target.value.trim(); if (!v) return; const same = allTags().find(t => t.toLowerCase() === v.toLowerCase()) || v; if (!tags.includes(same)) tags.push(same); }
    setStitch(s.id, { tags });
    if (e.target.classList.contains('tagnew')) renderStitch(stitch(s.id)); else $('summary', dd).textContent = tags.length ? tags.join(', ') : 'Add tags';
  });
}

// ----- floating guide window: drag by the top bar, resize from the corner, shrink to a tab; saves with your settings
const G = () => (S.settings.guide = Object.assign({ open: false, min: false, sec: 'start' }, S.settings.guide || {}));
let pipWin = null;
function guideDefaults(g) {
  const vw = innerWidth, vh = innerHeight;
  if (g.w == null) { if (vw < 700) { g.w = vw - 20; g.h = Math.min(Math.round(vh * .5), 460); g.x = 10; g.y = 62; } else { g.w = 390; g.h = Math.min(560, vh - 110); g.x = vw - 410; g.y = 76; } }
  g.w = Math.min(Math.max(240, g.w), vw - 8); g.h = Math.min(Math.max(160, g.h), vh - 8);
  g.x = Math.min(Math.max(4, g.x), vw - g.w - 4); g.y = Math.min(Math.max(4, g.y), vh - 48);
}
function guideInner(g, inPip) {
  const sts = stitchList(), hit = /^st:/.test(g.sec) && stitch(g.sec.slice(3));
  const cur = hit ? [g.sec, hit.name, ''] : HOWTO.find(h => h[0] === g.sec) || HOWTO[0];
  return `<div class="ghead"><select id="gsec" aria-label="Guide topic">${HOWTO.map(([id, t]) => `<option value="${id}" ${id === cur[0] ? 'selected' : ''}>${esc(t)}</option>`).join('')}<optgroup label="Stitch bank">${sts.map(x => `<option value="st:${esc(x.id)}" ${'st:' + x.id === cur[0] ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</optgroup></select>
    ${inPip ? '' : `${'documentPictureInPicture' in window ? '<button type="button" class="gbtn" id="gpip" title="Open in its own window that stays on top">Pop out</button>' : ''}<button type="button" class="gbtn" id="gmin" title="Shrink to a tab" aria-label="Shrink">–</button><button type="button" class="gbtn" id="gx" title="Close" aria-label="Close">×</button>`}</div>
    <div class="gbody">${hit ? `<div class="ssym">${symOf(hit)}</div>${stitchViz(hit)}${hit.notes ? `<p class="pre">${esc(hit.notes)}</p>` : ''}<p class="small"><a href="#/stitches/${esc(hit.id)}">Open in the Stitch bank</a></p>` : `${vizHtml(cur[0])}${cur[2]}<p class="small"><a href="#/howto/${cur[0]}">Open on the How to page</a></p>`}</div>${inPip ? '' : '<div class="gsize" title="Drag to resize" aria-hidden="true"></div>'}`;
}
function saveGuide() { save('prefs'); }
function renderGuide() {
  const g = G();
  let win = $('#guide'), tab = $('#gtab');
  if (!win) { win = document.createElement('div'); win.id = 'guide'; win.className = 'gwin'; win.setAttribute('role', 'dialog'); win.setAttribute('aria-label', 'Guide'); document.body.appendChild(win); }
  if (!tab) { tab = document.createElement('button'); tab.id = 'gtab'; tab.type = 'button'; tab.className = 'gtab'; tab.textContent = 'Guide'; document.body.appendChild(tab); tab.onclick = () => { g.min = false; saveGuide(); renderGuide(); }; }
  if (pipWin) { win.hidden = true; tab.hidden = true; fillPip(); return; }
  win.hidden = !g.open || g.min; tab.hidden = !(g.open && g.min);
  if (win.hidden) return;
  guideDefaults(g);
  Object.assign(win.style, { left: g.x + 'px', top: g.y + 'px', width: g.w + 'px', height: g.h + 'px' });
  win.innerHTML = guideInner(g, false);
  $('#gsec', win).onchange = e => { g.sec = e.target.value; saveGuide(); renderGuide(); };
  $('#gx', win).onclick = () => { g.open = false; saveGuide(); renderGuide(); };
  $('#gmin', win).onclick = () => { g.min = true; saveGuide(); renderGuide(); };
  const pb = $('#gpip', win); if (pb) pb.onclick = popOut;
  const drag = (el, mode) => el.addEventListener('pointerdown', e => {
    if (mode === 'move' && e.target.closest('select,button')) return;
    e.preventDefault(); el.setPointerCapture(e.pointerId);
    const sx = e.clientX, sy = e.clientY, o = { x: g.x, y: g.y, w: g.w, h: g.h };
    const mv = ev => {
      if (mode === 'move') { g.x = o.x + ev.clientX - sx; g.y = o.y + ev.clientY - sy; } else { g.w = o.w + ev.clientX - sx; g.h = o.h + ev.clientY - sy; }
      guideDefaults(g); Object.assign(win.style, { left: g.x + 'px', top: g.y + 'px', width: g.w + 'px', height: g.h + 'px' });
    };
    const up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); saveGuide(); };
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  });
  drag($('.ghead', win), 'move'); drag($('.gsize', win), 'size');
}
function openGuide(sec) { const g = G(); if (sec) g.sec = sec; g.open = true; g.min = false; saveGuide(); renderGuide(); }
async function popOut() {
  const g = G();
  try {
    pipWin = await documentPictureInPicture.requestWindow({ width: Math.max(320, g.w), height: Math.max(360, g.h) });
    document.querySelectorAll('link[rel=stylesheet]').forEach(l => pipWin.document.head.appendChild(l.cloneNode()));
    pipWin.document.body.className = 'pip'; wireDoc(pipWin.document);
    pipWin.addEventListener('pagehide', () => { pipWin = null; renderGuide(); });
    renderGuide();
  } catch (e) { pipWin = null; toast('This browser couldn\'t open a separate window'); }
}
function fillPip() {
  const g = G(), d = pipWin.document; d.title = 'Guide · Crochet Hub';
  d.body.innerHTML = `<div class="gwin">${guideInner(g, true)}</div>`;
  d.getElementById('gsec').onchange = e => { g.sec = e.target.value; saveGuide(); fillPip(); };
}
addEventListener('resize', () => { if (G().open && !G().min && !pipWin) renderGuide(); });

// ---------------------------------------------------------------- start
async function seed(force) {
  try {
    const list = await (await fetch('patterns.json', { cache: 'no-cache' })).json(); let n = 0;
    S.seen = S.seen || [];
    if (!S.seen.length && S.patterns.length) S.seen = S.patterns.map(p => p.id);
    for (const p of list) {
      if (p.replaces && !S.seen.includes(p.id)) {
        const i = S.patterns.findIndex(x => x.id === p.replaces);
        if (i >= 0) { S.patterns.splice(i, 1); delete S.progress[p.replaces]; delete S.ui[p.replaces]; pending.add('p:' + p.replaces); pending.add('progress'); }
      }
      if (pat(p.id) || (!force && S.seen.includes(p.id))) continue;
      p.v = 1; p.created = Date.now(); S.patterns.push(p); pending.add(keyFor(p)); n++;
    }
    list.forEach(p => { if (!S.seen.includes(p.id)) S.seen.push(p.id); });
    if (n) save('index'); else persist();
    return n;
  } catch (e) { return 0; }
}
(async () => {
  render(); renderGuide();
  if (S.settings.syncUrl) { await pull(false); renderGuide(); }
  const added = await seed(false); if (added) toast(`Added ${added} new pattern${added > 1 ? 's' : ''} to your library`);
  render();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.settings.syncUrl) pull(false); else if (document.visibilityState === 'hidden') push(); });
})();
})();
