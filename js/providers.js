// ── PROVIDER DEFINITIONS ──────────────────────────────────────────────────────
const PROVIDERS = {
  claude: {
    name: 'Claude (Anthropic)', icon: '🟣', badge: 'Claude', badgeClass: 'ai-claude',
    models: [
      { id: 'claude-sonnet-4-20250514', label: 'Claude Sonnet 4 (Recommended)' },
      { id: 'claude-opus-4-20250514',   label: 'Claude Opus 4 (Most Powerful)' },
      { id: 'claude-haiku-4-5-20251001',label: 'Claude Haiku 4.5 (Fastest)' },
    ],
    info: `Get your key at <a href="https://console.anthropic.com" target="_blank">console.anthropic.com</a>. Starts with <code>sk-ant-</code>.`,
    hint: 'Starts with sk-ant-…',
    call: callClaude,
  },
  openai: {
    name: 'ChatGPT (OpenAI)', icon: '🟢', badge: 'GPT', badgeClass: 'ai-openai',
    models: [
      { id: 'gpt-4o',      label: 'GPT-4o (Recommended)' },
      { id: 'gpt-4o-mini', label: 'GPT-4o Mini (Faster)' },
      { id: 'gpt-4-turbo', label: 'GPT-4 Turbo' },
    ],
    info: `Get your key at <a href="https://platform.openai.com/api-keys" target="_blank">platform.openai.com</a>. Starts with <code>sk-</code>.`,
    hint: 'Starts with sk-…',
    call: callOpenAI,
  },
  gemini: {
    name: 'Gemini (Google)', icon: '🔵', badge: 'Gemini', badgeClass: 'ai-gemini',
    models: [
      { id: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash (Recommended)' },
      { id: 'gemini-1.5-pro',   label: 'Gemini 1.5 Pro' },
      { id: 'gemini-1.5-flash', label: 'Gemini 1.5 Flash (Fastest)' },
    ],
    info: `Free tier available at <a href="https://aistudio.google.com/app/apikey" target="_blank">aistudio.google.com</a>. Starts with <code>AIza</code>.`,
    hint: 'Starts with AIza…',
    call: callGemini,
  },
};

// ── SETTINGS STATE ─────────────────────────────────────────────────────────────
let selectedProvider = localStorage.getItem('parakeet_provider') || 'claude';
let apiKey           = localStorage.getItem('parakeet_key')      || '';
let selectedModel    = localStorage.getItem('parakeet_model')    || '';

// ── SETTINGS MODAL ─────────────────────────────────────────────────────────────
function openSettings() {
  populateModal();
  document.getElementById('settingsModal').classList.add('open');
}
function closeSettings() {
  document.getElementById('settingsModal').classList.remove('open');
}
function selectProvider(id, el) {
  selectedProvider = id;
  document.querySelectorAll('.provider-tab').forEach(t => t.classList.remove('active'));
  el.classList.add('active');
  populateProviderDetails();
}
function populateModal() {
  document.querySelectorAll('.provider-tab').forEach((t, i) => {
    t.classList.toggle('active', ['claude','openai','gemini'][i] === selectedProvider);
  });
  populateProviderDetails();
  document.getElementById('apiKeyInput').value = apiKey;
  document.getElementById('modalStatus').textContent = '';
  document.getElementById('modalStatus').className = 'modal-status';
}
function populateProviderDetails() {
  const p = PROVIDERS[selectedProvider];
  document.getElementById('providerInfo').innerHTML = p.info;
  document.getElementById('keyHint').textContent = p.hint;
  const sel = document.getElementById('modelSelect');
  sel.innerHTML = p.models.map(m =>
    `<option value="${m.id}" ${(selectedModel===m.id||(!selectedModel&&p.models[0].id===m.id))?'selected':''}>${m.label}</option>`
  ).join('');
}
function toggleKeyVisibility() {
  const inp = document.getElementById('apiKeyInput');
  inp.type = inp.type === 'password' ? 'text' : 'password';
}
function saveSettings() {
  const key   = document.getElementById('apiKeyInput').value.trim();
  const model = document.getElementById('modelSelect').value;
  const status = document.getElementById('modalStatus');
  if (!key) { status.textContent = '⚠ Please enter an API key.'; status.className='modal-status err'; return; }
  apiKey = key; selectedModel = model;
  localStorage.setItem('parakeet_provider', selectedProvider);
  localStorage.setItem('parakeet_key',      apiKey);
  localStorage.setItem('parakeet_model',    selectedModel);
  status.textContent = '✓ Saved! You\'re connected.';
  status.className = 'modal-status ok';
  updateProviderPill();
  setTimeout(closeSettings, 800);
}
function updateProviderPill() {
  const pill = document.getElementById('providerPill');
  if (apiKey) {
    const p = PROVIDERS[selectedProvider];
    document.getElementById('providerPillIcon').textContent = p.icon;
    document.getElementById('providerPillName').textContent = p.badge;
    pill.classList.add('connected');
  } else {
    document.getElementById('providerPillIcon').textContent = '⚙️';
    document.getElementById('providerPillName').textContent = 'Setup API';
    pill.classList.remove('connected');
  }
}

// ── SYSTEM PROMPT ─────────────────────────────────────────────────────────────
function buildSystemPrompt(interviewType) {
  if (interviewType === '__tips__') {
    return `You are an interview coach. Given a question and answer, return ONLY a valid JSON array of 3 tip objects.
Each: {"type":"star"|"code"|"default","label":"short label","text":"tip text max 60 words"}.
No markdown, no backticks, no preamble. Just raw JSON array.`;
  }
  return `You are an expert interview coach helping a candidate answer interview questions in real-time during a live interview.

Interview type: ${interviewType}

RULES:
1. Rewrite the raw question into a clean, formal interview question (fix grammar, remove filler words).
   Return it on the FIRST LINE prefixed with "Q: "
2. Then on a new line, give a strong bullet-point answer the candidate can speak aloud.
   Each bullet starts with "• "
3. Use <strong> tags to highlight key terms.
4. For SWE/Coding, include a short code snippet in <code> tags if helpful.
5. Keep answer to 5–7 bullets max. Be concise and natural.
6. Do NOT write preamble like "Here's an answer". Start directly with "Q: ".

Format EXACTLY:
Q: [cleaned question]
• [bullet 1]
• [bullet 2]
...`;
}

// ── API ROUTER ────────────────────────────────────────────────────────────────
async function callAI(question, interviewType) {
  if (!apiKey) throw new Error('NO_KEY');
  return await PROVIDERS[selectedProvider].call(question, interviewType);
}
async function callAIForTips(q, a) {
  if (!apiKey) return null;
  return await PROVIDERS[selectedProvider].call(`Question: ${q}\nAnswer: ${a}`, '__tips__');
}

// ── CLAUDE ────────────────────────────────────────────────────────────────────
async function callClaude(question, interviewType) {
  const model = selectedModel || 'claude-sonnet-4-20250514';
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model, max_tokens: 1024,
      system: buildSystemPrompt(interviewType),
      messages: [{ role: 'user', content: question }],
    }),
  });
  if (!res.ok) { const e = await res.json().catch(()=>({})); throw new Error(e?.error?.message || `Claude ${res.status}`); }
  const data = await res.json();
  return data.content?.[0]?.text || '';
}

// ── OPENAI ────────────────────────────────────────────────────────────────────
async function callOpenAI(question, interviewType) {
  const model = selectedModel || 'gpt-4o';
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type':'application/json', 'Authorization':`Bearer ${apiKey}` },
    body: JSON.stringify({
      model, max_tokens: 1024,
      messages: [
        { role:'system', content: buildSystemPrompt(interviewType) },
        { role:'user',   content: question },
      ],
    }),
  });
  if (!res.ok) { const e = await res.json().catch(()=>({})); throw new Error(e?.error?.message || `OpenAI ${res.status}`); }
  const data = await res.json();
  return data.choices?.[0]?.message?.content || '';
}

// ── GEMINI ────────────────────────────────────────────────────────────────────
async function callGemini(question, interviewType) {
  const model = selectedModel || 'gemini-2.0-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type':'application/json' },
    body: JSON.stringify({
      system_instruction: { parts:[{ text: buildSystemPrompt(interviewType) }] },
      contents: [{ role:'user', parts:[{ text: question }] }],
      generationConfig: { maxOutputTokens: 1024 },
    }),
  });
  if (!res.ok) { const e = await res.json().catch(()=>({})); throw new Error(e?.error?.message || `Gemini ${res.status}`); }
  const data = await res.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text || '';
}
