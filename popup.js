// ================================================================
// popup.js — MessageCraft AI v7.0
// The definitive version — resume scanning, perfect messages, WhatsApp
// API: Groq (gsk_ from console.groq.com — free, 14400/day)
// ================================================================

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

const GROQ_MODELS = [
  { value: "llama-3.3-70b-versatile", label: "⚡ Llama 3.3 70B — best quality (recommended)" },
  { value: "llama-3.1-8b-instant", label: "Llama 3.1 8B — fastest response" },
  { value: "mixtral-8x7b-32768", label: "Mixtral 8x7B — great reasoning" },
  { value: "gemma2-9b-it", label: "Gemma 2 9B — Google model" },
];
const DEFAULT_MODEL = "llama-3.3-70b-versatile";

// ── State ──
let activeTabId = null;
let selectedTone = "Professional";
let selectedPStyle = "Detailed & Structured";
let intResumeText = "";   // raw extracted text from uploaded resume
let refResumeText = "";
let _improved = "";
let _generated = "";

// ================================================================
// BOOT
// ================================================================
document.addEventListener("DOMContentLoaded", async () => {
  buildModelSelect();
  await loadSettings();
  applyTheme();
  initTabs();
  initDarkMode();
  initToneChips();
  initPStyleChips();
  initImprove();
  initPromptEnhancer();
  initGenerate();
  initReply();
  initInternship();
  initReferral();
  initSettings();
  initTestApi();
  initCharCounts();
  const key = await getSavedKey();
  if (!key) {
    qs('[data-tab="settings"]')?.click();
  } else {
    await prefillFromPage();
  }
});

function buildModelSelect() {
  const sel = g("model-select");
  if (!sel) return;
  sel.innerHTML = GROQ_MODELS.map(m =>
    `<option value="${esc(m.value)}">${esc(m.label)}</option>`
  ).join("");
}

async function loadSettings() {
  return new Promise(r => {
    chrome.storage.local.get(["groqKey", "groqModel", "darkMode"], d => {
      if (d.groqKey) g("api-key-input").value = d.groqKey;
      if (d.groqModel && GROQ_MODELS.find(m => m.value === d.groqModel))
        g("model-select").value = d.groqModel;
      if (d.darkMode) document.body.classList.add("dark");
      r();
    });
  });
}

async function getSavedKey() {
  return new Promise(r => chrome.storage.local.get("groqKey", d => r(d.groqKey?.trim() || "")));
}

function getLiveKey() { return g("api-key-input")?.value?.trim() || ""; }
function getLiveModel() { return g("model-select")?.value || DEFAULT_MODEL; }

// ================================================================
// PREFILL FROM PAGE — WhatsApp Web + all sites
// ================================================================
async function prefillFromPage() {
  // Phase 1: background store (context menu path)
  const bg = await new Promise(r => {
    chrome.runtime.sendMessage({ type: "GET_SELECTED_TEXT" }, resp => {
      r(chrome.runtime.lastError ? null : resp);
    });
  });
  if (bg?.text?.trim()) {
    fillAll(bg.text.trim());
    if (bg.tabId) activeTabId = bg.tabId;
    return;
  }
  // Phase 2: ask content script (has _storedText that survives focus loss)
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tabs[0]) return;
  activeTabId = tabs[0].id;
  chrome.tabs.sendMessage(tabs[0].id, { type: "GET_SELECTION" }, resp => {
    if (!chrome.runtime.lastError && resp?.text?.trim()) fillAll(resp.text.trim());
  });
}

function fillAll(text) {
  const ta = g("input-text");
  if (ta) { ta.value = text; updateCC("char-count", text.length); }
  const pa = g("prompt-input");
  if (pa) { pa.value = text; updateCC("prompt-char-count", text.length); }
  showBadge("autofill-badge");
  showBadge("prompt-autofill-badge");
}

function showBadge(id) {
  const el = g(id); if (!el) return;
  el.classList.remove("hidden"); el.classList.add("show");
  setTimeout(() => { el.classList.remove("show"); setTimeout(() => el.classList.add("hidden"), 300); }, 2800);
}

// ================================================================
// TABS
// ================================================================
function initTabs() {
  qsa(".nav-item[data-tab]").forEach(btn => {
    btn.addEventListener("click", () => {
      qsa(".nav-item").forEach(b => b.classList.remove("active"));
      qsa(".panel").forEach(p => p.classList.remove("active"));
      btn.classList.add("active");
      g("tab-" + btn.dataset.tab)?.classList.add("active");
    });
  });
}

// ================================================================
// DARK MODE
// ================================================================
function applyTheme() {
  const dark = document.body.classList.contains("dark");
  g("icon-moon")?.classList.toggle("hidden", dark);
  g("icon-sun")?.classList.toggle("hidden", !dark);
  const lbl = g("theme-label"); if (lbl) lbl.textContent = dark ? "Light" : "Dark";
}
function initDarkMode() {
  g("dark-mode-btn")?.addEventListener("click", () => {
    document.body.classList.toggle("dark");
    const dark = document.body.classList.contains("dark");
    chrome.storage.local.set({ darkMode: dark }); applyTheme();
    toast(dark ? "Dark mode on" : "Light mode on");
  });
}

// ================================================================
// TONE + PROMPT STYLE CHIPS
// ================================================================
function initToneChips() {
  qsa("#tone-grid .tone").forEach(chip => {
    chip.addEventListener("click", () => {
      qsa("#tone-grid .tone").forEach(c => c.classList.remove("active"));
      chip.classList.add("active"); selectedTone = chip.dataset.tone;
      const text = g("input-text")?.value.trim();
      if (text && _improved) runImprove(text);
    });
  });
}
function initPStyleChips() {
  qsa("[data-pstyle]").forEach(chip => {
    chip.addEventListener("click", () => {
      qsa("[data-pstyle]").forEach(c => c.classList.remove("active"));
      chip.classList.add("active"); selectedPStyle = chip.dataset.pstyle;
    });
  });
}

// ================================================================
// IMPROVE MESSAGE
// ================================================================
function initImprove() {
  const ta = g("input-text");

  // Fix paste detection — read value after paste settles
  ta.addEventListener("paste", () => setTimeout(() => updateCC("char-count", ta.value.length), 30));
  ta.addEventListener("input", e => updateCC("char-count", e.target.value.length));

  g("btn-improve").addEventListener("click", () => {
    const text = ta.value.trim();
    if (!text) return toast("Paste or type your message first.", "error");
    runImprove(text);
  });

  g("btn-clear").addEventListener("click", () => {
    ta.value = ""; updateCC("char-count", 0); hide("result-improve"); _improved = "";
  });

  g("btn-copy-improve").addEventListener("click", () => {
    if (!_improved) return;
    navigator.clipboard.writeText(_improved); toast("Copied ✓", "success");
  });

  g("btn-replace").addEventListener("click", () => { if (_improved) replaceOnPage(_improved); });

  g("btn-use-improve").addEventListener("click", () => {
    if (!_improved) return;
    ta.value = _improved; updateCC("char-count", _improved.length);
    hide("result-improve"); _improved = ""; toast("Loaded back into editor ✓", "success");
  });
}

async function runImprove(text) {
  // Detect message type for smarter rewriting
  const words = text.trim().split(/\s+/).length;
  const isCasual = /\b(hey|hi|ok|okay|yeah|yep|nope|lol|btw|tmr|gonna|wanna|u r|thx|thnx|pls|plz|bro|dude|ya|nah|asap|gonna|wanna|dunno|lemme|kinda|sorta|gonna|gotta)\b/i.test(text);
  const isShort = words < 12;

  const context = isShort && isCasual
    ? `This is a very short casual/chat message (${words} words). Expand it slightly so it's complete and clear, while keeping the same intent.`
    : isCasual
      ? `This is an informal/WhatsApp-style message. Elevate it to professional communication while preserving every detail of the original meaning.`
      : `This is already somewhat formal. Polish it for clarity, flow, and correctness.`;

  const prompt =
    `You are an expert communication coach. Your task is to rewrite the message below.\n\n` +
    `REQUIRED TONE: ${selectedTone}\n` +
    `MESSAGE TYPE: ${context}\n\n` +
    `STRICT RULES (follow every one):\n` +
    `1. Preserve the EXACT meaning and intent — do not change what the person is asking or saying\n` +
    `2. Fix all grammar, spelling, punctuation, and spacing\n` +
    `3. Make it sound ${selectedTone.toLowerCase()}, natural, and human — not robotic\n` +
    `4. Do NOT add new information not present in the original\n` +
    `5. Keep questions as questions, requests as requests, statements as statements\n` +
    `6. Length should be proportional to the original (short stays short, detailed stays detailed)\n` +
    `7. Return ONLY the rewritten message — no labels, no quotes around it, no explanation\n\n` +
    `ORIGINAL MESSAGE:\n${text}`;

  const result = await callAI(prompt, 600, "Improving message…");
  if (!result) return;

  // Strip any wrapping quotes or labels the model may add
  _improved = fixSpacing(result
    .replace(/^["'`]|["'`]$/g, "")
    .replace(/^(Improved:|Rewritten:|Result:|Here is|Here's)[:\s]*/i, "")
    .trim()
  );

  g("result-tone-label").textContent = selectedTone + " · improved";
  g("result-improve-text").textContent = _improved;
  show("result-improve");
  g("result-improve").scrollIntoView({ behavior: "smooth", block: "nearest" });
}

// ================================================================
// PROMPT ENHANCER
// ================================================================
function initPromptEnhancer() {
  g("btn-enhance-prompt").addEventListener("click", async () => {
    const raw = g("prompt-input").value.trim();
    if (!raw) return toast("Enter a rough prompt first.", "error");

    const prompt =
      `You are a prompt engineering expert. Transform the rough prompt below into a precise, effective AI prompt.\n\n` +
      `Style: ${selectedPStyle}\n\n` +
      `Rules:\n` +
      `- Add role/persona, context, constraints, and output format\n` +
      `- Make it specific — replace vague words with concrete instructions\n` +
      `- Return the enhanced prompt ONLY, then on a NEW LINE write: TIP: [one sentence of useful advice]\n\n` +
      `Rough prompt: ${raw}`;

    const r = await callAI(prompt, 400, "Enhancing prompt…");
    if (!r) return;

    const tipIdx = r.lastIndexOf("\nTIP:");
    const enhanced = fixSpacing(tipIdx !== -1 ? r.slice(0, tipIdx).trim() : r.trim());
    const tip = tipIdx !== -1 ? r.slice(tipIdx + 5).trim() : "";

    g("result-prompt-text").textContent = enhanced;
    const tipEl = g("prompt-tip-text");
    if (tipEl) { tipEl.textContent = tip ? "💡 " + tip : ""; tipEl.style.display = tip ? "" : "none"; }

    g("btn-copy-prompt").onclick = () => { navigator.clipboard.writeText(enhanced); toast("Copied ✓", "success"); };
    g("btn-use-prompt").onclick = () => {
      g("input-text").value = enhanced; updateCC("char-count", enhanced.length);
      qs('[data-tab="improve"]').click(); toast("Loaded into Improve ✓", "success");
    };
    show("result-prompt");
    g("result-prompt").scrollIntoView({ behavior: "smooth", block: "nearest" });
  });
}

// ================================================================
// GENERATE — LinkedIn + Follow-Up
// ================================================================
function initGenerate() {
  qsa(".seg").forEach(btn => {
    btn.addEventListener("click", () => {
      qsa(".seg").forEach(b => b.classList.remove("active"));
      qsa(".gen-form").forEach(f => f.classList.remove("active"));
      btn.classList.add("active");
      g("gen-" + btn.dataset.gen)?.classList.add("active");
      hide("result-generate");
    });
  });

  g("btn-linkedin").addEventListener("click", async () => {
    const name = g("li-name").value.trim();
    const role = g("li-role").value.trim();
    const co = g("li-company").value.trim();
    if (!name || !role || !co) return toast("Fill in all three fields.", "error");

    const r = await callAI(
      `Write a LinkedIn connection request to ${name} who is ${role} at ${co}.\n` +
      `Requirements:\n` +
      `- Maximum 280 characters\n` +
      `- Sound warm and genuine, not copy-paste generic\n` +
      `- Reference their specific role or company\n` +
      `- End with a clear reason for connecting\n` +
      `- Return the message text ONLY`,
      120, "Generating connection request…"
    );
    if (r) { _generated = fixSpacing(r); g("result-generate-text").textContent = _generated; show("result-generate"); }
  });

  g("btn-followup").addEventListener("click", async () => {
    const name = g("fu-name").value.trim();
    const ctx = g("fu-context").value.trim();
    const days = g("fu-days").value || "5";
    if (!name || !ctx) return toast("Fill in name and context.", "error");

    const r = await callAI(
      `Write a follow-up message to ${name} regarding: ${ctx}.\n` +
      `It has been ${days} days with no reply.\n` +
      `Requirements:\n` +
      `- 2-3 sentences only\n` +
      `- Friendly and polite, never pushy or passive-aggressive\n` +
      `- Remind them of the context briefly\n` +
      `- Return the message text ONLY`,
      150, "Generating follow-up…"
    );
    if (r) { _generated = fixSpacing(r); g("result-generate-text").textContent = _generated; show("result-generate"); }
  });

  g("btn-copy-generate").addEventListener("click", () => {
    if (!_generated) return; navigator.clipboard.writeText(_generated); toast("Copied ✓", "success");
  });
  g("btn-use-generate").addEventListener("click", () => {
    if (!_generated) return;
    g("input-text").value = _generated; updateCC("char-count", _generated.length);
    qs('[data-tab="improve"]').click(); toast("Loaded into Improve ✓", "success");
  });
}

// ================================================================
// REPLY SUGGESTIONS
// ================================================================
function initReply() {
  g("btn-reply").addEventListener("click", async () => {
    const msg = g("reply-input").value.trim();
    if (!msg) return toast("Paste a received message first.", "error");

    const r = await callAI(
      `Generate 3 distinct professional reply options for the message below.\n` +
      `Return ONLY a valid JSON array — no markdown fences, no explanation:\n` +
      `[{"label":"Formal","text":"..."},{"label":"Friendly","text":"..."},{"label":"Brief","text":"..."}]\n\n` +
      `Each reply should be complete and ready to send.\n\n` +
      `Message:\n${msg.slice(0, 600)}`,
      500, "Generating replies…"
    );
    if (!r) return;

    let opts;
    try {
      const cleaned = r.replace(/```json\n?|```\n?/g, "").trim();
      // Find the JSON array even if there's extra text around it
      const match = cleaned.match(/\[[\s\S]*\]/);
      opts = match ? JSON.parse(match[0]) : [{ label: "Reply", text: r }];
    } catch {
      opts = [{ label: "Reply", text: fixSpacing(r) }];
    }

    const wrap = g("reply-options"); wrap.innerHTML = "";
    opts.forEach((opt, i) => {
      const text = fixSpacing(opt.text);
      const d = document.createElement("div"); d.className = "reply-opt";
      d.innerHTML =
        `<div class="reply-opt-label">Option ${i + 1} · ${esc(opt.label)}</div>` +
        `<div class="reply-opt-text">${esc(text)}</div>` +
        `<div class="reply-hint">Click to copy &amp; load into editor</div>`;
      d.addEventListener("click", () => {
        navigator.clipboard.writeText(text);
        g("input-text").value = text; updateCC("char-count", text.length);
        toast(`Option ${i + 1} copied ✓`, "success");
      });
      wrap.appendChild(d);
    });
    show("result-reply");
  });
}

// ================================================================
// INTERNSHIP REQUEST — fully personalized from resume
// ================================================================
function initInternship() {
  wireUpload("int-resume", "int-upload-zone", "int-upload-label", "int-resume-status",
    txt => { intResumeText = txt; }
  );

  g("btn-internship").addEventListener("click", async () => {
    hide("result-internship"); hide("int-error-box");

    const name = g("int-name").value.trim();
    const role = g("int-role").value.trim();
    const company = g("int-company").value.trim();
    const edu = g("int-education").value.trim();
    const skills = g("int-skills").value.trim();
    const projects = g("int-projects").value.trim();

    if (!name) return showErr("int-error-box", "Please enter your full name.");
    if (!role) return showErr("int-error-box", "Please enter the role you are applying for.");
    if (!company) return showErr("int-error-box", "Please enter the target company name.");

    // Parse resume and merge with manual inputs
    const parsed = parseResume(intResumeText);

    // Merge manual fields with resume — manual fields override/add to resume
    const finalSkills = skills || parsed.skills;
    const finalEdu = edu || parsed.education;
    const finalProjects = projects || parsed.projects;
    const finalExp = parsed.experience;
    const finalSummary = parsed.summary;

    // Build rich candidate profile for AI
    const profile = buildProfile({
      name, edu: finalEdu, skills: finalSkills,
      projects: finalProjects, experience: finalExp,
      summary: finalSummary, resumeRaw: parsed.rawLines
    });

    const hasProfile = profile.trim().length > 10;

    const prompt =
      `You are a professional career coach helping ${name} write an internship request email.\n\n` +
      `TARGET:\n` +
      `Role: ${role} Internship\n` +
      `Company: ${company}\n\n` +
      (hasProfile ? `CANDIDATE PROFILE:\n${profile}\n\n` : "") +
      `WRITE A 3-PARAGRAPH EMAIL:\n\n` +
      `Paragraph 1 — Opening (2-3 sentences):\n` +
      `Express genuine interest in ${company} specifically. Mention the ${role} internship position. ` +
      `Say something specific about why ${company} is exciting — their product, mission, or impact.\n\n` +
      `Paragraph 2 — Why ${name} is the right fit (3-4 sentences):\n` +
      (hasProfile
        ? `Reference SPECIFIC items from the candidate profile above. Name actual skills, projects, or experiences. ` +
        `Connect them directly to what ${company} would value. Be concrete — avoid vague adjectives.`
        : `Highlight the key technical and soft skills that make ${name} a strong fit for ${role}.`) +
      `\n\nParagraph 3 — Call to action (1-2 sentences):\n` +
      `Express enthusiasm and politely request a conversation or consideration.\n\n` +
      `CRITICAL RULES:\n` +
      `- Write in FIRST PERSON as ${name}\n` +
      `- Sound genuinely human — NOT like a template\n` +
      `- NEVER use these phrases: "I am writing to express", "I am a passionate", "quick learner", "team player", "hard worker", "detail-oriented"\n` +
      `- 160-220 words total\n` +
      `- Return ONLY the email body text — no Subject line, no salutation, no sign-off`;

    const result = await callAI(prompt, 700, "Writing personalized internship email…");
    if (!result) {
      return showErr("int-error-box", "Generation failed. Make sure your Groq API key is saved in Settings.");
    }

    const fixed = cleanOutput(result);
    g("result-internship-text").textContent = fixed;
    show("result-internship");

    g("btn-copy-internship").onclick = () => { navigator.clipboard.writeText(fixed); toast("Copied ✓", "success"); };
    g("btn-use-internship").onclick = () => {
      g("input-text").value = fixed; updateCC("char-count", fixed.length);
      qs('[data-tab="improve"]').click(); toast("Loaded into Improve ✓", "success");
    };
    g("result-internship").scrollIntoView({ behavior: "smooth", block: "nearest" });
  });
}

// ================================================================
// REFERRAL REQUEST — fully personalized from resume + JD
// ================================================================
function initReferral() {
  wireUpload("ref-resume", "ref-upload-zone", "ref-upload-label", "ref-resume-status",
    txt => { refResumeText = txt; }
  );

  g("btn-referral").addEventListener("click", async () => {
    hide("result-referral"); hide("ref-error-box");

    const name = g("ref-name").value.trim();
    const curRole = g("ref-current-role").value.trim();
    const curCompany = g("ref-current-company").value.trim();
    const exp = g("ref-exp").value.trim();
    const skills = g("ref-skills").value.trim();
    const targetRole = g("ref-role").value.trim();
    const targetCo = g("ref-company").value.trim();
    const jobId = g("ref-jobid").value.trim();
    const contact = g("ref-contact").value.trim();
    const jd = g("ref-jd").value.trim();

    if (!name) return showErr("ref-error-box", "Please enter your full name.");
    if (!targetRole) return showErr("ref-error-box", "Please enter the role you are applying for.");
    if (!targetCo) return showErr("ref-error-box", "Please enter the target company.");

    // Parse resume and merge with manual inputs
    const parsed = parseResume(refResumeText);
    const finalSkills = skills || parsed.skills;
    const finalExp = exp || (parsed.experience ? `${parsed.experience}` : "");

    const myProfile = buildProfile({
      name,
      currentRole: curRole, currentCompany: curCompany,
      experience: exp || parsed.experience,
      skills: finalSkills,
      projects: parsed.projects,
      summary: parsed.summary,
      education: parsed.education,
      resumeRaw: parsed.rawLines
    });

    const hasProfile = myProfile.trim().length > 10;
    const hasJD = jd.length > 15;

    const prompt =
      `You are helping ${name} write a referral request message to send to a contact at ${targetCo}.\n\n` +
      `ROLE DETAILS:\n` +
      `Position: ${targetRole} at ${targetCo}\n` +
      (jobId ? `Job ID: ${jobId}\n` : "") +
      (hasJD ? `\nJOB REQUIREMENTS:\n${jd.slice(0, 700)}\n` : "") +
      (hasProfile ? `\nMY PROFILE:\n${myProfile}\n` : "") +
      `\nWRITE A SHORT REFERRAL REQUEST MESSAGE (max 200 words, 3 paragraphs):\n\n` +
      `Paragraph 1 — Introduction (2 sentences):\n` +
      (contact ? `Address ${contact} directly. ` : "") +
      `Introduce ${name}` +
      (curRole && curCompany ? ` as ${curRole} at ${curCompany}` : curRole ? ` as ${curRole}` : "") +
      `. State they are applying for ${targetRole} at ${targetCo}` +
      (jobId ? ` (Job ID: ${jobId})` : "") + `.\n\n` +
      `Paragraph 2 — Why I'm a strong fit (3 sentences):\n` +
      (hasProfile && hasJD
        ? `Explicitly match ${name}'s specific skills and experience from the profile to the job requirements listed. Name 2-3 concrete matches. No vague claims.`
        : hasProfile
          ? `Highlight 2-3 specific skills or achievements from the profile that make ${name} an excellent fit for ${targetRole}.`
          : `Explain why ${name} would excel at ${targetRole} at ${targetCo}.`) +
      `\n\nParagraph 3 — The ask (2 sentences):\n` +
      `Politely ask for a referral` + (jobId ? ` for Job ID ${jobId}` : "") +
      `. Express genuine appreciation for their time.\n\n` +
      `RULES:\n` +
      `- First person, writing as ${name}\n` +
      `- Under 200 words total — referral messages must be concise and easy to forward\n` +
      `- Warm and professional — not stiff or overly formal\n` +
      `- Never use: "I am writing to", "hope this finds you well", "please find attached"\n` +
      `- Return ONLY the message text`;

    const result = await callAI(prompt, 700, "Writing personalized referral message…");
    if (!result) {
      return showErr("ref-error-box", "Generation failed. Make sure your Groq API key is saved in Settings.");
    }

    const fixed = cleanOutput(result);
    g("result-referral-text").textContent = fixed;
    show("result-referral");

    g("btn-copy-referral").onclick = () => { navigator.clipboard.writeText(fixed); toast("Copied ✓", "success"); };
    g("btn-use-referral").onclick = () => {
      g("input-text").value = fixed; updateCC("char-count", fixed.length);
      qs('[data-tab="improve"]').click(); toast("Loaded into Improve ✓", "success");
    };
    g("result-referral").scrollIntoView({ behavior: "smooth", block: "nearest" });
  });
}

// ================================================================
// RESUME PARSING — the most important function
// Handles: TXT (direct), PDF (two extraction methods)
// Returns structured object with named sections
// ================================================================
function parseResume(rawText) {
  const empty = { skills: "", education: "", experience: "", projects: "", summary: "", rawLines: "" };
  if (!rawText || rawText.trim().length < 15) return empty;

  // Clean the text
  const lines = rawText
    .replace(/\r\n/g, "\n").replace(/\r/g, "\n")
    .replace(/\t/g, "  ")
    .split("\n")
    .map(l => l.trim())
    .filter(l => l.length >= 2 && /[a-zA-Z]/.test(l));

  if (lines.length < 3) {
    return { ...empty, rawLines: rawText.trim().slice(0, 1500) };
  }

  // Section keywords
  const S = {
    summary: /^(summary|profile|objective|about|career objective|professional summary)/i,
    education: /^(education|academic|qualification|b\.?tech|m\.?tech|bachelor|master|university|college|school|degree)/i,
    skills: /^(skill|technical|technolog|tool|stack|language|framework|competenc|proficien)/i,
    experience: /^(experience|work|employment|career|professional background)/i,
    internship: /^(internship|intern|training)/i,
    projects: /^(project|portfolio|built|developed|created)/i,
    achievements: /^(achievement|award|certif|honor|accomplishment|publication)/i,
  };

  const sections = {};
  let cur = "top";
  sections.top = [];

  for (const line of lines) {
    let matched = false;
    if (line.length < 55) { // section headers are short
      for (const [key, re] of Object.entries(S)) {
        if (re.test(line)) {
          cur = key;
          if (!sections[cur]) sections[cur] = [];
          matched = true;
          break;
        }
      }
    }
    if (!matched) {
      if (!sections[cur]) sections[cur] = [];
      sections[cur].push(line);
    }
  }

  // Skill extraction via keyword scan (catches skills not under a Skills header)
  const SKILLS_RE = /\b(python|java(?:script)?|typescript|react(?:\.js)?|angular|vue|next\.js|node(?:\.js)?|express|django|flask|fastapi|spring|sql|mysql|postgresql|mongodb|redis|aws|azure|gcp|docker|kubernetes|git|c\+\+|c#|\.net|ruby|golang|rust|swift|kotlin|flutter|tensorflow|pytorch|scikit|pandas|numpy|machine learning|deep learning|nlp|data science|rest api|graphql|html|css|sass|figma|jira|tableau|power bi|excel|linux|bash|r\b)/gi;
  const allText = lines.join(" ");
  const detected = [...new Set((allText.match(SKILLS_RE) || []).map(s => s.toLowerCase()))];

  // Build clean sections
  const get = (key, max) => (sections[key] || []).slice(0, max).join("\n").trim();

  const skillsSection = detected.length >= 3
    ? detected.slice(0, 25).join(", ")
    : get("skills", 10);

  const expSection = [get("experience", 8), get("internship", 5)].filter(Boolean).join("\n").trim();

  return {
    summary: get("top", 4) || get("summary", 3),
    education: get("education", 5),
    skills: skillsSection,
    experience: expSection,
    projects: get("projects", 6),
    achievements: get("achievements", 4),
    rawLines: lines.slice(0, 40).join("\n").slice(0, 1500),
  };
}

// ── Build AI-readable profile string from parsed resume + manual fields ──
function buildProfile(data) {
  const parts = [];

  if (data.summary) parts.push(`Summary: ${data.summary.split("\n").slice(0, 2).join(" ")}`);
  if (data.education) parts.push(`Education: ${data.education.split("\n").slice(0, 3).join(" | ")}`);
  if (data.currentRole && data.currentCompany) parts.push(`Currently: ${data.currentRole} at ${data.currentCompany}`);
  else if (data.currentRole) parts.push(`Current role: ${data.currentRole}`);
  else if (data.currentCompany) parts.push(`Current company: ${data.currentCompany}`);
  if (data.experience) parts.push(`Experience: ${data.experience.split("\n").slice(0, 3).join(" | ")}`);
  if (data.skills) parts.push(`Skills: ${data.skills}`);
  if (data.projects) parts.push(`Projects: ${data.projects.split("\n").slice(0, 4).join(" | ")}`);
  if (data.achievements) parts.push(`Achievements: ${data.achievements.split("\n").slice(0, 2).join(" | ")}`);

  // If very little was extracted from resume but raw text exists, include it
  if (parts.length <= 1 && data.resumeRaw && data.resumeRaw.length > 100) {
    parts.push(`Resume content:\n${data.resumeRaw.slice(0, 1200)}`);
  }

  return parts.join("\n");
}

// ================================================================
// FILE UPLOAD — PDF + TXT with best-effort text extraction
// ================================================================
function wireUpload(inputId, zoneId, labelId, statusId, onDone) {
  g(inputId).addEventListener("change", function () {
    const file = this.files[0]; if (!file) return;
    const zone = g(zoneId);
    const label = g(labelId);
    const status = g(statusId);

    const finish = (text, chars) => {
      onDone(text);
      zone.classList.add("has-file");
      label.textContent = "✓ " + file.name;

      // Show extracted text stats
      if (status) {
        status.textContent = chars > 200
          ? `✓ ${chars} characters extracted`
          : chars > 0
            ? `⚠ Only ${chars} chars — also fill Skills field manually`
            : "⚠ No text found — fill Skills and Projects manually";
        status.style.color = chars > 200 ? "var(--grn)" : "var(--red)";
      }

      // Show preview of what AI will actually see
      const previewId = inputId.replace("-resume", "-resume-preview");
      const preview = g(previewId);
      if (preview) {
        const parsed = parseResume(text);
        const profile = buildProfile(parsed);
        if (profile.length > 20) {
          preview.textContent = "✓ AI will use:\n" + profile.slice(0, 500) + (profile.length > 500 ? "…" : "");
          preview.classList.remove("hidden");
        } else {
          preview.textContent = "⚠ Little content extracted. Fill Skills and Projects fields above.";
          preview.classList.remove("hidden");
        }
      }

      toast(`Resume loaded — ${chars} chars extracted ✓`, chars > 100 ? "success" : "");
    };

    // TXT — read directly
    if (file.name.endsWith(".txt") || file.type === "text/plain") {
      const rd = new FileReader();
      rd.onload = e => finish(e.target.result, e.target.result.trim().length);
      rd.onerror = () => toast("Could not read file.", "error");
      rd.readAsText(file);
      return;
    }

    // PDF — extract clean text only (no binary garbage)
    if (file.name.endsWith(".pdf") || file.type === "application/pdf") {
      const rd = new FileReader();
      rd.onload = e => {
        try {
          const bytes = new Uint8Array(e.target.result);

          // Convert bytes to string using only pure ASCII (32-126)
          // This avoids the latin1 decoder which reads binary metadata
          // as accented characters (ïéïïïï problem)
          let raw = "";
          for (let i = 0; i < bytes.length; i++) {
            const c = bytes[i];
            if (c >= 32 && c <= 126) raw += String.fromCharCode(c);
            else if (c === 10 || c === 13) raw += "\n";
            // Skip ALL non-ASCII bytes — they are binary PDF metadata, not text
          }

          // Extract text from PDF parenthesized string objects
          // PDF format: (Hello World) Tj  or  [(Hello)(World)] TJ
          // These are the ONLY reliable text containers in a PDF binary stream
          const words = [];
          const parenRe = /\(([^)]{1,200})\)/g;
          let m;
          while ((m = parenRe.exec(raw)) !== null) {
            const t = m[1]
              .replace(/\\n/g, " ")
              .replace(/\\r/g, " ")
              .replace(/\\t/g, " ")
              .replace(/\\\d{3}/g, "")  // octal escapes like \055
              .replace(/\\./g, "")       // other escapes
              .trim();
            // Only keep tokens that are real words (letters + common punctuation)
            // Reject: pure numbers, single chars, PDF operators, font names
            if (
              t.length >= 2 &&
              /[a-zA-Z]{2,}/.test(t) &&
              !/^(Helvetica|Arial|Times|Courier|Symbol|ZapfDingbats|BCDEFG|obj|endobj)/.test(t) &&
              !/^[\d.\-+eE]+$/.test(t)   // pure numbers
            ) {
              words.push(t);
            }
          }

          // Also scan for lines of plain readable text (some PDFs use this)
          const plainLines = raw
            .split("\n")
            .map(l => l.trim())
            .filter(l =>
              l.length >= 3 &&
              /^[a-zA-Z0-9 @.,;:()+\-\/&%#!?'"\.]*$/.test(l) && // ONLY safe ASCII
              /[a-zA-Z]{3,}/.test(l) &&   // must have real words
              !/^(obj|endobj|stream|endstream|xref|trailer|startxref|BT|ET|Tf|Td|Tm|TJ|Tj|re|cm|Do|gs|cs|CS|scn|SCN|f|F|S|s|W|n|q|Q|RG|rg|K|k|J|j|d|i|M|w)$/.test(l)
            );

          // Pick best source
          let extracted = "";
          if (words.length > 10) {
            // Paren extraction — best quality
            extracted = words.join(" ").replace(/\s{3,}/g, "  ").trim();
          } else if (plainLines.length > 5) {
            // Plain ASCII lines
            extracted = plainLines.join("\n").trim();
          }

          // Final validation — if extracted text has too many non-letter chars,
          // it's still garbage. Reject it.
          const letterRatio = (extracted.match(/[a-zA-Z]/g) || []).length / Math.max(extracted.length, 1);
          if (letterRatio < 0.4 || extracted.length < 50) {
            finish(
              "PDF text could not be extracted cleanly.\n\n" +
              "To get personalized messages:\n" +
              "Option 1: Open PDF → Select All (Ctrl+A) → Copy → Paste into a .txt file → Upload that\n" +
              "Option 2: Fill the Skills and Projects/Experience fields manually below",
              0
            );
          } else {
            finish(extracted, extracted.length);
          }

        } catch (err) {
          console.error("[MC] PDF error:", err);
          toast("PDF error. Save your resume as .txt and upload that instead.", "error");
          onDone("");
        }
      };
      rd.onerror = () => toast("Could not read file.", "error");
      rd.readAsArrayBuffer(file);
      return;
    }

    toast("Please upload a .txt or .pdf file.", "error");
  });
}

// ================================================================
// SETTINGS
// ================================================================
function initSettings() {
  g("btn-toggle-key").addEventListener("click", () => {
    const i = g("api-key-input"); i.type = i.type === "password" ? "text" : "password";
  });

  g("btn-save-key").addEventListener("click", () => {
    const key = g("api-key-input").value.trim();
    if (!key) return toast("Paste your Groq API key first.", "error");
    if (!key.startsWith("gsk_")) return toast("Groq keys start with gsk_ — double-check the key.", "error");
    chrome.storage.local.set({ groqKey: key }, () => {
      show("save-status"); setTimeout(() => hide("save-status"), 2500);
      toast("Key saved ✓", "success");
      setTimeout(() => { qs('[data-tab="improve"]')?.click(); prefillFromPage(); }, 600);
    });
  });

  g("btn-save-model").addEventListener("click", () => {
    chrome.storage.local.set({ groqModel: g("model-select").value }, () => toast("Model saved ✓", "success"));
  });
}

// ================================================================
// API TEST
// ================================================================
function initTestApi() {
  const btn = g("btn-test-api"); if (!btn) return;

  btn.addEventListener("click", async () => {
    const key = getLiveKey();
    const out = g("test-result");
    out.style.display = "block"; out.style.color = "var(--tx2)"; out.style.background = "var(--sur2)";

    if (!key) {
      out.textContent = "❌ No key.\nPaste your gsk_... key above and click Save Key first.";
      out.style.color = "var(--red)"; return;
    }
    if (!key.startsWith("gsk_")) {
      out.textContent =
        "⚠️ This is not a Groq key (Groq keys start with gsk_).\n\n" +
        "If you have an OpenRouter key — those don't work here.\n" +
        "Get a FREE Groq key at: console.groq.com/keys\n(Sign in → Create API Key → Copy)";
      out.style.color = "var(--red)"; return;
    }

    btn.textContent = "Testing…"; btn.disabled = true;
    out.textContent = "Connecting to Groq…\n\n";

    let anyOk = false;
    for (const m of GROQ_MODELS) {
      try {
        const res = await fetch(GROQ_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json", "Authorization": "Bearer " + key },
          body: JSON.stringify({ model: m.value, messages: [{ role: "user", content: "Say OK" }], max_tokens: 5 }),
        });
        const data = await res.json();
        const got = data?.choices?.[0]?.message?.content?.trim();
        if (res.ok && !data.error && got) {
          out.textContent += `✅ ${m.value}\n`; anyOk = true;
        } else {
          out.textContent += `❌ ${m.value} — ${data?.error?.message || "HTTP " + res.status}\n`;
        }
      } catch (e) {
        out.textContent += `❌ ${m.value} — ${e.message}\n`;
      }
    }

    if (anyOk) {
      out.textContent += "\n✅ All set! Start generating messages.";
      out.style.color = "var(--grn)";
    } else {
      const t = out.textContent.toLowerCase();
      out.textContent += "\n\n❌ Action needed:\n";
      if (t.includes("401") || t.includes("invalid") || t.includes("unauthorized")) {
        out.textContent += "• API key is invalid or expired\n• Get a new one at console.groq.com/keys";
      } else if (t.includes("429") || t.includes("rate")) {
        out.textContent += "• Rate limited (30 req/min)\n• Wait 60 seconds and try again";
      } else {
        out.textContent += "• Check your internet connection";
      }
      out.style.color = "var(--red)";
    }
    btn.textContent = "Test API Key"; btn.disabled = false;
  });
}

// ================================================================
// CHAR COUNTS
// ================================================================
function initCharCounts() {
  const ta = g("input-text");
  if (ta) {
    ta.addEventListener("input", e => updateCC("char-count", e.target.value.length));
    ta.addEventListener("paste", () => setTimeout(() => updateCC("char-count", ta.value.length), 30));
  }
  const pa = g("prompt-input");
  if (pa) pa.addEventListener("input", e => updateCC("prompt-char-count", e.target.value.length));
}
function updateCC(id, n) {
  const el = g(id); if (el) el.textContent = n + " chars";
}

// ================================================================
// REPLACE ON PAGE
// ================================================================
async function replaceOnPage(text) {
  if (!activeTabId) {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    activeTabId = tabs[0]?.id;
  }
  if (!activeTabId) return toast("Could not find active tab.", "error");
  chrome.runtime.sendMessage({ type: "REPLACE_TEXT", newText: text, tabId: activeTabId }, resp => {
    if (resp?.success) { toast("Replaced on page ✓", "success"); return; }
    chrome.tabs.sendMessage(activeTabId, { type: "REPLACE_SELECTION", newText: text }, () =>
      toast("Replaced on page ✓", "success")
    );
  });
}

// ================================================================
// CORE AI CALL — tries all Groq models with graceful fallback
// ================================================================
async function callAI(prompt, maxTokens, label) {
  const key = getLiveKey();
  if (!key) {
    toast("No API key — open Settings and save your Groq key.", "error");
    qs('[data-tab="settings"]')?.click();
    return null;
  }
  if (!key.startsWith("gsk_")) {
    toast("Use a Groq key (starts with gsk_). OpenRouter keys don't work here.", "error");
    qs('[data-tab="settings"]')?.click();
    return null;
  }

  const preferred = getLiveModel();
  const order = [preferred, ...GROQ_MODELS.map(m => m.value).filter(v => v !== preferred)];

  setLoadingLabel(label || "Generating…");
  showLoading(true);

  let lastErr = "";

  for (let i = 0; i < order.length; i++) {
    const model = order[i];
    if (i > 0) setLoadingLabel("Trying " + model.split("-").slice(0, 3).join("-") + "…");

    let res, data;
    try {
      res = await fetch(GROQ_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": "Bearer " + key },
        body: JSON.stringify({
          model,
          messages: [{ role: "user", content: prompt }],
          max_tokens: maxTokens,
          temperature: 0.72,
        }),
      });
      data = await res.json();
    } catch (e) {
      lastErr = "Network: " + e.message;
      console.warn("[MC] network error:", e.message);
      continue;
    }

    console.log("[MC]", model, res.status, JSON.stringify(data).slice(0, 180));

    if (res.status === 401 || res.status === 403) {
      showLoading(false);
      toast("Invalid Groq key — re-save it in Settings.", "error");
      qs('[data-tab="settings"]')?.click();
      return null;
    }

    if (!res.ok || data?.error) {
      lastErr = data?.error?.message || "HTTP " + res.status;
      console.warn("[MC]", model, "failed:", lastErr);
      continue;
    }

    const text = data?.choices?.[0]?.message?.content?.trim();
    if (!text) { lastErr = "empty response"; continue; }

    showLoading(false);
    if (i > 0) toast("Generated with " + model + " ✓", "success");
    return text;
  }

  showLoading(false);
  const lower = lastErr.toLowerCase();
  if (lower.includes("rate") || lower.includes("429"))
    toast("Rate limited — wait 60 seconds and try again.", "error");
  else if (lower.includes("network") || lower.includes("fetch"))
    toast("Network error — check your internet connection.", "error");
  else
    toast("Error: " + lastErr, "error");
  return null;
}

// ================================================================
// UTILITIES
// ================================================================

// Clean AI output — strip common prefixes/labels the model adds
function cleanOutput(text) {
  return fixSpacing(
    text
      .replace(/^(Subject:.*\n+)/i, "")
      .replace(/^(Dear\s+[^,\n]+,?\n+)/i, "")
      .replace(/^(Hi\s+[^,\n]+,?\n+)/i, "")
      .replace(/^["'`]|["'`]$/g, "")
      .replace(/^(Here is|Here's|Below is|Below's)[^:]*:\s*/i, "")
      .trim()
  );
}

function fixSpacing(text) {
  return text
    .replace(/([.!?;:])([A-Za-z])/g, "$1 $2")
    .replace(/,([^\s\d])/g, ", $1")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[ \t]{2,}/g, " ")
    .split("\n").map(l => l.trim()).join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function showLoading(on) {
  g("loading-overlay")?.classList.toggle("hidden", !on);
  const bar = g("progress-bar"); if (!bar) return;
  if (on) { bar.style.display = "block"; bar.style.width = "0%"; setTimeout(() => { bar.style.width = "70%"; }, 30); }
  else { bar.style.width = "100%"; setTimeout(() => { bar.style.display = "none"; bar.style.width = "0%"; }, 300); }
}
function setLoadingLabel(txt) {
  const el = g("loading-overlay")?.querySelector(".spinner-txt"); if (el) el.textContent = txt;
}

let _tt;
function toast(msg, type) {
  const el = g("toast"); if (!el) return;
  el.textContent = msg; el.className = "toast" + (type ? " " + type : "");
  clearTimeout(_tt); _tt = setTimeout(() => el.classList.add("hidden"), 5000);
}

function showErr(boxId, msg) {
  const el = g(boxId); if (!el) { toast(msg, "error"); return; }
  el.textContent = "⚠ " + msg; el.style.display = "block";
  el.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function show(id) { g(id)?.classList.remove("hidden"); }
function hide(id) { g(id)?.classList.add("hidden"); }
function showInlineError(id, msg) { showErr(id, msg); }

const g = id => document.getElementById(id);
const qs = sel => document.querySelector(sel);
const qsa = sel => document.querySelectorAll(sel);
const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");