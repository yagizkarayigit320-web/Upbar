'use strict';
/* ---------- Google hesabıyla bulut yedeği ----------
   Giriş yapılınca tüm veriler (programlar, kilolar, ayarlar) kullanıcının Google Drive'ındaki gizli uygulama
   klasörüne yazılır. Her değişiklikten birkaç saniye sonra ve uygulamadan çıkarken buluta yüklenir.
   Uygulama açılınca bulutta daha yeni veri varsa (ör. başka telefondan girilmiş) o alınır.
   Uygulama internetsiz tam çalışır: değişiklikler telefona yazılır, cloud.pending işaretlenir ve internet gelince yüklenir.
   Giriş bilgisi (e-posta, son eşitleme) programlarla birlikte değil, ayrı tutulur. */
const CLOUD_KEY = 'overout-google';   // eski ad bilerek korunuyor: değişirse kayıtlı giriş bilgisi kaybolur
let cloud = (() => { try { return JSON.parse(localStorage.getItem(CLOUD_KEY)) || {}; } catch (e) { return {}; } })();
let signinError = '';   // son giriş denemesinin hatası; profil başlığında kalıcı gösterilir
let cloudBusy = '', cloudTimer = 0, cloudDirty = false, cloudPulledAt = 0, cloudMode = '', cloudPending = null;
let cloudGuard = 0, cloudSent = 0;
const hasCloud = () => !!(native && native.cloudSave);
const online = () => navigator.onLine !== false;
const saveCloudInfo = () => { try { localStorage.setItem(CLOUD_KEY, JSON.stringify(cloud)); } catch (e) {} };
const G_ICON = '<svg viewBox="0 0 48 48" style="stroke:none"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.6 13.2l7.9 6.2C12.4 13.7 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.8c4.3-4 6.9-9.9 6.9-17.2z"/><path fill="#FBBC05" d="M10.5 28.6A14.5 14.5 0 0 1 9.5 24c0-1.6.3-3.2.8-4.6l-7.9-6.2A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.9-6.2z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.8c-2.1 1.4-4.8 2.3-8.5 2.3-6.3 0-11.6-4.2-13.5-9.9l-7.9 6.2C6.6 42.6 14.6 48 24 48z"/></svg>';

function cloudTime(t) {
  if (!t) return 'henüz yok';
  const d = new Date(t);
  return (iso(d) === today() ? 'bugün' : `${d.getDate()}.${pad(d.getMonth() + 1)}`) + ` ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
const PERSON = '<svg viewBox="0 0 24 24"><circle cx="12" cy="8.5" r="4"/><path d="M4 21c0-4.5 3.5-7 8-7s8 2.5 8 7"/></svg>';
/* Kişisel sayfasının en üstündeki profil başlığı: Google fotoğrafı + bağlı e-posta, ya da giriş butonu */
window.renderCloud = () => {
  const box = $('#profileHead');
  if (!box) return;
  const avatar = cloud.email && cloud.picture
    ? `<img src="${esc(cloud.picture)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">${PERSON}` : PERSON;
  let info;
  if (!hasCloud()) {
    info = `<b>Misafir</b><small>Google ile giriş yalnızca telefondaki uygulamada çalışır.</small>
      <button class="btn gbtn" disabled>${G_ICON}Google ile giriş yap</button>`;
  } else if (!cloud.email) {
    info = `<b>Misafir</b><small>${signinError ? `<span class="warn">⚠ ${esc(signinError)}</span>` : 'Giriş yaparsan programların ve kiloların Google hesabına kaydedilir; uygulamayı silsen bile geri gelir.'}</small>
      <button class="btn gbtn" data-a="gSignIn"${cloudBusy ? ' disabled' : ''}>${G_ICON}${cloudBusy === 'signin' ? 'Giriş yapılıyor…' : 'Google ile giriş yap'}</button>`;
  } else {
    const status = cloudBusy ? 'Eşitleniyor…' : cloud.needSignIn ? '<span class="warn">⚠ Google tekrar giriş istiyor. Verilerin telefonda güvende.</span>'
      : !online() ? (cloud.pending ? 'İnternet yok · bağlanınca kaydedilecek' : 'İnternet yok · veriler telefonda') : cloud.error ? `<span class="warn">⚠ ${esc(cloud.error)}</span>` : 'Kaydedildi · ' + cloudTime(cloud.last);
    info = `<b class="mail">${esc(cloud.email)}</b><small>${status}</small>
      <div class="pbtns"><button class="pill" data-a="${cloud.needSignIn ? 'gSignIn' : 'gSync'}"${cloudBusy ? ' disabled' : ''}>${cloud.needSignIn ? 'Tekrar giriş yap' : 'Şimdi eşitle'}</button><button class="pill" data-a="gSignOut">Çıkış yap</button></div>`;
  }
  box.innerHTML = `<div class="avatar${cloud.email ? ' on' : ''}">${avatar}</div><div class="pinfo">${info}</div>`;
};
/* Google'dan 90 sn yanıt gelmezse "Eşitleniyor…" durumunda takılı kalınmaz; sonra tekrar denenir */
const setBusy = v => {
  cloudBusy = v;
  clearTimeout(cloudGuard);
  if (v === 'push' || v === 'pull') cloudGuard = setTimeout(() => { cloudBusy = ''; cloud.error = 'Yanıt alınamadı, tekrar denenecek'; saveCloudInfo(); window.renderCloud(); }, 90000);
  /* Google ekranından hiç yanıt gelmezse "Giriş yapılıyor…" durumunda takılı kalınmaz */
  if (v === 'signin') cloudGuard = setTimeout(() => { cloudBusy = ''; signinError = 'Google yanıt vermedi, tekrar dene'; window.renderCloud(); }, 180000);
  window.renderCloud();
};
const parse = raw => { try { return JSON.parse(raw); } catch (e) { return {ok: false, error: 'Beklenmeyen yanıt'}; } };
function cloudFail(r) {
  /* Hesap bağlı kalır; yalnızca tekrar giriş istenir. Bekleyen değişiklikler kaybolmaz. */
  if (r.needSignIn) { if (online()) cloud.needSignIn = true; }
  else cloud.error = /resolve host|timeout|timed out|connect|network|İnternet/i.test(r.error || '') ? 'Bağlantı kurulamadı, tekrar denenecek' : r.error || 'Bağlantı hatası';
  saveCloudInfo();
}
/* Meşgulken gelen değişiklikler, iş bitince yüklenir */
function cloudIdle() { if (cloudDirty && !cloudBusy) cloudPush(); }

/* ---------- Yükleme ---------- */
function cloudPush() {
  if (!cloud.email || !hasCloud()) return;
  clearTimeout(cloudTimer); cloudTimer = 0;
  cloud.pending = true; saveCloudInfo();
  if (!online() || cloud.needSignIn || cloudPending) { window.renderCloud(); return; }
  if (cloudBusy) { cloudDirty = true; return; }
  cloudDirty = false;
  cloudSent = S.updatedAt || 0;
  setBusy('push');
  native.cloudSave(JSON.stringify(S));
}
window.onCloudSave = raw => {
  const r = parse(raw);
  setBusy('');
  if (r.ok) { cloud.last = Date.now(); cloud.error = ''; if ((S.updatedAt || 0) === cloudSent) cloud.pending = false; saveCloudInfo(); } else cloudFail(r);
  window.renderCloud(); cloudIdle();
};
window.cloudChanged = () => {
  if (!cloud.email || !hasCloud()) return;
  cloud.pending = true; saveCloudInfo();
  clearTimeout(cloudTimer);
  cloudTimer = setTimeout(cloudPush, 4000);
};
window.onAppPause = () => { if (cloudTimer) cloudPush(); };

/* ---------- İndirme ---------- */
/* mode: 'auto' (açılış / geri dönüş / Şimdi eşitle) → hangisi yeniyse o kazanır; 'signin' → ikisi de doluysa sorulur */
function cloudPull(mode) {
  if (!cloud.email || !hasCloud() || cloudBusy || cloud.needSignIn) return;
  if (!online()) { window.renderCloud(); return; }
  if (cloudPending && !$('#modal').hidden) return;   // seçim penceresi açık
  cloudMode = mode; cloudPulledAt = Date.now();
  setBusy('pull');
  native.cloudLoad();
}
function applyCloud(c, msg) {
  /* Sürükleme sürerken veri değiştirilmez; sürükleme bitince tekrar denenir */
  if (window.dragActive) { setTimeout(() => applyCloud(c, msg), 500); return; }
  S = c; editId = null;
  persist(); applyTheme(); dayIdx = startDay(); renderAll();
  cloud.last = Date.now(); cloud.error = ''; cloud.pending = false; saveCloudInfo(); window.renderCloud();
  toast(msg);
}
window.onCloudLoad = raw => {
  const r = parse(raw);
  setBusy('');
  if (!r.ok) { cloudFail(r); window.renderCloud(); return; }
  cloud.error = '';
  if (r.data == null) { saveCloudInfo(); cloudPush(); return; }   // bulutta henüz yedek yok
  let c = null;
  try { c = migrate(JSON.parse(r.data)); } catch (e) {}
  if (!validState(c)) { cloud.error = 'Buluttaki yedek okunamadı'; saveCloudInfo(); window.renderCloud(); return; }
  const localEmpty = !S.programs.length && !Object.keys(S.history).length;
  const lt = S.updatedAt || 0, ct = c.updatedAt || 0;
  if (localEmpty) { cloudPending = null; applyCloud(c, 'Verilerin Google hesabından yüklendi'); }
  else if (ct === lt) { cloudPending = null; cloud.last = Date.now(); cloud.pending = false; saveCloudInfo(); window.renderCloud(); }
  else if (cloudMode === 'signin' || cloudPending) chooseModal(c);
  else if (ct > lt) applyCloud(c, 'Veriler Google hesabından güncellendi');
  else cloudPush();
  cloudIdle();
};
function summary(s) {
  const n = s.programs.length, kayit = Object.values(s.history).reduce((t, h) => t + Object.keys(h).length, 0);
  return `${n} program, ${kayit} kilo kaydı · son değişiklik ${s.updatedAt ? cloudTime(s.updatedAt) : 'bilinmiyor'}`;
}
function chooseModal(c) {
  cloudPending = c;
  openModal(`<h3>Hangi veriler kullanılsın?</h3>
    <p class="note">Hem bu telefonda hem Google hesabında kayıtlı veri var. Seçtiğin taraf diğerinin yerine geçer.</p>
    <button class="choice" data-a="gUseCloud">${G_ICON}<div><b>Google hesabındakini kullan</b><small>${esc(summary(c))}</small></div></button>
    <button class="choice" data-a="gUseLocal"><svg viewBox="0 0 24 24"><rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/></svg><div><b>Bu telefondakini kullan</b><small>${esc(summary(S))}</small></div></button>
    <button class="btn" data-a="gCancel">Vazgeç ve çıkış yap</button>`);
}

/* ---------- Butonlar ---------- */
window.onGoogle = raw => {
  const r = parse(raw);
  setBusy('');
  if (!r.ok) { signinError = r.error || 'Giriş başarısız'; toast(signinError); window.renderCloud(); return; }
  signinError = '';
  const u = r.user || {};
  const same = !!cloud.email && cloud.email === u.email;   // aynı hesapla tekrar giriş: yeni olan taraf kazanır
  cloud = {email: u.email || 'Google hesabı', picture: u.picture || '', last: same ? cloud.last : 0, error: '', pending: same && cloud.pending};
  saveCloudInfo(); window.renderCloud();
  toast('Giriş yapıldı');
  cloudPull(same ? 'auto' : 'signin');
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]');
  if (!b) return;
  const a = b.dataset.a;
  if (a === 'gSignIn' && hasCloud() && !cloudBusy) {
    if (!online()) { toast('Giriş için internet gerekiyor'); return; }
    setBusy('signin'); native.googleSignIn();
  }
  else if (a === 'gSync') { if (!online()) toast('İnternet yok; bağlanınca kendiliğinden kaydedilecek'); else cloudPull('auto'); }
  else if (a === 'gSignOut') ask('Çıkış yap', 'Veriler bu telefonda kalır ama artık Google hesabına kaydedilmez.', 'Çıkış yap', () => { clearTimeout(cloudTimer); cloudTimer = 0; cloudPending = null; cloud = {}; saveCloudInfo(); window.renderCloud(); });
  else if (a === 'gUseCloud' && cloudPending) { const c = cloudPending; cloudPending = null; closeModal(); applyCloud(c, 'Google hesabındaki veriler yüklendi'); }
  else if (a === 'gUseLocal') { cloudPending = null; closeModal(); cloudPush(); toast('Bu telefondaki veriler Google hesabına yükleniyor'); }
  else if (a === 'gCancel') { cloudPending = null; closeModal(); cloud = {}; saveCloudInfo(); window.renderCloud(); }
});

/* Açılışta ve uygulamaya geri dönünce (en fazla dakikada bir) buluttaki yeni veri kontrol edilir */
const resumeBefore = window.onAppResume;
window.onAppResume = () => {
  if (resumeBefore) resumeBefore();
  if (Date.now() - cloudPulledAt > 60000) cloudPull('auto');
};
/* İnternet gelince hemen, ayrıca bekleyen değişiklik varken dakikada bir tekrar denenir */
window.addEventListener('online', () => { window.renderCloud(); cloudPull('auto'); });
window.addEventListener('offline', () => window.renderCloud());
setInterval(() => { if (cloud.pending && !document.hidden && !cloudTimer) cloudPull('auto'); }, 60000);
setTimeout(() => cloudPull('auto'), 800);
