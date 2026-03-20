# MessageCraft AI — Chrome Extension

AI-powered writing assistant for LinkedIn, WhatsApp Web, Gmail, and any webpage.  
Powered by **Groq** (free, fast, 14,400 requests/day — no credit card needed).

---

## ✨ Features

| Tab | What it does |
|-----|-------------|
| **Improve** | Paste or highlight any message → get a polished version in 8 tones |
| **Generate** | LinkedIn connection requests & follow-up messages from scratch |
| **Reply** | Paste a received message → get 3 ready-to-send reply options |
| **Internship** | Personalized internship outreach email from your resume + inputs |
| **Referral** | Targeted referral request matching your skills to the job description |
| **Prompt Enhancer** | Turn a rough prompt into a precise, effective AI instruction |

---

## 🚀 One-Time Setup (2 minutes)

### Step 1 — Get a free Groq API key
1. Go to **[console.groq.com/keys](https://console.groq.com/keys)**
2. Sign in with Google (free, no credit card)
3. Click **Create API Key** → copy the key (starts with `gsk_`)

### Step 2 — Install the extension
1. Download and unzip `ai-message-assistant.zip`
2. Open Chrome → go to `chrome://extensions`
3. Enable **Developer Mode** (toggle top-right)
4. Click **Load unpacked** → select the `ai-message-assistant` folder
5. The MessageCraft AI icon appears in your toolbar

### Step 3 — Add your key
1. Click the extension icon → **Settings tab**
2. Paste your `gsk_...` key → click **Save Key**
3. Click **Test Connection** — all 4 models should show ✅

---

## 📖 How to Use Each Feature

### Improve Message
Two ways to use it:

**Method A — Highlight on page:**
1. Go to any webpage (WhatsApp Web, LinkedIn, Gmail, etc.)
2. Highlight the text you want to improve
3. Open the extension — the text auto-fills
4. Select a tone → click **Improve Message**

**Method B — Paste directly:**
1. Open the extension → Improve tab
2. Paste or type your message
3. Select a tone → click **Improve Message**
4. Copy the result or use **Replace on page**

> **WhatsApp Web tip:** Select text in a chat message, then immediately open the extension. The selection is captured and stored before you open the popup.

---

### Internship Request
1. Fill in: **Name**, **Role**, **Company**
2. Optionally add: **Education**, **Skills**, **Projects**
3. Upload your **resume** (PDF or TXT) — strongly recommended for personalization
4. Click **Generate Internship Request**

**Resume upload tips:**
- `.txt` format gives the best extraction results
- To convert PDF→TXT: open your resume PDF → File → Save as Text, or copy-paste content into a .txt file
- After uploading, check the **AI will see from resume:** preview to verify content was extracted
- If the preview shows little content, fill the Skills and Projects fields manually

---

### Referral Request
1. Fill **About You**: name, current role, company, years of experience, skills
2. Fill **Target Role**: role, company, Job ID (if you have it)
3. Paste the **Job Description** (key requirements work fine, doesn't need to be full JD)
4. Optionally upload your **resume**
5. Click **Generate Referral Request**

The AI will explicitly match your skills/experience to the JD requirements and keep the message under 180 words (referral messages should be short and easy to forward).

---

### Reply Suggestions
1. Paste the message you received
2. Click **Generate 3 Replies**
3. Click any option to copy it instantly
4. The selected reply also loads into the Improve tab if you want to refine it further

---

### Prompt Enhancer
1. Paste a rough prompt (e.g. "write cold email for job")
2. Select a style (Detailed, Concise, Creative, Technical, Step-by-step)
3. Click **Enhance Prompt** → get a precise, well-structured version
4. Use it with ChatGPT, Claude, Gemini, or any AI tool

---

## 🔑 API Details

**Provider:** Groq (not OpenRouter — OpenRouter free tier has reliability issues)

**Free tier limits:**
- 14,400 requests per day (resets midnight UTC = 5:30 AM IST)
- 30 requests per minute
- No credit card required

**Models available (all free):**
| Model | Speed | Best for |
|-------|-------|---------|
| Llama 3.3 70B Versatile | Fast | Best quality — recommended default |
| Llama 3.1 8B Instant | Fastest | Quick rewrites, short messages |
| Mixtral 8x7B | Fast | Reasoning-heavy tasks |
| Gemma 2 9B | Fast | General purpose |

The extension automatically tries all 4 models if one fails.

---

## 🔧 Troubleshooting

### "Invalid Groq key" error
- Make sure your key starts with `gsk_`
- Re-copy from [console.groq.com/keys](https://console.groq.com/keys) and save again
- Keys from OpenRouter (`sk-or-v1-...`) will not work here

### "Rate limited — wait 60 seconds"
- You've hit the 30 req/min limit
- Wait 60 seconds and try again
- Or switch to Llama 3.1 8B (fastest, least likely to rate-limit)

### WhatsApp Web text not auto-filling
- Select text in the WhatsApp chat
- **Immediately** open the extension (within ~2 seconds)
- If still not working: copy the text manually and paste it into the Improve tab
- The extension captures your selection when you highlight — opening the popup clears browser focus

### Resume not personalizing the message
1. After uploading, check the **"AI will see from resume:"** preview box
2. If it shows `(PDF text minimal...)` — the PDF is likely scanned/image-based
3. **Fix:** Open your PDF → Select All → Copy → Paste into a `.txt` file → upload that
4. Alternatively, fill the **Skills** and **Projects** fields manually — these work just as well
5. The more specific your manual inputs, the more personalized the output

### "All models failed" / generation not working
1. Go to **Settings → Test Connection**
2. If all show ❌ with "invalid key": re-save your Groq key
3. If all show ❌ with "rate limit": wait 60 seconds
4. If shows "Network error": check your internet / VPN settings

---

## 🗂 File Structure

```
ai-message-assistant/
├── manifest.json      — Chrome Extension MV3 config
├── background.js      — Service worker: context menu, message routing
├── content.js         — Injected into webpages: selection capture, text replacement
├── popup.html         — Extension popup UI
├── popup.js           — All AI logic, prompts, resume parsing
├── style.css          — Light + dark theme styles
├── icons/             — Extension icons (16, 48, 128px)
└── README.md          — This file
```

---

## 📝 Version History

| Version | Changes |
|---------|---------|
| v6.2 | Fixed WhatsApp text selection (persistent store survives focus loss); improved PDF extraction with parenthesized-string method; fixed resume personalization for internship & referral |
| v6.1 | Added inline error boxes; reduced max_tokens for faster generation |
| v6.0 | Switched from OpenRouter to Groq; improved all prompts; added internship/referral debug logging |
| v5.x | OpenRouter integration, multi-model fallback |
| v4.x | Dark mode, prompt enhancer, auto-fill from page |

---

## 💡 Tips for Best Results

- **Internship/Referral:** The more details you provide, the better. Skills + Projects + Resume together give the best personalization.
- **Improve Message:** Works great with WhatsApp messages, informal emails, and draft LinkedIn posts.
- **Tone chips:** Try "Concise" for short sharp messages, "Persuasive" for cold outreach, "Formal" for official requests.
- **Use the "Load into Improve" button** on any generated message to further refine it with tone chips.