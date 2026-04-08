/* ═══════════════════════════════════════════
   CODEPILOT AI — Frontend Script
   ═══════════════════════════════════════════ */

// ─── DOM refs ───────────────────────────────
const codeInput    = document.getElementById('codeInput');
const analyzeBtn   = document.getElementById('analyzeBtn');
const clearBtn     = document.getElementById('clearBtn');
const charCount    = document.getElementById('charCount');
const lineNumbers  = document.getElementById('lineNumbers');
const emptyState   = document.getElementById('emptyState');
const loadingState = document.getElementById('loadingState');
const resultsState = document.getElementById('resultsState');
const errorState   = document.getElementById('errorState');
const errorMsg     = document.getElementById('errorMsg');
const retryBtn     = document.getElementById('retryBtn');
const metaBar      = document.getElementById('metaBar');
const tabContent   = document.getElementById('tabContent');
const timeSavedToast = document.getElementById('timeSavedToast');
const toastMsg     = document.getElementById('toastMsg');
const languageSelect = document.getElementById('languageSelect');
const exportBtn = document.getElementById('exportBtn');
const applyFixBtn = document.getElementById('applyFixBtn');
const historyPanel = document.getElementById('historyPanel');
const historyChips = document.getElementById('historyChips');
const summaryCard = document.getElementById('summaryCard');
const summaryText = document.getElementById('summaryText');
const agenticToggle = document.getElementById('agenticToggle');
const n8nExecPanel  = document.getElementById('n8nExecPanel');
const n8nExecOutput = document.getElementById('n8nExecOutput');
const n8nExecStatus = document.getElementById('n8nExecStatus');

// ─── Agentic Mode toggle ─────────────────────
let agenticMode = false;

agenticToggle.addEventListener('change', () => {
  agenticMode = agenticToggle.checked;
  document.body.classList.toggle('agentic-active', agenticMode);
  // Show a quick toast so user knows mode switched
  toastMsg.textContent = agenticMode
    ? '⚡ Agentic Mode ON — routed through n8n + Judge0'
    : '🔍 Direct Mode — routed through Groq AI directly';
  timeSavedToast.style.borderColor = agenticMode ? 'rgba(0,212,255,0.4)' : '';
  timeSavedToast.style.color = agenticMode ? 'var(--accent-2)' : '';
  timeSavedToast.classList.remove('hidden');
  requestAnimationFrame(() => {
    requestAnimationFrame(() => timeSavedToast.classList.add('show'));
  });
  setTimeout(() => {
    timeSavedToast.classList.remove('show');
    setTimeout(() => {
      timeSavedToast.classList.add('hidden');
      timeSavedToast.style.borderColor = '';
      timeSavedToast.style.color = '';
    }, 400);
  }, 2500);
});

document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    if (!analyzeBtn.disabled) runAnalysis();
  }
});

let currentData = null;
let activeTab   = 'bugs';
let samples     = [];

// ─── Line numbers ────────────────────────────
function updateLineNumbers() {
  const lines = codeInput.value.split('\n').length;
  lineNumbers.textContent = Array.from({ length: lines }, (_, i) => i + 1).join('\n');
}

function updateCharCount() {
  const len = codeInput.value.length;
  charCount.textContent = len === 0 ? '0 characters' : `${len.toLocaleString()} characters`;
}

codeInput.addEventListener('input', () => {
  updateLineNumbers();
  updateCharCount();
});

codeInput.addEventListener('keydown', (e) => {
  if (e.key === 'Tab') {
    e.preventDefault();
    const start = codeInput.selectionStart;
    const end   = codeInput.selectionEnd;
    codeInput.value = codeInput.value.substring(0, start) + '  ' + codeInput.value.substring(end);
    codeInput.selectionStart = codeInput.selectionEnd = start + 2;
    updateLineNumbers();
  }
});

codeInput.addEventListener('scroll', () => {
  lineNumbers.scrollTop = codeInput.scrollTop;
});

// ─── Clear ───────────────────────────────────
clearBtn.addEventListener('click', () => {
  codeInput.value = '';
  updateLineNumbers();
  updateCharCount();
  showState('empty');
});

// ─── Sample code loader ───────────────────────
async function loadSamples() {
  try {
    const res = await fetch('/samples');
    const data = await res.json();
    samples = data.samples || [];
  } catch (e) {
    console.warn('Could not load samples', e);
  }
}

function loadSample(index) {
  if (!samples[index]) return;
  codeInput.value = samples[index].code;
  updateLineNumbers();
  updateCharCount();
  showState('empty');
  codeInput.scrollTop = 0;
}

document.getElementById('sampleBtn0').addEventListener('click', () => loadSample(0));
document.getElementById('sampleBtn1').addEventListener('click', () => loadSample(1));
document.getElementById('sampleBtn2').addEventListener('click', () => loadSample(2));

// ─── State management ────────────────────────
function showState(state) {
  emptyState.classList.add('hidden');
  loadingState.classList.add('hidden');
  resultsState.classList.add('hidden');
  errorState.classList.add('hidden');
  const dashboardState = document.getElementById('dashboardState');
  if (dashboardState) dashboardState.classList.add('hidden');

  if (state === 'empty')   emptyState.classList.remove('hidden');
  if (state === 'loading') loadingState.classList.remove('hidden');
  if (state === 'results') resultsState.classList.remove('hidden');
  if (state === 'error')   errorState.classList.remove('hidden');
  if (state === 'dashboard') dashboardState.classList.remove('hidden');
}

// ─── Agentic loading animation ───────────────
const STEP_DELAYS = [0, 1200, 2400, 3600];
// n8n mode has an extra step label
function setLoadingTitle(isAgentic) {
  const title = document.querySelector('.pipeline-title');
  if (title) title.textContent = isAgentic ? '⚡ n8n Agentic Pipeline Running' : '🤖 AI Agent Running';
  const steps = [
    document.getElementById('step1'),
    document.getElementById('step2'),
    document.getElementById('step3'),
    document.getElementById('step4'),
  ];
  if (isAgentic) {
    if (steps[0]) steps[0].querySelector('span').textContent = 'n8n Webhook triggered...';
    if (steps[1]) steps[1].querySelector('span').textContent = 'Groq llama3-70b analyzing...';
    if (steps[2]) steps[2].querySelector('span').textContent = 'Judge0 executing code...';
    if (steps[3]) steps[3].querySelector('span').textContent = 'Merging results...';
  } else {
    if (steps[0]) steps[0].querySelector('span').textContent = 'Understanding code intent...';
    if (steps[1]) steps[1].querySelector('span').textContent = 'Detecting issues...';
    if (steps[2]) steps[2].querySelector('span').textContent = 'Classifying severity...';
    if (steps[3]) steps[3].querySelector('span').textContent = 'Generating fixes...';
  }
}
let stepTimers = [];

function startAgentAnimation() {
  const steps = ['step1','step2','step3','step4'];
  steps.forEach(id => {
    const el = document.getElementById(id);
    el.classList.remove('pipe-step--done');
    el.classList.add('pipe-step--waiting');
  });

  // Activate step 1 immediately
  document.getElementById('step1').classList.remove('pipe-step--waiting');

  stepTimers = STEP_DELAYS.map((delay, i) => {
    return setTimeout(() => {
      const el = document.getElementById(steps[i]);
      el.classList.remove('pipe-step--waiting');
      if (i > 0) {
        const prev = document.getElementById(steps[i - 1]);
        prev.classList.add('pipe-step--done');
      }
    }, delay);
  });
}

function stopAgentAnimation() {
  stepTimers.forEach(t => clearTimeout(t));
  const steps = ['step1','step2','step3','step4'];
  steps.forEach(id => document.getElementById(id).classList.add('pipe-step--done'));
}

const backToDashboardBtn = document.getElementById('backToDashboardBtn');
if (backToDashboardBtn) {
  backToDashboardBtn.addEventListener('click', () => {
    showState('dashboard');
  });
}

// ─── Analyze ─────────────────────────────────
analyzeBtn.addEventListener('click', runAnalysis);
retryBtn.addEventListener('click', runAnalysis);

let activeMode = 'snippet';
let zipFile = null;

// Tab logic
document.querySelectorAll('.mode-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.mode-tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    activeMode = tab.dataset.mode;
    
    document.getElementById('mode-snippet').classList.add('hidden');
    document.getElementById('mode-github').classList.add('hidden');
    document.getElementById('mode-zip').classList.add('hidden');
    document.getElementById('snippetControls').classList.add('hidden');
    
    document.getElementById('mode-' + activeMode).classList.remove('hidden');
    
    if (activeMode === 'snippet') {
      document.getElementById('mode-snippet').style.display = 'flex';
      document.getElementById('snippetControls').classList.remove('hidden');
    } else {
      document.getElementById('mode-snippet').style.display = '';
    }
  });
});

// ZIP logic
const zipDropzone = document.getElementById('zipDropzone');
const zipInput = document.getElementById('zipInput');
const zipSelectedFile = document.getElementById('zipSelectedFile');

zipDropzone.addEventListener('click', () => zipInput.click());
zipInput.addEventListener('change', (e) => {
  if (e.target.files.length > 0) {
    zipFile = e.target.files[0];
    zipSelectedFile.textContent = "Selected: " + zipFile.name;
  }
});
zipDropzone.addEventListener('dragover', (e) => {
  e.preventDefault();
  zipDropzone.style.background = 'rgba(255, 255, 255, 0.05)';
});
zipDropzone.addEventListener('dragleave', () => {
  zipDropzone.style.background = 'rgba(255, 255, 255, 0.02)';
});
zipDropzone.addEventListener('drop', (e) => {
  e.preventDefault();
  zipDropzone.style.background = 'rgba(255, 255, 255, 0.02)';
  if (e.dataTransfer.files.length > 0) {
    zipFile = e.dataTransfer.files[0];
    zipSelectedFile.textContent = "Selected: " + zipFile.name;
    zipInput.files = e.dataTransfer.files;
  }
});

async function runAnalysis() {
  let endpoint = agenticMode ? '/analyze-n8n' : '/analyze';
  let options = { method: 'POST' };

  if (activeMode === 'snippet') {
    const code = codeInput.value.trim();
    if (!code) {
      codeInput.focus();
      codeInput.style.boxShadow = '0 0 0 2px var(--red-hi)';
      setTimeout(() => { codeInput.style.boxShadow = ''; }, 1000);
      return;
    }
    if (code.length > 20000) {
      errorMsg.textContent = 'Code exceeds maximum length (20,000 chars). Please analyze a smaller file or snippet to avoid AI token limits.';
      showState('error');
      return;
    }
    options.headers = { 'Content-Type': 'application/json' };
    options.body = JSON.stringify({ code, language: languageSelect.value });
  } else if (activeMode === 'github') {
    const url = document.getElementById('githubInput').value.trim();
    if (!url) return alert('Enter GitHub URL');
    endpoint = '/analyze-repo';
    options.headers = { 'Content-Type': 'application/json' };
    options.body = JSON.stringify({ repo_url: url });
  } else if (activeMode === 'zip') {
    if (!zipFile) return alert('Upload a ZIP file');
    endpoint = '/analyze-zip';
    const formData = new FormData();
    formData.append('file', zipFile);
    options.body = formData;
  }

  analyzeBtn.disabled = true;
  analyzeBtn.classList.add('loading');
  analyzeBtn.querySelector('.btn-text').textContent = 'Analyzing...';

  showState('loading');
  startAgentAnimation();
  setLoadingTitle(agenticMode);

  if (n8nExecPanel) n8nExecPanel.classList.add('hidden');

  try {
    const res = await fetch(endpoint, options);
    const data = await res.json();

    if (!res.ok || data.error) {
      throw new Error(data.error || 'Unknown server error');
    }

    stopAgentAnimation();

    if (data.multi_file) {
      // Show dashboard
      renderDashboard(data);
      showState('dashboard');
      showTimeSavedToast({ minutes_saved: data.total_issues * 12 });
    } else {
      // Show single file
      currentData = data;
      if (activeMode === 'snippet') {
        currentData.code = codeInput.value;
      }
      activeTab = 'bugs';
      if (backToDashboardBtn) backToDashboardBtn.classList.add('hidden');
      renderResults(data);
      showState('results');
      showTimeSavedToast(data.meta);
    }
  } catch (err) {
    stopAgentAnimation();
    errorMsg.textContent = err.message || 'Analysis failed. Please try again.';
    showState('error');
  } finally {
    analyzeBtn.disabled = false;
    analyzeBtn.classList.remove('loading');
    analyzeBtn.querySelector('.btn-text').textContent = 'Analyze Code';
  }
}

// ─── Render Dashboard ─────────────────────────
function renderDashboard(data) {
  const list = document.getElementById('dashboardFileList');
  list.innerHTML = '';
  document.getElementById('dashboardSub').textContent = `Scanned ${data.files_scanned} files. Found ${data.total_issues} issues.`;

  data.results.forEach(fileResult => {
    if (fileResult.error) {
      list.innerHTML += `
        <div class="file-item" style="opacity:0.6;">
          <span class="file-item-name">${fileResult.file}</span>
          <span class="file-badge high">Failed to scan</span>
        </div>
      `;
      return;
    }

    const { bugs, security, smells } = fileResult;
    const bugCount = bugs.length;
    const secCount = security.length;
    const smellCount = smells.length;
    const total = bugCount + secCount + smellCount;

    const div = document.createElement('div');
    div.className = 'file-item';
    div.innerHTML = `
      <span class="file-item-name">${fileResult.file}</span>
      <div class="file-item-badges">
        ${total === 0 ? '<span class="file-badge clean">Clean</span>' : ''}
        ${secCount > 0 ? `<span class="file-badge high">${secCount} Sec</span>` : ''}
        ${bugCount > 0 ? `<span class="file-badge medium">${bugCount} Bugs</span>` : ''}
        ${smellCount > 0 ? `<span class="file-badge low">${smellCount} Smells</span>` : ''}
      </div>
    `;
    div.onclick = () => {
      currentData = fileResult;
      activeTab = 'bugs';
      if (backToDashboardBtn) backToDashboardBtn.classList.remove('hidden');
      renderResults(currentData);
      showState('results');
    };
    list.appendChild(div);
  });
}


// ─── Render results ───────────────────────────
function renderResults(data) {
  renderMetaBar(data.meta);
  
  if (data.meta && data.meta.summary) {
    summaryText.textContent = data.meta.summary;
    summaryCard.classList.remove('hidden');
  } else {
    summaryCard.classList.add('hidden');
  }

  updateTabCounts(data);
  switchTab(activeTab, data);
  saveToHistory(data);
  exportBtn.classList.remove('hidden');
  
  if (data.fix_code) {
    applyFixBtn.classList.remove('hidden');
  } else {
    applyFixBtn.classList.add('hidden');
  }

  // ── Show n8n execution output if available ──
  if (data.execution && n8nExecPanel) {
    const output = data.execution.output || 'No output.';
    const status = data.execution.status || '';
    n8nExecOutput.textContent = output;
    n8nExecStatus.textContent = status;
    n8nExecPanel.classList.remove('hidden');
  } else if (n8nExecPanel) {
    n8nExecPanel.classList.add('hidden');
  }
}

function renderMetaBar(meta) {
  const bugsCount = (currentData.bugs || []).length;
  const securityCount = (currentData.security || []).length;
  
  let codeQualityScore = 100 - (bugsCount * 10 + securityCount * 15);
  if (codeQualityScore < 0) codeQualityScore = 0;
  
  let securityScore = 100 - (securityCount * 25);
  if (securityScore < 0) securityScore = 0;

  const pipelineChip = meta && meta.orchestrated_by === 'n8n'
    ? `<div class="meta-chip pipeline">⚡ n8n Pipeline</div>`
    : '';

  metaBar.innerHTML = `
    <div style="display:flex;gap:15px;align-items:center;flex:1;flex-wrap:wrap;">
      <div style="display:flex;align-items:center;gap:10px;background:var(--bg-panel);padding:8px 12px;border-radius:var(--radius-sm);border:1px solid var(--border);">
        <div class="score-ring" style="--p: ${codeQualityScore}%; --ring-color: ${codeQualityScore >= 80 ? 'var(--green-hi)' : codeQualityScore >= 50 ? 'var(--yellow-hi)' : 'var(--red-hi)'}">
          <span>${codeQualityScore}</span>
        </div>
        <div style="font-size:0.75rem;font-weight:600;color:var(--text-secondary);">Code Quality</div>
      </div>
      <div style="display:flex;align-items:center;gap:10px;background:var(--bg-panel);padding:8px 12px;border-radius:var(--radius-sm);border:1px solid var(--border);">
        <div class="score-ring" style="--p: ${securityScore}%; --ring-color: ${securityScore >= 80 ? 'var(--green-hi)' : securityScore >= 50 ? 'var(--yellow-hi)' : 'var(--red-hi)'}">
          <span>${securityScore}</span>
        </div>
        <div style="font-size:0.75rem;font-weight:600;color:var(--text-secondary);">Security Score</div>
      </div>
      <div style="display:flex;gap:8px;margin-left:auto;flex-wrap:wrap;">
        ${pipelineChip}
        <div class="meta-chip lang">🌐 ${meta.language || 'Unknown'}</div>
        <div class="meta-chip issues">🐛 ${meta.total_issues} Issues</div>
        <div class="meta-chip time">⏰ ~${meta.minutes_saved} min saved</div>
      </div>
    </div>
  `;
}

function updateTabCounts(data) {
  document.getElementById('countBugs').textContent        = (data.bugs       || []).length;
  document.getElementById('countSecurity').textContent    = (data.security    || []).length;
  document.getElementById('countSmells').textContent      = (data.smells      || []).length;
  document.getElementById('countSuggestions').textContent = (data.suggestions || []).length;
}

// ─── Tabs ─────────────────────────────────────
document.querySelectorAll('.tab').forEach(tab => {
  tab.addEventListener('click', () => {
    if (!currentData) return;
    const name = tab.dataset.tab;
    activeTab = name;
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    switchTab(name, currentData);
  });
});

function switchTab(name, data) {
  if (name === 'tests') {
    if (data.generated_tests) {
      tabContent.innerHTML = `<div class="tests-content fix-code prism-code"><pre><code class="language-javascript">${escHtml(data.generated_tests)}</code></pre></div>`;
      if (typeof Prism !== 'undefined') Prism.highlightAllUnder(tabContent);
    } else {
      tabContent.innerHTML = `
        <div class="tab-empty">
          <span class="tab-empty-icon">🧪</span>
          No tests generated yet.
          <br><br>
          <button class="btn-generate-tests" onclick="window.generateTests()" style="font-family:var(--font-sans);font-size:0.85rem;padding:8px 20px;border-radius:var(--radius-sm);border:none;background:var(--accent);color:#fff;font-weight:600;cursor:pointer;">Generate Test Cases</button>
        </div>
        <div id="testsContainer"></div>
      `;
    }
    return;
  }

  const map = {
    bugs:        data.bugs        || [],
    security:    data.security    || [],
    smells:      data.smells      || [],
    suggestions: data.suggestions || []
  };
  const items = map[name] || [];
  const isSuggestion = (name === 'suggestions');

  if (items.length === 0) {
    const icons = { bugs:'🎉', security:'🔐', smells:'✨', suggestions:'💡' };
    const msgs  = {
      bugs:        'No bugs detected!',
      security:    'No security issues found!',
      smells:      'Code looks clean!',
      suggestions: 'No additional suggestions.'
    };
    tabContent.innerHTML = `
      <div class="tab-empty">
        <span class="tab-empty-icon">${icons[name]}</span>
        ${msgs[name]}
      </div>`;
    return;
  }

  tabContent.innerHTML = items.map((item, i) =>
    buildCard(item, isSuggestion, i, name)
  ).join('');

  // Expand first card by default
  const firstBody = tabContent.querySelector('.card-body');
  if (firstBody) firstBody.classList.add('open');

  // Toggle on click
  tabContent.querySelectorAll('.card-header').forEach(header => {
    header.addEventListener('click', () => {
      const body = header.nextElementSibling;
      body.classList.toggle('open');
    });
  });

  // Copy buttons
  tabContent.querySelectorAll('.copy-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const code = btn.dataset.clipboard || btn.closest('.fix-code').dataset.code || '';
      navigator.clipboard.writeText(code).then(() => {
        btn.textContent = '✓ Copied';
        btn.style.color = 'var(--green-hi)';
        setTimeout(() => {
          btn.textContent = 'Copy';
          btn.style.color = '';
        }, 2000);
      });
    });
  });

  // Apply syntax highlighting to new elements
  if (typeof Prism !== 'undefined') {
    Prism.highlightAllUnder(tabContent);
  }
}

function buildCard(item, isSuggestion, index, name) {
  const sev = item.severity || '';
  const sevTag = sev ? `<span class="sev-tag sev-${sev}">${sev}</span>` : '';
  const lineRef = item.line ? `<span class="card-line">Line ${item.line}</span>` : '';
  let fixHtml = '';
  // Determine language class for Prism
  const langClass = currentData && currentData.language ? currentData.language.toLowerCase() : 'javascript';
  const prismClass = `language-${langClass === 'auto-detect' ? 'javascript' : langClass}`;

  if (item.old_code && item.old_code !== 'unknown' && typeof Diff !== 'undefined') {
    let diffHtml = '';
    const diff = Diff.diffLines(item.old_code, item.fix);
    diff.forEach(part => {
      const cls = part.added ? 'diff-add' : part.removed ? 'diff-remove' : 'diff-unchanged';
      const prefix = part.added ? '+ ' : part.removed ? '- ' : '  ';
      // simple escaping, splitting by newlines and wrapping in divs
      const lines = part.value.replace(/\n$/, '').split('\n');
      lines.forEach(l => {
        diffHtml += `<div class="${cls}"><span>${prefix}</span>${escHtml(l)}</div>`;
      });
    });
    fixHtml = `
      <div>
        <div class="fix-label">✅ Diff Visualization</div>
        <div class="fix-code diff-code">
          ${diffHtml}
        </div>
        <div class="fix-label" style="margin-top: 12px;">✨ Final Code Snippet</div>
        <div class="fix-code prism-code">
          <button class="copy-btn" data-clipboard="${escHtml(item.fix)}">Copy</button>
          <pre><code class="${prismClass}">${escHtml(item.fix)}</code></pre>
        </div>
      </div>`;
  } else if (item.fix) {
    fixHtml = `
      <div>
        <div class="fix-label">✅ Suggested Fix</div>
        <div class="fix-code prism-code">
          <button class="copy-btn" data-clipboard="${escHtml(item.fix)}">Copy</button>
          <pre><code class="${prismClass}">${escHtml(item.fix)}</code></pre>
        </div>
      </div>`;
  }

  return `
    <div class="issue-card ${isSuggestion ? 'suggestion' : ''}" data-sev="${sev}" style="animation-delay:${index * 0.05}s">
      <div class="card-header">
        <div class="card-left">
          ${sevTag}
          <span class="card-title">${escHtml(item.title || 'Issue')}</span>
        </div>
        ${lineRef}
      </div>
      <div class="card-body">
        <p class="card-desc">${escHtml(item.description || '')}</p>
        ${fixHtml}
        <div class="explain-section" style="margin-top:15px; border-top:1px dashed var(--border); padding-top:10px;">
          <button class="btn-explain" onclick="window.explainFix(${index}, '${name}', this)" style="background:transparent; border:1px solid var(--accent); color:var(--accent); padding:4px 10px; border-radius:4px; font-size:0.7rem; cursor:pointer;">🎓 Explain Fix</button>
          <div class="explain-content hidden" style="margin-top:10px; font-size:0.8rem; background:var(--bg-panel); padding:10px; border-radius:4px; color:var(--text-secondary); line-height:1.5;"></div>
        </div>
      </div>
    </div>`;
}

function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ─── Time saved toast ─────────────────────────
function showTimeSavedToast(meta) {
  if (!meta) return;
  toastMsg.textContent = `⏰ Saved ~${meta.minutes_saved} minutes of manual review!`;
  timeSavedToast.classList.remove('hidden');
  // Force reflow then animate in
  requestAnimationFrame(() => {
    requestAnimationFrame(() => timeSavedToast.classList.add('show'));
  });
  setTimeout(() => {
    timeSavedToast.classList.remove('show');
    setTimeout(() => timeSavedToast.classList.add('hidden'), 400);
  }, 3500);
}

// ─── Apply Fix logic ──────────────────────────
applyFixBtn.addEventListener('click', () => {
  if (!currentData || !currentData.fix_code) {
    alert("No fix available");
    return;
  }
  codeInput.value = currentData.fix_code;
  updateLineNumbers();
  updateCharCount();
  
  toastMsg.textContent = "✨ Fixes applied successfully!";
  timeSavedToast.classList.remove('hidden');
  requestAnimationFrame(() => {
    requestAnimationFrame(() => timeSavedToast.classList.add('show'));
  });
  setTimeout(() => {
    timeSavedToast.classList.remove('show');
    setTimeout(() => timeSavedToast.classList.add('hidden'), 400);
  }, 2500);
});

// ─── Export logic ─────────────────────────────
exportBtn.addEventListener('click', async () => {
  if (!currentData) return;
  const originalText = exportBtn.textContent;
  exportBtn.textContent = 'Exporting...';
  try {
    const res = await fetch('/export', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(currentData)
    });
    if (!res.ok) throw new Error('Export failed');
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'codepilot_report.md';
    a.click();
    window.URL.revokeObjectURL(url);
  } catch(e) {
    console.error(e);
    alert('Failed to export report');
  } finally {
    exportBtn.textContent = originalText;
  }
});

// ─── History logic ────────────────────────────
function loadHistory() {
  const history = JSON.parse(localStorage.getItem('codepilot_history') || '[]');
  if (history.length > 0) {
    historyPanel.classList.remove('hidden');
    historyChips.innerHTML = history.map((h, i) => `
      <button class="history-chip" onclick="window.loadHistoryItem(${i})">
        <span>⏱️</span> ${new Date(h.timestamp).toLocaleTimeString()} - ${h.meta.language}
      </button>
    `).join('');
  } else {
    historyPanel.classList.add('hidden');
  }
}

window.loadHistoryItem = function(index) {
  const history = JSON.parse(localStorage.getItem('codepilot_history') || '[]');
  const item = history[index];
  if (item) {
    codeInput.value = item.code || '';
    updateLineNumbers();
    currentData = item;
    renderResults(item);
    showState('results');
  }
};

function saveToHistory(data) {
  let history = JSON.parse(localStorage.getItem('codepilot_history') || '[]');
  const snapshot = { ...data, timestamp: Date.now() };
  history.unshift(snapshot);
  history = history.slice(0, 3);
  localStorage.setItem('codepilot_history', JSON.stringify(history));
  loadHistory();
}

(async () => {
  updateLineNumbers();
  updateCharCount();
  showState('empty');
  loadHistory();
  await loadSamples();
})();

// ─── Explain Fix Logic ────────────────────────
window.explainFix = function(index, category, btn) {
  const map = { bugs: currentData.bugs, security: currentData.security, smells: currentData.smells, suggestions: currentData.suggestions };
  const item = map[category][index];
  const contentDiv = btn.nextElementSibling;
  
  if (btn.classList.contains('active')) {
     contentDiv.classList.add('hidden');
     btn.classList.remove('active');
     return;
  }
  
  if (contentDiv.innerHTML) {
     contentDiv.classList.remove('hidden');
     btn.classList.add('active');
     return;
  }
  
  btn.textContent = '🎓 Explaining...';
  btn.disabled = true;
  
  fetch('/explain', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      code: currentData.code,
      title: item.title,
      description: item.description,
      fix: item.fix
    })
  })
  .then(r => r.json())
  .then(d => {
    btn.textContent = '🎓 Explain Fix';
    btn.classList.add('active');
    btn.disabled = false;
    contentDiv.innerHTML = `<strong style="color:var(--accent)"><span style="font-size:1.2rem; display:block; margin-bottom:8px;">👨‍🏫 Mentor Note:</span></strong>${escHtml(d.explanation).replace(/\\n/g, '<br>').replace(/\\n/g, '<br>')}`;
    contentDiv.classList.remove('hidden');
  })
  .catch(e => {
    btn.textContent = '🎓 Explain Fix';
    btn.disabled = false;
    alert('Explain failed');
  });
};

// ─── Generate Tests Logic ─────────────────────
window.generateTests = function() {
  const btn = document.querySelector('.btn-generate-tests');
  const container = document.getElementById('testsContainer');
  btn.textContent = 'Generating...';
  btn.disabled = true;
  
  fetch('/generate_tests', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: currentData.fix_code || currentData.code })
  })
  .then(r => r.json())
  .then(d => {
    currentData.generated_tests = d.tests;
    btn.parentElement.classList.add('hidden');
    container.innerHTML = `<div class="tests-content fix-code prism-code"><pre><code class="language-javascript">${escHtml(d.tests)}</code></pre></div>`;
    if (typeof Prism !== 'undefined') Prism.highlightAllUnder(container);
  })
  .catch(e => {
    btn.textContent = 'Generate Test Cases';
    btn.disabled = false;
    alert('Failed to generate tests');
  });
};


// ─── Run Code via Piston API (routed through Flask /execute) ─────────────────
if (document.getElementById('runCodeBtn')) {
  document.getElementById('runCodeBtn').addEventListener('click', async () => {
    const code = codeInput.value;
    if (!code) return;

    let lang = languageSelect.value;
    if (lang === 'Auto-detect' && currentData && currentData.language) lang = currentData.language;

    const btn = document.getElementById('runCodeBtn');
    const orig = btn.innerHTML;
    btn.innerHTML = '⏳ Running...';
    btn.disabled = true;

    const panel = document.getElementById('execPanel');
    const outPre = document.getElementById('execOutput');
    panel.classList.remove('hidden');
    outPre.textContent = '🚀 Executing via Piston API…';

    try {
      const res = await fetch('/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, language: lang.toLowerCase() })
      });

      const d = await res.json();

      if (d.error) {
        outPre.textContent = '❌ Error: ' + d.error;
      } else {
        const langLabel = d.language_used ? `[${d.language_used} ${d.version}]` : '';
        const exitLabel = d.exit_code !== undefined ? `  exit: ${d.exit_code}` : '';
        outPre.textContent =
          `${langLabel}${exitLabel}\n` +
          '─'.repeat(40) + '\n' +
          (d.output || 'No output produced.');
      }
    } catch (e) {
      outPre.textContent = '❌ Execution failed: ' + e.message;
    }

    btn.innerHTML = orig;
    btn.disabled = false;
  });
}
