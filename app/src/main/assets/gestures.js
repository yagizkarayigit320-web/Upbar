'use strict';
/* Sayfa kaydırma, gün kaydırma ve sürükle-bırak */
let page = 0;
function showPage(i, animate = true) {
  page = Math.max(0, Math.min(2, i));
  const p = $('#pager');
  p.style.transition = animate ? 'transform .28s ease' : 'none';
  p.style.transform = `translate3d(${-100 * page}%,0,0)`;
  document.querySelectorAll('#nav button').forEach((b, j) => b.classList.toggle('on', j === page));
}
$('#nav').addEventListener('click', e => { const b = e.target.closest('button'); if (b) showPage(+b.dataset.page); });

let swipe = null, drag = null, swallowClick = false;
const LONG_PRESS = 400;

/* Dokunma (telefon) ve fare (bilgisayardaki önizleme) aynı fonksiyonları kullanır */
function begin(x, y, target) {
  /* Önceki kaydırmadan kalan "tıklamayı yut" işareti her yeni dokunuşta sıfırlanır (pencere açık olsa bile) */
  swallowClick = false;
  if (drag || !$('#modal').hidden) return false;
  if (!target.closest('#pager')) return false;
  const strip = target.closest('.weeks.scrollx');
  const zone = strip ? 'strip' : target.closest('#dayView') ? 'day' : 'page';
  swipe = {x, y, time: Date.now(), zone, axis: null, dx: 0, timer: 0, target, strip};
  if (strip) { cancelAnimationFrame(strip._fling); swipe.left = strip.scrollLeft; swipe.v = 0; swipe.lastX = x; swipe.lastT = Date.now(); }
  const card = target.closest('.card');
  if (card && !target.closest('button:not(.rest)')) swipe.timer = setTimeout(() => startDrag(card, swipe.x, swipe.y), LONG_PRESS);
  const exrow = target.closest('#p-design .exrow[data-id]');
  if (exrow && !target.closest('button')) swipe.timer = setTimeout(() => startDesignDrag(exrow, swipe.x, swipe.y), LONG_PRESS);
  const dayHead = target.closest('#p-design .dayHead');
  if (dayHead && !target.closest('button')) swipe.timer = setTimeout(() => startDayDrag(dayHead.closest('.dayBox'), swipe.x, swipe.y), LONG_PRESS);
  return true;
}
document.addEventListener('touchstart', e => {
  if (e.touches.length > 1) return;
  const t = e.touches[0], target = e.target;
  if (!begin(t.clientX, t.clientY, target)) return;
  /* Dinleyiciler dokunulan öğeye bağlanır; ekran yeniden çizilse bile olaylar gelir */
  target.addEventListener('touchmove', onMove, {passive: false});
  target.addEventListener('touchend', onEnd);
  target.addEventListener('touchcancel', onCancel);
}, {passive: true});

function detach(el) {
  el.removeEventListener('touchmove', onMove);
  el.removeEventListener('touchend', onEnd);
  el.removeEventListener('touchcancel', onCancel);
}
function onMove(e) { const t = e.touches[0]; move(t.clientX, t.clientY, e); }
function onEnd(e) { detach(e.currentTarget); finish(e); }
function onCancel(e) { detach(e.currentTarget); cancel(); }

/* Fare: yalnızca gerçek fare olayları (telefonda dokunma bunları tetiklemez) */
document.addEventListener('pointerdown', e => {
  if (e.pointerType !== 'mouse' || e.button !== 0 || !begin(e.clientX, e.clientY, e.target)) return;
  window.addEventListener('pointermove', onMouseMove);
  window.addEventListener('pointerup', onMouseUp);
});
function onMouseMove(e) { move(e.clientX, e.clientY, e); }
function onMouseUp(e) {
  window.removeEventListener('pointermove', onMouseMove);
  window.removeEventListener('pointerup', onMouseUp);
  finish(e);
}

function move(x, y, e) {
  if (drag) { e.preventDefault(); drag.x = x; drag.y = y; updateDrag(); return; }
  if (!swipe) return;
  const dx = x - swipe.x, dy = y - swipe.y;
  if (!swipe.axis) {
    if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
    clearTimeout(swipe.timer);
    swipe.axis = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'x' : 'y';
  }
  if (swipe.axis !== 'x') return;
  e.preventDefault();
  swipe.dx = dx;
  if (swipe.zone === 'strip') {
    /* Hafta şeridi: sayfa değil şerit kayar; bırakınca kayma hızına göre biraz devam eder */
    const now = Date.now(), dt = Math.max(1, now - swipe.lastT);
    swipe.v = .8 * ((x - swipe.lastX) / dt) + .2 * swipe.v;
    swipe.lastX = x; swipe.lastT = now;
    swipe.strip.scrollLeft = swipe.left - dx;
    return;
  }
  const isDay = swipe.zone === 'day';
  const i = isDay ? dayIdx : page, last = isDay ? prog().days.length - 1 : 2;
  const edge = (i <= 0 && dx > 0) || (i >= last && dx < 0);
  const el = $(isDay ? '#dayTrack' : '#pager');
  swipe.el = el;
  swipe.transform = `translate3d(calc(${-100 * i}% + ${edge ? dx / 4 : dx}px),0,0)`;
  if (!swipe.frame) {
    el.style.transition = 'none';
    if (isDay) [...el.children].forEach((p, j) => p.classList.toggle('far', Math.abs(j - i) > 1));
    const s = swipe;
    s.frame = requestAnimationFrame(() => { s.frame = 0; if (swipe === s) s.el.style.transform = s.transform; });
  }
}
function finish(e) {
  if (drag) { e.preventDefault(); swallowClick = true; endDrag(true); swipe = null; return; }
  if (!swipe) return;
  clearTimeout(swipe.timer);
  cancelAnimationFrame(swipe.frame);
  if (swipe.axis === 'x' && swipe.zone === 'strip') {
    swallowClick = true;
    const strip = swipe.strip;
    let v = Date.now() - swipe.lastT < 80 ? swipe.v : 0;
    const step = () => {
      if (Math.abs(v) < .02) return;
      strip.scrollLeft -= v * 16; v *= .94;
      strip._fling = requestAnimationFrame(step);
    };
    step();
  }
  else if (swipe.axis === 'x') {
    swallowClick = true;
    const fast = Math.abs(swipe.dx) > 30 && Date.now() - swipe.time < 280;
    const move = fast || Math.abs(swipe.dx) > innerWidth * .22 ? (swipe.dx < 0 ? 1 : -1) : 0;
    if (swipe.zone === 'day') showDay(dayIdx + move); else showPage(page + move);
  }
  swipe = null;
}
function cancel() {
  if (drag) endDrag(false);
  if (swipe) { clearTimeout(swipe.timer); cancelAnimationFrame(swipe.frame); if (swipe.axis === 'x') { showPage(page); showDay(dayIdx); } swipe = null; }
}
document.addEventListener('click', e => { if (swallowClick) { swallowClick = false; e.stopPropagation(); e.preventDefault(); } }, true);

function startDrag(card, x, y) {
  if (!card.isConnected) return;
  /* Sürükleme başlarken sayfa düzeni ve kaydırma konumu değiştirilmez */
  const r = card.getBoundingClientRect();
  const ghost = card.cloneNode(true);
  ghost.classList.add('drag-ghost');
  ghost.style.width = r.width + 'px';
  const ph = document.createElement('div');
  ph.className = 'placeholder'; ph.style.height = r.height + 'px';
  const pane = card.parentElement;
  pane.insertBefore(ph, card);
  card.classList.add('dragging');
  const chips = $('#chips');
  chips.innerHTML = prog().days.map((d, i) => `<span data-i="${i}">${WD_SHORT[d.weekday]}</span>`).join('');
  chips.hidden = false;
  document.body.appendChild(ghost);
  /* Sürükleme sırasında ekran kilitlenir: parmak titremesiyle başlamış bir kaydırma bile anında durur.
     Kenara gelince kaydırmayı yalnızca autoScroll yapar (scrollTop, overflow:hidden iken de çalışır). */
  const scroller = $('#p-train');
  scroller.style.overflowY = 'hidden';
  scroller.style.touchAction = 'none';
  drag = {id: card.dataset.id, card, ghost, ph, x, y, ox: x - r.left, oy: y - r.top, startY: y, edgeSince: 0, overChip: -1, chipSince: 0};
  window.dragActive = true;
  try { if (navigator.vibrate) navigator.vibrate(35); } catch (e) {}
  drag.loop = setInterval(updateDrag, 40);
  updateDrag();
}
function updateDrag() {
  if (!drag) return;
  if (drag.design) return updateDesignDrag();
  if (drag.dayDrag) return updateDayDrag();
  const {x, y, ghost, ph} = drag, now = Date.now(), n = prog().days.length;
  ghost.style.left = (x - drag.ox) + 'px'; ghost.style.top = (y - drag.oy) + 'px';
  const chips = $('#chips');
  const chip = [...chips.children].find(c => { const r = c.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top - 14 && y <= r.bottom + 6; });
  const ci = chip ? +chip.dataset.i : -1;
  if (ci !== drag.overChip) { drag.overChip = ci; drag.chipSince = now; }
  else if (ci >= 0 && ci !== dayIdx && now - drag.chipSince > 250) showDay(ci);
  const side = !chip && x < 36 ? -1 : !chip && x > innerWidth - 36 ? 1 : 0;
  if (!side) drag.edgeSince = 0;
  else if (!drag.edgeSince) drag.edgeSince = now;
  else if (now - drag.edgeSince > 650 && dayIdx + side >= 0 && dayIdx + side < n) { showDay(dayIdx + side); drag.edgeSince = now; }
  [...chips.children].forEach((c, i) => c.classList.toggle('on', i === dayIdx));
  const pane = $('#dayTrack').children[dayIdx], scroller = $('#p-train');
  autoScroll(scroller, chip);
  const empty = pane.querySelector('.empty'); if (empty) empty.remove();
  const next = [...pane.querySelectorAll('.card:not(.dragging)')].find(c => {
    /* Kaydırma animasyonundan etkilenmemesi için yalnızca dikey konum kullanılır */
    const r = c.getBoundingClientRect(); return y < r.top + r.height / 2;
  });
  if (next) { if (ph.nextElementSibling !== next || ph.parentElement !== pane) pane.insertBefore(ph, next); }
  else if (ph.parentElement !== pane || pane.lastElementChild !== ph) pane.appendChild(ph);
  fitDay();
}
/* Yalnızca parmak belirgin şekilde ekranın üst/alt kenarına götürülürse, yavaşça kaydırır */
function autoScroll(scroller, chip) {
  const {y, startY} = drag, view = $('#dayView').getBoundingClientRect();
  const upper = $('#chips').getBoundingClientRect().bottom, lower = $('#nav').getBoundingClientRect().top;
  const zone = 56;
  if (!chip && y < upper + zone && y < startY - 30 && view.top < upper)
    scroller.scrollTop -= Math.ceil(Math.min(1, (upper + zone - y) / zone) * 7);
  else if (y > lower - zone && y > startY + 30 && view.bottom > lower - 10)
    scroller.scrollTop += Math.ceil(Math.min(1, (y - lower + zone) / zone) * 7);
}
function endDrag(drop) {
  if (drag && drag.design) return endDesignDrag(drop);
  if (drag && drag.dayDrag) return endDayDrag(drop);
  const d = drag; drag = null; window.dragActive = false;
  clearInterval(d.loop);
  const scroller = $('#p-train');
  scroller.style.overflowY = '';
  scroller.style.touchAction = '';
  const inside = d.y <= $('#nav').getBoundingClientRect().top;
  if (drop && inside) {
    const day = prog().days[dayIdx];
    let index = 0;
    if (d.overChip >= 0) index = day.ex.filter(e => e !== d.id).length;
    else for (let el = d.ph.previousElementSibling; el; el = el.previousElementSibling) if (el.matches('.card:not(.dragging)')) index++;
    const target = d.overChip >= 0 ? prog().days[d.overChip] : day;
    if (d.overChip >= 0 && d.overChip !== dayIdx) { dayIdx = d.overChip; index = target.ex.length; }
    moveExercise(d.id, target.id, index);
  }
  d.ghost.remove(); d.ph.remove(); $('#chips').hidden = true;
  renderTrain(); renderDesign();
  if (drop && inside) $('#dayTrack').children[dayIdx]?.querySelector(`.card[data-id="${d.id}"]`)?.classList.add('pop-soft');
}

/* ---------- Oluştur sayfasında hareket sürükleme ----------
   Hareket basılı tutulup sürüklenir; açık bir günün içinde istenen sıraya, kapalı bir günün üstünde
   kısa süre bekletilirse o gün açılır ve oraya bırakılabilir. Sürüklerken sayfa kilitlenir, kenarda kendisi kayar. */
const OPEN_DELAY = 450;
function startDesignDrag(row, x, y) {
  if (!row.isConnected) return;
  const r = row.getBoundingClientRect();
  const ghost = row.cloneNode(true);
  ghost.classList.add('drag-ghost', 'exghost');
  ghost.style.width = r.width + 'px';
  const ph = document.createElement('div');
  ph.className = 'exph'; ph.style.height = r.height + 'px';
  row.parentElement.insertBefore(ph, row);
  row.classList.add('dragging');
  document.body.appendChild(ghost);
  const scroller = $('#designBody');
  scroller.style.overflowY = 'hidden';
  scroller.style.touchAction = 'none';
  drag = {design: true, id: row.dataset.id, row, ghost, ph, x, y, ox: x - r.left, oy: y - r.top, hover: null, hoverSince: 0};
  window.dragActive = true;
  try { if (navigator.vibrate) navigator.vibrate(35); } catch (e) {}
  drag.loop = setInterval(updateDrag, 40);
  updateDrag();
}
function updateDesignDrag() {
  const {x, y, ghost, ph} = drag, now = Date.now();
  ghost.style.left = (x - drag.ox) + 'px'; ghost.style.top = (y - drag.oy) + 'px';
  const boxes = [...document.querySelectorAll('#designBody .dayBox')];
  const box = boxes.find(b => { const r = b.getBoundingClientRect(); return y >= r.top && y <= r.bottom; });
  if (box !== drag.hover) { drag.hover = box || null; drag.hoverSince = now; }
  boxes.forEach(b => b.classList.toggle('dropTarget', b === box && !b.classList.contains('open')));
  if (box) {
    const body = box.querySelector('.dayBody'), add = body.querySelector('[data-a=addEx]');
    if (!box.classList.contains('open')) {
      /* Kapalı gün: bırakılırsa sonuna eklenir; biraz beklenirse açılır */
      if (ph.parentElement !== body) body.insertBefore(ph, add);
      if (now - drag.hoverSince > OPEN_DELAY) { box.classList.add('open'); openDays.add(box.dataset.day); }
    } else {
      const next = [...body.querySelectorAll('.exrow:not(.dragging)')].find(c => { const r = c.getBoundingClientRect(); return y < r.top + r.height / 2; });
      const before = next || add;
      if (ph.nextElementSibling !== before) body.insertBefore(ph, before);
    }
    body.querySelectorAll('.empty-day').forEach(e => e.hidden = true);
  }
  /* Ekranın üst/alt kenarında otomatik kaydırma */
  const sc = $('#designBody'), top = sc.getBoundingClientRect().top, bottom = $('#nav').getBoundingClientRect().top, zone = 70;
  if (y < top + zone) sc.scrollTop -= Math.ceil(Math.min(1, (top + zone - y) / zone) * 12);
  else if (y > bottom - zone) sc.scrollTop += Math.ceil(Math.min(1, (y - bottom + zone) / zone) * 12);
}
function endDesignDrag(drop) {
  const d = drag; drag = null; window.dragActive = false;
  clearInterval(d.loop);
  const sc = $('#designBody');
  sc.style.overflowY = ''; sc.style.touchAction = '';
  const box = d.ph.closest('.dayBox');
  if (drop && box && d.y <= $('#nav').getBoundingClientRect().top) {
    let index = 0;
    for (let el = d.ph.previousElementSibling; el; el = el.previousElementSibling) if (el.matches('.exrow:not(.dragging)')) index++;
    moveExercise(d.id, box.dataset.day, index);
    openDays.add(box.dataset.day);
  }
  d.ghost.remove(); d.ph.remove();
  const top = sc.scrollTop;
  renderDesign(); renderTrain();
  sc.scrollTop = top;
  if (drop) document.querySelector(`#designBody .exrow[data-id="${d.id}"]`)?.classList.add('pop-soft');
}

/* ---------- Oluştur sayfasında gün sürükleme ----------
   Gün başlığı basılı tutulup başka bir günün üstüne bırakılırsa iki gün yer değiştirir;
   hareketler, antrenman adı ve kayıtlar kendi günüyle birlikte gider. */
function designAutoScroll(y) {
  const sc = $('#designBody'), top = sc.getBoundingClientRect().top, bottom = $('#nav').getBoundingClientRect().top, zone = 70;
  if (y < top + zone) sc.scrollTop -= Math.ceil(Math.min(1, (top + zone - y) / zone) * 12);
  else if (y > bottom - zone) sc.scrollTop += Math.ceil(Math.min(1, (y - bottom + zone) / zone) * 12);
}
function startDayDrag(box, x, y) {
  if (!box || !box.isConnected) return;
  const head = box.querySelector('.dayHead'), r = head.getBoundingClientRect();
  const ghost = head.cloneNode(true);
  ghost.classList.add('drag-ghost', 'dayGhost');
  ghost.style.width = r.width + 'px';
  document.body.appendChild(ghost);
  box.classList.add('lifted');
  const sc = $('#designBody');
  sc.style.overflowY = 'hidden'; sc.style.touchAction = 'none';
  drag = {dayDrag: true, id: box.dataset.day, box, ghost, x, y, ox: x - r.left, oy: y - r.top, target: null};
  window.dragActive = true;
  try { if (navigator.vibrate) navigator.vibrate(35); } catch (e) {}
  drag.loop = setInterval(updateDrag, 40);
  updateDrag();
}
function updateDayDrag() {
  const {x, y, ghost, box} = drag;
  ghost.style.left = (x - drag.ox) + 'px'; ghost.style.top = (y - drag.oy) + 'px';
  const boxes = [...document.querySelectorAll('#designBody .dayBox')];
  const over = boxes.find(b => { const r = b.getBoundingClientRect(); return b !== box && y >= r.top && y <= r.bottom; }) || null;
  drag.target = over;
  boxes.forEach(b => b.classList.toggle('swapTarget', b === over));
  designAutoScroll(y);
}
function endDayDrag(drop) {
  const d = drag; drag = null; window.dragActive = false;
  clearInterval(d.loop);
  const sc = $('#designBody');
  sc.style.overflowY = ''; sc.style.touchAction = '';
  d.ghost.remove();
  document.querySelectorAll('#designBody .dayBox').forEach(b => b.classList.remove('lifted', 'swapTarget'));
  if (!drop || !d.target) return;
  const a = findDay(d.id), b = findDay(d.target.dataset.day), p = progOfDay(d.id);
  if (!a || !b || a === b) return;
  const wa = a.weekday, wb = b.weekday;
  a.weekday = wb; b.weekday = wa;
  p.days.sort((x, y) => x.weekday - y.weekday);
  save();
  const top = sc.scrollTop;
  renderDesign(); renderTrain();
  sc.scrollTop = top;
  [a, b].forEach(x => document.querySelector(`#designBody .dayBox[data-day="${x.id}"]`)?.classList.add('pop-soft'));
  toast(`${WEEKDAYS[wa]} ve ${WEEKDAYS[wb]} yer değiştirdi`);
}

/* Android geri tuşu */
window.handleBack = () => {
  if (!$('#modal').hidden) { closeModal(); return true; }
  if (page === 1 && editId) { editId = null; renderDesign(); return true; }
  if (page !== 0) { showPage(0); return true; }
  return false;
};
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
/* Odaklanan alan sayfayı yana kaydırmasın */
$('#app').addEventListener('scroll', () => $('#app').scrollLeft = 0);

flushDrafts();
dayIdx = startDay();
refresh.date = today();
applyTheme();
renderAll();
showPage(0, false);
setInterval(refresh, 15000);
