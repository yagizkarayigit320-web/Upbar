'use strict';
const WEEKDAYS = ['', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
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
function defaultProgram() {
  const ex = {};
  const days = DEFAULT_PROGRAM.map(([weekday, title, list]) => ({
    id: uid(), weekday, title,
    ex: list.map(([name, sets, repMin, repMax, rest, restMax, extra]) => {
      const id = uid();
      ex[id] = Object.assign({id, name, sets, repMin, repMax, rest, restMax: restMax || rest, step: 2.5, unit: 'tekrar', optional: false}, extra);
      return id;
    })
  }));
  return {program: {name: 'Upper Lower', days}, ex};
}
function freshState() {
  return Object.assign({v: 1, drafts: {}, history: {}, profile: null, settings: {theme: 'gri', saveH: 0, saveM: 0}}, defaultProgram());
}
function validState(s) {
  return !!(s && s.v === 1 && s.program && Array.isArray(s.program.days) && s.ex && s.drafts && s.history && s.settings &&
    s.program.days.every(d => Array.isArray(d.ex) && d.ex.every(id => s.ex[id])));
}
function loadState() {
  let raw = null;
  try { raw = native ? native.load() : localStorage.getItem(KEY); } catch (e) {}
  if (raw) {
    try { const s = JSON.parse(raw); if (validState(s)) return s; } catch (e) {}
    try { if (native) native.keepBroken(raw); else localStorage.setItem(KEY + '-bozuk', raw); } catch (e) {}
  }
  return freshState();
}
let S = loadState();
function save() {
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
function setToday(id, field, value) {
  const c = current(id);
  const e = {kg: c.kg, sets: c.sets, reps: c.reps};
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
  const w = (new Date().getDay() + 6) % 7 + 1, days = S.program.days;
  let i = days.findIndex(d => d.weekday >= w);
  return i < 0 ? 0 : i;
}
function stepper(id, field, text, hint) {
  const names = {kg: 'Kilo', sets: 'Set', reps: 'Tekrar'};
  return `<div><div class="step"><button data-a="dec" data-id="${id}" data-f="${field}" aria-label="${names[field]} azalt">${ARROW_DOWN}</button>
  <button class="val" data-a="type" data-id="${id}" data-f="${field}">${text}</button>
  <button data-a="inc" data-id="${id}" data-f="${field}" aria-label="${names[field]} artır">${ARROW_UP}</button></div><div class="hint">${hint}</div></div>`;
}
function cardHtml(id) {
  const x = S.ex[id], c = current(id);
  return `<article class="card${c.logged ? ' logged' : ''}" data-id="${id}">
  <div class="row"><div class="title"><b>${esc(x.name)}</b>
    <button class="rest" data-a="rest" data-id="${id}" aria-label="Dinlenme süresi ${restText(x)}">${CLOCK}${restText(x)}</button>${x.optional ? '<span class="tag">İsteğe bağlı</span>' : ''}</div>
    <button class="icon" data-a="edit" data-id="${id}" aria-label="Düzenle">${PENCIL}</button></div>
  <div class="steppers">
    ${stepper(id, 'kg', c.kg === null ? '– kg' : num(c.kg) + 'kg', `Artış: ${num(x.step)} kg`)}
    ${stepper(id, 'sets', c.sets + ' set', `Önerilen: ${x.sets}`)}
    ${stepper(id, 'reps', c.reps + (x.unit === 'sn' ? ' sn' : ' tk'), `Önerilen: ${repText(x)}`)}
  </div></article>`;
}
function renderTrain() {
  const days = S.program.days;
  dayIdx = Math.max(0, Math.min(dayIdx, days.length - 1));
  const top = $('#p-train').scrollTop;
  $('#dayTrack').innerHTML = days.map(d => `<div class="dayPane" data-day="${d.id}">${d.ex.map(cardHtml).join('') || '<p class="empty">Bu günde hareket yok. “Tasarla” sayfasından ekleyebilirsin.</p>'}</div>`).join('') ||
    '<div class="dayPane"><p class="empty">Henüz gün yok. “Tasarla” sayfasından gün ekle.</p></div>';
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
  const days = S.program.days, before = dayIdx;
  dayIdx = Math.max(0, Math.min(i, days.length - 1));
  const t = $('#dayTrack'), changed = dayIdx !== before;
  [...t.children].forEach((p, j) => p.classList.toggle('far', Math.abs(j - dayIdx) > 1 && j !== before));
  t.style.transition = animate ? 'transform .22s ease-out' : 'none';
  t.style.transform = `translate3d(${-100 * dayIdx}%,0,0)`;
  const d = days[dayIdx];
  $('#dayName').textContent = d ? WEEKDAYS[d.weekday] : S.program.name;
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
function weekStarts() {
  const m = new Date(); m.setHours(12, 0, 0, 0);
  m.setDate(m.getDate() - (m.getDay() + 6) % 7);
  return Array.from({length: 8}, (_, i) => { const d = new Date(m); d.setDate(d.getDate() - 7 * (7 - i)); return d; });
}
function renderHistory() {
  const d = S.program.days[dayIdx], panel = $('#histPanel');
  if (!d) { panel.innerHTML = '<p class="empty">Kayıt yok.</p>'; return; }
  const weeks = weekStarts();
  panel.innerHTML = `<div class="histHead"><div><h3 style="margin:0">Son 8 Hafta</h3><small>Girdiğin değerler anında buraya yazılır</small></div></div>` +
    (d.ex.map(id => {
      const h = S.history[id] || {}, dates = Object.keys(h).sort();
      const cells = weeks.map(w => {
        const end = new Date(w); end.setDate(end.getDate() + 6);
        const k = dates.filter(x => x >= iso(w) && x <= iso(end)).pop();
        return {w, k, e: k ? h[k] : null};
      });
      const max = Math.max(1, ...cells.map(c => c.e && c.e.kg || 0));
      let prev = null;
      return `<div class="hx"><b>${esc(S.ex[id].name)}</b><div class="weeks">${cells.map(c => {
        let cls = '';
        if (c.e && c.e.kg !== null) { if (prev !== null) cls = c.e.kg > prev ? 'up' : c.e.kg < prev ? 'down' : ''; prev = c.e.kg; }
        return `<button class="wk" ${c.e ? `data-a="entry" data-id="${id}" data-w="${iso(c.w)}"` : ''}>
          <div class="barbox">${c.e && c.e.kg ? `<div class="bar" style="height:${Math.max(8, c.e.kg / max * 100)}%"></div>` : ''}</div>
          <b class="${cls}">${c.e ? (c.e.kg === null ? '–' : num(c.e.kg)) : '·'}</b>
          <span>${c.e ? c.e.sets + '×' + c.e.reps : '&nbsp;'}</span>
          <span>${c.w.getDate()}.${pad(c.w.getMonth() + 1)}</span></button>`;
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
  openModal(`<form id="f" novalidate><h3>${x ? 'Hareketi düzenle' : 'Yeni hareket'}</h3>
    <p class="note">${x ? 'Buradaki değişiklikler kalıcıdır.' : 'Tüm alanlar zorunludur.'}</p>
    <label>Hareket ismi<input id="n" maxlength="60" value="${val(x && x.name)}" placeholder="Örn. Shoulder Press"></label>
    <div class="two"><label>Set sayısı<input id="s" inputmode="numeric" value="${val(x && x.sets)}" placeholder="3"></label>
    <label>Tekrar / süre<input id="r" value="${val(x && range(x.repMin, x.repMax))}" placeholder="8-10"></label></div>
    <label>Tekrar türü<select id="u"><option value="tekrar">Tekrar</option><option value="sn"${x && x.unit === 'sn' ? ' selected' : ''}>Saniye (plank gibi)</option></select></label>
    <div class="two"><label>Dinlenme (saniye)<input id="d" value="${val(x && range(x.rest, x.restMax))}" placeholder="90 veya 120-180"></label>
    <label>Ok başına artış (kg)<input id="k" inputmode="decimal" value="${x ? num(x.step) : ''}" placeholder="2,5 veya 5"></label></div>
    <label>Zorunluluk<select id="o"><option value="0">Programda zorunlu</option><option value="1"${x && x.optional ? ' selected' : ''}>İsteğe bağlı</option></select></label>
    <div class="err" id="err"></div><button class="btn main">Kaydet</button><button type="button" class="btn" data-a="close">Vazgeç</button>
    ${x ? `<button type="button" class="btn danger" data-a="delEx" data-id="${id}">Hareketi sil</button>` : ''}</form>`);
  $('#f').onsubmit = e => {
    e.preventDefault();
    const parse = t => { const m = t.trim().match(/^(\d{1,4})(?:\s*[-–]\s*(\d{1,4}))?$/); if (!m) return null; const a = +m[1], b = m[2] ? +m[2] : a; return a > 0 && b >= a ? [a, b] : null; };
    const name = $('#n').value.trim(), sets = Number($('#s').value.trim()), reps = parse($('#r').value), rest = parse($('#d').value), step = Number($('#k').value.trim().replace(',', '.'));
    const err = !name ? 'Hareket ismini yaz.' : !(Number.isInteger(sets) && sets > 0 && sets < 100) ? 'Set sayısını yaz (örn. 3).' : !reps ? 'Tekrarı yaz (örn. 12 veya 8-10).' :
      !rest ? 'Dinlenmeyi saniye olarak yaz (örn. 90).' : !(step > 0 && step <= 100) ? 'Artış miktarını yaz (örn. 2,5).' : '';
    if (err) { $('#err').textContent = err; return; }
    const nid = id || uid();
    S.ex[nid] = {id: nid, name, sets, repMin: reps[0], repMax: reps[1], rest: rest[0], restMax: rest[1], step, unit: $('#u').value, optional: $('#o').value === '1'};
    if (!id) S.program.days.find(d => d.id === dayId).ex.push(nid);
    save(); closeModal(); renderAll();
  };
}
function moveExercise(id, dayId, index) {
  const to = S.program.days.find(d => d.id === dayId);
  if (!to) return;
  S.program.days.forEach(d => d.ex = d.ex.filter(e => e !== id));
  to.ex.splice(Math.max(0, Math.min(index, to.ex.length)), 0, id);
  save();
}

/* ---------- Program tasarlama ---------- */
function renderDesign() {
  const used = S.program.days.map(d => d.weekday);
  $('#p-design').innerHTML = `<h2>Program Tasarla</h2>
  <div class="box"><label>Program adı<input id="progName" maxlength="40" value="${esc(S.program.name)}"></label>
    <button class="btn" data-a="newProg">Boş program oluştur</button><button class="btn" data-a="defProg">Upper Lower programını geri yükle</button></div>
  ${S.program.days.map(d => `<div class="box"><div class="row"><div class="title"><b>${WEEKDAYS[d.weekday]}</b><small class="note">${esc(d.title)}</small></div>
      <button class="icon" data-a="editDay" data-day="${d.id}" aria-label="Günü düzenle">${PENCIL}</button></div>
    ${d.ex.map((id, i) => { const x = S.ex[id]; return `<div class="exrow"><div class="title"><b>${esc(x.name)}</b><small>${x.sets}×${repText(x)} · ${CLOCK}${restText(x)} · ±${num(x.step)} kg</small></div>
      <button class="icon" data-a="up" data-day="${d.id}" data-i="${i}" aria-label="Yukarı taşı">${ARROW_UP}</button>
      <button class="icon" data-a="down" data-day="${d.id}" data-i="${i}" aria-label="Aşağı taşı">${ARROW_DOWN}</button>
      <button class="icon" data-a="edit" data-id="${id}" aria-label="Düzenle">${PENCIL}</button></div>`; }).join('')}
    <button class="btn main" data-a="addEx" data-day="${d.id}">+ Hareket ekle</button></div>`).join('')}
  ${used.length < 7 ? '<button class="btn main" data-a="addDay">+ Gün ekle</button>' : ''}`;
  $('#progName').onchange = e => { S.program.name = e.target.value.trim() || 'Programım'; save(); renderTrain(); };
}
function dayModal(dayId) {
  const d = S.program.days.find(x => x.id === dayId);
  const used = S.program.days.filter(x => x !== d).map(x => x.weekday);
  openModal(`<form id="f" novalidate><h3>${d ? 'Günü düzenle' : 'Yeni gün'}</h3>
    <label>Gün<select id="w">${WEEKDAYS.map((n, i) => i && !used.includes(i) ? `<option value="${i}"${d && d.weekday === i ? ' selected' : ''}>${n}</option>` : '').join('')}</select></label>
    <label>Antrenman adı<input id="t" maxlength="40" value="${d ? esc(d.title) : ''}" placeholder="Örn. Push"></label>
    <div class="err" id="err"></div><button class="btn main">Kaydet</button><button type="button" class="btn" data-a="close">Vazgeç</button>
    ${d ? `<button type="button" class="btn danger" data-a="delDay" data-day="${d.id}">Günü sil</button>` : ''}</form>`);
  $('#f').onsubmit = e => {
    e.preventDefault();
    const title = $('#t').value.trim(), weekday = +$('#w').value;
    if (!title) { $('#err').textContent = 'Antrenman adını yaz.'; return; }
    if (d) Object.assign(d, {title, weekday}); else S.program.days.push({id: uid(), weekday, title, ex: []});
    S.program.days.sort((a, b) => a.weekday - b.weekday);
    save(); closeModal(); renderAll();
  };
}

/* ---------- Kişisel bilgiler ---------- */
function calories(p) {
  const bmr = 10 * p.weight + 6.25 * p.height - 5 * p.age + (p.sex === 'e' ? 5 : -161);
  const factor = Math.min(1.9, p.job + p.train);
  const need = bmr * factor;
  const adult = p.age >= 18;
  const target = adult ? Math.max(bmr, need + p.goal) : need;
  const r = n => Math.round(n / 10) * 10;
  return {bmr: r(bmr), need: r(need), target: r(target), adult};
}
function renderProfile() {
  const p = S.profile || {}, r = S.profile ? calories(S.profile) : null, st = S.settings;
  const sel = (id, label, key, opts) => `<label>${label}<select id="${id}"><option value="">Seç…</option>${opts.map(([v, t]) => `<option value="${v}"${p[key] === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;
  $('#p-profile').innerHTML = `<h2>Kişisel Bilgiler</h2>
  ${r ? `<div class="box kcal"><span>Günlük alman gereken kalori</span><strong>${r.target}</strong><span>kcal / gün</span>
    <p class="note">Bazal metabolizma: ${r.bmr} kcal · Kilo koruma: ${r.need} kcal</p>
    <p class="note">${r.adult ? 'Bu bir tahmindir (Mifflin-St Jeor formülü). Sağlık durumun varsa diyetisyen veya doktora danış.' : '18 yaş altında yalnızca kilo koruma tahmini gösterilir. Beslenme hedefi için doktor veya diyetisyene danış.'}</p></div>` : ''}
  <form class="box" id="pf" novalidate><h3>Kalori testi</h3>
    <div class="two"><label>Kilo (kg)<input id="pw" inputmode="decimal" value="${p.weight ? num(p.weight) : ''}"></label>
    <label>Yaş<input id="pa" inputmode="numeric" value="${p.age || ''}"></label></div>
    <div class="two"><label>Boy (cm)<input id="ph" inputmode="numeric" value="${p.height || ''}"></label>
    ${sel('ps', 'Cinsiyet', 'sex', [['e', 'Erkek'], ['k', 'Kadın']])}</div>
    ${sel('pj', '1) Gün içinde ne kadar hareketlisin?', 'job', [[1.2, 'Çoğunlukla oturuyorum'], [1.35, 'Sık sık ayaktayım / yürüyorum'], [1.5, 'Bedensel iş yapıyorum']])}
    ${sel('pt', '2) Haftada kaç gün antrenman yapıyorsun?', 'train', [[0, 'Hiç'], [0.1, '1-2 gün'], [0.2, '3-4 gün'], [0.3, '5 gün ve üzeri']])}
    ${sel('pg', '3) Hedefin ne?', 'goal', [[-400, 'Kilo vermek'], [0, 'Kilomu korumak'], [300, 'Kilo / kas almak']])}
    <div class="err" id="perr"></div><button class="btn main">Hesapla ve kaydet</button></form>
  <div class="box"><h3>Tema</h3><div class="themes">${[['kirmizi', 'Kırmızı', '#ff4d57'], ['gri', 'Siyah-Gri', '#9aa0a6'], ['mavi', 'Mavi', '#4ea1ff']].map(([k, n, c]) =>
    `<button data-a="theme" data-t="${k}" class="${st.theme === k ? 'on' : ''}"><i style="background:${c}"></i>${n}</button>`).join('')}</div></div>
  <div class="box"><h3>Yedekleme</h3><p class="note">Veriler yalnızca bu cihazda durur. Uygulamayı silersen kaybolmaması için ara ara yedek al.</p>
    <button class="btn" data-a="export">Yedeği dosyaya kaydet</button><button class="btn" data-a="import">Yedekten geri yükle</button><input type="file" id="file" accept=".json,application/json" hidden></div>`;
  $('#pf').onsubmit = e => {
    e.preventDefault();
    const n = i => Number($(i).value.trim().replace(',', '.'));
    const weight = n('#pw'), age = n('#pa'), height = n('#ph');
    if (!(weight >= 30 && weight <= 300) || !(age >= 12 && age <= 100) || !(height >= 120 && height <= 230) || ['#ps', '#pj', '#pt', '#pg'].some(i => $(i).value === '')) {
      $('#perr').textContent = 'Tüm alanları doldur (kilo 30-300, yaş 12-100, boy 120-230).'; return;
    }
    S.profile = {weight, age, height, sex: $('#ps').value, job: n('#pj'), train: n('#pt'), goal: n('#pg')};
    save(); renderProfile(); $('#p-profile').scrollTop = 0; toast('Kaydedildi');
  };
  $('#file').onchange = e => { const f = e.target.files[0]; if (f) f.text().then(window.onImport); e.target.value = ''; };
}
window.onImport = raw => {
  let s = null;
  try { s = JSON.parse(raw); } catch (e) {}
  if (!validState(s)) { toast('Bu dosya geçerli bir yedek değil.'); return; }
  ask('Yedeği geri yükle', 'Şu anki tüm veriler yedekteki verilerle değiştirilecek.', 'Geri yükle', () => { S = s; flushDrafts(); save(); applyTheme(); dayIdx = startDay(); renderAll(); toast('Yedek yüklendi'); });
};
window.onNativeMessage = toast;
function applyTheme() {
  document.body.dataset.theme = S.settings.theme;
  const css = getComputedStyle(document.body);
  if (native) native.setBars(css.getPropertyValue('--bg').trim(), css.getPropertyValue('--panel').trim());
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
  const b = e.target.closest('[data-a]');
  if (!b) return;
  const {a, id, f} = b.dataset;
  const day = S.program.days.find(d => d.id === b.dataset.day);
  if (a === 'close') closeModal();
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
    S.program.days.forEach(d => d.ex = d.ex.filter(x => x !== id));
    delete S.ex[id]; delete S.drafts[id]; delete S.history[id]; save(); renderAll();
  });
  else if (a === 'up' || a === 'down') { const i = +b.dataset.i; moveExercise(day.ex[i], day.id, i + (a === 'up' ? -1 : 1)); renderAll();
    const j = Math.max(0, Math.min(i + (a === 'up' ? -1 : 1), day.ex.length - 1));
    document.querySelector(`#p-design [data-a=${a}][data-day="${day.id}"][data-i="${j}"]`)?.classList.add('flash'); }
  else if (a === 'addDay') dayModal();
  else if (a === 'editDay') dayModal(day.id);
  else if (a === 'delDay') ask('Günü sil', 'Bu gün, içindeki hareketler ve kayıtları silinecek.', 'Sil', () => {
    day.ex.forEach(x => { delete S.ex[x]; delete S.drafts[x]; delete S.history[x]; });
    S.program.days = S.program.days.filter(d => d !== day); save(); renderAll();
  });
  else if (a === 'newProg' || a === 'defProg') ask('Programı değiştir', 'Mevcut program ve tüm antrenman kayıtları silinecek.', 'Devam et', () => {
    Object.assign(S, a === 'newProg' ? {program: {name: 'Programım', days: []}, ex: {}} : defaultProgram(), {drafts: {}, history: {}});
    dayIdx = 0; save(); renderAll();
  });
  else if (a === 'entry') entryModal(id, b.dataset.w);
  else if (a === 'delEntry') { delete S.history[id][b.dataset.k]; save(); renderTrain(); entryModal(id, b.dataset.w); }
  else if (a === 'theme') { S.settings.theme = b.dataset.t; save(); applyTheme(); renderProfile(); }
  else if (a === 'export') {
    const raw = JSON.stringify(S), name = `antrenman-yedek-${today()}.json`;
    if (native) native.exportData(name, raw);
    else { const l = document.createElement('a'); l.href = URL.createObjectURL(new Blob([raw], {type: 'application/json'})); l.download = name; l.click(); }
  }
  else if (a === 'import') { if (native) native.importData(); else $('#file').click(); }
});
document.addEventListener('contextmenu', e => { if (e.target.tagName !== 'INPUT') e.preventDefault(); });

function renderAll() { renderTrain(); renderDesign(); renderProfile(); }
function refresh() {
  if (window.dragActive) return;
  if (refresh.date !== today()) { refresh.date = today(); renderTrain(); }
}
window.onAppResume = refresh;
