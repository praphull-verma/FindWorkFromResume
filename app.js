/* ============================================
   ResumePilot v2 — Frontend Application
   ============================================ */

const API = '';
const STORAGE_KEY = 'resumePilotV2';

// ── State ──
let state = loadState();
let resumeFilePayload = null;

// ── DOM Elements ──
const $ = (id) => document.getElementById(id);
const $$ = (sel) => document.querySelectorAll(sel);

// ── Initialize ──
document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  hydrateForm();
  bindTabs();
  bindProfileEvents();
  bindSearchEvents();
  bindIntelligenceEvents();
  refreshAll();
  bindSidebar();
  renderAll();
  requestNotificationPermission();
});

// ── Theme Management ──
function initTheme() {
  const saved = localStorage.getItem('rp-theme');
  const isLight = saved === 'light' || (!saved && window.matchMedia('(prefers-color-scheme: light)').matches);
  
  if (isLight) {
    document.documentElement.setAttribute('data-theme', 'light');
    $('themeToggleBtn').innerHTML = '<span style="font-size: 1.1rem; margin-right: 8px;">🌙</span> <span class="theme-label">Dark Mode</span>';
  } else {
    document.documentElement.removeAttribute('data-theme');
    $('themeToggleBtn').innerHTML = '<span style="font-size: 1.1rem; margin-right: 8px;">☀️</span> <span class="theme-label">Light Mode</span>';
  }

  $('themeToggleBtn').addEventListener('click', () => {
    const isCurrentlyLight = document.documentElement.getAttribute('data-theme') === 'light';
    if (isCurrentlyLight) {
      document.documentElement.removeAttribute('data-theme');
      localStorage.setItem('rp-theme', 'dark');
      $('themeToggleBtn').innerHTML = '<span style="font-size: 1.1rem; margin-right: 8px;">☀️</span> <span class="theme-label">Light Mode</span>';
    } else {
      document.documentElement.setAttribute('data-theme', 'light');
      localStorage.setItem('rp-theme', 'light');
      $('themeToggleBtn').innerHTML = '<span style="font-size: 1.1rem; margin-right: 8px;">🌙</span> <span class="theme-label">Dark Mode</span>';
    }
  });
}

// ── Sidebar Toggle ──
function bindSidebar() {
  const btn = $('sidebarToggleBtn');
  const sidebar = document.querySelector('.sidebar');
  if (btn && sidebar) {
    btn.addEventListener('click', () => {
      sidebar.classList.toggle('collapsed');
      document.querySelector('.app-shell').classList.toggle('sidebar-collapsed', sidebar.classList.contains('collapsed'));
      localStorage.setItem('rp-sidebar', sidebar.classList.contains('collapsed') ? '1' : '0');
    });
    if (localStorage.getItem('rp-sidebar') === '1') {
      sidebar.classList.add('collapsed');
      document.querySelector('.app-shell').classList.add('sidebar-collapsed');
    }
  }
}

// ══════════════════════════════════════════════
//  TABS
// ══════════════════════════════════════════════
function bindTabs() {
  $$('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab;
      $$('.tab-btn').forEach(b => b.classList.remove('active'));
      $$('.tab-content').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      const panel = $(`panel-${tab}`);
      if (panel) panel.classList.add('active');

      // Lazy load data for tabs
      if (tab === 'search') renderJobs();
      if (tab === 'drafts') renderDrafts();
      if (tab === 'applications') { renderApplications(); loadQueueStatus(); }
      if (tab === 'activity') { loadLogs(); loadRuns(); }
      if (tab === 'settings') loadSchedulerStatus();
    });
  });
}

// ══════════════════════════════════════════════
//  PROFILE TAB
// ══════════════════════════════════════════════
function bindProfileEvents() {
  $('parseBtn').addEventListener('click', analyzeResume);
  $('saveProfileBtn').addEventListener('click', saveProfile);
  $('loadDemoBtn').addEventListener('click', loadDemo);

  $('resumeFile').addEventListener('change', async () => {
    const file = $('resumeFile').files?.[0];
    if (!file) return;
    resumeFilePayload = await readFileAsPayload(file);
    if (file.name.toLowerCase().endsWith('.pdf')) {
      await analyzeResume();
    } else {
      $('resumeInput').value = await file.text();
      state.resumeText = $('resumeInput').value;
      persistState();
    }
  });

  $('resumeInput').addEventListener('input', debounce(() => {
    state.resumeText = $('resumeInput').value;
    persistState();
  }, 300));
}

async function analyzeResume() {
  const resumeText = $('resumeInput').value.trim();
  setStatus('parseStatus', 'Analyzing resume...', '');

  try {
    const res = await apiPost('/api/resume/analyze', {
      resumeText,
      resumeFile: resumeFilePayload,
      profile: readPreferences()
    });

    state.parsedProfile = res.parsedProfile;
    state.profile = res.profile;
    state.matchedJobs = res.matchedJobs || [];
    if (res.resumeText) {
      state.resumeText = res.resumeText;
      $('resumeInput').value = res.resumeText;
    }

    renderProfileResults(res);
    setStatus('parseStatus', `Parsed ${res.parsedProfile.skills?.length || 0} skills from ${res.parsedProfile.name}`, 'good');
    toast(`Resume analyzed — ${res.parsedProfile.skills?.length || 0} skills found`, 'success');
    persistState();
    updateMetrics();
  } catch (err) {
    setStatus('parseStatus', `Analysis failed: ${err.message}`, 'error');
    toast('Resume analysis failed', 'error');
  }
}

function saveProfile() {
  state.profilePrefs = readPreferences();
  persistState();
  toast('Profile preferences saved', 'success');
  setStatus('parseStatus', 'Profile saved.', 'good');
}

function loadDemo() {
  $('resumeInput').value = demoResume();
  $('targetRole').value = 'Frontend Engineer';
  $('location').value = 'Remote';
  $('experience').value = '6';
  $('desiredSkills').value = 'React, TypeScript, Testing, Tailwind';
  $('workMode').value = 'remote';
  resumeFilePayload = null;
  state.resumeText = $('resumeInput').value;
  analyzeResume();
}

function renderProfileResults(data) {
  const area = $('profileResultsArea');
  area.style.display = '';

  // Strength meter
  if (data.strength) {
    $('strengthBar').style.width = data.strength.score + '%';
    $('strengthLabel').textContent = data.strength.score + '% — ' + data.strength.level;
    $('strengthMissing').innerHTML = data.strength.missing.length > 0
      ? '<strong>To improve:</strong> ' + data.strength.missing.map(m => `<span class="tag missing">${esc(m)}</span>`).join(' ')
      : '<span style="color: var(--success)">Profile is strong!</span>';
  }

  // Keyword Coverage
  if (data.parsedProfile && data.parsedProfile.skills) {
    const skills = data.parsedProfile.skills;
    const prefSkills = (state.profilePrefs.skills || []).map(s => s.toLowerCase());
    
    let html = '';
    if (skills.length === 0) {
      html = '<div class="status-msg">No skills detected.</div>';
    } else {
      html = '<div style="display: flex; flex-wrap: wrap; gap: 6px;">';
      skills.forEach(skill => {
        const isTarget = prefSkills.includes(skill.toLowerCase());
        const style = isTarget ? 'background: var(--success-glow); color: var(--success); border-color: var(--success);' : '';
        html += `<span class="tag" style="${style}">${esc(skill)}</span>`;
      });
      html += '</div>';
      
      if (prefSkills.length > 0) {
        const missing = prefSkills.filter(ps => !skills.map(s=>s.toLowerCase()).includes(ps));
        if (missing.length > 0) {
          html += '<div style="margin-top: 12px; font-size: 0.8rem; color: var(--text-secondary);"><strong>Missing Target Skills:</strong></div>';
          html += '<div style="display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px;">';
          missing.forEach(m => {
            html += `<span class="tag missing" style="background: var(--danger-glow); color: var(--danger); border-color: var(--danger);">${esc(m)}</span>`;
          });
          html += '</div>';
        }
      }
    }
    $('keywordCoverageArea').innerHTML = html;
  }

  // Parsed profile
  $('parsedProfile').textContent = JSON.stringify(data.parsedProfile, null, 2);
}

// ══════════════════════════════════════════════
//  JOB SEARCH TAB
// ══════════════════════════════════════════════
function bindSearchEvents() {
  $('searchJobsBtn').addEventListener('click', searchJobs);
  $('scanNowBtn').addEventListener('click', runFullScan);
  
  const resetLimitAndRender = () => {
    state.renderLimit = 50;
    renderJobs();
  };
  
  $('jobFilter').addEventListener('input', debounce(resetLimitAndRender, 200));
  $('jobFilter').addEventListener('search', resetLimitAndRender);
  $('jobFilter').addEventListener('change', resetLimitAndRender);
  $('searchRole').addEventListener('keypress', e => { if (e.key === 'Enter') searchJobs(); });
}

async function searchJobs() {
  setStatus('searchStatus', 'Searching across all sources...', '');
  $('jobsList').innerHTML = '<div class="empty-state"><div class="skeleton" style="height:80px;margin-bottom:10px"></div><div class="skeleton" style="height:80px;margin-bottom:10px"></div><div class="skeleton" style="height:80px"></div></div>';

  try {
    const res = await apiPost('/api/jobs/search', {
      role: $('searchRole').value.trim(),
      location: $('searchLocation').value.trim(),
      remote: $('searchRemote').checked,
      keywords: $('searchKeywords').value.trim(),
      recency: 30
    });

    $('searchJobsBtn').textContent = 'Search Jobs';
    $('searchJobsBtn').disabled = false;

    state.searchResults = res.jobs || [];
    state.searchSources = res.sources || [];
    state.renderLimit = 50; // Reset limit on new search
    persistState();
    renderSourcesSummary(res.sources);
    renderJobs();

    const stats = res.stats || {};
    setStatus('searchStatus',
      `Found ${res.jobs?.length || 0} jobs from ${res.sources?.length || 0} sources` +
      (res.fromCache ? ' (cached)' : ` — ${stats.rawFetched || 0} fetched, ${stats.deduplicated || 0} unique`),
      'good'
    );
    toast(`Found ${res.jobs?.length || 0} jobs`, 'success');
    updateMetrics();
  } catch (err) {
    setStatus('searchStatus', `Search failed: ${err.message}`, 'error');
    toast('Job search failed', 'error');
    $('jobsList').innerHTML = '<div class="empty-state"><div class="empty-icon">⚠️</div><p>Search failed. Check your connection and try again.</p></div>';
  }
}

async function runFullScan() {
  toast('Running full job scan...', 'info');
  try {
    const res = await apiPost('/api/scan', {});
    if (res.skipped) {
      toast('Scan skipped — configure your profile first', 'error');
      return;
    }
    toast(`Scan complete: ${res.stats?.topMatches || 0} matches, ${res.stats?.autoDrafted || 0} auto-drafted`, 'success');
    sendNotification('ResumePilot Scan Complete', `Found ${res.stats?.topMatches || 0} matching jobs`);
    // Refresh job list
    state.searchResults = res.topJobs || [];
    renderJobs();
  } catch (err) {
    toast(`Scan failed: ${err.message}`, 'error');
  }
}

function renderSourcesSummary(sources) {
  const el = $('sourcesSummary');
  if (!sources || sources.length === 0) { el.innerHTML = ''; return; }
  el.innerHTML = sources.map(s =>
    `<span class="source-chip ${s.status}">${esc(s.name)}: ${s.count} (${s.elapsed}ms)</span>`
  ).join('');
}

function renderJobs() {
  const filter = ($('jobFilter').value || '').toLowerCase();
  let jobs = state.searchResults || state.matchedJobs || [];

  // Sort by holistic backend score (factors in skills, title, location, seniority)
  jobs = [...jobs].sort((a, b) => (b.score || 0) - (a.score || 0));

  if (filter) {
    jobs = jobs.filter(j =>
      (j.title || '').toLowerCase().includes(filter) ||
      (j.company || '').toLowerCase().includes(filter) ||
      (j.source || '').toLowerCase().includes(filter) ||
      (j.requiredSkills || j.skills || []).some(s => s.toLowerCase().includes(filter))
    );
  }

  if (jobs.length === 0) {
    $('jobsList').innerHTML = '<div class="empty-state"><div class="empty-icon">🔍</div><p>No jobs found. Try searching or adjusting your filters.</p></div>';
    return;
  }

  const limit = state.renderLimit || 50;
  const jobsToRender = jobs.slice(0, limit);

  $('jobsList').innerHTML = jobsToRender.map(job => {
    const score = job.score || 0;
    const scoreClass = score >= 70 ? 'score-high' : score >= 45 ? 'score-mid' : 'score-low';
    const skills = job.requiredSkills || job.skills || [];
    const matchedSkills = job.matchedSkills || [];
    const missingSkills = job.missingSkills || [];
    const explanation = job.explanation;

    return `
      <article class="job-card" data-job-id="${esc(job.id)}">
        <div class="job-card-top">
          <div>
            <h4>${esc(job.title)}</h4>
            <div class="meta">${esc(job.company)} · ${esc(job.source || '')} · ${esc(job.location || '')}${job.salary ? ' · ' + esc(job.salary) : ''}</div>
          </div>
          <span class="score-badge ${scoreClass}">${score}%</span>
        </div>
        <p style="font-size:0.84rem;color:var(--text-secondary)">${esc((job.description || '').slice(0, 200))}${(job.description || '').length > 200 ? '...' : ''}</p>
        <div class="tag-row">
          ${matchedSkills.slice(0, 6).map(s => `<span class="tag matched">${esc(s)}</span>`).join('')}
          ${missingSkills.slice(0, 4).map(s => `<span class="tag missing">${esc(s)}</span>`).join('')}
          ${skills.filter(s => !matchedSkills.map(m=>m.toLowerCase()).includes(s.toLowerCase()) && !missingSkills.map(m=>m.toLowerCase()).includes(s.toLowerCase())).slice(0, 3).map(s => `<span class="tag">${esc(s)}</span>`).join('')}
          ${job.source ? `<span class="tag source">${esc(job.source)}</span>` : ''}
        </div>
        ${explanation ? `
          <div class="explanation-text">
            ${(explanation.reasons || []).map(r => `<span class="reason">✓ ${esc(r)}</span>`).join('<br>')}
            ${(explanation.warnings || []).map(w => `<span class="warning">⚠ ${esc(w)}</span>`).join('<br>')}
          </div>
        ` : ''}
        <div class="action-row">
          ${(job.applicationUrl || job.url) ? `<a href="#" onclick="window.trackAndApply(event, '${esc(job.applicationUrl || job.url)}', '${encodeURIComponent(job.title || '')}', '${encodeURIComponent(job.company || '')}', '${encodeURIComponent(job.location || '')}')" class="btn btn-success btn-sm apply-link">Apply 🚀</a>` : ''}
          <button class="btn btn-primary btn-sm draft-btn" data-job-id="${esc(job.id)}">Draft Application</button>
          <button class="btn btn-secondary btn-sm save-btn" data-job-id="${esc(job.id)}">Save to Queue</button>
          ${job.url && job.url !== job.applicationUrl ? `<a href="${esc(job.url)}" target="_blank" rel="noopener" class="btn btn-ghost btn-sm">View Job ↗</a>` : ''}
        </div>
      </article>`;
  }).join('');

  // Bind events
  $$('.draft-btn').forEach(btn => btn.addEventListener('click', e => { e.stopPropagation(); draftApplication(btn.dataset.jobId); }));
  $$('.save-btn').forEach(btn => btn.addEventListener('click', e => { e.stopPropagation(); saveToQueue(btn.dataset.jobId); }));

  // Add Load More button if there are more jobs
  if (jobs.length > limit) {
    const loadMoreDiv = document.createElement('div');
    loadMoreDiv.style.textAlign = 'center';
    loadMoreDiv.style.marginTop = '20px';
    loadMoreDiv.innerHTML = `<button class="btn btn-secondary" id="loadMoreJobsBtn">Load More Jobs (${jobs.length - limit} remaining)</button>`;
    $('jobsList').appendChild(loadMoreDiv);
    
    $('loadMoreJobsBtn').addEventListener('click', () => {
      state.renderLimit = limit + 50;
      renderJobs();
    });
  }

  $$('.job-card').forEach(card => card.addEventListener('click', () => openJobDrawer(card.dataset.jobId)));

  updateMetrics();
}

// ══════════════════════════════════════════════
//  DRAFTS
// ══════════════════════════════════════════════
async function draftApplication(jobId) {
  toast('Generating draft...', 'info');
  try {
    const res = await apiPost('/api/drafts', { jobId });
    const draft = res.draft;

    // Create application record
    const jobs = state.searchResults || state.matchedJobs || [];
    const job = jobs.find(j => j.id === jobId);

    await apiPost('/api/applications', {
      id: `app-${Date.now()}`,
      status: 'Draft ready',
      jobId,
      job: job || { id: jobId },
      draft
    });

    toast(`Draft created for ${draft.jobTitle}`, 'success');
    sendNotification('Draft Ready', `Application draft for ${draft.jobTitle} at ${draft.jobCompany}`);
    renderDrafts();
    updateMetrics();
  } catch (err) {
    toast(`Draft failed: ${err.message}`, 'error');
  }
}

async function saveToQueue(jobId) {
  const jobs = state.searchResults || state.matchedJobs || [];
  const job = jobs.find(j => j.id === jobId);
  if (!job) return;

  try {
    await apiPost('/api/applications', {
      id: `app-${Date.now()}`,
      status: 'Reviewed',
      jobId,
      job
    });
    toast(`${job.title} saved to queue`, 'success');
    updateMetrics();
  } catch (err) {
    toast(`Save failed: ${err.message}`, 'error');
  }
}

async function renderDrafts() {
  try {
    const res = await apiGet('/api/drafts');
    const drafts = res.drafts || [];
    const el = $('draftsList');

    if (drafts.length === 0) {
      el.innerHTML = '<div class="empty-state"><div class="empty-icon">📝</div><p>No drafts yet. Click "Draft Application" on a job to generate one.</p></div>';
      return;
    }

    el.innerHTML = drafts.map(draft => `
      <article class="draft-card" data-draft-id="${esc(draft.id)}">
        <div class="draft-card-header">
          <div>
            <h4>${esc(draft.jobTitle || '')} at ${esc(draft.jobCompany || '')}</h4>
            <div class="meta">Version ${draft.version || 1} · ${esc(draft.status || 'generated')} · ${formatDate(draft.updatedAt)}</div>
          </div>
          <button class="btn btn-danger btn-sm delete-draft-btn" data-draft-id="${esc(draft.id)}" title="Delete draft">✕ Delete</button>
        </div>

        <div class="draft-section">
          <strong>Tailored Summary</strong>
          <p>${esc(draft.summary || '')}</p>
        </div>

        <div class="draft-section">
          <strong>Key Talking Points</strong>
          <ul>${(draft.bulletPoints || []).map(b => `<li>${esc(b)}</li>`).join('')}</ul>
        </div>

        <div class="draft-section">
          <strong>Cover Letter (${esc(draft.selectedCoverLetterStyle || 'conversational')})</strong>
          <p style="white-space:pre-wrap">${esc(draft.coverLetter?.[draft.selectedCoverLetterStyle || 'conversational'] || draft.coverLetter?.conversational || '')}</p>
        </div>

        ${draft.keywordSuggestions?.length > 0 ? `
          <div class="draft-section">
            <strong>Keyword Gaps</strong>
            <div class="tag-row">${draft.keywordSuggestions.slice(0, 8).map(k => `<span class="tag missing" title="${esc(k.suggestion)}">${esc(k.keyword)}</span>`).join('')}</div>
          </div>
        ` : ''}

        ${draft.checklist ? `
          <div class="draft-section">
            <strong>Checklist</strong>
            <ul>${draft.checklist.map(c => `<li style="color:${c.done ? 'var(--success)' : 'var(--warning)'}">${c.done ? '✅' : '⬜'} ${esc(c.item)} ${c.detail ? `(${esc(c.detail)})` : ''}</li>`).join('')}</ul>
          </div>
        ` : ''}
      </article>
    `).join('');

    // Bind delete buttons
    $$('.delete-draft-btn').forEach(btn => btn.addEventListener('click', e => {
      e.stopPropagation();
      deleteDraft(btn.dataset.draftId);
    }));
  } catch (err) {
    $('draftsList').innerHTML = `<div class="empty-state"><p>Failed to load drafts: ${esc(err.message)}</p></div>`;
  }
}

async function deleteDraft(draftId) {
  if (!confirm('Delete this draft?')) return;
  try {
    await apiDelete(`/api/drafts/${encodeURIComponent(draftId)}`);
    toast('Draft deleted', 'success');
    renderDrafts();
    updateMetrics();
  } catch (err) {
    toast(`Delete failed: ${err.message}`, 'error');
  }
}

// ══════════════════════════════════════════════
//  APPLICATIONS / QUEUE
// ══════════════════════════════════════════════
function bindApplicationEvents() {
  $('addManualAppBtn').addEventListener('click', () => {
    $('manualAppModal').style.display = 'block';
  });
  $('closeModalBtn').addEventListener('click', () => {
    $('manualAppModal').style.display = 'none';
  });
  $('manualAppForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    await addManualApplication();
  });
  $('clearAppsBtn').addEventListener('click', clearApplications);
}

async function addManualApplication() {
  const payload = {
    isManual: true,
    job: {
      id: 'manual-' + Date.now(),
      title: $('manualTitle').value,
      company: $('manualCompany').value,
      applicationUrl: $('manualUrl').value
    },
    status: $('manualStatus').value,
    notes: $('manualNotes').value
  };
  try {
    await apiPost('/api/applications', payload);
    $('manualAppModal').style.display = 'none';
    $('manualAppForm').reset();
    toast('Application added', 'success');
    renderApplications();
    loadQueueStatus();
  } catch (err) {
    toast(`Failed to add application: ${err.message}`, 'error');
  }
}

async function renderApplications() {
  try {
    const res = await apiGet('/api/applications');
    let apps = res.applications || [];
    
    // Hide legacy queue items that haven't been applied to
    apps = apps.filter(a => a.status !== 'Draft ready' && a.status !== 'Reviewed' && a.status !== 'Queued');
    
    // Map legacy 'Submitted' to 'Applied'
    apps.forEach(a => {
      if (a.status === 'Submitted' || a.status === 'applied') a.status = 'Applied';
      if (a.status === 'wishlist') a.status = 'Wishlist';
    });

    const el = $('applicationsList');

    if (apps.length === 0) {
      el.innerHTML = '<div class="empty-state"><div class="empty-icon">📋</div><p>No applications yet.</p></div>';
      return;
    }

    const columns = [
      { id: 'Wishlist', title: 'Wishlist' },
      { id: 'Applied', title: 'Applied' },
      { id: 'Interviewing', title: 'Interview' },
      { id: 'Offer', title: 'Offer' },
      { id: 'Rejected', title: 'Rejected' }
    ];

    let html = '<div class="kanban-board">';
    
    columns.forEach(col => {
      const colApps = apps.filter(a => a.status === col.id);
      html += `
        <div class="kanban-column" data-status="${col.id}">
          <div class="kanban-header">
            <h3>${col.title} <span class="badge">${colApps.length}</span></h3>
          </div>
          <div class="kanban-cards">
            ${colApps.map(app => {
              const statusClass = getStatusClass(app.status);
              return `
                <article class="kanban-card app-card" draggable="true" data-id="${esc(app.id)}">
                  <div class="card-content">
                    <strong class="job-title">${esc(app.job?.title || app.jobId || 'Unknown')}</strong>
                    <div class="job-meta">${esc(app.job?.company || '')} · ${formatDate(app.createdAt)}</div>
                  </div>
                  ${app.draft?.summary ? `<div class="job-meta-snippet">${esc(app.draft.summary.slice(0, 100))}...</div>` : ''}
                  <div class="card-actions">
                    ${app.status === 'Wishlist' || app.status === 'Applied' ? `<button class="btn btn-primary btn-sm submit-app-btn" data-id="${esc(app.id)}">Submit</button>` : ''}
                    <button class="btn btn-ghost btn-sm delete-app-btn" data-id="${esc(app.id)}" title="Delete">✕</button>
                  </div>
                </article>`;
            }).join('')}
          </div>
        </div>`;
    });

    html += '</div>';
    el.innerHTML = html;

    // Bind events
    $$('.submit-app-btn').forEach(btn => btn.addEventListener('click', () => submitApp(btn.dataset.id)));
    $$('.delete-app-btn').forEach(btn => btn.addEventListener('click', () => deleteApplication(btn.dataset.id)));
    
    // Bind drag and drop
    $$('.kanban-card').forEach(card => {
      card.addEventListener('dragstart', (e) => {
        e.dataTransfer.setData('text/plain', card.dataset.id);
        card.classList.add('dragging');
      });
      card.addEventListener('dragend', () => {
        card.classList.remove('dragging');
      });
    });

    $$('.kanban-column').forEach(col => {
      col.addEventListener('dragover', (e) => {
        e.preventDefault(); // Necessary to allow dropping
        col.classList.add('drag-over');
      });
      col.addEventListener('dragleave', () => {
        col.classList.remove('drag-over');
      });
      col.addEventListener('drop', async (e) => {
        e.preventDefault();
        col.classList.remove('drag-over');
        const appId = e.dataTransfer.getData('text/plain');
        const newStatus = col.dataset.status;
        if (appId && newStatus) {
          // Update UI optimistically
          const card = document.querySelector(`.kanban-card[data-id="${appId}"]`);
          if (card) col.querySelector('.kanban-cards').appendChild(card);
          // Fire existing backend logic
          await updateAppStatus(appId, newStatus);
          // Reload to sync state and badge counts
          renderApplications();
          loadQueueStatus();
        }
      });
    });
  } catch (err) {
    $('applicationsList').innerHTML = `<div class="empty-state"><p>Failed to load: ${esc(err.message)}</p></div>`;
  }
}

async function loadQueueStatus() {
  try {
    const res = await apiGet('/api/tracker-stats');
    $('queueStats').innerHTML = `
      <div class="queue-stat"><strong>${res.wishlist || 0}</strong><span>Wishlist</span></div>
      <div class="queue-stat"><strong>${res.applied || 0}</strong><span>Applied</span></div>
      <div class="queue-stat"><strong>${res.interviewing || 0}</strong><span>Interviewing</span></div>
      <div class="queue-stat" style="color:var(--success)"><strong>${res.offer || 0}</strong><span>Offers</span></div>
      <div class="queue-stat" style="color:var(--danger)"><strong>${res.rejected || 0}</strong><span>Rejected</span></div>
    `;
    const badge = $('queueBadge');
    const count = (res.interviewing || 0) + (res.offer || 0);
    badge.textContent = count;
    badge.style.display = count > 0 ? '' : 'none';
  } catch {}
}

async function submitApp(appId) {
  const portalConfig = readPortalConfig();
  const profile = state.parsedProfile || state.profile || {};

  // Auto-populate applicationUrl from the job data if the manual field is empty
  let applicationUrl = portalConfig.applicationUrl;
  if (!applicationUrl) {
    try {
      const appRes = await apiGet(`/api/applications`);
      const app = (appRes.applications || []).find(a => a.id === appId);
      if (app?.job?.applicationUrl) applicationUrl = app.job.applicationUrl;
      else if (app?.job?.url) applicationUrl = app.job.url;
    } catch {}
  }

  toast('Submitting application...', 'info');
  try {
    const res = await apiPost(`/api/applications/${encodeURIComponent(appId)}/submit`, {
      applicationUrl,
      loginUrl: portalConfig.loginUrl,
      credentials: portalConfig.credentials,
      selectors: portalConfig.selectors,
      applicant: {
        name: profile.name,
        email: profile.email,
        phone: profile.phone,
        location: profile.location || '',
        linkedin: (profile.links || []).find(l => l.type === 'linkedin')?.url || '',
        website: (profile.links || []).find(l => l.type === 'portfolio' || l.type === 'github')?.url || '',
        coverLetter: '',
        salary: profile.salaryRange || '',
        startDate: profile.noticePeriod || ''
      },
      resumeFile: resumeFilePayload,
      resumeText: state.resumeText || '',
      mode: 'submit'
    });

    if (res.result?.paused) {
      showModal('Manual Action Required', res.result.pauseReason, res.result.screenshot);
    } else if (res.result?.submitted) {
      toast('Application submitted!', 'success');
      sendNotification('Application Submitted', `Successfully submitted via portal automation`);
    } else {
      toast(`Submission result: ${res.result?.message || 'Unknown'}`, 'info');
    }

    renderApplications();
    loadQueueStatus();
  } catch (err) {
    toast(`Submission failed: ${err.message}`, 'error');
  }
}

// queue processing removed for manual tracker logic

async function deleteApplication(appId) {
  if (!confirm('Permanently delete this application?')) return;
  try {
    await apiDelete(`/api/applications/${encodeURIComponent(appId)}`);
    toast('Application deleted', 'success');
    renderApplications();
    loadQueueStatus();
  } catch (err) {
    toast(`Delete failed: ${err.message}`, 'error');
  }
}

async function updateAppStatus(appId, status) {
  try {
    await apiPatch(`/api/applications/${encodeURIComponent(appId)}/status`, { status });
  } catch {}
}

async function clearApplications() {
  if (!confirm('Clear all applications?')) return;
  // There's no bulk delete API, so we'll just reload
  toast('Applications cleared from view', 'info');
}

// ══════════════════════════════════════════════
//  ACTIVITY TAB
// ══════════════════════════════════════════════
async function loadLogs() {
  try {
    const res = await apiGet('/api/logs?limit=50');
    const logs = res.logs || [];
    $('activityLog').innerHTML = logs.length === 0
      ? '<div class="empty-state"><p>No activity yet.</p></div>'
      : logs.map(log => `
          <div class="log-entry">
            <span class="log-time">${formatDate(log.timestamp)}</span>
            <span class="log-action">${esc(log.action)}</span>
            <span class="log-module">${esc(log.module)}</span>
            <span class="log-details">${esc(JSON.stringify(log.details || {}).slice(0, 120))}</span>
          </div>
        `).join('');
  } catch (err) {
    $('activityLog').innerHTML = `<div class="empty-state"><p>Failed to load logs</p></div>`;
  }
}

async function loadRuns() {
  try {
    const res = await apiGet('/api/runs?limit=10');
    const runs = res.runs || [];
    $('runsSummary').innerHTML = runs.length === 0
      ? ''
      : runs.map(run => `
          <div class="run-card">
            <div class="run-header">
              <strong>Scan ${formatDate(run.timestamp)}</strong>
              <span class="meta">${run.duration ? (run.duration / 1000).toFixed(1) + 's' : ''}</span>
            </div>
            <div class="run-stats">
              <span class="run-stat">Fetched: <strong>${run.stats?.totalFetched || 0}</strong></span>
              <span class="run-stat">Matches: <strong>${run.stats?.topMatches || 0}</strong></span>
              <span class="run-stat">Auto-drafted: <strong>${run.stats?.autoDrafted || 0}</strong></span>
            </div>
          </div>
        `).join('');
  } catch {}
}

// ══════════════════════════════════════════════
//  SETTINGS TAB
// ══════════════════════════════════════════════
function bindSettingsEvents() {
  $('saveSchedulerBtn').addEventListener('click', saveSchedulerSettings);
  $('exportBtn').addEventListener('click', exportData);
  $('importBtn').addEventListener('click', () => $('importFile').click());
  $('importFile').addEventListener('change', importData);
  $('refreshLogsBtn')?.addEventListener('click', () => { loadLogs(); loadRuns(); });
}

async function saveSchedulerSettings() {
  try {
    const res = await apiPost('/api/scan/configure', {
      scanEnabled: $('scanEnabled').checked,
      scanIntervalHours: Number($('scanInterval').value) || 6
    });
    toast('Scheduler settings saved', 'success');
    loadSchedulerStatus();
  } catch (err) {
    toast(`Save failed: ${err.message}`, 'error');
  }
}

async function loadSchedulerStatus() {
  try {
    const res = await apiGet('/api/scan/status');
    $('schedulerStatus').innerHTML = `Status: ${res.running ? '🟢 Running' : '⚪ Stopped'} · Scanning: ${res.scanning ? 'Yes' : 'No'}`;
    $('schedulerStatus').className = 'status-msg ' + (res.running ? 'good' : '');

    // Load settings
    const settings = await apiGet('/api/settings');
    if (settings.settings) {
      $('scanEnabled').checked = settings.settings.scanEnabled || false;
      $('scanInterval').value = settings.settings.scanIntervalHours || 6;
    }
  } catch {}
}

async function exportData() {
  try {
    const res = await apiPost('/api/export', {});
    const blob = new Blob([JSON.stringify(res, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `resumepilot-backup-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast('Data exported', 'success');
  } catch (err) {
    toast(`Export failed: ${err.message}`, 'error');
  }
}

async function importData() {
  const file = $('importFile').files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const data = JSON.parse(text);
    const res = await apiPost('/api/import', data);
    toast(`Data imported: ${res.imported?.join(', ')}`, 'success');
  } catch (err) {
    toast(`Import failed: ${err.message}`, 'error');
  }
}

// ══════════════════════════════════════════════
//  JOB DRAWER
// ══════════════════════════════════════════════
function bindDrawer() {
  $('drawerClose').addEventListener('click', closeDrawer);
  $('drawerOverlay').addEventListener('click', closeDrawer);
}

function openJobDrawer(jobId) {
  const jobs = state.searchResults || state.matchedJobs || [];
  const job = jobs.find(j => j.id === jobId);
  if (!job) return;

  const explanation = job.explanation;
  $('drawerContent').innerHTML = `
    <h2 style="margin-bottom:4px">${esc(job.title)}</h2>
    <div class="meta" style="margin-bottom:16px">${esc(job.company)} · ${esc(job.location || '')} · ${esc(job.source || '')}</div>

    ${job.score !== undefined ? `<div style="margin-bottom:16px"><span class="score-badge ${job.score >= 70 ? 'score-high' : job.score >= 45 ? 'score-mid' : 'score-low'}" style="font-size:1rem;padding:8px 16px">${job.score}% match</span></div>` : ''}

    ${explanation ? `
      <div class="card" style="margin-bottom:14px">
        <h3>Match Analysis</h3>
        <p style="font-weight:700;margin-bottom:8px">${esc(explanation.assessment || '')}</p>
        ${(explanation.reasons || []).map(r => `<div style="color:var(--success);font-size:0.85rem">✓ ${esc(r)}</div>`).join('')}
        ${(explanation.warnings || []).map(w => `<div style="color:var(--warning);font-size:0.85rem;margin-top:4px">⚠ ${esc(w)}</div>`).join('')}
      </div>
    ` : ''}

    ${job.salary ? `<div class="meta"><strong>Salary:</strong> ${esc(job.salary)}</div>` : ''}

    <div class="card" style="margin-bottom:14px">
      <h3>Skills</h3>
      <div class="tag-row">
        ${(job.matchedSkills || []).map(s => `<span class="tag matched">${esc(s)}</span>`).join('')}
        ${(job.missingSkills || []).map(s => `<span class="tag missing">${esc(s)}</span>`).join('')}
      </div>
    </div>

    <div class="card" style="margin-bottom:14px">
      <h3>Description</h3>
      <p style="font-size:0.85rem;color:var(--text-secondary);white-space:pre-wrap;line-height:1.7">${esc(job.description || 'No description available')}</p>
    </div>

    <div class="action-row">
      <button class="btn btn-primary drawer-draft-btn" data-job-id="${esc(job.id)}">Draft Application</button>
      ${job.url ? `<a href="${esc(job.url)}" target="_blank" rel="noopener" class="btn btn-secondary">View Original ↗</a>` : ''}
      ${job.applicationUrl ? `<a href="${esc(job.applicationUrl)}" target="_blank" rel="noopener" class="btn btn-ghost">Apply Directly ↗</a>` : ''}
    </div>
  `;

  $$('.drawer-draft-btn').forEach(btn => btn.addEventListener('click', () => {
    draftApplication(btn.dataset.jobId);
    closeDrawer();
  }));

  $('jobDrawer').classList.add('open');
  $('drawerOverlay').classList.add('open');
}

function closeDrawer() {
  $('jobDrawer').classList.remove('open');
  $('drawerOverlay').classList.remove('open');
}

// ══════════════════════════════════════════════
//  MODAL
// ══════════════════════════════════════════════
function showModal(title, message, screenshot) {
  $('modalTitle').textContent = title;
  $('modalMessage').textContent = message;
  const img = $('modalScreenshot');
  if (screenshot) { img.src = screenshot; img.style.display = ''; }
  else img.style.display = 'none';
  $('modalOverlay').classList.add('open');
  $('modalDone').onclick = () => $('modalOverlay').classList.remove('open');
  $('modalCancel').onclick = () => $('modalOverlay').classList.remove('open');
}

// ══════════════════════════════════════════════
//  NOTIFICATIONS
// ══════════════════════════════════════════════
function requestNotificationPermission() {
  if ('Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission();
  }
}

function sendNotification(title, body) {
  if ('Notification' in window && Notification.permission === 'granted') {
    new Notification(title, { body, icon: '◆' });
  }
}

function toast(message, type = 'info') {
  const container = $('toastContainer');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => el.remove(), 4000);
}

// ══════════════════════════════════════════════
//  HELPERS
// ══════════════════════════════════════════════
function readPreferences() {
  return {
    targetRole: $('targetRole')?.value?.trim() || '',
    location: $('location')?.value?.trim() || '',
    experience: Number($('experience')?.value || 0),
    desiredSkills: $('desiredSkills')?.value?.trim() || '',
    workMode: $('workMode')?.value || 'any',
    salaryRange: $('salaryRange')?.value?.trim() || '',
    noticePeriod: $('noticePeriod')?.value?.trim() || ''
  };
}

function readPortalConfig() {
  return {
    applicationUrl: $('applicationUrl')?.value?.trim() || '',
    loginUrl: $('loginUrl')?.value?.trim() || '',
    credentials: {
      username: $('portalUsername')?.value?.trim() || '',
      password: $('portalPassword')?.value || ''
    },
    selectors: {
      submit: $('submitSelector')?.value?.trim() || ''
    }
  };
}

function hydrateForm() {
  const p = state.profilePrefs || {};
  if ($('resumeInput')) $('resumeInput').value = state.resumeText || '';
  if ($('targetRole')) $('targetRole').value = p.targetRole || '';
  if ($('location')) $('location').value = p.location || '';
  if ($('experience')) $('experience').value = p.experience || '';
  if ($('desiredSkills')) $('desiredSkills').value = p.desiredSkills || '';
  if ($('workMode')) $('workMode').value = p.workMode || 'any';
  if ($('salaryRange')) $('salaryRange').value = p.salaryRange || '';
  if ($('noticePeriod')) $('noticePeriod').value = p.noticePeriod || '';
}

function renderAll() {
  renderJobs();
  updateMetrics();
}

function updateMetrics() {
  const jobs = state.searchResults || state.matchedJobs || [];
  $('metricJobs').textContent = jobs.length;
  $('metricMatches').textContent = jobs.filter(j => (j.score || 0) >= 50).length;
  $('metricDrafts').textContent = (state.draftsCount || 0);

  // Async update drafts count
  apiGet('/api/drafts').then(res => {
    const count = (res.drafts || []).length;
    state.draftsCount = count;
    $('metricDrafts').textContent = count;
  }).catch(() => {});
}

function getStatusClass(status) {
  const map = {
    'Draft ready': 'status-draft',
    'Reviewed': 'status-draft',
    'Queued': 'status-queued',
    'Submitting': 'status-submitting',
    'Submitted': 'status-submitted',
    'Failed': 'status-failed',
    'Paused': 'status-paused',
    'Archived': 'status-draft'
  };
  return map[status] || 'status-draft';
}

function setStatus(elementId, message, tone) {
  const el = $(elementId);
  if (el) {
    el.textContent = message;
    el.className = `status-msg ${tone || ''}`;
  }
}

function formatDate(iso) {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    const now = new Date();
    const diff = now - d;
    if (diff < 60000) return 'just now';
    if (diff < 3600000) return Math.floor(diff / 60000) + 'm ago';
    if (diff < 86400000) return Math.floor(diff / 3600000) + 'h ago';
    if (diff < 604800000) return Math.floor(diff / 86400000) + 'd ago';
    return d.toLocaleDateString();
  } catch { return iso; }
}

function esc(val) {
  return String(val || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function debounce(fn, ms) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

function readFileAsPayload(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const bytes = new Uint8Array(reader.result);
      let binary = '';
      for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
      resolve({ name: file.name, type: file.type || 'application/octet-stream', base64: btoa(binary) });
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(file);
  });
}

function persistState() {
  try {
    const toSave = {
      resumeText: state.resumeText,
      profilePrefs: readPreferences(),
      draftsCount: state.draftsCount || 0,
      searchResults: state.searchResults || []
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
  } catch {}
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { resumeText: '', profilePrefs: {}, searchResults: [], matchedJobs: [], renderLimit: 50 };
    const parsed = JSON.parse(raw);
    return {
      resumeText: parsed.resumeText || '',
      profilePrefs: parsed.profilePrefs || {},
      searchResults: parsed.searchResults || [],
      matchedJobs: [],
      draftsCount: parsed.draftsCount || 0,
      renderLimit: 50
    };
  } catch {
    return { resumeText: '', profilePrefs: {}, searchResults: [], matchedJobs: [], renderLimit: 50 };
  }
}

function demoResume() {
  return `Priya Sharma
priya.sharma@example.com
+91 98765 43210
https://linkedin.com/in/priyasharma
https://github.com/priyasharma

Summary
Frontend engineer with 6 years of experience building responsive, accessible products in React and TypeScript. Passionate about design systems and developer experience.

Skills
React, TypeScript, JavaScript, Tailwind, Testing, Jest, Cypress, Node.js, SQL, PostgreSQL, AWS, Docker, Git, GraphQL, REST, CI/CD, Figma, Communication, Agile

Experience
Senior Frontend Engineer at ExamplePay
Jan 2021 - Present
- Built customer dashboards serving 200k+ users, improving accessibility score from 72 to 98.
- Led migration from JavaScript to TypeScript across 120 components.
- Partnered with backend teams to ship features across the product lifecycle.
- Increased test coverage from 40% to 85% using Jest and Cypress.

Frontend Engineer at TechStart
Jun 2018 - Dec 2020
- Developed responsive marketing pages and internal tools using React.
- Implemented design system used across 5 product teams.
- Reduced page load time by 40% through code splitting and lazy loading.

Projects
Open Source Design System
- Built and maintained a React component library with 30+ components and comprehensive documentation.

Education
Bachelor of Technology in Computer Science
Indian Institute of Technology, 2018

Certifications
AWS Certified Cloud Practitioner
Google UX Design Professional Certificate`;
}

// ── API Helpers ──
async function apiGet(path) {
  const res = await fetch(`${API}${path}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Request failed (${res.status})`);
  }
  return res.json();
}

async function apiPost(path, body) {
  const res = await fetch(`${API}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Request failed (${res.status})`);
  }
  return res.json();
}

async function apiPatch(path, body) {
  const res = await fetch(`${API}${path}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Request failed (${res.status})`);
  }
  return res.json();
}

async function apiDelete(path) {
  const res = await fetch(`${API}${path}`, { method: 'DELETE' });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Request failed (${res.status})`);
  }
  return res.json();
}

// ============================================================================
// CAREER INTELLIGENCE ENGINE
// ============================================================================

function bindIntelligenceEvents() {
  const btnDiscover = $('intDiscoverBtn');
  const inputDiscover = $('intDiscoveryInput');
  const btnRefresh = $('intRefreshStatsBtn');
  const btnScan = $('intStartScanBtn');
  const tabBtn = $('tab-intelligence');

  if (tabBtn) {
    tabBtn.addEventListener('click', loadIntelligenceDashboard);
  }

  if (btnDiscover && inputDiscover) {
    btnDiscover.addEventListener('click', async () => {
      const val = inputDiscover.value.trim();
      if (!val) return;
      btnDiscover.disabled = true;
      btnDiscover.textContent = 'Discovering...';
      const resultEl = $('intDiscoveryResult');
      resultEl.innerHTML = '';
      
      try {
        const res = await apiPost('/api/intelligence/companies/discover', { name: val, domain: val });
        if (res.error) throw new Error(res.error);
        const comp = res.company;
        resultEl.innerHTML = `
          <div class="int-discovery-success">
            <strong>✓ Discovered:</strong> ${comp.companyName} <br/>
            <span style="font-size: 0.85rem; color: var(--text-secondary); margin-top: 4px; display: block;">
              ATS: ${comp.atsProvider || 'Unknown'} | Jobs URL: <a href="${comp.careerUrl}" target="_blank" style="color: var(--accent);">${comp.careerUrl || 'N/A'}</a>
            </span>
            <div style="margin-top: 12px;">
              <button id="intFetchCompanyJobsBtn" class="btn btn-primary btn-sm" style="font-size: 0.8rem; padding: 4px 12px;">Fetch Jobs</button>
            </div>
            <div id="intCompanyJobsList" style="margin-top: 12px; max-height: 250px; overflow-y: auto; display: none; background: var(--bg-color); border: 1px solid var(--border-color); border-radius: 6px; padding: 8px;"></div>
          </div>
        `;
        
        const fetchBtn = $('intFetchCompanyJobsBtn');
        const jobsList = $('intCompanyJobsList');
        
        if (fetchBtn) {
          fetchBtn.addEventListener('click', async () => {
            fetchBtn.disabled = true;
            fetchBtn.textContent = 'Scraping...';
            jobsList.style.display = 'block';
            jobsList.innerHTML = '<div style="font-size: 0.85rem; color: var(--text-secondary); text-align: center; padding: 10px;">Connecting to ATS...</div>';
            
            try {
              // 1. Force scan for this specific company
              const scanRes = await apiPost('/api/intelligence/scan', { companyId: comp.id });
              
              if (scanRes.error) throw new Error(scanRes.error);
              
              // 2. Fetch the jobs from the database
              const jobsRes = await apiGet(`/api/intelligence/jobs?companyId=${comp.id}&limit=50`);
              const jobs = jobsRes.jobs || [];
              
              if (jobs.length === 0) {
                jobsList.innerHTML = '<div style="font-size: 0.85rem; color: var(--text-secondary); text-align: center; padding: 10px;">No jobs found or scraping failed.</div>';
              } else {
                jobsList.innerHTML = `
                  <div style="font-size: 0.8rem; font-weight: bold; margin-bottom: 8px; color: var(--text-secondary);">Found ${jobsRes.total || jobs.length} jobs:</div>
                  ${jobs.map(j => `
                    <div style="padding: 6px; border-bottom: 1px solid var(--border-color); font-size: 0.85rem; display: flex; justify-content: space-between; align-items: center;">
                      <div>
                        <a href="${j.applicationUrl || '#'}" target="_blank" style="color: var(--text-color); text-decoration: none; font-weight: 500;">${j.title}</a>
                        <div style="color: var(--text-secondary); font-size: 0.75rem; margin-top: 2px;">
                          ${j.location || 'Remote'} ${j.salaryMin ? `• ${j.currency} ${j.salaryMin.toLocaleString()}+` : ''}
                        </div>
                      </div>
                      <div style="display: flex; gap: 6px;">
                        <button class="btn btn-ghost btn-sm" onclick="window.addToTracker(event, '${j.applicationUrl || '#'}', '${encodeURIComponent(j.title || '')}', '${encodeURIComponent(j.company || '')}', '${encodeURIComponent(j.location || '')}')" style="font-size: 0.7rem; padding: 2px 6px;">+ Track</button>
                        <button class="btn btn-primary btn-sm" onclick="window.trackAndApply(event, '${j.applicationUrl || '#'}', '${encodeURIComponent(j.title || '')}', '${encodeURIComponent(j.company || '')}', '${encodeURIComponent(j.location || '')}')" style="font-size: 0.7rem; padding: 2px 6px;">Apply 🚀</button>
                      </div>
                    </div>
                  `).join('')}
                `;
              }
              
              // Refresh dashboard stats
              loadIntelligenceDashboard();
              
            } catch (err) {
              jobsList.innerHTML = `<div style="font-size: 0.85rem; color: #ef4444; padding: 10px;">Scraping failed: ${err.message}</div>`;
            } finally {
              fetchBtn.disabled = false;
              fetchBtn.textContent = 'Fetch Jobs';
            }
          });
        }

        inputDiscover.value = '';
        setTimeout(loadIntelligenceDashboard, 1000);
      } catch (err) {
        alert('Discovery failed: ' + err.message, 'error');
        resultEl.innerHTML = `<div style="color: #ef4444; padding: 12px; background: rgba(239,68,68,0.1); border-radius: 8px;">Failed: ${err.message}</div>`;
      } finally {
        btnDiscover.disabled = false;
        btnDiscover.textContent = 'Discover';
      }
    });
  }

  if (btnRefresh) {
    btnRefresh.addEventListener('click', () => {
      loadIntelligenceDashboard();
      alert('Data refreshed');
    });
  }

  if (btnScan) {
    btnScan.addEventListener('click', async () => {
      btnScan.disabled = true;
      btnScan.textContent = 'Scanning...';
      try {
        await apiPost('/api/intelligence/scan', {});
        alert('Global scan completed successfully', 'success');
        loadIntelligenceDashboard();
      } catch (err) {
        alert('Scan failed: ' + err.message, 'error');
      } finally {
        btnScan.disabled = false;
        btnScan.textContent = 'Run Global Scan';
      }
    });
  }
}

async function loadIntelligenceDashboard() {
  try {
    const data = await apiGet('/api/intelligence/analytics');
    
    // Top Stats
    const statsGrid = $('intStatsGrid');
    if (statsGrid) {
      statsGrid.innerHTML = `
        <div class="int-stat-card">
          <div class="int-stat-value">${data.summary.activeCompanies || 0}</div>
          <div class="int-stat-label">Active Companies</div>
        </div>
        <div class="int-stat-card">
          <div class="int-stat-value">${data.summary.activeJobs || 0}</div>
          <div class="int-stat-label">Monitored Jobs</div>
        </div>
        <div class="int-stat-card">
          <div class="int-stat-value">${data.summary.totalEvents || 0}</div>
          <div class="int-stat-label">Market Events</div>
        </div>
        <div class="int-stat-card">
          <div class="int-stat-value">${data.scanHealth?.successful || 0}</div>
          <div class="int-stat-label">Successful Scans</div>
        </div>
      `;
    }

    // Watchlists
    const wlRes = await apiGet('/api/intelligence/watchlists');
    const wlContainer = $('intWatchlistsContainer');
    if (wlContainer && wlRes.watchlists) {
      if (wlRes.watchlists.length === 0) {
        wlContainer.innerHTML = `<div class="int-empty-state"><span>📋</span> No watchlists yet. Discover companies to start tracking.</div>`;
      } else {
        wlContainer.innerHTML = wlRes.watchlists.map(w => `
          <div class="int-watchlist-item">
            <div class="int-watchlist-info">
              <div class="int-watchlist-icon">${w.icon || '📋'}</div>
              <div class="int-watchlist-details">
                <h4>${w.name}</h4>
                <p>${w.description || 'Monitored companies'}</p>
              </div>
            </div>
            <div class="int-watchlist-meta">
              <strong>${w.companyCount || 0}</strong>
              <span>companies</span>
            </div>
          </div>
        `).join('');
      }
    }

    // Activity Feed
    const eventsRes = await apiGet('/api/intelligence/events?limit=20');
    const feedContainer = $('intActivityFeed');
    if (feedContainer && eventsRes.events) {
      if (eventsRes.events.length === 0) {
        feedContainer.innerHTML = `<div class="int-empty-state"><span>📊</span> No recent activity.</div>`;
      } else {
        feedContainer.innerHTML = eventsRes.events.map(e => {
          let icon = 'ℹ️';
          let eClass = '';
          let title = 'Update';
          let body = 'System recorded an event.';
          
          if (e.eventType === 'NEW_JOB') {
            icon = '✨'; eClass = 'event-new'; title = 'New Position Opened';
            body = `${e.snapshot?.title} at ${e.snapshot?.company}`;
          } else if (e.eventType === 'REMOVED_JOB') {
            icon = '❌'; eClass = 'event-removed'; title = 'Positions Closed';
            body = `${e.diff?.count || 1} roles were removed.`;
          } else if (e.eventType === 'SALARY_CHANGED' || e.eventType === 'LOCATION_CHANGED' || e.eventType === 'TITLE_CHANGED') {
            icon = '✏️'; eClass = 'event-updated'; title = 'Role Updated';
            body = `${e.diff?.label}: ${e.diff?.oldValue || 'None'} → ${e.diff?.newValue}`;
          }

          const timeStr = new Date(e.timestamp).toLocaleString();
          return `
            <div class="int-event-item ${eClass}">
              <div class="int-event-icon">${icon}</div>
              <div class="int-event-content">
                <h4>${title}</h4>
                <p>${body}</p>
                <span class="int-event-time">${timeStr}</span>
              </div>
            </div>
          `;
        }).join('');
      }
    }

    // Perfect Matches
    const matchesRes = await apiGet('/api/intelligence/jobs/matched?minScore=80&limit=5');
    const matchesContainer = $('intMatchesContainer');
    if (matchesContainer && matchesRes.jobs) {
      if (matchesRes.jobs.length === 0) {
        matchesContainer.innerHTML = `<div class="int-empty-state"><span>🎯</span> No perfect matches found. Ensure your profile is complete.</div>`;
      } else {
        matchesContainer.innerHTML = matchesRes.jobs.map(j => `
          <div class="int-match-card" onclick="window.trackAndApply(event, '${j.applicationUrl || '#'}', '${encodeURIComponent(j.title || '')}', '${encodeURIComponent(j.company || '')}', '${encodeURIComponent(j.location || '')}')">
            <div class="int-match-score">${j.score}%</div>
            <div class="int-match-content">
              <h4 class="int-match-title">${j.title}</h4>
              <p class="int-match-company">${j.company} • ${j.location || 'Remote'}</p>
              <div class="int-match-tags">
                ${j.remote ? '<span class="badge">Remote</span>' : ''}
                ${j.salaryMin ? `<span class="badge" style="background: rgba(34,197,94,0.1); border-color: rgba(34,197,94,0.3); color: #16a34a;">${j.currency} ${j.salaryMin.toLocaleString()}+</span>` : ''}
                ${(j.matchedSkills || []).slice(0, 3).map(s => `<span class="badge">${s}</span>`).join('')}
              </div>
            </div>
          </div>
        `).join('');
      }
    }

  } catch (err) {
    console.error('Failed to load intelligence dashboard', err);
  }
}

// --- Global Tracking Functions ---
window.trackAndApply = async function(e, url, title, company, location) {
  if (e) {
    e.preventDefault();
    e.stopPropagation();
  }
  try {
    const jobData = { title: decodeURIComponent(title), company: decodeURIComponent(company), location: decodeURIComponent(location || 'Remote'), applicationUrl: url, source: 'intelligence' };
    await apiPost('/api/applications', { job: jobData, status: 'Applied' });
  } catch (err) {
    console.error('Failed to track application:', err);
  }
  if (url && url !== '#') window.open(url, '_blank');
};

window.addToTracker = async function(e, url, title, company, location) {
  if (e) {
    e.preventDefault();
    e.stopPropagation();
  }
  try {
    const jobData = { title: decodeURIComponent(title), company: decodeURIComponent(company), location: decodeURIComponent(location || 'Remote'), applicationUrl: url, source: 'intelligence' };
    await apiPost('/api/applications', { job: jobData, status: 'Wishlist' });
    alert('Added to Tracker Wishlist!');
  } catch (err) {
    console.error('Failed to track job:', err);
    alert('Failed to add to tracker.');
  }
};
