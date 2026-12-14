const SYNC_QUEUE_KEY = "maria_sync_queue_v1";
const ARCHIVE_CACHE_KEY = "maria_archived_sessions_v1";
const STOCK_CACHE_KEY = "maria_pharmacy_stock_v1";
const GEMINI_KEY_STORAGE = "maria_gemini_api_key_v1";
const ALLOWED_ROLES = new Set(["admin", "doctor", "clinician", "pharmacist"]);

const CLINICAL_GUIDELINES = [
  {
    id: "febrile-illness",
    condition: "Acute Febrile Illness / Suspected Malaria",
    keywords: ["fever", "chills", "sweating", "malaria", "rigors", "body ache", "temperature", "temp", "vomiting", "vomit", "appetite", "stomach", "nausea", "headache"],
    symptoms: "Fever, chills, headache, abdominal discomfort/nausea/vomiting, reduced appetite.",
    redFlags: "Altered consciousness, severe dehydration, persistent vomiting, respiratory distress, seizures, or bleeding.",
    differentials: "Malaria, viral upper respiratory infection, typhoid/enteric fever, acute gastroenteritis, UTI.",
    treatments: "Confirmatory malaria testing (RDT/microscopy) and approved antimalarial therapy if positive; oral hydration; antipyretic/analgesic review (avoiding duplicate/excess paracetamol dosing).",
    precautions: "Check cumulative paracetamol intake over recent days before additional doses; verify test results, hydration, and age/weight/pregnancy considerations."
  },
  {
    id: "uri-respiratory",
    condition: "Acute Upper Respiratory Tract Infection / Cough",
    keywords: ["cough", "sore throat", "runny nose", "congestion", "sneezing", "cold", "throat"],
    symptoms: "Cough, nasal congestion, sore throat, low-grade fever, mild malaise.",
    redFlags: "Fast/laboured breathing, chest pain, oxygen desaturation, stridor, high persistent fever, or inability to keep fluids down.",
    differentials: "Viral URI, acute pharyngitis, acute bronchitis, asthma exacerbation, pneumonia.",
    treatments: "Supportive care (hydration, rest, saline/warm fluids), analgesics/antipyretics (paracetamol or NSAIDs if appropriate); reserve antibiotics for confirmed bacterial indications per standard guidelines.",
    precautions: "Avoid routine antibiotics for uncomplicated viral colds to prevent antimicrobial resistance; check NSAID precautions in asthma, ulcers, or renal impairment."
  },
  {
    id: "asthma-wheeze",
    condition: "Asthma / Recurrent Wheeze & Bronchospasm",
    keywords: ["wheeze", "wheezing", "shortness of breath", "breathless", "asthma", "inhaler", "chest tightness"],
    symptoms: "Episodic wheezing, shortness of breath, chest tightness, cough worse at night or with triggers/exertion.",
    redFlags: "Severe breathlessness, speaking in single words, silent chest, marked cyanosis, or poor response to reliever therapy.",
    differentials: "Asthma, acute respiratory infection/bronchitis, COPD, cardiac dyspnoea.",
    treatments: "Short-acting bronchodilator reliever for acute symptoms and inhaled corticosteroid (ICS)-based controller therapy for ongoing control per clinical guidelines.",
    precautions: "Assess inhaler technique, trigger avoidance, and red flags for urgent escalation."
  },
  {
    id: "acute-diarrhoea",
    condition: "Acute Diarrhoea / Gastroenteritis",
    keywords: ["diarrhea", "diarrhoea", "loose stool", "watery stool", "vomiting", "stomach", "nausea", "dehydration"],
    symptoms: "Increased frequency of loose/watery stools, abdominal cramping, nausea or vomiting.",
    redFlags: "Signs of severe dehydration (lethargy, sunken eyes, very poor skin turgor, inability to drink), bloody stools, or high fever.",
    differentials: "Viral or bacterial gastroenteritis, foodborne illness, medication side effect.",
    treatments: "Oral rehydration salts (ORS) and continued feeding/hydration; zinc supplementation in children where indicated; targeted antimicrobials only when clinically indicated (e.g., dysentery/specific criteria).",
    precautions: "Reassess hydration status closely in children and older adults."
  },
  {
    id: "headache-pain",
    condition: "Headache / Mild-to-Moderate Pain",
    keywords: ["headache", "migraine", "pain", "ache", "toothache", "body pain"],
    symptoms: "Head or somatic pain of varying intensity and duration.",
    redFlags: "Sudden 'thunderclap' onset, fever with neck stiffness, confusion/focal neurological signs, head trauma, or vision changes.",
    differentials: "Tension-type headache, migraine, viral/sinus headache, dehydration, hypertension.",
    treatments: "Non-opioid analgesics (such as paracetamol, ibuprofen, or aspirin per WHO EML and patient suitability), hydration, rest, and addressing underlying triggers.",
    precautions: "Screen for medication overuse, pregnancy/age restrictions, GI bleeding risk, and red-flag neurological symptoms."
  }
];

const state = {
  supabase: null,
  session: null,
  profile: null,
  role: "clinician",
  activeView: "clinical",
  soapAutoMode: true,
  messages: [],
  archivedSessions: [],
  pharmacyStock: [],
  syncQueue: [],
  recognition: null,
  isListening: false,
  voiceManualStop: false,
  isSyncing: false,
  voiceFinalTranscript: "",
  voiceInterimTranscript: ""
};

const els = {};

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
function escapeAttr(value) {
  return escapeHtml(value).replace(/`/g, "`");
}

function normalizeRole(rawRole) {
  const cleaned = String(rawRole || "").trim().toLowerCase();
  return ALLOWED_ROLES.has(cleaned) ? cleaned : "clinician";
}

function isAdminUser() {
  return normalizeRole(state.role) === "admin";
}

function cacheElements() {
  const ids = [
    "loginGate", "portalLoginForm", "loginEmailInput", "loginPasswordInput",
    "loginErrorBox", "loginSubmitBtn", "appShell", "sidebar", "roleSubtitle",
    "networkStatusBadge", "activeUserLabel", "syncQueueCount", "flushQueueBtn",
    "switchToAdminBtn", "switchToClinicalBtn", "logoutBtn",
    "clinicalSidebarControls", "newConsultationBtn", "geminiKeyInput",
    "patientNameInput", "patientAgeInput", "patientSexInput", "patientVitalsInput",
    "archivedCountLabel", "exportJsonBtn", "archiveList", "clinicalView",
    "menuToggleBtn", "transcribeModeBtn", "soapModeState", "archiveBtn",
    "chatFeed", "recordingBar", "recordingStatusText", "stopVoiceBtn",
    "composerForm", "voiceBtn", "promptInput", "sendBtn", "adminView",
    "adminMenuToggleBtn", "refreshAdminDataBtn", "stockForm", "stockEditId",
    "stockMedName", "stockQty", "stockReorder", "stockUnit", "saveStockBtn",
    "cancelStockEditBtn", "stockTableBody", "adminArchiveViewer"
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
    state.archivedSessions = isAdminUser()
      ? JSON.parse(localStorage.getItem(ARCHIVE_CACHE_KEY) || "[]")
      : [];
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
  if (isAdminUser()) {
    localStorage.setItem(ARCHIVE_CACHE_KEY, JSON.stringify(state.archivedSessions));
  } else {
    localStorage.removeItem(ARCHIVE_CACHE_KEY);
  }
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
    els.networkStatusBadge.className = "status-badge";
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

  await syncRemoteData();
}

function applyRoleAndView() {
  if (!state.session) {
    els.appShell?.classList.add("hidden");
    els.loginGate?.classList.remove("hidden");
    return;
  }

  els.loginGate?.classList.add("hidden");
  els.appShell?.classList.remove("hidden");

  const displayName = state.profile?.full_name || state.profile?.email || state.session.user.email || "User";
  const normalizedRole = normalizeRole(state.role);
  if (els.activeUserLabel) {
    els.activeUserLabel.textContent = `${displayName} (${normalizedRole})`;
  }

  const isAdmin = normalizedRole === "admin";
  els.switchToAdminBtn?.classList.toggle("hidden", !isAdmin);
  els.switchToClinicalBtn?.classList.toggle("hidden", !isAdmin);

  els.archivedCountLabel?.classList.toggle("hidden", !isAdmin);
  els.archiveList?.classList.toggle("hidden", !isAdmin);
  els.exportJsonBtn?.classList.toggle("hidden", !isAdmin);
  if (!isAdmin) {
    state.archivedSessions = [];
    localStorage.removeItem(ARCHIVE_CACHE_KEY);
    if (els.archiveList) els.archiveList.innerHTML = "";
    if (els.adminArchiveViewer) els.adminArchiveViewer.innerHTML = "";
  }

  if (state.activeView === "admin" && isAdmin) {
    els.clinicalView?.classList.add("hidden");
    els.adminView?.classList.remove("hidden");
    els.clinicalSidebarControls?.classList.add("hidden");
    if (els.roleSubtitle) els.roleSubtitle.textContent = "Admin Dashboard";
  } else {
    state.activeView = "clinical";
    els.adminView?.classList.add("hidden");
    els.clinicalView?.classList.remove("hidden");
    els.clinicalSidebarControls?.classList.remove("hidden");
    if (els.roleSubtitle) {
      els.roleSubtitle.textContent = `${normalizedRole.charAt(0).toUpperCase() + normalizedRole.slice(1)} Workspace`;
    }
  }
}

async function resolveUserRole() {
  state.profile = null;
  state.role = "clinician";

  if (!state.supabase || !state.session?.user) {
    state.activeView = "clinical";
    return;
  }

  const user = state.session.user;

  let { data, error } = await state.supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (!data && user.email) {
    const byEmail = await state.supabase
      .from("profiles")
      .select("*")
      .eq("email", user.email)
      .maybeSingle();
    if (!byEmail.error && byEmail.data) {
      data = byEmail.data;
      error = null;
    }
  }

  if (!error && data && data.role) {
    state.profile = data;
    state.role = normalizeRole(data.role);
  } else {
    const metaRole = user.user_metadata?.role || user.app_metadata?.role || "clinician";
    state.role = normalizeRole(metaRole);
  }

  if (!isAdminUser()) {
    state.archivedSessions = [];
    localStorage.removeItem(ARCHIVE_CACHE_KEY);
  }

  state.activeView = state.role === "admin" ? "admin" : "clinical";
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
  if (!isAdminUser()) {
    state.archivedSessions = [];
    localStorage.removeItem(ARCHIVE_CACHE_KEY);
    return;
  }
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

async function syncRemoteData() {
  if (!navigator.onLine || !state.supabase) return;
  await fetchRemoteStock();
  if (isAdminUser()) {
    await fetchRemoteConsultations();
  } else {
    state.archivedSessions = [];
  }
  renderStockTable();
  renderArchiveSidebar();
  renderAdminArchiveViewer();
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

function renderChatFeed() {
  if (!els.chatFeed) return;
  if (!state.messages.length) {
    els.chatFeed.innerHTML = `<div class="muted-small">Start a clinical session, check pharmacy stock, or dictate notes.</div>`;
    return;
  }

  els.chatFeed.innerHTML = state.messages
    .map((m) => {
      const roleLabel = m.role === "user" ? "Clinician / Patient" : "MARIA";
      const safeText = escapeHtml(m.text || "").replace(/\n/g, "<br>");
      return `
        <div class="chat-msg ${m.role === "user" ? "user-msg" : "ai-msg"}">
          <div class="msg-meta">${escapeHtml(roleLabel)}</div>
          <div class="msg-body">${safeText}</div>
        </div>
      `;
    })
    .join("");

  els.chatFeed.scrollTop = els.chatFeed.scrollHeight;
}

function appendMessage(role, text) {
  state.messages.push({ role, text: String(text || ""), at: new Date().toISOString() });
  renderChatFeed();
}

function renderArchiveSidebar() {
  if (!els.archivedCountLabel || !els.archiveList) return;
  if (!isAdminUser()) {
    els.archiveList.innerHTML = "";
    return;
  }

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
  if (!isAdminUser()) return;
  const sessionItem = state.archivedSessions[index];
  if (!sessionItem) return;
  if (els.patientNameInput) els.patientNameInput.value = sessionItem.patient_name || "";
  if (els.patientAgeInput) els.patientAgeInput.value = sessionItem.patient_age || "";
  if (els.patientSexInput) els.patientSexInput.value = sessionItem.patient_sex || "Female";
  if (els.patientVitalsInput) els.patientVitalsInput.value = sessionItem.vitals || "";

  state.messages = Array.isArray(sessionItem.transcript) ? [...sessionItem.transcript] : [];
  renderChatFeed();
  openAdminConsultationModal(index);
};

function renderAdminArchiveViewer() {
  if (!els.adminArchiveViewer) return;
  if (!isAdminUser()) {
    els.adminArchiveViewer.innerHTML = "";
    return;
  }
  if (!state.archivedSessions.length) {
    els.adminArchiveViewer.innerHTML = `<p class="muted-cell">No archived consultations available.</p>`;
    return;
  }

  els.adminArchiveViewer.innerHTML = state.archivedSessions
    .map((s, idx) => {
      const msgCount = Array.isArray(s.transcript) ? s.transcript.length : 0;
      const dateStr = s.created_at ? new Date(s.created_at).toLocaleString() : "Recent";
      return `
        <div class="archive-card" style="cursor:pointer;" onclick="openAdminConsultationModal(${idx})">
          <div class="archive-card-top">
            <strong>${escapeHtml(s.patient_name || "Unnamed Patient")}</strong>
            <span class="sub-muted">${escapeHtml(dateStr)}</span>
          </div>
          <div class="sub-muted">Age: ${escapeHtml(s.patient_age || "-")} • Sex: ${escapeHtml(s.patient_sex || "-")} • Vitals: ${escapeHtml(s.vitals || "-")}</div>
          <div class="archive-summary">${escapeHtml(s.summary || `${msgCount} recorded messages.`)}</div>
          <div class="sub-muted" style="margin-top:6px;">Click to view full consultation →</div>
        </div>
      `;
    })
    .join("");
}

window.openAdminConsultationModal = function openAdminConsultationModal(index) {
  if (!isAdminUser()) return;
  const s = state.archivedSessions[index];
  if (!s) return;

  let modal = document.getElementById("adminConsultationModal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "adminConsultationModal";
    modal.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,0.75);display:flex;align-items:center;justify-content:center;z-index:10000;padding:16px;";
    modal.innerHTML = `
      <div style="background:#0f2424;border:1px solid #1f4d4d;border-radius:12px;max-width:680px;width:100%;max-height:85vh;overflow-y:auto;padding:20px;color:#e6f7f7;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:10px;">
          <h3 id="modalPatientTitle" style="margin:0;"></h3>
          <button type="button" id="closeAdminConsultModalBtn" class="mini-btn">Close</button>
        </div>
        <p id="modalPatientMeta" class="sub-muted"></p>
        <h4>Summary / SOAP</h4>
        <pre id="modalConsultSummary" style="white-space:pre-wrap;font-family:inherit;background:#091818;padding:12px;border-radius:8px;"></pre>
        <h4>Full Transcript</h4>
        <div id="modalConsultTranscript" style="display:flex;flex-direction:column;gap:8px;"></div>
      </div>
    `;
    document.body.appendChild(modal);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) modal.style.display = "none";
    });
    document.getElementById("closeAdminConsultModalBtn").addEventListener("click", () => {
      modal.style.display = "none";
    });
  }

  document.getElementById("modalPatientTitle").textContent = s.patient_name || "Unnamed Patient";
  document.getElementById("modalPatientMeta").textContent =
    `Age: ${s.patient_age || "-"} • Sex: ${s.patient_sex || "-"} • Vitals: ${s.vitals || "-"} • Mode: ${s.soap_mode || "-"}`;
  document.getElementById("modalConsultSummary").textContent = s.summary || "No summary recorded.";

  const transcriptBox = document.getElementById("modalConsultTranscript");
  const msgs = Array.isArray(s.transcript) ? s.transcript : [];
  transcriptBox.innerHTML = msgs.length
    ? msgs.map((m) => `<div style="background:#091818;padding:10px;border-radius:8px;"><strong>${escapeHtml((m.role || "note").toUpperCase())}:</strong> ${escapeHtml(m.text || m.content || "")}</div>`).join("")
    : `<div class="sub-muted">No transcript messages recorded.</div>`;

  modal.style.display = "flex";
};

async function archiveCurrentSession() {
  const record = {
    patient_name: els.patientNameInput?.value.trim() || "Walk-in Patient",
    patient_age: els.patientAgeInput?.value.trim() || "",
    patient_sex: els.patientSexInput?.value || "Female",
    vitals: els.patientVitalsInput?.value.trim() || "",
    soap_mode: state.soapAutoMode ? "Auto" : "Manual",
    transcript: state.messages,
    summary: state.messages.length
      ? state.messages[state.messages.length - 1].text.slice(0, 180)
      : "Session archived.",
    created_at: new Date().toISOString()
  };

  if (isAdminUser()) {
    state.archivedSessions.unshift(record);
    saveLocalData();
    renderArchiveSidebar();
    renderAdminArchiveViewer();
  }

  if (navigator.onLine && state.supabase) {
    const { error } = await state.supabase.from("consultations").insert([record]);
    if (error) {
      enqueueAction({ type: "archive_consultation", payload: record });
    } else if (isAdminUser()) {
      await fetchRemoteConsultations();
      renderArchiveSidebar();
      renderAdminArchiveViewer();
    }
  } else {
    enqueueAction({ type: "archive_consultation", payload: record });
  }

  appendMessage("ai", `Session archived for **${record.patient_name}** (${navigator.onLine ? "synced / queued" : "queued for offline sync"}).`);
}

function isStockQuery(text) {
  const lower = String(text || "").toLowerCase().trim();
  if (!lower) return false;

  const wordCount = lower.split(/\s+/).filter(Boolean).length;
  if (wordCount > 14 && !/\b(in stock|pharmacy stock|check stock|inventory|do we have)\b/.test(lower)) {
    return false;
  }

  if (
    /\b(in stock|out of stock|pharmacy stock|stock check|check stock|inventory|do we have|got any|any .* left|what medications? do we have|what drugs? do we have|what of)\b/.test(lower)
  ) {
    return true;
  }

  const words = lower.replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length >= 4);
  return state.pharmacyStock.some((item) => {
    const medWords = String(item.medication_name || "")
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 5);
    return medWords.some((mw) => words.includes(mw));
  });
}

function buildStockReply(queryText) {
  const lower = String(queryText || "").toLowerCase();
  if (!state.pharmacyStock.length) {
    return "No pharmacy stock records are loaded right now. Sign in as Admin to add stock items.";
  }

  const stopWords = new Set([
    "yes", "no", "ok", "okay", "please", "do", "we", "have", "any", "is", "are",
    "there", "in", "stock", "pharmacy", "inventory", "check", "what", "of",
    "medications", "medication", "drug", "drugs", "to", "the", "a", "an", "for",
    "left", "available", "got", "me", "us", "out"
  ]);
  const terms = lower
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !stopWords.has(w));

  if (terms.length > 0 && terms.length <= 4) {
    const matches = state.pharmacyStock.filter((item) => {
      const med = String(item.medication_name || "").toLowerCase();
      return terms.some((t) => med.includes(t));
    });

    if (matches.length === 0) {
      return `I didn't find **${terms.join(", ")}** in current pharmacy stock.`;
    }

    return `Matching pharmacy stock:\n${matches
      .map((item) => {
        const st = getStockStatus(item);
        return `- **${item.medication_name}**: ${item.quantity} ${item.unit || "units"} (${st.label})`;
      })
      .join("\n")}`;
  }

  const lines = state.pharmacyStock.map((item) => {
    const st = getStockStatus(item);
    return `- **${item.medication_name}**: ${item.quantity} ${item.unit || "units"} (${st.label})`;
  });

  return `Current pharmacy stock status:\n${lines.join("\n")}`;
}

function getSessionClinicalText(currentPrompt) {
  const priorUserMessages = state.messages
    .filter((m) => m.role === "user")
    .map((m) => String(m.text || "").trim())
    .filter((t) => !/^(make|generate|write|compile|draft)\s+(the\s+)?soap(\s+notes?)?$/i.test(t));

  const combined = [...priorUserMessages, String(currentPrompt || "").trim()]
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();

  const cleanedForSubjective = combined
    .replace(/\b(hi|hello|hey)(\s+[a-z]+)?\b/gi, "")
    .replace(/\bhow are you\b/gi, "")
    .replace(/\b(i'?m alright|all right|alright)\b/gi, "")
    .replace(/\b(what seems to be the problem|so what we'?re gonna do|we'?re going to say|just in case|then i can see what)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();

  return cleanedForSubjective || combined;
}

function summarizeSubjectivePoints(rawClinicalText) {
  const text = String(rawClinicalText || "").toLowerCase();
  if (!text.trim()) return "No subjective complaints recorded.";

  const symptoms = [];
  const symptomMap = [
    ["fever", "fever"],
    ["headache", "headaches"],
    ["stomach ache", "stomach aches"],
    ["stomach", "abdominal discomfort"],
    ["nauseous", "nausea"],
    ["nausea", "nausea"],
    ["vomiting", "vomiting"],
    ["vomit", "vomiting"],
    ["appetite", "decreased appetite"],
    ["diarrhea", "diarrhea"],
    ["diarrhoea", "diarrhoea"],
    ["cough", "cough"],
    ["sore throat", "sore throat"],
    ["wheeze", "wheezing"],
    ["breathless", "shortness of breath"],
    ["shortness of breath", "shortness of breath"],
    ["chills", "chills"],
    ["fatigue", "fatigue"]
  ];

  for (const [needle, label] of symptomMap) {
    if (text.includes(needle) && !symptoms.includes(label)) {
      symptoms.push(label);
    }
  }

  const parts = [];
  if (symptoms.length > 0) {
    parts.push(`Reports ${symptoms.join(", ")}`);
  } else {
    parts.push(rawClinicalText.trim());
  }

  const medMatches = [...text.matchAll(/\b(paracetamol|ibuprofen|amoxicillin|artemether|lumefantrine|ors|zinc|metronidazole|cetirizine)\b/gi)]
    .map((m) => m[1].toLowerCase());
  const uniqueMeds = [...new Set(medMatches)];

  const durationMatch = text.match(/\b(?:past|last|for)\s+(?:the\s+)?(?:past\s+)?(\d+|one|two|three|four|five|six|seven)\s+(days?|weeks?|hours?)\b/i);
  const doseMatch = text.match(/\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+doses?\b/i);

  if (uniqueMeds.length > 0 || durationMatch || doseMatch) {
    const medBits = [];
    if (uniqueMeds.length > 0) medBits.push(uniqueMeds.join(", "));
    if (doseMatch) medBits.push(`${doseMatch[1]} doses`);
    if (durationMatch) medBits.push(`over ${durationMatch[1]} ${durationMatch[2]}`);
    parts.push(`Prior meds: ${medBits.join(" ")}`);
  }

  if (/\bno\s+(diarrhea|diarrhoea|vomiting|fever|cough|headache)\b/i.test(text)) {
    const negs = [...text.matchAll(/\bno\s+(diarrhea|diarrhoea|vomiting|fever|cough|headache)\b/gi)].map((m) => m[1].toLowerCase());
    parts.push(`Denies ${[...new Set(negs)].join(", ")}`);
  }

  return `${parts.join(". ")}.`;
}

function isSoapRequest(text) {
  return /\b(soap|subjective|objective|assessment|plan)\b/i.test(String(text || ""));
}

function matchClinicalGuidelines(text) {
  const lower = String(text || "").toLowerCase();
  const scored = CLINICAL_GUIDELINES.map((g) => {
    let score = 0;
    for (const kw of g.keywords) {
      if (lower.includes(kw)) score += 1;
    }
    return { g, score };
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, 2).map((x) => x.g);
}

function looksLikeClinicalOrSoap(text) {
  const lower = String(text || "").toLowerCase();
  if (isSoapRequest(lower)) return true;
  if (/\b(pain|fever|cough|headache|bp|vitals|temp|symptom|patient|diagnosis|dose|rash|nausea|dizzy|wheeze|diarrhea|diarrhoea|vomit|vomiting|appetite|fatigue|malaria)\b/.test(lower)) return true;
  return false;
}

function buildConversationalReply(prompt) {
  const lower = String(prompt || "").trim().toLowerCase();
  if (/^(hi|hey|hello|yo|sup|good morning|good afternoon|good evening)\b/.test(lower)) {
    return "Hey! I'm **MARIA**. How can I help you today—chatting, checking pharmacy stock, assisting with clinical guidelines, or drafting a SOAP note?";
  }
  return `Got it—you said: "${prompt}". Ask me anything, check pharmacy stock, or share patient symptoms for clinical decision support or a SOAP note.`;
}

function formatPatientObjective(patientSummary) {
  const parts = [];
  const name = els.patientNameInput?.value.trim();
  const age = els.patientAgeInput?.value.trim();
  const sex = els.patientSexInput?.value;
  const vitals = els.patientVitalsInput?.value.trim();

  const demoParts = [];
  if (name) demoParts.push(name);
  if (age) demoParts.push(`${age}y`);
  if (sex) demoParts.push(sex);

  if (demoParts.length) parts.push(demoParts.join(", "));
  if (vitals) parts.push(`Vitals/Metrics: ${vitals}`);

  return parts.length ? parts.join(" | ") : (patientSummary || "Vitals/context not entered");
}

function buildSoapNoteBlock(subjectiveText, objectiveText, matchedGuidelines) {
  const top = matchedGuidelines[0];
  const conciseSubjective = summarizeSubjectivePoints(subjectiveText);
  const assessmentLine = top
    ? `Suspected **${top.condition}**; differentials include ${top.differentials}`
    : "Clinical assessment pending further history, exam, and diagnostic tests.";
  const planLine = top
    ? `${top.treatments} Precautions: ${top.precautions} Rule out red flags: ${top.redFlags}`
    : "Clarify symptom timeline, check red flags, and verify appropriate treatment options.";

  return `**SOAP Note**\n- **S:** ${conciseSubjective}\n- **O:** ${objectiveText}\n- **A:** ${assessmentLine}\n- **P:** ${planLine}`;
}

function buildGuidelineDecisionSupport(prompt, patientSummary, matchedGuidelines, forceSoap) {
  const top = matchedGuidelines[0];
  const objectiveText = formatPatientObjective(patientSummary);
  const subjectiveText = getSessionClinicalText(prompt);

  const soapBlock = (state.soapAutoMode || forceSoap)
    ? `\n\n${buildSoapNoteBlock(subjectiveText, objectiveText, matchedGuidelines)}`
    : "";

  return `**Assisted Clinical Guidance — ${top.condition}**\n- **Differentials to consider:** ${top.differentials}\n- **Standard treatment / medicine approaches:** ${top.treatments}\n- **Red flags to rule out:** ${top.redFlags}\n- **Precautions:** ${top.precautions}${soapBlock}\n\n*Decision-support reference only; verify diagnosis, dosing, and dispensing with a qualified clinician or pharmacist.*`;
}

async function generateAssistantReply(prompt, options = {}) {
  const fromVoiceStop = Boolean(options.fromVoiceStop);

  if (!fromVoiceStop && isStockQuery(prompt)) {
    return buildStockReply(prompt);
  }

  const wantsSoap = isSoapRequest(prompt) || (fromVoiceStop && state.soapAutoMode);
  const clinicalSourceText = wantsSoap ? getSessionClinicalText(prompt) : prompt;
  const matchedGuidelines = matchClinicalGuidelines(clinicalSourceText);
  const apiKey = (els.geminiKeyInput?.value || "").trim() || localStorage.getItem(GEMINI_KEY_STORAGE) || "";
  const patientSummary = formatPatientObjective("");

  const guidelineContext = matchedGuidelines
    .map(
      (g) =>
        `[${g.condition}] Differentials: ${g.differentials}. Treatments: ${g.treatments}. Red flags: ${g.redFlags}. Precautions: ${g.precautions}.`
    )
    .join(" ");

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
                    text: `You are MARIA, a clinical & pharmacy AI assistant. Converse naturally, ask clarifying questions when needed, and use the approved clinical guideline reference below when discussing conditions or treatments. Only mention pharmacy stock if the user asks about stock or a medication. When producing a SOAP note, summarize key clinical facts concisely into S, O, A, P instead of copying raw chat.\n\nPatient context: ${patientSummary}\nGuidelines: ${guidelineContext || "General clinical support."}\n\nUser message: ${prompt}`
                  }
                ]
              }
            ]
          })
        }
      );

      if (res.ok) {
        const json = await res.json();
        const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text && text.trim()) return text.trim();
      }
    } catch {
      // Fall back to local clinical/conversational logic
    }
  }

  if (matchedGuidelines.length > 0 || looksLikeClinicalOrSoap(clinicalSourceText)) {
    if (matchedGuidelines.length > 0) {
      return buildGuidelineDecisionSupport(prompt, patientSummary, matchedGuidelines, wantsSoap);
    }
    return buildSoapNoteBlock(clinicalSourceText, patientSummary, []);
  }

  return buildConversationalReply(prompt);
}

function toggleMobileSidebar(forceOpen) {
  if (!els.sidebar) return;
  const shouldOpen = typeof forceOpen === "boolean"
    ? forceOpen
    : !els.sidebar.classList.contains("open");

  els.sidebar.classList.toggle("open", shouldOpen);
  els.sidebar.classList.toggle("active", shouldOpen);

  if (shouldOpen) {
    els.sidebar.style.zIndex = "1001";
  } else {
    els.sidebar.style.zIndex = "";
  }

  let backdrop = document.getElementById("sidebarBackdrop");
  if (!backdrop) {
    backdrop = document.createElement("div");
    backdrop.id = "sidebarBackdrop";
    backdrop.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,0.55);z-index:998;display:none;";
    document.body.appendChild(backdrop);
    backdrop.addEventListener("click", () => toggleMobileSidebar(false));
  }
  backdrop.style.display = shouldOpen && window.innerWidth <= 900 ? "block" : "none";
}

function setupMobileSidebarControls() {
  if (els.menuToggleBtn) {
    els.menuToggleBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleMobileSidebar();
    });
  }

  if (els.adminMenuToggleBtn) {
    els.adminMenuToggleBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleMobileSidebar();
    });
  }

  if (els.sidebar) {
    if (!document.getElementById("closeSidebarMobileBtn")) {
      const closeBtn = document.createElement("button");
      closeBtn.id = "closeSidebarMobileBtn";
      closeBtn.type = "button";
      closeBtn.textContent = "× Close Menu";
      closeBtn.style.cssText = "width:100%;margin-bottom:10px;padding:8px 12px;border-radius:8px;cursor:pointer;";
      closeBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleMobileSidebar(false);
      });
      els.sidebar.prepend(closeBtn);
    }

    els.sidebar.addEventListener("click", (e) => {
      if (window.innerWidth <= 900 && e.target.closest("button") && e.target.id !== "closeSidebarMobileBtn") {
        setTimeout(() => toggleMobileSidebar(false), 50);
      }
    });
  }

  window.addEventListener("resize", () => {
    const backdrop = document.getElementById("sidebarBackdrop");
    if (window.innerWidth > 900) {
      els.sidebar?.classList.remove("open", "active");
      if (els.sidebar) els.sidebar.style.zIndex = "";
      if (backdrop) backdrop.style.display = "none";
    }
  });
}

function setupVoiceRecognition() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition || !els.voiceBtn) return;

  const recognition = new SpeechRecognition();
  recognition.continuous = true;
  recognition.interimResults = true;
  state.recognition = recognition;

  recognition.onresult = (event) => {
    let interim = "";
    let finalText = "";
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const chunk = event.results[i][0]?.transcript || "";
      if (event.results[i].isFinal) {
        finalText += chunk;
      } else {
        interim += chunk;
      }
    }
    if (finalText) {
      state.voiceFinalTranscript = `${state.voiceFinalTranscript} ${finalText}`.trim();
    }
    state.voiceInterimTranscript = interim;
    if (els.promptInput) {
      els.promptInput.value = `${state.voiceFinalTranscript} ${state.voiceInterimTranscript}`.trim();
    }
  };

  recognition.onend = async () => {
    state.isListening = false;
    els.recordingBar?.classList.add("hidden");
    const combined = `${state.voiceFinalTranscript} ${state.voiceInterimTranscript}`.trim();
    state.voiceFinalTranscript = "";
    state.voiceInterimTranscript = "";
    if (!state.voiceManualStop && combined) {
      appendMessage("user", combined);
      const reply = await generateAssistantReply(combined, { fromVoiceStop: true });
      appendMessage("ai", reply);
    }
    state.voiceManualStop = false;
  };

  recognition.onerror = () => {
    state.isListening = false;
    els.recordingBar?.classList.add("hidden");
  };

  els.voiceBtn.addEventListener("click", () => {
    if (state.isListening) {
      state.voiceManualStop = false;
      recognition.stop();
      return;
    }
    state.voiceFinalTranscript = els.promptInput?.value.trim() || "";
    state.voiceInterimTranscript = "";
    state.voiceManualStop = false;
    state.isListening = true;
    els.recordingBar?.classList.remove("hidden");
    if (els.recordingStatusText) els.recordingStatusText.textContent = "Listening...";
    recognition.start();
  });

  els.stopVoiceBtn?.addEventListener("click", () => {
    state.voiceManualStop = true;
    recognition.stop();
  });
}

function bindEvents() {
  setupMobileSidebarControls();
  setupVoiceRecognition();

  els.portalLoginForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!state.supabase) return;
    if (els.loginErrorBox) {
      els.loginErrorBox.textContent = "";
      els.loginErrorBox.classList.add("hidden");
    }
    if (els.loginSubmitBtn) els.loginSubmitBtn.disabled = true;

    const email = els.loginEmailInput?.value.trim() || "";
    const password = els.loginPasswordInput?.value || "";
    const { data, error } = await state.supabase.auth.signInWithPassword({ email, password });

    if (els.loginSubmitBtn) els.loginSubmitBtn.disabled = false;
    if (error) {
      if (els.loginErrorBox) {
        els.loginErrorBox.textContent = error.message || "Sign-in failed.";
        els.loginErrorBox.classList.remove("hidden");
      }
      return;
    }

    state.session = data.session;
    await resolveUserRole();
    loadLocalData();
    applyRoleAndView();
    await syncRemoteData();
  });

  els.logoutBtn?.addEventListener("click", async () => {
    state.archivedSessions = [];
    localStorage.removeItem(ARCHIVE_CACHE_KEY);
    if (state.supabase) {
      await state.supabase.auth.signOut();
    }
    state.session = null;
    state.profile = null;
    state.role = "clinician";
    state.activeView = "clinical";
    applyRoleAndView();
  });

  els.switchToAdminBtn?.addEventListener("click", () => {
    if (!isAdminUser()) return;
    state.activeView = "admin";
    applyRoleAndView();
    renderStockTable();
    renderAdminArchiveViewer();
  });

  els.switchToClinicalBtn?.addEventListener("click", () => {
    state.activeView = "clinical";
    applyRoleAndView();
    renderArchiveSidebar();
  });

  els.newConsultationBtn?.addEventListener("click", () => {
    state.messages = [];
    if (els.patientNameInput) els.patientNameInput.value = "";
    if (els.patientAgeInput) els.patientAgeInput.value = "";
    if (els.patientVitalsInput) els.patientVitalsInput.value = "";
    renderChatFeed();
  });

  els.geminiKeyInput?.addEventListener("change", () => {
    localStorage.setItem(GEMINI_KEY_STORAGE, els.geminiKeyInput.value.trim());
  });

  els.transcribeModeBtn?.addEventListener("click", () => {
    state.soapAutoMode = !state.soapAutoMode;
    if (els.soapModeState) {
      els.soapModeState.textContent = state.soapAutoMode ? "Auto" : "Manual";
    }
  });

  els.archiveBtn?.addEventListener("click", archiveCurrentSession);

  els.exportJsonBtn?.addEventListener("click", () => {
    if (!isAdminUser()) return;
    const blob = new Blob([JSON.stringify(state.archivedSessions, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "maria-archived-consultations.json";
    a.click();
    URL.revokeObjectURL(url);
  });

  els.composerForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = els.promptInput?.value.trim() || "";
    if (!text) return;
    if (els.promptInput) els.promptInput.value = "";
    appendMessage("user", text);
    const reply = await generateAssistantReply(text);
    appendMessage("ai", reply);
  });

  els.stockForm?.addEventListener("submit", handleStockSubmit);
  els.cancelStockEditBtn?.addEventListener("click", resetStockForm);
  els.refreshAdminDataBtn?.addEventListener("click", async () => {
    await flushSyncQueue();
    await syncRemoteData();
  });

  els.flushQueueBtn?.addEventListener("click", flushSyncQueue);

  window.addEventListener("online", async () => {
    updateQueueUI();
    await flushSyncQueue();
  });
  window.addEventListener("offline", updateQueueUI);
}

async function initApp() {
  cacheElements();
  initSupabase();
  bindEvents();
  updateQueueUI();

  if (state.supabase) {
    const { data } = await state.supabase.auth.getSession();
    state.session = data?.session || null;
  }

  if (state.session) {
    await resolveUserRole();
  }

  loadLocalData();
  applyRoleAndView();
  renderChatFeed();
  renderStockTable();
  renderArchiveSidebar();
  renderAdminArchiveViewer();

  if (state.session && navigator.onLine) {
    await flushSyncQueue();
  }
}

document.addEventListener("DOMContentLoaded", initApp);