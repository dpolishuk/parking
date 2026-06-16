export class HUD {
    constructor(vehicle) {
        this.vehicle = vehicle;
        this.badge = document.getElementById('status-badge');
        this.speedDisplay = document.getElementById('speed-display');
        this.hintPanel = document.getElementById('hint-panel');
        this.scorePanel = document.getElementById('score-panel');
        this.timerPanel = document.getElementById('timer-panel');
    }

    update(judge) {
        this.updateBadge(judge.getStatus());
        this.updateSpeed();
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
        if (!this.scorePanel) return;
        this.scorePanel.style.display = visible ? 'block' : 'none';
    }

    updateBadge(status) {
        if (!this.badge) return;

        const baseClasses = 'px-3 py-2 rounded text-sm font-bold border';
        let text = '🚫 Not parked';
        let colorClasses = 'bg-red-500/20 text-red-400 border-red-500/30';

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

        this.badge.textContent = text;
        this.badge.className = `${baseClasses} ${colorClasses}`;
    }

    updateSpeed() {
        if (!this.speedDisplay) return;
        this.speedDisplay.textContent = Math.round(this.vehicle.getCurrentSpeedKmh());
    }
}
