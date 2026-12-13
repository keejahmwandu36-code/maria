const SYNC_QUEUE_KEY = "maria_sync_queue_v1";
const ARCHIVE_CACHE_KEY = "maria_archived_sessions_v1";
const STOCK_CACHE_KEY = "maria_pharmacy_stock_v1";
const GEMINI_KEY_STORAGE = "maria_gemini_api_key_v1";

const state = {
  supabase: null,
  session: null,
  profile: null,
  isAdmin: false,
  soapAutoMode: true,
  messages: [],
  archivedSessions: [],
  pharmacyStock: [],
  syncQueue: [],
  recognition: null,
  isListening: false,
  isSyncing: false
};

const els = {};

function cacheElements() {
  const ids = [
    "sidebar", "menuToggleBtn", "networkStatusBadge", "adminAuthStatus",
    "syncQueueCount", "flushQueueBtn", "openAdminLoginBtn", "openAdminPanelBtn",
    "adminLogoutBtn", "newConsultationBtn", "geminiKeyInput", "patientNameInput",
    "patientAgeInput", "patientSexInput", "patientVitalsInput", "archivedCountLabel",
    "exportJsonBtn", "archiveList", "transcribeModeBtn", "soapModeState",
    "archiveBtn", "chatFeed", "recordingBar", "recordingStatusText", "stopVoiceBtn",
    "composerForm", "voiceBtn", "promptInput", "sendBtn", "adminLoginModal",
    "closeAdminLoginBtn", "adminLoginForm", "adminEmailInput", "adminPasswordInput",
    "adminLoginError", "cancelAdminLoginBtn", "submitAdminLoginBtn", "adminPanelModal",
    "closeAdminPanelBtn", "tabStockBtn", "tabArchiveBtn", "stockTab", "archiveTab",
    "stockForm", "stockEditId", "stockMedName", "stockQty", "stockReorder",
    "stockUnit", "saveStockBtn", "cancelStockEditBtn", "stockTableBody",
    "adminArchiveViewer"
  ];
  ids.forEach((id) => {
    els[id] = document.getElementById(id);
  });
}

function initSupabase() {
  const cfg = window.MARIA_CONFIG || {};
  const url = cfg.SUPABASE_URL || "https://keaqfvugocldyxjkkscd.supabase.co";
  const key = cfg.SUPABASE_ANON_KEY || "sb_publishable_-VjIFTNjfBnhJhWpZLipWw_ZhF6Ds3Z";

  if (window.supabase && typeof window.supabase.createClient === "function") {
    state.supabase = window.supabase.createClient(url, key);
  }
}

function loadLocalData() {
  try {
    state.syncQueue = JSON.parse(localStorage.getItem(SYNC_QUEUE_KEY) || "[]");
  } catch {
    state.syncQueue = [];
  }
  try {
    state.archivedSessions = JSON.parse(localStorage.getItem(ARCHIVE_CACHE_KEY) || "[]");
  } catch {
    state.archivedSessions = [];
  }
  try {
    state.pharmacyStock = JSON.parse(localStorage.getItem(STOCK_CACHE_KEY) || "[]");
  } catch {
    state.pharmacyStock = [];
  }

  const savedKey = localStorage.getItem(GEMINI_KEY_STORAGE);
  if (savedKey && els.geminiKeyInput) {
    els.geminiKeyInput.value = savedKey;
  }
}

function saveLocalData() {
  localStorage.setItem(SYNC_QUEUE_KEY, JSON.stringify(state.syncQueue));
  localStorage.setItem(ARCHIVE_CACHE_KEY, JSON.stringify(state.archivedSessions));
  localStorage.setItem(STOCK_CACHE_KEY, JSON.stringify(state.pharmacyStock));
}

function updateNetworkBadge() {
  const online = navigator.onLine;
  if (!els.networkStatusBadge) return;

  if (state.syncQueue.length > 0 && !online) {
    els.networkStatusBadge.textContent = "Offline Cache";
    els.networkStatusBadge.className = "status-badge offline";
  } else if (online) {
    els.networkStatusBadge.textContent = "Online";
    els.networkStatusBadge.className = "status-badge live";
  } else {
    els.networkStatusBadge.textContent = "Offline";
    els.networkStatusBadge.className = "status-badge offline";
  }
}

function updateQueueUI() {
  const count = state.syncQueue.length;
  if (els.syncQueueCount) {
    els.syncQueueCount.textContent = `${count} pending`;
  }
  if (els.flushQueueBtn) {
    els.flushQueueBtn.disabled = count === 0 || !navigator.onLine || state.isSyncing;
    els.flushQueueBtn.textContent = state.isSyncing ? "Syncing..." : "Sync Now";
  }
  updateNetworkBadge();
}

function enqueueAction(action) {
  state.syncQueue.push({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
    ...action
  });
  saveLocalData();
  updateQueueUI();
}

async function processSingleQueuedItem(item) {
  if (!state.supabase) return false;

  if (item.type === "upsert_stock") {
    const payload = { ...item.payload };
    delete payload.id;
    const { error } = await state.supabase
      .from("pharmacy_stock")
      .upsert(payload, { onConflict: "medication_name" });
    if (error) throw error;
    return true;
  }

  if (item.type === "delete_stock") {
    const { error } = await state.supabase
      .from("pharmacy_stock")
      .delete()
      .eq("id", item.payload.id);
    if (error) throw error;
    return true;
  }

  if (item.type === "archive_consultation") {
    const { error } = await state.supabase
      .from("consultations")
      .insert([item.payload]);
    if (error) throw error;
    return true;
  }

  return true;
}

async function flushSyncQueue() {
  if (state.isSyncing || !navigator.onLine || state.syncQueue.length === 0) {
    updateQueueUI();
    return;
  }

  state.isSyncing = true;
  updateQueueUI();

  const remaining = [];
  for (let i = 0; i < state.syncQueue.length; i += 1) {
    const item = state.syncQueue[i];
    try {
      await processSingleQueuedItem(item);
    } catch {
      remaining.push(item, ...state.syncQueue.slice(i + 1));
      break;
    }
  }

  state.syncQueue = remaining;
  saveLocalData();
  state.isSyncing = false;
  updateQueueUI();

  await fetchRemoteStock();
  await fetchRemoteConsultations();
  renderStockTable();
  renderArchiveSidebar();
  renderAdminArchiveViewer();
}

function updateAuthUI() {
  if (state.session && state.isAdmin) {
    const label = state.profile?.full_name || state.session.user.email || "Admin";
    els.adminAuthStatus.textContent = `Signed in as ${label} (Admin)`;
    els.openAdminLoginBtn.classList.add("hidden");
    els.openAdminPanelBtn.classList.remove("hidden");
    els.adminLogoutBtn.classList.remove("hidden");
  } else if (state.session) {
    els.adminAuthStatus.textContent = `Signed in (${state.session.user.email})`;
    els.openAdminLoginBtn.classList.add("hidden");
    els.openAdminPanelBtn.classList.add("hidden");
    els.adminLogoutBtn.classList.remove("hidden");
  } else {
    els.adminAuthStatus.textContent = "Signed out (Clinical Mode)";
    els.openAdminLoginBtn.classList.remove("hidden");
    els.openAdminPanelBtn.classList.add("hidden");
    els.adminLogoutBtn.classList.add("hidden");
  }
}

async function refreshProfileRole() {
  state.isAdmin = false;
  state.profile = null;

  if (!state.supabase || !state.session?.user) {
    updateAuthUI();
    return;
  }

  const { data } = await state.supabase
    .from("profiles")
    .select("id, full_name, role")
    .eq("id", state.session.user.id)
    .single();

  if (data) {
    state.profile = data;
    state.isAdmin = data.role === "admin";
  }
  updateAuthUI();
}

async function initAuthListener() {
  if (!state.supabase) {
    updateAuthUI();
    return;
  }

  const { data } = await state.supabase.auth.getSession();
  state.session = data?.session || null;
  await refreshProfileRole();

  state.supabase.auth.onAuthStateChange(async (_event, session) => {
    state.session = session;
    await refreshProfileRole();
    if (session && navigator.onLine) {
      await fetchRemoteStock();
      await fetchRemoteConsultations();
      renderStockTable();
      renderArchiveSidebar();
      renderAdminArchiveViewer();
    }
  });
}

async function fetchRemoteStock() {
  if (!state.supabase || !navigator.onLine) return;
  const { data, error } = await state.supabase
    .from("pharmacy_stock")
    .select("*")
    .order("medication_name", { ascending: true });

  if (!error && Array.isArray(data)) {
    state.pharmacyStock = data;
    saveLocalData();
  }
}

async function fetchRemoteConsultations() {
  if (!state.supabase || !navigator.onLine) return;
  const { data, error } = await state.supabase
    .from("consultations")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(50);

  if (!error && Array.isArray(data)) {
    state.archivedSessions = data;
    saveLocalData();
  }
}

function getStockStatus(item) {
  const qty = Number(item.quantity || 0);
  const reorder = Number(item.reorder_level ?? 10);
  if (qty <= 0) return { label: "Out of Stock", cls: "badge-danger" };
  if (qty <= reorder) return { label: "Low Stock", cls: "badge-warn" };
  return { label: "In Stock", cls: "badge-ok" };
}

function renderStockTable() {
  if (!els.stockTableBody) return;
  if (!state.pharmacyStock.length) {
    els.stockTableBody.innerHTML = `<tr><td colspan="5" class="muted-cell">No pharmacy stock items recorded yet.</td></tr>`;
    return;
  }

  els.stockTableBody.innerHTML = state.pharmacyStock
    .map((item) => {
      const st = getStockStatus(item);
      const id = item.id || item.medication_name;
      return `
        <tr>
          <td><strong>${escapeHtml(item.medication_name)}</strong><div class="sub-muted">${escapeHtml(item.unit || "units")}</div></td>
          <td>${Number(item.quantity || 0)}</td>
          <td>${Number(item.reorder_level ?? 10)}</td>
          <td><span class="pill-tag ${st.cls}">${st.label}</span></td>
          <td>
            <button type="button" class="mini-btn" onclick="startEditStock('${escapeAttr(String(id))}')">Edit</button>
            <button type="button" class="mini-btn danger" onclick="deleteStockItem('${escapeAttr(String(id))}')">Delete</button>
          </td>
        </tr>
      `;
    })
    .join("");
}

window.startEditStock = function startEditStock(id) {
  const found = state.pharmacyStock.find((x) => String(x.id || x.medication_name) === String(id));
  if (!found) return;
  els.stockEditId.value = found.id || "";
  els.stockMedName.value = found.medication_name || "";
  els.stockQty.value = found.quantity ?? 0;
  els.stockReorder.value = found.reorder_level ?? 10;
  els.stockUnit.value = found.unit || "units";
  els.saveStockBtn.textContent = "Update Stock";
  els.cancelStockEditBtn.classList.remove("hidden");
};

function resetStockForm() {
  els.stockEditId.value = "";
  els.stockForm.reset();
  els.stockReorder.value = "10";
  els.stockUnit.value = "units";
  els.saveStockBtn.textContent = "Save Stock";
  els.cancelStockEditBtn.classList.add("hidden");
}

window.deleteStockItem = async function deleteStockItem(id) {
  const target = state.pharmacyStock.find((x) => String(x.id || x.medication_name) === String(id));
  state.pharmacyStock = state.pharmacyStock.filter((x) => String(x.id || x.medication_name) !== String(id));
  saveLocalData();
  renderStockTable();

  if (navigator.onLine && state.supabase && target?.id) {
    const { error } = await state.supabase.from("pharmacy_stock").delete().eq("id", target.id);
    if (error) {
      enqueueAction({ type: "delete_stock", payload: { id: target.id } });
    }
  } else if (target?.id) {
    enqueueAction({ type: "delete_stock", payload: { id: target.id } });
  }
};

async function handleStockSubmit(e) {
  e.preventDefault();
  const medName = els.stockMedName.value.trim();
  const quantity = Number(els.stockQty.value);
  const reorderLevel = Number(els.stockReorder.value || 10);
  const unit = els.stockUnit.value.trim() || "units";
  const existingId = els.stockEditId.value || null;

  if (!medName || Number.isNaN(quantity)) return;

  const payload = {
    ...(existingId ? { id: existingId } : {}),
    medication_name: medName,
    quantity,
    reorder_level: reorderLevel,
    unit,
    updated_at: new Date().toISOString()
  };

  const idx = state.pharmacyStock.findIndex(
    (x) => (existingId && x.id === existingId) || x.medication_name.toLowerCase() === medName.toLowerCase()
  );

  if (idx >= 0) {
    state.pharmacyStock[idx] = { ...state.pharmacyStock[idx], ...payload };
  } else {
    state.pharmacyStock.push({ ...payload, id: payload.id || `local-${Date.now()}` });
  }

  saveLocalData();
  renderStockTable();
  resetStockForm();

  if (navigator.onLine && state.supabase) {
    const cleanPayload = { ...payload };
    delete cleanPayload.id;
    const { data, error } = await state.supabase
      .from("pharmacy_stock")
      .upsert(cleanPayload, { onConflict: "medication_name" })
      .select()
      .single();

    if (error) {
      enqueueAction({ type: "upsert_stock", payload });
    } else if (data) {
      await fetchRemoteStock();
      renderStockTable();
    }
  } else {
    enqueueAction({ type: "upsert_stock", payload });
  }
}

function renderArchiveSidebar() {
  if (!els.archivedCountLabel || !els.archiveList) return;
  els.archivedCountLabel.textContent = `Archived Sessions (${state.archivedSessions.length})`;

  if (!state.archivedSessions.length) {
    els.archiveList.innerHTML = `<div class="muted-small">No archived consultations yet.</div>`;
    return;
  }

  els.archiveList.innerHTML = state.archivedSessions
    .slice(0, 8)
    .map((s, idx) => {
      const name = s.patient_name || "Unnamed Patient";
      const time = s.created_at ? new Date(s.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";
      return `
        <button type="button" class="archive-item-btn" onclick="loadArchivedSession(${idx})">
          <strong>${escapeHtml(name)}</strong>
          <span>${escapeHtml(time)}</span>
        </button>
      `;
    })
    .join("");
}

window.loadArchivedSession = function loadArchivedSession(index) {
  const sessionItem = state.archivedSessions[index];
  if (!sessionItem) return;
  els.patientNameInput.value = sessionItem.patient_name || "";
  els.patientAgeInput.value = sessionItem.patient_age || "";
  els.patientSexInput.value = sessionItem.patient_sex || "Female";
  els.patientVitalsInput.value = sessionItem.vitals || "";

  state.messages = Array.isArray(sessionItem.transcript) ? [...sessionItem.transcript] : [];
  renderChatFeed();
};

function renderAdminArchiveViewer() {
  if (!els.adminArchiveViewer) return;
  if (!state.archivedSessions.length) {
    els.adminArchiveViewer.innerHTML = `<p class="muted-cell">No archived consultations available.</p>`;
    return;
  }

  els.adminArchiveViewer.innerHTML = state.archivedSessions
    .map((s) => {
      const msgCount = Array.isArray(s.transcript) ? s.transcript.length : 0;
      const dateStr = s.created_at ? new Date(s.created_at).toLocaleString() : "Recent";
      return `
        <div class="archive-card">
          <div class="archive-card-top">
            <strong>${escapeHtml(s.patient_name || "Unnamed Patient")}</strong>
            <span class="sub-muted">${escapeHtml(dateStr)}</span>
          </div>
          <div class="sub-muted">Age: ${escapeHtml(s.patient_age || "-")} • Sex: ${escapeHtml(s.patient_sex || "-")} • Vitals: ${escapeHtml(s.vitals || "-")}</div>
          <div class="archive-summary">${escapeHtml(s.summary || `${msgCount} recorded messages.`)}</div>
        </div>
      `;
    })
    .join("");
}

async function archiveCurrentSession() {
  const record = {
    patient_name: els.patientNameInput.value.trim() || "Walk-in Patient",
    patient_age: els.patientAgeInput.value.trim() || "",
    patient_sex: els.patientSexInput.value || "Female",
    vitals: els.patientVitalsInput.value.trim() || "",
    soap_mode: state.soapAutoMode ? "Auto" : "Manual",
    transcript: state.messages,
    summary: state.messages.length
      ? state.messages[state.messages.length - 1].text.slice(0, 180)
      : "Session archived.",
    created_at: new Date().toISOString()
  };

  state.archivedSessions.unshift(record);
  saveLocalData();
  renderArchiveSidebar();
  renderAdminArchiveViewer();

  if (navigator.onLine && state.supabase) {
    const { error } = await state.supabase.from("consultations").insert([record]);
    if (error) {
      enqueueAction({ type: "archive_consultation", payload: record });
    } else {
      await fetchRemoteConsultations();
      renderArchiveSidebar();
      renderAdminArchiveViewer();
    }
  } else {
    enqueueAction({ type: "archive_consultation", payload: record });
  }

  appendMessage("ai", `Session archived for **${record.patient_name}** (${navigator.onLine ? "synced / queued" : "queued for offline sync"}).`);
}

function buildStockReply(queryText) {
  const lower = queryText.toLowerCase();
  if (!state.pharmacyStock.length) {
    return "No pharmacy stock records are loaded right now. Sign in as Admin to add stock items.";
  }

  const matched = state.pharmacyStock.filter((item) =>
    lower.includes(String(item.medication_name || "").toLowerCase().split(" ")[0])
  );
  const list = matched.length ? matched : state.pharmacyStock;

  const lines = list.map((item) => {
    const st = getStockStatus(item);
    return `- **${item.medication_name}**: ${item.quantity} ${item.unit || "units"} (${st.label})`;
  });

  return `Current pharmacy stock status:\n${lines.join("\n")}`;
}

async function generateAssistantReply(prompt) {
  const lower = prompt.toLowerCase();
  if (lower.includes("stock") || lower.includes("pharmacy") || lower.includes("in stock") || lower.includes("amoxicillin") || lower.includes("paracetamol")) {
    return buildStockReply(prompt);
  }

  const apiKey = (els.geminiKeyInput?.value || "").trim() || localStorage.getItem(GEMINI_KEY_STORAGE) || "";
  const patientSummary = [
    els.patientNameInput.value.trim() ? `Patient: ${els.patientNameInput.value.trim()}` : "",
    els.patientAgeInput.value.trim() ? `Age: ${els.patientAgeInput.value.trim()}` : "",
    els.patientSexInput.value ? `Sex: ${els.patientSexInput.value}` : "",
    els.patientVitalsInput.value.trim() ? `Vitals: ${els.patientVitalsInput.value.trim()}` : ""
  ]
    .filter(Boolean)
    .join(", ");

  const stockContext = state.pharmacyStock
    .map((s) => `${s.medication_name}: ${s.quantity} ${s.unit || "units"}`)
    .join("; ");

  if (apiKey && navigator.onLine) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: `You are MARIA, a clinical AI assistant. Context: ${patientSummary || "None"}. Pharmacy stock: ${stockContext || "None"}. SOAP auto-mode: ${state.soapAutoMode ? "On" : "Off"}. User prompt: ${prompt}`
                  }
                ]
              }
            ]
          })
        }
      );
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) return text;
    } catch {
      // Fall back to structured clinical guidance below
    }
  }

  const soapNote = state.soapAutoMode
    ? `\n\n**Draft SOAP Summary**\n- **S:** ${prompt}\n- **O:** ${patientSummary || "Vitals/context not entered"}\n- **A:** Clinical assessment pending verification.\n- **P:** Clarify symptom duration, red flags, and check pharmacy availability.`
    : "";

  return `I noted your query regarding **"${prompt}"**${patientSummary ? ` (${patientSummary})` : ""}.${soapNote}`;
}

function renderChatFeed() {
  if (!els.chatFeed || !state.messages.length) return;
  els.chatFeed.innerHTML = state.messages
    .map((m) => {
      const isUser = m.role === "user";
      return `
        <div class="msg-row ${isUser ? "user" : "ai"}">
          <div class="avatar ${isUser ? "user" : "ai"}">${isUser ? "U" : "M"}</div>
          <div class="msg-bubble">
            <div class="msg-meta">${isUser ? "Clinician" : "MARIA • Clinical AI Assistant"}</div>
            <div class="msg-text">${formatSimpleMarkdown(m.text)}</div>
          </div>
        </div>
      `;
    })
    .join("");
  els.chatFeed.scrollTop = els.chatFeed.scrollHeight;
}

function appendMessage(role, text) {
  state.messages.push({ role, text, timestamp: new Date().toISOString() });
  renderChatFeed();
}

function formatSimpleMarkdown(text) {
  return escapeHtml(text)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\n/g, "<br>");
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&")
    .replace(/</g, "<")
    .replace(/>/g, ">")
    .replace(/"/g, """);
}

function escapeAttr(str) {
  return escapeHtml(str).replace(/'/g, "'");
}

function initVoiceRecognition() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) return;

  const rec = new SpeechRecognition();
  rec.lang = "en-US";
  rec.interimResults = false;

  rec.onstart = () => {
    state.isListening = true;
    els.recordingBar.classList.remove("hidden");
    els.recordingStatusText.textContent = "Listening...";
  };

  rec.onresult = (event) => {
    const transcript = event.results?.[0]?.[0]?.transcript || "";
    if (transcript) {
      els.promptInput.value = transcript;
      els.promptInput.focus();
    }
  };

  rec.onerror = () => {
    els.recordingStatusText.textContent = "Voice unavailable or mic blocked.";
  };

  rec.onend = () => {
    state.isListening = false;
    els.recordingBar.classList.add("hidden");
  };

  state.recognition = rec;
}

function bindEvents() {
  els.menuToggleBtn?.addEventListener("click", () => {
    els.sidebar?.classList.toggle("open");
  });

  window.addEventListener("online", async () => {
    updateQueueUI();
    await flushSyncQueue();
  });

  window.addEventListener("offline", () => {
    updateQueueUI();
  });

  els.flushQueueBtn?.addEventListener("click", flushSyncQueue);

  els.geminiKeyInput?.addEventListener("change", () => {
    localStorage.setItem(GEMINI_KEY_STORAGE, els.geminiKeyInput.value.trim());
  });

  els.transcribeModeBtn?.addEventListener("click", () => {
    state.soapAutoMode = !state.soapAutoMode;
    els.soapModeState.textContent = state.soapAutoMode ? "Auto" : "Manual";
  });

  els.newConsultationBtn?.addEventListener("click", () => {
    state.messages = [];
    els.patientNameInput.value = "";
    els.patientAgeInput.value = "";
    els.patientVitalsInput.value = "";
    els.chatFeed.innerHTML = `
      <div class="msg-row ai">
        <div class="avatar ai">M</div>
        <div class="msg-bubble">
          <div class="msg-meta">MARIA • Clinical AI Assistant</div>
          <div class="msg-text"><p>Started a fresh consultation. Enter patient context or ask a clinical question.</p></div>
        </div>
      </div>
    `;
  });

  els.archiveBtn?.addEventListener("click", archiveCurrentSession);

  els.exportJsonBtn?.addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(state.archivedSessions, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "maria-archived-sessions.json";
    a.click();
    URL.revokeObjectURL(url);
  });

  els.composerForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const prompt = els.promptInput.value.trim();
    if (!prompt) return;

    els.promptInput.value = "";
    appendMessage("user", prompt);
    const reply = await generateAssistantReply(prompt);
    appendMessage("ai", reply);
  });

  els.voiceBtn?.addEventListener("click", () => {
    if (!state.recognition) {
      appendMessage("ai", "Speech recognition is not supported in this browser; please type your prompt.");
      return;
    }
    if (state.isListening) {
      state.recognition.stop();
    } else {
      state.recognition.start();
    }
  });

  els.stopVoiceBtn?.addEventListener("click", () => {
    state.recognition?.stop();
  });

  els.openAdminLoginBtn?.addEventListener("click", () => {
    els.adminLoginError.classList.add("hidden");
    els.adminLoginModal.classList.remove("hidden");
  });

  els.closeAdminLoginBtn?.addEventListener("click", () => {
    els.adminLoginModal.classList.add("hidden");
  });

  els.cancelAdminLoginBtn?.addEventListener("click", () => {
    els.adminLoginModal.classList.add("hidden");
  });

  els.adminLoginForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    els.adminLoginError.classList.add("hidden");

    if (!state.supabase) {
      els.adminLoginError.textContent = "Supabase client failed to initialize.";
      els.adminLoginError.classList.remove("hidden");
      return;
    }

    const email = els.adminEmailInput.value.trim();
    const password = els.adminPasswordInput.value;

    const { data, error } = await state.supabase.auth.signInWithPassword({ email, password });
    if (error) {
      els.adminLoginError.textContent = error.message;
      els.adminLoginError.classList.remove("hidden");
      return;
    }

    state.session = data.session;
    await refreshProfileRole();
    els.adminLoginModal.classList.add("hidden");
    els.adminLoginForm.reset();

    if (navigator.onLine) {
      await fetchRemoteStock();
      await fetchRemoteConsultations();
      renderStockTable();
      renderArchiveSidebar();
      renderAdminArchiveViewer();
    }
  });

  els.adminLogoutBtn?.addEventListener("click", async () => {
    if (state.supabase) {
      await state.supabase.auth.signOut();
    }
    state.session = null;
    state.profile = null;
    state.isAdmin = false;
    updateAuthUI();
    els.adminPanelModal.classList.add("hidden");
  });

  els.openAdminPanelBtn?.addEventListener("click", async () => {
    if (!state.isAdmin) return;
    if (navigator.onLine) {
      await fetchRemoteStock();
      await fetchRemoteConsultations();
    }
    renderStockTable();
    renderAdminArchiveViewer();
    els.adminPanelModal.classList.remove("hidden");
  });

  els.closeAdminPanelBtn?.addEventListener("click", () => {
    els.adminPanelModal.classList.add("hidden");
  });

  els.tabStockBtn?.addEventListener("click", () => {
    els.tabStockBtn.classList.add("active");
    els.tabArchiveBtn.classList.remove("active");
    els.stockTab.classList.remove("hidden");
    els.archiveTab.classList.add("hidden");
  });

  els.tabArchiveBtn?.addEventListener("click", () => {
    els.tabArchiveBtn.classList.add("active");
    els.tabStockBtn.classList.remove("active");
    els.archiveTab.classList.remove("hidden");
    els.stockTab.classList.add("hidden");
    renderAdminArchiveViewer();
  });

  els.stockForm?.addEventListener("submit", handleStockSubmit);
  els.cancelStockEditBtn?.addEventListener("click", resetStockForm);
}

async function boot() {
  cacheElements();
  loadLocalData();
  initSupabase();
  initVoiceRecognition();
  bindEvents();
  updateQueueUI();
  renderStockTable();
  renderArchiveSidebar();
  renderAdminArchiveViewer();
  await initAuthListener();

  if (navigator.onLine && state.supabase) {
    await fetchRemoteStock();
    await fetchRemoteConsultations();
    renderStockTable();
    renderArchiveSidebar();
    renderAdminArchiveViewer();
    if (state.syncQueue.length > 0) {
      await flushSyncQueue();
    }
  }
}

boot();