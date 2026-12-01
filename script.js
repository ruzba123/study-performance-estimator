'use strict';

const STORAGE_KEY = 'studywise_records_v1';
let records = loadRecords();
let currentEstimate = null;
let editingId = null;
let toastTimer;

const $ = (id) => document.getElementById(id);
const form = $('estimatorForm');

function loadRecords() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) { return []; }
}
function persistRecords() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
}
function showToast(message) {
  const toast = $('toast');
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2600);
}
function safeNumber(value, fallback = null) {
  if (value === '' || value === null || value === undefined) return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}
function percent(score, maximum) {
  return maximum > 0 ? (score / maximum) * 100 : null;
}
function addTestRow(containerId, values = {}) {
  const container = $(containerId);
  const row = document.createElement('div');
  row.className = 'test-row';
  row.innerHTML = `
    <label>Test name<input type="text" class="test-name" maxlength="60" placeholder="e.g. Topic test"></label>
    <label>Score<input type="number" class="test-score" min="0" step="0.1" placeholder="Score"></label>
    <label>Maximum<input type="number" class="test-max" min="0.1" step="0.1" placeholder="Out of"></label>
    <label>Date<input type="date" class="test-date"></label>
    <button type="button" class="remove-test" aria-label="Remove test">×</button>`;
  row.querySelector('.test-name').value = values.name || '';
  row.querySelector('.test-score').value = values.score ?? '';
  row.querySelector('.test-max').value = values.maximum ?? '';
  row.querySelector('.test-date').value = values.date || '';
  row.querySelector('.remove-test').addEventListener('click', () => row.remove());
  container.appendChild(row);
}
function readTests(containerId) {
  const rows = [...$(containerId).querySelectorAll('.test-row')];
  return rows.filter(row => row.querySelector('.test-score').value !== '' || row.querySelector('.test-max').value !== '')
    .map(row => ({
      name: row.querySelector('.test-name').value.trim() || 'Assessment',
      score: safeNumber(row.querySelector('.test-score').value),
      maximum: safeNumber(row.querySelector('.test-max').value),
      date: row.querySelector('.test-date').value,
    }));
}
function validateTests(tests, label) {
  for (const test of tests) {
    if (test.score === null || test.maximum === null || test.maximum <= 0 || test.score < 0 || test.score > test.maximum) {
      return `${label}: enter a valid score and maximum. The score cannot exceed the maximum.`;
    }
  }
  return '';
}
function collectFormData() {
  const previousTests = readTests('previousTests');
  const practiceTests = readTests('practiceTests');
  const subject = $('subject').value.trim();
  const targetScore = safeNumber($('targetScore').value);
  const studyHours = safeNumber($('studyHours').value);
  const studyDays = safeNumber($('studyDays').value);
  const homeworkPercent = safeNumber($('homeworkPercent').value);
  const completedAssignments = safeNumber($('completedAssignments').value, 0);
  const outstandingAssignments = safeNumber($('outstandingAssignments').value, 0);
  let daysRemaining = safeNumber($('daysRemaining').value);
  const examDate = $('examDate').value;
  if (examDate) {
    const today = new Date(); today.setHours(0,0,0,0);
    const selected = new Date(`${examDate}T00:00:00`);
    daysRemaining = Math.max(0, Math.ceil((selected - today) / 86400000));
  }
  const error = validateTests(previousTests, 'Previous tests') || validateTests(practiceTests, 'Practice tests');
  if (error) throw new Error(error);
  if (!subject) throw new Error('Enter a subject name.');
  if (!$('yearLevel').value) throw new Error('Select your year level.');
  if (targetScore === null || targetScore < 0 || targetScore > 100) throw new Error('Target score must be between 0 and 100.');
  if (studyHours === null || studyHours < 0 || studyHours > 80) throw new Error('Weekly study hours must be between 0 and 80.');
  if (studyDays === null || studyDays < 0 || studyDays > 7 || !Number.isInteger(studyDays)) throw new Error('Study days must be a whole number from 0 to 7.');
  if (homeworkPercent === null || homeworkPercent < 0 || homeworkPercent > 100) throw new Error('Homework completion must be between 0 and 100%.');
  if (completedAssignments < 0 || outstandingAssignments < 0) throw new Error('Assignment counts cannot be negative.');
  if (daysRemaining !== null && (daysRemaining < 0 || daysRemaining > 1000)) throw new Error('Days remaining must be between 0 and 1000.');
  if (previousTests.length === 0 && practiceTests.length === 0) throw new Error('Add at least one previous test or practice test result.');
  return {
    subject, yearLevel: $('yearLevel').value, examName: $('examName').value.trim(),
    previousTests, practiceTests, targetScore, targetGrade: $('targetGrade').value,
    currentGrade: $('currentGrade').value, studyHours, studyDays, homeworkPercent,
    completedAssignments, outstandingAssignments, examDate, daysRemaining,
    prepProgress: Number($('prepProgress').value)
  };
}
function average(values) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}
function calculateEstimate(data) {
  const previous = data.previousTests.map(test => percent(test.score, test.maximum));
  const practice = data.practiceTests.map(test => percent(test.score, test.maximum));
  const previousAverage = average(previous);
  const practiceAverage = average(practice);
  // Test evidence: when both exist, practice results carry 60% and previous tests 40%.
  // If one category is missing, the available category supplies the full base score.
  let baseScore;
  if (previousAverage !== null && practiceAverage !== null) baseScore = previousAverage * 0.4 + practiceAverage * 0.6;
  else baseScore = previousAverage ?? practiceAverage;

  // Study adjustment: 0–15 points, rewarding a sustainable weekly routine and homework completion.
  const hoursFactor = Math.min(data.studyHours / 10, 1);
  const daysFactor = Math.min(data.studyDays / 5, 1);
  const studyAdjustment = (hoursFactor * 7 + daysFactor * 4 + data.homeworkPercent / 100 * 4) - 7.5;

  // Preparation adjustment: preparation progress contributes up to 5 points.
  // Very little time left reduces the adjustment slightly rather than fabricating a score.
  let preparationAdjustment = (data.prepProgress / 100) * 5 - 2.5;
  if (data.daysRemaining !== null && data.daysRemaining <= 7) preparationAdjustment -= 1;
  preparationAdjustment = Math.max(-3.5, Math.min(2.5, preparationAdjustment));

  // Trend adjustment: compare chronological early and recent test averages when possible.
  const dated = [...data.previousTests, ...data.practiceTests]
    .filter(test => test.date)
    .sort((a,b) => new Date(a.date) - new Date(b.date));
  let trendAdjustment = 0;
  if (dated.length >= 2) {
    const early = percent(dated[0].score, dated[0].maximum);
    const recent = percent(dated[dated.length - 1].score, dated[dated.length - 1].maximum);
    trendAdjustment = Math.max(-5, Math.min(5, (recent - early) * 0.2));
  } else if (practice.length >= 2) {
    trendAdjustment = Math.max(-5, Math.min(5, (practice[practice.length - 1] - practice[0]) * 0.2));
  }
  const estimate = Math.round(Math.max(0, Math.min(100, baseScore + studyAdjustment + preparationAdjustment + trendAdjustment)));
  const gap = estimate - data.targetScore;
  let status = estimate >= data.targetScore ? 'On track' : estimate >= data.targetScore - 10 ? 'Needs improvement' : 'Significant improvement needed';
  return {
    ...data, id: editingId || `${Date.now()}-${Math.random().toString(16).slice(2,8)}`,
    createdAt: new Date().toISOString(), estimate, previousAverage, practiceAverage,
    studyAdjustment, preparationAdjustment, trendAdjustment, baseScore, gap, status
  };
}
function gradeFromScore(score) {
  if (score >= 85) return 'A';
  if (score >= 75) return 'B';
  if (score >= 65) return 'C';
  if (score >= 50) return 'D';
  return 'Below pass range';
}
function renderResult(result) {
  $('resultPanel').classList.remove('hidden');
  $('resultScore').textContent = `${result.estimate}%`;
  $('resultGrade').textContent = `Estimated grade: ${gradeFromScore(result.estimate)}`;
  $('resultTarget').textContent = `${result.targetScore}%`;
  $('resultGap').textContent = result.gap >= 0 ? `${result.gap.toFixed(1)} points above target` : `${Math.abs(result.gap).toFixed(1)} points below target`;
  $('resultStatusPill').textContent = result.status;
  $('resultMetrics').innerHTML = [
    ['Previous average', result.previousAverage === null ? '—' : `${result.previousAverage.toFixed(1)}%`],
    ['Practice average', result.practiceAverage === null ? '—' : `${result.practiceAverage.toFixed(1)}%`],
    ['Homework complete', `${result.homeworkPercent}%`],
    ['Study routine', `${result.studyHours} hrs · ${result.studyDays} days`]
  ].map(([label,value]) => `<div class="metric"><span>${label}</span><b>${value}</b></div>`).join('');
  const bars = [
    ['Previous tests', result.previousAverage],
    ['Practice tests', result.practiceAverage],
    ['Estimated result', result.estimate],
    ['Target', result.targetScore]
  ].filter(([,value]) => value !== null);
  $('comparisonChart').innerHTML = bars.map(([label,value]) => `<div class="chart-row ${label === 'Target' ? 'target' : ''}"><span>${label}</span><div class="chart-track"><span style="width:${Math.max(0,Math.min(100,value))}%"></span></div><b>${value.toFixed(1)}%</b></div>`).join('');
  currentEstimate = result;
  $('saveEstimate').textContent = editingId ? 'Update saved estimate' : 'Save estimate';
  renderRecommendations(result);
}
function generateRecommendations(data) {
  const recs = [];
  if ((data.previousAverage ?? data.practiceAverage) < 60) recs.push(['Review the foundations','Your recorded test average is below 60%. Identify the topics where you lost marks and revisit the relevant class notes before attempting another test.']);
  if (data.practiceAverage !== null && data.practiceAverage >= 70) recs.push(['Keep using practice tests','Your practice average is at least 70%. Continue completing timed questions and review mistakes after each attempt.']);
  if (data.studyHours < 5 || data.studyDays < 3) recs.push(['Build a consistent routine','Your current weekly study routine is relatively limited. Try shorter, planned sessions across more days rather than leaving all revision until one day.']);
  if (data.homeworkPercent < 75 || data.outstandingAssignments > 0) recs.push(['Clear outstanding homework',`You have completed ${data.homeworkPercent}% of homework and have ${data.outstandingAssignments} outstanding assignment(s). Prioritise overdue work and ask for help where a task is unclear.`]);
  if (data.estimate < data.targetScore - 10) recs.push(['Break your target into smaller steps',`Your estimate is ${Math.abs(data.gap).toFixed(1)} points below your target. Focus first on the topics that appear most often in your assessments, then check progress with another practice test.`]);
  if (data.daysRemaining !== null && data.daysRemaining <= 14) recs.push(['Prioritise exam preparation',`There are ${data.daysRemaining} day(s) until the exam. Use a short revision plan, practise exam-style questions and leave time to review errors.`]);
  if (data.trendAdjustment > 1) recs.push(['Your results show improvement','Your recent recorded result is higher than the earlier result. Keep the study methods that are working and continue monitoring your scores.']);
  if (data.trendAdjustment < -1) recs.push(['Check what changed in your results','Your recent result is lower than the earlier one. Review the topics and conditions that differed, and adjust your revision plan accordingly.']);
  if (!recs.length) recs.push(['Maintain your current approach','Your submitted information does not show a major area of concern. Keep your routine consistent and update your estimate when you complete another assessment.']);
  return recs;
}
function renderRecommendations(data) {
  const recs = generateRecommendations(data);
  $('recommendationList').classList.remove('empty-state');
  $('recommendationList').innerHTML = recs.map(([title,body],i) => `<article class="recommendation"><span class="rec-icon">${['✧','↗','✓','◎'][i%4]}</span><div><h3>${title}</h3><p>${body}</p></div></article>`).join('');
}
function saveCurrentEstimate() {
  if (!currentEstimate) return;
  const index = records.findIndex(record => record.id === currentEstimate.id);
  if (index >= 0) records[index] = currentEstimate;
  else records.unshift(currentEstimate);
  persistRecords(); editingId = null;
  $('saveEstimate').textContent = 'Save estimate';
  renderAll(); showToast('Estimate saved on this device.');
}
function fillForm(record) {
  const fields = ['subject','yearLevel','examName','targetScore','targetGrade','currentGrade','studyHours','studyDays','homeworkPercent','completedAssignments','outstandingAssignments','examDate','prepProgress'];
  fields.forEach(key => { if ($(key)) $(key).value = record[key] ?? ''; });
  $('prepOutput').textContent = `${record.prepProgress}%`;
  $('daysRemaining').value = record.daysRemaining ?? '';
  $('previousTests').innerHTML = ''; $('practiceTests').innerHTML = '';
  record.previousTests.forEach(test => addTestRow('previousTests',test));
  record.practiceTests.forEach(test => addTestRow('practiceTests',test));
  if (!record.previousTests.length) addTestRow('previousTests');
  if (!record.practiceTests.length) addTestRow('practiceTests');
}
function editRecord(id) {
  const record = records.find(item => item.id === id);
  if (!record) return;
  editingId = id; fillForm(record); navigate('estimator');
  $('resultPanel').classList.add('hidden');
  showToast('Record loaded. Make changes and calculate again.');
}
function deleteRecord(id) {
  if (!confirm('Delete this saved estimate? This cannot be undone.')) return;
  records = records.filter(item => item.id !== id);
  persistRecords(); renderAll(); showToast('Estimate deleted.');
}
function renderRecent() {
  const recent = records.slice(0,3);
  $('dashRecent').className = recent.length ? '' : 'empty-state';
  $('dashRecent').innerHTML = recent.length ? recent.map(r => `<div class="record-row"><div><strong>${escapeHtml(r.subject)}</strong><small>${escapeHtml(r.examName || r.yearLevel)} · ${new Date(r.createdAt).toLocaleDateString()}</small></div><span class="record-score">${r.estimate}%</span></div>`).join('') : 'Your saved estimates will appear here.';
}
function renderHistory() {
  $('historyCount').textContent = records.length;
  $('subjectCount').textContent = new Set(records.map(r => r.subject.toLowerCase())).size;
  if (records.length > 1) {
    const diff = records[0].estimate - records[1].estimate;
    $('historyChange').textContent = `${diff > 0 ? '+' : ''}${diff}%`;
  } else $('historyChange').textContent = '—';
  const chartRecords = [...records].reverse().slice(-10);
  $('historyChart').className = chartRecords.length ? 'history-chart' : 'history-chart empty-state';
  $('historyChart').innerHTML = chartRecords.length ? chartRecords.map(r => `<div class="history-column" title="${escapeHtml(r.subject)}: ${r.estimate}%"><b>${r.estimate}%</b><div class="column-bar" style="height:${Math.max(3,r.estimate)}%"></div><small>${new Date(r.createdAt).toLocaleDateString(undefined,{day:'numeric',month:'short'})}</small></div>`).join('') : 'Save at least one estimate to view your trend.';
  $('historyList').className = records.length ? '' : 'empty-state';
  $('historyList').innerHTML = records.length ? records.map(r => `<div class="record-row"><div><strong>${escapeHtml(r.subject)} · ${r.estimate}%</strong><small>${escapeHtml(r.examName || r.yearLevel)} · Target ${r.targetScore}% · ${new Date(r.createdAt).toLocaleString()}</small></div><div class="history-actions"><button class="small-btn" data-edit="${r.id}">Edit</button><button class="small-btn delete" data-delete="${r.id}">Delete</button></div></div>`).join('') : 'No saved estimates yet.';
  $('historyList').querySelectorAll('[data-edit]').forEach(btn => btn.addEventListener('click', () => editRecord(btn.dataset.edit)));
  $('historyList').querySelectorAll('[data-delete]').forEach(btn => btn.addEventListener('click', () => deleteRecord(btn.dataset.delete)));
}
function renderDashboard() {
  const latest = records[0];
  if (!latest) {
    ['dashEstimate','dashPractice','dashHomework','dashDays'].forEach(id => $(id).textContent = '—');
    $('dashSubject').textContent = 'No estimate yet'; $('dashStatus').textContent = 'No result available';
    $('dashTargetText').textContent = 'Create an estimate to see how you are tracking towards your target.';
    $('dashDonutValue').textContent = '—'; $('dashDonut').style.setProperty('--score',0); $('dashScoreBar').style.width = '0%'; $('dashScoreLabel').textContent = '—';
  } else {
    $('dashEstimate').textContent = `${latest.estimate}%`; $('dashSubject').textContent = latest.subject;
    $('dashPractice').textContent = latest.practiceAverage === null ? '—' : `${latest.practiceAverage.toFixed(1)}%`;
    $('dashHomework').textContent = `${latest.homeworkPercent}%`;
    $('dashDays').textContent = latest.daysRemaining === null ? '—' : latest.daysRemaining;
    $('dashStatus').textContent = latest.status;
    $('dashTargetText').textContent = `${Math.abs(latest.gap).toFixed(1)} points ${latest.gap >= 0 ? 'above' : 'below'} your ${latest.targetScore}% target.`;
    $('dashDonutValue').textContent = `${latest.estimate}%`; $('dashDonut').style.setProperty('--score',latest.estimate);
    $('dashScoreBar').style.width = `${latest.estimate}%`; $('dashScoreLabel').textContent = `${latest.estimate}%`;
  }
  renderRecent();
}
function renderAll() { renderDashboard(); renderHistory(); if (records[0]) renderRecommendations(records[0]); }
function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
}
function navigate(sectionId) {
  document.querySelectorAll('.page-section').forEach(section => section.classList.toggle('active-section',section.id === sectionId));
  document.querySelectorAll('.nav-link').forEach(link => link.classList.toggle('active',link.dataset.section === sectionId));
  const titles = {dashboard:'Dashboard',estimator:'Performance estimator',progress:'My progress',recommendations:'Recommendations',settings:'Settings'};
  $('pageTitle').textContent = titles[sectionId] || 'Dashboard';
  $('sidebar').classList.remove('open');
  window.scrollTo({top:0,behavior:'smooth'});
}
document.querySelectorAll('.nav-link, a[href^="#"]').forEach(link => {
  link.addEventListener('click', event => {
    const id = link.getAttribute('href').slice(1);
    if ($(id)?.classList.contains('page-section')) { event.preventDefault(); navigate(id); }
  });
});
$('menuToggle').addEventListener('click', () => $('sidebar').classList.toggle('open'));
$('addPrevious').addEventListener('click', () => addTestRow('previousTests'));
$('addPractice').addEventListener('click', () => addTestRow('practiceTests'));
$('prepProgress').addEventListener('input', event => $('prepOutput').textContent = `${event.target.value}%`);
$('examDate').addEventListener('change', event => {
  if (!event.target.value) return;
  const today = new Date(); today.setHours(0,0,0,0);
  const selected = new Date(`${event.target.value}T00:00:00`);
  $('daysRemaining').value = Math.max(0,Math.ceil((selected-today)/86400000));
});
form.addEventListener('submit', event => {
  event.preventDefault(); $('formError').textContent = '';
  try {
    const data = collectFormData();
    currentEstimate = calculateEstimate(data);
    renderResult(currentEstimate);
    $('resultPanel').scrollIntoView({behavior:'smooth',block:'start'});
  } catch (error) { $('formError').textContent = error.message; }
});
$('saveEstimate').addEventListener('click', saveCurrentEstimate);
$('editLatest').addEventListener('click', () => { if (currentEstimate) { fillForm(currentEstimate); $('resultPanel').classList.add('hidden'); window.scrollTo({top:0,behavior:'smooth'}); } });
$('resetForm').addEventListener('click', () => setTimeout(() => {
  $('previousTests').innerHTML=''; $('practiceTests').innerHTML='';
  addTestRow('previousTests'); addTestRow('practiceTests'); $('prepOutput').textContent='50%';
  $('formError').textContent=''; $('resultPanel').classList.add('hidden'); currentEstimate=null; editingId=null;
},0));
function exportRecords() {
  const blob = new Blob([JSON.stringify(records,null,2)],{type:'application/json'});
  const url = URL.createObjectURL(blob); const a = document.createElement('a');
  a.href=url; a.download='studywise-records.json'; a.click(); URL.revokeObjectURL(url);
  showToast('Your data export has started.');
}
$('exportData').addEventListener('click',exportRecords);
$('settingsExport').addEventListener('click',exportRecords);
$('clearData').addEventListener('click',() => {
  if (!records.length) { showToast('There are no saved records to delete.'); return; }
  if (!confirm('Delete ALL saved Studywise records from this browser?')) return;
  records=[]; persistRecords(); renderAll(); $('recommendationList').className='recommendation-list empty-state';
  $('recommendationList').textContent='Calculate an estimate to receive recommendations based on your study information.';
  showToast('All saved records have been deleted.');
});
$('showFormula').addEventListener('click',() => $('formulaDetails').classList.toggle('hidden'));
addTestRow('previousTests'); addTestRow('practiceTests');
renderAll();
$('todayLabel').textContent = new Date().toLocaleDateString(undefined,{weekday:'long',day:'numeric',month:'long'}).toUpperCase();
