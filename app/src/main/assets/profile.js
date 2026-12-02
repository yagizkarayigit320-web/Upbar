'use strict';
/* ---------- Kişisel sayfası ----------
   Üstte Google profili (sync.js), altında kullanılan programın haftalık toplam kilo grafiği,
   "Pano" kutucukları (kalori, su, ölçüler, adımlar) ve en altta dosyaya yedekleme. */

/* Her gün kendi rengine sahiptir; haftalık sütunda o günün payı bu renkle gösterilir */
const DAY_COLORS = ['', '#ffd60a', '#0a84ff', '#64d2ff', '#30d158', '#ff9f0a', '#ff375f', '#bf5af2'];
const fmt = n => Math.round(n).toLocaleString('tr-TR');
const I = {
  bars: '<svg viewBox="0 0 24 24"><path d="M5 20v-6M12 20V9M19 20V4"/></svg>',
  flame: '<svg viewBox="0 0 24 24"><path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-4 2.5-5 .3 1.6 1 2.6 2 3 .5-2.5.5-5.5.5-8z"/></svg>',
  drop: '<svg viewBox="0 0 24 24"><path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/></svg>',
  ruler: '<svg viewBox="0 0 24 24"><path d="M4 16L16 4l4 4L8 20zM8 12l2 2M11 9l2 2M14 6l2 2"/></svg>',
  shoe: '<svg viewBox="0 0 24 24"><path d="M3 16c0-3 1-8 2-10h4c0 2 1 3 3 3.5l6 1.5c2 .5 3 2 3 3.5V16zM3 16v3h18v-3"/></svg>'
};

/* ---------- Haftalık toplam yük ----------
   Bir hareketin yükü = kilo × set × tekrar (kayıttaki değerler). Süreyle yapılan hareketler (plank gibi) sayılmaz.
   Bir hafta = o haftada her antrenman gününün hareketlerinin yüklerinin toplamı
   (aynı hareket hafta içinde birden fazla girildiyse son kayıt sayılır). */
function entryLoad(id, e) {
  const x = S.ex[id];
  if (!e || !e.kg || !x || x.unit === 'sn') return 0;
  return e.kg * (e.sets || x.sets) * (e.reps || x.repMin);
}
function weeklyVolume(n) {
  const p = prog();
  const first = p.days.flatMap(d => d.ex).flatMap(id => Object.keys(S.history[id] || {})).sort()[0];
  if (!first) return null;
  return weekStarts(n, first).map(w => {
    const end = new Date(w); end.setDate(end.getDate() + 6);
    const a = iso(w), b = iso(end);
    const segs = p.days.map(d => ({
      weekday: d.weekday, title: d.title,
      kg: d.ex.reduce((s, id) => {
        const h = S.history[id] || {}, k = Object.keys(h).filter(x => x >= a && x <= b).sort().pop();
        return s + (k ? entryLoad(id, h[k]) : 0);
      }, 0)
    }));
    return {w, segs, total: segs.reduce((s, x) => s + x.kg, 0)};
  });
}
function volumeHtml() {
  const n = S.settings.volWeeks === 16 ? 16 : 8, p = prog();
  const head = `<div class="vhead"><div><h3>Haftalık toplam yük</h3><small>${p.id ? esc(p.name) + ' · kg × set × tekrar' : 'Kullanılan program yok'}</small></div>
    <div class="seg">${[8, 16].map(w => `<button data-a="volWeeks" data-n="${w}" class="${w === n ? 'on' : ''}">${w} hafta</button>`).join('')}</div></div>`;
  const data = p.id ? weeklyVolume(n) : null;
  if (!data) return head + `<div class="vempty">${I.bars}<span>Henüz veri yok</span><small>Antrenman sayfasında kilo girdikçe haftalık toplam yükün (kilo × set × tekrar) burada görünür.</small></div>`;
  const max = Math.max(1, ...data.map(x => x.total));
  const cols = data.map((x, i) => `<button class="vcol"${x.total ? ` data-a="volWeek" data-i="${i}"` : ''}>
      <div class="vtrack">${x.total ? `<b>${fmt(x.total)}</b>` : ''}<div class="vbar" style="height:${x.total / max * 82}%">${x.segs.filter(s => s.kg)
        .map(s => `<i style="height:${s.kg / x.total * 100}%;background:${DAY_COLORS[s.weekday]}"></i>`).join('')}</div></div>
      <span>${shortDate(x.w)}</span></button>`).join('');
  const legend = p.days.map(d => `<span><i style="background:${DAY_COLORS[d.weekday]}"></i>${WD_SHORT[d.weekday]}</span>`).join('');
  return head + `<div class="weeks vol${n > 8 ? ' scrollx' : ''}">${cols}</div><div class="legend">${legend}</div>`;
}
function volumeWeekModal(i) {
  const n = S.settings.volWeeks === 16 ? 16 : 8, x = (weeklyVolume(n) || [])[i];
  if (!x) return;
  const end = new Date(x.w); end.setDate(end.getDate() + 6);
  openModal(`<h3>${shortDate(x.w)} – ${shortDate(end)} haftası</h3><p class="note">Toplam yük ${fmt(x.total)} kg (kilo × set × tekrar)</p>
    ${x.segs.map(s => `<div class="vrow"><i style="background:${DAY_COLORS[s.weekday]}"></i><div class="title"><b>${WEEKDAYS[s.weekday]}</b><small>${esc(s.title)}</small></div>
      <span>${s.kg ? fmt(s.kg) + ' kg' : '–'}</span><em>${s.kg ? '%' + Math.round(s.kg / x.total * 100) : ''}</em></div>`).join('')}
    <button class="btn" data-a="close">Kapat</button>`);
}

/* ---------- Pano kutucukları ---------- */
function calories(p) {
  const bmr = 10 * p.weight + 6.25 * p.height - 5 * p.age + (p.sex === 'e' ? 5 : -161);
  const factor = Math.min(1.9, p.job + p.train);
  const need = bmr * factor;
  const adult = p.age >= 18;
  const target = adult ? Math.max(bmr, need + p.goal) : need;
  const r = n => Math.round(n / 10) * 10;
  return {bmr: r(bmr), need: r(need), target: r(target), adult};
}
const lastMeasure = () => (S.measures || []).slice().sort((a, b) => a.date.localeCompare(b.date)).pop();
const dateText = k => k.split('-').reverse().slice(0, 2).join('.');
function tilesHtml() {
  const m = lastMeasure(), st = stepsToday();
  const tiles = [
    ['calorie', I.flame, S.profile ? 'Kalori' : 'Kalori hesaplama', S.profile ? `${fmt(eatenToday())} / ${fmt(calories(S.profile).target)} kcal` : 'Hesapla'],
    ['water', I.drop, 'Su hesaplama', S.water ? `${num(S.water.liters)} L / gün` : 'Hesapla'],
    ['measure', I.ruler, 'Ölçülerimiz', m ? (m.weight ? `${num(m.weight)} kg · ` : '') + dateText(m.date) : 'Ölçü ekle'],
    ['steps', I.shoe, 'Adımlar', st !== null ? `${fmt(st)} adım bugün` : 'Health Connect']
  ];
  return tiles.map(([t, icon, title, sub]) => `<button class="tile" data-a="tile" data-t="${t}">${icon}<div><b>${title}</b><small id="tile-${t}">${sub}</small></div></button>`).join('');
}
function renderProfile() {
  $('#p-profile').innerHTML = `<div class="phead" id="profileHead"></div>
    <div class="box volCard">${volumeHtml()}</div>
    <h3 class="sec2">Pano</h3><div class="tiles">${tilesHtml()}</div>
    <h3 class="sec2">Yedekleme</h3>
    <div class="box"><p class="note" style="margin-top:0">Google ile giriş yapmak istemiyorsan tüm verilerini (programlar, kilolar, ölçüler) bir dosyaya yedekleyip daha sonra geri yükleyebilirsin.</p>
      <div class="btnRow"><button class="btn" data-a="export">Yedekle</button><button class="btn" data-a="import">Yedeği geri yükle</button></div>
      <input type="file" id="file" accept=".json,application/json" hidden></div>`;
  if (window.renderCloud) window.renderCloud();
  $('#file').onchange = e => { const f = e.target.files[0]; if (f) f.text().then(window.onImport); e.target.value = ''; };
  if (Date.now() - steps.at > 60000) loadSteps(true);
}

/* ---------- Yan yana form kutuları ----------
   Sayılar kutunun içine yazılır. Seçimli kutuda yalnızca seçili değer görünür; dokununca seçenekler o satırın
   altında tam genişlikte açılır, seçince kapanır. row: kutunun satırı (seçenekler aynı satırın altına gelir). */
const numTile = (id, label, unit, value, mode = 'decimal') =>
  `<label class="ftile"><span>${label}</span><div><input id="${id}" inputmode="${mode}" value="${value}" placeholder="–" autocomplete="off"><em>${unit}</em></div></label>`;
const pickTile = (row, id, label, list, sel, wide) => {
  const cur = list.find(([v]) => String(v) === String(sel));
  return `<div class="fpick" id="${id}" data-v="${cur ? cur[0] : ''}"><button type="button" class="ftile${wide ? ' wide' : ''}" style="order:${row * 2}"><span>${label}</span><div><b class="${cur ? '' : 'none'}">${cur ? cur[1] : 'Seç'}</b>${CHEVRON}</div></button>
    <div class="flist" style="order:${row * 2 + 1}">${list.map(([v, t]) => `<button type="button" data-v="${v}" class="${cur && cur[0] === v ? 'on' : ''}">${t}</button>`).join('')}</div></div>`;
};
const formTop = title => `<div class="ftop"><h3>${title}</h3><button type="button" class="fclose" data-a="close" aria-label="Kapat">✕</button></div>`;
/* onChange her değişiklikte çağrılır (sonuç canlı güncellenir) */
function bindRows(onChange) {
  const f = $('#f');
  f.addEventListener('input', onChange);
  f.addEventListener('click', e => {
    const opt = e.target.closest('.flist button'), head = e.target.closest('.fpick > .ftile');
    if (opt) {
      const p = opt.closest('.fpick'), b = p.querySelector('.ftile b');
      p.dataset.v = opt.dataset.v;
      b.textContent = opt.textContent; b.classList.remove('none');
      p.querySelectorAll('.flist button').forEach(x => x.classList.toggle('on', x === opt));
      p.classList.remove('open');
      onChange();
    } else if (head) {
      if (document.activeElement) document.activeElement.blur();
      const p = head.parentElement, open = !p.classList.contains('open');
      f.querySelectorAll('.fpick.open').forEach(x => x.classList.remove('open'));
      p.classList.toggle('open', open);
      if (open) p.querySelector('.flist').scrollIntoView({block: 'nearest'});
    }
  });
  onChange();
}
const numOf = id => Number($(id).value.trim().replace(',', '.'));

/* ---------- Kalori ----------
   Bilgiler kayıtlıysa günlük takip ekranı, değilse (veya kaleme basılınca) bilgi formu açılır.
   Yenenler S.meals = {tarih: [{id, time, kcal}]} içinde tutulur; her gün sıfırdan başlar. */
const mealsToday = () => (S.meals || {})[today()] || [];
const eatenToday = () => mealsToday().reduce((s, m) => s + m.kcal, 0);
function calorieModal() { if (S.profile) calorieDay(); else calorieForm(); }
/* split: halkaya dokununca açılan görünüm; halka kayıtlara göre renklere ayrılır, listede her kaydın rengi ve hedefteki payı yazar */
const MEAL_COLORS = ['#ffd60a', '#0a84ff', '#ff9f0a', '#30d158', '#ff375f', '#64d2ff', '#bf5af2', '#ac8e68'];
let calSplit = false;
/* Satıra tek dokunuş silme çarpısını, çift dokunuş kaloriyi düzenlemeyi açar */
let mealTap = {k: '', at: 0};
function mealTapped(row) {
  const k = row.dataset.k, now = Date.now(), twice = mealTap.k === k && now - mealTap.at < 400;
  mealTap = twice ? {k: '', at: 0} : {k, at: now};
  const on = !row.classList.contains('sel');
  document.querySelectorAll('.mrow.sel').forEach(x => x.classList.remove('sel'));
  if (twice) editMeal(row); else row.classList.toggle('sel', on);
}
function editMeal(row) {
  const m = mealsToday().find(x => x.id === row.dataset.k), cell = row.querySelector('.mkcal');
  if (!m || $('#medit')) return;
  cell.innerHTML = `<input id="medit" inputmode="numeric" enterkeyhint="done" value="${m.kcal}" autocomplete="off"> kcal`;
  const i = $('#medit');
  i.focus(); i.select();
  /* Kutudan çıkınca değer hemen yazılır; ekran biraz sonra çizilir ki aynı anda basılan buton (ör. kapat) boşa gitmesin */
  i.onblur = () => { storeMeal(i); setTimeout(() => { if (i.isConnected && !$('#modal').hidden) commitMeal(); }, 250); };
}
/* Geçersiz sayı yazılırsa eski değer kalır */
function storeMeal(i) {
  const m = mealsToday().find(x => x.id === i.closest('.mrow')?.dataset.k), v = Math.round(Number(i.value.trim().replace(',', '.')));
  const ok = v >= 1 && v <= 10000;
  if (m && ok && v !== m.kcal) { m.kcal = v; save(); renderProfile(); }
  return ok;
}
function commitMeal() {
  const i = $('#medit');
  if (!i) return;
  i.onblur = null;
  const ok = storeMeal(i);
  calorieDay();
  if (!ok) $('#err').textContent = 'Kalori 1-10000 arasında olmalı.';
}
function calorieDay(focus, split = false) {
  const target = calories(S.profile).target, list = mealsToday(), eaten = eatenToday(), left = target - eaten;
  const pct = Math.round(eaten / target * 100), R = 64, C = 2 * Math.PI * R;
  calSplit = split && list.length > 0;
  const color = i => MEAL_COLORS[i % MEAL_COLORS.length], whole = Math.max(target, eaten), gap = list.length > 1 ? 2 : 0;
  let pos = 0;
  const arcs = calSplit ? list.map((m, i) => {
    const len = m.kcal / whole * C, a = `<circle cx="80" cy="80" r="${R}" class="rseg" style="stroke:${color(i)}" stroke-dasharray="${Math.max(1, len - gap)} ${C}" stroke-dashoffset="${-pos}"/>`;
    pos += len;
    return a;
  }).join('') : `<circle cx="80" cy="80" r="${R}" class="rfg" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - Math.min(1, pct / 100))}"/>`;
  openModal(`<form id="f" novalidate>${formTop('Kalori')}
    <div class="calTop"><div class="ring${left < 0 ? ' over' : ''}" data-a="calSplit" role="button" aria-label="Öğünlere göre göster"><svg viewBox="0 0 160 160"><circle cx="80" cy="80" r="${R}" class="rbg"/>${arcs}</svg>
      <div><strong>%${pct}</strong><span>doldu</span></div></div>
      <div class="calInfo"><div class="calGoal"><div><span>Günlük hedef</span><b>${fmt(target)} kcal</b></div><button type="button" class="icon" data-a="calEdit" aria-label="Bilgileri düzenle">${PENCIL}</button></div>
        <div><span>Bugün yenen</span><b>${fmt(eaten)} kcal</b></div>
        <div><span>${left < 0 ? 'Hedefin üstünde' : 'Kalan'}</span><b class="${left < 0 ? 'over' : 'okText'}">${fmt(Math.abs(left))} kcal</b></div></div></div>
    <div class="mlist">${calSplit ? list.map((m, i) => `<div class="mrow"><i class="mdot" style="background:${color(i)}"></i><span class="mtime">${esc(m.time || m.meal || '')}</span><span class="mkcal" style="color:${color(i)}">${fmt(m.kcal)} kcal</span><span class="mpct">%${Math.round(m.kcal / target * 100)}</span></div>`).join('') : list.length ? list.map(m => `<div class="mrow" data-a="mealRow" data-k="${m.id}"><span class="mtime">${esc(m.time || m.meal || '')}</span><span class="mkcal">${fmt(m.kcal)} kcal</span>
      <button type="button" class="icon" data-a="delMeal" data-k="${m.id}" aria-label="Sil">✕</button></div>`).join('') : '<p class="note center">Bugün henüz bir şey eklemedin.</p>'}</div>
    <div class="err" id="err"></div>
    <div class="mbar"><input id="mk" inputmode="numeric" enterkeyhint="done" placeholder="Yediğin kalori" autocomplete="off"><em>kcal</em><button aria-label="Ekle">${ARROW_UP}</button></div></form>`);
  const l = $('.mlist'); l.scrollTop = l.scrollHeight;
  if (focus) $('#mk').focus();
  $('#mk').oninput = () => { $('#err').textContent = ''; };

  $('#f').onsubmit = e => {
    e.preventDefault();
    if ($('#medit')) { commitMeal(); return; }
    const kcal = Math.round(numOf('#mk'));
    if (!(kcal >= 1 && kcal <= 10000)) { $('#err').textContent = 'Kaç kalori yediğini yaz (1-10000).'; return; }
    const k = today(), d = new Date();
    S.meals = S.meals || {};
    S.meals[k] = (S.meals[k] || []).concat({id: uid(), time: pad(d.getHours()) + ':' + pad(d.getMinutes()), kcal});
    save(); renderProfile(); calorieDay(true);
  };
}
function calorieForm() {
  const p = S.profile || {};
  openModal(`<form id="f" novalidate>${formTop(S.profile ? 'Bilgileri düzenle' : 'Kalori hesaplama')}
    <div class="result" id="res"></div>
    <div class="fgrid three">
      ${numTile('pw', 'Kilo', 'kg', p.weight ? num(p.weight) : '')}
      ${numTile('ph', 'Boy', 'cm', p.height || '', 'numeric')}
      ${numTile('pa', 'Yaş', '', p.age || '', 'numeric')}
    </div>
    <div class="fgrid">
      ${pickTile(0, 'ps', 'Cinsiyet', [['e', 'Erkek'], ['k', 'Kadın']], p.sex ?? '')}
      ${pickTile(0, 'pg', 'Hedef', [[-400, 'Kilo ver'], [0, 'Koru'], [300, 'Kas / kilo al']], p.goal ?? '')}
      ${pickTile(1, 'pj', 'Günlük hareket', [[1.2, 'Oturarak'], [1.35, 'Ayakta'], [1.5, 'Bedensel iş']], p.job ?? '')}
      ${pickTile(1, 'pt', 'Antrenman', [[0, 'Hiç'], [0.1, '1-2 gün'], [0.2, '3-4 gün'], [0.3, '5+ gün']], p.train ?? '')}
    </div>
    <div class="err" id="err"></div><button class="btn main">Kaydet</button>
    <p class="note center">Tahmini değerdir (Mifflin-St Jeor). Sağlık durumun varsa diyetisyene danış.</p></form>`);
  const read = () => {
    const v = i => $(i).dataset.v, weight = numOf('#pw'), age = numOf('#pa'), height = numOf('#ph');
    if (!(weight >= 30 && weight <= 300) || !(age >= 12 && age <= 100) || !(height >= 120 && height <= 230) || ['#ps', '#pj', '#pt', '#pg'].some(i => v(i) === '')) return null;
    return {weight, age, height, sex: v('#ps'), job: +v('#pj'), train: +v('#pt'), goal: +v('#pg')};
  };
  bindRows(() => {
    const x = read(), r = x && calories(x);
    $('#err').textContent = '';
    $('#res').innerHTML = r ? `<strong>${fmt(r.target)}</strong><span>kcal / gün</span><small>Bazal ${fmt(r.bmr)} · Koruma ${fmt(r.need)} kcal${r.adult ? '' : ' · 18 yaş altı için yalnızca koruma'}</small>`
      : '<strong class="dim">–</strong><span>Bilgileri doldurunca burada görünür</span>';
  });
  $('#f').onsubmit = e => {
    e.preventDefault();
    const x = read();
    if (!x) { $('#err').textContent = 'Tüm kutuları doldur (kilo 30-300, boy 120-230, yaş 12-100).'; return; }
    S.profile = x; save(); renderProfile(); calorieDay();
  };
}

/* ---------- Su ---------- */
/* Yaklaşık: kilo başına 33 ml + her 30 dk antrenman için 350 ml + sıcak havada 500 ml */
function waterModal() {
  const w = S.water || {}, m = lastMeasure();
  const weight = w.weight || (m && m.weight) || (S.profile && S.profile.weight) || '';
  openModal(`<form id="f" novalidate>${formTop('Su hesaplama')}
    <div class="result water" id="res"></div>
    <div class="fgrid">
      ${numTile('ww', 'Kilo', 'kg', weight ? num(weight) : '')}
      ${numTile('wm', 'Günlük antrenman', 'dk', w.minutes ?? 60, 'numeric')}
      ${pickTile(1, 'wh', 'Hava', [[0, 'Normal'], [1, 'Sıcak / çok terliyorum']], w.hot ? 1 : 0, true)}
    </div>
    <div class="err" id="err"></div><button class="btn main">Kaydet</button>
    <p class="note center">Tahmini değerdir.</p></form>`);
  const read = () => {
    const weight = numOf('#ww'), minutes = numOf('#wm'), hot = $('#wh').dataset.v === '1';
    if (!(weight >= 30 && weight <= 300) || !(minutes >= 0 && minutes <= 600)) return null;
    return {weight, minutes, hot, liters: Math.round((weight * 0.033 + minutes / 30 * 0.35 + (hot ? 0.5 : 0)) * 10) / 10};
  };
  bindRows(() => {
    const x = read();
    $('#err').textContent = '';
    $('#res').innerHTML = x ? `<strong>${num(x.liters)} L</strong><span>günde ≈ ${Math.round(x.liters * 4)} bardak</span>`
      : '<strong class="dim">–</strong><span>Kilonu yazınca burada görünür</span>';
  });
  $('#f').onsubmit = e => {
    e.preventDefault();
    const x = read();
    if (!x) { $('#err').textContent = 'Kilo 30-300 kg, antrenman 0-600 dk olmalı.'; return; }
    S.water = x; save(); closeModal(); renderProfile(); toast('Su hedefin kaydedildi');
  };
}

/* ---------- Ölçüler ---------- */
const MEASURES = [['weight', 'Kilo', 'kg'], ['waist', 'Bel', 'cm'], ['chest', 'Göğüs', 'cm'], ['arm', 'Kol', 'cm'], ['thigh', 'Bacak', 'cm'], ['hip', 'Kalça', 'cm'], ['fat', 'Yağ oranı', '%']];
function measureModal() {
  const list = (S.measures || []).slice().sort((a, b) => b.date.localeCompare(a.date));
  const diff = (m, i, k) => {
    const prev = list.slice(i + 1).find(x => x[k] != null);
    if (m[k] == null || !prev) return '';
    const d = Math.round((m[k] - prev[k]) * 10) / 10;
    return d ? ` <em>${d > 0 ? '+' : '−'}${num(Math.abs(d))}</em>` : '';
  };
  openModal(`<form id="f" novalidate><h3>Ölçülerimiz</h3>
    <p class="note">Bugünün ölçülerini gir; boş bıraktıkların kaydedilmez. Aynı gün tekrar girersen güncellenir.</p>
    <div class="mgrid">${MEASURES.map(([k, t, u]) => `<label>${t} (${u})<input id="m-${k}" inputmode="decimal"></label>`).join('')}</div>
    <div class="err" id="err"></div><button class="btn main">Kaydet</button>
    ${list.length ? `<p class="sec" style="margin-top:14px">Geçmiş</p>` + list.map((m, i) => `<div class="mrow"><div class="title"><b>${m.date.split('-').reverse().join('.')}</b>
      <small>${MEASURES.filter(([k]) => m[k] != null).map(([k, t, u]) => `${t} ${num(m[k])}${u === '%' ? '%' : ' ' + u}${diff(m, i, k)}`).join(' · ')}</small></div>
      <button type="button" class="icon" data-a="delMeasure" data-k="${m.date}" aria-label="Sil">✕</button></div>`).join('') : ''}
    <button type="button" class="btn" data-a="close">Kapat</button></form>`);
  $('#f').onsubmit = e => {
    e.preventDefault();
    const m = {date: today()};
    for (const [k, t] of MEASURES) {
      const raw = $('#m-' + k).value.trim().replace(',', '.');
      if (!raw) continue;
      const v = Number(raw);
      if (!(v > 0 && v < 500)) { $('#err').textContent = `${t} için geçerli bir sayı yaz.`; return; }
      m[k] = v;
    }
    if (Object.keys(m).length === 1) { $('#err').textContent = 'En az bir ölçü gir.'; return; }
    S.measures = (S.measures || []).filter(x => x.date !== m.date).concat(m);
    save(); renderProfile(); measureModal(); toast('Ölçüler kaydedildi');
  };
}

/* ---------- Adımlar (Health Connect) ----------
   Google Fit, Samsung Health vb. adımları telefondaki Health Connect'e yazar; uygulama oradan okur.
   Panel açıkken 30 saniyede bir yenilenir. */
let steps = {status: null, days: [], at: 0, error: ''}, stepsTimer = 0;
const hasSteps = () => !!(native && native.stepsLoad);
function stepsToday() {
  if (steps.status !== 'ok') return null;
  const d = steps.days.find(x => x.date === today());
  return d ? d.steps : 0;
}
function loadSteps(silent) {
  if (!hasSteps()) { steps.status = 'preview'; renderSteps(); return; }
  if (silent && steps.status && steps.status !== 'ok') return;   // izin verilmemişse arka planda sormaz
  steps.at = Date.now();
  native.stepsLoad();
}
window.onSteps = raw => {
  let r = {};
  try { r = JSON.parse(raw); } catch (e) {}
  steps = {status: r.status || 'error', days: r.days || [], error: r.error || '', at: Date.now()};
  const t = $('#tile-steps'), st = stepsToday();
  if (t) t.textContent = st !== null ? `${fmt(st)} adım bugün` : 'Health Connect';
  renderSteps();
};
window.onStepsPermission = () => loadSteps();
function stepsModal() {
  openModal('<div id="stepsPanel"></div>');
  renderSteps(); loadSteps();
  clearInterval(stepsTimer);
  stepsTimer = setInterval(() => { if (!$('#stepsPanel')) { clearInterval(stepsTimer); return; } loadSteps(); }, 30000);
}
function renderSteps() {
  const panel = $('#stepsPanel');
  if (!panel) return;
  const goal = S.settings.stepGoal || 10000;
  const msg = {
    preview: ['Adımların yalnızca telefondaki uygulamada görünür.', ''],
    noapp: ['Adımları okumak için telefonda Health Connect gerekiyor.', '<button class="btn main" data-a="hcInstall">Health Connect\'i yükle</button>'],
    update: ['Health Connect\'in güncellenmesi gerekiyor.', '<button class="btn main" data-a="hcInstall">Health Connect\'i güncelle</button>'],
    permission: ['Adımlarını görmek için Health Connect\'ten okuma izni ver.', '<button class="btn main" data-a="hcPerm">İzin ver</button>'],
    error: [steps.error || 'Adımlar okunamadı.', '<button class="btn" data-a="hcRetry">Tekrar dene</button>']
  }[steps.status];
  const days = Array.from({length: 7}, (_, i) => { const d = new Date(); d.setDate(d.getDate() - (6 - i)); const k = iso(d); const f = steps.days.find(x => x.date === k); return {k, d, n: f ? f.steps : 0}; });
  const now = days[6].n, pct = Math.min(1, now / goal), R = 64, C = 2 * Math.PI * R;
  const top = Math.max(goal, ...days.map(x => x.n));
  panel.innerHTML = `<h3>Adımlar</h3>
    <div class="ring"><svg viewBox="0 0 160 160"><circle cx="80" cy="80" r="${R}" class="rbg"/><circle cx="80" cy="80" r="${R}" class="rfg" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - (steps.status === 'ok' ? pct : 0))}"/></svg>
      <div><strong>${steps.status === 'ok' ? fmt(now) : '–'}</strong><span>/ ${fmt(goal)} adım</span></div></div>
    ${msg ? `<p class="note center">${msg[0]}</p>${msg[1]}` : `
    <div class="sstats"><div><b>${num(Math.round(now * 0.000762 * 10) / 10)}</b><span>km</span></div><div><b>${fmt(now * 0.04)}</b><span>kcal</span></div><div><b>%${Math.round(pct * 100)}</b><span>hedef</span></div></div>
    <p class="sec" style="margin-top:14px">Son 7 gün</p>
    <div class="sweek"><i class="goal" style="bottom:${goal / top * 100}%"></i>${days.map(x => `<div><b style="height:${x.n / top * 100}%" class="${x.n >= goal ? 'ok' : ''}"></b>
      <span>${WD_SHORT[(x.d.getDay() + 6) % 7 + 1]}</span></div>`).join('')}</div>
    <p class="note center">Veriler Health Connect'ten gelir · ${pad(new Date(steps.at).getHours())}:${pad(new Date(steps.at).getMinutes())}</p>`}
    <div class="lbl" style="margin-top:12px">Günlük hedef</div>${opts('sgoal', [[6000, '6 bin'], [8000, '8 bin'], [10000, '10 bin'], [12000, '12 bin']], goal)}
    <p class="note">Google Fit kullanıyorsan: Fit → Profil → Ayarlar → <b>Health Connect ile senkronize et</b> seçeneğini aç.</p>
    <button class="btn" data-a="close">Kapat</button>`;
}

/* ---------- Tıklamalar ---------- */
document.addEventListener('click', e => {
  const g = e.target.closest('#sgoal button');
  if (g) { S.settings.stepGoal = +g.dataset.v; save(); setTimeout(renderSteps, 0); return; }
  const b = e.target.closest('[data-a]');
  if (!b) return;
  const a = b.dataset.a;
  if (a === 'tile') ({calorie: calorieModal, water: waterModal, measure: measureModal, steps: stepsModal})[b.dataset.t]();
  else if (a === 'volWeeks') { S.settings.volWeeks = +b.dataset.n; save(); renderProfile(); }
  else if (a === 'volWeek') volumeWeekModal(+b.dataset.i);
  else if (a === 'delMeasure') { S.measures = (S.measures || []).filter(x => x.date !== b.dataset.k); save(); renderProfile(); measureModal(); }
  else if (a === 'calEdit') calorieForm();
  else if (a === 'mealRow') { if (!e.target.closest('#medit')) mealTapped(b); }
  else if (a === 'calSplit') calorieDay(false, !calSplit);
  else if (a === 'delMeal' && mealTap.k === b.dataset.k && Date.now() - mealTap.at < 400) mealTapped(b.closest('.mrow'));   // çift dokunuş çarpıya denk geldiyse silme
  else if (a === 'delMeal') { const k = today(); S.meals = S.meals || {}; S.meals[k] = mealsToday().filter(m => m.id !== b.dataset.k); save(); renderProfile(); calorieDay(); }
  else if (a === 'hcInstall' && native && native.healthInstall) native.healthInstall();
  else if (a === 'hcPerm' && native && native.stepsPermission) native.stepsPermission();
  else if (a === 'hcRetry') loadSteps();
});
