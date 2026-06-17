export class HUD {
    constructor(vehicle) {
        this.vehicle = vehicle;
        this.badge = document.getElementById('status-badge');
        this.speedDisplay = document.getElementById('speed-display');
        this.hintPanel = document.getElementById('hint-panel');
        this.scorePanel = document.getElementById('score-panel');
        this.timerPanel = document.getElementById('timer-panel');
        this.replayPanel = document.getElementById('replay-panel');
        this.replayActive = false;
        this.steeringWheel = document.getElementById('steering-wheel');

        this._lastBadgeText = null;
        this._lastBadgeClass = null;
        this._lastSpeedText = null;
        this._lastSteerAngle = null;
    }

    update(judge) {
        this.updateBadge(judge.getStatus());
        this.updateSpeed();
        this.updateSteeringWheel();
    }

    setReplayActive(active) {
        this.replayActive = active;
        this._syncReplayPanel();
        this._syncPanels();
    }

    setHint(html) {
        if (!this.hintPanel) return;
        this.hintPanel.innerHTML = html;
    }

    setScore(score) {
        if (!this.scorePanel) return;
        this.scorePanel.innerHTML = `<b>Score:</b> <span class="text-green-400 font-mono text-lg">${score}</span>`;
    }

    setTimer(seconds) {
        if (!this.timerPanel) return;
        this.timerPanel.textContent = `${seconds.toFixed(1)}s`;
    }

    showScorePanel(visible) {
        this.scorePanelVisible = visible;
        if (!this.scorePanel) return;
        this.scorePanel.style.display = (visible && !this.replayActive) ? 'block' : 'none';
    }

    updateBadge(status) {
        if (!this.badge) return;

        const baseClasses = 'px-3 py-2 rounded text-sm font-bold border';
        let text = '🚫 Not parked';
        let colorClasses = 'bg-red-500/20 text-red-400 border-red-500/30';

        if (this.replayActive) {
            text = '🔁 Replay';
            colorClasses = 'bg-purple-500/20 text-purple-400 border-purple-500/30';
        } else {
            switch (status) {
                case 'collision':
                    text = '💥 Collision';
                    colorClasses = 'bg-red-900/40 text-red-500 border-red-900/50';
                    break;
                case 'parked':
                    text = '✅ Parked';
                    colorClasses = 'bg-green-500/20 text-green-400 border-green-500/30';
                    break;
                case 'near_target':
                    text = '⚠️ Near target';
                    colorClasses = 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30';
                    break;
                default:
                    // not_parked defaults above
                    break;
            }
        }

        const newClassName = `${baseClasses} ${colorClasses}`;
        if (this._lastBadgeText !== text) {
            this.badge.textContent = text;
            this._lastBadgeText = text;
        }
        if (this._lastBadgeClass !== newClassName) {
            this.badge.className = newClassName;
            this._lastBadgeClass = newClassName;
        }
    }

    updateSpeed() {
        if (!this.speedDisplay) return;
        const speedText = `${Math.round(this.vehicle.getCurrentSpeedKmh())}`;
        if (this._lastSpeedText !== speedText) {
            this.speedDisplay.textContent = speedText;
            this._lastSpeedText = speedText;
        }
    }

    updateSteeringWheel() {
        if (!this.steeringWheel) return;
        // currentSteer is normalized [-1, 1]; map to ±135 degrees for visual feedback.
        const steer = this.vehicle.getVehicle().currentSteer || 0;
        const angle = Math.round(-steer * 135);
        if (this._lastSteerAngle !== angle) {
            this.steeringWheel.style.transform = `rotate(${angle}deg)`;
            this._lastSteerAngle = angle;
        }
    }

    _syncReplayPanel() {
        if (!this.replayPanel) return;
        this.replayPanel.style.display = this.replayActive ? 'block' : 'none';
    }

    _syncPanels() {
        if (!this.replayActive) return;
        if (this.hintPanel) this.hintPanel.style.display = 'none';
        if (this.scorePanel) this.scorePanel.style.display = 'none';
    }
}
