'use strict';
const WEEKDAYS = ['', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
const WD_SHORT = ['', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
const KEY = 'antrenman-veri';
const $ = s => document.querySelector(s);
const native = window.Android;
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const num = n => String(Math.round(n * 100) / 100).replace('.', ',');
const pad = n => String(n).padStart(2, '0');
const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = () => iso(new Date());

/* ---------- Veri ---------- */
/* Birden fazla program tutulur: S.programs = [{id, name, days}], S.active = kullanılan programın id'si.
   Her hareket (S.ex) tek bir programa aittir. */
function freshState() {
  return {v: 2, programs: [], active: null, ex: {}, drafts: {}, history: {}, profile: null, settings: {theme: 'gri', saveH: 0, saveM: 0}};
}
/* Eski sürümün tek programlı verisi (v1) ilk program olarak taşınır ve kullanılmaya devam eder */
function migrate(s) {
  if (s && s.v === 1 && s.program) {
    const id = uid();
    s.programs = [{id, name: s.program.name || 'Programım', days: s.program.days}];
    s.active = id; delete s.program; s.v = 2;
  }
  return s;
}
function validState(s) {
  return !!(s && s.v === 2 && Array.isArray(s.programs) && s.ex && s.drafts && s.history && s.settings &&
    s.programs.every(p => p && p.id && Array.isArray(p.days) && p.days.every(d => Array.isArray(d.ex) && d.ex.every(id => s.ex[id]))));
}
function loadState() {
  let raw = null;
  try { raw = native ? native.load() : localStorage.getItem(KEY); } catch (e) {}
  if (raw) {
    try { const s = migrate(JSON.parse(raw)); if (validState(s)) return s; } catch (e) {}
    try { if (native) native.keepBroken(raw); else localStorage.setItem(KEY + '-bozuk', raw); } catch (e) {}
  }
  return freshState();
}
let S = loadState();
const NO_PROGRAM = Object.freeze({id: null, name: '', days: Object.freeze([])});
/* Antrenman sayfasının gösterdiği program (yoksa boş) */
const prog = () => S.programs.find(p => p.id === S.active) || NO_PROGRAM;
const allDays = () => S.programs.flatMap(p => p.days);
const findDay = id => allDays().find(d => d.id === id);
const progOfDay = id => S.programs.find(p => p.days.some(d => d.id === id));
function deleteExercises(ids) { ids.forEach(x => { delete S.ex[x]; delete S.drafts[x]; delete S.history[x]; }); }
/* Her değişiklik zaman damgası alır (bulut eşitlemesinde hangisinin yeni olduğu buna göre seçilir) ve buluta gönderilir */
function save() {
  S.updatedAt = Date.now();
  persist();
  if (window.cloudChanged) window.cloudChanged();
}
/* Yalnızca telefona yazar; zaman damgasını değiştirmez */
function persist() {
  const raw = JSON.stringify(S);
  try {
    const ok = native ? native.save(raw) : (localStorage.setItem(KEY, raw), true);
    if (!ok) toast('Kayıt başarısız! Telefonda yer olduğundan emin ol.');
  } catch (e) { toast('Kayıt başarısız!'); }
}

/* ---------- Günlük kayıt ---------- */
/* Girilen her değer anında bugünün tarihiyle geçmişe yazılır. */
/* Eski sürümde kayıt saatini bekleyen veriler geçmişe taşınır */
function flushDrafts() {
  const ids = Object.keys(S.drafts);
  ids.forEach(id => {
    const d = S.drafts[id];
    (S.history[id] = S.history[id] || {})[d.date] = {kg: d.kg, sets: d.sets, reps: d.reps};
    delete S.drafts[id];
  });
  if (ids.length) save();
}
function lastEntry(id) {
  const h = S.history[id] || {};
  const k = Object.keys(h).sort().pop();
  return k ? Object.assign({date: k}, h[k]) : null;
}
/* Aynı isimli hareket başka günde de varsa, kaydı olmayan kopya oradaki son kilodan başlar */
function sameNameKg(id) {
  const key = i => S.ex[i].name.trim().toLocaleLowerCase('tr');
  let best = null;
  Object.keys(S.ex).filter(i => i !== id && key(i) === key(id)).forEach(i => {
    const e = lastEntry(i);
    if (e && e.kg !== null && (!best || e.date > best.date)) best = e;
  });
  return best ? best.kg : null;
}
function current(id) {
  const x = S.ex[id], l = lastEntry(id);
  if (l) return {kg: l.kg, sets: l.sets, reps: l.reps, logged: l.date === today()};
  return {kg: sameNameKg(id), sets: x.sets, reps: x.repMin, logged: false};
}
/* Set ve tekrar her zaman programdaki güncel değerden alınır (Programlarım'da değiştirilirse yeni kayıtlara yansır) */
function setToday(id, field, value) {
  const c = current(id), x = S.ex[id];
  const e = {kg: c.kg, sets: x.sets, reps: x.repMin};
  if (field) e[field] = value;
  (S.history[id] = S.history[id] || {})[today()] = e;
  save();
}

/* ---------- Yardımcı arayüz ---------- */
let toastT;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 2600);
}
function openModal(html) { $('#sheet').innerHTML = html; $('#modal').hidden = false; $('#sheet').scrollTop = 0; }
/* Açılır liste yerine dokunulan kutucuklar; seçilen değer kutunun data-v özelliğinde durur */
const opts = (id, list, sel, cls = '') => `<div class="opts ${cls}" id="${id}" data-v="${sel}">${list.map(([v, t]) =>
  `<button type="button" data-v="${v}" class="${String(v) === String(sel) ? 'on' : ''}">${t}</button>`).join('')}</div>`;
function closeModal() { $('#modal').hidden = true; $('#sheet').innerHTML = ''; if (document.activeElement) document.activeElement.blur(); }
function ask(title, text, yes, onYes) {
  openModal(`<h3>${esc(title)}</h3><p class="note">${esc(text)}</p><button class="btn danger" id="yes">${esc(yes)}</button><button class="btn" data-a="close">Vazgeç</button>`);
  $('#yes').onclick = () => { closeModal(); onYes(); };
}
const restText = x => {
  const f = s => s >= 120 && s % 60 === 0 ? [s / 60, 'dk'] : [s, 'sn'];
  const a = f(x.rest), b = f(x.restMax);
  if (x.rest === x.restMax) return a[0] + ' ' + a[1];
  return a[1] === b[1] ? `${a[0]}-${b[0]} ${a[1]}` : `${x.rest}-${x.restMax} sn`;
};
const repText = x => (x.repMin === x.repMax ? x.repMin : x.repMin + '-' + x.repMax) + (x.unit === 'sn' ? ' sn' : '');
const PENCIL = '<svg viewBox="0 0 24 24"><path d="M4 20l4-1L20 7l-3-3L5 16zM14 7l3 3"/></svg>';
const ARROW_UP = '<svg class="arrow" viewBox="0 0 24 24"><path d="M12 20V5M5 11.5L12 4.5l7 7"/></svg>';
const ARROW_DOWN = '<svg class="arrow" viewBox="0 0 24 24"><path d="M12 4v15M5 12.5l7 7 7-7"/></svg>';
const CLOCK = '<svg class="clock" viewBox="0 0 24 24"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/></svg>';

/* ---------- Antrenman sayfası ---------- */
let dayIdx = 0;
function startDay() {
  const w = (new Date().getDay() + 6) % 7 + 1, days = prog().days;
  let i = days.findIndex(d => d.weekday >= w);
  return i < 0 ? 0 : i;
}
/* Antrenman kartında yalnızca kilo değiştirilir; set ve tekrar "Programlarım" sayfasında tutulur */
function kgStepper(id, kg) {
  return `<div class="step"><button data-a="dec" data-id="${id}" data-f="kg" aria-label="Kilo azalt">${ARROW_DOWN}</button>
  <button class="val${kg === null ? ' none' : ''}" data-a="type" data-id="${id}" data-f="kg"><span>${kg === null ? '– kg' : num(kg) + '<small>kg</small>'}</span></button>
  <button data-a="inc" data-id="${id}" data-f="kg" aria-label="Kilo artır">${ARROW_UP}</button></div>`;
}
function cardHtml(id) {
  const x = S.ex[id], c = current(id);
  return `<article class="card${c.logged ? ' logged' : ''}" data-id="${id}">
  <div class="info"><b>${esc(x.name)}</b>
    <div class="sub"><button class="rest" data-a="rest" data-id="${id}" aria-label="Dinlenme süresi ${restText(x)}">${CLOCK}${restText(x)}</button><span class="plan">${x.sets} set × ${repText(x)}</span>${x.optional ? '<span class="tag">İsteğe bağlı</span>' : ''}</div></div>
  ${kgStepper(id, c.kg)}</article>`;
}
function renderTrain() {
  const p = prog(), days = p.days;
  dayIdx = Math.max(0, Math.min(dayIdx, days.length - 1));
  const top = $('#p-train').scrollTop;
  $('#histPanel').hidden = !days.length;
  $('#dayTrack').innerHTML = days.map(d => `<div class="dayPane" data-day="${d.id}">${d.ex.map(cardHtml).join('') || '<p class="empty">Bu günde hareket yok. “Programlarım” sayfasından ekleyebilirsin.</p>'}</div>`).join('') ||
    (p.id ? `<div class="dayPane"><div class="blank"><b>${esc(p.name)}</b><p>Bu programda henüz gün yok.</p><button class="btn main" data-a="openProg" data-p="${p.id}">Gün ekle</button></div></div>`
      : `<div class="dayPane"><div class="blank"><b>Henüz programın yok</b><p>Programını oluştur, antrenmanların burada görünsün.</p><button class="btn main" data-a="create">Program Oluştur</button></div></div>`);
  showDay(dayIdx, false);
  $('#p-train').scrollTop = top;
}
/* Gün alanının yüksekliği o günün hareket sayısı kadar uzar */
function fitDay() {
  const p = $('#dayTrack').children[dayIdx];
  if (p) $('#dayView').style.height = p.offsetHeight + 'px';
}
window.addEventListener('resize', fitDay);
function bump(id, selector, cls = 'bump') {
  const el = document.querySelector(`.card[data-id="${id}"] ${selector}`);
  if (el) el.classList.add(cls);
}
let settleT;
function showDay(i, animate = true) {
  const days = prog().days, before = dayIdx;
  dayIdx = Math.max(0, Math.min(i, days.length - 1));
  const t = $('#dayTrack'), changed = dayIdx !== before;
  [...t.children].forEach((p, j) => p.classList.toggle('far', Math.abs(j - dayIdx) > 1 && j !== before));
  t.style.transition = animate ? 'transform .22s ease-out' : 'none';
  t.style.transform = `translate3d(${-100 * dayIdx}%,0,0)`;
  const d = days[dayIdx];
  $('#dayName').textContent = d ? WEEKDAYS[d.weekday] : 'Antrenman';
  $('#daySub').textContent = d ? d.title : '';
  $('#dots').innerHTML = days.map((_, j) => `<i class="${j === dayIdx ? 'on' : ''}"></i>`).join('');
  clearTimeout(settleT);
  if (!animate || window.dragActive) { if (!animate || changed) renderHistory(); fitDay(); }
  else {
    /* Yükseklik ve tablo, kaydırma bittikten sonra güncellenir; geçiş takılmaz */
    if (changed) {
      const next = t.children[dayIdx];
      if (next) $('#dayView').style.height = Math.max($('#dayView').offsetHeight, next.offsetHeight) + 'px';
      $('#p-train').scrollTop = 0;
    }
    settleT = setTimeout(() => { if (changed) renderHistory(); fitDay(); }, 240);
  }
}
const RANGES = [8, 12, 16, 24];
const monday = d => { const m = new Date(d); m.setHours(12, 0, 0, 0); m.setDate(m.getDate() - (m.getDay() + 6) % 7); return m; };
/* Grafik soldan sağa dolar: hareketin ilk kaydedildiği haftadan başlar. Kayıtlar aralıktan uzunsa son n hafta gösterilir. */
function weekStarts(n, firstDate) {
  const now = monday(new Date()), earliest = new Date(now); earliest.setDate(earliest.getDate() - 7 * (n - 1));
  let start = firstDate ? monday(new Date(firstDate + 'T12:00')) : now;
  if (start < earliest) start = earliest;
  return Array.from({length: n}, (_, i) => { const d = new Date(start); d.setDate(d.getDate() + 7 * i); return d; });
}
const shortDate = d => `${d.getDate()}.${pad(d.getMonth() + 1)}`;
/* Kutular her aralıkta aynı boydadır; 8 haftadan uzun aralıklarda şerit yana kaydırılır ve en son haftadan başlar */
function renderHistory() {
  const d = prog().days[dayIdx], panel = $('#histPanel');
  if (!d) { panel.innerHTML = '<p class="empty">Kayıt yok.</p>'; return; }
  const n = RANGES.includes(S.settings.weeks) ? S.settings.weeks : 8, scroll = n > 8;
  panel.innerHTML = `<div class="histHead"><div><h3 style="margin:0">Son ${n} Hafta</h3><small>Girdiğin değerler anında buraya yazılır</small></div>
    <div class="seg">${RANGES.map(w => `<button data-a="weeks" data-n="${w}" class="${w === n ? 'on' : ''}">${w}</button>`).join('')}</div></div>` +
    (d.ex.map(id => {
      const h = S.history[id] || {}, dates = Object.keys(h).sort();
      const weeks = weekStarts(n, dates[0]);
      const cells = weeks.map(w => {
        const end = new Date(w); end.setDate(end.getDate() + 6);
        const k = dates.filter(x => x >= iso(w) && x <= iso(end)).pop();
        return {w, k, e: k ? h[k] : null};
      });
      const kgs = cells.filter(c => c.e && c.e.kg !== null).map(c => c.e.kg);
      /* Çubuklar dönemdeki en düşük–en yüksek kiloya göre ölçeklenir; küçük artışlar da görünür */
      const max = Math.max(0, ...kgs), min = Math.min(max, ...kgs);
      const height = kg => max === min ? 70 : 20 + (kg - min) / (max - min) * 80;
      const last = kgs.length ? kgs[kgs.length - 1] : null, diff = kgs.length > 1 ? last - kgs[0] : 0;
      const summary = last === null ? '' : `<span><b>${num(last)} kg</b>${diff ? ` ${diff > 0 ? '+' : '−'}${num(Math.abs(diff))}` : ''}</span>`;
      /* İlk hafta, aralıktan önceki son kayıtla kıyaslanır */
      const beforeKey = dates.filter(k => k < iso(weeks[0])).pop();
      let prev = beforeKey && h[beforeKey].kg !== null ? h[beforeKey].kg : null;
      return `<div class="hx"><div class="hxHead"><b>${esc(S.ex[id].name)}</b>${summary}</div>
        <div class="weeks${scroll ? ' scrollx' : ''}">${cells.map(c => {
        /* Bir önceki kayda göre: fazla kaldırdıysa yeşil, az kaldırdıysa kırmızı, aynıysa gri */
        let cls = 'same';
        if (c.e && c.e.kg !== null) { if (prev !== null) cls = c.e.kg > prev ? 'up' : c.e.kg < prev ? 'down' : 'same'; prev = c.e.kg; }
        return `<button class="wk" ${c.e ? `data-a="entry" data-id="${id}" data-w="${iso(c.w)}"` : ''}>
          <div class="barbox">${c.e ? `<b>${c.e.kg === null ? '–' : num(c.e.kg)}</b>` : ''}${c.e && c.e.kg ? `<div class="bar ${cls}" style="height:${height(c.e.kg) * .7}%"></div>` : ''}</div>
          <span>${c.k ? shortDate(new Date(c.k + 'T12:00')) : '&nbsp;'}</span></button>`;
      }).join('')}</div></div>`;
    }).join('') || '<p class="empty">Bu günde hareket yok.</p>');
}
function entryModal(id, week) {
  const end = new Date(week + 'T12:00'); end.setDate(end.getDate() + 6);
  const h = S.history[id] || {};
  const dates = Object.keys(h).filter(k => k >= week && k <= iso(end)).sort().reverse();
  openModal(`<h3>${esc(S.ex[id].name)}</h3>${dates.map(k => `<div class="exrow"><div class="title"><b>${k.split('-').reverse().join('.')}</b>
    <small>${h[k].kg === null ? 'kilo girilmedi' : num(h[k].kg) + ' kg'} · ${h[k].sets} set · ${h[k].reps} ${S.ex[id].unit}</small></div>
    <button class="btn small danger" data-a="delEntry" data-id="${id}" data-k="${k}" data-w="${week}">Sil</button></div>`).join('')}
    <button class="btn" data-a="close">Kapat</button>`);
}
function typeModal(id, field) {
  const c = current(id), x = S.ex[id];
  const label = field === 'kg' ? 'Kaldırılan kilo (kg)' : field === 'sets' ? 'Yapılan set' : x.unit === 'sn' ? 'Süre (saniye)' : 'Yapılan tekrar';
  openModal(`<form id="f" novalidate><h3>${esc(x.name)}</h3><label>${label}<input id="v" inputmode="${field === 'kg' ? 'decimal' : 'numeric'}" value="${c[field] === null ? '' : num(c[field])}" autocomplete="off"></label>
    <div class="err" id="err"></div><button class="btn main">Tamam</button><button type="button" class="btn" data-a="close">Vazgeç</button></form>`);
  $('#v').focus(); $('#v').select();
  $('#f').onsubmit = e => {
    e.preventDefault();
    const t = $('#v').value.trim().replace(',', '.'), v = Number(t);
    if (t === '' || !isFinite(v) || v < 0 || v > 2000 || (field !== 'kg' && !Number.isInteger(v))) { $('#err').textContent = 'Geçerli bir sayı yaz.'; return; }
    setToday(id, field, v); closeModal(); renderTrain(); bump(id, `[data-a=type][data-f=${field}]`);
  };
}

/* ---------- Hareket formu (ekle / düzenle) ---------- */
function exerciseModal(id, dayId) {
  const x = id ? S.ex[id] : null;
  const val = v => x ? esc(v) : '';
  const range = (a, b) => a === b ? a : a + '-' + b;
  const day = dayId ? findDay(dayId) : null;
  openModal(`<form id="f" novalidate><h3>${x ? 'Hareketi düzenle' : 'Yeni hareket'}</h3>
    <p class="note">${x ? 'Buradaki değişiklikler kalıcıdır.' : `${day ? WEEKDAYS[day.weekday] + ' · ' + esc(day.title) + '. ' : ''}Dinlenme boş kalırsa 90 sn, artış boş kalırsa 2,5 kg olur.`}</p>
    <label>Hareket ismi<input id="n" maxlength="60" value="${val(x && x.name)}" placeholder="Örn. Shoulder Press"></label>
    <div class="two"><label>Set sayısı<input id="s" inputmode="numeric" value="${val(x && x.sets)}" placeholder="3"></label>
    <label>Tekrar / süre<input id="r" value="${val(x && range(x.repMin, x.repMax))}" placeholder="8-10"></label></div>
    <div class="lbl">Tekrar türü</div>${opts('u', [['tekrar', 'Tekrar'], ['sn', 'Saniye (plank gibi)']], x ? x.unit : 'tekrar')}
    <div class="two"><label>Dinlenme (saniye)<input id="d" value="${val(x && range(x.rest, x.restMax))}" placeholder="90 veya 120-180"></label>
    <label>Ok başına artış (kg)<input id="k" inputmode="decimal" value="${x ? num(x.step) : ''}" placeholder="2,5 veya 5"></label></div>
    <div class="lbl">Zorunluluk</div>${opts('o', [['0', 'Zorunlu'], ['1', 'İsteğe bağlı']], x && x.optional ? '1' : '0')}
    <div class="err" id="err"></div><button class="btn main">Kaydet</button>
    ${x ? '' : '<button type="button" class="btn" id="more">Kaydet ve yeni ekle</button>'}
    <button type="button" class="btn" data-a="close">Vazgeç</button>
    ${x ? `<button type="button" class="btn danger" data-a="delEx" data-id="${id}">Hareketi sil</button>` : ''}</form>`);
  if (!x) $('#n').focus();
  const submit = again => {
    const parse = t => { const m = t.trim().match(/^(\d{1,4})(?:\s*[-–]\s*(\d{1,4}))?$/); if (!m) return null; const a = +m[1], b = m[2] ? +m[2] : a; return a > 0 && b >= a ? [a, b] : null; };
    const restT = $('#d').value.trim(), stepT = $('#k').value.trim();
    const name = $('#n').value.trim(), sets = Number($('#s').value.trim()), reps = parse($('#r').value), rest = restT ? parse(restT) : [90, 90], step = stepT ? Number(stepT.replace(',', '.')) : 2.5;
    const err = !name ? 'Hareket ismini yaz.' : !(Number.isInteger(sets) && sets > 0 && sets < 100) ? 'Set sayısını yaz (örn. 3).' : !reps ? 'Tekrarı yaz (örn. 12 veya 8-10).' :
      !rest ? 'Dinlenmeyi saniye olarak yaz (örn. 90).' : !(step > 0 && step <= 100) ? 'Artış miktarını yaz (örn. 2,5).' : '';
    if (err) { $('#err').textContent = err; return; }
    const nid = id || uid();
    S.ex[nid] = {id: nid, name, sets, repMin: reps[0], repMax: reps[1], rest: rest[0], restMax: rest[1], step, unit: $('#u').dataset.v, optional: $('#o').dataset.v === '1'};
    if (!id) findDay(dayId).ex.push(nid);
    save(); renderAll();
    if (again) { exerciseModal(null, dayId); toast(`${name} eklendi`); } else closeModal();
  };
  $('#f').onsubmit = e => { e.preventDefault(); submit(false); };
  if ($('#more')) $('#more').onclick = () => submit(true);
}
function moveExercise(id, dayId, index) {
  const to = findDay(dayId);
  if (!to || !S.ex[id]) return;   // veri bu arada değiştiyse (ör. buluttan güncellendi) taşıma yapılmaz
  allDays().forEach(d => d.ex = d.ex.filter(e => e !== id));
  to.ex.splice(Math.max(0, Math.min(index, to.ex.length)), 0, id);
  save();
}

/* ---------- Oluştur sayfası: program listesi ve program detayı ---------- */
let editId = null;
const openDays = new Set();
const GRIP = '<svg class="grip" viewBox="0 0 24 24"><path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" stroke-width="3"/></svg>';
const GEAR = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
const CHECK = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const CHEVRON = '<svg class="chev" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>';
const progStats = p => {
  const n = p.days.reduce((s, d) => s + d.ex.length, 0);
  return p.days.length ? `${p.days.length} gün · ${n} hareket · ${p.days.map(d => WD_SHORT[d.weekday]).join(', ')}` : 'Henüz gün eklenmedi';
};
function renderDesign() {
  const body = $('#designBody'), p = S.programs.find(x => x.id === editId);
  if (!p) editId = null;
  $('#fab').hidden = !!p || !S.programs.length;
  if (!p) {
    body.innerHTML = `<h2>Programlarım</h2>` + (S.programs.length
      ? `<p class="sec">Programların</p>` + S.programs.map(x => { const on = x.id === S.active; return `<div class="prog${on ? ' on' : ''}" data-a="openProg" data-p="${x.id}">
          <button class="radio${on ? ' on' : ''}" data-a="useProg" data-p="${x.id}" aria-label="${on ? 'Kullanılıyor' : 'Bu programı kullan'}">${on ? CHECK : ''}</button>
          <div class="title"><b>${esc(x.name)}</b><small>${on ? '<span class="okText">Kullanılıyor</span> · ' : ''}${progStats(x)}</small></div>${CHEVRON}</div>`; }).join('') +
        (S.programs.length > 1 ? '<p class="note hint">Kullanmak istediğin programın yanındaki daireye dokun. Antrenman sayfasında o program görünür.</p>' : '')
      : `<div class="blank big"><svg viewBox="0 0 24 24"><path d="M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12"/></svg><b>Henüz programın yok</b>
          <p>Kendi programını adım adım oluştur ya da kopyaladığın bir programı yapıştır.</p><button class="btn main" data-a="create">Program Oluştur</button></div>`);
    return;
  }
  const used = p.days.map(d => d.weekday), active = p.id === S.active;
  body.innerHTML = `<button class="back" data-a="backList"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>Programlar</button>
  <div class="progHead"><button class="progName" data-a="renameProg" data-p="${p.id}" aria-label="Program adını değiştir"><span>${esc(p.name)}</span>${PENCIL}</button>
    ${active ? `<span class="tick" title="Antrenman sayfasında bu program kullanılıyor">${CHECK}</span>` : `<button class="useBtn" data-a="useProg" data-p="${p.id}">Kullan</button>`}</div>
  ${p.days.length ? '' : `<div class="blank"><b>Antrenman günlerini seç</b><p>Önce hangi günler antrenman yapacağını seç, sonra her güne hareketlerini ekle.</p>
    <button class="btn main" data-a="pickDays" data-p="${p.id}">Günleri seç</button></div>`}
  ${p.days.length ? '<p class="note hint">Güne dokunarak aç. Hareketi basılı tutup sürükleyerek taşı. Günü basılı tutup başka bir günün üstüne bırakırsan iki gün yer değiştirir.</p>' : ''}
  ${p.days.map(d => `<div class="box dayBox${openDays.has(d.id) ? ' open' : ''}" data-day="${d.id}">
    <div class="row dayHead" data-a="toggleDay" data-day="${d.id}"><div class="title"><b>${WEEKDAYS[d.weekday]}</b><small class="note">${esc(d.title)} · ${d.ex.length} hareket</small></div>
      <button class="icon" data-a="daySet" data-day="${d.id}" aria-label="Gün ayarları">${GEAR}</button>${CHEVRON}</div>
    <div class="dayBody">${d.ex.map(id => { const x = S.ex[id]; return `<div class="exrow" data-id="${id}">${GRIP}<div class="title"><b>${esc(x.name)}</b><small>${x.sets}×${repText(x)} · ${CLOCK}${restText(x)} · ±${num(x.step)} kg</small></div>
      <button class="icon" data-a="edit" data-id="${id}" aria-label="Düzenle">${PENCIL}</button></div>`; }).join('') || '<p class="note empty-day">Bu güne henüz hareket eklenmedi.</p>'}
    <button class="btn main" data-a="addEx" data-day="${d.id}">+ Hareket ekle</button></div></div>`).join('')}
  <div class="btnRow">${p.days.length && used.length < 7 ? `<button class="btn" data-a="addDay" data-p="${p.id}">+ Gün ekle</button>` : ''}
  <button class="btn danger" data-a="delProg" data-p="${p.id}">Programı sil</button></div>`;
}
function renameModal(p) {
  openModal(`<form id="f" novalidate><h3>Program adı</h3><label>Yeni ad<input id="pn" maxlength="40" value="${esc(p.name)}"></label>
    <div class="err" id="err"></div><button class="btn main">Kaydet</button><button type="button" class="btn" data-a="close">Vazgeç</button></form>`);
  $('#pn').focus(); $('#pn').select();
  $('#f').onsubmit = e => {
    e.preventDefault();
    const name = $('#pn').value.trim();
    if (!name) { $('#err').textContent = 'Programa bir ad ver.'; return; }
    p.name = name; save(); closeModal(); renderAll();
  };
}
/* Gün ayarları: ad değiştirme, başka güne taşıma (o gün doluysa iki gün yer değiştirir), silme.
   Hareketler ve kayıtlar günle birlikte taşınır. */
function daySettings(dayId) {
  const d = findDay(dayId), p = progOfDay(dayId);
  const owner = w => p.days.find(x => x.weekday === w && x !== d);
  const label = w => { const o = owner(w); return WEEKDAYS[w] + (o ? `<small>↔ ${esc(o.title)}</small>` : ''); };
  openModal(`<form id="f" novalidate><h3>${WEEKDAYS[d.weekday]} ayarları</h3>
    <label>Antrenman adı<input id="t" maxlength="40" value="${esc(d.title)}"></label>
    <div class="lbl">Günü taşı</div><p class="note" style="margin-top:0">Hareketleriyle birlikte başka bir güne taşı. Seçtiğin gün doluysa iki gün yer değiştirir.</p>
    ${opts('w', [1, 2, 3, 4, 5, 6, 7].map(w => [w, label(w)]), d.weekday, 'grid days')}
    <div class="err" id="err"></div><button class="btn main">Kaydet</button><button type="button" class="btn" data-a="close">Vazgeç</button>
    <button type="button" class="btn danger" data-a="delDay" data-day="${d.id}">Günü sil</button></form>`);
  $('#f').onsubmit = e => {
    e.preventDefault();
    const title = $('#t').value.trim(), w = +$('#w').dataset.v, from = d.weekday;
    if (!title) { $('#err').textContent = 'Antrenman adını yaz.'; return; }
    d.title = title;
    let msg = '';
    if (w !== from) {
      const o = owner(w);
      if (o) { o.weekday = from; msg = `${WEEKDAYS[from]} ve ${WEEKDAYS[w]} yer değiştirdi`; } else msg = `${WEEKDAYS[from]} → ${WEEKDAYS[w]} taşındı`;
      d.weekday = w;
      p.days.sort((a, b) => a.weekday - b.weekday);
    }
    save(); closeModal(); renderAll();
    if (msg) toast(msg);
  };
}
function openProgram(id) { editId = id; renderDesign(); showPage(1); $('#designBody').scrollTop = 0; }
/* Yeni programı yalnızca kullanılan bir program yoksa otomatik kullanıma alır */
function addProgram(p) {
  S.programs.push(p);
  if (!prog().id) { S.active = p.id; dayIdx = startDay(); }
  save(); renderAll(); openProgram(p.id);
}
function createModal() {
  openModal(`<h3>Program oluştur</h3><p class="note">Nasıl oluşturmak istersin?</p>
    <button class="choice" data-a="paste"><svg viewBox="0 0 24 24"><rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4V3h6v1M9 10h6M9 14h6M9 18h3"/></svg>
      <div><b>Yapıştır</b><small>Kopyaladığın programı yapıştır, günler ve hareketler otomatik anlaşılır.</small></div></button>
    <button class="choice" data-a="selfCreate"><svg viewBox="0 0 24 24"><path d="M4 20l4-1L20 7l-3-3L5 16zM14 7l3 3"/></svg>
      <div><b>Kendin oluştur</b><small>Programa ad ver, günleri seç, her güne hareketlerini ekle.</small></div></button>
    <button class="btn" data-a="close">Vazgeç</button>`);
}
function nameModal() {
  openModal(`<form id="f" novalidate><h3>Programın adı</h3><p class="note">Adım 1 / 3 · Sonra günleri seçip hareketleri ekleyeceksin.</p>
    <label>Program adı<input id="pn" maxlength="40" placeholder="Örn. Upper Lower"></label>
    <div class="err" id="err"></div><button class="btn main">Devam</button><button type="button" class="btn" data-a="close">Vazgeç</button></form>`);
  $('#pn').focus();
  $('#f').onsubmit = e => {
    e.preventDefault();
    const name = $('#pn').value.trim();
    if (!name) { $('#err').textContent = 'Programa bir ad ver.'; return; }
    const p = {id: uid(), name, days: []};
    closeModal(); addProgram(p); daysModal(p.id);
  };
}
/* Birden fazla gün seçilir; her güne istenirse ad verilir */
function daysModal(progId) {
  const p = S.programs.find(x => x.id === progId), used = p.days.map(d => d.weekday);
  openModal(`<form id="f" novalidate><h3>Antrenman günleri</h3><p class="note">${p.days.length ? '' : 'Adım 2 / 3 · '}Hangi günler antrenman yapacaksın? Seç ve istersen her güne bir ad ver.</p>
    <div class="picks">${[1, 2, 3, 4, 5, 6, 7].filter(w => !used.includes(w)).map(w => `<div class="pick" data-w="${w}"><button type="button" class="pickBtn">${WEEKDAYS[w]}</button>
      <input class="pickName" maxlength="40" placeholder="Ad, örn. Push (isteğe bağlı)" hidden></div>`).join('')}</div>
    <div class="err" id="err"></div><button class="btn main">Devam</button><button type="button" class="btn" data-a="close">Vazgeç</button></form>`);
  document.querySelectorAll('.pickBtn').forEach(b => b.onclick = () => {
    const row = b.parentElement, on = row.classList.toggle('on');
    row.querySelector('input').hidden = !on;
    if (on) row.querySelector('input').focus();
  });
  $('#f').onsubmit = e => {
    e.preventDefault();
    const rows = [...document.querySelectorAll('.pick.on')];
    if (!rows.length) { $('#err').textContent = 'En az bir gün seç.'; return; }
    rows.forEach(r => p.days.push({id: uid(), weekday: +r.dataset.w, title: r.querySelector('input').value.trim() || 'Antrenman', ex: []}));
    p.days.sort((a, b) => a.weekday - b.weekday);
    save(); closeModal(); renderAll();
    toast('Şimdi her güne hareketlerini ekle');
  };
}
function dayModal(dayId, progId) {
  const d = dayId ? findDay(dayId) : null, p = d ? progOfDay(dayId) : S.programs.find(x => x.id === progId);
  const used = p.days.filter(x => x !== d).map(x => x.weekday);
  const free = [1, 2, 3, 4, 5, 6, 7].filter(i => !used.includes(i));
  openModal(`<form id="f" novalidate><h3>${d ? 'Günü düzenle' : 'Yeni gün'}</h3>
    <div class="lbl">Gün</div>${opts('w', free.map(i => [i, WEEKDAYS[i]]), d ? d.weekday : free[0], 'grid')}
    <label>Antrenman adı<input id="t" maxlength="40" value="${d ? esc(d.title) : ''}" placeholder="Örn. Push"></label>
    <div class="err" id="err"></div><button class="btn main">Kaydet</button><button type="button" class="btn" data-a="close">Vazgeç</button>
    ${d ? `<button type="button" class="btn danger" data-a="delDay" data-day="${d.id}">Günü sil</button>` : ''}</form>`);
  $('#f').onsubmit = e => {
    e.preventDefault();
    const title = $('#t').value.trim(), weekday = +$('#w').dataset.v;
    if (!title) { $('#err').textContent = 'Antrenman adını yaz.'; return; }
    if (d) Object.assign(d, {title, weekday}); else p.days.push({id: uid(), weekday, title, ex: []});
    p.days.sort((a, b) => a.weekday - b.weekday);
    save(); closeModal(); renderAll();
  };
}

/* Kişisel sayfası profile.js dosyasındadır */
window.onImport = raw => {
  let s = null;
  try { s = migrate(JSON.parse(raw)); } catch (e) {}
  if (!validState(s)) { toast('Bu dosya geçerli bir yedek değil.'); return; }
  ask('Yedeği geri yükle', 'Şu anki tüm veriler yedekteki verilerle değiştirilecek.', 'Geri yükle', () => { S = s; editId = null; flushDrafts(); save(); applyTheme(); dayIdx = startDay(); renderAll(); toast('Yedek yüklendi'); });
};
window.onNativeMessage = toast;
/* Android yalnızca #RRGGBB kabul eder; #abc gibi kısa yazımlar genişletilir */
const hex6 = c => /^#[0-9a-f]{3}$/i.test(c) ? '#' + c.slice(1).split('').map(x => x + x).join('') : c;
function applyTheme() {
  const css = getComputedStyle(document.body);
  try { if (native) native.setBars(hex6(css.getPropertyValue('--bg').trim()), hex6(css.getPropertyValue('--panel').trim())); } catch (e) {}
}

/* ---------- Dinlenme sayacı ---------- */
let restEnd = 0, restInt;
function startRest(sec) {
  clearInterval(restInt); restEnd = Date.now() + sec * 1000;
  const t = $('#timer'); t.hidden = false;
  const tick = () => {
    const left = Math.ceil((restEnd - Date.now()) / 1000);
    if (left <= 0) { stopRest(); if (navigator.vibrate) navigator.vibrate([400, 200, 400]); toast('Dinlenme bitti!'); return; }
    if (t.dataset.left !== String(left)) { t.dataset.left = left; t.innerHTML = `${CLOCK}${left} sn  ✕`; }
  };
  tick(); restInt = setInterval(tick, 250);
}
function stopRest() { clearInterval(restInt); $('#timer').hidden = true; }

/* ---------- Tıklamalar ---------- */
document.addEventListener('click', e => {
  if (e.target.closest('#timer')) return stopRest();
  const o = e.target.closest('.opts button');
  if (o) { const g = o.parentElement; g.dataset.v = o.dataset.v; [...g.children].forEach(c => c.classList.toggle('on', c === o)); return; }
  const b = e.target.closest('[data-a]');
  if (!b) return;
  const {a, id, f} = b.dataset;
  const day = b.dataset.day ? findDay(b.dataset.day) : null;
  const pr = b.dataset.p ? S.programs.find(x => x.id === b.dataset.p) : null;
  if (a === 'close') closeModal();
  else if (a === 'create') createModal();
  else if (a === 'selfCreate') nameModal();
  else if (a === 'openProg' && pr) openProgram(pr.id);
  else if (a === 'backList') { editId = null; renderDesign(); $('#designBody').scrollTop = 0; }
  else if (a === 'pickDays' && pr) daysModal(pr.id);
  else if (a === 'renameProg' && pr) renameModal(pr);
  else if (a === 'daySet' && day) daySettings(day.id);
  else if (a === 'toggleDay' && day) {
    if (openDays.has(day.id)) openDays.delete(day.id); else openDays.add(day.id);
    document.querySelector(`.dayBox[data-day="${day.id}"]`)?.classList.toggle('open', openDays.has(day.id));
  }
  else if (a === 'useProg' && pr) { S.active = pr.id; dayIdx = startDay(); save(); renderAll(); toast('Antrenman sayfasında artık bu program var'); }
  else if (a === 'delProg' && pr) ask('Programı sil', `“${pr.name}”, günleri, hareketleri ve kayıtları silinecek.`, 'Sil', () => {
    deleteExercises(pr.days.flatMap(d => d.ex));
    S.programs = S.programs.filter(x => x !== pr);
    if (S.active === pr.id) { S.active = S.programs.length ? S.programs[0].id : null; dayIdx = startDay(); }
    editId = null; save(); renderAll(); toast('Program silindi');
  });
  else if (a === 'inc' || a === 'dec') {
    const c = current(id), step = f === 'kg' ? S.ex[id].step : f === 'reps' && S.ex[id].unit === 'sn' ? 5 : 1;
    setToday(id, f, Math.max(0, Math.round(((c[f] || 0) + (a === 'inc' ? step : -step)) * 100) / 100));
    renderTrain(); bump(id, `[data-a=type][data-f=${f}]`); bump(id, `[data-a=${a}][data-f=${f}]`, 'flash');
  }
  else if (a === 'type') typeModal(id, f);
  else if (a === 'rest') startRest(S.ex[id].rest);
  else if (a === 'edit') exerciseModal(id);
  else if (a === 'addEx') exerciseModal(null, day.id);
  else if (a === 'delEx') ask('Hareketi sil', `“${S.ex[id].name}” ve geçmiş kayıtları silinecek.`, 'Sil', () => {
    allDays().forEach(d => d.ex = d.ex.filter(x => x !== id));
    deleteExercises([id]); save(); closeModal(); renderAll();
  });
  else if (a === 'addDay' && pr) dayModal(null, pr.id);
  else if (a === 'editDay') dayModal(day.id);
  else if (a === 'delDay') ask('Günü sil', 'Bu gün, içindeki hareketler ve kayıtları silinecek.', 'Sil', () => {
    const p = progOfDay(day.id);
    deleteExercises(day.ex);
    p.days = p.days.filter(d => d !== day); save(); renderAll();
  });
  else if (a === 'entry') entryModal(id, b.dataset.w);
  else if (a === 'weeks') { S.settings.weeks = +b.dataset.n; save(); renderHistory(); }
  else if (a === 'delEntry') { delete S.history[id][b.dataset.k]; save(); renderTrain(); entryModal(id, b.dataset.w); }
  else if (a === 'theme') { S.settings.theme = b.dataset.t; save(); applyTheme(); renderProfile(); }
  else if (a === 'export') {
    const raw = JSON.stringify(S), name = `antrenman-yedek-${today()}.json`;
    if (native) native.exportData(name, raw);
    else { const l = document.createElement('a'); l.href = URL.createObjectURL(new Blob([raw], {type: 'application/json'})); l.download = name; l.click(); }
  }
  else if (a === 'import') { if (native) native.importData(); else $('#file').click(); }
});
document.addEventListener('contextmenu', e => { if (e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA') e.preventDefault(); });

function renderAll() { renderTrain(); renderDesign(); renderProfile(); }
function refresh() {
  if (window.dragActive) return;
  if (refresh.date !== today()) { refresh.date = today(); renderTrain(); }
}
window.onAppResume = refresh;
