// Global state
let asanaClient;
let currentTaskGid;
let customFieldGid = null; // Will be set dynamically
let startTime = null;
let elapsedTime = 0;
let timerInterval = null;

// Initialize Asana App
if (typeof asana !== 'undefined') {
    asana.ready(function(client) {
        asanaClient = client;
        initializeWidget();
    });
} else {
    showError('Asana SDK not loaded. Please ensure this widget is embedded in Asana.');
}

async function initializeWidget() {
    try {
        setStatus('Loading task data...');

        // Get current task context
        const context = await asanaClient.context.getTask();
        currentTaskGid = context.gid;

        // Load stored time
        await loadStoredTime(currentTaskGid);

        setStatus('Ready to track time');
    } catch (error) {
        console.error('Initialization error:', error);
        showError('Failed to initialize widget: ' + error.message);
    }
}

async function loadStoredTime(taskGid) {
    try {
        const task = await asanaClient.tasks.findById(taskGid, {
            opt_fields: 'custom_fields'
        });

        // Find the time tracking custom field
        const timeField = task.custom_fields?.find(f => 
            f.name === 'Time Tracked' || f.name === 'Time Tracked (seconds)'
        );

        if (timeField) {
            customFieldGid = timeField.gid;
            const seconds = timeField.number_value || 0;
            elapsedTime = seconds * 1000; // Convert to milliseconds
            updateDisplay();
            updateTotalDisplay();
        } else {
            showError('Custom field "Time Tracked" not found. Please create it in your project settings.');
        }
    } catch (error) {
        console.error('Error loading time:', error);
        showError('Could not load saved time: ' + error.message);
    }
}

function updateDisplay() {
    const totalMs = elapsedTime + (startTime ? Date.now() - startTime : 0);
    const hours = Math.floor(totalMs / 3600000);
    const minutes = Math.floor((totalMs % 3600000) / 60000);
    const seconds = Math.floor((totalMs % 60000) / 1000);

    document.getElementById('timer').textContent = 
        `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

function updateTotalDisplay() {
    const totalSeconds = Math.floor(elapsedTime / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    document.getElementById('totalTime').textContent = `${hours}h ${minutes}m`;
}

function pad(num) {
    return num.toString().padStart(2, '0');
}

function setStatus(message, isRunning = false) {
    const statusEl = document.getElementById('status');
    statusEl.textContent = message;
    statusEl.className = isRunning ? 'status running' : 'status';
}

function showError(message) {
    const errorEl = document.getElementById('error');
    errorEl.textContent = message;
    errorEl.style.display = 'block';
}

function hideError() {
    document.getElementById('error').style.display = 'none';
}

// Start button
document.getElementById('startBtn').addEventListener('click', () => {
    hideError();
    startTime = Date.now();
    timerInterval = setInterval(updateDisplay, 100);

    document.getElementById('startBtn').disabled = true;
    document.getElementById('stopBtn').disabled = false;

    setStatus('⏱️ Timer running...', true);
});

// Stop button
document.getElementById('stopBtn').addEventListener('click', async () => {
    if (startTime) {
        elapsedTime += Date.now() - startTime;
        startTime = null;
    }

    clearInterval(timerInterval);
    updateDisplay();

    document.getElementById('startBtn').disabled = false;
    document.getElementById('stopBtn').disabled = true;

    setStatus('Saving to Asana...');
    await saveTimeToAsana();
});

// Reset button
document.getElementById('resetBtn').addEventListener('click', async () => {
    if (confirm('Reset timer? This will clear all tracked time for this task.')) {
        elapsedTime = 0;
        startTime = null;
        clearInterval(timerInterval);
        updateDisplay();

        setStatus('Resetting...');
        await saveTimeToAsana();
    }
});

async function saveTimeToAsana() {
    if (!customFieldGid) {
        showError('Cannot save: Custom field not configured');
        setStatus('Ready to track time');
        return;
    }

    try {
        const totalSeconds = Math.floor(elapsedTime / 1000);

        // Update custom field
        await asanaClient.tasks.update(currentTaskGid, {
            custom_fields: {
                [customFieldGid]: totalSeconds
            }
        });

        updateTotalDisplay();

        // Add comment with time log
        const timeFormatted = formatDuration(totalSeconds);
        await asanaClient.tasks.addComment(currentTaskGid, {
            text: `⏱️ Time logged: ${timeFormatted}`
        });

        setStatus('✅ Saved successfully');
        setTimeout(() => setStatus('Ready to track time'), 2000);

    } catch (error) {
        console.error('Error saving time:', error);
        showError('Failed to save time: ' + error.message);
        setStatus('Ready to track time');
    }
}

function formatDuration(seconds) {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;

    if (h > 0) return `${h}h ${m}m`;
    if (m > 0) return `${m}m ${s}s`;
    return `${s}s`;
}