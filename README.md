# ⚡ CodePilot AI — Intelligent Agentic Code Review

> An AI-powered developer co-pilot that detects bugs, security vulnerabilities, and code smells — with real code execution, automated tests, and an n8n-orchestrated agentic pipeline.

---

## 🏗 Architecture

```
╔══════════════════════════════════════════════════════════╗
║              CodePilot AI — System Architecture          ║
╠══════════════════════════════════════════════════════════╣
║                                                          ║
║  Browser (Vanilla JS + HTML + CSS)                       ║
║       │                                                  ║
║       ▼                                                  ║
║  Flask Backend (Python)  ←────── .env (GROQ_API_KEY)     ║
║       │                                                  ║
║       ├──── /analyze    ──→  Groq API (direct 2-step)    ║
║       │                                                  ║
║       ├──── /analyze-n8n ──→  n8n Webhook                ║
║       │                          │                       ║
║       │                     ┌────┴──────────────────┐    ║
║       │                     │  n8n Agentic Pipeline  │   ║
║       │                     │  1. Webhook Trigger    │   ║
║       │                     │  2. Groq AI Analysis   │   ║
║       │                     │  3. Judge0 Execution   │   ║
║       │                     │  4. Merge Results      │   ║
║       │                     │  5. Return to Flask    │   ║
║       │                     └────────────────────────┘   ║
║       │                                                  ║
║       └──── /execute    ──→  Judge0 API (code runner)    ║
║                                                          ║
╚══════════════════════════════════════════════════════════╝
```

---

## 🚀 Features

| Feature | Description |
|---------|-------------|
| 🤖 **Agentic AI Pipeline** | 2-step Groq analysis: understand intent → detect & fix issues |
| ⚡ **n8n Orchestration** | Toggle agentic mode to route through n8n workflow engine |
| ▶️ **Real Code Execution** | Runs code via Judge0 API — direct native Cloud Execution |
| 🔒 **Security Analysis** | Detects SQL injection, XSS, hardcoded secrets, command injection |
| 🐛 **Bug Detection** | Identifies logic errors, null refs, resource leaks with line numbers |
| 💡 **Fix Suggestions** | Produces copy-paste-ready fix snippets for every issue |
| 📊 **Visual Diff** | Side-by-side before/after code diff using jsdiff |
| ✨ **Apply All Fixes** | One-click patch — rewrites editor with fully corrected code |
| 🎓 **Explain Fix** | AI mentor explains each bug in simple, beginner-friendly terms |
| 🧪 **Test Generator** | Auto-generates unit tests for the fixed code |
| 📤 **Export Report** | Download a full Markdown analysis report |
| 🕐 **Analysis History** | Last 3 analyses persisted in localStorage |
| 🌐 **Syntax Highlighting** | Prism.js syntax highlighting for 6+ languages |

---

## 🛠 Tech Stack

| Layer | Technology |
|-------|-----------|
| **Backend** | Python 3, Flask, Flask-CORS |
| **AI** | Groq API (`llama-3.3-70b-versatile`) |
| **Agentic Orchestration** | n8n (self-hosted, local) |
| **Code Execution** | Judge0 API (native cloud compute) |
| **Frontend** | Vanilla JS, HTML5, CSS3 |
| **Syntax Highlighting** | Prism.js |
| **Diff Visualization** | jsdiff |

---

## ⚙️ Setup

### 1. Clone & Install

```bash
git clone <repo-url>
cd codepilot-ai
python -m venv venv
venv\Scripts\activate     # Windows
pip install -r requirements.txt
```

### 2. Configure Environment

```bash
cp .env.example .env
```

Edit `.env`:
```
GROQ_API_KEY=your_groq_api_key_here
N8N_WEBHOOK_URL=http://localhost:5678/webhook/codepilot-analyze
```

Get a free Groq API key at: https://console.groq.com

### 3. Start Flask

```bash
python app.py
```

App runs at **http://localhost:5001**

---

## ⚡ n8n Agentic Mode Setup (Optional but Impressive)

### Start n8n

```bash
npx n8n
```

Open **http://localhost:5678**, create a local account.

### Import Workflow

1. Click `...` → **Import from File**
2. Select `n8n_workflow.json` from the project folder
3. Toggle workflow to **Active** → **Publish**

### Use in the App

Toggle **⚡ Agentic Mode** in the top navigation bar.

When active:
- All analysis is routed through n8n's 5-node pipeline
- Groq AI analysis + Judge0 code execution run in sequence
- Results show the **"⚡ n8n Pipeline"** badge and live execution output

---

## 🎬 Demo Flow (For Judges)

1. Load the **Python – Auth + SQL Bug** sample from the top buttons
2. Click **Analyze Code** — watch the 4-step AI pipeline animate
3. Show the **Code Quality Score** and **Security Score** gauges
4. Expand the SQL Injection card — show the diff visualization
5. Click **Explain Fix** — AI mentor explains in plain English
6. Click **✨ Apply All Fixes** — code auto-patched in the editor
7. Click **▶ Run** — Judge0 API executes the code, shows real output
8. Switch to **⚡ Agentic Mode** — toggle at the top of the page
9. Re-run analysis — show n8n Executions tab with all 5 nodes green
10. Click **Export Report** — download the Markdown analysis report

**Key line for judges:**
> *"We implemented an agentic orchestration layer using n8n to coordinate our AI analysis and code execution pipeline — not just direct API calls."*

---

## 📁 Project Structure

```
codepilot-ai/
├── app.py                 # Flask backend — all routes
├── n8n_workflow.json      # Importable n8n 5-node workflow
├── requirements.txt       # Python dependencies
├── .env                   # API keys (gitignored)
├── .env.example           # Template for contributors
├── static/
│   ├── script.js          # Frontend logic
│   └── style.css          # Premium dark theme CSS
└── templates/
    └── index.html         # Main SPA template
```
