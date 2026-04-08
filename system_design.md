# AI Code Review Co-Pilot — System Design (Phase 1)

## MVP Core Features
1. Code Input — paste/type code in any language
2. AI Analysis — bugs, security, smells, suggestions in structured JSON
3. Severity Tags — High / Medium / Low per issue
4. Structured Output — categorized panels per issue type
5. Loading State — agentic "thinking" animation

## Wow Features
- W1: "Sample Bad Code" loader — judges see it work instantly
- W2: "Time Saved" metric + Auto-Fix suggestion

## Architecture
Browser (Frontend)
  → POST /analyze
    → Flask Backend
      → AI Agent Pipeline (4-step chain-of-thought)
        → Gemini API
      ← JSON response
    ← enriched JSON
  ← Rendered output panels

## API Endpoints
| Method | Endpoint   | Input                          | Output                                      |
|--------|-----------|-------------------------------|---------------------------------------------|
| POST   | /analyze  | { code: string, language? }   | { bugs[], security[], smells[], suggestions[], meta } |
| GET    | /health   | —                             | { status: "ok" }                            |
| GET    | /samples  | —                             | { samples: [{label, code}] }                |

## Data Flow
User Input → POST /analyze → Validate → Build Prompt → Gemini API → Parse JSON → Enrich → Return → Frontend Render

## AI Agent Steps
1. Understand code intent
2. Detect bugs (logic, nulls, edge cases)
3. Classify (bug / security / smell)
4. Suggest fixes with code snippets
→ Output structured JSON

## Tech Stack
- Backend: Flask (Python)
- AI: Google Gemini 1.5 Flash
- Frontend: Vanilla HTML/CSS/JS
- Hosting: Local (localhost:5000)
