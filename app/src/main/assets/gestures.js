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

document.addEventListener('touchstart', e => {
  if (drag || e.touches.length > 1 || !$('#modal').hidden) return;
  swallowClick = false;
  const t = e.touches[0], target = e.target;
  if (!target.closest('#pager')) return;
  const zone = target.closest('#dayView') ? 'day' : 'page';
  swipe = {x: t.clientX, y: t.clientY, time: Date.now(), zone, axis: null, dx: 0, timer: 0, target};
  const card = target.closest('.card');
  if (card && !target.closest('button:not(.rest)')) swipe.timer = setTimeout(() => startDrag(card, swipe.x, swipe.y), LONG_PRESS);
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
function onMove(e) {
  const t = e.touches[0];
  if (drag) { e.preventDefault(); drag.x = t.clientX; drag.y = t.clientY; updateDrag(); return; }
  if (!swipe) return;
  const dx = t.clientX - swipe.x, dy = t.clientY - swipe.y;
  if (!swipe.axis) {
    if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
    clearTimeout(swipe.timer);
    swipe.axis = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'x' : 'y';
  }
  if (swipe.axis !== 'x') return;
  e.preventDefault();
  swipe.dx = dx;
  const isDay = swipe.zone === 'day';
  const i = isDay ? dayIdx : page, last = isDay ? S.program.days.length - 1 : 2;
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
function onEnd(e) {
  detach(e.currentTarget);
  if (drag) { e.preventDefault(); swallowClick = true; endDrag(true); swipe = null; return; }
  if (!swipe) return;
  clearTimeout(swipe.timer);
  cancelAnimationFrame(swipe.frame);
  if (swipe.axis === 'x') {
    swallowClick = true;
    const fast = Math.abs(swipe.dx) > 30 && Date.now() - swipe.time < 280;
    const move = fast || Math.abs(swipe.dx) > innerWidth * .22 ? (swipe.dx < 0 ? 1 : -1) : 0;
    if (swipe.zone === 'day') showDay(dayIdx + move); else showPage(page + move);
  }
  swipe = null;
}
function onCancel(e) {
  detach(e.currentTarget);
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
  chips.innerHTML = S.program.days.map((d, i) => `<span data-i="${i}">${WEEKDAYS[d.weekday].slice(0, 3)}</span>`).join('');
  chips.hidden = false;
  document.body.appendChild(ghost);
  drag = {id: card.dataset.id, card, ghost, ph, x, y, ox: x - r.left, oy: y - r.top, startY: y, edgeSince: 0, overChip: -1, chipSince: 0};
  window.dragActive = true;
  if (navigator.vibrate) navigator.vibrate(35);
  drag.loop = setInterval(updateDrag, 40);
  updateDrag();
}
function updateDrag() {
  if (!drag) return;
  const {x, y, ghost, ph} = drag, now = Date.now(), n = S.program.days.length;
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
  const d = drag; drag = null; window.dragActive = false;
  clearInterval(d.loop);
  const inside = d.y <= $('#nav').getBoundingClientRect().top;
  if (drop && inside) {
    const day = S.program.days[dayIdx];
    let index = 0;
    if (d.overChip >= 0) index = day.ex.filter(e => e !== d.id).length;
    else for (let el = d.ph.previousElementSibling; el; el = el.previousElementSibling) if (el.matches('.card:not(.dragging)')) index++;
    const target = d.overChip >= 0 ? S.program.days[d.overChip] : day;
    if (d.overChip >= 0 && d.overChip !== dayIdx) { dayIdx = d.overChip; index = target.ex.length; }
    moveExercise(d.id, target.id, index);
  }
  d.ghost.remove(); d.ph.remove(); $('#chips').hidden = true;
  renderTrain(); renderDesign();
  if (drop && inside) $('#dayTrack').children[dayIdx]?.querySelector(`.card[data-id="${d.id}"]`)?.classList.add('pop-soft');
}

/* Android geri tuşu */
window.handleBack = () => {
  if (!$('#modal').hidden) { closeModal(); return true; }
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
