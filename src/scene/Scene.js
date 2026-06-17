import * as THREE from 'three';

/**
 * Three.js scene wrapper used by both the main simulator and the practice pane.
 *
 * Scene handles renderer creation, lighting, ground, and camera follow logic.
 * Call dispose() to remove the canvas and release renderer resources.
 */
export class Scene {
    /**
     * @param {string} [containerId='canvas-container']
     */
    constructor(containerId = 'canvas-container') {
        this.container = document.getElementById(containerId);

        const width = this.container?.clientWidth || window.innerWidth;
        const height = this.container?.clientHeight || window.innerHeight;

        // Scene
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x1a1a2e);
        this.scene.fog = new THREE.Fog(0x1a1a2e, 30, 120);

        // Camera
        this.camera = new THREE.PerspectiveCamera(
            60,
            width / height,
            0.1,
            1000
        );

        // Renderer
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setSize(width, height);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.0;
        this.container.appendChild(this.renderer.domElement);

        // Lights
        this.setupLights();

        // Ground
        this.createGround();

        // Camera follow target
        this.cameraTarget = new THREE.Vector3();
    }

    /** Add ambient and directional lights to the scene. */
    setupLights() {
        const ambient = new THREE.AmbientLight(0xffffff, 0.4);
        this.scene.add(ambient);

        const dir = new THREE.DirectionalLight(0xffffff, 1.2);
        dir.position.set(20, 50, 20);
        dir.castShadow = true;
        dir.shadow.mapSize.width = 2048;
        dir.shadow.mapSize.height = 2048;
        dir.shadow.camera.near = 0.5;
        dir.shadow.camera.far = 200;
        const d = 50;
        dir.shadow.camera.left = -d;
        dir.shadow.camera.right = d;
        dir.shadow.camera.top = d;
        dir.shadow.camera.bottom = -d;
        this.scene.add(dir);
        this.sunLight = dir;
    }

    /** Create the ground plane and grid helper. */
    createGround() {
        const geometry = new THREE.PlaneGeometry(200, 200);
        const material = new THREE.MeshStandardMaterial({
            color: 0x333333,
            roughness: 0.9,
            metalness: 0.1,
        });
        const ground = new THREE.Mesh(geometry, material);
        ground.rotation.x = -Math.PI / 2;
        ground.receiveShadow = true;
        this.scene.add(ground);

        // Simple grid helper for visual reference
        const grid = new THREE.GridHelper(200, 100, 0x555555, 0x444444);
        grid.position.y = 0.01;
        grid.material.opacity = 0.3;
        grid.material.transparent = true;
        this.scene.add(grid);
    }

    /**
     * Add an object to the scene.
     * @param {THREE.Object3D} object
     */
    add(object) {
        this.scene.add(object);
    }

    /**
     * Smoothly follow the car from behind and above.
     * @param {THREE.Vector3} position
     * @param {THREE.Quaternion} quaternion
     */
    setCameraTarget(position, quaternion) {
        const offset = new THREE.Vector3(-8, 5, 0);
        offset.applyQuaternion(quaternion);

        const targetPos = position.clone().add(offset);
        this.camera.position.lerp(targetPos, 0.1);

        this.cameraTarget.copy(position);
        this.camera.lookAt(this.cameraTarget);
    }

    /**
     * Resize the renderer and update the camera aspect ratio.
     * @param {number} width
     * @param {number} height
     */
    resize(width, height) {
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(width, height);
    }

    /** Resize the renderer to match the container's current dimensions. */
    resizeToContainer() {
        if (!this.container) return;
        this.resize(this.container.clientWidth, this.container.clientHeight);
    }

    /** Render one frame. */
    render() {
        this.renderer.render(this.scene, this.camera);
    }

    /** @returns {HTMLCanvasElement} */
    getDomElement() {
        return this.renderer.domElement;
    }

    /**
     * Remove the canvas from the DOM and release Three.js renderer resources.
     */
    dispose() {
        if (this.renderer) {
            this.renderer.dispose();
            const canvas = this.renderer.domElement;
            if (canvas && canvas.parentNode) {
                canvas.parentNode.removeChild(canvas);
            }
        }
        this.renderer = null;
        this.container = null;
    }
}
