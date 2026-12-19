/**
 * StudySprint — Smart Study Planner Core Logic
 * ES Module with LocalStorage Persistence
 */

// --- Constants & Config ---
const STORAGE_KEY = 'study_sprint_data';
const GOAL_KEY = 'study_sprint_weekly_goal';
const EXAMS_KEY = 'study_sprint_exams';

const HUD_COLORS = {
  blue: '#3b82f6',
  purple: '#8b5cf6',
  emerald: '#10b981',
  amber: '#f59e0b',
  crimson: '#f43f5e',
  text: '#f8fafc',
  muted: '#94a3b8',
  border: 'rgba(59, 130, 246, 0.2)',
  card: '#1f2937'
};

// --- State ---
let sessions = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
let exams = JSON.parse(localStorage.getItem(EXAMS_KEY) || '[]');
let chart = null;
let timerInterval = null;
let timerSeconds = 25 * 60;
let isTimerRunning = false;
let currentChartType = 'bar'; // 'bar' or 'doughnut'
let currentChartPeriod = 7; // 7 or 30 days

// Sort sessions newest-first (by date desc, then timestamp desc)
function sortSessions() {
  sessions.sort((a, b) => {
    const dateDiff = new Date(b.date) - new Date(a.date);
    if (dateDiff !== 0) return dateDiff;
    return (b.timestamp || 0) - (a.timestamp || 0);
  });
}

// Call sort on load
sortSessions();

// --- DOM Elements ---
const elements = {
  form: document.getElementById('entryForm'),
  editId: document.getElementById('editId'),
  dateInput: document.getElementById('dateInput'),
  subjectSelect: document.getElementById('subjectSelect'),
  customSubjectRow: document.getElementById('customSubjectRow'),
  customSubject: document.getElementById('customSubject'),
  topicInput: document.getElementById('topicInput'),
  minutesInput: document.getElementById('minutesInput'),
  timeChips: document.getElementById('timeChips'),
  confidenceInput: document.getElementById('confidenceInput'),
  confidenceBtns: document.querySelectorAll('.confidence-btn'),
  submitBtn: document.getElementById('submitBtn'),
  cancelEditBtn: document.getElementById('cancelEditBtn'),
  loadSampleBtn: document.getElementById('loadSampleBtn'),

  weeklyGoalInput: document.getElementById('weeklyGoalInput'),
  progressFill: document.getElementById('progressFill'),
  progressText: document.getElementById('progressText'),
  progressPct: document.getElementById('progressPct'),

  streakCount: document.getElementById('streakCount'),
  streakStatus: document.getElementById('streakStatus'),
  xpBar: document.getElementById('xpBar'),
  xpCurrent: document.getElementById('xpCurrent'),
  xpNext: document.getElementById('xpNext'),
  xpLevel: document.getElementById('xpLevel'),

  alertsList: document.getElementById('alertsList'),
  historyList: document.getElementById('historyList'),
  emptyState: document.getElementById('emptyState'),

  searchInput: document.getElementById('searchInput'),
  subjectFilter: document.getElementById('subjectFilter'),
  dateFrom: document.getElementById('dateFrom'),
  dateTo: document.getElementById('dateTo'),
  filterCount: document.getElementById('filterCount'),

  timerDisplay: document.getElementById('timerDisplay'),
  timerStartBtn: document.getElementById('timerStartBtn'),
  timerPauseBtn: document.getElementById('timerPauseBtn'),
  timerResetBtn: document.getElementById('timerResetBtn'),
  logSessionBtn: document.getElementById('logSessionBtn'),

  examList: document.getElementById('examList'),
  examForm: document.getElementById('examForm'),
  coachContent: document.getElementById('coachContent'),

  toastContainer: document.getElementById('toastContainer'),
  confirmModal: document.getElementById('confirmModal'),

  // Weakest Subject
  weakestSubject: document.getElementById('weakestSubject'),
  weakestHours: document.getElementById('weakestHours'),
  weakestConfidence: document.getElementById('weakestConfidence'),
};

// --- Initialization ---
function init() {
  // Set default date to today
  elements.dateInput.valueAsDate = new Date();
  elements.dateInput.max = new Date().toISOString().split('T')[0];

  // Initialize time chips
  initTimeChips();

  // Load goal
  elements.weeklyGoalInput.value = localStorage.getItem(GOAL_KEY) || '10';

  // Auto-load sample data on first visit if localStorage is empty
  const hasData = localStorage.getItem(STORAGE_KEY) && JSON.parse(localStorage.getItem(STORAGE_KEY)).length > 0;
  if (!hasData) {
    loadSampleData(true); // silent load, no toast
  }

  setupEventListeners();
  renderAll();

  // Only show welcome toast if not a silent load
  if (hasData) {
    showToast('Welcome back, Commander. Dashboard loaded.');
  }
}

// --- Time Chips ---
function initTimeChips() {
  const defaultVal = parseInt(elements.minutesInput.value) || 30;
  elements.timeChips.innerHTML = '';

  const chipMinutes = [5, 10, 15, 20, 25, 30];
  chipMinutes.forEach(mins => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `time-chip-btn${mins === defaultVal ? ' active' : ''}`;
    btn.dataset.minutes = mins;
    btn.textContent = `${mins}m`;
    btn.addEventListener('click', () => {
      elements.minutesInput.value = mins;
      elements.timeChips.querySelectorAll('.time-chip-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    });
    elements.timeChips.appendChild(btn);
  });
}

// --- Event Listeners ---
function setupEventListeners() {
  // Form Logic
  elements.subjectSelect.addEventListener('change', () => {
    elements.customSubjectRow.classList.toggle('hidden', elements.subjectSelect.value !== '__custom__');
  });

  elements.confidenceBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      elements.confidenceBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      elements.confidenceInput.value = btn.dataset.value;
      clearError('confidence');
    });
  });

  elements.form.addEventListener('submit', (e) => {
    e.preventDefault();
    handleFormSubmit();
  });

  elements.cancelEditBtn.addEventListener('click', resetForm);

  // Filters
  [elements.searchInput, elements.subjectFilter, elements.dateFrom, elements.dateTo].forEach(el => {
    el.addEventListener('input', renderHistory);
  });

  document.getElementById('clearFiltersBtn').addEventListener('click', () => {
    elements.searchInput.value = '';
    elements.subjectFilter.value = '';
    elements.dateFrom.value = '';
    elements.dateTo.value = '';
    renderHistory();
  });

  // Goal
  elements.weeklyGoalInput.addEventListener('change', () => {
    localStorage.setItem(GOAL_KEY, elements.weeklyGoalInput.value);
    renderDashboard();
  });

  // Chart Type Toggle (Bar/Doughnut)
  document.querySelectorAll('.toggle-btn[data-chart]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.toggle-btn[data-chart]').forEach(b => {
        b.classList.remove('active');
        b.setAttribute('aria-pressed', 'false');
      });
      btn.classList.add('active');
      btn.setAttribute('aria-pressed', 'true');
      currentChartType = btn.dataset.chart;
      renderDashboard(); // re-renders chart
    });
  });

  // Chart Period Toggle (7/30 days)
  const periodToggle = document.getElementById('chartPeriodToggle');
  if (periodToggle) {
    periodToggle.addEventListener('change', () => {
      currentChartPeriod = periodToggle.checked ? 7 : 30;
      document.getElementById('chartPeriodLabel').textContent = periodToggle.checked ? 'Last 7 Days' : 'Last 30 Days';
      renderDashboard();
    });
  }

  // Timer
  elements.timerStartBtn.addEventListener('click', startTimer);
  elements.timerPauseBtn.addEventListener('click', pauseTimer);
  elements.timerResetBtn.addEventListener('click', resetTimer);
  document.querySelectorAll('.preset-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      if (isTimerRunning) return;
      document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const mins = btn.dataset.minutes === 'custom' ? parseInt(document.getElementById('customMinutes').value) : parseInt(btn.dataset.minutes);
      timerSeconds = mins * 60;
      updateTimerDisplay();
    });
  });

  // Bonus
  document.getElementById('addExamBtn').addEventListener('click', () => elements.examForm.classList.toggle('hidden'));
  document.getElementById('saveExamBtn').addEventListener('click', addExam);
  document.getElementById('cancelExamBtn').addEventListener('click', () => elements.examForm.classList.add('hidden'));
  document.getElementById('generatePlanBtn').addEventListener('click', generateCoachPlan);
  document.getElementById('clearAllBtn').addEventListener('click', () => confirmAction('Clear All Data?', 'This will wipe all sessions and progress.', clearAllData));
  elements.loadSampleBtn.addEventListener('click', loadSampleData);
}

// --- Core Logic ---
function handleFormSubmit() {
  if (!validateForm()) return;

  const session = {
    id: elements.editId.value || Date.now().toString(),
    date: elements.dateInput.value,
    subject: elements.subjectSelect.value === '__custom__' ? elements.customSubject.value : elements.subjectSelect.value,
    topic: elements.topicInput.value.trim(),
    minutes: parseInt(elements.minutesInput.value),
    confidence: parseInt(elements.confidenceInput.value),
    timestamp: Date.now()
  };

  if (elements.editId.value) {
    const idx = sessions.findIndex(s => s.id === session.id);
    sessions[idx] = session;
    showToast('Session updated successfully.');
  } else {
    sessions.unshift(session);
    showToast('Session logged! XP Gained.');
  }

  saveSessions();
  resetForm();
  renderAll();
}

function validateForm() {
  let isValid = true;
  clearAllErrors();

  if (!elements.dateInput.value) { setError('date', 'Date is required'); isValid = false; }
  else {
    const today = new Date().toISOString().split('T')[0];
    if (elements.dateInput.value > today) { setError('date', 'Future dates not allowed'); isValid = false; }
  }
  if (!elements.subjectSelect.value) { setError('subject', 'Select a subject'); isValid = false; }
  if (elements.subjectSelect.value === '__custom__' && !elements.customSubject.value.trim()) {
    setError('customSubject', 'Enter subject name'); isValid = false;
  }
  if (!elements.minutesInput.value || elements.minutesInput.value <= 0) {
    setError('minutes', 'Enter valid minutes'); isValid = false;
  }
  if (!elements.confidenceInput.value) {
    setError('confidence', 'Rate your confidence'); isValid = false;
  }

  return isValid;
}

function saveSessions() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
}

function resetForm() {
  elements.form.reset();
  elements.editId.value = '';
  elements.confidenceInput.value = '';
  elements.confidenceBtns.forEach(b => b.classList.remove('active'));
  elements.customSubjectRow.classList.add('hidden');
  elements.submitBtn.textContent = 'Save Session';
  elements.cancelEditBtn.classList.add('hidden');
  elements.dateInput.valueAsDate = new Date();
  document.getElementById('formModeBadge').textContent = 'Add Entry';
  clearAllErrors();
}

// --- Rendering ---
function renderAll() {
  renderDashboard();
  renderHistory();
  renderAlerts();
  renderExams();
  updateSubjectDropdown();
  renderWeakestSubject();
}

function renderDashboard() {
  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - (7 * 24 * 60 * 60 * 1000));

  // Weekly Goal Calculation (Rolling 7 days)
  const weeklyMins = sessions
    .filter(s => new Date(s.date) >= sevenDaysAgo)
    .reduce((sum, s) => sum + s.minutes, 0);

  const goalHrs = parseFloat(elements.weeklyGoalInput.value) || 0;
  const goalMins = goalHrs * 60;
  const pct = goalMins > 0 ? Math.min(100, (weeklyMins / goalMins) * 100) : 0;

  elements.progressFill.style.width = `${pct}%`;
  elements.progressText.textContent = `${(weeklyMins / 60).toFixed(1)} / ${goalHrs} hrs`;
  elements.progressPct.textContent = `${Math.round(pct)}%`;

  // Update circular progress stroke offset
  const offset = 100.5 - (pct / 100) * 100.5;
  const fillEl = document.querySelector('.circular-progress-fill');
  if (fillEl) fillEl.style.strokeDashoffset = offset;

  // XP & Level
  const totalMins = sessions.reduce((sum, s) => sum + s.minutes, 0);
  const totalXP = totalMins * 10; // 10 XP per minute
  const level = Math.floor(totalXP / 1000) + 1;
  const currentXP = totalXP % 1000;

  elements.xpLevel.textContent = `Level ${level} — ${getLevelTitle(level)}`;
  elements.xpCurrent.textContent = currentXP;
  elements.xpNext.textContent = 1000;
  elements.xpBar.style.width = `${(currentXP / 1000) * 100}%`;

  // Streak
  const streak = calculateStreak();
  elements.streakCount.textContent = streak;
  const todaySession = sessions.some(s => s.date === now.toISOString().split('T')[0]);
  elements.streakStatus.textContent = todaySession ? 'Streak active for today!' : 'Session needed to keep streak!';

    // Use current chart period (7 or 30 days)
  const chartPeriodAgo = new Date(now.getTime() - (currentChartPeriod * 24 * 60 * 60 * 1000));
  renderChart(chartPeriodAgo);
}

function renderWeakestSubject() {
  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - (7 * 24 * 60 * 60 * 1000));

  // Calculate average confidence per subject (all time)
  const subjects = {};
  sessions.forEach(s => {
    if (!subjects[s.subject]) subjects[s.subject] = { total: 0, count: 0, weeklyMins: 0 };
    subjects[s.subject].total += s.confidence;
    subjects[s.subject].count++;
    // Only count minutes from last 7 days for the "7-day hours" display
    if (new Date(s.date) >= sevenDaysAgo) {
      subjects[s.subject].weeklyMins += s.minutes;
    }
  });

  if (Object.keys(subjects).length === 0) {
    elements.weakestSubject.textContent = '—';
    elements.weakestHours.textContent = '0h 0m (7 days)';
    elements.weakestConfidence.textContent = 'Avg confidence: —';
    return;
  }

  // Find subject with lowest average confidence (minimum 2 sessions for fairness)
  let weakestSub = null;
  let lowestAvg = 6;

  for (let sub in subjects) {
    if (subjects[sub].count >= 2) {
      const avg = subjects[sub].total / subjects[sub].count;
      if (avg < lowestAvg) {
        lowestAvg = avg;
        weakestSub = sub;
      }
    }
  }

  // If no subject has 2+ sessions, pick the one with lowest avg anyway
  if (!weakestSub) {
    for (let sub in subjects) {
      const avg = subjects[sub].total / subjects[sub].count;
      if (avg < lowestAvg) {
        lowestAvg = avg;
        weakestSub = sub;
      }
    }
  }

  if (weakestSub) {
    const weeklyHrs = Math.floor(subjects[weakestSub].weeklyMins / 60);
    const weeklyMinsRem = subjects[weakestSub].weeklyMins % 60;
    elements.weakestSubject.textContent = weakestSub;
    elements.weakestHours.textContent = `${weeklyHrs}h ${weeklyMinsRem}m (7 days)`;
    elements.weakestConfidence.textContent = `Avg confidence: ${lowestAvg.toFixed(1)}/5`;
  }
}

function calculateStreak() {
  if (sessions.length === 0) return 0;
  const uniqueDates = [...new Set(sessions.map(s => s.date))].sort().reverse();
  let streak = 0;
  let current = new Date();
  current.setHours(0,0,0,0);

  for (let dateStr of uniqueDates) {
    let d = new Date(dateStr);
    d.setHours(0,0,0,0);
    const diff = (current - d) / (1000 * 60 * 60 * 24);

    if (diff <= 1) {
      streak++;
      current = d;
    } else {
      break;
    }
  }
  return streak;
}

function getLevelTitle(level) {
  if (level < 5) return 'Novice';
  if (level < 10) return 'Scholar';
  if (level < 20) return 'Expert';
  return 'Grandmaster';
}

function renderChart(since) {
  const ctx = document.getElementById('studyChart').getContext('2d');
  const filtered = sessions.filter(s => new Date(s.date) >= since);

  const subjectTotals = {};
  filtered.forEach(s => {
    subjectTotals[s.subject] = (subjectTotals[s.subject] || 0) + s.minutes;
  });

  const labels = Object.keys(subjectTotals);
  const data = Object.values(subjectTotals);

  if (chart) chart.destroy();

  const isDoughnut = currentChartType === 'doughnut';

  chart = new Chart(ctx, {
    type: isDoughnut ? 'doughnut' : 'bar',
    data: {
      labels,
      datasets: [{
        label: 'Minutes',
        data,
        backgroundColor: isDoughnut ? [
          'rgba(59, 130, 246, 0.8)',
          'rgba(16, 185, 129, 0.8)',
          'rgba(244, 63, 94, 0.8)',
          'rgba(139, 92, 246, 0.8)',
          'rgba(251, 191, 36, 0.8)',
          'rgba(156, 39, 176, 0.8)',
        ] : 'rgba(59, 130, 246, 0.8)',
        borderColor: isDoughnut ? [
          'rgb(59, 130, 246)',
          'rgb(16, 185, 129)',
          'rgb(244, 63, 94)',
          'rgb(139, 92, 246)',
          'rgb(251, 191, 36)',
          'rgb(156, 39, 176)',
        ] : 'rgb(59, 130, 246)',
        borderWidth: isDoughnut ? 2 : 1,
        borderRadius: isDoughnut ? 0 : 4,
        cutout: isDoughnut ? '65%' : undefined,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: isDoughnut ? {} : {
        y: {
          beginAtZero: true,
          grid: { color: HUD_COLORS.border },
          ticks: { color: HUD_COLORS.muted }
        },
        x: {
          grid: { display: false },
          ticks: { color: HUD_COLORS.muted }
        }
      },
      plugins: {
        legend: {
          display: isDoughnut,
          position: 'bottom',
          labels: { color: HUD_COLORS.muted, font: { size: 11 }, padding: 16 }
        },
        tooltip: {
          backgroundColor: HUD_COLORS.card,
          titleColor: HUD_COLORS.text,
          bodyColor: HUD_COLORS.muted,
          borderColor: HUD_COLORS.blue,
          borderWidth: 1
        }
      }
    }
  });
}

function renderHistory() {
  const query = elements.searchInput.value.toLowerCase();
  const subFilter = elements.subjectFilter.value;
  const from = elements.dateFrom.value;
  const to = elements.dateTo.value;

  const filtered = sessions.filter(s => {
    const matchSearch = s.subject.toLowerCase().includes(query) || s.topic.toLowerCase().includes(query);
    const matchSub = !subFilter || s.subject === subFilter;
    const matchFrom = !from || s.date >= from;
    const matchTo = !to || s.date <= to;
    return matchSearch && matchSub && matchFrom && matchTo;
  });

  elements.filterCount.textContent = `Showing ${filtered.length} of ${sessions.length} sessions`;
  elements.emptyState.classList.toggle('hidden', filtered.length > 0);
  elements.historyList.innerHTML = '';

  filtered.forEach(s => {
    const item = document.createElement('div');
    item.className = 'history-item';
    // Convert subject to badge class
    const subjectClass = s.subject.toLowerCase().replace(/\s+/g, '-');
    item.innerHTML = `
      <div class="item-date">${formatDate(s.date)}</div>
      <div class="item-details">
        <div class="item-subject">
          ${s.subject}
          <span class="subject-badge subject-${subjectClass}">${s.subject}</span>
        </div>
        <div class="item-topic">${s.topic || 'No topic'}</div>
      </div>
      <div class="item-stats">
        <span>${s.minutes}m</span>
        <span class="confidence-tag conf-${s.confidence}">${s.confidence}/5</span>
      </div>
      <div class="item-actions">
        <button class="btn-icon edit-btn" data-id="${s.id}" title="Edit">✎</button>
        <button class="btn-icon delete-btn" data-id="${s.id}" title="Delete">✕</button>
      </div>
    `;
    elements.historyList.appendChild(item);
  });

  // Attach action listeners
  elements.historyList.querySelectorAll('.edit-btn').forEach(btn => {
    btn.addEventListener('click', () => editSession(btn.dataset.id));
  });
  elements.historyList.querySelectorAll('.delete-btn').forEach(btn => {
    btn.addEventListener('click', () => confirmAction('Delete Session?', 'This cannot be undone.', () => deleteSession(btn.dataset.id)));
  });
}

function renderAlerts() {
  elements.alertsList.innerHTML = '';
  const alerts = [];
  const now = new Date();
  const todayStr = now.toISOString().split('T')[0];

  // 1. Weekly Shortfall Alert (shows even at 0 hours)
  const sevenDaysAgo = new Date(now.getTime() - (7 * 24 * 60 * 60 * 1000));
  const weeklyMins = sessions
    .filter(s => new Date(s.date) >= sevenDaysAgo)
    .reduce((sum, s) => sum + s.minutes, 0);
  const goalHrs = parseFloat(elements.weeklyGoalInput.value) || 10;
  const goalMins = goalHrs * 60;
  if (weeklyMins < goalMins) {
    const shortfall = Math.round((goalMins - weeklyMins) / 60 * 10) / 10;
    alerts.push({ type: 'warning', text: `Weekly goal shortfall: ${shortfall} hrs remaining. Keep pushing!` });
  }

  // 2. Weak Subject Alert
  const subjects = {};
  sessions.forEach(s => {
    if (!subjects[s.subject]) subjects[s.subject] = { total: 0, count: 0, lastDate: null };
    subjects[s.subject].total += s.confidence;
    subjects[s.subject].count++;
    const sessionDate = new Date(s.date);
    if (!subjects[s.subject].lastDate || sessionDate > subjects[s.subject].lastDate) {
      subjects[s.subject].lastDate = sessionDate;
    }
  });

  for (let sub in subjects) {
    const avg = subjects[sub].total / subjects[sub].count;
    if (avg < 3 && subjects[sub].count >= 2) {
      alerts.push({ type: 'warning', text: `Action Required: Low confidence in ${sub}. Schedule a deep dive.` });
    }
    // 3. 3+ day inactive subject alert
    if (subjects[sub].lastDate) {
      const daysSince = Math.floor((now - subjects[sub].lastDate) / (1000 * 60 * 60 * 24));
      if (daysSince >= 3) {
        alerts.push({ type: 'info', text: `Heads up: ${sub} hasn't been studied in ${daysSince} days.` });
      }
    }
  }

  // 4. Slacking Alert (48+ hours since ANY study)
  const lastSessionDate = sessions.length > 0 ? new Date(sessions[0].date) : null;
  if (lastSessionDate) {
    const hoursSince = (now - lastSessionDate) / (1000 * 60 * 60);
    if (hoursSince > 48) {
      alerts.push({ type: 'danger', text: 'System Alert: 48+ hours since last study. Momentum dropping!' });
    }
  } else if (sessions.length === 0) {
    alerts.push({ type: 'danger', text: 'System Alert: No study sessions logged yet. Start your streak!' });
  }

  alerts.forEach(a => {
    const div = document.createElement('div');
    div.className = `alert-item alert-${a.type}`;
    div.textContent = a.text;
    elements.alertsList.appendChild(div);
  });
}

// --- Timer ---
function startTimer() {
  if (isTimerRunning) return;
  isTimerRunning = true;
  elements.timerStartBtn.disabled = true;
  elements.timerPauseBtn.disabled = false;
  elements.timerDisplay.classList.add('running');

  timerInterval = setInterval(() => {
    timerSeconds--;
    updateTimerDisplay();
    if (timerSeconds <= 0) {
      clearInterval(timerInterval);
      timerFinished();
    }
  }, 1000);
}

function pauseTimer() {
  isTimerRunning = false;
  clearInterval(timerInterval);
  elements.timerStartBtn.disabled = false;
  elements.timerPauseBtn.disabled = true;
  elements.timerDisplay.classList.remove('running');
}

function resetTimer() {
  pauseTimer();
  const activePreset = document.querySelector('.preset-btn.active');
  const mins = activePreset ? parseInt(activePreset.dataset.minutes) || 25 : 25;
  timerSeconds = mins * 60;
  updateTimerDisplay();
  elements.logSessionBtn.classList.add('hidden');
}

function updateTimerDisplay() {
  const m = Math.floor(timerSeconds / 60);
  const s = timerSeconds % 60;
  elements.timerDisplay.textContent = `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

function timerFinished() {
  isTimerRunning = false;
  elements.timerDisplay.classList.remove('running');
  elements.logSessionBtn.classList.remove('hidden');
  showToast('Mission Complete! Focus session ended.');
  new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3').play().catch(() => {});
}

// --- Bonus: Exams & Coach ---
function renderExams() {
  elements.examList.innerHTML = '';
  const now = new Date();
  now.setHours(0,0,0,0);

  exams.sort((a,b) => new Date(a.date) - new Date(b.date)).forEach(ex => {
    const d = new Date(ex.date);
    const diff = Math.ceil((d - now) / (1000 * 60 * 60 * 24));
    const div = document.createElement('div');
    div.className = 'exam-item';
    div.innerHTML = `
      <span>${ex.name}</span>
      <span class="exam-days">${diff < 0 ? 'Passed' : diff + 'd left'}</span>
    `;
    elements.examList.appendChild(div);
  });
}

function addExam() {
  const name = document.getElementById('examName').value;
  const date = document.getElementById('examDate').value;
  if (!name || !date) return;

  exams.push({ id: Date.now().toString(), name, date });
  localStorage.setItem(EXAMS_KEY, JSON.stringify(exams));
  renderExams();
  elements.examForm.classList.add('hidden');
  document.getElementById('examName').value = '';
  document.getElementById('examDate').value = '';
}

function generateCoachPlan() {
  const plans = [
    "Today's Sprint: 45m deep work on your weakest subject, followed by 15m active recall.",
    "Optimization Found: You study best in the morning. Try a 25m Pomodoro now.",
    "Streak Protection: Just 15m of review today will keep your streak alive!",
    "Data Analysis: You've mastered Math. Shift focus to Science for the next 2 days."
  ];
  elements.coachContent.innerHTML = `<p>${plans[Math.floor(Math.random() * plans.length)]}</p>`;
}

// --- Helpers ---
function setError(id, msg) {
  const el = document.getElementById(id + 'Error');
  if (el) el.textContent = msg;
}

function clearError(id) {
  const el = document.getElementById(id + 'Error');
  if (el) el.textContent = '';
}

function clearAllErrors() {
  document.querySelectorAll('.error-msg').forEach(el => el.textContent = '');
}

function formatDate(dateStr) {
  const d = new Date(dateStr);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function editSession(id) {
  const s = sessions.find(sess => sess.id === id);
  if (!s) return;

  elements.editId.value = s.id;
  elements.dateInput.value = s.date;

  const subjects = ['Maths', 'Science', 'English', 'History', 'Geography', 'Computer Science'];
  if (subjects.includes(s.subject)) {
    elements.subjectSelect.value = s.subject;
    elements.customSubjectRow.classList.add('hidden');
  } else {
    elements.subjectSelect.value = '__custom__';
    elements.customSubject.value = s.subject;
    elements.customSubjectRow.classList.remove('hidden');
  }

  elements.topicInput.value = s.topic;
  elements.minutesInput.value = s.minutes;
  elements.confidenceInput.value = s.confidence;

  elements.confidenceBtns.forEach(btn => {
    btn.classList.toggle('active', parseInt(btn.dataset.value) === s.confidence);
  });

  elements.submitBtn.textContent = 'Update Session';
  elements.cancelEditBtn.classList.remove('hidden');
  document.getElementById('formModeBadge').textContent = 'Edit Entry';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function deleteSession(id) {
  sessions = sessions.filter(s => s.id !== id);
  saveSessions();
  renderAll();
  showToast('Session deleted.');
}

function updateSubjectDropdown() {
  const subs = [...new Set(sessions.map(s => s.subject))];
  elements.subjectFilter.innerHTML = '<option value="">All Subjects</option>';
  subs.forEach(s => {
    const opt = document.createElement('option');
    opt.value = s;
    opt.textContent = s;
    elements.subjectFilter.appendChild(opt);
  });
}

function showToast(msg) {
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = msg;
  elements.toastContainer.appendChild(toast);
  setTimeout(() => toast.remove(), 3000);
}

let confirmCallback = null;
function confirmAction(title, msg, cb) {
  elements.confirmModal.showModal();
  document.getElementById('modalTitle').textContent = title;
  document.getElementById('modalMessage').textContent = msg;
  confirmCallback = cb;
}

elements.confirmModal.addEventListener('click', (e) => {
  if (e.target.id === 'modalConfirm') {
    if (confirmCallback) confirmCallback();
    elements.confirmModal.close();
  } else if (e.target.id === 'modalCancel' || e.target === elements.confirmModal) {
    elements.confirmModal.close();
  }
});

function loadSampleData(silent = false) {
  const today = new Date().toISOString().split('T')[0];
  const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
  const twoDaysAgo = new Date(Date.now() - 2 * 86400000).toISOString().split('T')[0];
  const fourDaysAgo = new Date(Date.now() - 4 * 86400000).toISOString().split('T')[0];
  const sixDaysAgo = new Date(Date.now() - 6 * 86400000).toISOString().split('T')[0];
  // Add Science session 5 days ago to trigger "3+ days inactive" alert (today is Dec 19, 2026)
  const fiveDaysAgo = new Date(Date.now() - 5 * 86400000).toISOString().split('T')[0];

  const sampleSessions = [
    { id: Date.now().toString(), date: today, subject: 'Maths', topic: 'Calculus', minutes: 90, confidence: 4, timestamp: Date.now() },
    { id: (Date.now() + 1).toString(), date: yesterday, subject: 'Science', topic: 'Physics - Mechanics', minutes: 60, confidence: 3, timestamp: Date.now() + 1 },
    { id: (Date.now() + 2).toString(), date: twoDaysAgo, subject: 'English', topic: 'Essay Writing', minutes: 45, confidence: 5, timestamp: Date.now() + 2 },
    { id: (Date.now() + 3).toString(), date: fourDaysAgo, subject: 'History', topic: 'World War II', minutes: 50, confidence: 2, timestamp: Date.now() + 3 },
    { id: (Date.now() + 4).toString(), date: sixDaysAgo, subject: 'Computer Science', topic: 'Data Structures', minutes: 120, confidence: 4, timestamp: Date.now() + 4 },
    { id: (Date.now() + 5).toString(), date: sixDaysAgo, subject: 'Geography', topic: 'Climate Zones', minutes: 30, confidence: 3, timestamp: Date.now() + 5 },
    { id: (Date.now() + 6).toString(), date: twoDaysAgo, subject: 'Maths', topic: 'Linear Algebra', minutes: 75, confidence: 2, timestamp: Date.now() + 6 },
    // Science last studied 5 days ago - triggers "3+ days inactive" alert
    { id: (Date.now() + 7).toString(), date: fiveDaysAgo, subject: 'Science', topic: 'Chemistry - Bonds', minutes: 40, confidence: 2, timestamp: Date.now() + 7 },
  ];

  sessions = sampleSessions;
  saveSessions();
  sortSessions();

  // Add sample exams
  const examDate1 = new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0];
  const examDate2 = new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0];
  exams = [
    { id: 'exam1', name: 'Midterm Exams', date: examDate1 },
    { id: 'exam2', name: 'Final Exams', date: examDate2 }
  ];
  localStorage.setItem(EXAMS_KEY, JSON.stringify(exams));

  // Set weekly goal
  elements.weeklyGoalInput.value = '10';
  localStorage.setItem(GOAL_KEY, '10');

  renderAll();
  if (!silent) {
    showToast('Sample data loaded! Dashboard ready for demo.');
  }
}

function clearAllData() {
  sessions = [];
  exams = [];
  localStorage.removeItem(STORAGE_KEY);
  localStorage.removeItem(EXAMS_KEY);
  localStorage.removeItem(GOAL_KEY);
  renderAll();
  showToast('All systems wiped.');
}

// Start
init();
