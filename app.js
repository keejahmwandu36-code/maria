
const ARCHIVE_STORAGE_KEY = "maria_live_archives_v1";
const API_KEY_STORAGE = "maria_gemini_key_v1";

let chatHistory = [];
let recognition = null;
let isListening = false;
let supabaseClient = null;
let soapMode = "Auto"; // "Auto" | "Always SOAP"

const STRICT_MEDICAL_INSTRUCTION = `You are MARIA (Medical Audio Recognition, Interaction, and Archiving), a strictly medical AI clinical assistant created by O-Tech.
Core Identity & Boundaries:
- You are exclusively a medical and clinical AI assistant.
- If a user asks about anything outside medicine, healthcare, clinical symptoms, triage, diagnostics, pharmacology, anatomy, public health, or medical documentation, politely refuse and state: "I am MARIA, a strictly medical AI assistant. I can only assist with clinical consultations, symptom assessment, medical questions, and patient documentation."
- Never write code, entertainment stories, sports commentary, or general non-medical trivia.
Clinical Behavior:
- Respond naturally, clearly, and empathetically like an advanced medical AI colleague.
- When given a patient presentation, consultation transcript, or symptoms/vitals:
  1. Assess Triage Priority (Routine, Urgent/Prompt Review, or Emergency Red Flag).
  2. Summarize extracted clinical findings and vitals.
  3. Provide probable differential diagnoses, recommended bedside/lab tests, and practical management steps.
  4. Generate a clean structured SOAP Note (Subjective, Objective, Assessment, Plan) when clinical case details are shared or when SOAP mode is active.`;

document.addEventListener("DOMContentLoaded", () => {
  initSettings();
  initSupabase();
  initSpeechRecognition();
  bindEvents();
  renderArchiveList();
});

function initSettings() {
  const savedKey = localStorage.getItem(API_KEY_STORAGE) || (window.MARIA_CONFIG && window.MARIA_CONFIG.GEMINI_API_KEY) || "";
  const input = document.getElementById("customApiKey");
  input.value = savedKey;
  input.addEventListener("input", () => {
    localStorage.setItem(API_KEY_STORAGE, input.value.trim());
  });
}

function initSupabase() {
  const cfg = window.MARIA_CONFIG || {};
  if (cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && window.supabase) {
    try {
      supabaseClient = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
    } catch (err) {
      console.warn("Supabase init skipped:", err);
    }
  }
}

function initSpeechRecognition() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const micBtn = document.getElementById("micBtn");

  if (!SpeechRecognition) {
    micBtn.title = "Voice transcription requires Chrome or Edge";
    return;
  }

  recognition = new SpeechRecognition();
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.lang = "en-US";

  let committedText = "";

  recognition.onstart = () => {
    isListening = true;
    committedText = document.getElementById("userInput").value;
    if (committedText && !committedText.endsWith(" ")) committedText += " ";
    micBtn.classList.add("active");
    document.getElementById("recordingBar").classList.remove("hidden");
  };

  recognition.onresult = (event) => {
    let interim = "";
    let finalChunk = "";
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const transcript = event.results[i][0].transcript;
      if (event.results[i].isFinal) {
        finalChunk += transcript + " ";
      } else {
        interim += transcript;
      }
    }
    if (finalChunk) committedText += finalChunk;
    const textarea = document.getElementById("userInput");
    textarea.value = committedText + interim;
    autoResize(textarea);
  };

  recognition.onerror = (event) => {
    showToast("Microphone notice: " + event.error);
    stopListening();
  };

  recognition.onend = () => {
    if (isListening) {
      try { recognition.start(); } catch (_) { stopListening(); }
    }
  };
}

function startListening() {
  if (!recognition) {
    showToast("Open in Chrome or Edge to use live voice transcription.");
    return;
  }
  try { recognition.start(); } catch (_) {}
}

function stopListening() {
  isListening = false;
  if (recognition) {
    try { recognition.stop(); } catch (_) {}
  }
  document.getElementById("micBtn").classList.remove("active");
  document.getElementById("recordingBar").classList.add("hidden");
}

function bindEvents() {
  const form = document.getElementById("composerForm");
  const input = document.getElementById("userInput");

  input.addEventListener("input", () => autoResize(input));
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      form.requestSubmit();
    }
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;

    if (isListening) stopListening();

    input.value = "";
    autoResize(input);
    await sendToMaria(text);
  });

  document.getElementById("micBtn").addEventListener("click", () => {
    if (isListening) stopListening();
    else startListening();
  });

  document.getElementById("stopRecBtn").addEventListener("click", stopListening);

  document.getElementById("transcribeModeBtn").addEventListener("click", () => {
    soapMode = soapMode === "Auto" ? "Always SOAP" : "Auto";
    document.getElementById("soapModeState").textContent = soapMode;
    showToast(`SOAP Structuring Mode: ${soapMode}`);
  });

  document.getElementById("newSessionBtn").addEventListener("click", () => {
    chatHistory = [];
    document.getElementById("chatFeed").innerHTML = "";
    appendBubble("ai", "Started a new clinical consultation session. Speak with the microphone or enter your medical query below.");
    showToast("New session started");
  });

  document.getElementById("archiveBtn").addEventListener("click", archiveSession);
  document.getElementById("exportArchivesBtn").addEventListener("click", exportArchivesJson);

  document.getElementById("openSidebarBtn").addEventListener("click", () => {
    document.getElementById("sidebar").classList.add("open");
  });
  document.getElementById("closeSidebarBtn").addEventListener("click", () => {
    document.getElementById("sidebar").classList.remove("open");
  });
}

function buildContextEnvelope(userMessage) {
  const name = document.getElementById("patientName").value.trim();
  const age = document.getElementById("patientAge").value.trim();
  const sex = document.getElementById("patientSex").value;
  const vitals = document.getElementById("patientVitals").value.trim();

  const contextParts = [];
  if (name) contextParts.push(`Patient Name: ${name}`);
  if (age) contextParts.push(`Age: ${age}`);
  if (sex) contextParts.push(`Sex: ${sex}`);
  if (vitals) contextParts.push(`Vitals: ${vitals}`);
  if (soapMode === "Always SOAP") {
    contextParts.push("Format Requirement: Include a full structured SOAP Note (Subjective, Objective, Assessment, Plan).");
  }

  if (contextParts.length === 0) return userMessage;
  return `[Clinical Context: ${contextParts.join(" | ")}]
${userMessage}`;
}

async function sendToMaria(rawUserText) {
  appendBubble("user", rawUserText);
  const enrichedPrompt = buildContextEnvelope(rawUserText);
  chatHistory.push({ role: "user", text: enrichedPrompt, display: rawUserText });

  const pendingId = appendTypingBubble();

  try {
    const aiReply = await queryLiveAI(enrichedPrompt);
    replaceBubbleContent(pendingId, aiReply);
    chatHistory.push({ role: "model", text: aiReply, display: aiReply });
  } catch (err) {
    console.error("AI endpoint error:", err);
    const errMsg = "Connection issue reaching the live AI service. Please check your internet connection or verify your Gemini API key in the sidebar.";
    replaceBubbleContent(pendingId, errMsg);
  }
}

async function queryLiveAI(latestPrompt) {
  const userKey = (document.getElementById("customApiKey").value || "").trim();

  // Path 1: Direct Gemini API if user supplied a key
  if (userKey) {
    const model = (window.MARIA_CONFIG && window.MARIA_CONFIG.GEMINI_MODEL) || "gemini-2.5-flash";
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(userKey)}`;

    const contents = chatHistory.map((turn) => ({
      role: turn.role === "user" ? "user" : "model",
      parts: [{ text: turn.text }]
    }));

    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: STRICT_MEDICAL_INSTRUCTION }] },
        contents,
        generationConfig: { temperature: 0.35 }
      })
    });

    if (!response.ok) {
      throw new Error(`Gemini API HTTP ${response.status}`);
    }

    const json = await response.json();
    const reply = json?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!reply) throw new Error("No response text returned");
    return reply;
  }

  // Path 2: Live zero-config AI endpoint (works out of the box with no API key)
  const messagesPayload = [
    { role: "system", content: STRICT_MEDICAL_INSTRUCTION },
    ...chatHistory.map((turn) => ({
      role: turn.role === "user" ? "user" : "assistant",
      content: turn.text
    }))
  ];

  const response = await fetch("https://text.pollinations.ai/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      messages: messagesPayload,
      model: "openai",
      seed: 42
    })
  });

  if (!response.ok) {
    throw new Error(`Live AI HTTP ${response.status}`);
  }

  const textReply = await response.text();
  if (!textReply || !textReply.trim()) {
    throw new Error("Empty AI response");
  }
  return textReply.trim();
}

function appendBubble(sender, text) {
  const feed = document.getElementById("chatFeed");
  const id = "msg-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6);
  const isUser = sender === "user";

  const row = document.createElement("div");
  row.className = `msg-row ${isUser ? "user" : "ai"}`;
  row.id = id;

  row.innerHTML = `
    <div class="avatar ${isUser ? "user" : "ai"}">${isUser ? "U" : "M"}</div>
    <div class="msg-bubble">
      <div class="msg-meta">${isUser ? "Clinician / Patient" : "MARIA &bull; Clinical AI"}</div>
      <div class="msg-text">${renderMarkdown(text)}</div>
    </div>
  `;

  feed.appendChild(row);
  feed.scrollTop = feed.scrollHeight;
  return id;
}

function appendTypingBubble() {
  const feed = document.getElementById("chatFeed");
  const id = "typing-" + Date.now();
  const row = document.createElement("div");
  row.className = "msg-row ai";
  row.id = id;
  row.innerHTML = `
    <div class="avatar ai">M</div>
    <div class="msg-bubble">
      <div class="msg-meta">MARIA &bull; Analyzing</div>
      <div class="msg-text"><div class="typing-dots"><span></span><span></span><span></span></div></div>
    </div>
  `;
  feed.appendChild(row);
  feed.scrollTop = feed.scrollHeight;
  return id;
}

function replaceBubbleContent(id, text) {
  const row = document.getElementById(id);
  if (!row) return;
  const meta = row.querySelector(".msg-meta");
  const body = row.querySelector(".msg-text");
  if (meta) meta.innerHTML = "MARIA &bull; Clinical AI";
  if (body) body.innerHTML = renderMarkdown(text);
  const feed = document.getElementById("chatFeed");
  feed.scrollTop = feed.scrollHeight;
}

function renderMarkdown(raw) {
  const escaped = String(raw)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  const lines = escaped.split("
");
  let html = "";
  let inList = false;

  for (let line of lines) {
    line = line
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*(.+?)\*/g, "<em>$1</em>");

    if (/^###\s+(.+)/.test(line)) {
      if (inList) { html += "</ul>"; inList = false; }
      html += `<h4 style="margin:0.5rem 0 0.25rem;color:#34d399;">${line.replace(/^###\s+/, "")}</h4>`;
    } else if (/^##\s+(.+)/.test(line)) {
      if (inList) { html += "</ul>"; inList = false; }
      html += `<h3 style="margin:0.55rem 0 0.25rem;color:#34d399;">${line.replace(/^##\s+/, "")}</h3>`;
    } else if (/^[-*•]\s+(.+)/.test(line)) {
      if (!inList) { html += "<ul>"; inList = true; }
      html += `<li>${line.replace(/^[-*•]\s+/, "")}</li>`;
    } else {
      if (inList) { html += "</ul>"; inList = false; }
      if (line.trim() === "") {
        html += "<br>";
      } else {
        html += `<p style="margin-bottom:0.35rem;">${line}</p>`;
      }
    }
  }
  if (inList) html += "</ul>";
  return html;
}

function autoResize(el) {
  el.style.height = "auto";
  el.style.height = Math.min(el.scrollHeight, 160) + "px";
}

async function archiveSession() {
  if (chatHistory.length === 0) {
    showToast("No consultation conversation to archive yet.");
    return;
  }

  const record = {
    id: "session-" + Date.now(),
    patient_name: document.getElementById("patientName").value.trim() || "Unnamed Patient",
    patient_age: document.getElementById("patientAge").value.trim() || "N/A",
    patient_sex: document.getElementById("patientSex").value,
    vitals: document.getElementById("patientVitals").value.trim() || "N/A",
    history: chatHistory,
    archived_at: new Date().toISOString()
  };

  const archives = getArchives();
  archives.unshift(record);
  localStorage.setItem(ARCHIVE_STORAGE_KEY, JSON.stringify(archives));
  renderArchiveList();

  if (supabaseClient) {
    try {
      await supabaseClient.from("consultations").insert([{
        patient_name: record.patient_name,
        patient_age: record.patient_age,
        patient_sex: record.patient_sex,
        raw_transcript: JSON.stringify(record.history),
        icd_code: "MARIA-LIVE-SESSION"
      }]);
    } catch (e) {
      console.warn("Supabase sync warning:", e);
    }
  }

  showToast("Consultation archived successfully");
}

function getArchives() {
  try {
    return JSON.parse(localStorage.getItem(ARCHIVE_STORAGE_KEY)) || [];
  } catch {
    return [];
  }
}

function renderArchiveList() {
  const archives = getArchives();
  document.getElementById("archiveCount").textContent = archives.length;
  const listEl = document.getElementById("archiveList");

  if (archives.length === 0) {
    listEl.innerHTML = `<div class="muted-small">No archived consultations yet.</div>`;
    return;
  }

  listEl.innerHTML = archives.map((rec) => `
    <div class="archive-item" data-id="${rec.id}">
      <div class="archive-title">${escapeHtml(rec.patient_name)} (${escapeHtml(String(rec.patient_age))}y)</div>
      <div class="archive-meta">${new Date(rec.archived_at).toLocaleString()} &bull; ${rec.history.length} messages</div>
    </div>
  `).join("");

  listEl.querySelectorAll(".archive-item").forEach((el) => {
    el.addEventListener("click", () => {
      const rec = archives.find((item) => item.id === el.getAttribute("data-id"));
      if (!rec) return;
      chatHistory = [...rec.history];
      document.getElementById("patientName").value = rec.patient_name === "Unnamed Patient" ? "" : rec.patient_name;
      document.getElementById("patientAge").value = rec.patient_age === "N/A" ? "" : rec.patient_age;
      document.getElementById("patientSex").value = rec.patient_sex || "Female";

      const feed = document.getElementById("chatFeed");
      feed.innerHTML = "";
      chatHistory.forEach((turn) => {
        appendBubble(turn.role === "user" ? "user" : "ai", turn.display || turn.text);
      });
      document.getElementById("sidebar").classList.remove("open");
      showToast("Restored archived session");
    });
  });
}

function exportArchivesJson() {
  const blob = new Blob([JSON.stringify(getArchives(), null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `maria-records-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function showToast(msg) {
  const toast = document.getElementById("toast");
  toast.textContent = msg;
  toast.classList.remove("hidden");
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => toast.classList.add("hidden"), 3000);
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
