'use strict';
/* ---------- Yapıştırılan antrenman programını anlama ----------
   parseProgram(metin) → {name, days: [{weekday, title, ex: [...]}], skipped, warnings}
   İnternet veya yapay zekâ kullanmaz; kurallarla çalışır. Sırası:
   1) prep: yazıyı sadeleştirir (tire/çarpı/tırnak çeşitleri, emoji, HTML, markdown, tablo)
   2) headerOf: gün başlığı mı? (gün adı, "Gün 1", "Push" ...)
   3) extract: satırdan set, tekrar, dinlenme ve ismi çıkarır (sıra fark etmez)
   4) satırlar sırayla günlere dağıtılır */
const parseProgram = (() => {
  const DEF_REST = 90, DEF_SETS = 3, DEF_REPS = [8, 12], AMRAP_REPS = 10;

  /* ---------- Sadeleştirme ---------- */
  /* Uzunluğu değiştirmeden küçük harfe ve Türkçe karaktersiz hale çevirir */
  const fold = s => Array.from({length: s.length}, (_, i) => {
    const l = s[i].toLocaleLowerCase('tr').normalize('NFD')[0] || s[i];
    return l === 'ı' ? 'i' : l;
  }).join('');
  const WORD_NUM = {bir: 1, iki: 2, uc: 3, dort: 4, bes: 5, alti: 6, yedi: 7, sekiz: 8, dokuz: 9, on: 10, yirmi: 20, otuz: 30, kirk: 40, elli: 50, altmis: 60, yetmis: 70, seksen: 80, doksan: 90,
    one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, sixty: 60, ninety: 90};
  const NUM_WORDS = Object.keys(WORD_NUM).join('|');
  function prep(text) {
    let t = String(text).slice(0, 60000).normalize('NFKC');
    t = t.replace(/<br\s*\/?>|<\/(?:li|p|tr|div|h\d)>/gi, '\n').replace(/<\/t[dh]>/gi, ' | ').replace(/<\/?[a-z][^>]*>/gi, ' ').replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&');
    t = t.replace(/(\d)\uFE0F?\u20E3/g, '$1. ').replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF\uFE0F]/g, '').replace(/\p{Extended_Pictographic}|[\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}]/gu, m => /[✖✔]/.test(m) ? (m === '✖' ? 'x' : '•') : ' ');
    t = t.replace(/[×✕✗✘╳⨯хХ]/g, 'x').replace(/[‐‑‒–—―−﹣]/g, '-').replace(/[→⇒➜➔➤»›>]|=-?>/g, ' - ').replace(/[’‘´`′]/g, "'").replace(/''/g, '"').replace(/[“”„″]/g, '"');
    t = t.replace(/(\d)\s*\*\s*(?=\(?\d)/g, '$1x').replace(/[*#]+/g, ' ').replace(/__+/g, ' ').replace(/_/g, ' ').replace(/\[[ xX]?\]/g, ' ').replace(/\t+/g, ' | ').replace(/[ \u00A0]+/g, ' ');
    /* yaklaşık işareti */
    t = t.replace(/(^|[^\d\s])\s*[~≈]\s*(?=\d)/g, '$1 ');
    /* yazıyla sayılar: yalnızca set, tekrar, süre kelimesinin önünde */
    t = t.replace(/yarım\s*(?:dakika|dk)/gi, '30 sn').replace(/(\d+|bir|iki|üç)\s*buçuk\s*(?=dakika|dk)/gi, (m, n) => (WORD_NUM[fold(n)] || +n) + 0.5 + ' ');
    const unitAhead = '(?=\\s*(?:set|seri|tekrar|rep|saniye|sn|dakika|dk|sets|minutes?|seconds?)(?![\\p{L}]))';
    t = t.replace(new RegExp(`(?<![\\p{L}\\d])(on|yirmi|otuz|kırk|elli|altmış|yetmiş|seksen|doksan)\\s*(bir|iki|üç|dört|beş|altı|yedi|sekiz|dokuz)${unitAhead}`, 'giu'), (m, a, b) => WORD_NUM[fold(a)] + WORD_NUM[fold(b)]);
    t = t.replace(new RegExp(`(?<![\\p{L}\\d])(\\p{L}+)${unitAhead}`, 'giu'), (m, a) => WORD_NUM[fold(a)] || m);
    t = t.replace(new RegExp('(?<![\\p{L}\\d])(three|four|five|two)(?=\\s+sets)', 'giu'), m => WORD_NUM[m.toLowerCase()]);
    return t;
  }
  /* Baştaki madde işareti, numara, "A1)" gibi etiketler */
  function unbullet(line) {
    let s = line.trim(), bullet = false;
    for (let i = 0; i < 3; i++) {
      const n = s.replace(/^[•●▪◦►▶▸✓✔·○■□◆◇‣⁃+\-]+\s*(?=\S)/u, '').replace(/^\(?\d{1,2}\s*(?:[.)\]:]|-(?!\d))\s*(?=[\p{L}(])/u, '').replace(/^\(?[a-hA-H]\d{0,2}\s*[.)\]:]\s*(?=\S)/u, '').replace(/^\d[a-d]\s*[.)\]]\s*(?=\S)/iu, '');
      if (n === s) break;
      s = n.trim(); bullet = true;
    }
    return {s, bullet};
  }
  const trim = s => s.replace(/^[\s\-:|.,;\/\\=]+|[\s\-:|.,;\/\\=@]+$/g, '').trim();

  /* ---------- Gün başlıkları ---------- */
  const DAYS = {pazartesi: 1, sali: 2, carsamba: 3, persembe: 4, cuma: 5, cumartesi: 6, pazar: 7,
    monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6, sunday: 7,
    montag: 1, dienstag: 2, mittwoch: 3, donnerstag: 4, freitag: 5, samstag: 6, sonntag: 7,
    lunes: 1, martes: 2, miercoles: 3, jueves: 4, viernes: 5, sabado: 6, domingo: 7,
    lundi: 1, mardi: 2, mercredi: 3, jeudi: 4, vendredi: 5, samedi: 6, dimanche: 7};
  const SHORT = {pzt: 1, pts: 1, ptesi: 1, sal: 2, car: 3, crs: 3, cars: 3, per: 4, prs: 4, pers: 4, cum: 5, cmt: 6, cts: 6, ctesi: 6, paz: 7, pzr: 7,
    mon: 1, tue: 2, tues: 2, wed: 3, weds: 3, thu: 4, thur: 4, thurs: 4, fri: 5, sat: 6, sun: 7};
  const LONG_RE = new RegExp(`(?<![a-z])(${Object.keys(DAYS).sort((a, b) => b.length - a.length).join('|')})(?:s|lari|leri|si)?(?:\\s*gunu|\\s*gunleri)?(?![a-z])`, 'g');
  const SHORT_RE = new RegExp(`^\\(?(${Object.keys(SHORT).sort((a, b) => b.length - a.length).join('|')})\\.?(?=\\s*(?:[:\\-|/&,+)]|$|ve\\s|and\\s))`);
  const SHORT_NEXT = new RegExp(`^\\s*(?:[/&,+\\-]|ve|and)\\s*(${Object.keys(SHORT).sort((a, b) => b.length - a.length).join('|')})\\.?(?![a-z])`);
  const ORD = 'birinci|ikinci|ucuncu|dorduncu|besinci|altinci|yedinci|first|second|third|fourth|fifth|sixth|seventh|1st|2nd|3rd|4th|5th|6th|7th';
  const DAYNUM_RES = [
    new RegExp(`^(?:hafta|week)\\s*\\d+\\s*[-,:/|]?\\s*(?:gun|day)\\s*[-#:.]?\\s*\\d{1,2}(?!\\d)`),
    new RegExp(`^(?:gun|day|antrenman|workout|session|seans|idman|egzersiz gunu|training|tag|dia|jour)\\s*[-#:.]?\\s*(?:no\\.?\\s*)?(?:\\d{1,2}|[a-h]|${NUM_WORDS})(?=\\s*(?:[:\\-|(/.,)]|$|\\s[a-z]))(?!\\s*x\\s*\\d)`),
    new RegExp(`^\\d{1,2}\\s*[.)]\\s*(?:gun|antrenman|idman|seans|day|workout)(?![a-z])(?:\\s*\\d{1,2}(?!\\d|\\s*x))?`),
    new RegExp(`^\\d{1,2}\\s*(?:gun|day)\\s*(?=[:\\-|(]|$)`),
    new RegExp(`^(?:${ORD})\\s*(?:gun|antrenman|idman|day|workout)(?![a-z])`),
    new RegExp(`^[dg]\\s?\\d(?=\\s*[:\\-|.)])`),
    new RegExp(`^[a-h]\\s+(?:gunu|gun|antrenmani|day)(?![a-z])`)
  ];
  const SPLIT_WORD = 'push|pull|legs?|upper|lower|full ?body|fullbody|tum vucut|butun vucut|bacak|gogus|sirt|omuz|kol|kollar|karin|itis|itme|cekis|cekme|ust vucut|alt vucut|ust|alt|chest|back|shoulders?|arms?|core|abs|biceps?|triceps?|on kol|arka kol|kalca|kanat|glutes?|quads?|hamstrings?|calves|torso|anterior|posterior|brust|rucken|beine|schultern|arme|kardiyo|cardio|kuvvet|strength|hipertrofi|hypertrophy|hacim|volume|power|guc';
  const SPLIT_RE = new RegExp(`^(?:${SPLIT_WORD})(?:\\s*(?:[-+&/,()]|ve|and|y|und)?\\s*(?:${SPLIT_WORD}|day|gunu?|body|[a-d]|\\d|i{1,3}|vucut|workout|antrenmani?|idmani?|bolgesi|workouts?))*\\s*\\)?$`);
  const OFF_RE = /^(?:(?:tam |full |complete |aktif |active )?(?:off|rest|dinlenme|tatil|bos|istirahat|izin|mola|recovery|toparlanma|ruhetag|descanso|repos)(?: ?(?:day|gunu?|tag))?)(?:\s*[\/(,-].*)?$/;
  const WEEK_RE = /^(?:hafta|week|woche|semana)\s*[-#:.]?\s*(\d{1,2})(?!\d)|^(\d{1,2})\s*\.?\s*(?:hafta|week)(?![a-z])/;
  const SECTION_RE = /^(?:isinma|warm ?-?up|soguma|cool ?-?down|ana (?:hareketler|bolum|antrenman)|main (?:lifts?|work(?:out)?)|super ?-?set\s*\w?|superset|tri-?set|giant ?set|drop ?set|yardimci(?: hareketler)?|accessor(?:y|ies)(?: work)?|finisher|bitiris|esneme|stretching|mobilite|mobility|compound|izolasyon|isolation|bilesik|egzersizler|hareketler|exercises?|notlar?|notes?|program|antrenman programi|block \w|blok \w|circuit|devre)\s*\d*\s*[:\-]?$/;
  /* Not satırları ve not bölümü başlıkları: hareket sanılmaz */
  const NOTE_RE = /^(?:not(?:lar)?|notes?|onemli|ipucu|ipuclari|uyari|dikkat|haftada|haftalik|gunde|gunluk|her (?:hafta|gun|ay)|gece|protein|su|beslenme|kalori|uyku|isinma|warm ?-?up|soguma|cool ?-?down|kardiyo|cardio|amac|hedef|sure|toplam|tips?|important)(?![a-z])/;
  const NOTES_HEAD = /^(?:(?:genel |onemli |ek )?(?:not(?:lar)?|notes?|ipuclari|ipucu|oneriler|tavsiyeler|uyarilar|aciklamalar?|kurallar|hatirlatmalar?|tips?|beslenme(?: onerileri)?|progression|ilerleme(?: kurali)?|progressive overload)(?: ve [a-z ]+)?)\s*:?$/;
  const DATE_RE = /\b\d{1,2}[.\/]\d{1,2}(?:[.\/]\d{2,4})?\b/g;

  /* Gün başlığıysa {weekdays, title, tail, off}; tail: aynı satırda başlıktan sonra gelen hareketler */
  function headerOf(raw) {
    const line = raw.replace(/^[\s•●▪◦►▶▸·○■□◆◇=\-|]+/, '').trim();
    let f = fold(line), weekdays = [], from = -1, to = -1, m;
    LONG_RE.lastIndex = 0;
    while ((m = LONG_RE.exec(f))) {
      if (from < 0) { from = m.index; to = m.index + m[0].length; weekdays.push(DAYS[m[1]]); }
      else if (/^\s*(?:[-&,+/]|ve|and|ile|y|und|et)?\s*$/.test(f.slice(to, m.index))) { to = m.index + m[0].length; weekdays.push(DAYS[m[1]]); }
      else break;
    }
    /* Gün adı satırın ortasındaysa yalnızca kısa satırlarda veya hareket içermeyen satırlarda başlık sayılır */
    if (from > 25 && hasSetRep(line.slice(0, from))) { weekdays = []; from = -1; }
    if (!weekdays.length && (m = SHORT_RE.exec(f))) {
      from = m.index; to = m.index + m[0].length; weekdays.push(SHORT[m[1]]);
      let n;
      while ((n = SHORT_NEXT.exec(f.slice(to)))) { weekdays.push(SHORT[n[1]]); to += n[0].length; }
    }
    let num = false;
    if (!weekdays.length) {
      for (const re of DAYNUM_RES) { m = re.exec(f); if (m) { from = m.index; to = m.index + m[0].length; num = true; break; } }
      if (!num) return null;
      if (/^[^:]{0,40}\b(?:haftalik|week program)\b/.test(f)) return null;
    }
    let before = line.slice(0, from), after = line.slice(to), tail = '';
    /* "Pazartesi (Push): Bench 3x8, Row 3x10" */
    if (hasSetRep(after)) {
      const c = after.indexOf(':');
      if (c >= 0 && !hasSetRep(after.slice(0, c)) && !/\d\s*$/.test(after.slice(0, c))) { tail = after.slice(c + 1); after = after.slice(0, c); }
      else { tail = after; after = ''; }
    }
    if (weekdays.length) {
      /* "Gün 1 - Pazartesi - Push": numara kısmı başlıktan atılır */
      const strip = x => { let g = fold(trim(x.replace(/[()]/g, ' ')).trim()), y = trim(x.replace(/[()]/g, ' ')); for (const re of DAYNUM_RES) { const k = re.exec(g); if (k) { y = trim(y.slice(k[0].length)); break; } } return y; };
      if (DAYNUM_RES.some(re => re.test(fold(trim(before.replace(/[()]/g, ' ')))))) before = strip(before);
      if (DAYNUM_RES.some(re => re.test(fold(trim(after.replace(/[()]/g, ' ')))))) after = strip(after);
    }
    const outer = /^\s*\(([^()]*)\)\s*$/.exec(after);
    if (outer) after = outer[1];
    let title = trim((trim(before) + ' ' + trim(after)).replace(DATE_RE, ' ').replace(/\(\s*\)|\[\s*\]/g, ' ').replace(/\s+/g, ' '));
    title = title.replace(/^\(([^()]*)\)$/, '$1').replace(/^[)\]]+\s*/, '').replace(/^\((?=[^)]*$)/, '');
    title = trim(title);
    return {weekdays, title: title.slice(0, 40), tail: trim(tail), off: !tail && OFF_RE.test(fold(title)), num};
  }

  /* ---------- Süre ---------- */
  const US = '(?:saniye|sn\\.?|san\\.|sec(?:ond)?s?\\.?|s|")', UM = "(?:dakika|dk\\.?|min(?:ute)?s?\\.?|mins|m|d|')";
  const N = '\\d{1,3}(?:[.,]\\d)?', SEP = '\\s*(?:-|~|/|ila|ile|to|veya|or)\\s*', END = '(?![\\p{L}\\d])';
  const DUR = `(?:(?<mm>\\d{1,2})\\s*(?:dakika|dk\\.?|min(?:ute)?s?\\.?|m)\\s*(?:ve\\s+|and\\s+)?(?<ss>\\d{1,2})\\s*${US}${END}|(?<qm>\\d{1,2})'\\s?(?<qs>\\d{2})(?:"|${END})|(?<cm>\\d{1,2}):(?<cs>\\d{2})(?!\\d)(?:\\s*(?:dakika|dk|min)\\.?)?|(?<a1>${N})\\s*(?<u1>${US}|${UM})${SEP}(?<a2>${N})\\s*(?<u2>${US}|${UM})${END}|(?<a>${N})(?:(?:-|/|~|\\s*(?:ila|ile|to|veya|or)\\s*)(?<b>${N})|\\s+-\\s+(?<b2>(?:[1-9]|10)(?:[.,]\\d)?(?!\\d))|(?<=(?<!\\d)(?:[3-9]\\d|\\d{3}))\\s+-\\s+(?<b3>\\d{2,3}))?\\s*-?\\s*(?<u>${US}|${UM})${END})`;
  const isMin = u => new RegExp(`^${UM}$`, 'i').test(u);
  function durOf(g) {
    const n = x => Number(x.replace(',', '.'));
    let a, b;
    if (g.mm) a = b = +g.mm * 60 + +g.ss;
    else if (g.qm) a = b = +g.qm * 60 + +g.qs;
    else if (g.cm) a = b = +g.cm * 60 + +g.cs;
    else if (g.a1) { a = n(g.a1) * (isMin(g.u1) ? 60 : 1); b = n(g.a2) * (isMin(g.u2) ? 60 : 1); }
    else { const k = isMin(g.u) ? 60 : 1; a = n(g.a) * k; const y = g.b || g.b2 || g.b3; b = y ? n(y) * k : a; }
    a = Math.round(a); b = Math.round(b);
    if (b < a) [a, b] = [b, a];
    return a > 0 && b <= 1200 ? [a, b] : null;
  }
  const KW = '(?:setler?\\s*aras[ıi](?!\\s*(?:dinlen|mola|ara\\b))|(?:setler?\\s*aras[ıi]\\s*)?(?:dinlenme(?:\\s*s[üu]resi|\\s*aral[ıi][ğg][ıi])?|dinlen|istirahat|mola|ara(?:\\s*ver)?|rest(?:\\s*time|\\s*period)?|pause|pausa|descanso|repos|bekle(?:me)?|dnl\\.?|rst\\.?|rp)(?:\\s*s[üu]resi)?)';
  const RE_KW_DUR = new RegExp(`(?<![\\p{L}])${KW}\\s*[:=\\-]?\\s*\\(?\\s*(?:yakla[şs][ıi]k\\s*)?${DUR}`, 'iu');
  const RE_KW_NUM = new RegExp(`(?<![\\p{L}])${KW}\\s*[:=\\-]?\\s*\\(?\\s*(?<n1>${N})(?:${SEP}(?<n2>${N}))?(?![\\p{L}\\d:])`, 'iu');
  const RE_DUR_KW = new RegExp(`(?<![\\d.,])(?<!\\d[-/])(?<!x\\s{0,2})${DUR}\\s*(?:setler?\\s*aras[ıi]\\s*)?(?:aras[ıi]\\s*)?(?:(?:'?l[ıiuü]k\\s*)?${KW}|between(?:\\s*sets)?|aras[ıi])(?![\\p{L}])`, 'iu');
  const RE_R = new RegExp(`(?<![\\p{L}])r\\s*[:=]?\\s*${DUR}`, 'iu');
  const RE_DUR = new RegExp(`(?<![\\d.,:])(?<!x\\s{0,2})${DUR}`, 'iu');

  /* ---------- Set ve tekrar ---------- */
  const REPW = "(?:tekrar\\p{L}*|tkr\\.?|tk\\.?|reps?\\.?|repetitions?|repeticiones|wdh\\.?|wiederholungen|kez|kere|defa|adet|t|r)";
  const SETW = '(?:set(?!ler?\\s*aras)\\p{L}*|seri\\p{L}*|series?|s[äa]tze?)';
  const ISO = /plank|hold|wall ?sit|dead ?hang|hang|l-?sit|hollow|bekle|asil|izometrik|isometric|superman|vacuum|carry|walk/;
  const RE_TIME_NEXT = new RegExp(`^\\s*-?\\s*(${US}|dakika|dk\\.?|min(?:ute)?s?\\.?)${END}`, 'iu');
  const RE_REPW_NEXT = new RegExp(`^\\s*\\)?\\s*${REPW}(?![\\p{L}])`, 'iu');
  /* t, tekrar sayısının yazdığı yerden başlar */
  function parseReps(t) {
    const p = /^\s*\(?\s*/.exec(t)[0].length;
    let s = t.slice(p), m, r, used;
    const amrap = /^(?:amrap|max(?:imum)?|maks\p{L}*|failure|fail|t[üu]keni[şs]\p{L}*|bitene kadar)(?![\p{L}])/iu.exec(s);
    if (amrap) return {min: AMRAP_REPS, max: AMRAP_REPS, unit: 'tekrar', len: p + amrap[0].length, amrap: true};
    m = /^\d{1,3}(?:\s*[-\/,]\s*\d{1,3}){2,}(?![\d:.])/.exec(s);
    if (m) {
      let ns = m[0].split(/[-\/,]/).map(x => +x.trim()), len = m[0].length;
      const timed = RE_TIME_NEXT.test(s.slice(len));
      if (timed && ns[0] < 20) { len = m[0].replace(/\s*[-\/,]\s*\d{1,3}$/, '').length; ns = ns.slice(0, -1); }
      if (ns.every(x => x > 0)) { r = {min: Math.min(...ns), max: Math.max(...ns), count: ns.length}; used = len; }
    }
    if (!r) {
      m = /^(\d{1,3})(\s*)(-|~|\/|ila|ile|to|veya|or)(\s*)(\d{1,3})(?![\d:]|[.,]\d)/iu.exec(s);
      if (m) {
        const a = +m[1], b = +m[5], timed = RE_TIME_NEXT.test(s.slice(m[0].length)), spaced = m[2] && m[4] && m[3].length === 1;
        const notRange = (timed && a < 20 && (b >= 30 || spaced)) || (!timed && a < 30 && b > 100) || (m[3] === '/' && a < 30 && b >= 45) || (timed && a < 20 && /^\s*-?\s*(?:dakika|dk|min)/i.test(s.slice(m[0].length)));
        if (!notRange) { r = {min: Math.min(a, b), max: Math.max(a, b)}; used = m[0].length; }
      }
      if (!r) { m = /^(\d{1,3})\+?(?![\d])/.exec(s); if (!m || +m[1] < 1) return null; r = {min: +m[1], max: +m[1]}; used = m[0].length; }
    }
    if (!(r.min >= 1)) return null;
    r.unit = 'tekrar';
    const tail = s.slice(used), tm = RE_TIME_NEXT.exec(tail), rw = RE_REPW_NEXT.exec(tail);
    if (tm && !/^\s*-\s+/.test(tail)) {
      if (/^(?:dakika|dk|min)/i.test(tm[1])) { r.min *= 60; r.max *= 60; }
      r.unit = 'sn'; used += tm[0].length;
    } else if (rw) used += rw[0].length;
    const close = /^\s*\)/.exec(s.slice(used));
    if (close && t.slice(0, p).includes('(')) used += close[0].length;
    if (r.max > 1200) return null;
    r.len = p + used;
    return r;
  }
  const R_SETS_X = new RegExp(`(?<![\\d.,:/]|\\d\\s?-\\s?)(\\d{1,2})(?:\\s*-\\s*(\\d{1,2}))?\\s*(?:${SETW}|${REPW})?\\s*(?:x|by|of|adet)\\s*(?=\\(?\\s*(?:\\d|amrap|max|maks|fail|t[üu]ken))`, 'iu');
  const R_REPS_SETS = new RegExp(`(?<![\\d.,:])(\\d{1,3})(?:${SEP}(\\d{1,3}))?\\s*(?:'?(?:er|ar)\\s*)?${REPW}\\s*(?:'?(?:dan|den|lik)\\s*)?[\\s,x\\-/|.(]*(\\d{1,2})\\s*${SETW}`, 'iu');
  const R_SETS_WORD = new RegExp(`(?<![\\d.,:])(\\d{1,2})(?:\\s*-\\s*(\\d{1,2}))?\\s*'?(?:er|ar|er\\s)?\\s*${SETW}(?![\\p{L}])([\\s:,.\\-|/(@]*(?:(?:her(?:\\s*(?:set|biri))?|each|halinde|toplam|de|te|of)\\s*)?)(?=\\d|amrap|max|maks|fail|t[üu]ken)`, 'iu');
  const R_SETS_LABEL = new RegExp(`(?<![\\p{L}])(?:set(?:s|ler)?(?:\\s*say[ıi]s[ıi])?|seri)\\s*[:=]?\\s*(\\d{1,2})(?:\\s*-\\s*(\\d{1,2}))?(?![\\d:]|\\s*(?:sn|saniye|dk|dakika|sec|min))`, 'iu');
  const R_SETS_ONLY = new RegExp(`(?<![\\d.,:])(\\d{1,2})(?:\\s*-\\s*(\\d{1,2}))?\\s*${SETW}(?![\\p{L}])`, 'iu');
  const R_REPS_LABEL = new RegExp(`(?<![\\p{L}])(?:tekrar(?:\\s*say[ıi]s[ıi])?|reps?|repetitions?|tk|s[üu]re|time)\\s*[:=]?\\s*(?=\\(?\\d|amrap|max|maks)`, 'iu');
  const R_REPS_ONLY = new RegExp(`(?<![\\d.,:])(?=\\d{1,3}(?:${SEP}\\d{1,3})?\\s*${REPW}(?![\\p{L}\\d]))`, 'iu');
  const R_PYRAMID = /(?<![\d:.,])(?<!tempo\s)(\d{1,3}(?:\s*[-\/,]\s*\d{1,3}){2,})(?![\d:])/iu;
  const R_SLASH = /(?<=[\p{L}):]\s*[:\-]?\s*)(?<![\d])([2-9])\s*\/\s*(?=\d)/iu;
  const hasSetRep = s => R_SETS_X.test(s) || R_REPS_SETS.test(s) || R_SETS_WORD.test(s);
  const okSets = n => n >= 1 && n <= 20;

  /* Satırdan set/tekrar/dinlenme/isim çıkarır. Bulunan parçalar § ile değiştirilir; kalan yazı isimdir. */
  function extract(line) {
    let s = ' ' + line + ' ';
    const o = {sets: 0, min: 0, max: 0, unit: 'tekrar', rest: null, amrap: false, loose: false};
    o.optional = /isteğe bağlı|istege bagli|opsiyonel|optional|iste[ğg]e g[öo]re/i.test(s);
    s = s.replace(/\(?\s*(?:isteğe bağlı|istege bagli|opsiyonel|optional)\s*\)?/gi, ' ');
    const cut = (i, n) => { s = s.slice(0, i) + ' § ' + s.slice(i + n); };
    /* ağırlık, tempo, RPE/RIR, yüzde: programa girmez */
    s = s.replace(/\(?\s*tempo\s*[:=]?\s*[\dxX](?:\s*[-\/.]?\s*[\dxX]){2,3}\s*\)?/gi, ' § ').replace(/(?<!\d)\(?\d-\d-\d-\d\)?(?!\d|\s*tekrar)/g, m => /0|1/.test(m) ? ' § ' : m);
    s = s.replace(/\(?\s*@?\s*\b(?:rpe|rir)\s*[:=@]?\s*\d{1,2}(?:[.,]\d)?(?:\s*-\s*\d{1,2}(?:[.,]\d)?)?\s*\)?/gi, ' § ').replace(/\d(?:\s*-\s*\d)?\s*(?:rir|rpe)\b/gi, ' § ');
    s = s.replace(/@?\s*%\s*\d{1,3}(?:\s*-\s*%?\s*\d{1,3})?|@?\s*\d{1,3}(?:\s*-\s*\d{1,3})?\s?%(?!\s?\d)(?:\s*(?:1?rm))?/gi, ' § ');
    s = s.replace(/(?:(?<=\d)\s*x|@|\bile\b)?\s*(?<![\d.,])\d{1,3}(?:[.,]\d{1,2})?(?:\s*-\s*\d{1,3}(?:[.,]\d)?)?\s*(?:kg|kilo|lbs?|pound)s?(?![\p{L}])\.?/giu, ' § ');
    s = s.replace(/@\s*\d{1,2}(?:[.,]\d)?(?=\s*(?:§|$|[,;)(]))/g, ' § ');
    s = s.replace(/\(?\s*(?<!\p{L})(?:her (?:bir )?(?:kol|bacak|taraf|yan)(?: için)?|(?:kol|bacak|taraf) ba[şs][ıi]na|tek(?:er)? taraf|each (?:side|leg|arm)|per (?:side|leg|arm)|e\/s|ea\.?)(?!\p{L})\s*\)?/giu, ' § ');
    /* dinlenme: önce "dinlenme" kelimesiyle yazılanlar */
    for (const re of [RE_KW_DUR, RE_KW_NUM, RE_DUR_KW, RE_R]) {
      const m = re.exec(s);
      if (!m) continue;
      const g = m.groups;
      if (g.n1) {
        let a = Number(g.n1.replace(',', '.')), b = g.n2 ? Number(g.n2.replace(',', '.')) : a;
        if (b <= 6) { a *= 60; b *= 60; }
        if (a >= 5 && b <= 1200) o.rest = [Math.min(a, b), Math.max(a, b)];
      } else o.rest = durOf(g);
      cut(m.index, m[0].length);
      break;
    }
    const set = (sets, r) => { o.sets = sets; o.min = r.min; o.max = r.max; o.unit = r.unit; o.amrap = !!r.amrap; };
    let m, r;
    if ((m = R_REPS_SETS.exec(s))) {
      const a = +m[1], b = m[2] ? +m[2] : a;
      if (okSets(+m[3]) && a >= 1) { set(+m[3], {min: Math.min(a, b), max: Math.max(a, b), unit: 'tekrar'}); cut(m.index, m[0].length); }
    }
    if (!o.sets && (m = R_SETS_X.exec(s)) && (r = parseReps(s.slice(m.index + m[0].length)))) {
      const a = +m[1], b = m[2] ? +m[2] : a, hi = Math.max(a, b), end = m.index + m[0].length + r.len;
      const setAfter = new RegExp(`^\\s*${SETW}`, 'iu').exec(s.slice(end));
      /* "8-10 x 3 set", "12x4": önce tekrar yazılmış */
      if ((setAfter || (hi > 6 && a !== b && r.max <= 6) || (a >= 11 && r.max <= 6)) && r.unit === 'tekrar' && okSets(r.max)) {
        set(r.max, {min: Math.min(a, b), max: hi, unit: 'tekrar'});
        cut(m.index, end - m.index + (setAfter ? setAfter[0].length : 0));
      } else if (okSets(hi)) { set(hi, r); cut(m.index, end - m.index); }
    }
    if (!o.sets && (m = R_SETS_WORD.exec(s)) && (r = parseReps(s.slice(m.index + m[0].length)))) {
      const sets = Math.max(+m[1], m[2] ? +m[2] : 0), restLike = r.unit === 'sn' && /[(,\-|\/]/.test(m[3]) && !ISO.test(fold(s));
      const followedBySet = r.unit === 'tekrar' && new RegExp(`^\\s*${SETW}`, 'iu').test(s.slice(m.index + m[0].length + r.len));
      if (okSets(sets) && !restLike && !followedBySet) { set(sets, r); cut(m.index, m[0].length + r.len); }
    }
    if (!o.sets) {
      if ((m = R_PYRAMID.exec(s)) && (r = parseReps(s.slice(m.index))) && r.count >= 3 && !R_SETS_ONLY.test(s)) { set(r.count, r); cut(m.index, r.len); }
      else {
        if ((m = R_SETS_LABEL.exec(s)) || (m = R_SETS_ONLY.exec(s))) { const n = Math.max(+m[1], m[2] ? +m[2] : 0); if (okSets(n)) { o.sets = n; cut(m.index, m[0].length); } }
        if ((m = R_REPS_LABEL.exec(s)) && (r = parseReps(s.slice(m.index + m[0].length)))) { o.min = r.min; o.max = r.max; o.unit = r.unit; o.amrap = !!r.amrap; cut(m.index, m[0].length + r.len); }
        else if ((m = R_REPS_ONLY.exec(s)) && (r = parseReps(s.slice(m.index)))) { o.min = r.min; o.max = r.max; o.unit = r.unit; cut(m.index, r.len); }
        else if (o.sets && (m = R_PYRAMID.exec(s)) && (r = parseReps(s.slice(m.index)))) { o.min = r.min; o.max = r.max; o.unit = r.unit; cut(m.index, r.len); }
      }
    }
    if (!o.sets && !o.min && (m = R_SLASH.exec(s)) && (r = parseReps(s.slice(m.index + m[0].length)))) { set(+m[1], r); cut(m.index, m[0].length + r.len); }
    /* "Bench Press 3 10", "Bench Press 3 8-10 90" */
    if (!o.sets && !o.min && (m = /(\p{L}\)?)[\s:,-]+([1-9])\s+(\d{1,2}(?:\s*-\s*\d{1,2})?)(?:\s+(\d{2,3})(?!\s*[-\d]))?\s*(?:§\s*)?$/iu.exec(s.trimEnd()))) {
      const q = m[3].split('-').map(x => +x.trim());
      if (q[0] >= 1) {
        set(+m[2], {min: Math.min(...q), max: Math.max(...q), unit: 'tekrar'});
        if (m[4] && !o.rest) o.rest = [+m[4], +m[4]];
        cut(m.index + m[1].length, s.length);
      }
    }
    /* kalan süre: tekrar yoksa hareketin süresi, varsa dinlenme */
    while ((m = RE_DUR.exec(s))) {
      const d = durOf(m.groups);
      if (d && o.sets && !o.min && (ISO.test(fold(s)) || !/[(]\s*$/.test(s.slice(0, m.index))) && !o.restOnly) { o.min = d[0]; o.max = d[1]; o.unit = 'sn'; }
      else if (d && !o.rest) o.rest = d;
      cut(m.index, m[0].length);
    }
    o.name = tidy(s);
    return o;
  }
  const NOISE = /^(?:x|set|sets|seri|tekrar|reps?|rep|of|her|her set|dinlenme|rest|ara|mola|s[üu]re|hold|ve|and|ile|with|between|between sets|setler aras[ıi]|aras[ıi]|olmak [üu]zere|toplam|total|her biri|halinde|yap|yap[ıi]lacak|adet|kez|sn|dk|rm|to failure|failure|t[üu]keni[şs]e kadar|a[ğg][ıi]rl[ıi]k|kg|boyunca|a[ğg][ıi]r|hafif|warm ?up|working|work|[çc]al[ıi][şs]ma|\d+)$/i;
  function tidy(s) {
    for (let part of s.split('§')) {
      part = part.replace(/\(\s*[^\p{L}\d]*\s*\)|\[\s*\]/gu, ' ').replace(/\([^()]*$/, ' ').replace(/^[^(]*?\)/, x => x.includes('(') ? x : ' ');
      part = trim(part.replace(/\s+/g, ' ')).replace(/^["']+|["']+$/g, '');
      part = trim(part.replace(/(?:\s|^)(?:x|-|:|\||=|,|@|set|sets)+$/i, ''));
      part = trim(part.replace(/^(?:ve|and|ile|-|,)\s+/i, ''));
      if (/\p{L}{2,}/u.test(part) && !NOISE.test(part)) return part.slice(0, 60).trim();
    }
    return '';
  }

  /* Set/tekrar yazılmamış satırların hareket olup olmadığını anlamak için */
  const EX_WORD = /press|curl|row(?:s|ing)?\b|squat|deadlift|raise|extension|pull ?-?down|pull ?-?ups?|chin ?-?ups?|push ?-?ups?|\bdips?\b|\bfly(?:e|es|s)?\b|crunch|plank|lunge|thrust|shrug|kick ?back|push ?down|pull ?over|face ?pull|peck? ?deck|hack|calf|bench|sinav|barfiks|mekik|kurek|sikma|acis|fileks|skull|crush|clean|snatch|jerk|swing|burpee|sit ?-?up|leg (?:curl|press|ext)|hip |abduct|adduct|good ?morning|rdl|ohp|bridge|kopru|step ?-?up|hyper|twist|rollout|ab ?wheel|dumbbell|dambil|halter|barbell|kablo|cable|machine|makine|smith|preacher|hammer|lateral|hareketi/;

  const toEx = (o, name) => {
    const sets = o.sets || DEF_SETS, min = o.min || DEF_REPS[0], max = o.min ? o.max : DEF_REPS[1], rest = o.rest || null;
    return {name, sets, repMin: min, repMax: max, unit: o.unit, rest: rest ? rest[0] : 0, restMax: rest ? rest[1] : 0, optional: o.optional, _guess: !o.sets || !o.min, _amrap: o.amrap};
  };

  /* Tek satırda birden fazla hareket: "Bench 3x8, Row 3x10; Curl 3x12" */
  const R_COUNT = new RegExp(`\\d{1,2}\\s*(?:${SETW})?\\s*x\\s*\\d|\\d{1,2}\\s*${SETW}`, 'giu');
  function splitItems(line) {
    if ((line.match(R_COUNT) || []).length < 2) return [line];
    const parts = line.split(/\s*[;•·|]\s*|\s+\+\s+|\s+&\s+|,\s*(?=[^\d\s])|\s+\/\s+(?=\p{L})|\.\s+(?=\p{Lu})/u).filter(x => x.trim());
    let out = [];
    parts.forEach(p => { if ((p.match(R_COUNT) || []).length || !out.length) out.push(p); else out[out.length - 1] += ', ' + p; });
    /* ayraç yoksa: "Bench 3x8 Row 3x10" */
    out = out.flatMap(p => (p.match(R_COUNT) || []).length < 2 ? [p] : p.replace(new RegExp(`(x\\s*\\d{1,3}(?:\\s*-\\s*\\d{1,3})?(?:\\s*(?:sn|saniye|tekrar|reps?))?(?:\\s*\\([^)]*\\))?)\\s*(?:ve\\s+|and\\s+|,\\s*|-\\s+)?(?=\\p{L}{2,}[\\p{L} \\-]*\\s*[:\\-]?\\s*\\d)`, 'giu'), '$1\n').split('\n'));
    return out.map(x => x.trim()).filter(Boolean);
  }

  /* ---------- Tablo / CSV ---------- */
  const COLS = [['name', /^(?:hareket(?:ler)?(?: ad[ıi])?|egzersiz(?:ler)?|exercises?|movement|isim|ad[ıi]?|name|lift|[üu]bung|ejercicio)$/], ['sets', /^(?:set(?:s|ler)?(?: say[ıi]s[ıi])?|seri|series)$/], ['reps', /^(?:tekrar(?:lar)?(?: say[ıi]s[ıi])?|reps?|repetitions?|tekrar\/s[üu]re|reps\/time|wdh)$/], ['rest', /^(?:dinlenme(?: s[üu]resi)?|rest(?: time)?|ara|mola|pause)(?:\s*\(.*\))?$/], ['day', /^(?:g[üu]n|day|tag)$/], ['both', /^(?:set ?[x\/&] ?(?:tekrar|reps?)|sets ?[x\/&] ?reps?)$/]];
  const cellsOf = line => line.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map(x => x.trim());
  function headRow(cells) {
    const map = {};
    cells.forEach((c, i) => { const t = c.toLocaleLowerCase('tr').trim(); for (const [k, re] of COLS) if (re.test(t) && map[k] === undefined) map[k] = i; });
    return map.name !== undefined && (map.sets !== undefined || map.reps !== undefined || map.both !== undefined) || (map.sets !== undefined && map.reps !== undefined) ? map : null;
  }
  const restCell = c => /^\d+([.,]\d+)?(\s*-\s*\d+)?$/.test(c) ? 'dinlenme ' + c : c ? 'dinlenme ' + c : '';
  function rowText(cells, map) {
    if (map) {
      const g = k => map[k] === undefined ? '' : cells[map[k]] || '';
      const nm = map.name === undefined ? cells[0] : g('name');
      const sr = g('both') || (g('sets') && g('reps') ? `${g('sets').replace(/[^\d-]+/g, '')}x${g('reps')}` : g('sets') ? `${g('sets')} set` : g('reps') ? `${g('reps')} tekrar` : '');
      return `${nm} § ${sr} § ${restCell(g('rest'))}`;
    }
    if (cells.length >= 3 && /\p{L}/u.test(cells[0]) && /^\d{1,2}$/.test(cells[1]) && /^\d/.test(cells[2])) return `${cells[0]} § ${cells[1]}x${cells[2]} § ${cells[3] ? restCell(cells[3]) : ''}`;
    return cells.filter(Boolean).join(' - ');
  }

  /* ---------- Program ---------- */
  function parse(text) {
    let lines = prep(text).split(/\r?\n/).map(l => l.trim()).filter(l => /[\p{L}\d]/u.test(l) && !/^[|:\-\s+=]+$/.test(l));
    /* tek satıra yapışmış günler */
    lines = lines.flatMap(l => {
      const f = fold(l), at = [];
      LONG_RE.lastIndex = 0;
      let m;
      while ((m = LONG_RE.exec(f))) at.push(m.index);
      if (at.length < 2 || (l.match(R_COUNT) || []).length < 2) return [l];
      return at.map((p, i) => l.slice(i ? p : 0, at[i + 1])).map(x => x.trim()).filter(Boolean);
    });
    const explicit = lines.some(l => headerOf(l));
    const days = [], skipped = [], warnings = [];
    let cur = null, name = '', map = null, pending = null, last = null, defRest = null, stop = false, week = 0, off = false, notes = false, guessed = 0, amrap = 0, tableDay = '';
    const open = (weekdays, title) => { cur = {weekdays: weekdays.length ? weekdays : [0], title: title || '', ex: [], rest: null}; days.push(cur); pending = last = null; off = false; notes = false; map = null; };
    const add = (o, nm) => {
      if (off) { skipped.push(nm); return; }
      if (!cur) open([], '');
      const e = toEx(o, nm);
      cur.ex.push(e); last = e; pending = null;
      if (e._guess) guessed++;
      if (e._amrap) amrap++;
    };
    /* yalnızca set/tekrar/dinlenme yazan satır: bir üstteki harekete aittir */
    const attach = (o, e) => {
      if (o.sets) e.sets = o.sets;
      if (o.min) { e.repMin = o.min; e.repMax = o.max; e.unit = o.unit; }
      if (o.rest) { e.rest = o.rest[0]; e.restMax = o.rest[1]; }
    };
    const next = i => lines[i + 1] === undefined ? null : lines[i + 1];
    const attrOnly = l => { const o = extract(unbullet(l).s); return !o.name && (o.sets || o.min || o.rest) ? o : null; };

    for (let i = 0; i < lines.length && !stop; i++) {
      const raw = lines[i], {s: text1, bullet} = unbullet(raw), f1 = fold(trim(text1));
      const wk = WEEK_RE.exec(f1);
      if (wk && !/gun|day/.test(f1) && !hasSetRep(raw)) {
        const n = +(wk[1] || wk[2]);
        if (week && n !== week && days.some(d => d.ex.length)) { warnings.push(`Yalnızca ${week}. hafta alındı; diğer haftalar atlandı.`); stop = true; }
        week = week || n;
        continue;
      }
      /* tablo */
      const csv = !raw.includes('|') && (/^[^,;]{2,60}[,;]\s*\d{1,2}\s*[,;]\s*\d/.test(raw) || (/[,;]/.test(raw) && headRow(raw.split(/[,;]/).map(x => x.trim()))));
      let body = text1;
      if (raw.includes('|') || csv || map) {
        const cells = raw.includes('|') ? cellsOf(raw) : csv ? raw.split(/[,;]/).map(x => x.trim()) : null;
        if (cells && cells.length > 1) {
          const h = headRow(cells);
          if (h) { map = h; continue; }
          if (map && map.day !== undefined && cells[map.day] && cells[map.day] !== tableDay) {
            tableDay = cells[map.day];
            const hd = headerOf(tableDay), keep = map;
            open(hd ? hd.weekdays : [], hd ? hd.title : tableDay);
            map = keep;
          }
          if (map && map.day !== undefined) { const o = extract(rowText(cells, map)); if (o.name) add(o, o.name); continue; }
          if (!(headerOf(cells[0]) && !/\p{L}/u.test(cells.slice(1).join('').replace(/sn|dk|set|tekrar/gi, '')) === false && cells.length === 2)) {
            const t = rowText(cells.map((c, j) => j ? c : unbullet(c).s), map);
            const o = extract(t);
            if (o.name && (o.sets || o.min) && !headerOf(cells[0])) { add(o, o.name); continue; }
            body = cells.filter(Boolean).join(' - ');
          }
        }
      }
      /* gün başlığı */
      const h = headerOf(body === text1 ? raw : body);
      if (h) {
        const rest = h.off;
        if (rest) { cur = null; off = true; pending = last = null; map = null; continue; }
        const title = h.title && !OFF_RE.test(fold(h.title)) ? h.title : '';
        open(h.weekdays, title);
        if (h.tail) splitItems(h.tail).forEach(x => { const o = extract(unbullet(x).s); if (o.name) add(o, o.name); });
        continue;
      }
      if (OFF_RE.test(f1) && !bullet) { if (!explicit) { cur = null; off = false; } continue; }
      if (NOTES_HEAD.test(f1)) { notes = true; pending = null; continue; }
      if (SECTION_RE.test(f1)) continue;
      const items = splitItems(body);
      if (items.length > 1) { items.forEach(x => { const o = extract(unbullet(x).s); if (o.name) add(o, o.name); else if (last) attach(o, last); }); continue; }
      const o = extract(body);
      if ((notes || (NOTE_RE.test(f1) && !EX_WORD.test(fold(o.name || '')))) && !(o.sets && o.min)) { if (!(o.rest && /aras/i.test(raw))) { skipped.push(raw); continue; } }
      if (o.name && (o.sets || o.min) && !(o.sets && !o.min && /gun|haftada|program/.test(f1))) {
        /* "Tüm hareketler 3 set ..." gibi notlar */
        if (/^(?:t[üu]m|her|b[üu]t[üu]n|all)\s+(?:hareket|egzersiz|exercise)/i.test(o.name)) { skipped.push(raw); continue; }
        add(o, o.name); continue;
      }
      if (!o.name && (o.sets || o.min || o.rest)) {
        const global = /aras|t[üu]m|b[üu]t[üu]n|her|between|\ball\b/i.test(raw);
        if (pending) { const e = toEx(o, pending); add(o, pending); if (o.rest) { e.rest = o.rest[0]; } continue; }
        if (o.rest && !o.sets && !o.min && (global || !last)) { if (cur && !last) cur.rest = o.rest; else if (cur && global) cur.rest = o.rest; else defRest = o.rest; if (!cur) defRest = o.rest; continue; }
        if (last) { attach(o, last); if (last._guess && last.repMin) { if (o.min || o.sets) { last._guess = false; guessed--; } } continue; }
        skipped.push(raw); continue;
      }
      if (o.rest && o.name && /setler aras|between sets|t[üu]m set|her set/i.test(raw)) { if (cur) cur.rest = o.rest; else defRest = o.rest; continue; }
      /* yalnızca yazı: başlık, hareket ismi ya da not */
      const nx = next(i), nxAttr = nx !== null && attrOnly(nx) && !headerOf(nx);
      const plain = trim(body.replace(/[()]+$/, x => x)), fp = fold(plain), short = plain.length <= 60 && plain.split(/\s+/).length <= 9;
      const split = !bullet && SPLIT_RE.test(fp.replace(/[:.]+$/, ''));
      if (nxAttr && short && !split) { if (pending) { add(extract(pending), pending); } pending = trim(plain); continue; }
      const nxEx = nx !== null && !nxAttr && (() => { const b = unbullet(nx), e = extract(b.s); return !headerOf(nx) && ((e.name && (e.sets || e.min)) || EX_WORD.test(fold(b.s)) || (b.bullet && b.s.length <= 60)) || (nx.includes('|') && !!(headRow(cellsOf(nx)))); })();
      const exLike = EX_WORD.test(fp);
      if (short && exLike && !split && cur && !(nxEx && /[:]$/.test(raw))) { add(o, o.name || plain); continue; }
      if (short && bullet && cur && !/[.!?]\s*$/.test(raw) && !/[\d%]/.test(plain) && plain.split(/\s+/).length <= 6) { add(o, o.name || plain); continue; }
      if (short && !bullet && nxEx) {
        if (explicit) {
          if (cur && !cur.ex.length && !cur.title && !o.rest) cur.title = trim(plain).slice(0, 40);
          else if (!cur && !name && i <= 1) name = trim(plain).slice(0, 40);
          continue;   // gün içindeki alt başlık ("Göğüs:" gibi)
        }
        /* ilk satır program adı, hemen altında gün başlığı olabilir */
        open([], trim(plain).slice(0, 40));
        continue;
      }
      if (short && !bullet && explicit && cur && !cur.ex.length && !cur.title && !o.rest) { cur.title = trim(plain).slice(0, 40); continue; }
      if (!name && !days.length && plain.length <= 40) { name = trim(plain); continue; }
      if (short && exLike && !split && !cur && nx !== null && EX_WORD.test(fold(nx))) { add(o, o.name || plain); continue; }
      skipped.push(raw);
    }
    if (pending) add(extract(pending), pending);

    /* "Pazartesi ve Perşembe" iki güne açılır */
    let out = days.filter(d => d.ex.length).flatMap(d => d.weekdays.map((w, j) => ({weekday: w, title: d.title || 'Antrenman', ex: d.ex.map(e => {
      const r = e.rest ? [e.rest, e.restMax || e.rest] : d.rest || defRest || [DEF_REST, DEF_REST];
      return {name: e.name, sets: e.sets, repMin: e.repMin, repMax: e.repMax, unit: e.unit, rest: r[0], restMax: r[1], optional: !!e.optional};
    })})));
    const used = new Set();
    out.forEach(d => { if (d.weekday && used.has(d.weekday)) { warnings.push(`${WEEKDAYS[d.weekday]} iki kez yazılmış; ikincisi başka bir güne kondu.`); d.weekday = 0; } if (d.weekday) used.add(d.weekday); });
    let lastW = 0;
    out.forEach(d => {
      if (!d.weekday) { const w = [1, 2, 3, 4, 5, 6, 7].find(x => x > lastW && !used.has(x)) || [1, 2, 3, 4, 5, 6, 7].find(x => !used.has(x)); if (w) { d.weekday = w; used.add(w); } }
      lastW = d.weekday || lastW;
    });
    const kept = out.filter(d => d.weekday).sort((a, b) => a.weekday - b.weekday);
    if (kept.length < out.length) warnings.push('Haftada en fazla 7 gün olabilir; fazlası alınmadı.');
    if (guessed > 0) warnings.push(`${guessed} harekette set veya tekrar yazmıyordu; eksikler ${DEF_SETS} set, ${DEF_REPS[0]}-${DEF_REPS[1]} tekrar kabul edildi.`);
    if (amrap > 0) warnings.push(`${amrap} harekette "max / tükenişe kadar" yazıyordu; ${AMRAP_REPS} tekrar kabul edildi.`);
    return {name, days: kept, skipped, warnings};
  }
  return parse;
})();
