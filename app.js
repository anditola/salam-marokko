{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = a => a[Math.random() * a.length | 0];
const INT = [0, 1, 3, 7, 14, 30, 60, 120];
const SURE = 4;
const LANG = { dj: 'Darija', fr: 'Französisch' };
const SPK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4zm12.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z"/></svg>';
const CATS = window.CATS;

// ---------- dates ----------
const localDay = (d = new Date()) => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
let TODAY = localDay();

// ---------- state ----------
const KEY = 'marokko.v1';
const fresh = () => ({ cards: {}, days: {}, nums: {}, favs: {}, set: { mode: 'card', dir: 'fx', langs: ['dj'], cats: [], core: true, newPer: 10, auto: false, nlang: 'dj', nmode: 'see', script: 'chat', diaRep: false }, upd: 0 });
let S = fresh();
try { const raw = localStorage.getItem(KEY); if (raw) S = merge(fresh(), JSON.parse(raw)); } catch (e) {}
function merge(a, b) {
  const out = fresh();
  const [older, newer] = (b.upd || 0) >= (a.upd || 0) ? [a, b] : [b, a];
  out.set = Object.assign(out.set, older.set, newer.set);
  for (const src of [a, b]) {
    for (const [k, c] of Object.entries(src.cards || {})) if (!out.cards[k] || (c.l || 0) > (out.cards[k].l || 0)) out.cards[k] = c;
    for (const [k, d] of Object.entries(src.days || {})) { const o = out.days[k] || { n: 0, r: 0 }; out.days[k] = { n: Math.max(o.n, d.n || 0), r: Math.max(o.r, d.r || 0) }; }
    for (const [k, c] of Object.entries(src.nums || {})) if (!out.nums[k] || c[1] > out.nums[k][1]) out.nums[k] = c;
    // favourites: [on, timestamp], the later change wins (so removing also syncs)
    for (const [k, f] of Object.entries(src.favs || {})) if (!out.favs[k] || f[1] > out.favs[k][1]) out.favs[k] = f;
  }
  out.upd = Math.max(a.upd || 0, b.upd || 0);
  return out;
}
let dbRef = null, saving = false, pending = false, saveT = 0;
function save(settingsChanged) {
  if (settingsChanged) S.upd = Date.now();
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
  clearTimeout(saveT); saveT = setTimeout(pushDb, 2500);
}
async function pushDb() {
  if (!dbRef) return;
  if (saving) { pending = true; return; }
  saving = true;
  try { await dbRef.set({ json: JSON.stringify(S), at: Date.now() }); $('sync').textContent = 'Fortschritt ist in deinem Claude-Konto gespeichert.'; }
  catch (e) { $('sync').textContent = 'Speichern im Konto fehlgeschlagen – lokal gesichert.'; }
  saving = false;
  if (pending) { pending = false; pushDb(); }
}
const dayRec = () => (S.days[TODAY] = S.days[TODAY] || { n: 0, r: 0 });

// ---------- phrases ----------
const P = window.PH.map(([cat, de, dj, ar, fr, note, core], i) => ({ cat, de, dj, ar, fr, note, core: !!core, i }));
// one card per phrase and language
const ALL = [];
{ const seen = new Set();
  for (const lang of ['dj', 'fr']) for (const w of P) {
    if (!w[lang]) continue;
    const k = lang + ':' + w[lang];
    if (seen.has(k)) continue; seen.add(k);
    ALL.push({ w, lang, k });
  }
}
const isFav = w => !!(S.favs[w.dj] && S.favs[w.dj][0]);
const favCount = () => P.filter(isFav).length;
const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z"/></svg>';
const favBtn = w => `<button class="fav" type="button" data-fav="${w.i}" aria-pressed="${isFav(w)}" aria-label="Als Favorit merken">${STAR}</button>`;
const status = c => !c ? 'new' : c.b >= SURE ? 'sure' : 'learn';
const dmg = () => S.set.script === 'dmg';
const tr = s => dmg() ? (window.DMG[s] || s) : s;
const fold = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[ʿʾ]/g, '').replace(/ǝ/g, 'e').toLowerCase();
const firstVar = s => s.split(' / ')[0].replace(/…/g, '').replace(/\s+([?!])/g, '$1').trim();

// ---------- speech ----------
let tts = null;
const hasSynth = 'speechSynthesis' in window;
let spSeq = 0;
function stopSpeech() {
  spSeq++;
  if (diaPlaying) stopDia();
  try { tts && tts.stop && tts.stop(); } catch (e) {}
  if (hasSynth) try { speechSynthesis.cancel(); } catch (e) {}
}
function speak(text, lang) {
  if (diaPlaying) stopDia();
  const id = ++spSeq;
  const code = lang === 'fr' ? 'fr' : 'ar';
  if (hasSynth) try { speechSynthesis.cancel(); } catch (e) {}
  const synth = () => {
    if (!hasSynth) return;
    try {
      const u = new SpeechSynthesisUtterance(text); u.lang = code === 'fr' ? 'fr-FR' : 'ar-MA';
      const vs = speechSynthesis.getVoices();
      const v = code === 'fr' ? vs.find(v => /^fr/i.test(v.lang)) : (vs.find(v => /^ar-MA/i.test(v.lang)) || vs.find(v => /^ar/i.test(v.lang)));
      if (v) u.voice = v;
      speechSynthesis.cancel(); speechSynthesis.speak(u);
    } catch (e) {}
  };
  // only fall back to the browser voice if this is still the newest request and the Claude voice really failed
  if (tts) tts.speak(text, { language: code }).catch(e => {
    const c = e && e.code;
    if (id !== spSeq || c === 'viewer_stopped' || c === 'busy') return;
    if (c === 'not_granted') tts = null;
    synth();
  });
  else synth();
}
// what to read aloud for a phrase in a language
const sayOf = (w, lang) => lang === 'fr' ? firstVar(w.fr) : firstVar(w.ar);
const spkBtn = (text, lang, label) => (tts || hasSynth) && text ? `<button class="spk" type="button" data-say="${esc(text)}" data-lang="${lang}" aria-label="${esc(label || 'Vorlesen')}">${SPK}</button>` : '';
document.addEventListener('click', e => { const b = e.target.closest('[data-say]'); if (b) speak(b.dataset.say, b.dataset.lang); });

// ---------- favourites ----------
document.addEventListener('click', e => {
  const b = e.target.closest('[data-fav]'); if (!b) return;
  const w = P[+b.dataset.fav]; if (!w) return;
  S.favs[w.dj] = [isFav(w) ? 0 : 1, Date.now()];
  save();
  document.querySelectorAll(`[data-fav="${w.i}"]`).forEach(x => x.setAttribute('aria-pressed', String(isFav(w))));
  updateFavUi();
  if ($('pf-cat').value === 'fav') renderPf();
});
function updateFavUi() {
  const n = favCount();
  if ($('c-fav-l')) $('c-fav-l').textContent = n ? `★ Favoriten (${n})` : '★ Favoriten';
  renderLevels();
}

// =====================================================
// ÜBEN
// =====================================================
let queue = [], cur = null, phase = 'ask', extraNew = 0, practice = false, curDir = 'fx', mcOpts = [], mcPicked = null;
const langs = () => S.set.langs && S.set.langs.length ? S.set.langs : ['dj'];
function pool() {
  const cats = S.set.cats || [];
  if (S.set.fav) return ALL.filter(c => langs().includes(c.lang) && isFav(c.w));
  return ALL.filter(c => langs().includes(c.lang) && (!cats.length || cats.includes(c.w.cat)) && (!S.set.core || c.w.core));
}
function buildQueue() {
  const p = pool();
  const due = p.filter(c => S.cards[c.k] && S.cards[c.k].d <= TODAY).sort((a, b) => S.cards[a.k].d - S.cards[b.k].d);
  const left = Math.max(0, S.set.newPer + extraNew - dayRec().n);
  // new cards: essentials first, alternate languages
  const fresh = p.filter(c => !S.cards[c.k]).sort((a, b) => (b.w.core - a.w.core) || (a.w.i - b.w.i) || (a.lang < b.lang ? -1 : 1));
  const news = fresh.slice(0, left);
  queue = [];
  let n = 0;
  while (due.length || n < news.length) {
    if (due.length) queue.push(due.shift());
    if (due.length) queue.push(due.shift());
    if (n < news.length) queue.push(news[n++]);
  }
  practice = false;
}
function practiceQueue() {
  const p = pool().filter(c => S.cards[c.k]);
  const weak = p.filter(c => S.cards[c.k].b < SURE || S.cards[c.k].x);
  queue = shuffle(weak.length >= 8 ? weak : p).slice(0, 20);
  practice = true;
}
function next() {
  stopSpeech();
  cur = queue.shift() || null; phase = 'ask'; mcPicked = null;
  curDir = S.set.dir === 'mix' ? (Math.random() < .5 ? 'fx' : 'de') : S.set.dir;
  if (cur && S.set.mode === 'mc') {
    const same = ALL.filter(c => c.lang === cur.lang && c.w !== cur.w && c.w.de !== cur.w.de);
    const near = shuffle(same.filter(c => c.w.cat === cur.w.cat)).slice(0, 3);
    const rest = shuffle(same.filter(c => !near.includes(c))).slice(0, 3 - near.length);
    mcOpts = shuffle([cur, ...near, ...rest]);
  }
  renderCard();
  if (cur && S.set.auto && curDir === 'fx') speak(sayOf(cur.w, cur.lang), cur.lang);
}
function grade(g) {
  if (!cur || flipping) return;
  const k = cur.k, now = Date.now();
  let c = S.cards[k];
  const isNew = !c;
  if (practice && c) {
    if (g === 0) { c.b = Math.min(c.b, 1); c.d = TODAY + 1; c.x = (c.x || 0) + 1; c.l = now; queue.splice(Math.min(3, queue.length), 0, cur); }
  } else {
    c = c || { b: 0, d: TODAY, r: 0, x: 0 };
    if (g === 0) { if (!isNew) c.x = (c.x || 0) + 1; c.b = 0; c.d = TODAY; queue.splice(Math.min(3, queue.length), 0, cur); }
    else if (g === 1) { c.b = Math.max(1, c.b); c.d = TODAY + 1; }
    else if (g === 2) { c.b = Math.min(7, c.b + 1); c.d = TODAY + INT[c.b]; }
    else { c.b = Math.min(7, c.b + 2); c.d = TODAY + INT[c.b]; }
    c.r = (c.r || 0) + 1; c.l = now;
    S.cards[k] = c;
    if (isNew) dayRec().n++;
  }
  dayRec().r++;
  save(); renderStats(); renderLevels();
  next(); slideIn();
}
// the foreign side of a card
function foreignHtml(c, size) {
  const w = c.w;
  if (c.lang === 'fr') return `<div class="row" style="align-items:center;gap:14px"><p class="${size}" style="margin:0">${esc(w.fr)}</p>${spkBtn(sayOf(w, 'fr'), 'fr', 'Aussprache anhören')}</div>`;
  return `<div class="row" style="align-items:center;gap:14px"><p class="${size}" style="margin:0">${esc(tr(w.dj))}</p>${spkBtn(sayOf(w, 'dj'), 'dj', 'Aussprache anhören (Annäherung)')}</div><p class="arbig ar" lang="ar">${esc(w.ar)}</p>`;
}
const noteHtml = w => w.note ? `<p class="hint">${esc(w.note)}</p>` : '';
function renderCard() {
  const el = $('card');
  if (!cur && S.set.fav && !pool().length) {
    el.innerHTML = `<div class="done"><p class="big" style="font-size:clamp(30px,4.4vw,42px)">Noch keine Favoriten</p><p style="margin:0">Tippe bei einer Phrase auf den Stern, auf einer Lernkarte oder im Sprachführer. Hier übst du dann nur deine Favoriten.</p></div>`;
    return;
  }
  if (!cur) {
    const p = pool(), seen = p.filter(c => S.cards[c.k]).length;
    el.innerHTML = `<div class="done"><p class="big" style="font-size:clamp(34px,5vw,48px)">mezyan bzaf!</p>
      <p style="margin:0">Sehr gut! ${practice ? 'Übungsrunde beendet.' : 'Für heute ist in dieser Auswahl nichts mehr fällig.'} ${seen} von ${p.length} Karten hast du schon gesehen.</p>
      ${S.set.core && seen === p.length ? '<p class="note" style="margin:0">Das Überlebens-Set sitzt. Nimm unter „Themen“ alle Phrasen dazu.</p>' : ''}
      <div class="row" style="justify-content:center">${seen < p.length ? '<button class="btn pri" id="more-new" type="button">10 weitere neue Phrasen</button>' : ''}${seen ? '<button class="btn" id="more-prac" type="button">Schwache Phrasen üben</button>' : ''}</div></div>`;
    $('more-new')?.addEventListener('click', () => { extraNew += 10; buildQueue(); next(); });
    $('more-prac')?.addEventListener('click', () => { practiceQueue(); next(); });
    return;
  }
  const c = cur, w = c.w, st = S.cards[c.k];
  const head = `<div class="meta"><span><span class="tag l">${LANG[c.lang]}</span> <span class="tag">${esc(CATS[w.cat])}</span></span><span class="row" style="gap:10px">${practice ? 'Übungsrunde · ' : ''}${st ? (st.b >= SURE ? 'sicher' : 'Wiederholung') : 'neu'} · noch ${queue.length + 1}${favBtn(w)}</span></div>`;
  const prompt = curDir === 'fx' ? foreignHtml(c, 'big') : `<p class="big de">${esc(w.de)}</p><p class="note" style="margin:0">Wie sagst du das auf ${LANG[c.lang]}?</p>`;
  let body = '';
  if (S.set.mode === 'card') {
    if (phase === 'ask') body = `<div class="grades" style="grid-template-columns:1fr"><button class="btn pri" id="reveal" type="button">Aufdecken</button></div>`;
    else body = `<hr style="border:0;border-top:1px solid var(--line);width:100%;margin:4px 0">
      ${curDir === 'fx' ? `<p class="sub" style="margin:0">${esc(w.de)}</p>` : foreignHtml(c, 'big')}${noteHtml(w)}
      <div class="grades">${['Nochmal', 'Schwer', 'Gut', 'Leicht'].map((t, i) => `<button class="btn${i === 2 ? ' pri' : ''}" type="button" data-g="${i}">${t}<small>${['gleich', 'morgen', next2(st, 2), next2(st, 3)][i]}</small></button>`).join('')}</div>`;
  } else {
    body = `<div class="opts">${mcOpts.map((o, i) => {
      const lbl = curDir === 'fx' ? o.w.de : (o.lang === 'dj' ? tr(o.w.dj) : o.w.fr);
      const cls = phase === 'shown' ? (o === c ? ' good' : (o === mcPicked ? ' wrong' : '')) : '';
      return `<button class="btn${cls}" type="button" data-o="${i}" ${phase === 'shown' ? 'disabled' : ''}><b>${i + 1}</b>&nbsp; ${esc(lbl)}</button>`;
    }).join('')}</div>${phase === 'shown' ? `${curDir === 'de' ? foreignHtml(c, 'sub') : ''}${noteHtml(w)}<div class="row" style="justify-content:space-between"><span class="fb ${mcPicked === c ? 'ok' : 'no'}">${mcPicked === c ? 'Richtig!' : 'Leider falsch.'}</span><button class="btn pri" id="go" type="button">Weiter</button></div>` : ''}`;
  }
  el.innerHTML = head + `<div>${prompt}</div>` + body;
  $('reveal')?.addEventListener('click', reveal);
  el.querySelectorAll('[data-g]').forEach(b => b.addEventListener('click', () => grade(+b.dataset.g)));
  el.querySelectorAll('[data-o]').forEach(b => b.addEventListener('click', () => choose(+b.dataset.o)));
  $('go')?.addEventListener('click', goOn);
}
function next2(c, i) {
  const b = c ? c.b : 0;
  const nb = i === 2 ? Math.min(7, b + 1) : Math.min(7, b + 2);
  const d = INT[nb]; return d === 1 ? 'morgen' : `in ${d} Tagen`;
}
// the next card slides in from the right, as if pushed onto the stack
function slideIn() {
  const el = $('card');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !el.animate) return;
  el.animate([{ transform: 'translateX(56px)', opacity: 0 }, { transform: 'translateX(0)', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' });
}
// turn the card over like a real index card: rotate to the edge, swap the content, rotate back in
let flipping = false;
async function flip(render) {
  const el = $('card');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !el.animate) { render(); return; }
  flipping = true;
  try {
    await el.animate([{ transform: 'perspective(1400px) rotateY(0deg)' }, { transform: 'perspective(1400px) rotateY(90deg)' }], { duration: 170, easing: 'cubic-bezier(.4,0,1,1)' }).finished;
    render();
    await el.animate([{ transform: 'perspective(1400px) rotateY(-90deg)' }, { transform: 'perspective(1400px) rotateY(0deg)' }], { duration: 230, easing: 'cubic-bezier(0,0,.2,1)' }).finished;
  } catch (e) { render(); }
  flipping = false;
}
function reveal() {
  if (phase !== 'ask' || flipping) return;
  phase = 'shown';
  flip(renderCard).then(() => $('card').querySelector('[data-g="2"]')?.focus({ preventScroll: true }));
  if (curDir === 'de' && S.set.auto) speak(sayOf(cur.w, cur.lang), cur.lang);
}
function choose(i) { if (phase !== 'ask') return; mcPicked = mcOpts[i]; phase = 'shown'; renderCard(); $('go')?.focus(); if (curDir === 'de' && S.set.auto) speak(sayOf(cur.w, cur.lang), cur.lang); }
function goOn() { grade(mcPicked === cur ? 2 : 0); }
document.addEventListener('keydown', e => {
  if (view !== 'ueben' || !cur || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target.matches('input,select,textarea')) return;
  if (S.set.mode === 'card') {
    if (phase === 'ask' && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); reveal(); }
    else if (phase === 'shown' && /^[1-4]$/.test(e.key)) grade(+e.key - 1);
  } else {
    if (phase === 'ask' && /^[1-4]$/.test(e.key)) choose(+e.key - 1);
    else if (phase === 'shown' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); goOn(); }
  }
});

function renderStats() {
  const p = ALL.filter(c => langs().includes(c.lang));
  const seen = p.filter(c => S.cards[c.k]).length, sure = p.filter(c => status(S.cards[c.k]) === 'sure').length;
  const due = p.filter(c => S.cards[c.k] && S.cards[c.k].d <= TODAY).length;
  let streak = 0, d = TODAY;
  if (!(S.days[d] && S.days[d].r)) d--;
  while (S.days[d] && S.days[d].r) { streak++; d--; }
  $('stats').innerHTML = `<span><b>${seen}</b>von ${p.length} gesehen</span><span><b>${sure}</b>sicher</span><span><b>${due}</b>heute fällig</span><span><b>${streak}</b>${streak === 1 ? 'Tag' : 'Tage'} in Folge</span>`;
}
function renderLevels() {
  const rows = [...(favCount() ? [['fav', '★ Favoriten', c => isFav(c.w)]] : []), ['core', 'Überlebens-Set', c => c.w.core], ...Object.entries(CATS).map(([k, t]) => [k, t, c => c.w.cat === k])];
  $('levels').innerHTML = rows.map(([k, t, f]) => {
    const cs = ALL.filter(c => langs().includes(c.lang) && f(c));
    const s = cs.filter(c => status(S.cards[c.k]) === 'sure').length, le = cs.filter(c => status(S.cards[c.k]) === 'learn').length;
    const pc = x => cs.length ? x / cs.length * 100 : 0;
    return `<div class="lv"><span>${esc(t)}</span><span class="bar" aria-label="${s} sicher, ${le} in Arbeit, von ${cs.length}"><i class="s" style="width:${pc(s)}%"></i><i class="l" style="width:${pc(le)}%"></i></span><span>${s + le}/${cs.length}</span></div>`;
  }).join('');
}
function syncSettings() {
  document.querySelectorAll('input[name=mode],input[name=dir],input[name=nlang],input[name=nmode]').forEach(r => { r.checked = S.set[r.name] === r.value; });
  document.querySelectorAll('input[data-script]').forEach(r => { r.checked = (S.set.script || 'chat') === r.value; });
  document.querySelectorAll('input[name=lang]').forEach(c => { c.checked = langs().includes(c.value); });
  const cats = S.set.cats || [];
  document.querySelectorAll('input[name=cat]').forEach(c => { c.checked = c.value === 'fav' ? !!S.set.fav : S.set.fav ? false : c.value === 'core' ? !!S.set.core : c.value === 'all' ? !cats.length : cats.includes(c.value); });
  $('s-new').value = String(S.set.newPer); $('s-auto').checked = !!S.set.auto;
  if ($('dia-rep')) $('dia-rep').checked = !!S.set.diaRep;
}
function bindSettings() {
  $('s-cats').innerHTML = `<label class="core"><input type="checkbox" name="cat" value="fav" id="c-fav"><span id="c-fav-l">★ Favoriten</span></label><label class="core"><input type="checkbox" name="cat" value="core" id="c-core"><span>Nur Überlebens-Set</span></label><label><input type="checkbox" name="cat" value="all" id="c-all"><span>Alle Themen</span></label>` +
    Object.entries(CATS).map(([k, t]) => `<label><input type="checkbox" name="cat" value="${k}" id="c-${k}"><span>${esc(t)}</span></label>`).join('');
  syncSettings(); updateFavUi();
  const again = () => { extraNew = 0; buildQueue(); next(); };
  document.querySelectorAll('input[name=mode],input[name=dir]').forEach(r => r.addEventListener('change', () => { S.set[r.name] = r.value; save(true); if (cur) queue.unshift(cur); next(); }));
  document.querySelectorAll('input[name=lang]').forEach(c => c.addEventListener('change', () => {
    const sel = new Set(langs()); c.checked ? sel.add(c.value) : sel.delete(c.value);
    S.set.langs = sel.size ? ['dj', 'fr'].filter(x => sel.has(x)) : [c.value];
    syncSettings(); save(true); renderStats(); renderLevels(); again();
  }));
  document.querySelectorAll('input[name=cat]').forEach(c => c.addEventListener('change', () => {
    if (c.value === 'fav') S.set.fav = c.checked;
    else {
      S.set.fav = false; // any other theme choice leaves the favourites view
      if (c.value === 'core') S.set.core = c.checked;
      else if (c.value === 'all') S.set.cats = [];
      else { const sel = new Set(S.set.cats || []); c.checked ? sel.add(c.value) : sel.delete(c.value); S.set.cats = sel.size === Object.keys(CATS).length ? [] : [...sel]; }
    }
    syncSettings(); save(true); again();
  }));
  document.querySelectorAll('input[data-script]').forEach(r => r.addEventListener('change', () => {
    S.set.script = r.value; save(true); syncSettings(); rerenderScript();
  }));
  $('dia-rep').addEventListener('change', () => { S.set.diaRep = $('dia-rep').checked; save(true); });
  $('s-new').addEventListener('change', () => { S.set.newPer = +$('s-new').value; save(true); again(); });
  $('s-auto').addEventListener('change', () => { S.set.auto = $('s-auto').checked; save(true); });
}

// =====================================================
// SPRACHFÜHRER
// =====================================================
function rerenderScript() {
  renderCard(); renderDias(); renderPf(); initBasics(); if (nq) renderNum(); if (view === 'start') renderHome();
}
// ---------- dialogue player: reads line by line and marks the current line ----------
let diaPlaying = null, diaTok = 0;
const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>';
const STOP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6h12v12H6z"/></svg>';
function renderDias() {
  const can = !!(tts || hasSynth);
  $('dias').innerHTML = window.DIA.map(d => `<div class="dia" id="dia-${d.id}">
    <h4>${esc(d.title)}</h4>
    ${can ? `<div class="player"><button class="btn sm pri" type="button" data-play="${d.id}">${PLAY}<span>Abspielen</span></button>
      <span class="bar" aria-hidden="true"><i class="s" style="width:0%"></i></span><span class="pos" aria-live="polite">${d.lines.length} Zeilen</span></div>` : ''}
    ${d.lines.map(([who, dj, ar, de], i) => `<div class="line ${who}" data-l="${i}"><span class="who">${esc(d.who[who])}<em class="rep">jetzt nachsprechen …</em></span><span class="t"><b>${esc(tr(dj))}</b><span class="ar" lang="ar" style="display:block;font-size:17px;color:var(--sup)">${esc(ar)}</span><span>${esc(de)}</span></span>${spkBtn(ar, 'dj')}</div>`).join('')}
  </div>`).join('');
  $('dias').querySelectorAll('[data-play]').forEach(b => b.addEventListener('click', () => playDia(b.dataset.play)));
}
// speak one line and resolve when it has been spoken (true) or was stopped (false)
function sayLine(text, first) {
  if (tts) return tts.speak(text, { language: 'ar', voice: first ? 'rounded' : 'airy' }).then(() => true, () => false);
  return new Promise(res => {
    if (!hasSynth) return res(false);
    let done = false; const fin = ok => { if (!done) { done = true; clearTimeout(t); res(ok); } };
    const t = setTimeout(() => fin(true), 2500 + text.length * 180);
    try {
      const u = new SpeechSynthesisUtterance(text); u.lang = 'ar-MA';
      const vs = speechSynthesis.getVoices().filter(v => /^ar/i.test(v.lang));
      if (vs.length) u.voice = vs[first || vs.length < 2 ? 0 : 1];
      u.pitch = first ? 0.85 : 1.15;
      u.onend = () => fin(true); u.onerror = () => fin(false);
      speechSynthesis.speak(u);
    } catch (e) { fin(false); }
  });
}
const wait = ms => new Promise(r => setTimeout(r, ms));
function stopDia() {
  diaTok++;
  if (diaPlaying) { try { tts && tts.stop && tts.stop(); } catch (e) {} if (hasSynth) try { speechSynthesis.cancel(); } catch (e) {} }
}
function diaUi(id, i, playing) {
  const box = $('dia-' + id); if (!box) return;
  const d = window.DIA.find(x => x.id === id), n = d.lines.length;
  box.querySelectorAll('.line').forEach(l => { l.classList.toggle('on', playing && +l.dataset.l === i); l.classList.remove('wait'); });
  const b = box.querySelector('[data-play]');
  if (b) b.innerHTML = playing ? STOP + '<span>Stopp</span>' : PLAY + '<span>Abspielen</span>';
  const bar = box.querySelector('.player .s'); if (bar) bar.style.width = (playing ? (i + 1) / n * 100 : 0) + '%';
  const pos = box.querySelector('.player .pos'); if (pos) pos.textContent = playing ? `Zeile ${i + 1} von ${n}` : `${n} Zeilen`;
}
async function playDia(id) {
  if (diaPlaying === id) { stopDia(); return; }
  stopSpeech(); stopDia();
  const tok = diaTok, d = window.DIA.find(x => x.id === id), first = d.lines[0][0];
  diaPlaying = id;
  for (let i = 0; i < d.lines.length; i++) {
    diaUi(id, i, true);
    const el = document.querySelector(`#dia-${id} .line[data-l="${i}"]`);
    el?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    const [who, , ar] = d.lines[i];
    const ok = await sayLine(ar, who === first);
    if (!ok || tok !== diaTok) break;
    if (S.set.diaRep) { el?.classList.add('wait'); await wait(1800 + ar.length * 90); el?.classList.remove('wait'); }
    else await wait(350);
    if (tok !== diaTok) break;
  }
  if (diaPlaying === id) diaPlaying = null;
  diaUi(id, -1, false);
}
function renderPf() {
  const q = fold($('pf-q').value.trim()), cat = $('pf-cat').value;
  const m = w => !q || [w.de, w.dj, window.DMG[w.dj], w.fr].some(x => x && fold(x).includes(q)) || w.ar.includes($('pf-q').value.trim());
  let html = '';
  for (const [k, t] of Object.entries(CATS)) {
    if (cat && cat !== 'fav' && cat !== k) continue;
    const rows = P.filter(w => w.cat === k && m(w) && (cat !== 'fav' || isFav(w)));
    if (!rows.length) continue;
    html += `<tr class="catHead"><td colspan="3">${esc(t)}</td></tr>` + rows.map(w => `<tr>
      <td><div class="cell" style="align-items:flex-start"><span>${esc(w.de)}${w.note ? `<br><span class="note">${esc(w.note)}</span>` : ''}</span>${favBtn(w)}</div></td>
      <td><div class="cell"><span><span class="dj">${esc(tr(w.dj))}</span><br><span class="ar arsm" lang="ar">${esc(w.ar)}</span></span>${spkBtn(sayOf(w, 'dj'), 'dj')}</div></td>
      <td>${w.fr ? `<div class="cell"><span>${esc(w.fr)}</span>${spkBtn(sayOf(w, 'fr'), 'fr')}</div>` : ''}</td></tr>`).join('');
  }
  $('pf').innerHTML = html || `<tr><td colspan="3">${cat === 'fav' && !favCount() ? 'Noch keine Favoriten. Tippe bei einer Phrase auf den Stern, um sie hier zu sammeln.' : 'Nichts gefunden.'}</td></tr>`;
}
function initPf() {
  $('pf-cat').innerHTML = '<option value="">Alle Themen</option><option value="fav">★ Meine Favoriten</option>' + Object.entries(CATS).map(([k, t]) => `<option value="${k}">${esc(t)}</option>`).join('');
  ['pf-q', 'pf-cat'].forEach(id => $(id).addEventListener('input', renderPf));
  renderDias(); renderPf();
}

// =====================================================
// GRUNDLAGEN
// =====================================================
const LAUTE_DMG = ['š', 'ḫ', 'ġ', 'ʿ', 'ḥ', 'q', 'ž', 'r', 'w / ū', 'ʾ'];
const LAUTE = [
  ['ش', 'ch', 'wie deutsches „sch“', 'chokran (danke)'],
  ['خ', 'kh', 'wie „ch“ in „Bach“', 'khobz (Brot)'],
  ['غ', 'gh', 'Zäpfchen-r wie im französischen „Paris“', 'ghali (teuer)'],
  ['ع', '3', 'Kehllaut aus der gepressten Kehle, wie ein kurzes, gedrücktes „a“', '3afak (bitte)'],
  ['ح', '7', 'kräftig gehauchtes h, als würdest du eine Brille anhauchen', 'l-7amdulillah'],
  ['ق', 'q', 'tiefes k ganz hinten im Rachen', 'qahwa (Kaffee)'],
  ['ج', 'j', 'stimmhaft wie in „Journal“', 'jouj (zwei)'],
  ['ر', 'r', 'gerolltes Zungen-r', 'triq (Weg)'],
  ['و', 'w / ou', 'wie englisches w, als Vokal wie u', 'wakha (okay)'],
  ['ء', '2', 'kurzer Stimmabsatz wie in „be-achten“', 'l-3a2ila (Familie)']
];
// [Deutsch, Darija Chat, Darija DMG, Französisch, Beispiel Chat, Beispiel DMG, Beispiel Französisch]
const BAU = [
  ['Ich möchte …', 'bghit …', 'bġīt …', 'Je voudrais …', 'bghit atay.', 'bġīt atāy.', 'Je voudrais un thé.'],
  ['Gibt es …?', 'wach kayn …?', 'wāš kāyǝn …?', 'Il y a … ?', 'wach kayn lma?', 'wāš kāyǝn l-mā?', 'Il y a de l’eau ?'],
  ['Wo ist …?', 'fin kayn …?', 'fīn kāyǝn …?', 'Où est … ?', 'fin kayna l-mdina?', 'fīn kāyna l-mdīna?', 'Où est la médina ?'],
  ['Wie viel kostet …?', 'bch7al …?', 'bǝšḥāl …?', 'Combien coûte … ?', 'bch7al hada?', 'bǝšḥāl hāda?', 'C’est combien ?'],
  ['Ich brauche …', 'khassni …', 'ḫaṣṣni …', 'J’ai besoin de …', 'khassni tbib.', 'ḫaṣṣni ṭbīb.', 'J’ai besoin d’un médecin.'],
  ['Hast du …?', 'wach 3endek …?', 'wāš ʿǝndǝk …?', 'Vous avez … ?', 'wach 3endek sarf?', 'wāš ʿǝndǝk ṣarf?', 'Vous avez de la monnaie ?'],
  ['Darf ich …?', 'wach momkin …?', 'wāš mumkin …?', 'Je peux … ?', 'wach momkin nsawwer?', 'wāš mumkin nṣawwǝr?', 'Je peux prendre une photo ?'],
  ['Ich mag …', 'kanbghi …', 'kanbġi …', 'J’aime …', 'kanbghi l-meghrib.', 'kanbġi l-maġrib.', 'J’aime le Maroc.']
];
const PRON = [
  ['ich', 'ana', 'أنا', 'je', 'āna'], ['du (zu einem Mann)', 'nta', 'نتا', 'tu / vous', 'nta'], ['du (zu einer Frau)', 'nti', 'نتي', 'tu / vous', 'nti'],
  ['er', 'howa', 'هو', 'il', 'huwa'], ['sie (eine Frau)', 'hiya', 'هي', 'elle', 'hiya'], ['wir', '7na', 'حنا', 'nous', 'ḥna'], ['ihr', 'ntouma', 'نتوما', 'vous', 'ntūma'], ['sie (mehrere)', 'homa', 'هوما', 'ils / elles', 'hūma']
];
function initBasics() {
  $('g-laute-t').innerHTML = LAUTE.map(([a, t, h, ex], i) => `<tr><td class="ar" lang="ar" style="font-size:24px;color:var(--sup)">${a}</td><td>${esc(t)}</td><td>${esc(LAUTE_DMG[i])}</td><td>${esc(h)}</td><td>${esc(ex)}</td></tr>`).join('');
  const d = dmg();
  $('g-bau-t').innerHTML = BAU.map(([de, dj, djd, fr, ex, exd, exf]) => `<tr><td>${esc(de)}</td><td><b class="ex">${esc(d ? djd : dj)}</b></td><td>${esc(fr)}</td><td class="note" style="font-size:15px">${esc(d ? exd : ex)} – ${esc(exf)}</td></tr>`).join('');
  $('g-pron-t').innerHTML = PRON.map(([de, dj, ar, fr, djd]) => `<tr><td>${esc(de)}</td><td><b class="ex">${esc(d ? djd : dj)}</b></td><td class="ar" lang="ar" style="font-size:19px">${esc(ar)}</td><td>${esc(fr)}</td></tr>`).join('');
}

// ---------- numbers ----------
const DU = [null, ['wa7ed', 'واحد', 'wāḥǝd'], ['jouj', 'جوج', 'žūž'], ['tlata', 'تلاتة', 'tlāta'], ['rb3a', 'ربعة', 'rǝbʿa'], ['khamsa', 'خمسة', 'ḫamsa'], ['stta', 'ستة', 'sǝtta'], ['sb3a', 'سبعة', 'sǝbʿa'], ['tmenya', 'تمنية', 'tmǝnya'], ['tes3oud', 'تسعود', 'tǝsʿūd']];
const DUC = [null, ['wa7ed', 'واحد', 'wāḥǝd'], ['tnin', 'تنين', 'tnīn'], ['tlata', 'تلاتة', 'tlāta'], ['rb3a', 'ربعة', 'rǝbʿa'], ['khamsa', 'خمسة', 'ḫamsa'], ['stta', 'ستة', 'sǝtta'], ['sb3a', 'سبعة', 'sǝbʿa'], ['tmenya', 'تمنية', 'tmǝnya'], ['ts3a', 'تسعة', 'tǝsʿa']];
const DTEEN = [['3achra', 'عشرة', 'ʿašra'], ['7dach', 'حداش', 'ḥḍāš'], ['tnach', 'طناش', 'ṭnāš'], ['tlatach', 'تلطاش', 'tlǝṭṭāš'], ['rb3tach', 'ربعطاش', 'rbǝʿṭāš'], ['khmstach', 'خمسطاش', 'ḫmǝsṭāš'], ['sttach', 'سطاش', 'sǝṭṭāš'], ['sb3tach', 'سبعطاش', 'sbǝʿṭāš'], ['tmntach', 'تمنطاش', 'tmǝnṭāš'], ['ts3tach', 'تسعطاش', 'tsǝʿṭāš']];
const DTENS = [null, null, ['3echrin', 'عشرين', 'ʿǝšrīn'], ['tlatin', 'تلاتين', 'tlātīn'], ['rb3in', 'ربعين', 'rbʿīn'], ['khamsin', 'خمسين', 'ḫamsīn'], ['sttin', 'ستين', 'sǝttīn'], ['sb3in', 'سبعين', 'sǝbʿīn'], ['tmanin', 'تمانين', 'tmānīn'], ['ts3in', 'تسعين', 'tǝsʿīn']];
const DH = [null, ['mya', 'مية', 'mya'], ['mitin', 'ميتين', 'mitīn'], ['tlt mya', 'تلت مية', 'tlǝt mya'], ['rb3 mya', 'ربع مية', 'rbǝʿ mya'], ['khms mya', 'خمس مية', 'ḫǝms mya'], ['stt mya', 'ست مية', 'sǝtt mya'], ['sb3 mya', 'سبع مية', 'sbǝʿ mya'], ['tmn mya', 'تمن مية', 'tmǝn mya'], ['ts3 mya', 'تسع مية', 'tsǝʿ mya']];
function dj99(n) {
  if (n < 10) return DU[n];
  if (n < 20) return DTEEN[n - 10];
  const t = Math.floor(n / 10), u = n % 10;
  if (!u) return DTENS[t];
  return [DUC[u][0] + ' w ' + DTENS[t][0], DUC[u][1] + ' و' + DTENS[t][1], DUC[u][2] + ' u ' + DTENS[t][2]];
}
function djNum(n) {
  if (n === 1000) return ['alf', 'ألف', 'alf'];
  const h = Math.floor(n / 100), r = n % 100;
  if (!h) return dj99(r);
  if (!r) return DH[h];
  const x = dj99(r);
  return [DH[h][0] + ' w ' + x[0], DH[h][1] + ' و' + x[1], DH[h][2] + ' u ' + x[2]];
}
const FU = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf'];
const FT = { 2: 'vingt', 3: 'trente', 4: 'quarante', 5: 'cinquante', 6: 'soixante' };
function fr99(n) {
  if (n < 20) return FU[n];
  const t = Math.floor(n / 10), u = n % 10;
  if (t <= 6) return FT[t] + (u === 0 ? '' : u === 1 ? ' et un' : '-' + FU[u]);
  if (t === 7) return 'soixante' + (u === 1 ? ' et onze' : '-' + FU[10 + u]);
  if (t === 8) return u === 0 ? 'quatre-vingts' : 'quatre-vingt-' + FU[u];
  return 'quatre-vingt-' + FU[10 + u];
}
function frNum(n) {
  if (n === 1000) return 'mille';
  const h = Math.floor(n / 100), r = n % 100;
  if (!h) return fr99(r);
  const hs = h === 1 ? 'cent' : FU[h] + ' cent' + (r ? '' : 's');
  return r ? hs + ' ' + fr99(r) : hs;
}
const COMMON = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 60, 70, 75, 80, 90, 100, 120, 150, 180, 200, 250, 300, 350, 400, 450, 500, 600, 750, 800, 1000];
let nq = null, nPhase = 'ask', nTyped = '', nSess = [0, 0];
function nNew() {
  const n = Math.random() < .65 ? pick(COMMON) : 1 + (Math.random() * 999 | 0);
  nq = n; nPhase = 'ask'; nTyped = '';
  renderNum();
  if (S.set.nmode === 'hear') sayNum();
}
const nWords = () => S.set.nlang === 'fr' ? [frNum(nq), frNum(nq) + ' dirhams'] : djNum(nq);
function sayNum() { const w = nWords(); speak(S.set.nlang === 'fr' ? w[1] : w[1] + ' درهم', S.set.nlang); }
function renderNum() {
  const el = $('ncard'), w = nWords(), hear = S.set.nmode === 'hear', canHear = !!(tts || hasSynth);
  const words = S.set.nlang === 'fr' ? `<p class="sub" style="margin:0;color:var(--pri)">${esc(w[0])} dirhams</p>` : `<p class="sub" style="margin:0;color:var(--pri);font-weight:700">${dmg() ? esc(w[2]) + ' dǝrhǝm' : esc(w[0]) + ' derham'}</p><p class="arbig ar" lang="ar" style="font-size:26px">${esc(w[1])} درهم</p>`;
  const ryal = `<p class="note" style="margin:0">In Rial: ${(nq * 20).toLocaleString('de-DE')} Rial</p>`;
  let h = `<div class="meta"><span class="tag l">${LANG[S.set.nlang]}</span><span>Diese Runde: ${nSess[0]} von ${nSess[1]}</span></div>`;
  if (hear && !canHear) h += `<p>In diesem Browser gibt es keine Sprachausgabe. Wähle „Zahl sehen, Wort sagen“.</p>`;
  else if (hear) {
    h += `<div class="row">${`<button class="btn" id="n-say" type="button">${SPK.replace('<svg', '<svg style="width:20px;height:20px;fill:var(--pri);vertical-align:-4px;margin-right:6px"')}Nochmal anhören</button>`}</div>
      <label for="n-ans" class="note">Welcher Preis war das? (in Dirham)</label>
      <input type="text" inputmode="numeric" id="n-ans" autocomplete="off" value="${esc(nTyped)}" ${nPhase === 'shown' ? 'readonly' : ''} class="${nPhase === 'shown' ? (+nTyped === nq ? 'ok' : 'no') : ''}">`;
    if (nPhase === 'ask') h += `<div class="row" style="margin-top:auto"><button class="btn pri" id="n-check" type="button">Prüfen</button><button class="btn" id="n-skip" type="button">Lösung zeigen</button></div>`;
    else h += `<p class="fb ${+nTyped === nq ? 'ok' : 'no'}" style="margin:0">${+nTyped === nq ? 'Richtig!' : 'Gesagt wurde:'}</p><p class="num">${nq} DH</p>${words}${ryal}<div class="row" style="margin-top:auto"><button class="btn pri" id="n-next" type="button">Nächster Preis</button></div>`;
  } else {
    h += `<p class="num">${nq} DH</p><p class="note" style="margin:0">Sag den Preis laut, dann deck auf.</p>`;
    if (nPhase === 'ask') h += `<div class="row" style="margin-top:auto"><button class="btn pri" id="n-reveal" type="button">Aufdecken</button></div>`;
    else h += `<div class="row">${words}${spkBtn(S.set.nlang === 'fr' ? w[1] : w[1] + ' درهم', S.set.nlang)}</div>${ryal}
      <div class="row" style="margin-top:auto"><button class="btn" id="n-no" type="button">Wusste ich nicht</button><button class="btn pri" id="n-yes" type="button">Hatte ich richtig</button></div>`;
  }
  el.innerHTML = h;
  $('n-say')?.addEventListener('click', sayNum);
  $('n-check')?.addEventListener('click', nCheck);
  $('n-skip')?.addEventListener('click', () => { nTyped = $('n-ans').value; nFinish(false); });
  $('n-next')?.addEventListener('click', nNew);
  $('n-reveal')?.addEventListener('click', () => { nPhase = 'shown'; renderNum(); });
  $('n-yes')?.addEventListener('click', () => { nScore(true); nNew(); });
  $('n-no')?.addEventListener('click', () => { nScore(false); nNew(); });
  $('n-ans')?.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); if (nPhase === 'ask') nCheck(); else nNew(); } });
  if (nPhase === 'shown') $('n-next')?.focus({ preventScroll: true });
}
function nCheck() { nTyped = $('n-ans').value.replace(/\D/g, ''); if (!nTyped) return; nFinish(+nTyped === nq); }
function nFinish(ok) { nScore(ok); nPhase = 'shown'; renderNum(); }
function nScore(ok) {
  const k = S.set.nlang + ':' + S.set.nmode, r = S.nums[k] || [0, 0];
  r[1]++; if (ok) r[0]++; S.nums[k] = r; nSess[1]++; if (ok) nSess[0]++;
  save(); renderNumStats();
}
function renderNumStats() {
  const parts = Object.entries(S.nums).map(([k, [ok, n]]) => { const [l, m] = k.split(':'); return `${LANG[l]}, ${m === 'hear' ? 'hören' : 'sagen'}: ${Math.round(ok / n * 100)} % von ${n}`; });
  $('n-stats').textContent = parts.length ? 'Bisher: ' + parts.join(' · ') : '';
}
function initNums() {
  document.querySelectorAll('input[name=nlang],input[name=nmode]').forEach(r => r.addEventListener('change', () => { S.set[r.name] = r.value; save(true); nNew(); }));
  renderNumStats();
  nq = pick(COMMON); renderNum();
}

// =====================================================
// KULTUR
// =====================================================
function quiz(el, title, make) {
  let ok = 0, n = 0, q = null, done = false;
  const draw = () => {
    el.innerHTML = `<div class="row" style="justify-content:space-between"><b>${title}</b><span class="score">${ok} von ${n} passend</span></div>
      <p class="q" style="margin:0">${esc(q.q)}</p>
      <div class="opts" style="grid-template-columns:minmax(0,1fr);margin-top:0">${q.opts.map((o, i) => `<button class="btn${done ? (i === q.a ? ' good' : (i === q.picked ? ' wrong' : '')) : ''}" type="button" data-i="${i}" ${done ? 'disabled' : ''}>${esc(o)}</button>`).join('')}</div>
      ${done ? `<p class="fb ${q.picked === q.a ? 'ok' : 'no'}" style="margin:0">${q.picked === q.a ? 'Genau.' : 'Besser nicht.'} <span style="color:var(--ink);font-weight:400">${esc(q.why)}</span></p><div class="row"><button class="btn pri" type="button" data-n>Nächste Situation</button></div>` : ''}`;
    el.querySelectorAll('[data-i]').forEach(b => b.addEventListener('click', () => { q.picked = +b.dataset.i; done = true; n++; if (q.picked === q.a) ok++; draw(); el.querySelector('[data-n]').focus({ preventScroll: true }); }));
    el.querySelector('[data-n]')?.addEventListener('click', () => { q = make(); done = false; draw(); });
  };
  q = make(); draw();
}
function initCulture() {
  let order = shuffle(window.KQ.map((_, i) => i)), j = 0;
  quiz($('q-kultur'), 'Quiz: respektvoll unterwegs', () => {
    if (j >= order.length) { order = shuffle(order); j = 0; }
    const [q, opts, a, why] = window.KQ[order[j++]];
    return { q, opts, a, why };
  });
  document.querySelectorAll('[data-go]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); $(a.dataset.go).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }));
}

// =====================================================
// ROUTING + BOOT
// =====================================================
// =====================================================
// START
// =====================================================
let podIdx = -1;
function renderHome() {
  const p = ALL.filter(c => langs().includes(c.lang));
  const seen = p.filter(c => S.cards[c.k]).length, sure = p.filter(c => status(S.cards[c.k]) === 'sure').length;
  const due = p.filter(c => S.cards[c.k] && S.cards[c.k].d <= TODAY).length;
  $('h-today').innerHTML = seen ? `<span><b>${due}</b>heute fällig</span><span><b>${seen}</b>Phrasen gesehen</span><span><b>${sure}</b>sitzen sicher</span>` : `<span>Du startest mit dem Überlebens-Set: ${P.filter(w => w.core).length} Phrasen, mit denen du durch jeden Reisetag kommst. Pro Tag lernst du ${S.set.newPer} neue.</span>`;
  $('h-go').textContent = !seen ? 'Mit den ersten Phrasen beginnen' : due ? `Weiter üben: ${due} ${due === 1 ? 'Karte' : 'Karten'} fällig` : 'Neue Phrasen lernen';
  // phrase of the day: a random essential on every page load, new one on demand
  const core = P.filter(w => w.core && w.note && !w.dj.includes('…'));
  if (podIdx < 0 || podIdx >= core.length) podIdx = Math.random() * core.length | 0;
  const w = core[podIdx];
  $('h-pod').innerHTML = `<span class="row" style="gap:6px;justify-content:center"><span class="lbl">Satz des Tages</span>${favBtn(w)}</span><p class="dj">${esc(tr(w.dj))}</p><p class="arw ar" lang="ar">${esc(w.ar)}</p><p class="de">${esc(w.de)}</p>${w.fr ? `<p class="fr">${esc(w.fr)}</p>` : ''}<div class="row" style="justify-content:center;gap:14px">${(tts || hasSynth) ? `<span class="row" style="gap:4px">${spkBtn(sayOf(w, 'dj'), 'dj', 'Darija anhören')}<span class="note">DJ</span></span>${w.fr ? `<span class="row" style="gap:4px">${spkBtn(sayOf(w, 'fr'), 'fr', 'Französisch anhören')}<span class="note">FR</span></span>` : ''}` : ''}</div><button class="btn sm" type="button" id="h-new">Anderer Satz</button>`;
  $('h-new').addEventListener('click', () => { const old = podIdx; while (core.length > 1 && podIdx === old) podIdx = Math.random() * core.length | 0; stopSpeech(); renderHome(); $('h-new').focus({ preventScroll: true }); });
  const T = [
    ['#ueben', 'Üben', 'Karteikarten mit Wiederholung, in Darija, Französisch oder beidem. Das Überlebens-Set kommt zuerst.', `${seen} von ${p.length} gesehen`, 'Zum Training'],
    ['#sprachfuehrer', 'Sprachführer', 'Alle Phrasen nach Situationen zum Nachschlagen und Anhören, dazu Dialoge aus Souk, Taxi und Teestube.', `${P.length} Phrasen · ${window.DIA.length} Dialoge`, 'Nachschlagen'],
    ['#grundlagen', 'Aussprache & Zahlen', 'Wie man Darija liest, acht Satzbausteine für fast alles und ein Preistrainer für den Souk.', 'Preise hören und sagen', 'Grundlagen ansehen'],
    ['#kultur', 'Kultur & Respekt', 'Sprachen des Landes, Begegnung, Gastfreundschaft, Handeln, Glaube und Ramadan. Mit Quiz.', `${window.KQ.length} Situationen im Quiz`, 'Weiterlesen']
  ];
  $('h-tiles').innerHTML = T.map(([href, t, d, fig, go]) => `<a class="tile" href="${href}"><h3>${t}</h3><p>${d}</p><span class="fig">${esc(fig)}</span><span class="go">${go} →</span></a>`).join('');
}
let view = 'start';
const VIEWS = ['start', 'ueben', 'sprachfuehrer', 'grundlagen', 'kultur'];
function route() {
  const h = location.hash.slice(1);
  view = VIEWS.includes(h) ? h : 'start';
  VIEWS.forEach(v => $('v-' + v).classList.toggle('on', v === view));
  $('v-start-2').hidden = view !== 'start';
  if (view === 'start') renderHome();
  scrollTo(0, 0);
  document.querySelectorAll('#nav a').forEach(a => { if (a.getAttribute('href') === '#' + view) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
}
addEventListener('hashchange', () => { stopSpeech(); route(); });

$('reset').addEventListener('click', () => { $('dlg').hidden = false; $('dlg-no').focus(); });
$('dlg-no').addEventListener('click', () => { $('dlg').hidden = true; });
$('dlg-yes').addEventListener('click', () => {
  const set = S.set; S = fresh(); S.set = set; S.upd = Date.now();
  save(); clearTimeout(saveT); pushDb();
  $('dlg').hidden = true; extraNew = 0; buildQueue(); next(); renderStats(); renderLevels(); renderNumStats();
});
setInterval(() => { const t = localDay(); if (t !== TODAY) { TODAY = t; renderStats(); } }, 60000);

// fold/unfold with a height animation (details elements open and close instantly otherwise)
document.querySelectorAll('details.fold').forEach(d => {
  const body = d.querySelector('.fold-body'); let anim = null;
  d.classList.toggle('on', d.open);
  d.querySelector('summary').addEventListener('click', e => {
    e.preventDefault();
    const opening = !d.classList.contains('on');
    d.classList.toggle('on', opening);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { d.open = opening; return; }
    const from = anim ? body.getBoundingClientRect().height : (opening ? 0 : body.offsetHeight);
    anim?.cancel();
    if (opening) d.open = true;
    const to = opening ? body.scrollHeight : 0;
    anim = body.animate([{ height: from + 'px', opacity: opening ? 0 : 1 }, { height: to + 'px', opacity: opening ? 1 : 0 }], { duration: 280, easing: 'cubic-bezier(.2,.7,.2,1)' });
    anim.onfinish = () => { anim = null; if (!opening) d.open = false; };
  });
});
bindSettings(); renderStats(); renderLevels(); buildQueue(); next();
initPf(); initBasics(); initNums(); initCulture(); route();
connect();
// offline use as an installable app (not available inside the claude.ai viewer, which is fine)
if ('serviceWorker' in navigator && self === top && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});

async function connect() {
  const cl = window.claude; if (!cl || !cl.use) return;
  cl.use('tts').then(t => { if (t) { tts = t; renderCard(); renderDias(); renderPf(); renderNum(); if (view === 'start') renderHome(); } }).catch(() => {});
  try {
    const [db, user] = await Promise.all([cl.use('db'), cl.use('user')]);
    if (!db || !user) return;
    const id = await user.id(); if (!id) return;
    const ref = db.doc('data/users/' + id + '/progress');
    const snap = await ref.get();
    if (snap.exists) {
      try {
        const remote = JSON.parse(snap.data().json), before = JSON.stringify(S);
        S = merge(S, remote);
        if (JSON.stringify(S) !== before) { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} syncSettings(); renderStats(); renderLevels(); renderNumStats(); buildQueue(); next(); renderDias(); renderPf(); initBasics(); }
      } catch (e) {}
    }
    dbRef = ref;
    $('sync').textContent = 'Fortschritt ist in deinem Claude-Konto gespeichert.';
    if (!snap.exists && Object.keys(S.cards).length) pushDb();
  } catch (e) {}
}
}
