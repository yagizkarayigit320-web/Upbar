'use strict';
/* ---------- Programı yazıdan oluşturma ----------
   Örnek satırlar:
     PAZARTESİ - Upper A (Üst Vücut)
     • Incline Dumbbell Press — 3x6-8 (90 sn)
     Leg Press — 3x6-8 (2-3 dk)
     Plank — 3x45-60 sn (60 sn)
   Gün başlığı: gün adı geçen satır (veya hemen altında hareket olan başlık).
   Hareket: "set x tekrar" içeren satır. Dinlenme yazılmazsa 90 sn kabul edilir. */

const trNorm = s => s.toLocaleLowerCase('tr').replace(/[çğıöşü]/g, c => ({'ç': 'c', 'ğ': 'g', 'ı': 'i', 'ö': 'o', 'ş': 's', 'ü': 'u'}[c]));
const DAY_WORDS = [['pazartesi', 1], ['sali', 2], ['carsamba', 3], ['persembe', 4], ['cuma', 5], ['cumartesi', 6], ['pazar', 7],
  ['monday', 1], ['tuesday', 2], ['wednesday', 3], ['thursday', 4], ['friday', 5], ['saturday', 6], ['sunday', 7]];
const DEFAULT_REST = 90;

function findWeekday(line) {
  const n = trNorm(line);
  for (const [w, d] of DAY_WORDS) {
    const m = n.match(new RegExp('(^|[^a-z])(' + w + ')(?![a-z])'));
    if (m) return {weekday: d, index: m.index + m[1].length, length: w.length};
  }
  return null;
}
const cleanLine = s => s.replace(/^\s*(?:[•●▪◦►✓✔·*\-–—]+|\d{1,2}\s*[.)])\s*/, '').replace(/[*_#`]+/g, '').trim();
const trimSep = s => s.replace(/^[\s\-–—:|.,]+|[\s\-–—:|.,]+$/g, '').trim();
const toNum = s => Number(String(s).replace(',', '.'));

/* "3x6-8", "3 x 10", "3×45-60 sn", "3 set x 10" */
const SETREP = /(\d{1,2})\s*(?:set\w*\s*)?[x×X*]\s*(\d{1,4})(?:\s*[-–—\/]\s*(\d{1,4}))?(\s*(?:sn|saniye|sec\w*|s)(?![a-zçğıöşü]))?/i;
/* "3 set 10 tekrar", "3 set 8-10", "4 set 30 sn" */
const SETREP2 = /(\d{1,2})\s*set\w*[\s,]*(\d{1,4})(?:\s*[-–—\/]\s*(\d{1,4}))?\s*(tekrar|tk|rep\w*|sn|saniye|sec\w*)?/i;
const REST = /(\d+(?:[.,]\d+)?)(?:\s*[-–—]\s*(\d+(?:[.,]\d+)?))?\s*(dakika|dk|min\w*|saniye|sn|sec\w*|s|'|″|")(?![a-zçğıöşü])/i;

function parseExercise(raw) {
  const line = cleanLine(raw);
  const m = line.match(SETREP) || line.match(SETREP2);
  if (!m) return null;
  const sets = +m[1];
  let a = +m[2], b = m[3] ? +m[3] : a;
  if (b < a) [a, b] = [b, a];
  if (!(sets >= 1 && sets <= 20 && a >= 1)) return null;
  const unit = m[4] && /^(sn|saniye|sec|s)/i.test(m[4].trim()) ? 'sn' : 'tekrar';
  let name = trimSep(line.slice(0, m.index).replace(/\([^)]*$/, ''));
  const rest = line.slice(m.index + m[0].length);
  if (!name) name = trimSep(rest.replace(/\([^)]*\)/g, '').replace(REST, ''));
  name = name.replace(/\s+/g, ' ').slice(0, 60);
  if (!name || !/[a-zçğıöşü]/i.test(name)) return null;
  let r1 = DEFAULT_REST, r2 = DEFAULT_REST;
  const rm = rest.match(REST);
  if (rm) {
    const mult = /^(dakika|dk|min|')/i.test(rm[3]) ? 60 : 1;
    r1 = Math.round(toNum(rm[1]) * mult); r2 = rm[2] ? Math.round(toNum(rm[2]) * mult) : r1;
    if (r2 < r1) [r1, r2] = [r2, r1];
    if (!(r1 > 0 && r2 <= 1200)) r1 = r2 = DEFAULT_REST;
  }
  const optional = /isteğe bağlı|istege bagli|opsiyonel|optional/i.test(line);
  return {name, sets, repMin: a, repMax: b, unit, rest: r1, restMax: r2, optional};
}

function parseProgram(text) {
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(l => l && /[a-zçğıöşü0-9]/i.test(l));
  const days = [], skipped = [], warnings = [];
  let cur = null, name = '';
  lines.forEach((line, i) => {
    const ex = parseExercise(line);
    if (ex) {
      if (!cur) { cur = {weekday: 0, title: 'Antrenman', ex: []}; days.push(cur); }
      cur.ex.push(ex);
      return;
    }
    const wd = findWeekday(line);
    const nextIsEx = i + 1 < lines.length && !!parseExercise(lines[i + 1]);
    if (wd || (nextIsEx && cleanLine(line).length <= 60)) {
      const c = cleanLine(line);
      let title = c;
      if (wd) { const w = findWeekday(c); if (w) title = c.slice(0, w.index) + ' ' + c.slice(w.index + w.length); }
      title = trimSep(title.replace(/^\(\s*\)|\(\s*\)$/g, ''));
      /* "Gün 1: Push" → "Push" */
      const bare = trimSep(title.replace(/^(gün|gun|day|antrenman)\s*\d+\s*/i, ''));
      if (bare && bare !== title && /[a-zçğıöşü]/i.test(bare)) title = bare;
      title = title.slice(0, 40);
      cur = {weekday: wd ? wd.weekday : 0, title: title || 'Antrenman', ex: []};
      days.push(cur);
    } else if (i === 0 && cleanLine(line).length <= 40) name = trimSep(cleanLine(line));
    else skipped.push(line);
  });
  /* Boş günler atılır, gün adı olmayan veya tekrar eden günlere boş bir gün verilir */
  const out = days.filter(d => d.ex.length);
  const used = new Set();
  out.forEach(d => { if (d.weekday && used.has(d.weekday)) { warnings.push(`${WEEKDAYS[d.weekday]} iki kez yazılmış; ikincisi başka bir güne kondu.`); d.weekday = 0; } if (d.weekday) used.add(d.weekday); });
  let last = 0;
  out.forEach(d => {
    if (!d.weekday) {
      let w = [1, 2, 3, 4, 5, 6, 7].find(x => x > last && !used.has(x)) || [1, 2, 3, 4, 5, 6, 7].find(x => !used.has(x));
      if (w) { d.weekday = w; used.add(w); }
    }
    last = d.weekday || last;
  });
  const kept = out.filter(d => d.weekday);
  if (kept.length < out.length) warnings.push('Haftada en fazla 7 gün olabilir; fazlası alınmadı.');
  kept.sort((a, b) => a.weekday - b.weekday);
  return {name, days: kept, skipped, warnings};
}

/* Yapıştırılan program yeni bir program olarak eklenir. Her hareket yeni kimlik alır (programlar birbirini etkilemez);
   başka programda aynı isimli hareket varsa geçmiş kayıtları ve artış miktarı yeni harekete kopyalanır. */
function applyProgram(parsed) {
  const oldDay = {};
  allDays().forEach(d => d.ex.forEach(id => oldDay[id] = d.weekday));
  const before = Object.keys(S.ex);
  const lastDate = id => Object.keys(S.history[id] || {}).sort().pop() || '';
  const source = (name, weekday) => {
    const key = trNorm(name.trim());
    const ids = before.filter(id => trNorm(S.ex[id].name.trim()) === key).sort((a, b) => lastDate(b).localeCompare(lastDate(a)));
    return ids.find(id => oldDay[id] === weekday) || ids[0] || null;
  };
  const days = parsed.days.map(d => ({
    id: uid(), weekday: d.weekday, title: d.title,
    ex: d.ex.map(e => {
      const id = uid(), old = source(e.name, d.weekday);
      S.ex[id] = Object.assign({id, step: old ? S.ex[old].step : 2.5}, e);
      if (old && S.history[old]) S.history[id] = JSON.parse(JSON.stringify(S.history[old]));
      return id;
    })
  }));
  addProgram({id: uid(), name: parsed.name || 'Programım', days});
}

/* ---------- Yapıştırma penceresi ---------- */
let pasteText = '';
const PASTE_HINT = `PAZARTESİ - Upper A
• Incline Dumbbell Press — 3x6-8 (90 sn)
• Lateral Raise — 4x12-15 (60 sn)

SALI - Lower A
• Leg Press — 3x6-8 (2-3 dk)
• Plank — 3x45-60 sn (60 sn)`;

function pasteModal() {
  const canClip = (native && native.clipboard) || (navigator.clipboard && navigator.clipboard.readText);
  openModal(`<h3>Programı yapıştır</h3>
    <p class="note">Programını kopyalayıp aşağıya yapıştır. Günler ve hareketler otomatik anlaşılır; oluşturmadan önce aşağıda kontrol edebilirsin.</p>
    ${canClip ? '<button class="btn" data-a="clip">Panodan yapıştır</button>' : ''}
    <textarea id="pt" rows="8" placeholder="${esc(PASTE_HINT)}" autocomplete="off" spellcheck="false">${esc(pasteText)}</textarea>
    <div id="pv"></div>
    <button class="btn" data-a="close">Vazgeç</button>`);
  const t = $('#pt');
  t.oninput = () => { pasteText = t.value; renderPastePreview(); };
  renderPastePreview();
}
function renderPastePreview() {
  const pv = $('#pv');
  if (!pv) return;
  if (!pasteText.trim()) { pv.innerHTML = ''; return; }
  const p = parseProgram(pasteText), n = p.days.reduce((s, d) => s + d.ex.length, 0);
  pv.innerHTML = (p.name && p.days.length ? `<p class="note">Program adı: <b style="color:var(--text)">${esc(p.name)}</b></p>` : '') +
    (p.days.length ? p.days.map(d => `<div class="pvDay"><b>${WEEKDAYS[d.weekday]}</b><small> · ${esc(d.title)}</small>
      ${d.ex.map(e => `<div class="pvEx"><span>${esc(e.name)}${e.optional ? ' <i>(isteğe bağlı)</i>' : ''}</span><small>${e.sets}×${repText(e)} · ${restText(e)}</small></div>`).join('')}</div>`).join('')
    : '<p class="err">Hiç hareket bulunamadı. Satırlarda "3x8-10" gibi set ve tekrar yazdığından emin ol.</p>') +
    p.warnings.map(w => `<p class="note">⚠ ${esc(w)}</p>`).join('') +
    (p.skipped.length ? `<p class="note">Anlaşılamayan ${p.skipped.length} satır atlandı: ${p.skipped.slice(0, 4).map(s => '“' + esc(s.slice(0, 40)) + '”').join(', ')}${p.skipped.length > 4 ? '…' : ''}</p>` : '') +
    (p.days.length ? `<button class="btn main" data-a="pasteOk">Programı oluştur (${p.days.length} gün, ${n} hareket)</button>` : '');
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]');
  if (!b) return;
  const a = b.dataset.a;
  if (a === 'paste') pasteModal();
  else if (a === 'clip') {
    const put = s => { if (!s) { toast('Panoda yazı yok'); return; } pasteText = s; $('#pt').value = s; renderPastePreview(); };
    if (native && native.clipboard) put(native.clipboard());
    else navigator.clipboard.readText().then(put, () => toast('Panoya erişilemedi; yazı alanına basılı tutup yapıştır.'));
  }
  else if (a === 'pasteOk') {
    const p = parseProgram(pasteText);
    if (!p.days.length) return;
    closeModal(); applyProgram(p); pasteText = ''; toast('Program oluşturuldu');
  }
});
