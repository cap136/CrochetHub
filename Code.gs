/**
 * Crochet Hub – Google Sheet sync (Apps Script web app)
 * Paste into Extensions > Apps Script of a Google Sheet, then
 * Deploy > New deployment > Web app > Execute as: Me > Who has access: Anyone.
 * Copy the web app URL into Crochet Hub > Settings > Sync.
 *
 * Stores one row per key in the "Store" tab: key | updated | chunk1 | chunk2 | ...
 * Values longer than a cell holds are split across columns.
 */
const SHEET = 'Store';
const CHUNK = 45000;

function sheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET);
  if (!sh) {
    sh = ss.insertSheet(SHEET);
    sh.getRange(1, 1, 1, 3).setValues([['key', 'updated', 'value']]);
    sh.setFrozenRows(1);
  }
  return sh;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function readAll_() {
  const sh = sheet_();
  const last = sh.getLastRow();
  const out = {};
  if (last < 2) return out;
  const width = Math.max(3, sh.getLastColumn());
  const vals = sh.getRange(2, 1, last - 1, width).getValues();
  vals.forEach(function (r) {
    if (!r[0]) return;
    out[r[0]] = { updated: r[1], value: r.slice(2).join('') };
  });
  return out;
}

function write_(key, value) {
  const sh = sheet_();
  const last = sh.getLastRow();
  let row = -1;
  if (last >= 2) {
    const keys = sh.getRange(2, 1, last - 1, 1).getValues();
    for (let i = 0; i < keys.length; i++) if (keys[i][0] === key) { row = i + 2; break; }
  }
  if (row < 0) row = last + 1;
  const chunks = [];
  for (let i = 0; i < value.length; i += CHUNK) chunks.push(value.slice(i, i + CHUNK));
  if (!chunks.length) chunks.push('');
  const width = Math.max(sh.getLastColumn(), chunks.length + 2);
  const line = [key, new Date().toISOString()].concat(chunks);
  while (line.length < width) line.push('');
  sh.getRange(row, 1, 1, line.length).setValues([line]);
}

function remove_(key) {
  const sh = sheet_();
  const last = sh.getLastRow();
  if (last < 2) return;
  const keys = sh.getRange(2, 1, last - 1, 1).getValues();
  for (let i = keys.length - 1; i >= 0; i--) if (keys[i][0] === key) sh.deleteRow(i + 2);
}

function doGet() {
  return json_({ ok: true, data: readAll_() });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const body = JSON.parse(e.postData.contents || '{}');
    const items = body.items || [];
    items.forEach(function (it) {
      if (it.remove) remove_(it.key);
      else write_(it.key, typeof it.value === 'string' ? it.value : JSON.stringify(it.value));
    });
    return json_({ ok: true, saved: items.length });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}
