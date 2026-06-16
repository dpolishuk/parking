export class HUD {
    constructor(vehicle) {
        this.vehicle = vehicle;
        this.badge = document.getElementById('status-badge');
        this.speedDisplay = document.getElementById('speed-display');
    }

    update(judge) {
        this.updateBadge(judge.getStatus());
        this.updateSpeed();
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
