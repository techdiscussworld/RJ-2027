/* ==========================================================================
   Ramadan Journey 2027 — Plain JavaScript Application Logic
   Zero frameworks / Zero build step. Drop-in ready for any static website.
   ========================================================================== */
(function () {
  const C = window.RJ_CONSTANTS;
  const H = window.RJ_HELPERS;
  const DAYS = window.RJ_DAYS;
  const CURATED_VOICES = window.RJ_CURATED_VOICES || [];
  const ATMO = window.RJ_ATMOSPHERE;

  const LS_KEY = 'rqw_standalone_v1';
  const LS_SESSION = 'rqw_standalone_session_v1';
  const LS_VOICES = 'rqw_standalone_voices_v1';
  const PRAYER_CACHE = 'rqw_prayer_v1_';

  const DEFAULT_CITY = C.CITY_PRESETS[2]; // London

  function createInitialState() {
    const lit = {};
    for (let i = 1; i <= 11; i++) if (i !== 9) lit[i] = true;
    return {
      day: 1,
      skyMode: 'night',
      scriptIdx: 0,
      cdMode: 'iftar',
      reciterId: C.RECITERS[0].id,
      displayName: '',
      contact: '',
      niyyah: '',
      sincereChecked: false,
      hasRegistered: false,
      cityName: DEFAULT_CITY.name,
      lat: DEFAULT_CITY.lat,
      lng: DEFAULT_CITY.lng,
      calcMethod: DEFAULT_CITY.method,
      lit,
      progress: {},
      reflections: {},
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (!raw) return createInitialState();
      const parsed = JSON.parse(raw);
      return Object.assign(createInitialState(), parsed, {
        lit: parsed.lit && typeof parsed.lit === 'object' ? parsed.lit : {},
        progress: parsed.progress && typeof parsed.progress === 'object' ? parsed.progress : {},
        reflections: parsed.reflections && typeof parsed.reflections === 'object' ? parsed.reflections : {},
      });
    } catch {
      return createInitialState();
    }
  }

  function saveState() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch {}
  }

  function loadSession() {
    try { return JSON.parse(localStorage.getItem(LS_SESSION) || 'null'); } catch { return null; }
  }

  function saveSession(sess) {
    try {
      if (sess) localStorage.setItem(LS_SESSION, JSON.stringify(sess));
      else localStorage.removeItem(LS_SESSION);
    } catch {}
  }

  function loadUserVoices() {
    try { return JSON.parse(localStorage.getItem(LS_VOICES) || '[]'); } catch { return []; }
  }

  function saveUserVoices(list) {
    try { localStorage.setItem(LS_VOICES, JSON.stringify(list)); } catch {}
  }

  // Runtime state
  let state = loadState();
  let session = loadSession(); // { email: string } | null
  let userVoices = loadUserVoices();
  let visibleBreaths = 1;
  let openWordIdx = null;
  let toastTimer = null;
  let timings = fallbackTimings(state.cityName, state.calcMethod);
  let cdTimer = null;

  // Match drill runtime state
  let rightOrder = [2, 0, 1];
  let matched = {};
  let activeLeft = null;
  let dragging = false;
  let dragPoint = null;
  let hoverRight = null;
  let wrongFlash = null;
  let matchMsg = '';

  // Audio & Breeze
  const ayahAudio = document.getElementById('ayahAudio');
  let audioLoop = false;
  let audioPlaying = false;
  let breezeOn = false;
  let audioCtx = null;
  let breezeGain = null;

  // DOM helpers
  const $ = (id) => document.getElementById(id);

  function getDayContent(d) {
    return DAYS.find((x) => x.day === d) || DAYS[0];
  }

  function getDayProg(d) {
    return state.progress[d] || { w: 0, r: 0, a: 0, b: 0 };
  }

  function calcPct(p) {
    return (p.w ? 20 : 0) + (p.r ? 20 : 0) + (p.a ? 30 : 0) + (p.b ? 30 : 0);
  }

  function isDarkSky() {
    if (state.skyMode === 'night') return true;
    if (state.skyMode === 'dawn') return false;
    const hr = new Date().getHours();
    return hr >= 19 || hr < 5;
  }

  function showToast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2700);
  }

  function applyTheme() {
    const dark = isDarkSky();
    const wk = H.weekForDay(state.day);
    const pal = (dark ? C.SKY_NIGHT : C.SKY_DAWN)[wk];
    const script = C.SCRIPTS[state.scriptIdx % C.SCRIPTS.length];
    const root = document.documentElement;
    root.dataset.dark = dark ? '1' : '0';
    root.style.setProperty('--sky1', pal[0]);
    root.style.setProperty('--sky2', pal[1]);
    root.style.setProperty('--sky3', pal[2]);
    root.style.setProperty('--hero-ar', script.css);

    ['gateArHero', 'mainArHero'].forEach((id) => {
      const el = $(id);
      if (el) el.dataset.script = script.id;
    });
  }

  // ---- AlAdhan Prayer Times ----
  function todayKey() {
    const n = new Date();
    return n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0') + '-' + String(n.getDate()).padStart(2, '0');
  }

  function fallbackTimings(cityName, methodId) {
    const m = C.CALC_METHODS.find((x) => x.id === methodId);
    return { fajr: '05:05', maghrib: '18:18', source: 'default', fetchedDate: todayKey(), cityName: cityName || 'Default', methodName: m ? m.name : 'MWL' };
  }

  function cleanTime(raw) {
    if (!raw) return null;
    const match = raw.match(/(\d{1,2}):(\d{2})/);
    return match ? match[1].padStart(2, '0') + ':' + match[2] : null;
  }

  async function refreshTimings() {
    const dateStr = todayKey();
    const key = PRAYER_CACHE + dateStr + '_' + state.lat.toFixed(2) + '_' + state.lng.toFixed(2) + '_' + state.calcMethod;
    try {
      const cached = JSON.parse(localStorage.getItem(key) || 'null');
      if (cached && cached.fajr && cached.maghrib && cached.fetchedDate === dateStr) {
        timings = Object.assign({}, cached, { cityName: state.cityName });
        updateCountdown();
        return;
      }
    } catch {}
    try {
      const url = 'https://api.aladhan.com/v1/timings?latitude=' + encodeURIComponent(state.lat.toFixed(4)) +
        '&longitude=' + encodeURIComponent(state.lng.toFixed(4)) + '&method=' + encodeURIComponent(state.calcMethod);
      const res = await fetch(url);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const json = await res.json();
      const t = json && json.data && json.data.timings;
      const fajr = cleanTime(t && t.Fajr);
      const maghrib = cleanTime(t && t.Maghrib);
      if (!fajr || !maghrib) throw new Error('incomplete');
      const m = C.CALC_METHODS.find((x) => x.id === state.calcMethod);
      timings = { fajr, maghrib, source: 'AlAdhan', fetchedDate: dateStr, cityName: state.cityName, methodName: m ? m.name : 'MWL' };
      try { localStorage.setItem(key, JSON.stringify(timings)); } catch {}
    } catch {
      timings = fallbackTimings(state.cityName, state.calcMethod);
    }
    updateCountdown();
  }

  function updateCountdown() {
    const now = new Date();
    let target = new Date(now);
    let label = '';
    if (state.cdMode === 'midnight') {
      target.setHours(24, 0, 0, 0);
      label = 'Midnight';
    } else {
      const hhmm = state.cdMode === 'sehar' ? timings.fajr : timings.maghrib;
      const parts = hhmm.split(':');
      target.setHours(Number(parts[0]) || 0, Number(parts[1]) || 0, 0, 0);
      if (target.getTime() <= now.getTime()) target.setDate(target.getDate() + 1);
      label = (state.cdMode === 'sehar' ? 'Sehar ' : 'Iftar ') + hhmm;
    }
    const diff = Math.max(0, Math.floor((target.getTime() - now.getTime()) / 1000));
    const hh = String(Math.floor(diff / 3600)).padStart(2, '0');
    const mm = String(Math.floor((diff % 3600) / 60)).padStart(2, '0');
    const ss = String(diff % 60).padStart(2, '0');
    $('cdClock').textContent = hh + ':' + mm + ':' + ss;
    $('cdCityLabel').textContent = timings.cityName + ' · ' + label + ' (' + timings.source + ')';
    document.querySelectorAll('.cd-toggle button').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.cd === state.cdMode);
    });
  }

  // ---- Mushaf Markup ----
  function tazhibSvg() {
    return '<svg class="tazhib-frame" viewBox="0 0 240 220" preserveAspectRatio="none" aria-hidden="true">' +
      '<rect x="2" y="2" width="236" height="216" rx="4" fill="none" stroke="#B68020" stroke-width="1.4" stroke-opacity=".75"/>' +
      '<rect x="6" y="6" width="228" height="208" rx="2" fill="none" stroke="#1F4A5C" stroke-width=".9" stroke-opacity=".58"/>' +
      '<rect x="9" y="9" width="222" height="202" rx="1" fill="none" stroke="#B68020" stroke-width=".6" stroke-opacity=".55"/>' +
      '<path d="M2,18 Q18,18 18,2 M222,2 Q222,18 238,18 M2,202 Q18,202 18,218 M222,218 Q222,202 238,202" fill="none" stroke="#B68020" stroke-width="1.2" stroke-opacity=".8"/>' +
      '<circle cx="11" cy="11" r="2.2" fill="#1F4A5C" fill-opacity=".65"/><circle cx="229" cy="11" r="2.2" fill="#1F4A5C" fill-opacity=".65"/>' +
      '<circle cx="11" cy="209" r="2.2" fill="#1F4A5C" fill-opacity=".65"/><circle cx="229" cy="209" r="2.2" fill="#1F4A5C" fill-opacity=".65"/></svg>';
  }

  function rosetteHtml(num) {
    return '<span class="ayah-rosette" aria-label="Ayah ' + num + '">' +
      '<svg viewBox="0 0 36 36"><path d="M18 1 L21 5.5 L26.5 4 L27 9.5 L32 12 L29 18 L32 24 L27 26.5 L26.5 32 L21 30.5 L18 35 L15 30.5 L9.5 32 L9 26.5 L4 24 L7 18 L4 12 L9 9.5 L9.5 4 L15 5.5 Z" fill="rgba(222,178,78,.22)" stroke="#A86E10" stroke-width="1.2"/>' +
      '<circle cx="18" cy="18" r="10.2" fill="#FBF5E6" stroke="#1F4A5C" stroke-width=".9"/></svg>' +
      '<b>' + H.toArabicDigits(num) + '</b></span>';
  }

  function rehalSvg() {
    return '<div class="mushaf-rehal" aria-hidden="true"><svg viewBox="0 0 460 66">' +
      '<ellipse cx="230" cy="61" rx="188" ry="4.5" fill="rgba(0,0,0,0.34)"/>' +
      '<path d="M110,4 L230,22 L350,4 L360,12 L252,32 L386,58 L358,58 L230,36 L102,58 L74,58 L208,32 L100,12 Z" fill="url(#rehalBack)"/>' +
      '<path d="M26,4 L230,24 L434,4 L444,12 L262,33 L394,59 L360,59 L230,36 L100,59 L66,59 L198,33 L16,12 Z M118,52 Q132,37 148,52 Z M312,52 Q328,37 342,52 Z" fill="url(#rehalFront)" fill-rule="evenodd" stroke="#C79232" stroke-width="1" stroke-opacity=".55"/>' +
      '<circle cx="230" cy="31" r="8.5" fill="url(#brassGrad)" stroke="#4A270B" stroke-width="1"/>' +
      '<circle cx="230" cy="31" r="5" fill="#4E2A0F"/>' +
      '<path d="M230,24 L232,29 L237,31 L232,33 L230,38 L228,33 L223,31 L228,29 Z" fill="#FFE69A"/>' +
      '<rect x="64" y="56.5" width="38" height="3.5" rx="1.5" fill="url(#brassGrad)"/>' +
      '<rect x="358" y="56.5" width="38" height="3.5" rx="1.5" fill="url(#brassGrad)"/></svg></div>';
  }

  function renderMushaf(content, isOdd, isKhushoo) {
    return '<div class="mushaf-wrap ' + (isOdd ? 'qadr ' : '') + (isKhushoo ? 'is-khushoo' : '') + '">' +
      '<div class="mushaf-aura"></div>' +
      '<div class="mushaf-book">' +
      '<span class="leather-corner tl"></span><span class="leather-corner tr"></span>' +
      '<span class="leather-corner bl"></span><span class="leather-corner br"></span>' +
      '<div class="mushaf-stack"><div class="mushaf-spread">' +
      '<div class="m-ribbon-wrap" aria-hidden="true"><div class="m-ribbon"><span>' + content.day + '</span></div><div class="m-tassel"></div></div>' +
      '<div class="m-page left">' + tazhibSvg() + '<div style="position:relative;z-index:1;">' +
      '<div class="m-unwan">Meaning</div>' +
      '<p class="m-meaning">' + H.escapeHtml(content.en) + '</p>' +
      '<div class="m-orn">✦</div>' +
      '<div class="m-ref">' + H.escapeHtml(content.ref) + '</div></div></div>' +
      '<div class="m-page right">' + tazhibSvg() + '<div style="position:relative;z-index:1;">' +
      '<div class="m-unwan">Al-Qur’ān · Day ' + content.day + '</div>' +
      '<div class="m-ayah-ar" lang="ar">' + H.escapeHtml(content.ar) + ' ' + rosetteHtml(content.ayahNumber) + '</div>' +
      '<div class="m-surah-caption">Surah ' + H.escapeHtml(content.surahName) + ' · ' + H.escapeHtml(content.theme) + '</div></div></div>' +
      '</div></div></div>' + rehalSvg() + '</div>';
  }

  // ---- Audio Player ----
  function loadAyahAudio(content) {
    const rec = C.RECITERS.find((r) => r.id === state.reciterId) || C.RECITERS[0];
    const url = H.buildEveryAyahUrl(content.surahNumber, content.ayahNumber, rec.folder);
    ayahAudio.pause();
    audioPlaying = false;
    $('btnAudioPlay').textContent = '▶';
    $('audioLabel').textContent = 'Recitation · ' + content.ref;
    $('audioCur').textContent = '0:00';
    $('audioDur').textContent = '0:00';
    $('audioScrub').value = 0;
    $('audioErr').hidden = true;
    ayahAudio.src = url;
    ayahAudio.loop = audioLoop;
    ayahAudio.load();
  }

  // ---- Opening Ritual ----
  function triggerOpening() {
    const c = $('openingCurtain');
    const wk = H.weekForDay(state.day);
    $('openingTitle').textContent = state.day === 30 ? 'Day 30 has opened' : 'Day ' + state.day + ' has opened';
    $('openingSub').textContent = H.moonPhaseName(state.day) + ' · ' + C.WEEK_NAMES[wk];
    c.hidden = false;
    c.style.animation = 'none';
    void c.offsetWidth;
    c.style.animation = '';
    setTimeout(() => { c.hidden = true; }, 3550);
  }

  // ---- Ember Animation ----
  function flyEmberToLantern(dayNum) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const bar = $('progressBar');
    const target = document.querySelector('.ln[data-day="' + dayNum + '"]');
    if (!bar || !target) return;
    const br = bar.getBoundingClientRect();
    const tr = target.getBoundingClientRect();
    const emb = document.createElement('div');
    emb.className = 'ember';
    emb.style.left = (br.right - 7) + 'px';
    emb.style.top = (br.top + br.height / 2 - 7) + 'px';
    document.body.appendChild(emb);
    requestAnimationFrame(() => {
      emb.style.transform = 'translate(' + (tr.left + tr.width / 2 - br.right) + 'px,' + (tr.top + tr.height * 0.42 - (br.top + br.height / 2)) + 'px) scale(0.75)';
    });
    setTimeout(() => {
      emb.style.opacity = '0';
      target.classList.add('ignite');
      setTimeout(() => { emb.remove(); target.classList.remove('ignite'); }, 950);
    }, 1020);
  }

  function markProgress(field, toastText) {
    const d = state.day;
    const cur = Object.assign({}, getDayProg(d));
    cur[field] = 1;
    state.progress[d] = cur;
    let litNow = false;
    if (calcPct(cur) === 100 && !state.lit[d]) {
      state.lit[d] = true;
      litNow = true;
    }
    saveState();
    renderProgress();
    renderLanterns();
    renderConstellation();
    if (litNow) {
      flyEmberToLantern(d);
      showToast('Day ' + d + '’s lantern is lit. Mubarak.');
    } else if (toastText) {
      showToast(toastText);
    }
  }

  // ---- Render Sub-sections ----
  function renderProgress() {
    const prog = getDayProg(state.day);
    const pct = calcPct(prog);
    $('pctLabel').textContent = pct + '%';
    $('progressFill').style.width = pct + '%';
    $('pctCopy').textContent =
      pct === 0 ? 'Watch, read and answer to fill the bar — and light today’s lantern.'
        : pct < 100 ? 'Growing. Each quiet step adds to your understanding.'
          : 'You’ve taken in today’s explanation. Mubarak — today’s lantern is lit.';
    const content = getDayContent(state.day);
    const wb = $('btnWatchEmbed');
    if (wb) wb.textContent = prog.w ? '✓ Video watched' : 'I’ve watched the video';
    const slotBtn = $('btnWatchPlaceholder');
    if (slotBtn) slotBtn.textContent = prog.w ? '✓ Watched' : 'I’ve watched it';
    $('btnMarkRead').textContent = prog.r ? '✓ Read complete' : 'I’ve read it';
    $('embedWatchBtnWrap').hidden = !content.youtubeId;
  }

  function renderReadAlong(content) {
    const list = $('breathList');
    list.innerHTML = '';
    content.breaths.slice(0, visibleBreaths).forEach((line) => {
      const p = document.createElement('p');
      p.className = 'breath-line';
      p.textContent = line;
      list.appendChild(p);
    });
    $('btnNextBreath').disabled = visibleBreaths >= content.breaths.length;
    $('btnShowAllBreaths').disabled = visibleBreaths >= content.breaths.length;

    const chips = $('wordChips');
    chips.innerHTML = '';
    content.words.forEach((w, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'word-chip' + (openWordIdx === i ? ' open' : '');
      btn.innerHTML = '<span class="ar-sm" lang="ar">' + H.escapeHtml(w.ar) + '</span><span>' + H.escapeHtml(w.tr) + '</span>';
      btn.onclick = () => {
        openWordIdx = openWordIdx === i ? null : i;
        renderReadAlong(content);
      };
      chips.appendChild(btn);
    });

    const drawer = $('wordDrawer');
    if (openWordIdx !== null && content.words[openWordIdx]) {
      const w = content.words[openWordIdx];
      drawer.hidden = false;
      drawer.innerHTML =
        '<div class="row-between"><div><span class="font-ar-mushaf text-gold" style="font-size:28px;margin-right:8px;" lang="ar">' + H.escapeHtml(w.ar) +
        '</span><strong>' + H.escapeHtml(w.tr) + '</strong> <span class="text-mut">— ' + H.escapeHtml(w.en) + '</span></div>' +
        '<span class="font-display text-gold" style="font-size:10.5px;letter-spacing:.12em;text-transform:uppercase;">' + H.escapeHtml(w.root) + '</span></div>' +
        '<p class="text-mut" style="font-size:13.5px;margin:8px 0 0;">' + H.escapeHtml(w.hint) + '</p>' +
        '<button type="button" class="btn-ghost btn-sm" style="margin-top:10px;" id="btnSpeakWord">Hear word</button>';
      $('btnSpeakWord').onclick = () => {
        if ('speechSynthesis' in window) {
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(w.tr);
          u.rate = 0.82;
          window.speechSynthesis.speak(u);
        } else {
          showToast(w.tr + ' — means “' + w.en + '”');
        }
      };
    } else {
      drawer.hidden = true;
    }
  }

  // ---- Wire Matching Drill ----
  function initMatchForDay(content) {
    const perms = [[2, 0, 1], [1, 2, 0], [2, 1, 0], [1, 0, 2]];
    rightOrder = perms[content.day % perms.length];
    const prog = getDayProg(content.day);
    activeLeft = null;
    dragging = false;
    dragPoint = null;
    hoverRight = null;
    if (prog.b) {
      matched = {};
      rightOrder.forEach((pIdx, vRi) => { matched[pIdx] = vRi; });
      matchMsg = 'Every word connected cleanly. Gently done.';
    } else {
      matched = {};
      matchMsg = '';
    }
  }

  function bezierPath(x1, y1, x2, y2) {
    const dx = Math.max(36, Math.abs(x2 - x1) * 0.52);
    return 'M ' + x1.toFixed(1) + ' ' + y1.toFixed(1) + ' C ' + (x1 + dx).toFixed(1) + ' ' + y1.toFixed(1) + ', ' + (x2 - dx).toFixed(1) + ' ' + y2.toFixed(1) + ', ' + x2.toFixed(1) + ' ' + y2.toFixed(1);
  }

  function anchorCenter(el) {
    const stage = $('matchStage');
    if (!stage || !el) return null;
    const sr = stage.getBoundingClientRect();
    const er = el.getBoundingClientRect();
    return { x: er.left - sr.left + er.width / 2, y: er.top - sr.top + er.height / 2 };
  }

  function drawMatchWires() {
    const svg = $('matchSvg');
    if (!svg) return;
    let html = '';
    Object.keys(matched).forEach((liStr) => {
      const li = Number(liStr);
      const ri = matched[li];
      const a = anchorCenter(document.querySelector('[data-l-dot="' + li + '"]'));
      const b = anchorCenter(document.querySelector('[data-r-dot="' + ri + '"]'));
      if (a && b) {
        const d = bezierPath(a.x, a.y, b.x, b.y);
        html += '<path d="' + d + '" fill="none" stroke="var(--ac)" stroke-opacity=".35" stroke-width="7" stroke-linecap="round" filter="url(#wireGlow)"/>' +
          '<path d="' + d + '" fill="none" stroke="var(--ac)" stroke-width="2.6" stroke-linecap="round"/>' +
          '<path d="' + d + '" class="wire-locked" fill="none" stroke="#E9FFF6" stroke-opacity=".88" stroke-width="1.6" stroke-linecap="round"/>';
      }
    });
    if (wrongFlash) {
      html += '<path d="' + bezierPath(wrongFlash.x1, wrongFlash.y1, wrongFlash.x2, wrongFlash.y2) + '" class="wire-wrong" fill="none" stroke="var(--bad)" stroke-width="3.2" stroke-linecap="round" filter="url(#wireGlow)"/>';
    }
    if (dragging && activeLeft !== null && dragPoint) {
      const a = anchorCenter(document.querySelector('[data-l-dot="' + activeLeft + '"]'));
      if (a) {
        let end = dragPoint;
        if (hoverRight !== null) {
          const hp = anchorCenter(document.querySelector('[data-r-dot="' + hoverRight + '"]'));
          if (hp) end = hp;
        }
        const d = bezierPath(a.x, a.y, end.x, end.y);
        html += '<path d="' + d + '" fill="none" stroke="var(--gold-bright)" stroke-opacity=".44" stroke-width="8" stroke-linecap="round" filter="url(#wireGlow)"/>' +
          '<path d="' + d + '" fill="none" stroke="var(--gold-bright)" stroke-width="3" stroke-linecap="round"/>' +
          '<circle cx="' + end.x + '" cy="' + end.y + '" r="5.5" fill="#FFF9DE" filter="url(#wireGlow)"/>';
      }
    }
    svg.innerHTML = html;
  }

  function attemptMatch(li, vRi) {
    const content = getDayContent(state.day);
    if (matched[li] !== undefined || Object.values(matched).includes(vRi)) return;
    if (rightOrder[vRi] === li) {
      matched[li] = vRi;
      activeLeft = null;
      hoverRight = null;
      if (Object.keys(matched).length === content.matchPairs.length) {
        matchMsg = 'Every word connected cleanly. Gently done.';
        markProgress('b');
      } else {
        matchMsg = 'Yes — ' + content.matchPairs[li].tr + ' means “' + content.matchPairs[li].en + '”.';
      }
      renderDrill(content);
    } else {
      const a = anchorCenter(document.querySelector('[data-l-dot="' + li + '"]'));
      const b = anchorCenter(document.querySelector('[data-r-dot="' + vRi + '"]'));
      if (a && b) {
        wrongFlash = { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
        setTimeout(() => { wrongFlash = null; drawMatchWires(); }, 560);
      }
      matchMsg = 'Not quite that thread — try another connection, zero penalty.';
      activeLeft = null;
      hoverRight = null;
      renderDrill(content);
      const rBtn = document.querySelector('[data-r-idx="' + vRi + '"]');
      if (rBtn) {
        rBtn.classList.add('wrong');
        setTimeout(() => rBtn.classList.remove('wrong'), 380);
      }
    }
  }

  function renderDrill(content) {
    const prog = getDayProg(content.day);
    $('mcqPrompt').textContent = content.mcq.prompt;
    const optsWrap = $('mcqOptions');
    optsWrap.innerHTML = '';
    content.mcq.options.forEach((opt, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isOk = prog.a && idx === content.mcq.correctIndex;
      btn.className = 'mcq-opt' + (isOk ? ' correct' : '');
      btn.innerHTML = '<span>' + H.escapeHtml(opt) + '</span>' + (isOk ? '<span class="text-ac">✓</span>' : '');
      btn.onclick = () => {
        if (idx === content.mcq.correctIndex) {
          $('mcqFeedback').textContent = content.mcq.explanation;
          markProgress('a');
          renderDrill(content);
        } else {
          btn.classList.add('wrong');
          $('mcqFeedback').textContent = 'Not that one. Try again — there’s no penalty.';
          setTimeout(() => btn.classList.remove('wrong'), 400);
        }
      };
      optsWrap.appendChild(btn);
    });
    if (prog.a) $('mcqFeedback').textContent = content.mcq.explanation;

    const lCol = $('matchLeftCol');
    const rCol = $('matchRightCol');
    lCol.innerHTML = ''; rCol.innerHTML = '';

    content.matchPairs.forEach((pair, li) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isM = matched[li] !== undefined;
      btn.className = 'match-item left' + (isM ? ' matched' : '') + (activeLeft === li ? ' active' : '');
      btn.innerHTML = '<span><span class="font-ar-mushaf text-gold" style="font-size:19px;margin-right:6px;" lang="ar">' + H.escapeHtml(pair.ar) + '</span>' + H.escapeHtml(pair.tr) + '</span><span class="match-dot" data-l-dot="' + li + '"></span>';
      btn.onpointerdown = (e) => {
        if (isM) return;
        e.preventDefault();
        activeLeft = li;
        dragging = true;
        const sr = $('matchStage').getBoundingClientRect();
        dragPoint = { x: e.clientX - sr.left, y: e.clientY - sr.top };
        renderDrill(content);
      };
      btn.onclick = () => {
        if (!isM && !dragging) {
          activeLeft = activeLeft === li ? null : li;
          renderDrill(content);
        }
      };
      lCol.appendChild(btn);
    });

    rightOrder.forEach((pIdx, vRi) => {
      const pair = content.matchPairs[pIdx];
      const isM = Object.values(matched).includes(vRi);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.rIdx = String(vRi);
      btn.className = 'match-item right' + (isM ? ' matched' : '') + (hoverRight === vRi ? ' hover' : '');
      btn.innerHTML = '<span class="match-dot" data-r-dot="' + vRi + '"></span><span>' + H.escapeHtml(pair.en) + '</span>';
      btn.onclick = () => { if (activeLeft !== null && !dragging) attemptMatch(activeLeft, vRi); };
      rCol.appendChild(btn);
    });

    $('matchMsg').textContent = matchMsg;
    $('dailyIntentionText').textContent = content.dailyIntention;
    requestAnimationFrame(drawMatchWires);
  }

  // ---- Lanterns & Constellation ----
  function miniLanternSvg(isLit) {
    return '<svg viewBox="0 0 40 68" style="width:100%;height:auto;display:block;" aria-hidden="true">' +
      '<line x1="20" y1="0" x2="20" y2="9" stroke="currentColor" stroke-width="2"/>' +
      '<path d="M13 17 Q20 7 27 17 Z" fill="currentColor"/>' +
      '<rect x="10" y="17" width="20" height="4" rx="1.5" fill="currentColor"/>' +
      '<path d="M10 21 H30 L32 42 Q32 52 20 58 Q8 52 8 42 Z" fill="' + (isLit ? 'url(#glassWarm)' : 'url(#glassDim)') + '" stroke="currentColor" stroke-width="1.8"/>' +
      '<path d="M15 21 V53 M25 21 V53" stroke="currentColor" stroke-width="1.1" opacity=".7"/>' +
      (isLit ? '<ellipse cx="20" cy="39" rx="4.5" ry="9" fill="#FFF9DA"/>' : '') +
      '<path d="M15 57 H25 L20 65 Z" fill="currentColor"/></svg>';
  }

  function renderLanterns() {
    const grid = $('lanternGrid');
    grid.innerHTML = '';
    let litCount = 0;
    for (let d = 1; d <= 30; d++) {
      const isLit = Boolean(state.lit[d]);
      if (isLit) litCount++;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.day = String(d);
      btn.className = 'ln' + (isLit ? ' on' : '') + (d === state.day ? ' now' : '');
      btn.setAttribute('aria-label', 'Day ' + d + (isLit ? ' lit' : ' waiting'));
      btn.innerHTML = miniLanternSvg(isLit) + '<span class="ln-num">' + d + '</span>';
      btn.onclick = () => openLookback(d);
      grid.appendChild(btn);
    }
    $('litCountLabel').textContent = litCount + ' of 30 lit';
  }

  function renderConstellation() {
    const card = $('constellationCard');
    card.hidden = state.day < 29;
    if (state.day < 29) return;
    const pts = [];
    for (let d = 1; d <= 30; d++) {
      pts.push({ d, x: 24 + ((d - 1) / 29) * 512, y: 92 - Math.sin(((d - 1) / 29) * Math.PI) * 44 + Math.cos(d * 1.7) * 16, isLit: Boolean(state.lit[d]) });
    }
    let svg = '';
    pts.forEach((p, idx) => {
      const n = pts[idx + 1];
      if (n && p.isLit && n.isLit) {
        svg += '<line x1="' + p.x + '" y1="' + p.y + '" x2="' + n.x + '" y2="' + n.y + '" stroke="var(--gold-bright)" stroke-opacity=".58" stroke-width="1.4"/>';
      }
    });
    pts.forEach((p) => {
      svg += '<circle cx="' + p.x + '" cy="' + p.y + '" r="' + (p.isLit ? 4.8 : 2.3) + '" fill="var(--gold-bright)" fill-opacity="' + (p.isLit ? 1 : 0.22) + '"/>';
    });
    $('constellationSvg').innerHTML = svg;
    const count = pts.filter((p) => p.isLit).length;
    $('constellationCaption').textContent = count + ' of 30 lanterns lit. The dark ones are never failures — simply days waiting softly for you.';
    const cw = $('collectedWords');
    cw.innerHTML = DAYS.filter((d) => state.lit[d.day]).slice(0, 10).map((d) => {
      const w = d.words[0];
      return '<span><span class="font-ar-mushaf text-gold" style="font-size:16px;margin-right:4px;" lang="ar">' + H.escapeHtml(w.ar) + '</span>' + H.escapeHtml(w.tr) + ' · ' + H.escapeHtml(w.en) + '</span>';
    }).join('');
  }

  let lbDay = 1;
  function openLookback(d) {
    lbDay = d;
    const c = getDayContent(d);
    $('lbTitle').textContent = 'Day ' + d + ' · ' + (d === 30 ? 'Eid Bonus Day' : H.moonPhaseName(d));
    $('lbStatus').textContent = state.lit[d] ? 'Lantern lit · thank you for showing up.' : d < state.day ? 'Waiting quietly · open whenever you wish.' : d === state.day ? 'Today’s page · fill the bar to light it.' : 'Preview available.';
    $('lbMeaning').textContent = c.en;
    $('lbRef').textContent = c.ref + ' · ' + c.theme;
    const note = state.reflections[d];
    const nw = $('lbNoteWrap');
    if (note) { nw.hidden = false; nw.innerHTML = '<strong style="color:var(--tx);">Your private note:</strong> “' + H.escapeHtml(note) + '”'; }
    else nw.hidden = true;
    $('btnLbJump').textContent = 'Open Day ' + d;
    $('lookbackModal').hidden = false;
  }

  // ---- Community Voices ----
  function renderVoices() {
    const list = $('voicesList');
    const all = userVoices.concat(CURATED_VOICES);
    list.innerHTML = '';
    all.forEach((v) => {
      const art = document.createElement('article');
      art.className = 'voice-item';
      art.innerHTML =
        '<p class="font-serif-ed" style="font-size:19px;line-height:1.52;margin:0;">“' + H.escapeHtml(v.body) + '”</p>' +
        '<div class="row-between" style="margin-top:10px;">' +
        '<div class="text-mut" style="font-size:12px;"><span class="text-gold">' + (v.isCurated ? 'Featured' : 'Saved locally') + '</span> · ' + H.escapeHtml(v.authorLabel) + ' · Day ' + v.day + '</div>' +
        '<div class="row-wrap"><button type="button" class="btn-ghost btn-sm" data-help>♡ This helped me</button>' +
        (!v.isCurated ? '<button type="button" class="btn-ghost btn-sm" data-del aria-label="Delete reflection">Delete</button>' : '') +
        '</div></div>';
      art.querySelector('[data-help]').onclick = () => {
        art.classList.remove('rippling');
        void art.offsetWidth;
        art.classList.add('rippling');
        showToast('Sent privately — their heart will know someone found comfort.');
      };
      const delBtn = art.querySelector('[data-del]');
      if (delBtn) {
        delBtn.onclick = () => {
          userVoices = userVoices.filter((x) => x.id !== v.id);
          saveUserVoices(userVoices);
          renderVoices();
          showToast('Reflection removed.');
        };
      }
      list.appendChild(art);
    });
    $('composerTitle').textContent = 'Add your reflection · Day ' + state.day;
    $('reflectionDraft').value = state.reflections[state.day] || '';
  }

  // ---- Main Render Orchestrator ----
  function renderDay() {
    applyTheme();
    const dark = isDarkSky();
    const content = getDayContent(state.day);
    const wk = H.weekForDay(state.day);
    const isOdd = state.day >= 21 && state.day <= 29 && state.day % 2 === 1;
    const isBadr = state.day >= 13 && state.day <= 16;

    // Moon & Hero
    ATMO.drawMoon($('gateMoonCanvas'), $('gateMoonAura'), state.day, dark);
    ATMO.drawMoon($('mainMoonCanvas'), $('mainMoonAura'), state.day, dark);
    $('gateMoonLabel').textContent = H.moonPhaseName(state.day);
    $('mainMoonLabel').textContent = H.moonPhaseName(state.day);

    $('heroDayLabel').textContent = state.day === 30 ? 'Day 30 · The Bonus Day' : 'Day ' + state.day + ' of 30';
    $('heroWeekLabel').textContent = C.WEEK_NAMES[wk];
    const badge = $('heroSpecialBadge');
    if (isOdd || isBadr) {
      badge.hidden = false;
      badge.textContent = isOdd ? '✦ Odd night · peace until dawn' : '✦ Laylatul Badr · full moon';
    } else badge.hidden = true;

    // Niyyah Echo (Days 15, 27, 29-30)
    const showEcho = (state.day === 15 || state.day === 27 || state.day >= 29) && Boolean(state.niyyah.trim());
    $('niyyahEcho').hidden = !showEcho;
    if (showEcho) {
      $('niyyahEchoTitle').textContent = state.day === 15 ? 'Halfway · remember why you began' : 'Your Day 1 niyyah, returned to you';
      $('niyyahEchoText').textContent = '“' + state.niyyah + '”';
    }

    // Mushaf
    $('mushafEyebrow').textContent = 'Day ' + state.day + ' · ' + content.surahName;
    $('mushafContainer').innerHTML = renderMushaf(content, isOdd, false);
    $('khushooMushaf').innerHTML = renderMushaf(content, isOdd, true);

    // Video Slot
    const slot = $('videoSlot');
    const prog = getDayProg(state.day);
    if (content.youtubeId) {
      slot.innerHTML = '<div class="video-frame"><iframe src="https://www.youtube.com/embed/' + encodeURIComponent(content.youtubeId) + '" title="Day ' + state.day + ' explainer" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></div>';
    } else {
      slot.innerHTML = '<div class="video-placeholder"><div><strong style="font-size:14px;">Daily explainer video · ' + H.escapeHtml(content.ref) + '</strong><p class="text-mut" style="font-size:12.5px;margin:4px 0 0;">Unlisted on YouTube for Day ' + state.day + '. Opens publicly tomorrow.</p></div>' +
        '<button type="button" id="btnWatchPlaceholder" class="btn-primary btn-sm">' + (prog.w ? '✓ Watched' : 'I’ve watched it') + '</button></div>';
      $('btnWatchPlaceholder').onclick = () => markProgress('w', 'Explainer marked as watched');
    }

    loadAyahAudio(content);
    renderProgress();

    visibleBreaths = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? content.breaths.length : 1;
    openWordIdx = null;
    renderReadAlong(content);

    initMatchForDay(content);
    $('mcqFeedback').textContent = prog.a ? content.mcq.explanation : '';
    renderDrill(content);

    renderLanterns();
    renderConstellation();
    renderVoices();

    // Preview Dock
    $('dockDayNum').textContent = String(state.day);
    $('dockDaySlider').value = String(state.day);
    $('btnCycleSky').textContent = 'Sky: ' + (state.skyMode === 'auto' ? 'Auto' : state.skyMode === 'night' ? 'Night' : 'Dawn');
    $('btnCycleScript').textContent = C.SCRIPTS[state.scriptIdx % C.SCRIPTS.length].label;
    $('btnToggleSound').textContent = 'Breeze: ' + (breezeOn ? 'On' : 'Off');
  }

  function switchDay(next) {
    const d = Math.min(30, Math.max(1, Number(next) || 1));
    if (d === state.day) return;
    state.day = d;
    saveState();
    renderDay();
  }

  function renderGateOrJourney() {
    applyTheme();
    const dark = isDarkSky();
    ATMO.drawMoon($('gateMoonCanvas'), $('gateMoonAura'), state.day, dark);
    $('gateMoonLabel').textContent = H.moonPhaseName(state.day);

    if (!session) {
      $('gateView').hidden = false;
      $('journeyView').hidden = true;
      $('signInCard').hidden = false;
      $('registerCard').hidden = true;
    } else if (!state.hasRegistered) {
      $('gateView').hidden = false;
      $('journeyView').hidden = true;
      $('signInCard').hidden = true;
      $('registerCard').hidden = false;
      $('regName').value = state.displayName || '';
      $('regContact').value = state.contact || session.email || '';
    } else {
      $('gateView').hidden = true;
      $('journeyView').hidden = false;
      $('btnAccountModal').textContent = state.displayName ? state.displayName.split(/\s+/)[0] : 'Account';
      renderDay();
    }
  }

  // ---- Wire Static Events ----
  function initSelectors() {
    const rs = $('reciterSelect');
    rs.innerHTML = C.RECITERS.map((r) => '<option value="' + r.id + '">' + H.escapeHtml(r.shortName) + '</option>').join('');
    rs.value = state.reciterId;
    rs.onchange = () => { state.reciterId = rs.value; saveState(); loadAyahAudio(getDayContent(state.day)); };

    const ms = $('calcMethodSelect');
    ms.innerHTML = C.CALC_METHODS.map((m) => '<option value="' + m.id + '">' + H.escapeHtml(m.name) + '</option>').join('');
    ms.value = String(state.calcMethod);
    ms.onchange = () => { state.calcMethod = Number(ms.value); saveState(); refreshTimings(); };

    const cg = $('cityGrid');
    cg.innerHTML = C.CITY_PRESETS.map((city, i) => '<button type="button" class="btn-ghost btn-sm" data-city="' + i + '">' + H.escapeHtml(city.name) + '</button>').join('');
    cg.querySelectorAll('[data-city]').forEach((btn) => {
      btn.onclick = () => {
        const city = C.CITY_PRESETS[Number(btn.dataset.city)];
        state.cityName = city.name; state.lat = city.lat; state.lng = city.lng; state.calcMethod = city.method;
        ms.value = String(city.method);
        saveState();
        $('cityPopover').hidden = true;
        refreshTimings();
        showToast('Prayer times set to ' + city.name);
      };
    });
  }

  function wireEvents() {
    // Lanterns
    $('gateLanterns').innerHTML = ATMO.lanternMarkup();
    $('mainLanterns').innerHTML = ATMO.lanternMarkup();

    // Sign-in form (test credentials)
    $('loginForm').onsubmit = (e) => {
      e.preventDefault();
      const em = $('loginEmail').value.trim().toLowerCase();
      const pw = $('loginPassword').value;
      if (em === C.TEST_ACCOUNT_EMAIL.toLowerCase() && pw === C.TEST_ACCOUNT_PASSWORD) {
        $('loginError').hidden = true;
        session = { email: C.TEST_ACCOUNT_EMAIL };
        saveSession(session);
        state.hasRegistered = true;
        state.displayName = state.displayName || 'Test Reader';
        state.niyyah = state.niyyah || 'Ya Allah, let me meet Your words with quiet honesty this Ramadan.';
        state.sincereChecked = true;
        saveState();
        renderGateOrJourney();
        triggerOpening();
      } else {
        $('loginError').textContent = 'Invalid credentials. Use the test account details below.';
        $('loginError').hidden = false;
      }
    };

    $('btnEnterTest').onclick = () => {
      session = { email: C.TEST_ACCOUNT_EMAIL };
      saveSession(session);
      state.hasRegistered = true;
      state.displayName = state.displayName || 'Test Reader';
      state.niyyah = state.niyyah || 'Ya Allah, let me meet Your words with quiet honesty this Ramadan.';
      state.sincereChecked = true;
      saveState();
      renderGateOrJourney();
      triggerOpening();
    };

    $('btnTryReg').onclick = () => {
      session = { email: C.TEST_ACCOUNT_EMAIL };
      saveSession(session);
      state.hasRegistered = false;
      state.niyyah = '';
      state.sincereChecked = false;
      saveState();
      renderGateOrJourney();
    };

    // Registration form
    $('registerForm').onsubmit = (e) => {
      e.preventDefault();
      const name = $('regName').value.trim();
      const contact = $('regContact').value.trim();
      const niyyah = $('regNiyyah').value.trim();
      const sincere = $('regSincere').checked;
      const err = $('regError');
      if (!name) { err.textContent = 'Please enter your name.'; err.hidden = false; return; }
      if (!niyyah) { err.textContent = 'Please write one quiet line for your Day 1 niyyah.'; err.hidden = false; return; }
      if (!sincere) { err.textContent = 'Please confirm the sincerity intention.'; err.hidden = false; return; }
      err.hidden = true;
      state.displayName = name.slice(0, 80);
      state.contact = contact.slice(0, 100);
      state.niyyah = niyyah.slice(0, 320);
      state.sincereChecked = true;
      state.hasRegistered = true;
      saveState();
      renderGateOrJourney();
      triggerOpening();
      showToast('Welcome. Your private niyyah is held gently for Day 15 & Eid.');
    };

    $('btnSwitchAccount').onclick = () => {
      session = null; saveSession(null); renderGateOrJourney();
    };

    // Account Modal
    $('btnAccountModal').onclick = () => {
      $('accTitle').textContent = 'Test Account · Local Mode';
      $('accDesc').textContent = 'Signed in as ' + (session ? session.email : '') + '. Progress, private niyyah, and notes are stored locally in this browser.';
      $('accountModal').hidden = false;
    };
    $('btnCloseAcc').onclick = () => { $('accountModal').hidden = true; };
    $('accountModal').onclick = (e) => { if (e.target === $('accountModal')) $('accountModal').hidden = true; };
    $('btnResetReg').onclick = () => {
      state.hasRegistered = false; state.niyyah = ''; state.sincereChecked = false;
      saveState();
      $('accountModal').hidden = true;
      renderGateOrJourney();
      showToast('Registration reset.');
    };
    $('btnSignOut').onclick = () => {
      session = null; saveSession(null);
      $('accountModal').hidden = true;
      renderGateOrJourney();
      showToast('Signed out.');
    };

    // Hero controls
    $('btnScrollMushaf').onclick = () => $('mushaf').scrollIntoView({ behavior: 'smooth' });
    $('btnReplayOpening').onclick = triggerOpening;
    document.querySelectorAll('.cd-toggle button').forEach((btn) => {
      btn.onclick = () => { state.cdMode = btn.dataset.cd; saveState(); updateCountdown(); };
    });
    $('btnCityToggle').onclick = () => { $('cityPopover').hidden = !$('cityPopover').hidden; };
    $('btnUseGps').onclick = () => {
      if (!('geolocation' in navigator)) return showToast('Geolocation not available.');
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          state.lat = pos.coords.latitude; state.lng = pos.coords.longitude; state.cityName = 'Current location';
          saveState(); $('cityPopover').hidden = true; refreshTimings(); showToast('Updated to your location.');
        },
        () => showToast('Location declined — pick a city instead.')
      );
    };

    // Khushoo Modal
    $('btnKhushooOpen').onclick = () => { $('khushooModal').hidden = false; document.body.style.overflow = 'hidden'; };
    const closeKhushoo = () => { $('khushooModal').hidden = true; document.body.style.overflow = ''; };
    $('btnCloseKhushoo').onclick = closeKhushoo;
    $('khushooModal').onclick = (e) => { if (e.target === $('khushooModal')) closeKhushoo(); };
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('khushooModal').hidden) closeKhushoo(); });

    // Lookback Modal
    $('btnCloseLb').onclick = () => { $('lookbackModal').hidden = true; };
    $('btnLbCancel').onclick = () => { $('lookbackModal').hidden = true; };
    $('lookbackModal').onclick = (e) => { if (e.target === $('lookbackModal')) $('lookbackModal').hidden = true; };
    $('btnLbJump').onclick = () => { $('lookbackModal').hidden = true; switchDay(lbDay); window.scrollTo({ top: 0, behavior: 'smooth' }); };

    // Audio
    $('btnAudioPlay').onclick = () => {
      if (audioPlaying) { ayahAudio.pause(); audioPlaying = false; $('btnAudioPlay').textContent = '▶'; }
      else {
        $('audioErr').hidden = true;
        ayahAudio.play().then(() => { audioPlaying = true; $('btnAudioPlay').textContent = '❚❚'; })
          .catch(() => { $('audioErr').textContent = 'Audio stream unavailable right now.'; $('audioErr').hidden = false; });
      }
    };
    $('btnAudioLoop').onclick = () => {
      audioLoop = !audioLoop; ayahAudio.loop = audioLoop;
      $('btnAudioLoop').classList.toggle('btn-active', audioLoop);
    };
    $('audioScrub').oninput = (e) => {
      if (ayahAudio.duration) ayahAudio.currentTime = (Number(e.target.value) / 100) * ayahAudio.duration;
    };
    ayahAudio.addEventListener('loadedmetadata', () => { $('audioDur').textContent = H.formatSec(ayahAudio.duration); });
    ayahAudio.addEventListener('timeupdate', () => {
      $('audioCur').textContent = H.formatSec(ayahAudio.currentTime);
      if (ayahAudio.duration) $('audioScrub').value = String((ayahAudio.currentTime / ayahAudio.duration) * 100);
    });
    ayahAudio.addEventListener('ended', () => { if (!audioLoop) { audioPlaying = false; $('btnAudioPlay').textContent = '▶'; } });

    // Video Watch button (when YouTube embed is shown)
    $('btnWatchEmbed').onclick = () => markProgress('w', 'Explainer marked as watched');

    // Read Along
    $('btnNextBreath').onclick = () => { visibleBreaths = Math.min(getDayContent(state.day).breaths.length, visibleBreaths + 1); renderReadAlong(getDayContent(state.day)); };
    $('btnShowAllBreaths').onclick = () => { visibleBreaths = getDayContent(state.day).breaths.length; renderReadAlong(getDayContent(state.day)); };
    $('btnMarkRead').onclick = () => markProgress('r', 'Read-along complete');

    // Wire Drag Events
    window.addEventListener('pointermove', (e) => {
      if (!dragging || activeLeft === null) return;
      const sr = $('matchStage').getBoundingClientRect();
      dragPoint = { x: e.clientX - sr.left, y: e.clientY - sr.top };
      const under = document.elementFromPoint(e.clientX, e.clientY);
      const rBtn = under && under.closest('[data-r-idx]');
      hoverRight = rBtn && !Object.values(matched).includes(Number(rBtn.dataset.rIdx)) ? Number(rBtn.dataset.rIdx) : null;
      drawMatchWires();
    });
    window.addEventListener('pointerup', (e) => {
      if (!dragging || activeLeft === null) return;
      const under = document.elementFromPoint(e.clientX, e.clientY);
      const rBtn = under && under.closest('[data-r-idx]');
      const targetLeft = activeLeft;
      dragging = false; dragPoint = null;
      if (rBtn) attemptMatch(targetLeft, Number(rBtn.dataset.rIdx));
      else { hoverRight = null; drawMatchWires(); }
    });
    window.addEventListener('resize', drawMatchWires);

    // Community Voices Composer
    $('shareCommunityChk').onchange = (e) => { $('visibilityRow').hidden = !e.target.checked; };
    $('btnSaveReflection').onclick = () => {
      const txt = $('reflectionDraft').value.trim();
      if (!txt) return;
      state.reflections[state.day] = txt;
      saveState();
      if ($('shareCommunityChk').checked) {
        const isAnon = $('visibilitySelect').value === 'anon';
        const first = (state.displayName || 'Reader').split(/\s+/)[0];
        userVoices.unshift({
          id: 'local-' + Date.now(),
          day: state.day,
          body: txt,
          authorLabel: isAnon ? 'Anonymous' : first,
          isCurated: false,
        });
        saveUserVoices(userVoices);
        renderVoices();
        showToast('Reflection saved & added to your community feed.');
      } else {
        showToast('Reflection saved privately.');
      }
    };

    // Preview Dock
    $('dockDaySlider').oninput = (e) => switchDay(e.target.value);
    $('btnCycleSky').onclick = () => {
      const order = ['auto', 'night', 'dawn'];
      state.skyMode = order[(order.indexOf(state.skyMode) + 1) % order.length];
      saveState(); renderDay();
    };
    $('btnCycleScript').onclick = () => {
      state.scriptIdx = (state.scriptIdx + 1) % C.SCRIPTS.length;
      saveState(); renderDay();
    };
    $('btnToggleSound').onclick = () => {
      if (!breezeOn) {
        try {
          const AC = window.AudioContext || window.webkitAudioContext;
          audioCtx = audioCtx || new AC();
          const buf = audioCtx.createBuffer(1, audioCtx.sampleRate * 3, audioCtx.sampleRate);
          const ch = buf.getChannelData(0);
          let last = 0;
          for (let i = 0; i < ch.length; i++) { last = (last + 0.018 * (Math.random() * 2 - 1)) / 1.018; ch[i] = last * 0.6; }
          const src = audioCtx.createBufferSource(); src.buffer = buf; src.loop = true;
          const filt = audioCtx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 260;
          breezeGain = audioCtx.createGain(); breezeGain.gain.value = 0.08;
          src.connect(filt); filt.connect(breezeGain); breezeGain.connect(audioCtx.destination);
          src.start();
          breezeOn = true;
          showToast('Soft night breeze on.');
        } catch { showToast('Audio unavailable.'); }
      } else {
        if (audioCtx) { audioCtx.close(); audioCtx = null; breezeGain = null; }
        breezeOn = false;
      }
      $('btnToggleSound').textContent = 'Breeze: ' + (breezeOn ? 'On' : 'Off');
    };
    $('btnResetProgress').onclick = () => {
      const preserved = {
        hasRegistered: state.hasRegistered,
        displayName: state.displayName,
        contact: state.contact,
        niyyah: state.niyyah,
        sincereChecked: state.sincereChecked,
      };
      state = Object.assign(createInitialState(), preserved);
      saveState(); renderDay(); showToast('Journey progress reset to Day 1');
    };
    $('btnCollapseDock').onclick = () => { $('previewDock').hidden = true; $('btnExpandDock').hidden = false; };
    $('btnExpandDock').onclick = () => { $('previewDock').hidden = false; $('btnExpandDock').hidden = true; };
  }

  // ---- Boot ----
  initSelectors();
  wireEvents();
  ATMO.start(() => ({ day: state.day, isDark: isDarkSky() }));
  renderGateOrJourney();
  refreshTimings();
  cdTimer = setInterval(updateCountdown, 1000);
})();
