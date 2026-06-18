export class KeyboardInput {
    constructor() {
        this.keys = {
            w: false,
            a: false,
            s: false,
            d: false,
            up: false,
            down: false,
            left: false,
            right: false,
        };

        // One-shot reset event so a brief keypress is not missed between frames
        this._resetRequested = false;
        this.suppressedKeys = new Set();

        this._onKeyDown = this.handleKeyDown.bind(this);
        this._onKeyUp = this.handleKeyUp.bind(this);
        this._onBlur = this.handleBlur.bind(this);

        window.addEventListener('keydown', this._onKeyDown);
        window.addEventListener('keyup', this._onKeyUp);
        window.addEventListener('blur', this._onBlur);
    }

    destroy() {
        window.removeEventListener('keydown', this._onKeyDown);
        window.removeEventListener('keyup', this._onKeyUp);
        window.removeEventListener('blur', this._onBlur);
    }

    handleKeyDown(event) {
        const key = event.key.toLowerCase();
        if (key === 'r') {
            this._resetRequested = true;
            return;
        }
        if (this.internalKeysFor(event.key).some(internalKey => this.suppressedKeys.has(internalKey))) {
            return;
        }
        this.setKey(event.key, true);
    }

    handleKeyUp(event) {
        const key = event.key.toLowerCase();
        if (key === 'r') {
            // Do not clear _resetRequested here; it must survive until getInput consumes it
            return;
        }
        for (const internalKey of this.internalKeysFor(event.key)) {
            this.suppressedKeys.delete(internalKey);
        }
        this.setKey(event.key, false);
    }

    handleBlur() {
        // Clear all keys when tab/window loses focus to prevent stuck inputs
        for (const key of Object.keys(this.keys)) {
            this.keys[key] = false;
        }
        this._resetRequested = false;
        this.suppressedKeys.clear();
    }

    /** Clear all held keys and any pending one-shot reset. */
    clear() {
        for (const key of Object.keys(this.keys)) {
            if (this.keys[key]) {
                this.suppressedKeys.add(key);
            }
            this.keys[key] = false;
        }
        this._resetRequested = false;
    }

    internalKeysFor(rawKey) {
        const key = rawKey.toLowerCase();
        const keys = [];

        if (key === 'w' || key === 'ц') keys.push('w');
        if (key === 'a' || key === 'ф') keys.push('a');
        if (key === 's' || key === 'ы') keys.push('s');
        if (key === 'd' || key === 'в') keys.push('d');
        if (key === 'arrowup') keys.push('up');
        if (key === 'arrowdown') keys.push('down');
        if (key === 'arrowleft') keys.push('left');
        if (key === 'arrowright') keys.push('right');

        return keys;
    }

    setKey(rawKey, pressed) {
        for (const key of this.internalKeysFor(rawKey)) {
            this.keys[key] = pressed;
        }
    }

    getInput() {
        const throttle = (this.keys.w || this.keys.up) ? 1 : 0;
        const brake = (this.keys.s || this.keys.down) ? 1 : 0;
        const steerLeft = (this.keys.a || this.keys.left) ? 1 : 0;
        const steerRight = (this.keys.d || this.keys.right) ? 1 : 0;

        // Steering is normalized to [-1, 1]
        const steer = steerRight - steerLeft;

        // Consume one-shot reset
        const reset = this._resetRequested;
        if (reset) {
            this._resetRequested = false;
        }

        return {
            throttle,
            brake,
            steer,
            reset,
        };
    }
}
