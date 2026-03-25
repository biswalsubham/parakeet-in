// ── APP STATE ──────────────────────────────────────────────────────────────────
let sessions       = JSON.parse(localStorage.getItem('parakeet_sessions') || '[]');
let currentSession = null;
let interviewType  = 'General';
let isThinking     = false;
let currentCard    = null; // the active Q&A card being built

// ── INIT ───────────────────────────────────────────────────────────────────────
function init() {
  setupSpeechRecognition();
  updateProviderPill();
  renderSidebar();
  renderHistory();
  updateHistoryBadge();

  if (!apiKey) {
    document.getElementById('noKeyBanner').style.display = 'flex';
  }

  if (sessions.length > 0) loadSession(sessions[0].id);
  else newSession();
}

// ── SESSION MANAGEMENT ─────────────────────────────────────────────────────────
function newSession() {
  const id = 'sess_' + Date.now();
  const sess = {
    id, title: 'Session ' + (sessions.length + 1),
    type: interviewType, date: new Date().toLocaleDateString(),
    messages: [], created: Date.now(),
  };
  sessions.unshift(sess);
  saveSessions();
  loadSession(id);
  renderSidebar();
  renderHistory();
  updateHistoryBadge();
}

function loadSession(id) {
  currentSession = sessions.find(s => s.id === id);
  if (!currentSession) return;
  interviewType = currentSession.type || 'General';
  document.querySelectorAll('.type-chip').forEach(c => {
    c.classList.toggle('active', c.textContent.trim() === interviewType);
  });
  renderCards();
  renderSidebar();
}

function deleteSession(id, e) {
  e.stopPropagation();
  if (!confirm('Delete this session?')) return;
  sessions = sessions.filter(s => s.id !== id);
  if (currentSession?.id === id) { currentSession = null; renderCards(); }
  saveSessions(); renderSidebar(); renderHistory(); updateHistoryBadge();
}

function saveSessions() {
  localStorage.setItem('parakeet_sessions', JSON.stringify(sessions));
}

function setType(el, type) {
  interviewType = type;
  document.querySelectorAll('.type-chip').forEach(c => c.classList.remove('active'));
  el.classList.add('active');
  if (currentSession) { currentSession.type = type; saveSessions(); }
}

// ── SUBMIT (called by auto-silence AND manual button) ─────────────────────────
async function submitQuestion(rawQuestion) {
  const q = (rawQuestion || document.getElementById('questionInput').value).trim();
  if (!q || isThinking) return;

  // Clear manual input if used
  const input = document.getElementById('questionInput');
  input.value = ''; autoResize(input);

  if (!apiKey) { openSettings(); return; }
  if (!currentSession) newSession();

  isThinking = true;
  document.getElementById('aiAnswerBtn').disabled = true;

  // Detect which mode triggered this
  const triggerMode = (typeof captureMode !== 'undefined') ? captureMode : 'manual';

  // Create a live card showing the raw heard question + loading state
  currentCard = createCard(q, null, triggerMode);
  scrollToBottom();

  try {
    const raw = await callAI(q, interviewType);
    const { cleanQ, bullets } = parseResponse(raw, q);

    // Update card with cleaned question + bullets
    updateCard(currentCard, cleanQ, bullets, false, triggerMode);

    // Save to session
    currentSession.messages.push({
      role: 'qa', question: cleanQ, bullets, raw, provider: selectedProvider, mode: triggerMode, ts: Date.now()
    });
    if (currentSession.messages.length === 1) {
      currentSession.title = cleanQ.slice(0, 42) + (cleanQ.length > 42 ? '…' : '');
    }
    saveSessions(); renderSidebar(); renderHistory();

    // Update tips
    updateTips(cleanQ, bullets.join(' '));

  } catch (err) {
    const msg = err.message === 'NO_KEY'
      ? 'No API key — click ⚙️ to configure.'
      : err.message;
    updateCard(currentCard, q, [`❌ Error: ${msg}`], true);
  }

  isThinking = false;
  document.getElementById('aiAnswerBtn').disabled = false;
  updateHistoryBadge();
  scrollToBottom();
}

// Manual "AI Answer" button handler
function manualSubmit() {
  const input = document.getElementById('questionInput');
  const q = input.value.trim();
  if (q) submitQuestion(q);
}

// ── RESPONSE PARSER ────────────────────────────────────────────────────────────
// Parses the AI response which should be:
//   Q: cleaned question
//   • bullet 1
//   • bullet 2
function parseResponse(raw, fallbackQ) {
  const lines = raw.split('\n').map(l => l.trim()).filter(Boolean);
  let cleanQ  = fallbackQ;
  let bullets = [];

  for (const line of lines) {
    if (line.startsWith('Q:')) {
      cleanQ = line.replace(/^Q:\s*/, '').trim();
    } else if (line.startsWith('•') || line.startsWith('-') || line.startsWith('*')) {
      bullets.push(line.replace(/^[•\-*]\s*/, '').trim());
    } else if (bullets.length > 0) {
      // continuation of last bullet
      bullets[bullets.length - 1] += ' ' + line;
    }
  }

  // Fallback: if no bullets found, split by sentence
  if (bullets.length === 0) {
    bullets = raw
      .replace(/^Q:.*\n?/m, '')
      .split(/(?<=[.!?])\s+/)
      .filter(s => s.trim().length > 10)
      .slice(0, 7);
  }

  return { cleanQ, bullets };
}

// ── CARD RENDERING ─────────────────────────────────────────────────────────────
function renderCards() {
  const area = document.getElementById('cardsArea');
  const msgs = currentSession?.messages || [];

  if (msgs.length === 0) {
    area.innerHTML = `<div class="empty-state">
      <div class="empty-icon">🎤</div>
      <h3>Ready when you are</h3>
      <p>Start the mic and speak the interview question out loud. AI answers automatically.</p>
    </div>`;
    return;
  }
  area.innerHTML = msgs.map(m => buildCardHTML(m.question, m.bullets, false, m.provider, m.mode)).join('');
}

function createCard(question, bullets, mode) {
  const area = document.getElementById('cardsArea');
  const empty = area.querySelector('.empty-state');
  if (empty) empty.remove();
  const div = document.createElement('div');
  div.className = 'qa-card loading';
  div.innerHTML = buildCardHTML(question, bullets, true, null, mode);
  area.appendChild(div);
  return div;
}

function updateCard(card, question, bullets, isError = false, mode = null) {
  card.classList.remove('loading');
  card.innerHTML = buildCardHTML(question, bullets, false, null, mode);
}

function buildCardHTML(question, bullets, loading = false, provider = null, mode = null) {
  const p = PROVIDERS[provider || selectedProvider] || PROVIDERS.claude;
  const now = new Date().toLocaleTimeString([], { hour:'2-digit', minute:'2-digit' });

  // Mode badge
  const modeLabel = mode === 'toggle' ? '🔀 Toggle' : mode === 'auto' ? '🤖 Auto' : '⌨️ Manual';
  const modeCls   = mode === 'toggle' ? 'badge-toggle' : mode === 'auto' ? 'badge-auto' : 'badge-manual';

  const bulletsHTML = loading
    ? `<div class="thinking-row"><div class="dots"><div class="dot"></div><div class="dot"></div><div class="dot"></div></div> <span>Generating answer…</span></div>`
    : (bullets || []).map(b => `<li>${b}</li>`).join('');

  return `<div class="qa-card-inner">
    <div class="card-question">
      <span class="card-q-icon">💬</span>
      <div>
        <div class="card-q-label">Question</div>
        <div class="card-q-text">${escHtml(question)}</div>
      </div>
      <button class="card-copy-btn" onclick="copyCard(this)" title="Copy answer">⧉</button>
    </div>
    <div class="card-answer">
      <div class="card-a-header">
        <span class="card-star">⭐</span>
        <span class="card-a-label">Answer</span>
      </div>
      <ul class="card-bullets">${bulletsHTML}</ul>
    </div>
    <div class="card-meta">AI Answer (${p.badge}) · ${now} <span class="card-mode-badge ${modeCls}">${modeLabel}</span></div>
  </div>`;
}

function copyCard(btn) {
  const card = btn.closest('.qa-card-inner') || btn.closest('.qa-card');
  const qText  = card.querySelector('.card-q-text')?.textContent || '';
  const bullets = [...card.querySelectorAll('.card-bullets li')].map(li => '• ' + li.textContent).join('\n');
  const text = `Q: ${qText}\n\n${bullets}`;
  navigator.clipboard.writeText(text).then(() => {
    btn.textContent = '✓'; setTimeout(() => { btn.textContent = '⧉'; }, 1500);
  });
}

function scrollToBottom() {
  const area = document.getElementById('cardsArea');
  area.scrollTop = area.scrollHeight;
}

// ── TIPS ───────────────────────────────────────────────────────────────────────
async function updateTips(question, answerText) {
  const tipsList = document.getElementById('tipsList');
  tipsList.innerHTML = '<div style="padding:10px;color:var(--text3);font-size:12px">Loading tips…</div>';
  try {
    const raw = await callAIForTips(question, answerText);
    if (!raw) throw new Error();
    const clean = raw.replace(/```json|```/g,'').trim();
    const tips  = JSON.parse(clean);
    tipsList.innerHTML = tips.map(t => `
      <div class="tip-card ${t.type}">
        <div class="tip-label ${t.type}">${t.type==='star'?'★ ':''}${escHtml(t.label)}</div>
        ${escHtml(t.text)}
      </div>`).join('');
  } catch {
    tipsList.innerHTML = `
      <div class="tip-card star"><div class="tip-label star">★ STAR Method</div>Structure answers as Situation → Task → Action → Result.</div>
      <div class="tip-card"><div class="tip-label default">Pause</div>Take 2–3 seconds before answering. It shows confidence.</div>
      <div class="tip-card"><div class="tip-label default">Ask Back</div>End with a thoughtful follow-up question to the interviewer.</div>`;
  }
}

// ── HISTORY ────────────────────────────────────────────────────────────────────
function renderHistory() {
  const grid = document.getElementById('historyGrid');
  if (sessions.length === 0) {
    grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:60px;color:var(--text3)">
      <div style="font-size:36px;margin-bottom:12px">📋</div>
      <div style="font-size:16px;font-weight:500;color:var(--text2);margin-bottom:6px">No sessions yet</div>
      <div style="font-size:13px">Start your first interview session.</div>
    </div>`;
    return;
  }
  grid.innerHTML = sessions.map(s => {
    const qCount = s.messages.length;
    const firstA = s.messages[0];
    return `<div class="history-card" onclick="switchTab('interview');loadSession('${s.id}')">
      <span class="session-type ${typeClass(s.type)}">${s.type||'General'}</span>
      <div class="history-card-title">${escHtml(s.title)}</div>
      <div class="history-card-meta">${s.date}</div>
      ${firstA ? `<div class="history-card-preview">${(firstA.bullets||[]).join(' ').replace(/<[^>]*>/g,'').slice(0,120)}…</div>` : '<div class="history-card-preview" style="color:var(--text3)">No answers yet</div>'}
      <div class="history-card-footer">
        <span class="q-count">${qCount} question${qCount!==1?'s':''}</span>
        <button class="del-btn" onclick="deleteSession('${s.id}',event)">Delete</button>
      </div>
    </div>`;
  }).join('');
}

function renderSidebar() {
  const list = document.getElementById('sessionsList');
  if (!sessions.length) {
    list.innerHTML = '<div style="padding:14px;color:var(--text3);font-size:13px;text-align:center">No sessions yet</div>';
    return;
  }
  list.innerHTML = sessions.map(s => `
    <div class="session-item ${currentSession?.id===s.id?'active':''}" onclick="loadSession('${s.id}')">
      <span class="session-type ${typeClass(s.type)}">${s.type||'General'}</span>
      <div class="session-title">${escHtml(s.title)}</div>
      <div class="session-meta">${s.date} · ${s.messages.length}q</div>
    </div>`).join('');
}

function updateHistoryBadge() {
  document.getElementById('historyCount').textContent = sessions.length;
}

// ── TAB SWITCH ─────────────────────────────────────────────────────────────────
function switchTab(tab) {
  document.querySelectorAll('.tab').forEach((t,i) => {
    t.classList.toggle('active', (i===0&&tab==='interview')||(i===1&&tab==='history'));
  });
  document.getElementById('interviewView').classList.toggle('active', tab==='interview');
  document.getElementById('historyView').classList.toggle('active', tab==='history');
  if (tab==='history') renderHistory();
}

// ── UTILS ──────────────────────────────────────────────────────────────────────
function typeClass(type) {
  return { 'SWE / Coding':'type-swe','System Design':'type-system','HR / Behavioral':'type-hr' }[type] || 'type-general';
}
function escHtml(t='') {
  return String(t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
function handleKey(e) {
  if (e.key==='Enter'&&!e.shiftKey) { e.preventDefault(); manualSubmit(); }
}
function autoResize(el) {
  el.style.height='auto'; el.style.height=Math.min(el.scrollHeight,120)+'px';
}
function clearCurrent() {
  document.getElementById('questionInput').value='';
  autoResize(document.getElementById('questionInput'));
  setStatusText('Cleared — listening…');
}

document.addEventListener('DOMContentLoaded', init);
