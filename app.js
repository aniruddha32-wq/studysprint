/**
 * StudySprint — Smart Study Planner Core Logic
 * ES Module with LocalStorage Persistence
 */

// --- Constants & Config ---
const SCHEMA_VERSION = 1;
const STORAGE_KEYS = {
  sessions: 'study_sprint_sessions_v1',
  exams: 'study_sprint_exams_v1',
  goal: 'study_sprint_weekly_goal_v1',
  streak: 'study_sprint_streak_v1',
  xpLedger: 'study_sprint_xp_ledger_v1',
  revisionQueue: 'study_sprint_revision_queue_v1',
  initMarker: 'study_sprint_initialized_v1',
};

const BOTANICAL_COLORS = {
  emerald: '#34D399',
  forest: '#166534',
  teal: '#2DD4BF',
  amber: '#FBBF24',
  indigo: '#818CF8',
  text: '#F1F5F2',
  muted: '#A3B3A8',
  border: 'rgba(52, 211, 153, 0.15)',
  card: '#202C25',
  danger: '#F87171',
  warning: '#FBBF24',
  info: '#60A5FA',
};

// --- State ---
let sessions = [];
let exams = [];
let revisionQueue = [];
let weeklyGoal = 300;
let currentStreak = 0;
let bestStreak = 0;
const xpLedger = new Map(); // sessionId -> { xpEarned, timestamp }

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

// --- LocalStorage Utilities ---
function safeGetItem(key, defaultValue = null) {
  try {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : defaultValue;
  } catch (e) {
    console.warn(`Failed to parse localStorage key "${key}":`, e);
    return defaultValue;
  }
}

function safeSetItem(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (e) {
    console.error(`Failed to save localStorage key "${key}":`, e);
    return false;
  }
}

function loadAllData() {
  sessions = safeGetItem(STORAGE_KEYS.sessions, []);
  exams = safeGetItem(STORAGE_KEYS.exams, []);
  revisionQueue = safeGetItem(STORAGE_KEYS.revisionQueue, []);
  weeklyGoal = safeGetItem(STORAGE_KEYS.goal, 300);
  currentStreak = safeGetItem(STORAGE_KEYS.streak + '_current', 0);
  bestStreak = safeGetItem(STORAGE_KEYS.streak + '_best', 0);

  const ledgerData = safeGetItem(STORAGE_KEYS.xpLedger, []);
  ledgerData.forEach(entry => xpLedger.set(entry.sessionId, entry));

  sortSessions();
}

function saveAllData() {
  safeSetItem(STORAGE_KEYS.sessions, sessions);
  safeSetItem(STORAGE_KEYS.exams, exams);
  safeSetItem(STORAGE_KEYS.revisionQueue, revisionQueue);
  safeSetItem(STORAGE_KEYS.goal, weeklyGoal);
  safeSetItem(STORAGE_KEYS.streak + '_current', currentStreak);
  safeSetItem(STORAGE_KEYS.streak + '_best', bestStreak);
  safeSetItem(STORAGE_KEYS.xpLedger, Array.from(xpLedger.entries()).map(([sessionId, data]) => ({ sessionId, ...data })));
}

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

  // Revision Queue
  queueList: document.getElementById('queueList'),
  revisionForm: document.getElementById('revisionForm'),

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

  // Set exam date min to today
  const today = new Date().toISOString().split('T')[0];
  document.getElementById('examDate').min = today;
  document.getElementById('revisionDueDate').min = today;

  // Initialize time chips
  initTimeChips();

  // Load all data from versioned localStorage
  loadAllData();

  // Load goal into input
  elements.weeklyGoalInput.value = weeklyGoal;

  // Check init marker - if not set, this is first load and we load sample data
  const isInitialized = safeGetItem(STORAGE_KEYS.initMarker, false);
  if (!isInitialized) {
    loadSampleData(true); // silent load, no toast
    safeSetItem(STORAGE_KEYS.initMarker, true);
  }

  setupEventListeners();
  renderAll();

  // Only show welcome toast if returning user with existing data
  if (isInitialized) {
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
    weeklyGoal = parseFloat(elements.weeklyGoalInput.value) || 300;
    saveAllData();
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
  document.getElementById('addExamBtn').addEventListener('click', () => {
    document.getElementById('editExamId').value = '';
    document.getElementById('examName').value = '';
    document.getElementById('examDate').value = '';
    document.getElementById('examDescription').value = '';
    document.getElementById('examDate').min = new Date().toISOString().split('T')[0];
    document.getElementById('saveExamBtn').textContent = 'Save Exam';
    elements.examForm.classList.toggle('hidden');
  });
  document.getElementById('saveExamBtn').addEventListener('click', addExam);
  document.getElementById('cancelExamBtn').addEventListener('click', () => {
    elements.examForm.classList.add('hidden');
    document.getElementById('editExamId').value = '';
    document.getElementById('examDate').min = new Date().toISOString().split('T')[0];
    document.getElementById('saveExamBtn').textContent = 'Save Exam';
  });
  document.getElementById('generatePlanBtn').addEventListener('click', generateCoachPlan);
  document.getElementById('addRevisionBtn').addEventListener('click', () => {
    document.getElementById('revisionSubject').innerHTML = '<option value="">Select Subject</option>';
    [...new Set(sessions.map(s => s.subject))].forEach(sub => {
      const opt = document.createElement('option');
      opt.value = sub;
      opt.textContent = sub;
      document.getElementById('revisionSubject').appendChild(opt);
    });
    elements.revisionForm.classList.toggle('hidden');
    document.getElementById('editRevisionId').value = '';
    document.getElementById('revisionTopic').value = '';
    document.getElementById('revisionSubject').value = '';
    document.getElementById('revisionDueDate').value = '';
    document.getElementById('revisionDueDate').min = new Date().toISOString().split('T')[0];
    document.getElementById('revisionPriority').value = 'medium';
    document.getElementById('saveRevisionBtn').textContent = 'Save Revision';
  });
  document.getElementById('saveRevisionBtn').addEventListener('click', saveRevision);
  document.getElementById('cancelRevisionBtn').addEventListener('click', () => {
    elements.revisionForm.classList.add('hidden');
    document.getElementById('editRevisionId').value = '';
    document.getElementById('revisionDueDate').min = new Date().toISOString().split('T')[0];
    document.getElementById('saveRevisionBtn').textContent = 'Save Revision';
  });
  document.getElementById('clearAllBtn').addEventListener('click', () => confirmAction('Clear All Data?', 'This will wipe all sessions, exams, goal, streak, XP, and revision queue. Cannot be undone.', clearAllData));
  document.getElementById('resetDemoBtn').addEventListener('click', () => confirmAction('Reset to Demo Data?', 'This will clear all your data and reload the demo sessions.', resetDemoData));
  document.getElementById('exportJsonBtn').addEventListener('click', exportJson);
  document.getElementById('exportCsvBtn').addEventListener('click', exportCsv);
  document.getElementById('importJsonBtn').addEventListener('click', importJson);
  elements.loadSampleBtn.addEventListener('click', loadSampleData);

  // Keyboard shortcuts
  setupKeyboardShortcuts();
}

// --- Core Logic ---
function handleFormSubmit() {
  if (!validateForm()) return;

  const isEditing = !!elements.editId.value;
  const sessionId = isEditing ? elements.editId.value : Date.now().toString();

  const session = {
    id: sessionId,
    date: elements.dateInput.value,
    subject: elements.subjectSelect.value === '__custom__' ? elements.customSubject.value : elements.subjectSelect.value,
    topic: elements.topicInput.value.trim(),
    minutes: parseInt(elements.minutesInput.value),
    confidence: parseInt(elements.confidenceInput.value),
    timestamp: isEditing ? sessions.find(s => s.id === sessionId)?.timestamp : Date.now()
  };

  // XP Ledger: track XP only on NEW sessions, never on edits
  const ledgerKey = sessionId + '-ledger';
  let xpEarned = 0;
  if (!isEditing) {
    xpEarned = session.minutes * 10;
    xpLedger.set(ledgerKey, { xpEarned, timestamp: Date.now(), sessionId });
  }

  if (isEditing) {
    const idx = sessions.findIndex(s => s.id === sessionId);
    sessions[idx] = session;
    showToast('Session updated successfully.');
  } else {
    sessions.unshift(session);
    showToast(`Session logged! +${xpEarned} XP`);
  }

  saveAllData();
  resetForm();
  renderAll();
}

function validateForm() {
  let isValid = true;
  clearAllErrors();

  if (!elements.dateInput.value) { setError('date', 'Date is required'); isValid = false; }
  else {
    // Real calendar date validation (reject Feb 30, Sep 31, etc.)
    const dateStr = elements.dateInput.value;
    const [year, month, day] = dateStr.split('-').map(Number);
    const testDate = new Date(year, month - 1, day);
    if (testDate.getFullYear() !== year || testDate.getMonth() !== month - 1 || testDate.getDate() !== day) {
      setError('date', 'Invalid calendar date (e.g., Feb 30)'); isValid = false;
    } else {
      const today = new Date().toISOString().split('T')[0];
      if (dateStr > today) { setError('date', 'Future dates not allowed'); isValid = false; }
    }
  }
  if (!elements.subjectSelect.value) { setError('subject', 'Select a subject'); isValid = false; }
  if (elements.subjectSelect.value === '__custom__' && !elements.customSubject.value.trim()) {
    setError('customSubject', 'Enter subject name'); isValid = false;
  }
  if (!elements.minutesInput.value || elements.minutesInput.value <= 0 || elements.minutesInput.value > 1440) {
    setError('minutes', 'Enter valid minutes (1-1440)'); isValid = false;
  }
  if (!elements.confidenceInput.value) {
    setError('confidence', 'Rate your confidence'); isValid = false;
  }

  return isValid;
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
  renderRevisionQueue();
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

  // XP & Level (from ledger — prevents duplication on edits)
  let totalXP = 0;
  xpLedger.forEach(entry => { totalXP += entry.xpEarned; });
  const level = Math.floor(totalXP / 1000) + 1;
  const currentXP = totalXP % 1000;

  elements.xpLevel.textContent = `Level ${level} — ${getLevelTitle(level)}`;
  elements.xpCurrent.textContent = currentXP;
  elements.xpNext.textContent = 1000;
  elements.xpBar.style.width = `${(currentXP / 1000) * 100}%`;

  // Streak & Best Streak
  const streak = calculateStreak();
  currentStreak = streak;
  if (streak > bestStreak) bestStreak = streak;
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

  // Calculate average confidence per subject (all time) + total minutes for tie-breaking
  const subjects = {};
  sessions.forEach(s => {
    if (!subjects[s.subject]) subjects[s.subject] = { total: 0, count: 0, weeklyMins: 0, allTimeMins: 0 };
    subjects[s.subject].total += s.confidence;
    subjects[s.subject].count++;
    subjects[s.subject].allTimeMins += s.minutes;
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
  // Tie-breaking: fewest total minutes (all-time)
  let weakestSub = null;
  let lowestAvg = 6;
  let tieBreakerMins = Infinity;

  for (let sub in subjects) {
    if (subjects[sub].count >= 2) {
      const avg = subjects[sub].total / subjects[sub].count;
      if (avg < lowestAvg || (avg === lowestAvg && subjects[sub].allTimeMins < tieBreakerMins)) {
        lowestAvg = avg;
        tieBreakerMins = subjects[sub].allTimeMins;
        weakestSub = sub;
      }
    }
  }

  // If no subject has 2+ sessions, pick the one with lowest avg anyway (tie-break by minutes)
  if (!weakestSub) {
    for (let sub in subjects) {
      const avg = subjects[sub].total / subjects[sub].count;
      if (avg < lowestAvg || (avg === lowestAvg && subjects[sub].allTimeMins < tieBreakerMins)) {
        lowestAvg = avg;
        tieBreakerMins = subjects[sub].allTimeMins;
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
  const canvas = document.getElementById('studyChart');
  const container = canvas.parentElement;
  const filtered = sessions.filter(s => new Date(s.date) >= since);

  const subjectTotals = {};
  filtered.forEach(s => {
    subjectTotals[s.subject] = (subjectTotals[s.subject] || 0) + s.minutes;
  });

  const labels = Object.keys(subjectTotals);
  const data = Object.values(subjectTotals);

  if (chart) chart.destroy();

  // Offline-safe fallback: if Chart.js failed to load, show text breakdown
  if (typeof Chart === 'undefined') {
    renderChartFallback(container, labels, data);
    return;
  }

  const isDoughnut = currentChartType === 'doughnut';

  // Botanical palette for chart
  const bgColors = [
    BOTANICAL_COLORS.emerald,
    BOTANICAL_COLORS.teal,
    BOTANICAL_COLORS.amber,
    BOTANICAL_COLORS.indigo,
    BOTANICAL_COLORS.forest,
    '#A78BFA', // violet
  ];
  const borderColors = [
    BOTANICAL_COLORS.emerald,
    BOTANICAL_COLORS.teal,
    BOTANICAL_COLORS.amber,
    BOTANICAL_COLORS.indigo,
    BOTANICAL_COLORS.forest,
    '#A78BFA',
  ];

  try {
    chart = new Chart(canvas.getContext('2d'), {
      type: isDoughnut ? 'doughnut' : 'bar',
      data: {
        labels,
        datasets: [{
          label: 'Minutes',
          data,
          backgroundColor: isDoughnut ? bgColors.map(c => c + 'CC') : bgColors[0] + 'CC',
          borderColor: isDoughnut ? borderColors : borderColors[0],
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
            grid: { color: BOTANICAL_COLORS.border },
            ticks: { color: BOTANICAL_COLORS.muted }
          },
          x: {
            grid: { display: false },
            ticks: { color: BOTANICAL_COLORS.muted }
          }
        },
        plugins: {
          legend: {
            display: isDoughnut,
            position: 'bottom',
            labels: { color: BOTANICAL_COLORS.muted, font: { size: 11 }, padding: 16 }
          },
          tooltip: {
            backgroundColor: BOTANICAL_COLORS.card,
            titleColor: BOTANICAL_COLORS.text,
            bodyColor: BOTANICAL_COLORS.muted,
            borderColor: BOTANICAL_COLORS.emerald,
            borderWidth: 1
          }
        }
      }
    });
  } catch (err) {
    console.warn('Chart.js init failed, showing fallback:', err);
    renderChartFallback(container, labels, data);
  }
}

function renderChartFallback(container, labels, data) {
  const canvas = document.getElementById('studyChart');
  canvas.style.display = 'none';
  // Remove any existing fallback
  const existing = container.querySelector('.chart-fallback');
  if (existing) existing.remove();

  const total = data.reduce((a, b) => a + b, 0);
  const fallback = document.createElement('div');
  fallback.className = 'chart-fallback';
  fallback.style.cssText = 'padding: 16px; text-align: center; color: var(--muted); font-size: 13px; line-height: 1.8;';
  if (labels.length === 0) {
    fallback.innerHTML = '<p>No study data for this period.</p><p class="hint">Add sessions to see breakdown.</p>';
  } else {
    fallback.innerHTML = labels.map((label, i) => {
      const pct = total > 0 ? Math.round((data[i] / total) * 100) : 0;
      const barWidth = total > 0 ? (data[i] / total) * 100 : 0;
      return `
        <div style="display: flex; align-items: center; gap: 12px; justify-content: space-between;">
          <span style="flex: 1; text-align: left; font-weight: 500;">${label}</span>
          <div style="flex: 3; height: 8px; background: var(--border); border-radius: 4px; overflow: hidden;">
            <div style="width: ${barWidth}%; height: 100%; background: linear-gradient(90deg, var(--emerald), var(--teal)); border-radius: 4px; transition: width 0.3s ease;"></div>
          </div>
          <span style="flex: 0 0 60px; text-align: right; color: var(--emerald); font-weight: 600;">${data[i]}m (${pct}%)</span>
        </div>
      `;
    }).join('');
    fallback.innerHTML += `<p class="hint" style="margin-top: 12px;">Chart.js unavailable offline — showing text breakdown.</p>`;
  }
  container.appendChild(fallback);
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
  now.setHours(0, 0, 0, 0);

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

  // 2. Science Revision Alert (3+ calendar days since last Science session)
  const scienceSessions = sessions.filter(s => s.subject === 'Science');
  if (scienceSessions.length > 0) {
    const lastScience = new Date(Math.max(...scienceSessions.map(s => new Date(s.date).getTime())));
    lastScience.setHours(0, 0, 0, 0);
    const daysSinceScience = Math.floor((now - lastScience) / (1000 * 60 * 60 * 24));
    if (daysSinceScience >= 3) {
      alerts.push({ type: 'info', text: `Science revision needed — ${daysSinceScience} days since last session.` });
    }
  } else if (sessions.length > 0) {
    // Science never studied but other subjects have
    alerts.push({ type: 'info', text: 'Science revision needed — no Science sessions logged yet.' });
  }

  // 3. Weak Subject Alert
  const subjects = {};
  sessions.forEach(s => {
    if (!subjects[s.subject]) subjects[s.subject] = { total: 0, count: 0, lastDate: null };
    subjects[s.subject].total += s.confidence;
    subjects[s.subject].count++;
    const sessionDate = new Date(s.date);
    sessionDate.setHours(0, 0, 0, 0);
    if (!subjects[s.subject].lastDate || sessionDate > subjects[s.subject].lastDate) {
      subjects[s.subject].lastDate = sessionDate;
    }
  });

  for (let sub in subjects) {
    const avg = subjects[sub].total / subjects[sub].count;
    if (avg < 3 && subjects[sub].count >= 2) {
      alerts.push({ type: 'warning', text: `Action Required: Low confidence in ${sub}. Schedule a deep dive.` });
    }
    // 4. 3+ day inactive subject alert (for non-Science subjects)
    if (sub !== 'Science' && subjects[sub].lastDate) {
      const daysSince = Math.floor((now - subjects[sub].lastDate) / (1000 * 60 * 60 * 24));
      if (daysSince >= 3) {
        alerts.push({ type: 'info', text: `Heads up: ${sub} hasn't been studied in ${daysSince} days.` });
      }
    }
  }

  // 5. Slacking Alert (48+ hours since ANY study)
  const lastSessionDate = sessions.length > 0 ? new Date(sessions[0].date) : null;
  if (lastSessionDate) {
    lastSessionDate.setHours(0, 0, 0, 0);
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

// --- Timer (Drift-Proof) ---
let timerEndTimestamp = 0;

function startTimer() {
  if (isTimerRunning) return;
  isTimerRunning = true;
  elements.timerStartBtn.disabled = true;
  elements.timerPauseBtn.disabled = false;
  elements.timerDisplay.classList.add('running');

  // Set end timestamp for drift-proof timing
  timerEndTimestamp = Date.now() + timerSeconds * 1000;

  timerInterval = setInterval(() => {
    const remaining = Math.max(0, Math.ceil((timerEndTimestamp - Date.now()) / 1000));
    timerSeconds = remaining;
    updateTimerDisplay();
    if (timerSeconds <= 0) {
      clearInterval(timerInterval);
      timerFinished();
    }
  }, 250); // update 4x/sec for smooth UI
}

function pauseTimer() {
  if (!isTimerRunning) return;
  // Save remaining time from drift-proof calculation
  timerSeconds = Math.max(0, Math.ceil((timerEndTimestamp - Date.now()) / 1000));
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
  timerEndTimestamp = 0;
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

  // Log focus session automatically when timer finishes
  const now = new Date();
  const sessionId = Date.now().toString();
  const ledgerKey = sessionId + '-ledger';

  // Check if this session was already logged (prevent duplicates)
  if (!xpLedger.has(ledgerKey)) {
    const focusSession = {
      id: sessionId,
      date: now.toISOString().split('T')[0],
      subject: 'Focus Session',
      topic: 'Pomodoro Focus',
      minutes: Math.floor((parseInt(document.querySelector('.preset-btn.active')?.dataset.minutes) || 25)),
      confidence: 4,
      timestamp: now.getTime()
    };
    sessions.unshift(focusSession);
    xpLedger.set(ledgerKey, { xpEarned: focusSession.minutes * 10, timestamp: now.getTime(), sessionId });
    saveAllData();
    renderAll();
  }
}

// --- Bonus: Exams & Coach ---
function renderExams() {
  elements.examList.innerHTML = '';
  const now = new Date();
  now.setHours(0,0,0,0);

  exams.sort((a,b) => new Date(a.date) - new Date(b.date)).forEach(ex => {
    const d = new Date(ex.date);
    const diff = Math.ceil((d - now) / (1000 * 60 * 60 * 24));
    let status = '';
    let statusClass = '';
    if (diff < 0) {
      status = 'Passed';
      statusClass = 'exam-passed';
    } else if (diff === 0) {
      status = 'Today!';
      statusClass = 'exam-today';
    } else {
      status = `${diff}d left`;
      statusClass = 'exam-upcoming';
    }
    const div = document.createElement('div');
    div.className = 'exam-item';
    div.innerHTML = `
      <div class="exam-info">
        <span class="exam-name">${ex.name}</span>
        ${ex.description ? `<span class="exam-desc">${ex.description}</span>` : ''}
      </div>
      <div class="exam-actions">
        <span class="exam-days ${statusClass}">${status}</span>
        <button class="btn-icon edit-btn" data-id="${ex.id}" title="Edit Exam">✎</button>
        <button class="btn-icon delete-btn" data-id="${ex.id}" title="Delete Exam">✕</button>
      </div>
    `;
    elements.examList.appendChild(div);
  });

  // Attach action listeners
  elements.examList.querySelectorAll('.edit-btn').forEach(btn => {
    btn.addEventListener('click', () => editExam(btn.dataset.id));
  });
  elements.examList.querySelectorAll('.delete-btn').forEach(btn => {
    btn.addEventListener('click', () => confirmAction('Delete Exam?', 'This cannot be undone.', () => deleteExam(btn.dataset.id)));
  });
}

function renderRevisionQueue() {
  elements.queueList.innerHTML = '';

  if (revisionQueue.length === 0) {
    elements.queueList.classList.add('hidden');
    document.getElementById('queueEmpty').classList.remove('hidden');
    return;
  }

  elements.queueList.classList.remove('hidden');
  document.getElementById('queueEmpty').classList.add('hidden');

  const now = new Date();
  now.setHours(0, 0, 0, 0);

  revisionQueue.forEach(item => {
    const d = item.dueDate ? new Date(item.dueDate) : null;
    let status = '';
    let statusClass = '';
    if (d) {
      const diff = Math.ceil((d - now) / (1000 * 60 * 60 * 24));
      if (diff < 0 && !item.completed) {
        status = `Overdue by ${Math.abs(diff)}d`;
        statusClass = 'queue-overdue';
      } else if (diff === 0 && !item.completed) {
        status = 'Due today';
        statusClass = 'queue-due-today';
      } else if (diff > 0 && !item.completed) {
        status = `Due in ${diff}d`;
        statusClass = 'queue-upcoming';
      } else if (item.completed) {
        status = 'Completed';
        statusClass = 'queue-completed';
      }
    } else {
      status = item.completed ? 'Completed' : 'No due date';
      statusClass = item.completed ? 'queue-completed' : 'queue-no-date';
    }

    const div = document.createElement('div');
    div.className = 'queue-item';
    div.innerHTML = `
      <div class="queue-info">
        <span class="queue-subject">${item.subject}</span>
        <span class="queue-topic">${item.topic}</span>
      </div>
      <div class="queue-meta">
        <span class="queue-priority queue-${item.priority}">${item.priority}</span>
        <span class="queue-status ${statusClass}">${status}</span>
      </div>
      <div class="queue-actions">
        <button class="btn-icon ${item.completed ? 'completed' : ''}" data-id="${item.id}" title="${item.completed ? 'Mark Incomplete' : 'Mark Complete'}">${item.completed ? '↺' : '✓'}</button>
        <button class="btn-icon edit-btn" data-id="${item.id}" title="Edit">✎</button>
        <button class="btn-icon delete-btn" data-id="${item.id}" title="Delete">✕</button>
      </div>
    `;
    elements.queueList.appendChild(div);
  });

  // Attach action listeners
  elements.queueList.querySelectorAll('.btn-icon').forEach(btn => {
    if (btn.classList.contains('delete-btn')) {
      btn.addEventListener('click', () => confirmAction('Delete Revision Item?', 'This cannot be undone.', () => deleteRevisionItem(btn.dataset.id)));
    } else if (btn.classList.contains('edit-btn')) {
      btn.addEventListener('click', () => editRevision(btn.dataset.id));
    } else {
      btn.addEventListener('click', () => toggleRevisionItem(btn.dataset.id));
    }
  });
}

function toggleRevisionItem(id) {
  const item = revisionQueue.find(q => q.id === id);
  if (!item) return;
  item.completed = !item.completed;
  saveAllData();
  renderRevisionQueue();
  showToast(item.completed ? 'Revision marked complete!' : 'Revision marked incomplete.');
}

function deleteRevisionItem(id) {
  revisionQueue = revisionQueue.filter(q => q.id !== id);
  saveAllData();
  renderRevisionQueue();
  showToast('Revision item deleted.');
}

function saveRevision() {
  const topic = document.getElementById('revisionTopic').value.trim();
  const subject = document.getElementById('revisionSubject').value;
  const dueDate = document.getElementById('revisionDueDate').value;
  const priority = document.getElementById('revisionPriority').value;
  const editId = document.getElementById('editRevisionId').value;

  if (!topic || !subject) return;

  if (editId) {
    const idx = revisionQueue.findIndex(q => q.id === editId);
    if (idx !== -1) {
      revisionQueue[idx] = { ...revisionQueue[idx], topic, subject, dueDate, priority };
      showToast('Revision updated.');
    }
  } else {
    revisionQueue.push({ id: Date.now().toString(), topic, subject, dueDate, priority, completed: false });
    showToast('Revision added.');
  }
  saveAllData();
  renderRevisionQueue();
  elements.revisionForm.classList.add('hidden');
  document.getElementById('revisionTopic').value = '';
  document.getElementById('revisionSubject').value = '';
  document.getElementById('revisionDueDate').value = '';
  document.getElementById('revisionPriority').value = 'medium';
  document.getElementById('editRevisionId').value = '';
  document.getElementById('saveRevisionBtn').textContent = 'Save Revision';
}

function editRevision(id) {
  const item = revisionQueue.find(q => q.id === id);
  if (!item) return;

  document.getElementById('editRevisionId').value = item.id;
  document.getElementById('revisionTopic').value = item.topic;
  document.getElementById('revisionSubject').value = item.subject;
  document.getElementById('revisionDueDate').value = item.dueDate || '';
  document.getElementById('revisionPriority').value = item.priority;
  // Overdue edit fix: allow editing past dates, set min to earlier of today and existing date
  const today = new Date().toISOString().split('T')[0];
  if (item.dueDate) {
    document.getElementById('revisionDueDate').min = item.dueDate < today ? item.dueDate : today;
  } else {
    document.getElementById('revisionDueDate').min = today;
  }
  elements.revisionForm.classList.remove('hidden');
  document.getElementById('saveRevisionBtn').textContent = 'Update Revision';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function editExam(id) {
  const ex = exams.find(e => e.id === id);
  if (!ex) return;

  document.getElementById('editExamId').value = ex.id;
  document.getElementById('examName').value = ex.name;
  document.getElementById('examDate').value = ex.date;
  document.getElementById('examDescription').value = ex.description || '';
  // Overdue edit fix: allow editing past dates, set min to earlier of today and existing date
  const today = new Date().toISOString().split('T')[0];
  document.getElementById('examDate').min = ex.date < today ? ex.date : today;
  elements.examForm.classList.remove('hidden');
  document.getElementById('saveExamBtn').textContent = 'Update Exam';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function deleteExam(id) {
  exams = exams.filter(e => e.id !== id);
  saveAllData();
  renderExams();
  showToast('Exam deleted.');
}

function addExam() {
  const name = document.getElementById('examName').value;
  const date = document.getElementById('examDate').value;
  const description = document.getElementById('examDescription').value;
  const editId = document.getElementById('editExamId').value;

  if (!name || !date) return;

  if (editId) {
    const idx = exams.findIndex(e => e.id === editId);
    if (idx !== -1) {
      exams[idx] = { ...exams[idx], name, date, description };
      showToast('Exam updated.');
    }
  } else {
    exams.push({ id: Date.now().toString(), name, date, description });
    showToast('Exam added.');
  }
  saveAllData();
  renderExams();
  elements.examForm.classList.add('hidden');
  document.getElementById('examName').value = '';
  document.getElementById('examDate').value = '';
  document.getElementById('examDescription').value = '';
  document.getElementById('editExamId').value = '';
  document.getElementById('saveExamBtn').textContent = 'Save Exam';
}

function generateCoachPlan() {
  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - (7 * 24 * 60 * 60 * 1000));
  const recommendations = [];

  // 1. Weakest subject
  const subjects = {};
  sessions.forEach(s => {
    if (!subjects[s.subject]) subjects[s.subject] = { total: 0, count: 0, lastDate: null, weeklyMins: 0 };
    subjects[s.subject].total += s.confidence;
    subjects[s.subject].count++;
    const sessionDate = new Date(s.date);
    if (!subjects[s.subject].lastDate || sessionDate > subjects[s.subject].lastDate) {
      subjects[s.subject].lastDate = sessionDate;
    }
    if (sessionDate >= sevenDaysAgo) {
      subjects[s.subject].weeklyMins += s.minutes;
    }
  });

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

  if (weakestSub) {
    recommendations.push(`Weakest subject: <strong>${weakestSub}</strong> (avg confidence ${lowestAvg.toFixed(1)}/5). Prioritize deep review sessions.`);
  }

  // 2. Science not studied in 3+ days
  if (subjects['Science'] && subjects['Science'].lastDate) {
    const daysSince = Math.floor((now - subjects['Science'].lastDate) / (1000 * 60 * 60 * 24));
    if (daysSince >= 3) {
      recommendations.push(`Science hasn't been studied in ${daysSince} days. Schedule a Science revision session.`);
    }
  }

  // 3. Weekly goal shortfall
  const weeklyMins = sessions.filter(s => new Date(s.date) >= sevenDaysAgo).reduce((sum, s) => sum + s.minutes, 0);
  const goalHrs = parseFloat(elements.weeklyGoalInput.value) || 10;
  const goalMins = goalHrs * 60;
  if (weeklyMins < goalMins) {
    const shortfall = Math.round((goalMins - weeklyMins) / 60 * 10) / 10;
    recommendations.push(`Weekly goal shortfall: ${shortfall} hrs remaining. Add a session today to close the gap.`);
  }

  // 4. Streak at risk
  const streak = calculateStreak();
  const todaySession = sessions.some(s => s.date === now.toISOString().split('T')[0]);
  if (streak > 0 && !todaySession) {
    recommendations.push(`Streak at risk! Your ${streak}-day streak needs a session today to continue.`);
  }

  // 5. Low confidence subjects
  for (let sub in subjects) {
    if (subjects[sub].count >= 3) {
      const avg = subjects[sub].total / subjects[sub].count;
      if (avg < 2.5) {
        recommendations.push(`<strong>${sub}</strong> has consistently low confidence (${avg.toFixed(1)}/5). Consider changing your study approach.`);
      }
    }
  }

  // 6. Weekly goal completed
  if (weeklyMins >= goalMins && goalMins > 0) {
    recommendations.push(`Excellent! Weekly goal of ${goalHrs} hrs completed. Keep the momentum going.`);
  }

  // 7. Exams approaching
  exams.forEach(ex => {
    const d = new Date(ex.date);
    const diff = Math.ceil((d - now) / (1000 * 60 * 60 * 24));
    if (diff >= 0 && diff <= 7) {
      recommendations.push(`Exam <strong>"${ex.name}"</strong> in ${diff === 0 ? 'today' : diff + ' day(s)'}. Plan focused revision.`);
    }
  });

  if (recommendations.length === 0) {
    recommendations.push("All systems nominal. No urgent actions needed. Consider a 25m focus session to maintain momentum.");
  }

  elements.coachContent.innerHTML = recommendations.map(r => `<p>${r}</p>`).join('');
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
  saveAllData();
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
  // Add XP ledger entries for sample sessions
  xpLedger.clear();
  sampleSessions.forEach(s => {
    xpLedger.set(s.id + '-ledger', { xpEarned: s.minutes * 10, timestamp: s.timestamp, sessionId: s.id });
  });

  // Add sample exams
  const examDate1 = new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0];
  const examDate2 = new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0];
  exams = [
    { id: 'exam1', name: 'Midterm Exams', date: examDate1, description: 'Midterm examination period' },
    { id: 'exam2', name: 'Final Exams', date: examDate2, description: 'Final examination period' }
  ];

  // Add sample revision queue
  revisionQueue = [
    { id: 'rev1', subject: 'Science', dueDate: new Date(Date.now() + 2 * 86400000).toISOString().split('T')[0], priority: 'high', completed: false },
    { id: 'rev2', subject: 'History', dueDate: new Date(Date.now() + 5 * 86400000).toISOString().split('T')[0], priority: 'medium', completed: false },
  ];

  weeklyGoal = 10;
  elements.weeklyGoalInput.value = '10';

  saveAllData();
  sortSessions();

  renderAll();
  if (!silent) {
    showToast('Sample data loaded! Dashboard ready for demo.');
  }
}

function clearAllData() {
  sessions = [];
  exams = [];
  revisionQueue = [];
  xpLedger.clear();
  currentStreak = 0;
  bestStreak = 0;
  weeklyGoal = 300;

  localStorage.removeItem(STORAGE_KEYS.sessions);
  localStorage.removeItem(STORAGE_KEYS.exams);
  localStorage.removeItem(STORAGE_KEYS.revisionQueue);
  localStorage.removeItem(STORAGE_KEYS.goal);
  localStorage.removeItem(STORAGE_KEYS.streak + '_current');
  localStorage.removeItem(STORAGE_KEYS.streak + '_best');
  localStorage.removeItem(STORAGE_KEYS.xpLedger);
  // Keep initMarker as true to prevent demo data reinsertion on reload
  safeSetItem(STORAGE_KEYS.initMarker, true);

  elements.weeklyGoalInput.value = '10';

  renderAll();
  showToast('All systems wiped.');
}

function resetDemoData() {
  clearAllData();
  safeSetItem(STORAGE_KEYS.initMarker, false);
  loadSampleData(true);
  showToast('Demo data restored!');
}

function exportJson() {
  const exportData = {
    schemaVersion: SCHEMA_VERSION,
    exportTimestamp: new Date().toISOString(),
    sessions,
    exams,
    revisionQueue,
    weeklyGoal,
    streak: { current: currentStreak, best: bestStreak },
    xpLedger: Array.from(xpLedger.entries()).map(([sessionId, data]) => ({ sessionId, ...data })),
  };

  const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `studysprint-backup-${new Date().toISOString().split('T')[0]}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('JSON backup exported!');
}

function escapeCsv(value) {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

function exportCsv() {
  const headers = ['Date', 'Subject', 'Minutes', 'Confidence', 'Notes'];
  const rows = sessions.map(s => [
    s.date,
    s.subject,
    s.minutes,
    s.confidence,
    s.topic
  ]);

  const csvContent = [headers.join(','), ...rows.map(r => r.map(escapeCsv).join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `studysprint-history-${new Date().toISOString().split('T')[0]}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('CSV history exported!');
}

// --- JSON Backup Import ---
function importJson() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json';
  input.style.display = 'none';
  input.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (!validateImportSchema(data)) {
        showToast('Invalid backup file: schema mismatch.');
        return;
      }
      confirmAction('Import Backup?', 'This will replace all current data with the backup. Continue?', () => {
        applyImport(data);
        showToast('Backup imported successfully!');
        renderAll();
      });
    } catch (err) {
      showToast('Import failed: ' + err.message);
    }
  });
  document.body.appendChild(input);
  input.click();
  document.body.removeChild(input);
}

function validateImportSchema(data) {
  if (!data || typeof data !== 'object') return false;
  if (data.schemaVersion !== SCHEMA_VERSION) return false;
  if (!Array.isArray(data.sessions)) return false;
  if (!Array.isArray(data.exams)) return false;
  if (!Array.isArray(data.revisionQueue)) return false;
  if (typeof data.weeklyGoal !== 'number') return false;
  if (!data.streak || typeof data.streak.current !== 'number' || typeof data.streak.best !== 'number') return false;
  if (!Array.isArray(data.xpLedger)) return false;
  return true;
}

function applyImport(data) {
  sessions = data.sessions || [];
  exams = data.exams || [];
  revisionQueue = data.revisionQueue || [];
  weeklyGoal = data.weeklyGoal || 300;
  currentStreak = data.streak.current || 0;
  bestStreak = data.streak.best || 0;
  xpLedger.clear();
  (data.xpLedger || []).forEach(entry => xpLedger.set(entry.sessionId, entry));

  // Persist to localStorage
  saveAllData();
  elements.weeklyGoalInput.value = weeklyGoal;
  sortSessions();
}

// --- Keyboard Shortcuts ---
function setupKeyboardShortcuts() {
  document.addEventListener('keydown', (e) => {
    // Only trigger when not typing in an input/textarea/select
    const active = document.activeElement;
    const isTyping = active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT');

    // Escape: close modal or cancel edit
    if (e.key === 'Escape') {
      const modal = elements.confirmModal;
      if (modal && modal.open) {
        modal.close();
        return;
      }
      if (elements.editId.value) {
        resetForm();
        return;
      }
      if (elements.examForm && !elements.examForm.classList.contains('hidden')) {
        elements.examForm.classList.add('hidden');
        document.getElementById('editExamId').value = '';
        document.getElementById('saveExamBtn').textContent = 'Save Exam';
        document.getElementById('examDate').min = new Date().toISOString().split('T')[0];
        return;
      }
      if (elements.revisionForm && !elements.revisionForm.classList.contains('hidden')) {
        elements.revisionForm.classList.add('hidden');
        document.getElementById('editRevisionId').value = '';
        document.getElementById('saveRevisionBtn').textContent = 'Save Revision';
        document.getElementById('revisionDueDate').min = new Date().toISOString().split('T')[0];
        return;
      }
    }

    // Only handle / and n when not typing
    if (isTyping) return;

    // "/" -> focus search input
    if (e.key === '/') {
      e.preventDefault();
      elements.searchInput.focus();
    }

    // "n" -> focus minutes input (new session quick-add)
    if (e.key === 'n' || e.key === 'N') {
      e.preventDefault();
      elements.minutesInput.focus();
    }
  });
}

// Start
init();
