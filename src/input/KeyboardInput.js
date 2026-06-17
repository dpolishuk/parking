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
        this.setKey(event.key, true);
    }

    handleKeyUp(event) {
        const key = event.key.toLowerCase();
        if (key === 'r') {
            // Do not clear _resetRequested here; it must survive until getInput consumes it
            return;
        }
        this.setKey(event.key, false);
    }

    handleBlur() {
        // Clear all keys when tab/window loses focus to prevent stuck inputs
        for (const key of Object.keys(this.keys)) {
            this.keys[key] = false;
        }
        this._resetRequested = false;
    }

    /** Clear all held keys and any pending one-shot reset. */
    clear() {
        for (const key of Object.keys(this.keys)) {
            this.keys[key] = false;
        }
        this._resetRequested = false;
    }

    setKey(rawKey, pressed) {
        const key = rawKey.toLowerCase();

        // Latin layout
        if (key === 'w' || key === 'ц') this.keys.w = pressed;
        if (key === 'a' || key === 'ф') this.keys.a = pressed;
        if (key === 's' || key === 'ы') this.keys.s = pressed;
        if (key === 'd' || key === 'в') this.keys.d = pressed;

        // Arrow keys
        if (key === 'arrowup') this.keys.up = pressed;
        if (key === 'arrowdown') this.keys.down = pressed;
        if (key === 'arrowleft') this.keys.left = pressed;
        if (key === 'arrowright') this.keys.right = pressed;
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
