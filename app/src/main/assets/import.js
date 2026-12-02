'use strict';
/* ---------- Programı yazıdan oluşturma ----------
   Yazıyı anlama kuralları parser.js dosyasındadır (parseProgram). */
const trNorm = s => s.toLocaleLowerCase('tr').replace(/[çğıöşü]/g, c => ({'ç': 'c', 'ğ': 'g', 'ı': 'i', 'ö': 'o', 'ş': 's', 'ü': 'u'}[c]));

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
