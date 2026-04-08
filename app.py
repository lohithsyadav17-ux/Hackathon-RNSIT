import os
import json
import re
import time
import requests as http_requests
import tempfile
import zipfile
import shutil
import io
import urllib.request
from flask import Flask, request, jsonify, render_template, Response
from flask_cors import CORS
from dotenv import load_dotenv
from groq import Groq

load_dotenv()

N8N_WEBHOOK_URL = os.getenv("N8N_WEBHOOK_URL", "http://localhost:5678/webhook/codepilot-analyze")

app = Flask(__name__)
CORS(app)

client = Groq(api_key=os.getenv("GROQ_API_KEY"))

# Model fallback chain — tries each in order if quota/rate-limited
MODEL_CHAIN = [
    "llama-3.3-70b-versatile",
    "llama-3.1-8b-instant",
    "mixtral-8x7b-32768",
]
MODEL_ID = MODEL_CHAIN[0]

# ─────────────────────────────────────────────
# SYSTEM PROMPTS — Multi-call Agentic Pipeline
# ─────────────────────────────────────────────
PROMPT_STEP_1 = """You are a senior software engineer and expert code reviewer.
STEP 1: UNDERSTAND the code's intent.

Given the code below (and language hint if provided), determine the programming language and explain what this code does in 1-2 sentences.
Return ONLY valid JSON in this exact format. No explanation outside JSON:
{
  "language": "detected language name",
  "summary": "1-2 sentence overview of the code intent"
}
"""

PROMPT_STEP_2 = """You are a senior software engineer and expert code reviewer.
STEP 2: DETECT, CLASSIFY, and FIX issues.

Code intent:
{summary}

Now, carefully scan for bugs, security holes, and code smells. Label each with severity: High, Medium, or Low.
Provide a concrete, copy-paste-ready fix snippet for each.
Return ONLY valid JSON. No markdown tags, no explanation outside the JSON.
CRITICAL: You MUST preserve all newlines and indentation in your code snippets and 'fix_code' by using standard JSON escape sequences (\\n). DO NOT output literal newlines in strings. Use double quotes (") for all JSON keys and string values.

Output format:
{{
  "bugs": [
    {{
      "title": "short title",
      "description": "what the bug is and why it matters",
      "line": "line number or range or 'unknown'",
      "severity": "High | Medium | Low",
      "old_code": "exact original code snippet that has the issue or 'unknown'",
      "fix": "corrected code snippet"
    }}
  ],
  "security": [
    {{
      "title": "short title",
      "description": "what the vulnerability is",
      "line": "line number or range or 'unknown'",
      "severity": "High | Medium | Low",
      "old_code": "exact original code snippet that has the issue or 'unknown'",
      "fix": "corrected code snippet"
    }}
  ],
  "smells": [
    {{
      "title": "short title",
      "description": "why this is a code smell",
      "line": "line number or range or 'unknown'",
      "severity": "High | Medium | Low",
      "old_code": "exact original code snippet that has the issue or 'unknown'",
      "fix": "improved code snippet"
    }}
  ],
  "suggestions": [
    {{
      "title": "short title",
      "description": "improvement idea",
      "old_code": "exact original code snippet that has the issue or 'unknown'",
      "fix": "example code or approach"
    }}
  ],
  "fix_code": "FULL FIXED SOURCE CODE INCORPORATING ALL FIXES."
}}
If a category has no issues, return an empty array [].
"""

# ─────────────────────────────────────────────
# Sample bad code snippets for demo
# ─────────────────────────────────────────────
SAMPLES = [
    {
        "label": "Python — Auth + SQL Bug",
        "code": """import sqlite3

def login(username, password):
    conn = sqlite3.connect('users.db')
    cursor = conn.cursor()
    query = "SELECT * FROM users WHERE username='" + username + "' AND password='" + password + "'"
    cursor.execute(query)
    user = cursor.fetchone()
    if user:
        return True
    else:
        return False

def get_user_data(user_id):
    conn = sqlite3.connect('users.db')
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM users WHERE id=" + str(user_id))
    data = cursor.fetchall()
    conn.close
    return data

password = "admin123"
API_KEY = "sk-abc123supersecretkey"

def process_items(items):
    result = []
    for i in range(len(items)):
        result.append(items[i] * 2)
    return result
"""
    },
    {
        "label": "JavaScript — Async + XSS Bug",
        "code": """const express = require('express');
const app = express();
const DB_PASSWORD = 'mypassword123';

app.get('/user', function(req, res) {
    var userId = req.query.id;
    var html = '<h1>Welcome ' + userId + '</h1>';
    res.send(html);
});

function fetchData(url, callback) {
    fetch(url).then(function(response) {
        return response.json();
    }).then(function(data) {
        callback(data);
    });
}

var results = [];
for (var i = 0; i < 10; i++) {
    setTimeout(function() {
        results.push(i);
    }, 100);
}

app.listen(3000);
"""
    },
    {
        "label": "Python — Logic + Security Flaws",
        "code": """import subprocess
import os

def calculate_average(numbers):
    total = 0
    for n in numbers:
        total += n
    return total / len(numbers)

def run_command(user_input):
    os.system("ls " + user_input)

def read_file(filename):
    f = open(filename, 'r')
    content = f.read()
    return content

def check_admin(role):
    if role == 'admin':
        return True
    elif role == 'user':
        return False
    elif role == 'guest':
        return False
    elif role == 'moderator':
        return False
    else:
        return False

SECRET = "hardcoded_secret_abc456"
"""
    }
]


# ─────────────────────────────────────────────
# Groq AI helper with model fallback chain
# ─────────────────────────────────────────────
def generate_with_retry(prompt, max_tokens_req=4096, max_retries=2, delay=3):
    """Calls Groq API, cycling through MODEL_CHAIN on rate-limit/quota errors."""
    last_error = None
    for model in MODEL_CHAIN:
        for attempt in range(max_retries):
            try:
                print(f"[AI] Using model: {model} (attempt {attempt + 1})")
                chat = client.chat.completions.create(
                    model=model,
                    messages=[{"role": "user", "content": prompt}],
                    temperature=0.2,
                    max_tokens=max_tokens_req,
                    response_format={"type": "json_object"}
                )
                return chat.choices[0].message.content
            except Exception as e:
                error_str = str(e)
                is_rate_limit = (
                    "429" in error_str
                    or "rate_limit" in error_str.lower()
                    or "quota" in error_str.lower()
                    or "exhausted" in error_str.lower()
                )
                if is_rate_limit:
                    if attempt < max_retries - 1:
                        print(f"[WARN] Rate limited on {model}. Retrying in {delay}s...")
                        time.sleep(delay)
                        continue
                    else:
                        print(f"[WARN] Rate limit exhausted on {model}. Trying next model...")
                        last_error = e
                        break
                else:
                    raise e
    raise last_error


# ─────────────────────────────────────────────
# Directory Scanner Helper
# ─────────────────────────────────────────────
def is_scannable_file(filename):
    """Filter out binary files, images, etc."""
    valid_exts = {'.py', '.js', '.jsx', '.ts', '.tsx', '.java', '.cpp', '.c', '.h', '.go', '.rb', '.php', '.html', '.css'}
    ext = os.path.splitext(filename)[1].lower()
    return ext in valid_exts

def get_ignore_dirs():
    return {'.git', 'node_modules', 'venv', 'env', '__pycache__', 'build', 'dist', 'target', '.next', '.pytest_cache'}

def perform_single_file_analysis(code, filename):
    """Helper that runs the 2-step AI pipeline on a single file string."""
    if not code.strip():
        return {"file": filename, "error": "Empty file"}
        
    start_time = time.time()
    
    try:
        prompt1 = f"{PROMPT_STEP_1}\nLanguage hint: Auto-detect from filename {filename}\n\n--- CODE TO ANALYZE ---\n{code}\n--- END CODE ---"
        raw1 = generate_with_retry(prompt1, max_tokens_req=512)
        
        try:
            result1 = json.loads(raw1)
        except json.JSONDecodeError:
            result1 = {"language": "Unknown", "summary": "Initial analysis complete."}
            
        detected_language = result1.get("language", "Unknown")
        summary = result1.get("summary", "Code analyzed successfully.")

        prompt2 = f"{PROMPT_STEP_2.format(summary=summary)}\nLanguage: {detected_language}\n\n--- CODE TO ANALYZE ---\n{code}\n--- END CODE ---"
        raw2 = generate_with_retry(prompt2, max_tokens_req=3000)

        result = json.loads(raw2)
        result["language"] = detected_language
        result["summary"] = summary
        result["file"] = filename

        for key in ["bugs", "security", "smells", "suggestions"]:
            if key not in result:
                result[key] = []

        total_issues = len(result["bugs"]) + len(result["security"]) + len(result["smells"])
        result["meta"] = {
            "total_issues": total_issues,
            "minutes_saved": max(5, total_issues * 12),
            "analysis_time_ms": round((time.time() - start_time) * 1000),
            "language": detected_language,
            "summary": summary
        }
        return result
    except Exception as e:
        return {"file": filename, "error": str(e)}


def scan_directory(base_dir, max_files=5):
    """Recursively finding source code files up to max_files."""
    target_files = []
    
    for root, dirs, files in os.walk(base_dir):
        # Mutating dirs skips ignored folders in os.walk
        dirs[:] = [d for d in dirs if d not in get_ignore_dirs()]
        
        for file in files:
            if is_scannable_file(file):
                full_path = os.path.join(root, file)
                rel_path = os.path.relpath(full_path, base_dir)
                target_files.append((rel_path, full_path))
                
                if len(target_files) >= max_files:
                    break
        if len(target_files) >= max_files:
            break

    results = []
    total_start = time.time()
    
    for rel_path, full_path in target_files:
        try:
            with open(full_path, 'r', encoding='utf-8') as f:
                code = f.read()
            analysis = perform_single_file_analysis(code, rel_path)
            # Retain the raw code so the UI can display it
            analysis["code"] = code
            results.append(analysis)
        except Exception as e:
            results.append({"file": rel_path, "error": f"Failed to read file: {e}"})

    total_issues = 0
    for r in results:
        if "meta" in r:
            total_issues += r["meta"].get("total_issues", 0)

    return {
        "multi_file": True,
        "files_scanned": len(results),
        "total_issues": total_issues,
        "results": results,
        "total_time_ms": round((time.time() - total_start) * 1000)
    }

# ─────────────────────────────────────────────
# ROUTES
# ─────────────────────────────────────────────

@app.route("/")
def index():
    return render_template("index.html")

@app.route("/favicon.ico")
def favicon():
    return "", 204

@app.route("/health")
def health():
    return jsonify({"status": "ok", "model": MODEL_ID, "provider": "Groq"})


@app.route("/samples")
def samples():
    return jsonify({"samples": [{"label": s["label"], "code": s["code"]} for s in SAMPLES]})


@app.route("/analyze", methods=["POST"])
def analyze():
    data = request.get_json()

    if not data or not data.get("code", "").strip():
        return jsonify({"error": "No code provided"}), 400

    code = data["code"].strip()
    language_hint = data.get("language", "Auto-detect")
    start_time = time.time()

    raw1 = ""
    raw2 = ""

    try:
        # --- AGENT PIPELINE STEP 1: Understand ---
        prompt1 = f"{PROMPT_STEP_1}\nLanguage hint: {language_hint}\n\n--- CODE TO ANALYZE ---\n{code}\n--- END CODE ---"
        raw1 = generate_with_retry(prompt1, max_tokens_req=512)
        
        try:
            result1 = json.loads(raw1)
        except json.JSONDecodeError:
            # Fallback if step 1 fails parsing
            result1 = {"language": language_hint, "summary": "Initial analysis complete."}
            
        detected_language = result1.get("language", language_hint)
        summary = result1.get("summary", "Code analyzed successfully.")

        # --- AGENT PIPELINE STEP 2: Detect & Fix ---
        prompt2 = f"{PROMPT_STEP_2.format(summary=summary)}\nLanguage: {detected_language}\n\n--- CODE TO ANALYZE ---\n{code}\n--- END CODE ---"
        raw2 = generate_with_retry(prompt2, max_tokens_req=3000)

        result = json.loads(raw2)
        result["language"] = detected_language
        result["summary"] = summary

        # Ensure all keys exist
        for key in ["bugs", "security", "smells", "suggestions"]:
            if key not in result:
                result[key] = []

        # Compute time saved estimate
        total_issues = len(result["bugs"]) + len(result["security"]) + len(result["smells"])
        minutes_saved = max(5, total_issues * 12)

        result["meta"] = {
            "total_issues": total_issues,
            "minutes_saved": minutes_saved,
            "analysis_time_ms": round((time.time() - start_time) * 1000),
            "language": result.get("language", "Unknown"),
            "summary": result.get("summary", "")
        }

        return jsonify(result)

    except json.JSONDecodeError as e:
        print(f"[ERROR] JSON Decode Error: {e}\nRaw Output:\n{raw2 if raw2 else raw1}")
        return jsonify({"error": "AI returned invalid JSON formatting. Please try again or use a different sample.", "raw": raw2 if raw2 else raw1}), 200
    except Exception as e:
        print(f"[ERROR] API Exception: {e}")
        return jsonify({"error": f"API Error / Quota hit (Groq): {str(e)}"}), 200

# ─────────────────────────────────────────────
# MULTI-FILE ROUTES
# ─────────────────────────────────────────────

@app.route("/analyze-zip", methods=["POST"])
def analyze_zip():
    if "file" not in request.files:
        return jsonify({"error": "No ZIP file uploaded"}), 200
        
    file = request.files["file"]
    if file.filename == '':
        return jsonify({"error": "Empty filename"}), 200
        
    if not file.filename.endswith(".zip"):
        return jsonify({"error": "Must upload a .zip file"}), 200

    try:
        with tempfile.TemporaryDirectory() as tmpdir:
            file_bytes = file.read()
            with zipfile.ZipFile(io.BytesIO(file_bytes)) as z:
                z.extractall(tmpdir)
            
            # Scan top N files
            results = scan_directory(tmpdir, max_files=5)
            return jsonify(results)
            
    except zipfile.BadZipFile:
        return jsonify({"error": "Invalid ZIP file."}), 200
    except Exception as e:
        return jsonify({"error": f"Analysis failed: {str(e)}"}), 200

@app.route("/analyze-repo", methods=["POST"])
def analyze_repo():
    data = request.get_json()
    if not data or not data.get("repo_url", "").strip():
        return jsonify({"error": "No GitHub link provided"}), 200
        
    repo_url = data["repo_url"].strip()
    
    match = re.match(r"https://github\.com/([^/]+)/([^/]+)", repo_url)
    if not match:
        return jsonify({"error": "Invalid GitHub URL. Must be like https://github.com/owner/repo"}), 200
        
    owner, repo = match.groups()
    if repo.endswith(".git"):
        repo = repo[:-4]
    
    # Use standard archive download to bypass strict GitHub API rate limits
    zip_url = f"https://github.com/{owner}/{repo}/archive/HEAD.zip"

    try:
        response = http_requests.get(
            zip_url, 
            headers={"User-Agent": "CodePilot-App"},
            timeout=15, 
            allow_redirects=True
        )
        
        if response.status_code == 404:
            return jsonify({"error": "Repository not found or is private."}), 200
        elif response.status_code == 403:
            return jsonify({"error": "GitHub download limit reached. Please try cloning and uploading a ZIP."}), 200
        elif response.status_code != 200:
            return jsonify({"error": f"Failed to download repo: HTTP {response.status_code}"}), 200
            
        zip_bytes = response.content
            
        with tempfile.TemporaryDirectory() as tmpdir:
            with zipfile.ZipFile(io.BytesIO(zip_bytes)) as z:
                z.extractall(tmpdir)
            
            results = scan_directory(tmpdir, max_files=5)
            # Add repo metadata to root
            results["repo"] = f"{owner}/{repo}"
            return jsonify(results)
            
    except http_requests.exceptions.Timeout:
        return jsonify({"error": "Connection timed out while trying to reach GitHub. Please try again."}), 200
    except http_requests.exceptions.RequestException as e:
        return jsonify({"error": f"Failed to connect to GitHub: {str(e)}"}), 200
    except Exception as e:
        return jsonify({"error": f"Analysis failed: {str(e)}"}), 200


# ─────────────────────────────────────────────
# n8n AGENTIC PIPELINE PROXY
# ─────────────────────────────────────────────
@app.route("/analyze-n8n", methods=["POST"])
def analyze_n8n():
    """Proxy route: forwards code to n8n workflow, returns combined AI + execution result."""
    data = request.get_json()

    if not data or not data.get("code", "").strip():
        return jsonify({"error": "No code provided"}), 400

    start_time = time.time()

    try:
        # Forward to n8n webhook
        n8n_response = http_requests.post(
            N8N_WEBHOOK_URL,
            json={
                "code": data["code"].strip(),
                "language": data.get("language", "Auto-detect")
            },
            timeout=90
        )

        if n8n_response.status_code != 200:
            return jsonify({
                "error": f"n8n webhook error (Status {n8n_response.status_code})"
            }), 200

        result = n8n_response.json()
        
        # If n8n explicitly returned an error property
        if "error" in result:
            return jsonify(result), 200

        # Calculate time
        if "meta" in result:
            result["meta"]["analysis_time_ms"] = round((time.time() - start_time) * 1000)

        return jsonify(result)

    except http_requests.exceptions.ConnectionError:
        return jsonify({
            "error": "Cannot reach n8n. Make sure n8n is running: run 'npx n8n' and activate the workflow."
        }), 200
    except http_requests.exceptions.Timeout:
        return jsonify({"error": "n8n workflow timed out (>90s). Check workflow execution."}), 200
    except Exception as e:
        return jsonify({"error": f"n8n proxy error: {str(e)}"}), 200



@app.route("/export", methods=["POST"])
def export():
    data = request.get_json()
    if not data:
        return jsonify({"error": "No data provided"}), 400

    md = f"# CodePilot AI Analysis Report\n\n"
    md += f"**Language**: {data.get('language', 'Unknown')}\n\n"
    md += f"**Summary**: {data.get('summary', '')}\n\n"

    for category, icon, title in [("bugs", "🐛", "Bugs"), ("security", "🔒", "Security"), ("smells", "💨", "Smells"), ("suggestions", "💡", "Suggestions")]:
        items = data.get(category, [])
        if items:
            md += f"## {icon} {title}\n\n"
            for item in items:
                md += f"### {item.get('title', 'Issue')}\n"
                if "severity" in item:
                    md += f"**Severity**: {item.get('severity')} | "
                if "line" in item:
                    md += f"**Line**: {item.get('line')}\n\n"
                md += f"{item.get('description', '')}\n\n"
                if item.get("fix"):
                    md += f"**Suggested Fix**:\n```\n{item.get('fix')}\n```\n\n"
            md += "---\n\n"

    return Response(
        md,
        mimetype="text/markdown",
        headers={"Content-disposition": "attachment; filename=codepilot_report.md"}
    )


@app.route("/explain", methods=["POST"])
def explain():
    data = request.get_json()
    prompt = (
        f"You are a senior mentor explaining code issues to a beginner.\n"
        f"Explain this bug and its fix in simple, friendly terms. Be concise but thorough.\n\n"
        f"Code Context:\n{str(data.get('code', ''))[:500]}...\n\n"
        f"Bug Title: {data.get('title', '')}\n"
        f"Bug Description: {data.get('description', '')}\n"
        f"Fix Snippet:\n{data.get('fix', '')}"
    )
    try:
        explanation = generate_with_retry(prompt)
        return jsonify({"explanation": explanation})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/generate_tests", methods=["POST"])
def generate_tests():
    data = request.get_json()
    prompt = (
        f"Generate comprehensive unit tests and edge cases for the following code.\n"
        f"Include: normal cases, edge cases, and error/exception cases.\n"
        f"Use the appropriate test framework for the language detected.\n"
        f"Respond ONLY with the test code, no explanation.\n\n"
        f"Code:\n{data.get('code', '')}"
    )
    try:
        tests = generate_with_retry(prompt)
        return jsonify({"tests": tests})
    except Exception as e:
        return jsonify({"error": str(e)}), 500



# ─────────────────────────────────────────────
# JUDGE0 CODE EXECUTION PROXY
# ─────────────────────────────────────────────
JUDGE0_API = "https://ce.judge0.com/submissions?base64_encoded=false&wait=true"

# Judge0 language IDs
LANGUAGE_MAP_JUDGE0 = {
    "python": 71,
    "javascript": 63,
    "typescript": 74,
    "java": 62,
    "c++": 54,
    "go": 60,
    "rust": 73,
    "c": 50,
}

@app.route("/execute", methods=["POST"])
def execute_code():
    data = request.get_json()
    if not data or not data.get("code", "").strip():
        return jsonify({"error": "No code provided"}), 400

    code = data["code"].strip()
    lang_hint = data.get("language", "Auto-detect").lower().strip()

    lang_id = LANGUAGE_MAP_JUDGE0.get(lang_hint, 71)

    try:
        resp = http_requests.post(
            JUDGE0_API,
            json={
                "source_code": code,
                "language_id": lang_id,
                "stdin": data.get("stdin", "")
            },
            timeout=20
        )
        if not resp.ok:
            return jsonify({"error": f"Judge0 execution rate-limited or unavailable (Status {resp.status_code})"}), 502

        result = resp.json()
        
        stdout = result.get("stdout") or ""
        stderr = result.get("stderr") or ""
        compile_out = result.get("compile_output") or ""
        
        output = ""
        if stdout:
            output += stdout
        if stderr:
            output += ("\n" if output else "") + "STDERR:\n" + stderr
        if compile_out:
            output += ("\n" if output else "") + "COMPILE OUTPUT:\n" + compile_out
            
        if not output.strip():
            output = "No output produced."
            
        return jsonify({
            "stdout": stdout,
            "stderr": stderr,
            "output": output,
            "exit_code": result.get("status", {}).get("id", 0),
            "language_used": lang_hint,
            "version": "Judge0 CE"
        })

    except http_requests.exceptions.Timeout:
        return jsonify({"error": "Execution timed out (>20s)"}), 504
    except Exception as e:
        return jsonify({"error": f"Execution error: {str(e)}"}), 500



if __name__ == "__main__":
    app.run(debug=True, port=5001)
