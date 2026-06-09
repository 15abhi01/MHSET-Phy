// Main Application Logic for Mock Test Platform

document.addEventListener('DOMContentLoaded', () => {
    // Initialise LocalStorage states if empty
    if (!localStorage.getItem('MOCK_TEST_COMPLETED')) {
        localStorage.setItem('MOCK_TEST_COMPLETED', JSON.stringify({}));
    }
    
    // Global App State
    const AppState = {
        currentView: 'dashboard-view',
        selectedDomain: null, // Domain object
        selectedMode: null,   // 'Similar' or 'Different'
        activeTest: null,     // Test object
        activeQuestionIdx: 0,
        userAnswers: {},      // qNo -> selected option ('A', 'B', 'C', 'D')
        markedForReview: {},  // qNo -> boolean
        questionTimes: {},    // qNo -> seconds spent
        testTimerInterval: null,
        questionTimerInterval: null,
        testTimeRemaining: 0,
        testTotalTimeSpent: 0,
        isPracticeMode: false,
        instantChecked: {}    // qNo -> boolean (whether checked in practice mode)
    };

    // DOM Elements
    const views = {
        dashboard: document.getElementById('dashboard-view'),
        modeSelect: document.getElementById('mode-select-view'),
        lobby: document.getElementById('lobby-view'),
        test: document.getElementById('test-view'),
        analytics: document.getElementById('analytics-view')
    };

    // Initialize application
    init();

    function init() {
        renderDashboard();
        setupGlobalEventListeners();
    }

    // View Switching
    function switchView(viewId) {
        Object.keys(views).forEach(key => {
            if (views[key].id === viewId) {
                views[key].classList.add('active');
            } else {
                views[key].classList.remove('active');
            }
        });
        AppState.currentView = viewId;
        window.scrollTo(0, 0);
    }

    function setupGlobalEventListeners() {
        // Back buttons
        document.querySelectorAll('.btn-back').forEach(btn => {
            btn.addEventListener('click', () => {
                if (AppState.currentView === 'mode-select-view') {
                    switchView('dashboard-view');
                } else if (AppState.currentView === 'lobby-view') {
                    switchView('mode-select-view');
                } else if (AppState.currentView === 'test-view') {
                    if (confirm('Are you sure you want to exit the test? Your current progress will be lost.')) {
                        cleanupTestTimers();
                        switchView('lobby-view');
                    }
                } else if (AppState.currentView === 'analytics-view') {
                    renderDashboard();
                    switchView('dashboard-view');
                }
            });
        });

        // Reset all progress button
        const resetBtn = document.getElementById('reset-all-btn');
        if (resetBtn) {
            resetBtn.addEventListener('click', () => {
                if (confirm('Are you sure you want to reset all test progress? This will permanently clear your readiness scores and test history.')) {
                    localStorage.setItem('MOCK_TEST_COMPLETED', JSON.stringify({}));
                    renderDashboard();
                    alert('Progress reset successfully!');
                }
            });
        }

        // Mode select choices
        const selectSimilarBtn = document.getElementById('select-similar-btn');
        const selectDifferentBtn = document.getElementById('select-different-btn');
        
        if (selectSimilarBtn) {
            selectSimilarBtn.addEventListener('click', () => {
                AppState.selectedMode = 'Similar';
                renderLobby();
                switchView('lobby-view');
            });
        }
        
        if (selectDifferentBtn) {
            selectDifferentBtn.addEventListener('click', () => {
                AppState.selectedMode = 'Different';
                renderLobby();
                switchView('lobby-view');
            });
        }
    }

    // ----------------------------------------------------
    // DASHBOARD VIEW
    // ----------------------------------------------------
    function getCompletedTests() {
        try {
            return JSON.parse(localStorage.getItem('MOCK_TEST_COMPLETED')) || {};
        } catch(e) {
            return {};
        }
    }

    function saveCompletedTest(testId, stats) {
        const completed = getCompletedTests();
        completed[testId] = stats;
        localStorage.setItem('MOCK_TEST_COMPLETED', JSON.stringify(completed));
    }

    function calculateDomainStats(domainId) {
        const completed = getCompletedTests();
        const domainData = window.MOCK_TEST_QUESTIONS.find(d => d.domainId === domainId);
        
        if (!domainData) return { readiness: 0, completedCount: 0, totalCount: 15, avgAccuracy: 0, avgSpeed: 0 };
        
        let completedCount = 0;
        let totalAccuracy = 0;
        let totalTimeSpent = 0;
        let totalQuestionsSolved = 0;
        
        domainData.tests.forEach(test => {
            const result = completed[test.testId];
            if (result) {
                completedCount++;
                totalAccuracy += (result.score / result.maxMarks) * 100;
                totalTimeSpent += result.timeSpent;
                totalQuestionsSolved += result.questionsCount;
            }
        });
        
        const avgAccuracy = completedCount > 0 ? totalAccuracy / completedCount : 0;
        const avgSpeed = totalQuestionsSolved > 0 ? totalTimeSpent / totalQuestionsSolved : 0; // seconds per question
        
        // Readiness Score = (Accuracy * 0.70) + (SpeedFactor * 0.30)
        // SpeedFactor: 60s or less = 100 points, 120s or more = 0 points, linear in between
        let speedFactor = 0;
        if (completedCount > 0) {
            if (avgSpeed <= 60) {
                speedFactor = 100;
            } else if (avgSpeed >= 120) {
                speedFactor = 0;
            } else {
                speedFactor = ((120 - avgSpeed) / 60) * 100;
            }
        }
        
        const readiness = completedCount > 0 ? Math.round((avgAccuracy * 0.70) + (speedFactor * 0.30)) : 0;
        
        return {
            readiness,
            completedCount,
            totalCount: domainData.tests.length,
            avgAccuracy: Math.round(avgAccuracy),
            avgSpeed: Math.round(avgSpeed)
        };
    }

    function renderDashboard() {
        const bentoContainer = document.getElementById('dashboard-bento-grid');
        if (!bentoContainer) return;
        bentoContainer.innerHTML = '';
        
        const completed = getCompletedTests();
        const domains = window.MOCK_TEST_QUESTIONS;
        
        // Calculate Global Readiness
        let totalReadinessSum = 0;
        let activeDomainCount = 0;
        let globalTotalCompleted = 0;
        let globalTotalQuestions = 0;
        let globalTotalTime = 0;
        let globalTotalSolved = 0;
        
        const domainStats = {};
        
        domains.forEach(d => {
            const stats = calculateDomainStats(d.domainId);
            domainStats[d.domainId] = stats;
            globalTotalCompleted += stats.completedCount;
            globalTotalQuestions += stats.totalCount;
            
            if (stats.completedCount > 0) {
                totalReadinessSum += stats.readiness;
                activeDomainCount++;
            }
        });
        
        // Calculate global aggregates from localStorage
        Object.values(completed).forEach(t => {
            globalTotalTime += t.timeSpent;
            globalTotalSolved += t.correctAnswers + t.incorrectAnswers; // total attempted
        });
        
        const globalReadiness = activeDomainCount > 0 ? Math.round(totalReadinessSum / activeDomainCount) : 0;
        const globalAvgSpeed = globalTotalSolved > 0 ? Math.round(globalTotalTime / globalTotalSolved) : 0;
        
        // Render Global Stats Card (Bento Top)
        const globalStatsCard = document.createElement('div');
        globalStatsCard.className = 'global-stats-card';
        
        // Circular progress svg
        const strokeDashOffset = 282.6 - (282.6 * globalReadiness) / 100;
        globalStatsCard.innerHTML = `
            <div class="global-readiness-circle">
                <div class="readiness-ring">
                    <svg>
                        <circle class="ring-bg" cx="50" cy="50" r="45"></circle>
                        <circle class="ring-fill" cx="50" cy="50" r="45" stroke-dasharray="282.6" stroke-dashoffset="${strokeDashOffset}"></circle>
                    </svg>
                    <div class="readiness-text">${globalReadiness}%</div>
                </div>
                <div class="domain-readiness-label" style="color: var(--primary-color)">Overall Readiness</div>
            </div>
            <div class="stats-grid">
                <div class="stat-item">
                    <div class="stat-val">${globalTotalCompleted} / ${globalTotalQuestions}</div>
                    <div class="stat-label">Tests Completed</div>
                </div>
                <div class="stat-item">
                    <div class="stat-val">${globalAvgSpeed}s</div>
                    <div class="stat-label">Avg. Speed / Question</div>
                </div>
                <div class="stat-item">
                    <div class="stat-val">${globalTotalSolved}</div>
                    <div class="stat-label">Total Solved</div>
                </div>
            </div>
        `;
        bentoContainer.appendChild(globalStatsCard);
        
        // Render Domain Cards
        domains.forEach(d => {
            const stats = domainStats[d.domainId];
            
            const card = document.createElement('div');
            card.className = 'domain-card';
            card.addEventListener('click', () => {
                AppState.selectedDomain = d;
                // Transition to Mode Selection
                document.getElementById('mode-domain-title').textContent = `${d.domainId}: ${d.domainName}`;
                // Set theme color class on modal/box
                const modeBox = document.querySelector('.mode-select-box');
                modeBox.className = 'mode-select-box'; // reset
                modeBox.classList.add(`theme-${d.domainId}`);
                switchView('mode-select-view');
            });
            
            card.innerHTML = `
                <div>
                    <div class="card-header">
                        <span class="domain-badge theme-${d.domainId}">${d.domainId}</span>
                        <span class="domain-readiness-label" style="color: var(--theme-${d.domainId.toLowerCase()}-color)">Readiness: ${stats.readiness}%</span>
                    </div>
                    <h3>${d.domainName}</h3>
                    <div class="card-meta">${d.tests.length} tests available | Target: 60s/q</div>
                </div>
                <div class="card-progress" style="color: var(--theme-${d.domainId.toLowerCase()}-color)">
                    <div class="progress-label-row">
                        <span>Completed: ${stats.completedCount}/${stats.totalCount}</span>
                        <span>Avg Acc: ${stats.avgAccuracy}%</span>
                    </div>
                    <div class="progress-bar-container">
                        <div class="progress-bar-fill" style="width: ${(stats.completedCount / stats.totalCount) * 100}%"></div>
                    </div>
                </div>
            `;
            bentoContainer.appendChild(card);
        });
        
        // Render Diagnostics Card (Full width horizontal panel)
        const diagnosticCard = document.createElement('div');
        diagnosticCard.className = 'recommendations-card size-full';
        
        // Compute weak subdomains (accuracy < 70% or average speed > 60s)
        const weakSubdomains = [];
        domains.forEach(d => {
            const subdStats = {};
            d.tests.forEach(t => {
                const res = completed[t.testId];
                if (res) {
                    // Accuracy per subdomain
                    if (res.subdomainPerformance) {
                        Object.keys(res.subdomainPerformance).forEach(s => {
                            if (!subdStats[s]) subdStats[s] = { correct: 0, total: 0, time: 0 };
                            subdStats[s].correct += res.subdomainPerformance[s].correct;
                            subdStats[s].total += res.subdomainPerformance[s].total;
                        });
                    }
                    // Speed per subdomain
                    if (res.subdomainTimes) {
                        Object.keys(res.subdomainTimes).forEach(s => {
                            if (!subdStats[s]) subdStats[s] = { correct: 0, total: 0, time: 0 };
                            subdStats[s].time += res.subdomainTimes[s].totalTime;
                        });
                    }
                }
            });
            
            Object.keys(subdStats).forEach(s => {
                const total = subdStats[s].total;
                const correct = subdStats[s].correct;
                const time = subdStats[s].time;
                const acc = total > 0 ? (correct / total) * 100 : 100;
                const avgSpeed = total > 0 ? time / total : 0;
                
                if (acc < 70 || avgSpeed > 60) {
                    weakSubdomains.push({
                        subdomain: s,
                        domainId: d.domainId,
                        domainName: d.domainName,
                        accuracy: Math.round(acc),
                        speed: Math.round(avgSpeed),
                        reason: acc < 70 ? `${Math.round(acc)}% Accuracy` : `${Math.round(avgSpeed)}s Avg. Speed`
                    });
                }
            });
        });
        
        // Sort weak subdomains so the worst ones are first
        weakSubdomains.sort((a, b) => a.accuracy - b.accuracy);
        
        let recsHTML = '';
        if (weakSubdomains.length > 0) {
            weakSubdomains.slice(0, 4).forEach(w => {
                recsHTML += `
                    <div class="rec-item">
                        <div class="rec-title">${w.subdomain}</div>
                        <div class="rec-domain">${w.domainId}: ${w.domainName}</div>
                        <div style="font-size: 11px; margin-top:4px; display:flex; justify-content:space-between;">
                            <span style="color: var(--danger-color); font-weight:600;">⚠️ ${w.reason}</span>
                            <span class="rec-action" data-domain-id="${w.domainId}">Practice Now →</span>
                        </div>
                    </div>
                `;
            });
        } else {
            recsHTML = `
                <div style="grid-column: span 4; text-align:center; padding: 20px 10px; color: var(--text-muted); font-size:13px;">
                    ✨ Keep solving! No weak topics detected yet. Your prep looks solid!
                </div>
            `;
        }
        
        diagnosticCard.innerHTML = `
            <h3>🎯 Weak Subtopics</h3>
            <div class="rec-grid">
                ${recsHTML}
            </div>
        `;
        bentoContainer.appendChild(diagnosticCard);
        
        // Wire clicks inside recommendation box
        diagnosticCard.querySelectorAll('.rec-action').forEach(action => {
            action.addEventListener('click', (e) => {
                const domId = e.target.getAttribute('data-domain-id');
                const d = domains.find(x => x.domainId === domId);
                if (d) {
                    AppState.selectedDomain = d;
                    document.getElementById('mode-domain-title').textContent = `${d.domainId}: ${d.domainName}`;
                    const modeBox = document.querySelector('.mode-select-box');
                    modeBox.className = 'mode-select-box';
                    modeBox.classList.add(`theme-${d.domainId}`);
                    switchView('mode-select-view');
                }
            });
        });
    }

    // ----------------------------------------------------
    // LOBBY VIEW (Test Selection)
    // ----------------------------------------------------
    function renderLobby() {
        const domain = AppState.selectedDomain;
        const mode = AppState.selectedMode;
        
        const lobbyTitle = document.getElementById('lobby-title');
        const lobbyMeta = document.getElementById('lobby-meta');
        const listContainer = document.getElementById('lobby-test-list');
        
        if (!domain || !lobbyTitle || !listContainer) return;
        
        lobbyTitle.textContent = `${domain.domainId}: ${domain.domainName}`;
        lobbyMeta.textContent = `Practicing ${mode} Tests (Target: 60s per question)`;
        
        // Filter tests by selected mode
        const filteredTests = domain.tests.filter(t => t.testType === mode);
        
        listContainer.innerHTML = '';
        const completed = getCompletedTests();
        
        filteredTests.forEach(test => {
            const card = document.createElement('div');
            card.className = 'test-card';
            
            const result = completed[test.testId];
            
            let statusText = 'Not Started';
            let statusClass = 'unvisited';
            let scoreText = '';
            let speedText = '';
            
            if (result) {
                statusText = 'Completed';
                statusClass = 'answered';
                scoreText = `Score: ${result.score} / ${result.maxMarks} (${Math.round((result.score / result.maxMarks) * 100)}%)`;
                speedText = `Avg. Speed: ${Math.round(result.timeSpent / result.questionsCount)}s / question`;
            }
            
            card.innerHTML = `
                <div>
                    <div class="test-card-header">
                        <span class="test-badge ${test.testType.toLowerCase()}">${test.testType} Test</span>
                        <span style="font-size:11px; font-weight:600;" class="review-status-label ${statusClass}">${statusText}</span>
                    </div>
                    <h4>${test.testName}</h4>
                    <div class="test-stats">
                        <span>📋 Questions: ${test.questionsCount}</span>
                        <span>💯 Max Marks: ${test.maxMarks}</span>
                        ${scoreText ? `<span>🎯 ${scoreText}</span>` : ''}
                        ${speedText ? `<span>⏱️ ${speedText}</span>` : ''}
                    </div>
                </div>
                <div class="test-actions">
                    <button class="btn btn-primary" onclick="window.startMockTest('${test.testId}', false)">Exam Mode</button>
                    <button class="btn btn-secondary" onclick="window.startMockTest('${test.testId}', true)">Practice Mode</button>
                </div>
            `;
            listContainer.appendChild(card);
        });
    }

    // ----------------------------------------------------
    // TEST WORKING INTERFACE
    // ----------------------------------------------------
    window.startMockTest = function(testId, isPracticeMode) {
        const domain = AppState.selectedDomain;
        const test = domain.tests.find(t => t.testId === testId);
        
        if (!test) return;
        
        // Set App States
        AppState.activeTest = test;
        AppState.activeQuestionIdx = 0;
        AppState.userAnswers = {};
        AppState.markedForReview = {};
        AppState.questionTimes = {};
        AppState.instantChecked = {};
        AppState.isPracticeMode = isPracticeMode;
        
        // Pre-initialize question timers
        test.questions.forEach(q => {
            AppState.questionTimes[q.qNo] = 0;
        });
        
        // 60 seconds per question
        AppState.testTimeRemaining = test.questionsCount * 60;
        AppState.testTotalTimeSpent = 0;
        
        // Start timers
        cleanupTestTimers();
        startTestTimers();
        
        // Set Theme Color
        const testLayout = document.querySelector('.exam-layout');
        testLayout.className = 'exam-layout';
        testLayout.classList.add(`theme-${domain.domainId}`);
        
        // Render Workspace
        renderQuestion();
        renderPalette();
        
        switchView('test-view');
    };

    function startTestTimers() {
        // Test level overall countdown
        AppState.testTimerInterval = setInterval(() => {
            AppState.testTimeRemaining--;
            AppState.testTotalTimeSpent++;
            updateTimerDisplay();
            
            if (AppState.testTimeRemaining <= 0) {
                alert('Time is up! Submitting your test automatically.');
                submitMockTest();
            }
        }, 1000);
        
        // Current question individual timer
        AppState.questionTimerInterval = setInterval(() => {
            const currentQ = AppState.activeTest.questions[AppState.activeQuestionIdx];
            if (currentQ) {
                AppState.questionTimes[currentQ.qNo]++;
            }
        }, 1000);
    }

    function cleanupTestTimers() {
        if (AppState.testTimerInterval) clearInterval(AppState.testTimerInterval);
        if (AppState.questionTimerInterval) clearInterval(AppState.questionTimerInterval);
    }

    function updateTimerDisplay() {
        const timerVal = document.getElementById('timer-value');
        if (!timerVal) return;
        
        const mins = Math.floor(AppState.testTimeRemaining / 60);
        const secs = AppState.testTimeRemaining % 60;
        
        timerVal.textContent = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
        
        // Add visual pulse warning below 2 minutes (120 seconds)
        if (AppState.testTimeRemaining <= 120) {
            timerVal.classList.add('warning-time');
        } else {
            timerVal.classList.remove('warning-time');
        }
    }

    function renderQuestion() {
        const test = AppState.activeTest;
        const qIdx = AppState.activeQuestionIdx;
        const question = test.questions[qIdx];
        
        const qNumBadge = document.getElementById('question-number-badge');
        const freqBadge = document.getElementById('frequency-badge');
        const qTextBox = document.getElementById('question-text-box');
        const optList = document.getElementById('options-list');
        const feedbackContainer = document.getElementById('instant-feedback-container');
        
        qNumBadge.textContent = `Question ${qIdx + 1} of ${test.questionsCount}`;
        freqBadge.textContent = question.frequency || "Concept frequency: Medium";
        
        // Render Question Text (with KaTeX parsing)
        qTextBox.innerHTML = parseMathInText(question.questionText);
        
        // Render Options
        optList.innerHTML = '';
        feedbackContainer.innerHTML = '';
        
        const optionsKeys = ['A', 'B', 'C', 'D'];
        optionsKeys.forEach(key => {
            const optionText = question.options[key];
            if (!optionText) return;
            
            const card = document.createElement('div');
            card.className = 'option-card';
            
            // If answered previously
            if (AppState.userAnswers[question.qNo] === key) {
                card.classList.add('selected');
            }
            
            // Practice Mode evaluation highlights
            if (AppState.isPracticeMode && AppState.instantChecked[question.qNo]) {
                if (key === question.correctAnswer) {
                    card.classList.add('correct');
                } else if (AppState.userAnswers[question.qNo] === key) {
                    card.classList.add('incorrect');
                }
            }
            
            card.innerHTML = `
                <span class="option-letter">${key}</span>
                <span class="option-text">${parseMathInText(optionText)}</span>
            `;
            
            card.addEventListener('click', () => {
                // If practice mode and already checked, lock answer
                if (AppState.isPracticeMode && AppState.instantChecked[question.qNo]) return;
                
                // Select answer
                AppState.userAnswers[question.qNo] = key;
                
                // Refresh option cards
                document.querySelectorAll('.option-card').forEach(c => c.classList.remove('selected'));
                card.classList.add('selected');
                
                // Update navigation state
                renderPalette();
            });
            
            optList.appendChild(card);
        });
        
        // Trigger KaTeX rendering
        renderKaTeXInDocument();
        
        // Set correct control buttons
        renderControlsButtons();
        
        // If checked in practice mode, render check overlay
        if (AppState.isPracticeMode && AppState.instantChecked[question.qNo]) {
            showPracticeFeedback();
        }
    }

    function renderControlsButtons() {
        const controls = document.getElementById('exam-action-controls');
        if (!controls) return;
        
        const qIdx = AppState.activeQuestionIdx;
        const test = AppState.activeTest;
        const currentQ = test.questions[qIdx];
        
        controls.innerHTML = '';
        
        // Previous Button
        const prevBtn = document.createElement('button');
        prevBtn.className = `btn btn-secondary ${qIdx === 0 ? 'disabled' : ''}`;
        prevBtn.textContent = '◀ Previous';
        prevBtn.disabled = qIdx === 0;
        prevBtn.addEventListener('click', () => {
            if (qIdx > 0) {
                AppState.activeQuestionIdx--;
                renderQuestion();
                renderPalette();
            }
        });
        controls.appendChild(prevBtn);
        
        // Mark for Review / Checked btn
        if (AppState.isPracticeMode) {
            const isChecked = AppState.instantChecked[currentQ.qNo];
            const checkBtn = document.createElement('button');
            checkBtn.className = `btn btn-primary ${isChecked ? 'disabled' : ''}`;
            checkBtn.textContent = isChecked ? 'Checked ✓' : 'Check Answer';
            checkBtn.disabled = isChecked;
            checkBtn.addEventListener('click', () => {
                if (!AppState.userAnswers[currentQ.qNo]) {
                    alert('Please select an option first!');
                    return;
                }
                AppState.instantChecked[currentQ.qNo] = true;
                renderQuestion(); // Rerender to show highlights
            });
            controls.appendChild(checkBtn);
        } else {
            // Mark for Review in Exam Mode
            const isMarked = AppState.markedForReview[currentQ.qNo];
            const markBtn = document.createElement('button');
            markBtn.className = `btn ${isMarked ? 'btn-warning' : 'btn-secondary'}`;
            markBtn.textContent = isMarked ? 'Unmark' : '★ Mark for Review';
            markBtn.addEventListener('click', () => {
                AppState.markedForReview[currentQ.qNo] = !isMarked;
                renderControlsButtons();
                renderPalette();
            });
            controls.appendChild(markBtn);
        }
        
        // Next / Submit Button
        if (qIdx === test.questionsCount - 1) {
            const submitBtn = document.createElement('button');
            submitBtn.className = 'btn btn-danger';
            submitBtn.textContent = 'Submit Test 🛑';
            submitBtn.addEventListener('click', () => {
                if (confirm('Are you sure you want to end the test and submit?')) {
                    submitMockTest();
                }
            });
            controls.appendChild(submitBtn);
        } else {
            const nextBtn = document.createElement('button');
            nextBtn.className = 'btn btn-primary';
            nextBtn.textContent = 'Next ▶';
            nextBtn.addEventListener('click', () => {
                AppState.activeQuestionIdx++;
                renderQuestion();
                renderPalette();
            });
            controls.appendChild(nextBtn);
        }
    }

    function showPracticeFeedback() {
        const feedbackContainer = document.getElementById('instant-feedback-container');
        const qIdx = AppState.activeQuestionIdx;
        const question = AppState.activeTest.questions[qIdx];
        const selected = AppState.userAnswers[question.qNo];
        const correct = question.correctAnswer;
        
        const feedback = document.createElement('div');
        if (selected === correct) {
            feedback.className = 'instant-feedback-box correct';
            feedback.innerHTML = `<strong>Correct!</strong> Choice (${correct}) is correct. (Solve time: ${AppState.questionTimes[question.qNo]}s)`;
        } else {
            feedback.className = 'instant-feedback-box incorrect';
            feedback.innerHTML = `<strong>Incorrect!</strong> You chose (${selected}). Correct answer is choice (${correct}). (Solve time: ${AppState.questionTimes[question.qNo]}s)`;
        }
        feedbackContainer.appendChild(feedback);
    }

    function renderPalette() {
        const paletteContainer = document.getElementById('question-palette-grid');
        if (!paletteContainer) return;
        paletteContainer.innerHTML = '';
        
        const test = AppState.activeTest;
        test.questions.forEach((q, idx) => {
            const btn = document.createElement('div');
            btn.className = 'palette-btn';
            btn.textContent = idx + 1;
            
            // Check status for coloring
            const isAnswered = AppState.userAnswers[q.qNo] !== undefined;
            const isMarked = AppState.markedForReview[q.qNo];
            
            if (AppState.activeQuestionIdx === idx) {
                btn.classList.add('active');
            }
            
            if (isMarked) {
                btn.classList.add('marked');
            } else if (isAnswered) {
                btn.classList.add('answered');
            } else if (AppState.questionTimes[q.qNo] > 0) {
                btn.classList.add('visited');
            } else {
                btn.classList.add('unvisited');
            }
            
            btn.addEventListener('click', () => {
                AppState.activeQuestionIdx = idx;
                renderQuestion();
                renderPalette();
            });
            
            paletteContainer.appendChild(btn);
        });
    }

    // ----------------------------------------------------
    // MATH RENDERING (LaTeX with KaTeX)
    // ----------------------------------------------------
    function parseMathInText(text) {
        if (!text) return "";
        // Replace LaTeX blocks so they are targeted by our script compilation
        // We will scan for $...$ and $$...$$ blocks
        // For standard inline, replace $...$ with <span class="math-inline">...</span>
        // For display, replace $$...$$ with <div class="math-display">...</div>
        
        let formatted = text;
        // Escape standard HTML characters
        formatted = formatted
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;");
            
        // Restore math blocks
        // Regex to search display math $$...$$
        formatted = formatted.replace(/\$\$(.*?)\$\$/gs, '<div class="math-display">$1</div>');
        // Regex to search inline math $...$
        formatted = formatted.replace(/\$(.*?)\$/g, '<span class="math-inline">$1</span>');
        
        // Keep standard newlines working in HTML
        formatted = formatted.replace(/\n/g, '<br/>');
        return formatted;
    }

    function renderKaTeXInDocument() {
        // Render displays
        document.querySelectorAll('.math-display').forEach(el => {
            try {
                const math = el.textContent || el.innerText;
                katex.render(math, el, { displayMode: true, throwOnError: false });
            } catch(e) {
                console.error("KaTeX error display:", e);
            }
        });
        
        // Render inlines
        document.querySelectorAll('.math-inline').forEach(el => {
            try {
                const math = el.textContent || el.innerText;
                katex.render(math, el, { displayMode: false, throwOnError: false });
            } catch(e) {
                console.error("KaTeX error inline:", e);
            }
        });
    }

    // ----------------------------------------------------
    // TEST SUBMISSION & ANALYTICS VIEW
    // ----------------------------------------------------
    function submitMockTest() {
        cleanupTestTimers();
        
        const test = AppState.activeTest;
        const answers = AppState.userAnswers;
        
        let correctCount = 0;
        let incorrectCount = 0;
        let unansweredCount = 0;
        
        // Subdomain Performance aggregation
        const subdPerf = {};
        // Subdomain Time spent aggregation
        const subdTimes = {};
        
        test.questions.forEach(q => {
            const userAns = answers[q.qNo];
            const correctAns = q.correctAnswer;
            const subd = q.subdomain;
            const timeSpent = AppState.questionTimes[q.qNo] || 0;
            
            // Subdomain Stats Init
            if (!subdPerf[subd]) subdPerf[subd] = { correct: 0, total: 0 };
            subdPerf[subd].total++;
            
            if (!subdTimes[subd]) subdTimes[subd] = { totalTime: 0, count: 0 };
            subdTimes[subd].totalTime += timeSpent;
            subdTimes[subd].count++;
            
            if (userAns === undefined) {
                unansweredCount++;
            } else if (userAns === correctAns) {
                correctCount++;
                subdPerf[subd].correct++;
            } else {
                incorrectCount++;
            }
        });
        
        const score = correctCount * 2;
        const maxMarks = test.questionsCount * 2;
        
        // Save result object to localStorage
        const resultStats = {
            testId: test.testId,
            testName: test.testName,
            domainId: AppState.selectedDomain.domainId,
            questionsCount: test.questionsCount,
            maxMarks,
            score,
            correctAnswers: correctCount,
            incorrectAnswers: incorrectCount,
            unanswered: unansweredCount,
            timeSpent: AppState.testTotalTimeSpent,
            subdomainPerformance: subdPerf,
            subdomainTimes: subdTimes,
            date: new Date().toLocaleDateString()
        };
        
        saveCompletedTest(test.testId, resultStats);
        
        // Render Analytics Screens
        renderAnalytics(resultStats);
        switchView('analytics-view');
    }

    // Global variable to keep track of chart instances so we can destroy them on reload
    let scoreChartInstance = null;
    let speedChartInstance = null;

    function renderAnalytics(result) {
        const accuracyPct = Math.round((result.score / result.maxMarks) * 100);
        const avgSpeed = Math.round(result.timeSpent / result.questionsCount);
        
        document.getElementById('analytics-test-title').textContent = result.testName;
        document.getElementById('analytics-score-val').textContent = `${result.score} / ${result.maxMarks}`;
        document.getElementById('analytics-accuracy-pct').textContent = `${accuracyPct}%`;
        document.getElementById('analytics-correct-val').textContent = result.correctAnswers;
        document.getElementById('analytics-incorrect-val').textContent = result.incorrectAnswers;
        document.getElementById('analytics-unanswered-val').textContent = result.unanswered;
        document.getElementById('analytics-time-val').textContent = `${Math.floor(result.timeSpent / 60)}m ${result.timeSpent % 60}s`;
        document.getElementById('analytics-speed-val').textContent = `${avgSpeed}s / q`;
        
        // Diagnostics Box
        const diagBox = document.getElementById('analytics-diagnostics');
        if (accuracyPct >= 75) {
            diagBox.className = 'diagnostics-box success';
            diagBox.innerHTML = `<strong>Excellent job!</strong> You scored ${accuracyPct}% with an average solving speed of ${avgSpeed}s per question. Your performance in this topic shows solid exam readiness.`;
        } else {
            diagBox.className = 'diagnostics-box warning';
            diagBox.innerHTML = `<strong>Practice recommended.</strong> Your accuracy is at ${accuracyPct}%. We recommend reviewing the incorrect questions below and focusing on the weak subdomains where you took longer than 60s.`;
        }
        
        // RENDER CHARTS
        
        // Destroy existing instances if they exist
        if (scoreChartInstance) scoreChartInstance.destroy();
        if (speedChartInstance) speedChartInstance.destroy();
        
        // 1. Accuracy Doughnut Chart
        const ctxScore = document.getElementById('scoreDoughnutChart').getContext('2d');
        scoreChartInstance = new Chart(ctxScore, {
            type: 'doughnut',
            data: {
                labels: ['Correct', 'Incorrect', 'Unanswered'],
                datasets: [{
                    data: [result.correctAnswers, result.incorrectAnswers, result.unanswered],
                    backgroundColor: ['#2E7D32', '#C62828', '#9CA3AF'],
                    borderWidth: 1,
                    borderColor: '#D1D5DB'
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: 'bottom',
                        labels: {
                            font: { family: 'Inter', size: 11 }
                        }
                    }
                },
                cutout: '70%'
            }
        });
        
        // 2. Subdomain Speed Bar Chart (Compare to 60s baseline)
        const subdomainsList = Object.keys(result.subdomainTimes);
        const subdomainsSpeeds = subdomainsList.map(s => {
            const data = result.subdomainTimes[s];
            return Math.round(data.totalTime / data.count);
        });
        
        const ctxSpeed = document.getElementById('speedBarChart').getContext('2d');
        speedChartInstance = new Chart(ctxSpeed, {
            type: 'bar',
            data: {
                labels: subdomainsList,
                datasets: [
                    {
                        label: 'Your Average Time (sec)',
                        data: subdomainsSpeeds,
                        backgroundColor: '#3F51B5',
                        borderWidth: 1,
                        borderColor: '#3F51B5'
                    },
                    {
                        label: '60s Budget Target',
                        data: Array(subdomainsList.length).fill(60),
                        type: 'line',
                        borderColor: '#F57F17',
                        borderWidth: 2,
                        fill: false,
                        pointRadius: 0
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    y: {
                        beginAtZero: true,
                        title: {
                            display: true,
                            text: 'Seconds per Question',
                            font: { family: 'Inter', size: 10 }
                        }
                    },
                    x: {
                        ticks: {
                            maxRotation: 45,
                            minRotation: 0,
                            font: { family: 'Inter', size: 9 }
                        }
                    }
                },
                plugins: {
                    legend: {
                        position: 'bottom',
                        labels: {
                            font: { family: 'Inter', size: 10 }
                        }
                    }
                }
            }
        });
        
        // Render Review Question Cards
        const reviewContainer = document.getElementById('analytics-review-list');
        reviewContainer.innerHTML = '';
        
        const test = AppState.activeTest;
        test.questions.forEach((q, idx) => {
            const userAns = AppState.userAnswers[q.qNo];
            const correctAns = q.correctAnswer;
            const timeSpent = AppState.questionTimes[q.qNo] || 0;
            
            const card = document.createElement('div');
            card.className = 'review-card';
            
            let statusLabel = 'unanswered';
            let labelClass = 'unanswered';
            let feedbackClass = 'incorrect'; // defaults
            
            if (userAns !== undefined) {
                if (userAns === correctAns) {
                    statusLabel = 'correct';
                    labelClass = 'correct';
                    feedbackClass = 'correct';
                } else {
                    statusLabel = 'incorrect';
                    labelClass = 'incorrect';
                }
            }
            
            card.innerHTML = `
                <div class="review-card-header">
                    <span>Question ${idx + 1} | Subdomain: <strong>${q.subdomain}</strong></span>
                    <span class="review-status-label ${labelClass}">${statusLabel}</span>
                </div>
                <div class="review-question-text">
                    ${parseMathInText(q.questionText)}
                </div>
                <div style="margin-top:12px; font-size:13px; color: var(--text-muted)">
                    Options:
                    <ul style="list-style:none; padding-left:12px; margin-top:4px;">
                        <li>(A) ${parseMathInText(q.options.A)}</li>
                        <li>(B) ${parseMathInText(q.options.B)}</li>
                        <li>(C) ${parseMathInText(q.options.C)}</li>
                        <li>(D) ${parseMathInText(q.options.D)}</li>
                    </ul>
                </div>
                <div class="answer-review-bar ${feedbackClass}">
                    <span>Selected: <strong>${userAns || 'None'}</strong> | Correct Answer: <strong>${correctAns}</strong> | Time Spent: <strong>${timeSpent}s</strong></span>
                </div>
            `;
            
            reviewContainer.appendChild(card);
        });
        
        renderKaTeXInDocument();
    }
});
