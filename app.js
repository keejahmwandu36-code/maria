const SYNC_QUEUE_KEY = "maria_sync_queue_v1";
const ARCHIVE_CACHE_KEY = "maria_archived_sessions_v1";
const STOCK_CACHE_KEY = "maria_pharmacy_stock_v1";
const GEMINI_KEY_STORAGE = "maria_gemini_api_key_v1";
const ALLOWED_ROLES = new Set(["admin", "doctor", "clinician", "pharmacist"]);

const CLINICAL_GUIDELINES = [
  {
    id: "febrile-illness",
    condition: "Acute Febrile Illness / Suspected Malaria",
    keywords: ["fever", "chills", "sweating", "malaria", "rigors", "body ache", "temperature", "temp", "vomiting", "vomit", "appetite"],
    symptoms: "Fever, chills, headache, myalgias, fatigue, vomiting, decreased appetite.",
    redFlags: "Altered consciousness, severe dehydration, persistent vomiting, respiratory distress, seizures, or bleeding.",
    differentials: "Malaria, viral upper respiratory infection, typhoid/enteric fever, urinary tract infection.",
    treatments: "Antipyretics (e.g., paracetamol per standard dosing) for fever/comfort; diagnostic testing (RDT/microscopy) and approved antimalarial therapy when confirmed; oral fluids.",
    precautions: "Verify diagnostic test results before antimicrobials where indicated; check age, weight, pregnancy status, and hepatic/renal function."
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

function normalizeRole(rawRole) {
  const cleaned = String(rawRole || "").trim().toLowerCase();
  return ALLOWED_ROLES.has(cleaned) ? cleaned : "clinician";
}

function applyRoleAndView() {
  if (!state.session) {
    els.appShell.classList.add("hidden");
    els.loginGate.classList.remove("hidden");
    return;
  }

  els.loginGate.classList.add("hidden");
  els.appShell.classList.remove("hidden");

  const displayName = state.profile?.full_name || state.profile?.email || state.session.user.email || "User";
  const normalizedRole = normalizeRole(state.role);
  els.activeUserLabel.textContent = `${displayName} (${normalizedRole})`;

  const isAdmin = normalizedRole === "admin";
  els.switchToAdminBtn.classList.toggle("hidden", !isAdmin);
  els.switchToClinicalBtn.classList.toggle("hidden", !isAdmin);

  if (state.activeView === "admin" && isAdmin) {
    els.clinicalView.classList.add("hidden");
    els.adminView.classList.remove("hidden");
    els.clinicalSidebarControls.classList.add("hidden");
    els.roleSubtitle.textContent = "Admin Dashboard";
  } else {
    state.activeView = "clinical";
    els.adminView.classList.add("hidden");
    els.clinicalView.classList.remove("hidden");
    els.clinicalSidebarControls.classList.remove("hidden");
    els.roleSubtitle.textContent = `${normalizedRole.charAt(0).toUpperCase() + normalizedRole.slice(1)} Workspace`;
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
  await fetchRemoteConsultations();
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
          <div class="sub-muted">Age: ${escapeHtml(s.patient_age || "-")} &bull; Sex: ${escapeHtml(s.patient_sex || "-")} &bull; Vitals: ${escapeHtml(s.vitals || "-")}</div>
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
    .replace(/\b(hi|hello|hey)\s+maria\b/gi, "")
    .replace(/\bhow are you\b/gi, "")
    .replace(/\b(i'?m alright|all right)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();

  return cleanedForSubjective || combined;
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
  if (els.patientNameInput?.value.trim()) parts.push(`Patient: ${els.patientNameInput.value.trim()}`);
  if (els.patientAgeInput?.value.trim()) parts.push(`Age: ${els.patientAgeInput.value.trim()}`);
  if (els.patientSexInput?.value) parts.push(`Sex: ${els.patientSexInput.value}`);
  if (els.patientVitalsInput?.value.trim()) parts.push(`Vitals: ${els.patientVitalsInput.value.trim()}`);
  return parts.length ? parts.join(", ") : (patientSummary || "Vitals/context not entered");
}

function buildSoapNoteBlock(subjectiveText, objectiveText, matchedGuidelines) {
  const top = matchedGuidelines[0];
  const assessmentLine = top
    ? `Suspected/consider **${top.condition}** (differentials: ${top.differentials})`
    : "Clinical assessment pending further history, exam, and diagnostic tests.";
  const planLine = top
    ? `${top.treatments} Check red flags (${top.redFlags}) and precautions (${top.precautions}).`
    : "Clarify symptom timeline, check red flags, and verify appropriate treatment options.";

  return `**SOAP Note**\n- **S:** ${subjectiveText || "No subjective history recorded."}\n- **O:** ${objectiveText}\n- **A:** ${assessmentLine}\n- **P:** ${planLine}`;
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
                    text: `You are MARIA, a clinical & pharmacy AI assistant. Converse naturally, ask clarifying questions when needed, and use the approved clinical guideline reference below when discussing conditions or treatments. Only mention pharmacy stock if the user asks about stock or a medication. Compile a clean SOAP note when requested, when voice recording stops with SOAP mode Auto, or when patient symptoms/vitals are documented with SOAP mode Auto. Approved guidelines: ${guidelineContext || "General primary care principles"}. Session clinical summary: ${clinicalSourceText || "None"}. Patient context: ${patientSummary}. SOAP mode: ${state.soapAutoMode ? "Auto" : "Manual"}. User: ${prompt}`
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
      // Fall back to local guideline or conversational response
    }
  }

  if (matchedGuidelines.length > 0) {
    return buildGuidelineDecisionSupport(prompt, patientSummary, matchedGuidelines, wantsSoap);
  }

  if (wantsSoap || (state.soapAutoMode && looksLikeClinicalOrSoap(clinicalSourceText))) {
    return `Here is a compiled SOAP note based on the consultation:\n\n${buildSoapNoteBlock(getSessionClinicalText(prompt), patientSummary, [])}`;
  }

  return buildConversationalReply(prompt);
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
            <div class="msg-meta">${isUser ? "Clinician" : "MARIA &bull; Clinical AI Assistant"}</div>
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
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeAttr(str) {
  return escapeHtml(str).replace(/'/g, "&#39;");
}

async function submitPromptText(promptText, options = {}) {
  const prompt = String(promptText || "").trim();
  if (!prompt) return;
  els.promptInput.value = "";
  appendMessage("user", prompt);
  const reply = await generateAssistantReply(prompt, options);
  appendMessage("ai", reply);
}

function getCombinedVoiceText() {
  return `${state.voiceFinalTranscript} ${state.voiceInterimTranscript}`.replace(/\s+/g, " ").trim();
}

function initVoiceRecognition() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) return;

  const rec = new SpeechRecognition();
  rec.lang = "en-US";
  rec.interimResults = true;
  rec.continuous = true;

  rec.onstart = () => {
    state.isListening = true;
    els.recordingBar?.classList.remove("hidden");
    if (els.recordingStatusText) {
      els.recordingStatusText.textContent = "Recording session... speak freely, tap Stop when finished.";
    }
  };

  rec.onresult = (event) => {
    let finalChunk = "";
    let interimChunk = "";
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const piece = event.results[i][0]?.transcript || "";
      if (event.results[i].isFinal) {
        finalChunk += `${piece} `;
      } else {
        interimChunk += `${piece} `;
      }
    }

    if (finalChunk.trim()) {
      state.voiceFinalTranscript = `${state.voiceFinalTranscript} ${finalChunk.trim()}`.trim();
    }
    state.voiceInterimTranscript = interimChunk.trim();

    const combined = getCombinedVoiceText();
    if (combined) {
      if (els.promptInput) {
        els.promptInput.value = combined;
      }
      if (els.recordingStatusText) {
        els.recordingStatusText.textContent = `Session transcript: "${combined}"`;
      }
    }
  };

  rec.onerror = (event) => {
    const errCode = event?.error || "unknown";
    if (errCode === "no-speech" && state.isListening && !state.voiceManualStop) {
      return;
    }
    state.isListening = false;
    state.voiceManualStop = true;
    els.recordingBar?.classList.add("hidden");
    appendMessage("ai", `Voice transcription stopped due to browser speech error (${errCode}). Check microphone permission or type your note.`);
  };

  rec.onend = () => {
    if (state.isListening && !state.voiceManualStop) {
      try {
        rec.start();
        return;
      } catch {
        // Fall through to stopped state
      }
    }

    state.isListening = false;
    els.recordingBar?.classList.add("hidden");
  };

  state.recognition = rec;
}

function startVoiceSession() {
  if (!state.recognition) {
    appendMessage("ai", "Speech recognition is not supported in this browser; please type your prompt.");
    return;
  }
  state.voiceManualStop = false;
  state.voiceFinalTranscript = "";
  state.voiceInterimTranscript = "";
  try {
    state.recognition.start();
  } catch {
    // Already started
  }
}

function stopVoiceSession() {
  state.voiceManualStop = true;
  state.isListening = false;
  els.recordingBar?.classList.add("hidden");
  try {
    state.recognition?.stop();
  } catch {
    // Ignore if already stopped
  }

  const finalText = (els.promptInput?.value || getCombinedVoiceText() || "").trim();
  state.voiceFinalTranscript = "";
  state.voiceInterimTranscript = "";
  if (finalText) {
    submitPromptText(finalText, { fromVoiceStop: true });
  }
}

function bindEvents() {
  els.menuToggleBtn?.addEventListener("click", () => {
    els.sidebar?.classList.toggle("open");
  });

  els.adminMenuToggleBtn?.addEventListener("click", () => {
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

  els.portalLoginForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    els.loginErrorBox.classList.add("hidden");

    if (!state.supabase) {
      els.loginErrorBox.textContent = "Supabase client failed to initialize.";
      els.loginErrorBox.classList.remove("hidden");
      return;
    }

    const email = els.loginEmailInput.value.trim();
    const password = els.loginPasswordInput.value;
    els.loginSubmitBtn.disabled = true;
    els.loginSubmitBtn.textContent = "Signing in...";

    const { data, error } = await state.supabase.auth.signInWithPassword({ email, password });
    els.loginSubmitBtn.disabled = false;
    els.loginSubmitBtn.textContent = "Sign In to MARIA";

    if (error) {
      els.loginErrorBox.textContent = error.message;
      els.loginErrorBox.classList.remove("hidden");
      return;
    }

    state.session = data.session;
    await resolveUserRole();
    applyRoleAndView();
    els.portalLoginForm.reset();
    await syncRemoteData();
  });

  els.logoutBtn?.addEventListener("click", async () => {
    if (state.supabase) {
      await state.supabase.auth.signOut();
    }
    state.session = null;
    state.profile = null;
    state.role = "clinician";
    state.activeView = "clinical";
    applyRoleAndView();
  });

  els.switchToAdminBtn?.addEventListener("click", async () => {
    if (normalizeRole(state.role) !== "admin") return;
    state.activeView = "admin";
    applyRoleAndView();
    await syncRemoteData();
  });

  els.switchToClinicalBtn?.addEventListener("click", () => {
    state.activeView = "clinical";
    applyRoleAndView();
  });

  els.refreshAdminDataBtn?.addEventListener("click", syncRemoteData);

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
          <div class="msg-meta">MARIA &bull; Clinical AI Assistant</div>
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
    await submitPromptText(prompt);
  });

  els.voiceBtn?.addEventListener("click", () => {
    if (state.isListening) {
      stopVoiceSession();
    } else {
      startVoiceSession();
    }
  });

  els.stopVoiceBtn?.addEventListener("click", stopVoiceSession);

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

  if (state.supabase) {
    const { data } = await state.supabase.auth.getSession();
    state.session = data?.session || null;
    if (state.session) {
      await resolveUserRole();
    }
  }

  applyRoleAndView();

  if (state.session && navigator.onLine && state.supabase) {
    await syncRemoteData();
    if (state.syncQueue.length > 0) {
      await flushSyncQueue();
    }
  }
}

boot();for",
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
    .replace(/\b(hi|hello|hey)\s+maria\b/gi, "")
    .replace(/\bhow are you\b/gi, "")
    .replace(/\b(i'?m alright|all right)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();

  return cleanedForSubjective || combined;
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
  if (els.patientNameInput?.value.trim()) parts.push(`Patient: ${els.patientNameInput.value.trim()}`);
  if (els.patientAgeInput?.value.trim()) parts.push(`Age: ${els.patientAgeInput.value.trim()}`);
  if (els.patientSexInput?.value) parts.push(`Sex: ${els.patientSexInput.value}`);
  if (els.patientVitalsInput?.value.trim()) parts.push(`Vitals: ${els.patientVitalsInput.value.trim()}`);
  return parts.length ? parts.join(", ") : (patientSummary || "Vitals/context not entered");
}

function buildSoapNoteBlock(subjectiveText, objectiveText, matchedGuidelines) {
  const top = matchedGuidelines[0];
  const assessmentLine = top
    ? `Suspected/consider **${top.condition}** (differentials: ${top.differentials})`
    : "Clinical assessment pending further history, exam, and diagnostic tests.";
  const planLine = top
    ? `${top.treatments} Check red flags (${top.redFlags}) and precautions (${top.precautions}).`
    : "Clarify symptom timeline, check red flags, and verify appropriate treatment options.";

  return `**SOAP Note**\n- **S:** ${subjectiveText || "No subjective history recorded."}\n- **O:** ${objectiveText}\n- **A:** ${assessmentLine}\n- **P:** ${planLine}`;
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
                    text: `You are MARIA, a clinical & pharmacy AI assistant. Converse naturally, ask clarifying questions when needed, and use the approved clinical guideline reference below when discussing conditions or treatments. Only mention pharmacy stock if the user asks about stock or a medication. Compile a clean SOAP note when requested, when voice recording stops with SOAP mode Auto, or when patient symptoms/vitals are documented with SOAP mode Auto. Approved guidelines: ${guidelineContext || "General primary care principles"}. Session clinical summary: ${clinicalSourceText || "None"}. Patient context: ${patientSummary}. SOAP mode: ${state.soapAutoMode ? "Auto" : "Manual"}. User: ${prompt}`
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
      // Fall back to local guideline or conversational response
    }
  }

  if (matchedGuidelines.length > 0) {
    return buildGuidelineDecisionSupport(prompt, patientSummary, matchedGuidelines, wantsSoap);
  }

  if (wantsSoap || (state.soapAutoMode && looksLikeClinicalOrSoap(clinicalSourceText))) {
    return `Here is a compiled SOAP note based on the consultation:\n\n${buildSoapNoteBlock(getSessionClinicalText(prompt), patientSummary, [])}`;
  }

  return buildConversationalReply(prompt);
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
            <div class="msg-meta">${isUser ? "Clinician" : "MARIA &bull; Clinical AI Assistant"}</div>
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
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeAttr(str) {
  return escapeHtml(str).replace(/'/g, "&#39;");
}

async function submitPromptText(promptText, options = {}) {
  const prompt = String(promptText || "").trim();
  if (!prompt) return;
  els.promptInput.value = "";
  appendMessage("user", prompt);
  const reply = await generateAssistantReply(prompt, options);
  appendMessage("ai", reply);
}

function getCombinedVoiceText() {
  return `${state.voiceFinalTranscript} ${state.voiceInterimTranscript}`.replace(/\s+/g, " ").trim();
}

function initVoiceRecognition() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) return;

  const rec = new SpeechRecognition();
  rec.lang = "en-US";
  rec.interimResults = true;
  rec.continuous = true;

  rec.onstart = () => {
    state.isListening = true;
    els.recordingBar?.classList.remove("hidden");
    if (els.recordingStatusText) {
      els.recordingStatusText.textContent = "Recording session... speak freely, tap Stop when finished.";
    }
  };

  rec.onresult = (event) => {
    let finalChunk = "";
    let interimChunk = "";
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const piece = event.results[i][0]?.transcript || "";
      if (event.results[i].isFinal) {
        finalChunk += `${piece} `;
      } else {
        interimChunk += `${piece} `;
      }
    }

    if (finalChunk.trim()) {
      state.voiceFinalTranscript = `${state.voiceFinalTranscript} ${finalChunk.trim()}`.trim();
    }
    state.voiceInterimTranscript = interimChunk.trim();

    const combined = getCombinedVoiceText();
    if (combined) {
      if (els.promptInput) {
        els.promptInput.value = combined;
      }
      if (els.recordingStatusText) {
        els.recordingStatusText.textContent = `Session transcript: "${combined}"`;
      }
    }
  };

  rec.onerror = (event) => {
    const errCode = event?.error || "unknown";
    if (errCode === "no-speech" && state.isListening && !state.voiceManualStop) {
      return;
    }
    state.isListening = false;
    state.voiceManualStop = true;
    els.recordingBar?.classList.add("hidden");
    appendMessage("ai", `Voice transcription stopped due to browser speech error (${errCode}). Check microphone permission or type your note.`);
  };

  rec.onend = () => {
    if (state.isListening && !state.voiceManualStop) {
      try {
        rec.start();
        return;
      } catch {
        // Fall through to stopped state
      }
    }

    state.isListening = false;
    els.recordingBar?.classList.add("hidden");
  };

  state.recognition = rec;
}

function startVoiceSession() {
  if (!state.recognition) {
    appendMessage("ai", "Speech recognition is not supported in this browser; please type your prompt.");
    return;
  }
  state.voiceManualStop = false;
  state.voiceFinalTranscript = "";
  state.voiceInterimTranscript = "";
  try {
    state.recognition.start();
  } catch {
    // Already started
  }
}

function stopVoiceSession() {
  state.voiceManualStop = true;
  state.isListening = false;
  els.recordingBar?.classList.add("hidden");
  try {
    state.recognition?.stop();
  } catch {
    // Ignore if already stopped
  }

  const finalText = (els.promptInput?.value || getCombinedVoiceText() || "").trim();
  state.voiceFinalTranscript = "";
  state.voiceInterimTranscript = "";
  if (finalText) {
    submitPromptText(finalText, { fromVoiceStop: true });
  }
}

function bindEvents() {
  els.menuToggleBtn?.addEventListener("click", () => {
    els.sidebar?.classList.toggle("open");
  });

  els.adminMenuToggleBtn?.addEventListener("click", () => {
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

  els.portalLoginForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    els.loginErrorBox.classList.add("hidden");

    if (!state.supabase) {
      els.loginErrorBox.textContent = "Supabase client failed to initialize.";
      els.loginErrorBox.classList.remove("hidden");
      return;
    }

    const email = els.loginEmailInput.value.trim();
    const password = els.loginPasswordInput.value;
    els.loginSubmitBtn.disabled = true;
    els.loginSubmitBtn.textContent = "Signing in...";

    const { data, error } = await state.supabase.auth.signInWithPassword({ email, password });
    els.loginSubmitBtn.disabled = false;
    els.loginSubmitBtn.textContent = "Sign In to MARIA";

    if (error) {
      els.loginErrorBox.textContent = error.message;
      els.loginErrorBox.classList.remove("hidden");
      return;
    }

    state.session = data.session;
    await resolveUserRole();
    applyRoleAndView();
    els.portalLoginForm.reset();
    await syncRemoteData();
  });

  els.logoutBtn?.addEventListener("click", async () => {
    if (state.supabase) {
      await state.supabase.auth.signOut();
    }
    state.session = null;
    state.profile = null;
    state.role = "clinician";
    state.activeView = "clinical";
    applyRoleAndView();
  });

  els.switchToAdminBtn?.addEventListener("click", async () => {
    if (normalizeRole(state.role) !== "admin") return;
    state.activeView = "admin";
    applyRoleAndView();
    await syncRemoteData();
  });

  els.switchToClinicalBtn?.addEventListener("click", () => {
    state.activeView = "clinical";
    applyRoleAndView();
  });

  els.refreshAdminDataBtn?.addEventListener("click", syncRemoteData);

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
          <div class="msg-meta">MARIA &bull; Clinical AI Assistant</div>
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
    await submitPromptText(prompt);
  });

  els.voiceBtn?.addEventListener("click", () => {
    if (state.isListening) {
      stopVoiceSession();
    } else {
      startVoiceSession();
    }
  });

  els.stopVoiceBtn?.addEventListener("click", stopVoiceSession);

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

  if (state.supabase) {
    const { data } = await state.supabase.auth.getSession();
    state.session = data?.session || null;
    if (state.session) {
      await resolveUserRole();
    }
  }

  applyRoleAndView();

  if (state.session && navigator.onLine && state.supabase) {
    await syncRemoteData();
    if (state.syncQueue.length > 0) {
      await flushSyncQueue();
    }
  }
}

boot();tions? do we have|what drugs? do we have|what of)\b/.test(lower)
  ) {
    return true;
  }

  // Matches a specific medication name in current pharmacy stock
  const words = lower.replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length >= 3);
  return state.pharmacyStock.some((item) => {
    const medWords = String(item.medication_name || "")
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 4);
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

  if (terms.length > 0) {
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
    .replace(/\b(hi|hello|hey)\s+maria\b/gi, "")
    .replace(/\bhow are you\b/gi, "")
    .replace(/\b(i'?m alright|all right)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();

  return cleanedForSubjective || combined;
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
  if (els.patientNameInput?.value.trim()) parts.push(`Patient: ${els.patientNameInput.value.trim()}`);
  if (els.patientAgeInput?.value.trim()) parts.push(`Age: ${els.patientAgeInput.value.trim()}`);
  if (els.patientSexInput?.value) parts.push(`Sex: ${els.patientSexInput.value}`);
  if (els.patientVitalsInput?.value.trim()) parts.push(`Vitals: ${els.patientVitalsInput.value.trim()}`);
  return parts.length ? parts.join(", ") : (patientSummary || "Vitals/context not entered");
}

function buildSoapNoteBlock(subjectiveText, objectiveText, matchedGuidelines) {
  const top = matchedGuidelines[0];
  const assessmentLine = top
    ? `Suspected/consider **${top.condition}** (differentials: ${top.differentials})`
    : "Clinical assessment pending further history, exam, and diagnostic tests.";
  const planLine = top
    ? `${top.treatments} Check red flags (${top.redFlags}) and precautions (${top.precautions}).`
    : "Clarify symptom timeline, check red flags, and verify appropriate treatment options.";

  return `**SOAP Note**\n- **S:** ${subjectiveText || "No subjective history recorded."}\n- **O:** ${objectiveText}\n- **A:** ${assessmentLine}\n- **P:** ${planLine}`;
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

  if (isStockQuery(prompt)) {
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
                    text: `You are MARIA, a clinical & pharmacy AI assistant. Converse naturally, ask clarifying questions when needed, and use the approved clinical guideline reference below when discussing conditions or treatments. Only mention pharmacy stock if the user asks about stock or a medication. Compile a clean SOAP note when requested, when voice recording stops with SOAP mode Auto, or when patient symptoms/vitals are documented with SOAP mode Auto. Approved guidelines: ${guidelineContext || "General primary care principles"}. Session clinical summary: ${clinicalSourceText || "None"}. Patient context: ${patientSummary}. SOAP mode: ${state.soapAutoMode ? "Auto" : "Manual"}. User: ${prompt}`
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
      // Fall back to local guideline or conversational response
    }
  }

  if (matchedGuidelines.length > 0) {
    return buildGuidelineDecisionSupport(prompt, patientSummary, matchedGuidelines, wantsSoap);
  }

  if (wantsSoap || (state.soapAutoMode && looksLikeClinicalOrSoap(clinicalSourceText))) {
    return `Here is a compiled SOAP note based on the consultation:\n\n${buildSoapNoteBlock(getSessionClinicalText(prompt), patientSummary, [])}`;
  }

  return buildConversationalReply(prompt);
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
            <div class="msg-meta">${isUser ? "Clinician" : "MARIA &bull; Clinical AI Assistant"}</div>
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
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeAttr(str) {
  return escapeHtml(str).replace(/'/g, "&#39;");
}

async function submitPromptText(promptText, options = {}) {
  const prompt = String(promptText || "").trim();
  if (!prompt) return;
  els.promptInput.value = "";
  appendMessage("user", prompt);
  const reply = await generateAssistantReply(prompt, options);
  appendMessage("ai", reply);
}

function getCombinedVoiceText() {
  return `${state.voiceFinalTranscript} ${state.voiceInterimTranscript}`.replace(/\s+/g, " ").trim();
}

function initVoiceRecognition() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) return;

  const rec = new SpeechRecognition();
  rec.lang = "en-US";
  rec.interimResults = true;
  rec.continuous = true;

  rec.onstart = () => {
    state.isListening = true;
    els.recordingBar?.classList.remove("hidden");
    if (els.recordingStatusText) {
      els.recordingStatusText.textContent = "Recording session... speak freely, tap Stop when finished.";
    }
  };

  rec.onresult = (event) => {
    let finalChunk = "";
    let interimChunk = "";
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const piece = event.results[i][0]?.transcript || "";
      if (event.results[i].isFinal) {
        finalChunk += `${piece} `;
      } else {
        interimChunk += `${piece} `;
      }
    }

    if (finalChunk.trim()) {
      state.voiceFinalTranscript = `${state.voiceFinalTranscript} ${finalChunk.trim()}`.trim();
    }
    state.voiceInterimTranscript = interimChunk.trim();

    const combined = getCombinedVoiceText();
    if (combined) {
      if (els.promptInput) {
        els.promptInput.value = combined;
      }
      if (els.recordingStatusText) {
        els.recordingStatusText.textContent = `Session transcript: "${combined}"`;
      }
    }
  };

  rec.onerror = (event) => {
    const errCode = event?.error || "unknown";
    if (errCode === "no-speech" && state.isListening && !state.voiceManualStop) {
      return;
    }
    state.isListening = false;
    state.voiceManualStop = true;
    els.recordingBar?.classList.add("hidden");
    appendMessage("ai", `Voice transcription stopped due to browser speech error (${errCode}). Check microphone permission or type your note.`);
  };

  rec.onend = () => {
    if (state.isListening && !state.voiceManualStop) {
      try {
        rec.start();
        return;
      } catch {
        // Fall through to stopped state
      }
    }

    state.isListening = false;
    els.recordingBar?.classList.add("hidden");
  };

  state.recognition = rec;
}

function startVoiceSession() {
  if (!state.recognition) {
    appendMessage("ai", "Speech recognition is not supported in this browser; please type your prompt.");
    return;
  }
  state.voiceManualStop = false;
  state.voiceFinalTranscript = "";
  state.voiceInterimTranscript = "";
  try {
    state.recognition.start();
  } catch {
    // Already started
  }
}

function stopVoiceSession() {
  state.voiceManualStop = true;
  state.isListening = false;
  els.recordingBar?.classList.add("hidden");
  try {
    state.recognition?.stop();
  } catch {
    // Ignore if already stopped
  }

  const finalText = (els.promptInput?.value || getCombinedVoiceText() || "").trim();
  state.voiceFinalTranscript = "";
  state.voiceInterimTranscript = "";
  if (finalText) {
    submitPromptText(finalText, { fromVoiceStop: true });
  }
}

function bindEvents() {
  els.menuToggleBtn?.addEventListener("click", () => {
    els.sidebar?.classList.toggle("open");
  });

  els.adminMenuToggleBtn?.addEventListener("click", () => {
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

  els.portalLoginForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    els.loginErrorBox.classList.add("hidden");

    if (!state.supabase) {
      els.loginErrorBox.textContent = "Supabase client failed to initialize.";
      els.loginErrorBox.classList.remove("hidden");
      return;
    }

    const email = els.loginEmailInput.value.trim();
    const password = els.loginPasswordInput.value;
    els.loginSubmitBtn.disabled = true;
    els.loginSubmitBtn.textContent = "Signing in...";

    const { data, error } = await state.supabase.auth.signInWithPassword({ email, password });
    els.loginSubmitBtn.disabled = false;
    els.loginSubmitBtn.textContent = "Sign In to MARIA";

    if (error) {
      els.loginErrorBox.textContent = error.message;
      els.loginErrorBox.classList.remove("hidden");
      return;
    }

    state.session = data.session;
    await resolveUserRole();
    applyRoleAndView();
    els.portalLoginForm.reset();
    await syncRemoteData();
  });

  els.logoutBtn?.addEventListener("click", async () => {
    if (state.supabase) {
      await state.supabase.auth.signOut();
    }
    state.session = null;
    state.profile = null;
    state.role = "clinician";
    state.activeView = "clinical";
    applyRoleAndView();
  });

  els.switchToAdminBtn?.addEventListener("click", async () => {
    if (normalizeRole(state.role) !== "admin") return;
    state.activeView = "admin";
    applyRoleAndView();
    await syncRemoteData();
  });

  els.switchToClinicalBtn?.addEventListener("click", () => {
    state.activeView = "clinical";
    applyRoleAndView();
  });

  els.refreshAdminDataBtn?.addEventListener("click", syncRemoteData);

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
          <div class="msg-meta">MARIA &bull; Clinical AI Assistant</div>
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
    await submitPromptText(prompt);
  });

  els.voiceBtn?.addEventListener("click", () => {
    if (state.isListening) {
      stopVoiceSession();
    } else {
      startVoiceSession();
    }
  });

  els.stopVoiceBtn?.addEventListener("click", stopVoiceSession);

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

  if (state.supabase) {
    const { data } = await state.supabase.auth.getSession();
    state.session = data?.session || null;
    if (state.session) {
      await resolveUserRole();
    }
  }

  applyRoleAndView();

  if (state.session && navigator.onLine && state.supabase) {
    await syncRemoteData();
    if (state.syncQueue.length > 0) {
      await flushSyncQueue();
    }
  }
}

boot();