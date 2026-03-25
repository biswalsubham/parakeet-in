// ═══════════════════════════════════════════════════════════════════════════
// SPEECH ENGINE — Dual Mode
//
// MODE 2 — TOGGLE:  User manually switches between "Me Speaking" / "Interviewer Speaking"
//   • When "Interviewer" → mic captures + sends to AI after silence
//   • When "Me"          → mic still captures (shows in UI) but NEVER fires AI
//
// MODE 3 — AUTO HEURISTIC: App tries to guess who spoke based on:
//   • Does transcript end with "?" → likely a question → fire AI
//   • Word count < AUTO_Q_WORD_LIMIT → short = question, long = your answer
//   • Falls back to a "Send to AI?" confirmation toast if ambiguous
// ═══════════════════════════════════════════════════════════════════════════

let recognition    = null;
let isListening    = false;
let silenceTimer   = null;
let lastTranscript = '';
let pendingToast   = null;   // the ambiguous-case confirmation toast

// ── CONFIG ────────────────────────────────────────────────────────────────────
const SILENCE_DELAY     = 1500;  // ms of silence before processing
const AUTO_Q_WORD_LIMIT = 35;    // words; shorter = likely a question
const TOAST_TIMEOUT     = 6000;  // ms before ambiguous toast auto-dismisses

// ── SPEAKER MODE ──────────────────────────────────────────────────────────────
//  'toggle' = user controls with the toggle switch
//  'auto'   = heuristic decides
let captureMode    = localStorage.getItem('parakeet_captureMode') || 'toggle';
//  'interviewer' or 'me'  (only used when captureMode === 'toggle')
let speakerRole    = localStorage.getItem('parakeet_speakerRole') || 'interviewer';

// ── SETUP ─────────────────────────────────────────────────────────────────────
function setupSpeechRecognition() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    setStatusText('Voice not supported — use Chrome or Edge');
    const btn = document.getElementById('micBtn');
    if (btn) { btn.style.opacity = '0.35'; btn.title = 'Use Chrome/Edge for voice'; }
    return;
  }
  buildRecognition(SR);
  restoreUIState();
}

function buildRecognition(SR) {
  recognition = new SR();
  recognition.continuous     = true;
  recognition.interimResults = true;
  recognition.lang           = 'en-US';

  recognition.onstart = () => {
    document.getElementById('micBtn')?.classList.add('recording');
    document.getElementById('statusDot')?.classList.add('active');
    document.getElementById('waveform').style.display = 'flex';
    document.getElementById('micBtn').textContent = '⏹';
    updateStatusForMode();
    startSessionTimer();
  };

  recognition.onresult = (e) => {
    let interim = '', final = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const t = e.results[i][0].transcript;
      if (e.results[i].isFinal) final += t;
      else interim += t;
    }

    const current = (final || interim).trim();
    if (!current) return;

    const input = document.getElementById('questionInput');
    if (input) { input.value = current; autoResize(input); }

    lastTranscript = current;
    clearTimeout(silenceTimer);
    dismissToast();

    if (final) {
      silenceTimer = setTimeout(() => {
        if (!lastTranscript) return;
        const raw = lastTranscript;
        lastTranscript = '';
        if (input) { input.value = ''; autoResize(input); }
        handleSpeechEnd(raw);
      }, SILENCE_DELAY);
    }
  };

  recognition.onerror = (e) => {
    if (e.error === 'not-allowed') {
      setStatusText('Mic blocked — allow mic access in browser settings');
      stopListening(); return;
    }
    restartIfListening();
  };

  recognition.onend = () => restartIfListening();
}

// ── CORE DECISION ENGINE ───────────────────────────────────────────────────────
function handleSpeechEnd(raw) {
  if (captureMode === 'toggle') {
    handleToggleMode(raw);
  } else {
    handleAutoMode(raw);
  }
}

// ── MODE 2: TOGGLE ────────────────────────────────────────────────────────────
function handleToggleMode(raw) {
  if (speakerRole === 'me') {
    // You are speaking — ignore, don't send to AI
    setStatusText('Your speech ignored — switch to Interviewer to capture questions');
    setTimeout(updateStatusForMode, 2500);
    return;
  }
  // Interviewer is speaking → process as question
  const cleaned = extractQuestion(raw);
  setStatusText('Interviewer question captured → asking AI…');
  submitQuestion(cleaned).then(() => {
    if (isListening) updateStatusForMode();
  });
}

// ── MODE 3: AUTO HEURISTIC ────────────────────────────────────────────────────
function handleAutoMode(raw) {
  const wordCount  = raw.trim().split(/\s+/).length;
  const hasQ       = /\?/.test(raw);
  const endsWithQ  = raw.trim().endsWith('?');
  const isShort    = wordCount <= AUTO_Q_WORD_LIMIT;

  // Strong signals → definitely a question
  if (endsWithQ && isShort) {
    sendToAI(raw, 'Question detected (ends with ?)');
    return;
  }

  // Medium signal → short but no question mark
  if (isShort && wordCount <= 15) {
    sendToAI(raw, 'Short phrase — treating as question');
    return;
  }

  // Ambiguous → show confirmation toast
  if (isShort && hasQ) {
    sendToAI(raw, 'Contains question → sending to AI');
    return;
  }

  // Long speech → likely your own answer, show toast to confirm
  showAmbiguousToast(raw, wordCount);
}

function sendToAI(raw, reason) {
  const cleaned = extractQuestion(raw);
  setStatusText(`${reason}…`);
  submitQuestion(cleaned).then(() => {
    if (isListening) updateStatusForMode();
  });
}

// ── AMBIGUOUS TOAST ───────────────────────────────────────────────────────────
// Shows a small overlay: "Was this a question?" [Yes, send] [No, ignore]
function showAmbiguousToast(raw, wordCount) {
  dismissToast();

  const toast = document.createElement('div');
  toast.id        = 'ambiguousToast';
  toast.className = 'ambiguous-toast';
  toast.innerHTML = `
    <div class="toast-body">
      <div class="toast-icon">🤔</div>
      <div class="toast-content">
        <div class="toast-title">Was this the interviewer's question?</div>
        <div class="toast-preview">"${raw.slice(0, 80)}${raw.length > 80 ? '…' : ''}"</div>
        <div class="toast-words">${wordCount} words — seems long for a question</div>
      </div>
    </div>
    <div class="toast-actions">
      <button class="toast-yes" onclick="toastYes()">✓ Yes, get AI answer</button>
      <button class="toast-no"  onclick="toastNo()">✕ No, it's my answer</button>
    </div>
    <div class="toast-progress"><div class="toast-bar" id="toastBar"></div></div>
  `;
  document.getElementById('cardsArea').prepend(toast);
  pendingToast = { raw, toast };

  // Auto-dismiss after timeout
  setTimeout(() => {
    if (pendingToast?.raw === raw) toastNo();
  }, TOAST_TIMEOUT);
}

function toastYes() {
  if (!pendingToast) return;
  const raw = pendingToast.raw;
  dismissToast();
  sendToAI(raw, 'Confirmed as question');
}

function toastNo() {
  dismissToast();
  setStatusText('Ignored — your own speech. Listening for next question…');
  setTimeout(updateStatusForMode, 2000);
}

function dismissToast() {
  const existing = document.getElementById('ambiguousToast');
  if (existing) existing.remove();
  pendingToast = null;
}

// ── MODE SWITCHING (UI) ────────────────────────────────────────────────────────
function setCaptureMode(mode) {
  captureMode = mode;
  localStorage.setItem('parakeet_captureMode', mode);
  updateModeUI();
  updateStatusForMode();
}

function setSpeakerRole(role) {
  speakerRole = role;
  localStorage.setItem('parakeet_speakerRole', role);
  updateSpeakerToggleUI();
  updateStatusForMode();
}

function updateModeUI() {
  document.querySelectorAll('.mode-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.mode === captureMode);
  });
  const togglePanel = document.getElementById('speakerTogglePanel');
  if (togglePanel) togglePanel.style.display = captureMode === 'toggle' ? 'flex' : 'none';
}

function updateSpeakerToggleUI() {
  document.querySelectorAll('.speaker-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.role === speakerRole);
  });
  // Visual cue on mic button
  const mic = document.getElementById('micBtn');
  if (mic && isListening) {
    mic.style.outline = speakerRole === 'interviewer'
      ? '3px solid #2d6a4f'
      : '3px solid #d4a017';
  }
}

function updateStatusForMode() {
  if (!isListening) {
    setStatusText('Click 🎤 to start listening');
    return;
  }
  if (captureMode === 'toggle') {
    if (speakerRole === 'interviewer') {
      setStatusText('👔 Capturing interviewer — speak now, AI answers automatically');
    } else {
      setStatusText('🙋 Your turn — mic on but AI paused. Switch when interviewer speaks.');
    }
  } else {
    setStatusText('🤖 Auto-detect mode — listening for interview questions…');
  }
}

function restoreUIState() {
  updateModeUI();
  updateSpeakerToggleUI();
}

// ── MIC CONTROLS ──────────────────────────────────────────────────────────────
function startListening() {
  if (!recognition) return;
  isListening = true;
  try { recognition.start(); } catch {}
}

function stopListening() {
  isListening = false;
  clearTimeout(silenceTimer);
  dismissToast();
  try { recognition?.stop(); } catch {}
  const mic = document.getElementById('micBtn');
  if (mic) { mic.classList.remove('recording'); mic.textContent = '🎤'; mic.style.outline = ''; }
  document.getElementById('statusDot')?.classList.remove('active');
  document.getElementById('waveform').style.display = 'none';
  setStatusText('Mic off — click 🎤 to start');
  stopSessionTimer();
}

function restartIfListening() {
  if (!isListening) return;
  setTimeout(() => { try { recognition?.start(); } catch {} }, 250);
}

function toggleMic() {
  if (isListening) stopListening();
  else startListening();
}

// ── QUESTION CLEANER ──────────────────────────────────────────────────────────
function extractQuestion(raw) {
  let q = raw.trim();
  const fillers = [
    /^(hello|hi|hey|ok|okay|so|right|alright)[,!?.]?\s*/i,
    /^(uh+|um+|like|well)[,.]?\s*/i,
    /^(can you|could you|please|tell me|explain)\s*/i,
    /^(the question is|my question is|question[:\s]+)/i,
    /^(next question[:\s]*)/i,
  ];
  for (const re of fillers) q = q.replace(re, '');
  q = q.trim();
  if (!q) return raw;
  q = q.charAt(0).toUpperCase() + q.slice(1);
  if (!q.match(/[?.!]$/)) q += '?';
  return q;
}

// ── STATUS + TIMER ────────────────────────────────────────────────────────────
function setStatusText(t) {
  const el = document.getElementById('statusText');
  if (el) el.textContent = t;
}

let sessionTimerInterval = null;
let sessionSeconds       = 0;

function startSessionTimer() {
  if (sessionTimerInterval) return;
  sessionSeconds = 0;
  updateTimerDisplay();
  sessionTimerInterval = setInterval(() => { sessionSeconds++; updateTimerDisplay(); }, 1000);
}

function stopSessionTimer() {
  clearInterval(sessionTimerInterval);
  sessionTimerInterval = null;
  const el = document.getElementById('sessionTimer');
  if (el) el.textContent = '0 secs';
}

function updateTimerDisplay() {
  const el = document.getElementById('sessionTimer');
  if (!el) return;
  const m = Math.floor(sessionSeconds / 60);
  const s = sessionSeconds % 60;
  el.textContent = m > 0 ? `${m}m ${String(s).padStart(2,'0')}s` : `${s} secs`;
}
