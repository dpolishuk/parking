import * as THREE from 'three';

// Slip thresholds for spawning effects.
const SKID_SLIP_THRESHOLD = 1.5; // m/s difference
const SKID_SPEED_THRESHOLD = 1.5; // m/s
const SMOKE_SLIP_THRESHOLD = 2.5; // m/s difference
const SMOKE_SPEED_THRESHOLD = 2.0; // m/s

// Capacity limits.
const MAX_SKID_MARKS = 200;
const MAX_SMOKE_SPRITES = 60;

// Fade / lifetime settings.
const SKID_MARK_LIFETIME = 10.0; // seconds
const SMOKE_LIFETIME = 1.5; // seconds

export class Effects {
    constructor(scene) {
        this.scene = scene;

        this.skidMarkSegments = [];
        this.smokeSprites = [];

        this.smokeTexture = this.createSmokeTexture();
        this.smokeMaterial = new THREE.SpriteMaterial({
            map: this.smokeTexture,
            color: 0xeeeeee,
            transparent: true,
            opacity: 0.4,
            depthWrite: false,
        });

        // Scratch vectors to avoid per-frame allocations.
        this._v3 = new THREE.Vector3();
        this._quat = new THREE.Quaternion();
        this._euler = new THREE.Euler();
        this._wheelForward = new THREE.Vector3();
        this._chassisVel = new THREE.Vector3();

        // Cumulative wheel rotation tracking for slip calculation.
        this.lastWheelRotations = [];
    }

    createSmokeTexture() {
        const canvas = document.createElement('canvas');
        canvas.width = 64;
        canvas.height = 64;
        const ctx = canvas.getContext('2d');
        const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
        gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
        gradient.addColorStop(0.4, 'rgba(240, 240, 240, 0.5)');
        gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, 64, 64);
        const texture = new THREE.CanvasTexture(canvas);
        return texture;
    }

    update(vehicle, dt) {
        if (!vehicle || dt <= 0) return;

        const raycastVehicle = vehicle.getVehicle();
        const chassisBody = vehicle.getChassisBody();
        if (!raycastVehicle || !chassisBody) return;

        const speed = chassisBody.velocity.length();
        this._chassisVel.set(chassisBody.velocity.x, chassisBody.velocity.y, chassisBody.velocity.z);

        for (let i = 0; i < raycastVehicle.wheelInfos.length; i++) {
            const info = raycastVehicle.wheelInfos[i];
            if (!info || !info.worldTransform) continue;

            const transform = info.worldTransform;

            // Contact point is wheel center projected to ground.
            const contactPoint = this._v3.set(
                transform.position.x,
                0.005,
                transform.position.z
            );

            const slip = this.computeWheelSlip(info, transform, dt, i);

            if (slip > SKID_SLIP_THRESHOLD && speed > SKID_SPEED_THRESHOLD) {
                this.spawnSkidMark(contactPoint, transform.quaternion);
            }

            if (slip > SMOKE_SLIP_THRESHOLD && speed > SMOKE_SPEED_THRESHOLD) {
                this.spawnSmoke(contactPoint);
            }
        }

        this.updateSkidMarks(dt);
        this.updateSmoke(dt);
    }

    computeWheelSlip(wheelInfo, transform, dt, wheelIndex) {
        // Use the engine's sliding flag if it is available.
        if (wheelInfo.sliding) {
            return 5.0;
        }

        // Compute slip from difference between chassis speed and wheel rolling speed.
        // Wheel forward direction in world space (wheel rolls around local Z).
        this._quat.set(
            transform.quaternion.x,
            transform.quaternion.y,
            transform.quaternion.z,
            transform.quaternion.w
        );
        this._wheelForward.set(1, 0, 0).applyQuaternion(this._quat);

        // Use cumulative wheel rotation difference over the render frame so the
        // calculation is independent of the internal physics-step deltaRotation.
        const radius = wheelInfo.radius || 0.35;
        const rotationValue = wheelInfo.rotationValue || 0;
        const lastRotation = this.lastWheelRotations[wheelIndex] ?? rotationValue;
        const deltaRotation = rotationValue - lastRotation;
        this.lastWheelRotations[wheelIndex] = rotationValue;
        const rollingSpeed = Math.abs(deltaRotation * radius / dt);

        // Project chassis velocity onto wheel forward direction.
        const chassisForwardSpeed = Math.abs(this._chassisVel.dot(this._wheelForward));

        return Math.abs(chassisForwardSpeed - rollingSpeed);
    }

    spawnSkidMark(position, quaternion) {
        // Extract yaw from wheel quaternion for skid-mark orientation.
        this._quat.set(quaternion.x, quaternion.y, quaternion.z, quaternion.w);
        this._euler.setFromQuaternion(this._quat, 'YXZ');
        const yaw = this._euler.y;

        const geometry = new THREE.PlaneGeometry(0.12, 0.35);
        const material = new THREE.MeshBasicMaterial({
            color: 0x222222,
            transparent: true,
            opacity: 0.6,
            depthWrite: false,
        });

        const segment = new THREE.Mesh(geometry, material);
        segment.position.copy(position);
        segment.rotation.x = -Math.PI / 2;
        segment.rotation.z = yaw;
        segment.userData.lifetime = 0;
        segment.userData.maxLifetime = SKID_MARK_LIFETIME;

        this.scene.add(segment);
        this.skidMarkSegments.push(segment);

        while (this.skidMarkSegments.length > MAX_SKID_MARKS) {
            const old = this.skidMarkSegments.shift();
            if (old) {
                old.geometry.dispose();
                old.material.dispose();
                this.scene.remove(old);
            }
        }
    }

    updateSkidMarks(dt) {
        for (let i = this.skidMarkSegments.length - 1; i >= 0; i--) {
            const segment = this.skidMarkSegments[i];
            segment.userData.lifetime += dt;

            const t = segment.userData.lifetime / segment.userData.maxLifetime;
            segment.material.opacity = 0.6 * (1 - t);

            if (segment.userData.lifetime >= segment.userData.maxLifetime) {
                segment.geometry.dispose();
                segment.material.dispose();
                this.scene.remove(segment);
                this.skidMarkSegments.splice(i, 1);
            }
        }
    }

    spawnSmoke(position) {
        let sprite = this.smokeSprites.find((s) => !s.userData.active);

        if (!sprite && this.smokeSprites.length < MAX_SMOKE_SPRITES) {
            sprite = new THREE.Sprite(this.smokeMaterial.clone());
            this.scene.add(sprite);
            this.smokeSprites.push(sprite);
        }

        if (!sprite) {
            // Pool exhausted: recycle oldest active sprite.
            sprite = this.smokeSprites.reduce((oldest, s) =>
                s.userData.lifetime > oldest.userData.lifetime ? s : oldest
            );
        }

        sprite.position.copy(position);
        sprite.position.y = 0.1;
        sprite.scale.setScalar(0.3);
        sprite.material.opacity = 0.4;
        sprite.userData.active = true;
        sprite.userData.lifetime = 0;
        sprite.userData.velocity = new THREE.Vector3(
            (Math.random() - 0.5) * 0.5,
            0.5 + Math.random() * 0.5,
            (Math.random() - 0.5) * 0.5
        );
    }

    updateSmoke(dt) {
        for (const sprite of this.smokeSprites) {
            if (!sprite.userData.active) continue;

            sprite.userData.lifetime += dt;

            const t = sprite.userData.lifetime / SMOKE_LIFETIME;
            sprite.position.addScaledVector(sprite.userData.velocity, dt);
            sprite.material.opacity = 0.4 * (1 - t);
            const scale = 0.3 + t * 0.7;
            sprite.scale.setScalar(scale);

            if (sprite.userData.lifetime >= SMOKE_LIFETIME) {
                sprite.userData.active = false;
                sprite.material.opacity = 0;
                sprite.scale.setScalar(0.01);
            }
        }
    }

    clear() {
        this.skidMarkSegments.forEach((segment) => {
            segment.geometry.dispose();
            segment.material.dispose();
            this.scene.remove(segment);
        });
        this.skidMarkSegments.length = 0;

        this.smokeSprites.forEach((sprite) => {
            sprite.userData.active = false;
            sprite.material.opacity = 0;
            sprite.scale.setScalar(0.01);
        });

        this.lastWheelRotations.length = 0;
    }
}
