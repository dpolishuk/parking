import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

const HDR_URL = 'assets/textures/royal_esplanade_1k.hdr';

export class Scene {
    constructor(containerId = 'canvas-container') {
        this.container = document.getElementById(containerId);

        // Scene
        this.scene = new THREE.Scene();
        this.applyFallbackEnvironment();

        // Camera
        this.camera = new THREE.PerspectiveCamera(
            60,
            window.innerWidth / window.innerHeight,
            0.1,
            1000
        );

        // Renderer
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.0;
        this.container.appendChild(this.renderer.domElement);

        // Post-processing
        this.composer = new EffectComposer(this.renderer);
        this.composer.addPass(new RenderPass(this.scene, this.camera));
        this.bloomPass = new UnrealBloomPass(
            new THREE.Vector2(window.innerWidth, window.innerHeight),
            0.4,
            0.2,
            0.85
        );
        this.composer.addPass(this.bloomPass);

        // Lights
        this.setupLights();

        // Ground
        this.createGround();

        // Camera follow target
        this.cameraTarget = new THREE.Vector3();

        // Start async HDR load without blocking startup.
        this.hdrReady = false;
        this.loadHDREnvironment();
    }

    applyFallbackEnvironment() {
        this.scene.background = new THREE.Color(0x1a1a2e);
        this.scene.fog = new THREE.Fog(0x1a1a2e, 25, 110);
    }

    setupLights() {
        const ambient = new THREE.AmbientLight(0xffd1b3, 0.35);
        this.scene.add(ambient);

        const dir = new THREE.DirectionalLight(0xffeedd, 1.6);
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

    loadHDREnvironment() {
        const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
        pmremGenerator.compileEquirectangularShader();

        new RGBELoader()
            .load(HDR_URL, (texture) => {
                const envMap = pmremGenerator.fromEquirectangular(texture).texture;
                this.scene.environment = envMap;
                this.scene.background = envMap;
                this.scene.fog = new THREE.Fog(0x1a1a2e, 30, 140);
                texture.dispose();
                pmremGenerator.dispose();
                this.hdrReady = true;
                console.log('HDR environment loaded.');
            }, undefined, (err) => {
                console.warn('HDR load failed; using fallback environment.', err);
                pmremGenerator.dispose();
                this.hdrReady = true;
            });
    }

    add(object) {
        this.scene.add(object);
    }

    addToScene(object) {
        this.scene.add(object);
    }

    logModelLoading() {
        console.log('Loading car model...');
    }

    getScene() {
        return this.scene;
    }

    isHDRReady() {
        return this.hdrReady;
    }

    setCameraTarget(position, quaternion) {
        // Smoothly follow the car from behind and above
        const offset = new THREE.Vector3(-8, 5, 0);
        offset.applyQuaternion(quaternion);

        const targetPos = position.clone().add(offset);
        this.camera.position.lerp(targetPos, 0.1);

        this.cameraTarget.copy(position);
        this.camera.lookAt(this.cameraTarget);
    }

    resize(width, height) {
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(width, height);
        this.composer.setSize(width, height);
        this.composer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.bloomPass.resolution.set(width, height);
    }

    render() {
        this.composer.render();
    }

    getDomElement() {
        return this.renderer.domElement;
    }
}
