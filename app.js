/* Teleprox — teleprompter con cámara selfie. Todo se guarda en el dispositivo. */
'use strict';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/* ================= Ajustes ================= */
const DEFAULTS = {
  fontSize: 40, speed: 110, lineHeight: 1.35, margin: 8, prompterHeight: 45, bgOpacity: 0.35,
  guidePos: 22, align: 'left', textColor: '#ffffff', countdown: '3', quality: '1080', orientation: 'vertical', zoom: 1,
  musicVol: 0.35, voiceVol: 1, musicStart: 0, musicMonitor: false, musicLoop: true,
  fxBright: 1, fxContrast: 1, fxSat: 1, fxWarm: 0, fxSmooth: 0, fxSepia: 0, fxPreset: 'normal',
  mirrorText: false, flipText: false, autoScroll: true, showGuide: true, mirrorPreview: true,
  voiceMode: false, voiceThreshold: 0.06, facing: 'user', barCollapsed: false,
};
const settings = Object.assign({}, DEFAULTS, readJSON('teleprox.settings', {}));
if (!['720', '1080'].includes(settings.quality)) settings.quality = '1080';
const saveSettings = () => localStorage.setItem('teleprox.settings', JSON.stringify(settings));

function readJSON(key, fallback) {
  try { const v = JSON.parse(localStorage.getItem(key)); return v ?? fallback; } catch { return fallback; }
}

/* ================= Guiones (localStorage) ================= */
let scripts = readJSON('teleprox.scripts', null);
if (!Array.isArray(scripts)) {
  scripts = [{
    id: uid(), updated: Date.now(), title: 'Guion de ejemplo',
    text: 'Hola, bienvenidos.\n\nEste es Teleprox, tu teleprompter de bolsillo. Mientras lees este texto, la cámara frontal te está grabando.\n\nToca el botón Scroll para que el texto avance solo, y usa los botones de menos y más para ajustar la velocidad.\n\nEn ajustes puedes cambiar el tamaño de la letra, el interlineado, los márgenes, el color y hasta activar el modo voz: el texto avanza solo cuando hablas.\n\nCuando termines, tu video queda guardado en este teléfono y puedes enviarlo a tu galería con un toque.\n\n¡Gracias por ver!',
  }];
  saveScripts();
}
function saveScripts() { localStorage.setItem('teleprox.scripts', JSON.stringify(scripts)); }
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
const getScript = id => scripts.find(s => s.id === id);
let currentId = sessionStorage.getItem('teleprox.current') || null;
function setCurrent(id) { currentId = id; sessionStorage.setItem('teleprox.current', id); }

/* ================= Videos (IndexedDB) ================= */
const db = (() => {
  let p;
  const open = () => p ??= new Promise((res, rej) => {
    const r = indexedDB.open('teleprox', 2);
    r.onupgradeneeded = () => {
      if (!r.result.objectStoreNames.contains('videos')) r.result.createObjectStore('videos', { keyPath: 'id' });
      if (!r.result.objectStoreNames.contains('music')) r.result.createObjectStore('music', { keyPath: 'id' });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  const tx = async (mode, fn, store = 'videos') => {
    const d = await open();
    return new Promise((res, rej) => {
      const t = d.transaction(store, mode); const st = t.objectStore(store);
      const out = fn(st);
      t.oncomplete = () => res(out && 'result' in out ? out.result : out);
      t.onerror = () => rej(t.error);
    });
  };
  return {
    put: v => tx('readwrite', st => st.put(v)),
    del: id => tx('readwrite', st => st.delete(id)),
    get: id => tx('readonly', st => st.get(id)),
    all: () => tx('readonly', st => st.getAll()),
    musicGet: () => tx('readonly', st => st.get('current'), 'music'),
    musicPut: v => tx('readwrite', st => st.put(Object.assign({ id: 'current' }, v)), 'music'),
    musicDel: () => tx('readwrite', st => st.delete('current'), 'music'),
  };
})();
if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});

/* ================= Utilidades ================= */
function toast(msg, ms = 2400) {
  const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.add('hidden'), ms);
}
const fmtTime = s => { s = Math.max(0, Math.round(s)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const fmtDate = ts => new Date(ts).toLocaleString('es', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
const fmtBytes = b => b > 1e9 ? (b / 1e9).toFixed(1) + ' GB' : (b / 1e6).toFixed(1) + ' MB';
const words = t => (t.trim().match(/\S+/g) || []).length;
const escapeHTML = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ================= Navegación (hash, para que funcione el botón atrás) ================= */
const screens = { home: '#screen-home', editor: '#screen-editor', studio: '#screen-studio' };
function go(name) { if (location.hash !== '#' + name) location.hash = name; else route(); }
function route() {
  let name = location.hash.slice(1) || 'home';
  if ((name === 'editor' || name === 'studio') && !getScript(currentId)) name = 'home';
  if (name !== 'studio') leaveStudio();
  $$('.screen').forEach(s => s.classList.remove('active'));
  $(screens[name] || screens.home).classList.add('active');
  if (name === 'home') renderHome();
  if (name === 'editor') openEditor();
  if (name === 'studio') enterStudio();
}
window.addEventListener('hashchange', route);
$$('[data-go]').forEach(b => b.addEventListener('click', () => history.length > 1 ? history.back() : go(b.dataset.go)));

/* ================= Inicio ================= */
$$('.tab').forEach(t => t.addEventListener('click', () => {
  $$('.tab').forEach(x => x.classList.toggle('active', x === t));
  $$('.tab-panel').forEach(p => p.classList.toggle('active', p.id === 'tab-' + t.dataset.tab));
  if (t.dataset.tab === 'library') renderLibrary();
}));

function renderHome() {
  const list = $('#script-list'); list.innerHTML = '';
  scripts.sort((a, b) => b.updated - a.updated);
  $('#scripts-empty').classList.toggle('hidden', scripts.length > 0);
  for (const s of scripts) {
    const w = words(s.text);
    const li = document.createElement('li'); li.className = 'card';
    li.innerHTML = `<h3>${escapeHTML(s.title || 'Sin título')}</h3>
      <p>${escapeHTML(s.text.slice(0, 200)) || '<i>Vacío</i>'}</p>
      <span class="muted small">${w} palabras · ~${fmtTime(w / 150 * 60)} · ${fmtDate(s.updated)}</span>
      <div class="actions"><button class="btn" data-a="edit">✎ Editar</button><button class="btn rec" data-a="rec">● Grabar</button></div>`;
    li.querySelector('[data-a=edit]').onclick = () => { setCurrent(s.id); go('editor'); };
    li.querySelector('[data-a=rec]').onclick = () => { setCurrent(s.id); go('studio'); };
    list.appendChild(li);
  }
  if ($('.tab.active').dataset.tab === 'library') renderLibrary();
}

$('#btn-new-script').onclick = () => {
  const s = { id: uid(), title: '', text: '', updated: Date.now() };
  scripts.unshift(s); saveScripts(); setCurrent(s.id); go('editor');
};

let libraryUrls = [];
async function renderLibrary() {
  libraryUrls.forEach(u => URL.revokeObjectURL(u)); libraryUrls = [];
  const list = $('#video-list'); list.innerHTML = '';
  let vids = [];
  try { vids = await db.all(); } catch (e) { toast('No se pudo abrir el almacenamiento'); }
  vids.sort((a, b) => b.created - a.created);
  $('#videos-empty').classList.toggle('hidden', vids.length > 0);
  for (const v of vids) {
    const li = document.createElement('li'); li.className = 'vcard';
    li.innerHTML = `${v.thumb ? `<img src="${v.thumb}" alt="">` : ''}<span class="dur">${fmtTime(v.duration)}</span>
      <div class="meta"><b>${escapeHTML(v.title || 'Grabación')}</b><br>${fmtDate(v.created)} · ${fmtBytes(v.blob.size)}</div>`;
    li.onclick = () => openReview(v);
    list.appendChild(li);
  }
  if (navigator.storage?.estimate) {
    const { usage = 0, quota = 0 } = await navigator.storage.estimate();
    $('#storage-info').textContent = `Usado: ${fmtBytes(usage)} de ${fmtBytes(quota)} disponibles en este teléfono.`;
  }
}

/* ================= Editor ================= */
function openEditor() {
  const s = getScript(currentId);
  $('#script-title').value = s.title; $('#script-text').value = s.text; updateStats();
  if (!s.text) setTimeout(() => $('#script-text').focus(), 50);
}
function updateStats() {
  const w = words($('#script-text').value);
  $('#script-stats').textContent = `${w} palabras · ~${fmtTime(w / 150 * 60)} de lectura`;
}
let editTimer;
function persistEditor() {
  const s = getScript(currentId); if (!s) return;
  s.title = $('#script-title').value.trim(); s.text = $('#script-text').value; s.updated = Date.now(); saveScripts();
}
['#script-title', '#script-text'].forEach(sel => $(sel).addEventListener('input', () => {
  updateStats(); clearTimeout(editTimer); editTimer = setTimeout(persistEditor, 300);
}));
$('#btn-paste').onclick = async () => {
  try {
    const t = await navigator.clipboard.readText();
    const ta = $('#script-text'); const [a, b] = [ta.selectionStart, ta.selectionEnd];
    ta.value = ta.value.slice(0, a) + t + ta.value.slice(b); ta.dispatchEvent(new Event('input'));
  } catch { toast('Mantén presionado el texto y elige "Pegar"'); }
};
$('#btn-delete-script').onclick = () => {
  if (!confirm('¿Eliminar este guion?')) return;
  scripts = scripts.filter(s => s.id !== currentId); saveScripts(); go('home');
};
$('#btn-to-studio').onclick = () => {
  persistEditor();
  if (!words(getScript(currentId).text)) return toast('Escribe tu guion primero');
  location.replace('#studio');
};

/* ================= Estudio: cámara ================= */
const cam = $('#cam');
let stream = null, wakeLock = null, inStudio = false;

async function startCamera() {
  stopCamera();
  $('#cam-error').classList.add('hidden');
  if (!navigator.mediaDevices?.getUserMedia) return camError('Este navegador no permite usar la cámara. Abre Teleprox en Chrome (Android) o Safari (iPhone) desde una dirección https.');
  const [w, h] = outSize();
  const video = { facingMode: settings.facing, width: { ideal: w }, height: { ideal: h }, frameRate: { ideal: 30 } };
  const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video, audio });
  } catch (e) {
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: settings.facing }, audio: true }); }
    catch (e2) {
      return camError(e2.name === 'NotAllowedError'
        ? 'Teleprox necesita permiso para usar la cámara y el micrófono. Actívalo en los ajustes del navegador y vuelve a entrar.'
        : 'No se encontró una cámara disponible (' + e2.name + ').');
    }
  }
  if (!inStudio) return stopCamera();
  cam.srcObject = stream;
  cam.play().catch(() => {});
  setupStage();
  setupAudioMeter();
}

/* ===== Lienzo: lo que ves es exactamente lo que se graba (orientación + zoom) ===== */
const stage = $('#stage'), sctx = stage.getContext('2d');
const tiny = document.createElement('canvas'); tiny.width = 27; tiny.height = 48;
const tctx = tiny.getContext('2d');
let stageStream = null;
function outSize() {
  const long = settings.quality === '720' ? 1280 : 1920, short = settings.quality === '720' ? 720 : 1080;
  return settings.orientation === 'horizontal' ? [long, short] : [short, long];
}
function setupStage() {
  const [w, h] = outSize();
  if (stage.width !== w || stage.height !== h) { stage.width = w; stage.height = h; }
  tiny.width = settings.orientation === 'horizontal' ? 48 : 27; tiny.height = settings.orientation === 'horizontal' ? 27 : 48;
  if (!stageStream && stage.captureStream) stageStream = stage.captureStream(30);
  sctx.fillStyle = '#000'; sctx.fillRect(0, 0, w, h);
}
function zoomLimits() {
  const vw = cam.videoWidth, vh = cam.videoHeight, W = stage.width, H = stage.height;
  if (!vw) return { min: 0.3, cover: 1 };
  const cover = Math.max(W / vw, H / vh), fit = Math.min(W / vw, H / vh);
  return { min: fit / cover, cover };
}
function drawStage() {
  const vw = cam.videoWidth, vh = cam.videoHeight;
  if (!vw || !stream || cam.readyState < 2) return;
  const W = stage.width, H = stage.height;
  const { min, cover } = zoomLimits();
  const z = Math.max(min, settings.zoom);
  const sc = cover * z, dw = vw * sc, dh = vh * sc, dx = (W - dw) / 2, dy = (H - dh) / 2;
  if (dw < W - 1 || dh < H - 1) {
    // fondo difuminado para los bordes cuando alejas la imagen
    const sw = W / cover, sh = H / cover;
    tctx.drawImage(cam, (vw - sw) / 2, (vh - sh) / 2, sw, sh, 0, 0, tiny.width, tiny.height);
    sctx.imageSmoothingEnabled = true; sctx.imageSmoothingQuality = 'low';
    sctx.drawImage(tiny, 0, 0, W, H);
    sctx.fillStyle = 'rgba(0,0,0,.35)'; sctx.fillRect(0, 0, W, H);
  }
  sctx.imageSmoothingQuality = 'high';
  if (FILTER_OK) sctx.filter = fxFilter();
  sctx.drawImage(cam, dx, dy, dw, dh);
  if (FILTER_OK) sctx.filter = 'none';
  const x0 = Math.max(0, dx), y0 = Math.max(0, dy), x1 = Math.min(W, dx + dw), y1 = Math.min(H, dy + dh);
  if (settings.fxSmooth > 0.01) {
    // suavizado: copia reducida y difuminada encima, con transparencia
    if (softCv.width !== Math.round(W / 4) || softCv.height !== Math.round(H / 4)) { softCv.width = Math.round(W / 4); softCv.height = Math.round(H / 4); }
    if (FILTER_OK) softCtx.filter = 'blur(2px)';
    softCtx.drawImage(stage, 0, 0, softCv.width, softCv.height);
    sctx.globalAlpha = settings.fxSmooth * 0.55;
    sctx.drawImage(softCv, x0 / 4, y0 / 4, (x1 - x0) / 4, (y1 - y0) / 4, x0, y0, x1 - x0, y1 - y0);
    sctx.globalAlpha = 1;
  }
  if (Math.abs(settings.fxWarm) > 0.01) {
    sctx.globalCompositeOperation = 'soft-light';
    sctx.globalAlpha = Math.abs(settings.fxWarm) * 0.6;
    sctx.fillStyle = settings.fxWarm > 0 ? '#ff8a00' : '#0077ff';
    sctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    sctx.globalAlpha = 1; sctx.globalCompositeOperation = 'source-over';
  }
}
const FILTER_OK = 'filter' in CanvasRenderingContext2D.prototype;
const softCv = document.createElement('canvas'), softCtx = softCv.getContext('2d');
function fxFilter() {
  const f = [];
  if (settings.fxBright !== 1) f.push(`brightness(${settings.fxBright})`);
  if (settings.fxContrast !== 1) f.push(`contrast(${settings.fxContrast})`);
  if (settings.fxSat !== 1) f.push(`saturate(${settings.fxSat})`);
  if (settings.fxSepia > 0) f.push(`sepia(${settings.fxSepia})`);
  return f.join(' ') || 'none';
}
const FX_PRESETS = {
  normal: { fxBright: 1, fxContrast: 1, fxSat: 1, fxWarm: 0, fxSmooth: 0, fxSepia: 0 },
  vivid:  { fxBright: 1.04, fxContrast: 1.12, fxSat: 1.45, fxWarm: 0.1, fxSmooth: 0, fxSepia: 0 },
  warm:   { fxBright: 1.05, fxContrast: 1.02, fxSat: 1.1, fxWarm: 0.55, fxSmooth: 0.15, fxSepia: 0 },
  cool:   { fxBright: 1.02, fxContrast: 1.06, fxSat: 0.95, fxWarm: -0.5, fxSmooth: 0, fxSepia: 0 },
  soft:   { fxBright: 1.08, fxContrast: 0.92, fxSat: 1.05, fxWarm: 0.15, fxSmooth: 0.6, fxSepia: 0 },
  bw:     { fxBright: 1.02, fxContrast: 1.15, fxSat: 0, fxWarm: 0, fxSmooth: 0, fxSepia: 0 },
  sepia:  { fxBright: 1.03, fxContrast: 1.05, fxSat: 0.9, fxWarm: 0.1, fxSmooth: 0.1, fxSepia: 0.8 },
};
function applyPreset(name) {
  Object.assign(settings, FX_PRESETS[name], { fxPreset: name }); saveSettings(); applySettings();
}
$$('#fx-presets button').forEach(b => b.addEventListener('click', () => applyPreset(b.dataset.p)));
$('#btn-fx-reset').onclick = () => applyPreset('normal');
if (!FILTER_OK) $('#fx-unsupported').classList.remove('hidden');
function setZoom(z, announce) {
  const { min } = zoomLimits();
  settings.zoom = Math.round(Math.min(3, Math.max(min, z)) * 100) / 100;
  saveSettings(); updateZoomUI(); syncSheet();
  if (announce) toast(settings.zoom <= min + 0.001 ? 'Zoom: ver todo' : 'Zoom: ' + settings.zoom.toFixed(1) + 'x', 900);
}
function updateZoomUI() {
  const { min } = zoomLimits();
  let matched = false;
  $$('#zoom-bar button').forEach(b => {
    const v = b.dataset.z === 'min' ? min : parseFloat(b.dataset.z);
    const on = !matched && Math.abs(v - Math.max(min, settings.zoom)) < 0.03;
    if (on) matched = true;
    b.classList.toggle('on', on);
  });
}
$$('#zoom-bar button').forEach(b => b.addEventListener('click', () =>
  setZoom(b.dataset.z === 'min' ? 0 : parseFloat(b.dataset.z), true)));
// pellizcar para acercar/alejar
const pinch = new Map(); let pinchStart = 0, pinchZoom = 1;
const pdist = () => { const [a, b] = [...pinch.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
stage.addEventListener('pointerdown', e => { pinch.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pinch.size === 2) { pinchStart = pdist(); pinchZoom = Math.max(zoomLimits().min, settings.zoom); } });
stage.addEventListener('pointermove', e => {
  if (!pinch.has(e.pointerId)) return;
  pinch.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch.size === 2 && pinchStart) setZoom(pinchZoom * pdist() / pinchStart);
});
['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => stage.addEventListener(ev, e => { pinch.delete(e.pointerId); if (pinch.size < 2) pinchStart = 0; }));
cam.addEventListener('loadedmetadata', updateZoomUI);

function setOrientation(o) {
  if (recorder?.state === 'recording') return toast('No se puede cambiar la orientación mientras grabas');
  if (settings.orientation === o) return;
  settings.orientation = o; saveSettings(); applySettings(); startCamera();
  toast(o === 'vertical' ? 'Video vertical (9:16)' : 'Video horizontal (16:9)');
}
$('#btn-orient').onclick = () => setOrientation(settings.orientation === 'vertical' ? 'horizontal' : 'vertical');
function camError(msg) { const el = $('#cam-error'); el.textContent = msg; el.classList.remove('hidden'); }
function stopCamera() {
  if (stream) stream.getTracks().forEach(t => t.stop());
  stream = null; cam.srcObject = null; teardownAudioMeter();
}
async function requestWakeLock() {
  try { if ('wakeLock' in navigator && inStudio) wakeLock = await navigator.wakeLock.request('screen'); } catch {}
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && inStudio) { requestWakeLock(); if (!stream || stream.getVideoTracks()[0]?.readyState === 'ended') startCamera(); }
});

function enterStudio() {
  if (inStudio) return;
  inStudio = true;
  const s = getScript(currentId);
  $('#prompter-text').textContent = s.text;
  applySettings();
  scrollPos = 0; $('#prompter-scroll').scrollTop = 0;
  setPlaying(false);
  startCamera(); requestWakeLock(); loadSavedMusic();
  requestAnimationFrame(loop);
}
function leaveStudio() {
  if (!inStudio) return;
  if (recorder && recorder.state !== 'inactive') stopRecording();
  cancelCountdown();
  inStudio = false; setPlaying(false); stopCamera();
  closeSheets(); musicEl?.pause();
  wakeLock?.release().catch(() => {}); wakeLock = null;
}
$('#btn-studio-back').onclick = () => {
  if (recorder?.state === 'recording' && !confirm('¿Detener la grabación y salir? El video se guardará.')) return;
  go('home');
};
$('#btn-flip').onclick = () => {
  if (recorder?.state === 'recording') return toast('No se puede cambiar de cámara mientras grabas');
  settings.facing = settings.facing === 'user' ? 'environment' : 'user'; saveSettings(); startCamera();
};

/* ================= Estudio: aplicar ajustes ================= */
function applySettings() {
  const p = $('#prompter'), t = $('#prompter-text'), g = $('#guide');
  p.style.height = settings.prompterHeight + '%';
  p.style.setProperty('--bg-op', settings.bgOpacity);
  t.style.fontSize = settings.fontSize + 'px';
  t.style.lineHeight = settings.lineHeight;
  t.style.textAlign = settings.align;
  t.style.color = settings.textColor;
  t.style.setProperty('--pm', settings.margin + '%');
  t.classList.toggle('mirror', settings.mirrorText);
  t.classList.toggle('flip', settings.flipText);
  const ph = p.getBoundingClientRect().height || innerHeight * settings.prompterHeight / 100;
  const guideY = Math.max(0, ph * settings.guidePos / 100);
  g.style.top = guideY + 'px';
  g.classList.toggle('hidden', !settings.showGuide);
  t.style.paddingTop = Math.max(guideY - settings.fontSize * 0.25, 0) + 'px';
  t.style.paddingBottom = ph + 'px';
  $('#speed-val').textContent = settings.speed;
  $('#btn-voice').classList.toggle('on', settings.voiceMode);
  $('#voice-pill').classList.toggle('hidden', !settings.voiceMode);
  $('#meter-th').style.bottom = Math.min(100, settings.voiceThreshold / 0.3 * 100) + '%';
  $('#scroll-bar').classList.toggle('collapsed', settings.barCollapsed);
  stage.classList.toggle('mirror', settings.facing === 'user' && settings.mirrorPreview);
  $('#btn-orient').classList.toggle('h', settings.orientation === 'horizontal');
  $('#orient-label').textContent = settings.orientation === 'horizontal' ? 'Horizontal' : 'Vertical';
  $$('#fx-presets button').forEach(b => b.classList.toggle('on', b.dataset.p === settings.fxPreset));
  $('#btn-fx').classList.toggle('active', settings.fxPreset !== 'normal');
  $('#btn-music').classList.toggle('active', !!musicEl);
  updateGains();
  updateZoomUI();
  syncSheet();
}
addEventListener('resize', () => inStudio && applySettings());

/* ================= Estudio: desplazamiento ================= */
const scroller = $('#prompter-scroll');
let playing = false, scrollPos = 0, lastT = 0, holding = false;

function setPlaying(v) {
  playing = v; $('#scroll-ico').textContent = v ? '❚❚' : '▶';
  if (v) scrollPos = scroller.scrollTop;
}
function loop(t) {
  if (!inStudio) return;
  const dt = lastT ? Math.min(0.1, (t - lastT) / 1000) : 0; lastT = t;
  updateMeter();
  drawStage();
  if (playing && !holding && (!settings.voiceMode || talking)) {
    const linePx = settings.fontSize * settings.lineHeight;
    scrollPos += settings.speed * linePx / 220 * dt;
    const max = scroller.scrollHeight - scroller.clientHeight;
    if (scrollPos >= max) { scrollPos = max; setPlaying(false); }
    scroller.scrollTop = scrollPos;
  }
  requestAnimationFrame(loop);
}
scroller.addEventListener('scroll', () => { if (Math.abs(scroller.scrollTop - scrollPos) > 3) scrollPos = scroller.scrollTop; }, { passive: true });

// tocar el texto = pausar/reanudar; arrastrar = mover manualmente
let downY = null, moved = false;
scroller.addEventListener('pointerdown', e => { downY = e.clientY; moved = false; holding = true; });
scroller.addEventListener('pointermove', e => { if (downY !== null && Math.abs(e.clientY - downY) > 8) moved = true; });
const endHold = () => { if (downY !== null && !moved) setPlaying(!playing); downY = null; holding = false; scrollPos = scroller.scrollTop; };
scroller.addEventListener('pointerup', endHold);
scroller.addEventListener('pointercancel', () => { downY = null; holding = false; scrollPos = scroller.scrollTop; });
scroller.addEventListener('wheel', () => { scrollPos = scroller.scrollTop; }, { passive: true });

$('#btn-scroll').onclick = () => setPlaying(!playing);
const changeSpeed = d => { settings.speed = Math.max(10, Math.min(400, settings.speed + d)); saveSettings(); $('#speed-val').textContent = settings.speed; syncSheet(); };
holdRepeat($('#btn-slower'), () => changeSpeed(-5));
holdRepeat($('#btn-faster'), () => changeSpeed(5));
function holdRepeat(btn, fn) {
  let t1, t2;
  const stop = () => { clearTimeout(t1); clearInterval(t2); };
  btn.addEventListener('pointerdown', e => { e.preventDefault(); fn(); t1 = setTimeout(() => t2 = setInterval(fn, 90), 400); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => btn.addEventListener(ev, stop));
}
$('#btn-hide-bar').onclick = e => { e.stopPropagation(); settings.barCollapsed = true; saveSettings(); applySettings(); };
$('#btn-scroll').addEventListener('dblclick', () => { settings.barCollapsed = false; saveSettings(); applySettings(); });
$('#btn-scroll').addEventListener('contextmenu', e => { e.preventDefault(); settings.barCollapsed = !settings.barCollapsed; saveSettings(); applySettings(); });

/* ================= Estudio: control por voz ================= */
let audioCtx = null, analyser = null, srcNode = null, level = 0, talking = false, lastVoice = 0;
const buf = new Float32Array(1024);
function setupAudioMeter() {
  teardownAudioMeter();
  if (!stream?.getAudioTracks().length) return;
  try {
    audioCtx ??= new (window.AudioContext || window.webkitAudioContext)();
    srcNode = audioCtx.createMediaStreamSource(stream);
    analyser = audioCtx.createAnalyser(); analyser.fftSize = 2048;
    srcNode.connect(analyser);
    ensureMix(); srcNode.connect(micGain);
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  } catch { analyser = null; }
}

/* ================= Música de fondo (mezclada en la grabación) ================= */
let mixDest = null, micGain = null, musicGain = null, monitorGain = null;
let musicEl = null, musicUrl = null, musicNode = null, musicName = '', previewing = false, musicLoaded = false;
function ensureMix() {
  audioCtx ??= new (window.AudioContext || window.webkitAudioContext)();
  if (mixDest) return;
  mixDest = audioCtx.createMediaStreamDestination();
  micGain = audioCtx.createGain(); micGain.connect(mixDest);
  musicGain = audioCtx.createGain(); musicGain.connect(mixDest);
  monitorGain = audioCtx.createGain(); monitorGain.gain.value = 0; monitorGain.connect(audioCtx.destination);
  updateGains();
}
function updateGains() {
  if (!mixDest) return;
  const t = audioCtx.currentTime;
  micGain.gain.setTargetAtTime(settings.voiceVol, t, 0.03);
  musicGain.gain.setTargetAtTime(settings.musicVol, t, 0.03);
  const recording = recorder?.state === 'recording';
  const hear = previewing || (recording && settings.musicMonitor);
  monitorGain.gain.setTargetAtTime(hear ? Math.min(1, settings.musicVol * 1.5) : 0, t, 0.03);
  if (musicEl) musicEl.loop = settings.musicLoop;
}
function setMusic(blob, name) {
  clearMusic(false);
  ensureMix();
  musicUrl = URL.createObjectURL(blob); musicName = name;
  musicEl = new Audio(); musicEl.src = musicUrl; musicEl.preload = 'auto'; musicEl.loop = settings.musicLoop;
  musicNode = audioCtx.createMediaElementSource(musicEl);
  musicNode.connect(musicGain); musicNode.connect(monitorGain);
  musicEl.addEventListener('loadedmetadata', () => {
    const max = Math.max(0, Math.floor(musicEl.duration - 1));
    $('#music-start').max = isFinite(max) ? max : 300;
    if (settings.musicStart > max) { settings.musicStart = 0; saveSettings(); syncSheet(); }
  });
  musicEl.addEventListener('ended', () => { if (previewing) stopPreview(); });
  $('#music-name').textContent = '🎵 ' + name;
  $('#music-info').classList.remove('hidden');
  $('#btn-pick-music').textContent = 'Cambiar canción';
  applySettings();
}
function clearMusic(forget = true) {
  stopPreview();
  if (musicEl) { musicEl.pause(); try { musicNode.disconnect(); } catch {} }
  if (musicUrl) URL.revokeObjectURL(musicUrl);
  musicEl = musicNode = musicUrl = null; musicName = '';
  $('#music-info').classList.add('hidden');
  $('#btn-pick-music').textContent = 'Elegir canción del teléfono';
  if (forget) { db.musicDel().catch(() => {}); applySettings(); }
}
function stopPreview() {
  if (!previewing) return;
  previewing = false; musicEl?.pause();
  $('#btn-music-preview').textContent = '▶ Escuchar'; updateGains();
}
async function loadSavedMusic() {
  if (musicLoaded) return; musicLoaded = true;
  try { const m = await db.musicGet(); if (m?.blob) setMusic(m.blob, m.name); } catch {}
}
$('#btn-music').onclick = () => { loadSavedMusic(); syncSheet(); $('#sheet-music').classList.remove('hidden'); };
$('#btn-fx').onclick = () => { syncSheet(); $('#sheet-fx').classList.remove('hidden'); $('#screen-studio').classList.add('fx-open'); };
$('#btn-pick-music').onclick = () => $('#music-file').click();
$('#music-file').addEventListener('change', async e => {
  const f = e.target.files?.[0]; e.target.value = '';
  if (!f) return;
  if (recorder?.state === 'recording') return toast('Cambia la canción cuando no estés grabando');
  settings.musicStart = 0; saveSettings();
  setMusic(f, f.name.replace(/\.[^.]+$/, ''));
  db.musicPut({ blob: f, name: f.name.replace(/\.[^.]+$/, '') }).catch(() => toast('No se pudo guardar la canción para la próxima vez'));
  toast('Canción lista: sonará en tu próxima grabación');
});
$('#btn-music-remove').onclick = () => { clearMusic(true); toast('Música quitada'); };
$('#btn-music-preview').onclick = async () => {
  if (!musicEl) return;
  if (previewing) return stopPreview();
  if (audioCtx.state === 'suspended') await audioCtx.resume().catch(() => {});
  musicEl.currentTime = settings.musicStart;
  previewing = true; updateGains();
  musicEl.play().catch(() => { previewing = false; toast('No se pudo reproducir la canción'); });
  $('#btn-music-preview').textContent = '❚❚ Detener';
};
function teardownAudioMeter() { try { srcNode?.disconnect(); } catch {} srcNode = null; analyser = null; level = 0; }
document.addEventListener('pointerdown', () => { if (audioCtx?.state === 'suspended') audioCtx.resume().catch(() => {}); }, true);
function updateMeter() {
  if (analyser) {
    analyser.getFloatTimeDomainData(buf);
    let sum = 0; for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
    const rms = Math.sqrt(sum / buf.length);
    level = level * 0.7 + rms * 0.3;
  }
  const now = performance.now();
  if (level > settings.voiceThreshold) lastVoice = now;
  const was = talking; talking = now - lastVoice < 700;
  $('#meter-fill').style.height = Math.min(100, level / 0.3 * 100) + '%';
  if (was !== talking || !updateMeter.init) {
    updateMeter.init = true;
    const pill = $('#voice-pill');
    pill.classList.toggle('talking', talking);
    pill.textContent = talking ? '🎙 Hablando…' : '🎙 Esperando voz…';
  }
}
$('#btn-voice').onclick = () => {
  settings.voiceMode = !settings.voiceMode; saveSettings(); applySettings();
  toast(settings.voiceMode ? 'Modo voz: el texto avanza solo cuando hablas' : 'Modo voz desactivado');
  if (settings.voiceMode && !playing) setPlaying(true);
};

/* ================= Estudio: grabación ================= */
let recorder = null, chunks = [], recStart = 0, recTimer = null, recMime = '', recThumb = '', cdTimer = null;

function pickMime() {
  const opts = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a', 'video/mp4',
    'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  if (!window.MediaRecorder) return null;
  return opts.find(m => MediaRecorder.isTypeSupported?.(m)) || '';
}
$('#btn-rec').onclick = () => {
  if (recorder?.state === 'recording') return stopRecording();
  if (cdTimer) return cancelCountdown();
  if (!stream) return toast('La cámara no está lista');
  const n = parseInt(settings.countdown, 10);
  if (!n) return startRecording();
  const cd = $('#countdown'); let left = n;
  cd.textContent = left; cd.classList.remove('hidden');
  cdTimer = setInterval(() => {
    left--; if (left > 0) { cd.textContent = left; return; }
    cancelCountdown(); startRecording();
  }, 1000);
};
function cancelCountdown() { clearInterval(cdTimer); cdTimer = null; $('#countdown').classList.add('hidden'); }

function startRecording() {
  const mime = pickMime();
  if (mime === null) return toast('Este navegador no puede grabar video');
  const q = { '720': 4e6, '1080': 8e6 }[settings.quality];
  stopPreview();
  if (audioCtx?.state === 'suspended') audioCtx.resume().catch(() => {});
  const mixOK = mixDest && audioCtx?.state === 'running' && micGain && srcNode;
  if (musicEl && !mixOK) toast('No se pudo mezclar la música; se grabará solo tu voz');
  const audioTracks = mixOK ? mixDest.stream.getAudioTracks() : stream.getAudioTracks();
  const recStream = stageStream ? new MediaStream([...stageStream.getVideoTracks(), ...audioTracks])
    : new MediaStream([...stream.getVideoTracks(), ...audioTracks]);
  try { recorder = new MediaRecorder(recStream, mime ? { mimeType: mime, videoBitsPerSecond: q } : undefined); }
  catch { recorder = new MediaRecorder(recStream); }
  recMime = recorder.mimeType || mime || 'video/webm';
  chunks = [];
  recorder.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
  recorder.onstop = finishRecording;
  recorder.start(1000);
  recStart = performance.now();
  if (musicEl && mixOK) { musicEl.currentTime = settings.musicStart; musicEl.loop = settings.musicLoop; musicEl.play().catch(() => {}); }
  setTimeout(updateGains, 0);
  recThumb = grabThumb();
  $('#btn-rec').classList.add('recording'); $('#rec-time').classList.add('live'); $('#btn-orient').disabled = true;
  recTimer = setInterval(() => $('#rec-time').textContent = fmtTime((performance.now() - recStart) / 1000), 250);
  if (settings.autoScroll) setPlaying(true);
}
function stopRecording() {
  if (!recorder || recorder.state === 'inactive') return;
  recorder.stop();
  musicEl?.pause();
  clearInterval(recTimer);
  setTimeout(updateGains, 0);
  $('#btn-rec').classList.remove('recording'); $('#rec-time').classList.remove('live'); $('#btn-orient').disabled = false;
  setPlaying(false);
}
async function finishRecording() {
  const duration = (performance.now() - recStart) / 1000;
  $('#rec-time').textContent = '00:00';
  const blob = new Blob(chunks, { type: recMime.split(';')[0] }); chunks = [];
  if (!blob.size) return toast('La grabación quedó vacía');
  const s = getScript(currentId);
  const v = { id: uid(), created: Date.now(), duration, blob, mime: blob.type, title: s?.title || 'Grabación', thumb: recThumb };
  try { await db.put(v); toast('✓ Video guardado en el teléfono'); }
  catch (e) { toast('No hay espacio suficiente para guardar el video'); }
  openReview(v);
}
function grabThumb() {
  try {
    const w = stage.width, h = stage.height; if (!cam.videoWidth) return '';
    const sc = 320 / Math.max(w, h);
    const c = document.createElement('canvas'); c.width = w * sc; c.height = h * sc;
    c.getContext('2d').drawImage(stage, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.7);
  } catch { return ''; }
}

/* ================= Revisión ================= */
let reviewing = null, reviewUrl = null;
function openReview(v) {
  reviewing = v;
  if (reviewUrl) URL.revokeObjectURL(reviewUrl);
  reviewUrl = URL.createObjectURL(v.blob);
  const vid = $('#review-video'); vid.src = reviewUrl;
  $('#review-meta').textContent = `${v.title} · ${fmtTime(v.duration)} · ${fmtBytes(v.blob.size)} · ${fmtDate(v.created)}`;
  $('#review').classList.remove('hidden');
}
function closeReview() {
  $('#review').classList.add('hidden');
  const vid = $('#review-video'); vid.pause(); vid.removeAttribute('src'); vid.load();
  if (reviewUrl) URL.revokeObjectURL(reviewUrl); reviewUrl = null; reviewing = null;
  if ($('#screen-home').classList.contains('active')) renderLibrary();
}
$('#btn-review-close').onclick = closeReview;
$('#btn-review-delete').onclick = async () => {
  if (!reviewing || !confirm('¿Eliminar esta grabación del teléfono?')) return;
  await db.del(reviewing.id); toast('Grabación eliminada'); closeReview();
};
function fileName(v) {
  const ext = v.mime.includes('mp4') ? 'mp4' : 'webm';
  const d = new Date(v.created);
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}_${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}${String(d.getSeconds()).padStart(2, '0')}`;
  return `Teleprox_${stamp}.${ext}`;
}
function download(v) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(v.blob); a.download = fileName(v);
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
$('#btn-save-device').onclick = async () => {
  if (!reviewing) return;
  const file = new File([reviewing.blob], fileName(reviewing), { type: reviewing.mime });
  const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent));
  if (mobile && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: reviewing.title }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  download(reviewing); toast('Descargando video…');
};

/* ================= Hoja de ajustes ================= */
$('#btn-settings').onclick = () => { syncSheet(); $('#sheet').classList.remove('hidden'); };
$('#btn-sheet-close').onclick = () => $('#sheet').classList.add('hidden');
$$('.sheet').forEach(sh => sh.addEventListener('click', e => { if (e.target === sh) { sh.classList.add('hidden'); if (sh.id === 'sheet-music') stopPreview(); } }));
$$('.sheet-x').forEach(b => b.addEventListener('click', () => { b.closest('.sheet').classList.add('hidden'); stopPreview(); }));
const closeSheets = () => { $$('.sheet').forEach(s => s.classList.add('hidden')); stopPreview(); };
new MutationObserver(() => $('#screen-studio').classList.toggle('fx-open', !$('#sheet-fx').classList.contains('hidden'))).observe($('#sheet-fx'), { attributes: true, attributeFilter: ['class'] });
const fmtOut = {
  fontSize: v => v + ' px', speed: v => v, lineHeight: v => (+v).toFixed(2), margin: v => v + '%', prompterHeight: v => v + '%',
  bgOpacity: v => Math.round(v * 100) + '%', musicVol: v => Math.round(v * 100) + '%', voiceVol: v => Math.round(v * 100) + '%',
  musicStart: v => fmtTime(v), fxBright: v => Math.round(v * 100) + '%', fxContrast: v => Math.round(v * 100) + '%',
  fxSat: v => Math.round(v * 100) + '%', fxWarm: v => (v > 0 ? '+' : '') + Math.round(v * 100), fxSmooth: v => Math.round(v * 100) + '%',
  fxSepia: v => Math.round(v * 100) + '%', zoom: v => (+v).toFixed(2) + 'x', guidePos: v => v + '%', voiceThreshold: v => (+v).toFixed(2),
};
function syncSheet() {
  $$('.sheet [data-key]').forEach(el => {
    const k = el.dataset.key;
    if (el.type === 'checkbox') el.checked = !!settings[k];
    else if (el.type === 'range') el.value = settings[k];
    else if (el.classList.contains('seg')) $$('button', el).forEach(b => b.classList.toggle('on', b.dataset.v === String(settings[k])));
  });
  $$('.sheet output[data-for]').forEach(o => o.textContent = fmtOut[o.dataset.for](settings[o.dataset.for]));
}
$$('.sheet input[data-key]').forEach(el => el.addEventListener('input', () => {
  const k = el.dataset.key;
  settings[k] = el.type === 'checkbox' ? el.checked : parseFloat(el.value);
  if (k.startsWith('fx')) settings.fxPreset = 'custom';
  saveSettings(); applySettings();
}));
$$('.sheet .seg').forEach(seg => $$('button', seg).forEach(b => b.addEventListener('click', () => {
  const k = seg.dataset.key; const prevQ = settings.quality;
  if (k === 'orientation') return setOrientation(b.dataset.v);
  settings[k] = b.dataset.v; saveSettings(); applySettings();
  if (k === 'quality' && prevQ !== settings.quality) {
    if (recorder?.state === 'recording') toast('La calidad se aplicará en la próxima grabación');
    else startCamera();
  }
})));
$('#btn-reset-top').onclick = () => { setPlaying(false); scrollPos = 0; scroller.scrollTop = 0; $('#sheet').classList.add('hidden'); };
$('#btn-edit-from-studio').onclick = () => {
  if (recorder?.state === 'recording') return toast('Detén la grabación primero');
  location.replace('#editor');
};

/* ================= Teclado / control Bluetooth ================= */
document.addEventListener('keydown', e => {
  if (!inStudio || e.target.matches('input, textarea')) return;
  const k = e.key;
  if (k === ' ' || k === 'Enter' || k === 'MediaPlayPause') { e.preventDefault(); setPlaying(!playing); }
  else if (k === 'ArrowUp' || k === '+') { e.preventDefault(); changeSpeed(5); }
  else if (k === 'ArrowDown' || k === '-') { e.preventDefault(); changeSpeed(-5); }
  else if (k === 'PageDown' || k === 'ArrowRight') { e.preventDefault(); scroller.scrollTop += scroller.clientHeight * 0.5; scrollPos = scroller.scrollTop; }
  else if (k === 'PageUp' || k === 'ArrowLeft') { e.preventDefault(); scroller.scrollTop -= scroller.clientHeight * 0.5; scrollPos = scroller.scrollTop; }
  else if (k === 'r' || k === 'R') $('#btn-rec').click();
  else if (k === 'Escape') closeSheets();
});

/* ================= Instalación (PWA) ================= */
let installEvt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; $('#btn-install').classList.remove('hidden'); });
addEventListener('appinstalled', () => { $('#btn-install').classList.add('hidden'); toast('¡Teleprox instalada!'); });
$('#btn-install').onclick = async () => {
  if (installEvt) { installEvt.prompt(); await installEvt.userChoice; installEvt = null; $('#btn-install').classList.add('hidden'); }
};
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent));
if (isIOS && !standalone && !localStorage.getItem('teleprox.iosHint')) $('#ios-hint').classList.remove('hidden');
$('#ios-hint .x').onclick = () => { $('#ios-hint').classList.add('hidden'); localStorage.setItem('teleprox.iosHint', '1'); };

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

route();
