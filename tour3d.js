/* =====================================================================
   Brisa Café — Tour 3D Interativo (Three.js + GLTFLoader + DRACOLoader)
   Carrega assets/brisa_cafe_web.glb (1.75 MB, Draco + WebP) diretamente
   no #interior-canvas, mantendo a iluminação quente e os controles suaves.
   ===================================================================== */

import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";

const MODEL_URL = "assets/brisa_cafe_web.glb";
const DRACO_DECODER_URL = "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/";

const canvas = document.getElementById("interior-canvas");
const stage = document.getElementById("interior-stage");
const interiorUI = document.getElementById("interior-ui");
const viewButtons = Array.from(document.querySelectorAll("[data-view]"));
const traitCards = Array.from(document.querySelectorAll("[data-trait-card]"));
const sofaSitBtn = document.getElementById("sofa-sit-btn");
const sofaSitLabel = sofaSitBtn?.querySelector(".sofa-sit-btn__label");
const interiorAudio = document.getElementById("interior-audio");
const interiorAudioToggle = document.getElementById("interior-audio-toggle");
const interiorZenToggle = document.getElementById("interior-zen-toggle");
const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

if (canvas && stage) {
  const clamp = (v, min, max) => Math.min(Math.max(v, min), max);
  const lerp = (a, b, t) => a + (b - a) * t;

  /* -------------------------------------------------------------------
     1. Renderer, Scene & Camera
     ------------------------------------------------------------------- */
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: "high-performance"
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#3b1f18");
  scene.fog = new THREE.FogExp2("#5a321e", 0.012);

  const camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.1, 120);

  /* -------------------------------------------------------------------
     2. Presets de Câmera (coordenadas Three.js Y-up: x, z_bl, -y_bl)
     Mantém "Visão geral" exatamente como está + destaques: Cadeiras, Sofá e Luz
     ------------------------------------------------------------------- */
  const VIEW_PRESETS = {
    geral: {
      pos: new THREE.Vector3(1.45, 1.66, -0.85),
      target: new THREE.Vector3(6.35, 1.40, -5.15),
      fov: 50
    },
    cadeiras: {
      pos: new THREE.Vector3(5.05, 0.54, -4.75),
      target: new THREE.Vector3(3.93, 0.60, -3.44),
      fov: 48
    },
    sofa: {
      pos: new THREE.Vector3(6.45, 1.32, -2.15),
      target: new THREE.Vector3(10.35, 1.12, -2.98),
      fov: 46
    },
    luz: {
      pos: new THREE.Vector3(2.25, 1.55, -5.25),
      target: new THREE.Vector3(6.35, 3.05, -2.05),
      fov: 50
    }
  };

  // Presets de câmera mobile (mesma posição e FOV, com mira exata nos elementos das referências)
  const MOBILE_VIEW_OVERRIDES = {
    cadeiras: {
      pos: new THREE.Vector3(5.05, 0.54, -4.75),
      target: new THREE.Vector3(3.93, 0.36, -3.44),
      fov: 48
    },
    sofa: {
      pos: new THREE.Vector3(6.45, 1.32, -2.15),
      target: new THREE.Vector3(10.50, 0.25, -2.95),
      fov: 46
    }
  };

  const getViewPreset = (key) => {
    if (window.innerWidth <= 640 && MOBILE_VIEW_OVERRIDES[key]) {
      return MOBILE_VIEW_OVERRIDES[key];
    }
    return VIEW_PRESETS[key];
  };

  // Perspectiva sentada no sofá (olhos de quem está acomodado no assento olhando para o salão)
  const SOFA_SEATED_VIEW = {
    pos: new THREE.Vector3(9.95, 1.06, -2.95),
    target: new THREE.Vector3(4.65, 1.02, -3.25),
    fov: 54
  };

  let activeView = "geral";
  let isSeatedOnSofa = false;

  // Estado suave da câmera (posição + ângulos esféricos de olhar ao redor)
  const targetPos = VIEW_PRESETS.geral.pos.clone();
  const curPos = VIEW_PRESETS.geral.pos.clone();
  const targetLook = VIEW_PRESETS.geral.target.clone();
  const curLook = VIEW_PRESETS.geral.target.clone();
  let targetFov = VIEW_PRESETS.geral.fov;

  // Garante que o primeiro frame renderizado já esteja na perspectiva "Visão geral"
  camera.fov = targetFov;
  camera.position.copy(curPos);
  camera.lookAt(curLook);
  camera.updateProjectionMatrix();

  // Deslocamento interativo ao arrastar (olhar ao redor suavemente)
  let dragYawOffset = 0;
  let dragPitchOffset = 0;
  let targetDragYaw = 0;
  let targetDragPitch = 0;
  let curBreatheY = 0;
  let isDragging = false;
  let lastX = 0;
  let lastY = 0;

  // Limites seguros dentro da cafeteria (permite ângulo baixo das cadeiras)
  const clampInsideRoom = (vec) => {
    vec.x = clamp(vec.x, 0.55, 10.65);
    vec.y = clamp(vec.y, 0.42, 2.55);
    vec.z = clamp(vec.z, -7.65, -0.55);
    return vec;
  };

  /* -------------------------------------------------------------------
     3. Iluminação quente calibrada para WebGL (60 FPS suaves)
     (Substitui as 18 luzes dinâmicas do Blender por iluminação leve e rica)
     ------------------------------------------------------------------- */
  const hemiLight = new THREE.HemisphereLight("#ffd494", "#5c301c", 1.15);
  scene.add(hemiLight);

  const ambientLight = new THREE.AmbientLight("#ffbe6b", 0.42);
  scene.add(ambientLight);

  // Luz solar dourada suave entrando pela vitrine frontal
  const sunLight = new THREE.DirectionalLight("#ffa947", 1.45);
  sunLight.position.set(10.5, 5.8, 7.5);
  sunLight.target.position.set(5.5, 0.6, -4.2);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.near = 1;
  sunLight.shadow.camera.far = 28;
  sunLight.shadow.camera.left = -9;
  sunLight.shadow.camera.right = 9;
  sunLight.shadow.camera.top = 7;
  sunLight.shadow.camera.bottom = -7;
  sunLight.shadow.bias = -0.0008;
  scene.add(sunLight);
  scene.add(sunLight.target);

  // Focos quentes leves sobre o balcão, mesa central e sofá
  const addWarmPool = (x, y, z, color, intensity, distance) => {
    const light = new THREE.PointLight(color, intensity, distance, 1.6);
    light.position.set(x, y, z);
    light.castShadow = false;
    scene.add(light);
    return light;
  };
  addWarmPool(4.4, 2.12, -5.95, "#ff9d2e", 9.5, 9.5);  // Balcão esquerdo (espresso)
  addWarmPool(6.6, 2.12, -5.95, "#ff9d2e", 8.5, 9.5);  // Balcão direito (pia)
  addWarmPool(4.6, 2.65, -3.20, "#ffaa42", 11.0, 11.5); // Salão central
  addWarmPool(9.4, 2.55, -2.95, "#ffaa42", 9.0, 10.0);  // Sofá e quadros

  /* -------------------------------------------------------------------
     3.5 Atmosfera Viva (poeira dourada nos feixes de sol, vapor nas xícaras e brisa)
     ------------------------------------------------------------------- */
  const createSoftRadialTexture = (innerColor, midColor) => {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 64;
    const g = c.getContext("2d");
    const grad = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    grad.addColorStop(0, innerColor);
    grad.addColorStop(0.45, midColor);
    grad.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  // Poeira dourada 3D flutuando nos feixes de sol entrando pela vitrine
  const DUST_COUNT = 78;
  const dustPositions = new Float32Array(DUST_COUNT * 3);
  const dustMeta = [];
  for (let i = 0; i < DUST_COUNT; i++) {
    const x = 2.4 + Math.random() * 7.4;
    const y = 0.55 + Math.random() * 2.25;
    const z = -5.4 + Math.random() * 4.8;
    dustPositions[i * 3] = x;
    dustPositions[i * 3 + 1] = y;
    dustPositions[i * 3 + 2] = z;
    dustMeta.push({
      baseX: x,
      baseY: y,
      baseZ: z,
      phase: Math.random() * Math.PI * 2,
      speed: 0.22 + Math.random() * 0.28,
      ampX: 0.08 + Math.random() * 0.14,
      ampY: 0.06 + Math.random() * 0.11,
      ampZ: 0.06 + Math.random() * 0.12
    });
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPositions, 3));
  const dustMat = new THREE.PointsMaterial({
    map: createSoftRadialTexture("rgba(255,232,168,0.95)", "rgba(255,204,112,0.35)"),
    size: 0.075,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.frustumCulled = false;
  scene.add(dustPoints);

  // Vapor delicado subindo das xícaras já servidas nas mesas e no balcão
  const STEAM_SOURCES = [
    new THREE.Vector3(4.41, 0.81, -3.25), // Mesa central - xícara 1
    new THREE.Vector3(4.71, 0.81, -3.06), // Mesa central - xícara 2
    new THREE.Vector3(6.81, 0.81, -3.95), // Mesa direita
    new THREE.Vector3(7.31, 0.81, -1.35), // Mesa da vitrine - xícara 1
    new THREE.Vector3(7.61, 0.81, -1.16), // Mesa da vitrine - xícara 2
    new THREE.Vector3(1.61, 0.81, -3.05), // Mesa esquerda
    new THREE.Vector3(6.52, 1.18, -5.95)  // Balcão
  ];
  const steamTex = createSoftRadialTexture("rgba(246,232,210,0.42)", "rgba(236,216,188,0.16)");
  const steamWisps = [];
  const steamGroup = new THREE.Group();
  STEAM_SOURCES.forEach((origin, sIdx) => {
    for (let k = 0; k < 3; k++) {
      const mat = new THREE.SpriteMaterial({
        map: steamTex,
        transparent: true,
        opacity: 0,
        depthWrite: false
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.copy(origin);
      steamGroup.add(sprite);
      steamWisps.push({
        sprite,
        origin,
        offset: (k / 3) + sIdx * 0.19,
        speed: 0.16 + (k % 2) * 0.035,
        swayPhase: sIdx * 1.3 + k * 2.1
      });
    }
  });
  scene.add(steamGroup);

  // Referências de plantas/árvores coletadas ao carregar o GLB para brisa suave
  const breezeNodes = [];

  /* -------------------------------------------------------------------
     3.6 Som Ambiente do Tour 3D (assets/musica-ambiente-3d.mp3)
     Inicia imediatamente quando a UI do tour 3D ficar disponível
     ------------------------------------------------------------------- */
  let ambientPlaying = false;
  let userMutedAmbient = false;
  let awaitingGestureForAmbient = false;
  let ambientFadeTimer = null;
  let isModelLoaded = false;
  let isActive = false;
  let isUIReady = false;
  const AMBIENT_TARGET_VOL = 0.42;
  const GESTURE_EVENTS = ["pointerdown", "pointerup", "click", "keydown", "touchstart", "touchend"];

  const clearAmbientFade = () => {
    if (ambientFadeTimer) {
      window.clearInterval(ambientFadeTimer);
      ambientFadeTimer = null;
    }
  };

  const fadeAmbientTo = (target, durationMs, onComplete) => {
    if (!interiorAudio) return;
    clearAmbientFade();
    const startVol = interiorAudio.volume;
    const steps = Math.max(1, Math.round(durationMs / 40));
    let step = 0;
    ambientFadeTimer = window.setInterval(() => {
      step++;
      const t = clamp(step / steps, 0, 1);
      interiorAudio.volume = clamp(lerp(startVol, target, t), 0, 1);
      if (t >= 1) {
        clearAmbientFade();
        onComplete?.();
      }
    }, 40);
  };

  const setAmbientUI = (playing) => {
    ambientPlaying = playing;
    if (!interiorAudioToggle) return;
    interiorAudioToggle.setAttribute("aria-pressed", String(playing));
    const label = playing ? "Pausar som ambiente do tour 3D" : "Ativar som ambiente do tour 3D";
    interiorAudioToggle.setAttribute("aria-label", label);
    interiorAudioToggle.setAttribute("title", playing ? "Pausar som ambiente" : "Ativar som ambiente");
  };

  const cancelGestureRetry = () => {
    if (!awaitingGestureForAmbient) return;
    awaitingGestureForAmbient = false;
    GESTURE_EVENTS.forEach((evt) => {
      window.removeEventListener(evt, onFirstGestureRetry, true);
    });
  };

  const stopAmbientAudio = (immediate = false) => {
    if (!interiorAudio) return;
    cancelGestureRetry();
    setAmbientUI(false);
    if (immediate) {
      clearAmbientFade();
      interiorAudio.pause();
      interiorAudio.volume = 0;
      return;
    }
    fadeAmbientTo(0, 320, () => {
      interiorAudio.pause();
    });
  };

  function onFirstGestureRetry() {
    cancelGestureRetry();
    if (isUIReady && !userMutedAmbient && !ambientPlaying) {
      startAmbientAudio();
    }
  }

  const scheduleGestureRetry = () => {
    if (awaitingGestureForAmbient) return;
    awaitingGestureForAmbient = true;
    GESTURE_EVENTS.forEach((evt) => {
      window.addEventListener(evt, onFirstGestureRetry, { capture: true, passive: true });
    });
  };

  // Pré-desbloqueio silencioso do áudio na primeira interação em qualquer ponto da página
  // (usa volume = 0 sem muted para garantir desbloqueio de reprodução com som em Safari/Chrome)
  let audioUnlocked = false;
  let unlockInFlight = false;
  let ambientPlayInFlight = false;
  const removeUnlockListeners = () => {
    GESTURE_EVENTS.forEach((evt) => {
      window.removeEventListener(evt, unlockAmbientAudio, true);
    });
  };

  function unlockAmbientAudio() {
    if (audioUnlocked || unlockInFlight || !interiorAudio) return;
    if (isUIReady && !userMutedAmbient) {
      startAmbientAudio().then((started) => {
        if (started) {
          audioUnlocked = true;
          removeUnlockListeners();
        }
      });
      return;
    }
    unlockInFlight = true;
    interiorAudio.muted = false;
    interiorAudio.volume = 0;
    const p = interiorAudio.play();
    if (p && typeof p.then === "function") {
      p.then(() => {
        unlockInFlight = false;
        audioUnlocked = true;
        removeUnlockListeners();
        if (isUIReady && !userMutedAmbient) {
          window.BrisaCafeAudio?.stop?.();
          interiorAudio.muted = false;
          interiorAudio.volume = AMBIENT_TARGET_VOL;
          setAmbientUI(true);
        } else {
          interiorAudio.pause();
          interiorAudio.currentTime = 0;
          interiorAudio.muted = false;
          interiorAudio.volume = AMBIENT_TARGET_VOL;
        }
      }).catch(() => {
        unlockInFlight = false;
        interiorAudio.muted = false;
        interiorAudio.volume = AMBIENT_TARGET_VOL;
      });
    } else {
      unlockInFlight = false;
    }
  }

  if (interiorAudio) {
    GESTURE_EVENTS.forEach((evt) => {
      window.addEventListener(evt, unlockAmbientAudio, { capture: true, passive: true });
    });
    interiorAudio.addEventListener("canplay", () => {
      if (isUIReady && !userMutedAmbient && !ambientPlaying && !ambientPlayInFlight) {
        startAmbientAudio();
      }
    });
  }

  const startAmbientAudio = async () => {
    if (!interiorAudio || ambientPlaying || ambientPlayInFlight || userMutedAmbient) {
      return ambientPlaying;
    }
    ambientPlayInFlight = true;
    try {
      window.BrisaCafeAudio?.stop?.();
      clearAmbientFade();
      cancelGestureRetry();
      interiorAudio.muted = false;
      interiorAudio.volume = AMBIENT_TARGET_VOL;
      await interiorAudio.play();
      ambientPlayInFlight = false;
      audioUnlocked = true;
      removeUnlockListeners();
      setAmbientUI(true);
      return true;
    } catch {
      ambientPlayInFlight = false;
      setAmbientUI(false);
      if (isUIReady && !userMutedAmbient) {
        scheduleGestureRetry();
      }
      return false;
    }
  };

  if (interiorAudioToggle && interiorAudio) {
    interiorAudioToggle.addEventListener("click", (e) => {
      e.stopPropagation();
      if (ambientPlaying) {
        userMutedAmbient = true;
        stopAmbientAudio();
      } else {
        userMutedAmbient = false;
        startAmbientAudio();
      }
    });
    interiorAudio.addEventListener("ended", () => {
      if (!interiorAudio.loop) setAmbientUI(false);
    });
  }

  /* -------------------------------------------------------------------
     3.7 Modo tela limpa (oculta todos os elementos de UI do tour 3D)
     ------------------------------------------------------------------- */
  let zenMode = false;
  const setZenMode = (enabled) => {
    zenMode = Boolean(enabled);
    interiorUI?.classList.toggle("is-zen", zenMode);
    if (interiorZenToggle) {
      interiorZenToggle.setAttribute("aria-pressed", String(zenMode));
      interiorZenToggle.setAttribute(
        "aria-label",
        zenMode ? "Mostrar interface do tour 3D" : "Ocultar interface do tour 3D"
      );
      interiorZenToggle.setAttribute(
        "title",
        zenMode ? "Mostrar interface" : "Ocultar interface"
      );
    }
  };

  if (interiorZenToggle) {
    interiorZenToggle.addEventListener("click", (e) => {
      e.stopPropagation();
      setZenMode(!zenMode);
    });
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && zenMode) setZenMode(false);
    });
  }

  /* -------------------------------------------------------------------
     4. Carregamento do GLB otimizado com DRACOLoader
     ------------------------------------------------------------------- */
  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath(DRACO_DECODER_URL);
  dracoLoader.preload();

  const gltfLoader = new GLTFLoader();
  gltfLoader.setDRACOLoader(dracoLoader);

  const setStatus = () => {};

  let resolveModelReady;
  const modelReadyPromise = new Promise((resolve) => {
    resolveModelReady = resolve;
  });

  const emitTourProgress = (ratio) => {
    const progress = clamp(ratio, 0, 1);
    window.__brisaTour3DProgress = progress;
    window.dispatchEvent(new CustomEvent("brisa:tour3d-progress", { detail: { progress } }));
  };

  const finishModelReady = (ok) => {
    window.__brisaTour3DReady = true;
    emitTourProgress(1);
    resolveModelReady?.(ok);
    window.dispatchEvent(new CustomEvent("brisa:tour3d-ready", { detail: { ok } }));
  };

  gltfLoader.load(
    MODEL_URL,
    (gltf) => {
      const root = gltf.scene;

      root.traverse((child) => {
        if (child.isLight) {
          // Desativa luzes individuais vindas do Blender para evitar queda de FPS em WebGL
          child.visible = false;
          return;
        }
        if (!child.isMesh) return;

        const name = (child.name || "").toLowerCase();
        const isSky = name.includes("ceu_domo");
        const isGlass = name.includes("vidro");

        if (
          name.includes("entorno_arvores") ||
          name.includes("folhagem") ||
          name.includes("ramos") ||
          name.includes("samambaia")
        ) {
          breezeNodes.push({
            node: child,
            baseRotZ: child.rotation.z,
            baseRotX: child.rotation.x,
            phase: breezeNodes.length * 1.17,
            amp: name.includes("entorno_arvores") ? 0.008 : 0.015
          });
        }

        child.castShadow = !isSky && !isGlass && !name.includes("entorno_") && !name.includes("piso_");
        child.receiveShadow = !isSky;

        const mats = Array.isArray(child.material) ? child.material : [child.material];
        mats.forEach((mat) => {
          if (!mat) return;
          const mname = (mat.name || "").toLowerCase();

          // Garante transparência suave e limpa nos vidros arquitetônicos
          if (mname.includes("vid-01") || isGlass) {
            mat.transparent = true;
            mat.opacity = 0.22;
            mat.depthWrite = false;
            mat.roughness = 0.08;
            mat.metalness = 0.05;
          }

          // Garante brilho amarelo quente visível nas lâmpadas das luminárias
          if (mname.includes("luz-01") || mname.includes("lampada")) {
            mat.color.set("#ffbe24");
            mat.emissive.set("#ff8c08");
            mat.emissiveIntensity = 1.6;
          }

          // Evita face culling em folhas finas e fachadas externas planas
          if (
            mname.includes("leaf") ||
            mname.includes("fern") ||
            mname.includes("veg-") ||
            mname.includes("entorno") ||
            isSky ||
            mname.includes("fachada")
          ) {
            mat.side = THREE.DoubleSide;
          }

          // Corrige reflexão metálica suave no aço inox e latão sem HDRI pesada
          if (mname.includes("met-03") || mname.includes("met-02")) {
            mat.roughness = Math.min(mat.roughness ?? 0.3, 0.32);
          }

          if (mat.map) {
            mat.map.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
          }
        });
      });

      scene.add(root);
      isModelLoaded = true;
      setStatus("Tour 3D interativo · Brisa Café");
      resize();
      camera.fov = targetFov;
      camera.position.copy(curPos);
      camera.lookAt(curLook);
      camera.updateProjectionMatrix();
      // Pré-compila shaders e executa o primeiro render já enquadrado em "Visão geral"
      renderer.compile(scene, camera);
      renderer.render(scene, camera);
      finishModelReady(true);
    },
    (xhr) => {
      if (xhr.total > 0) {
        const ratio = clamp(xhr.loaded / xhr.total, 0, 0.99);
        emitTourProgress(ratio);
        const pct = Math.min(99, Math.round(ratio * 100));
        setStatus(`Carregando ambiente 3D · ${pct}%`);
      }
    },
    (err) => {
      console.error("[BrisaTour3D] Falha ao carregar o modelo 3D:", err);
      setStatus("Não foi possível carregar o 3D agora");
      finishModelReady(false);
    }
  );

  /* -------------------------------------------------------------------
     5. Resize responsivo (Zero reflow contínuo)
     ------------------------------------------------------------------- */
  const resize = () => {
    const rect = stage.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width || window.innerWidth));
    const h = Math.max(1, Math.round(rect.height || window.innerHeight));
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  };

  resize();
  window.addEventListener("resize", resize, { passive: true });

  /* -------------------------------------------------------------------
     6. Interação suave de olhar ao redor (drag) e ângulos pré-definidos
     ------------------------------------------------------------------- */
  stage.addEventListener("pointerdown", (e) => {
    if (stage.getAttribute("data-interactive") !== "true") return;
    if (e.target.closest("button")) return;
    isDragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    stage.setPointerCapture?.(e.pointerId);
  });

  stage.addEventListener("pointermove", (e) => {
    if (!isDragging) return;
    const dx = (e.clientX - lastX) / Math.max(320, window.innerWidth);
    const dy = (e.clientY - lastY) / Math.max(320, window.innerHeight);
    lastX = e.clientX;
    lastY = e.clientY;
    targetDragYaw = clamp(targetDragYaw - dx * 2.1, -1.25, 1.25);
    targetDragPitch = clamp(targetDragPitch - dy * 1.1, -0.45, 0.45);
  });

  const endDrag = () => {
    isDragging = false;
  };
  stage.addEventListener("pointerup", endDrag);
  stage.addEventListener("pointercancel", endDrag);

  const updateSofaSitUI = () => {
    if (!sofaSitBtn) return;
    const showBtn = activeView === "sofa";
    sofaSitBtn.classList.toggle("is-visible", showBtn);
    sofaSitBtn.classList.toggle("is-seated", showBtn && isSeatedOnSofa);
    sofaSitBtn.setAttribute("aria-hidden", String(!showBtn));
    sofaSitBtn.setAttribute("aria-pressed", String(isSeatedOnSofa));
    if (sofaSitLabel) {
      sofaSitLabel.textContent = isSeatedOnSofa ? "Levantar do sofá" : "Sentar no sofá";
    }
  };

  const sitOnSofa = (seated) => {
    isSeatedOnSofa = Boolean(seated);
    activeView = "sofa";
    const view = isSeatedOnSofa ? SOFA_SEATED_VIEW : getViewPreset("sofa");
    targetPos.copy(view.pos);
    targetLook.copy(view.target);
    targetFov = view.fov;
    targetDragYaw = 0;
    targetDragPitch = 0;

    // Quando sentado, oculta o card do sofá para deixar a imersão livre
    traitCards.forEach((card) => {
      const show = card.dataset.traitCard === "sofa" && !isSeatedOnSofa;
      card.classList.toggle("is-visible", show);
      card.setAttribute("aria-hidden", String(!show));
    });
    updateSofaSitUI();
  };

  /* -------------------------------------------------------------------
     6.5 Barra de navegação animada (entalhe côncavo móvel + orbe elevado
         + supressão por proximidade + construção progressiva do ícone)
     ------------------------------------------------------------------- */
  const controlsBar = document.getElementById("interior-controls");
  const controlsBarSvg = document.getElementById("controls-bar-svg");
  const controlsBarPath = document.getElementById("controls-bar-path");
  const controlsOrb = document.getElementById("controls-orb");
  const controlsOrbIcon = document.getElementById("controls-orb-icon");

  const NAV_TOP_OFFSET = 36;
  const NAV_RADIUS = 22;
  const NOTCH_HALF = 50;
  const NOTCH_DEPTH = 34;

  const navState = {
    width: 0,
    height: 76,
    centers: [],
    notchX: 0,
    fromX: 0,
    toX: 0,
    notchDepth: NOTCH_DEPTH,
    activeKey: "geral",
    prevKey: "geral",
    phase: "rest", // "rest" | "exit" | "slide" | "emerge"
    phaseStart: 0,
    slideDuration: 360,
    rafId: 0
  };

  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
  const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const smoothstep = (t) => t * t * (3 - 2 * t);

  const measureNavBar = () => {
    if (!controlsBar || !controlsBarSvg) return;
    const rect = controlsBar.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    navState.width = rect.width;
    navState.height = rect.height;
    controlsBarSvg.setAttribute("viewBox", `0 0 ${rect.width} ${rect.height + NAV_TOP_OFFSET}`);
    navState.centers = viewButtons.map((btn) => {
      const b = btn.getBoundingClientRect();
      return {
        key: btn.dataset.view,
        btn,
        iconEl: btn.querySelector(".controls-item__icon"),
        x: b.left - rect.left + b.width * 0.5
      };
    });
    const activeEntry = navState.centers.find((c) => c.key === navState.activeKey) || navState.centers[0];
    if (activeEntry && navState.phase === "rest") {
      navState.notchX = activeEntry.x;
      navState.fromX = activeEntry.x;
      navState.toX = activeEntry.x;
      navState.notchDepth = NOTCH_DEPTH;
    }
  };

  // Contorno contínuo único (sem arestas nem polígonos desconectados)
  const buildBarPath = (w, h, nx, nDepth = NOTCH_DEPTH) => {
    const yT = NAV_TOP_OFFSET;
    const yB = NAV_TOP_OFFSET + h;
    const r = Math.min(NAV_RADIUS, h * 0.45);
    const nHalf = NOTCH_HALF;
    const leftShoulder = clamp(nx - nHalf, r + 2, w - r - 2);
    const rightShoulder = clamp(nx + nHalf, r + 2, w - r - 2);
    // Ombros largos e macios (0.62) para transição líquida com a borda reta
    const lCtrl = Math.max(leftShoulder, nx - nHalf * 0.62);
    const rCtrl = Math.min(rightShoulder, nx + nHalf * 0.62);
    const lDeep = Math.max(leftShoulder, nx - nHalf * 0.46);
    const rDeep = Math.min(rightShoulder, nx + nHalf * 0.46);

    return (
      `M ${r},${yT} ` +
      `L ${leftShoulder},${yT} ` +
      `C ${lCtrl},${yT} ${lDeep},${yT + nDepth} ${nx},${yT + nDepth} ` +
      `C ${rDeep},${yT + nDepth} ${rCtrl},${yT} ${rightShoulder},${yT} ` +
      `L ${w - r},${yT} ` +
      `Q ${w},${yT} ${w},${yT + r} ` +
      `L ${w},${yB - r} ` +
      `Q ${w},${yB} ${w - r},${yB} ` +
      `L ${r},${yB} ` +
      `Q 0,${yB} 0,${yB - r} ` +
      `L 0,${yT + r} ` +
      `Q 0,${yT} ${r},${yT} Z`
    );
  };

  // Supressão e restauração dos ícones inativos por proximidade da cavidade móvel
  const applyProximityOpacity = (nx, depth = NOTCH_DEPTH) => {
    const activeInfluence = clamp(depth / NOTCH_DEPTH, 0, 1);
    navState.centers.forEach((c) => {
      if (!c.iconEl) return;
      const dist = Math.abs(c.x - nx);
      const raw = clamp((dist - 24) / 40, 0, 1);
      const hiddenAmt = (1 - smoothstep(raw)) * activeInfluence;
      c.iconEl.style.opacity = (1 - hiddenAmt).toFixed(3);
    });
  };

  const buildOrbIcon = (key, progress = 1) => {
    if (!controlsOrbIcon) return;
    if (controlsOrbIcon.dataset.iconKey !== key) {
      const entry = navState.centers.find((c) => c.key === key);
      const srcSvg = entry?.iconEl?.querySelector("svg");
      if (srcSvg) {
        controlsOrbIcon.innerHTML = srcSvg.innerHTML;
        controlsOrbIcon.dataset.iconKey = key;
        const shapes = Array.from(controlsOrbIcon.querySelectorAll("path, circle, polygon, line, polyline, rect"));
        shapes.forEach((el) => {
          let len = 48;
          try {
            if (typeof el.getTotalLength === "function") {
              len = Math.max(8, el.getTotalLength());
            }
          } catch {}
          el.dataset.dashLen = String(len);
          el.style.strokeDasharray = `${len}`;
        });
      }
    }
    const shapes = Array.from(controlsOrbIcon.querySelectorAll("path, circle, polygon, line, polyline, rect"));
    const count = Math.max(1, shapes.length);
    shapes.forEach((el, idx) => {
      const len = Number(el.dataset.dashLen || 48);
      const staggerStart = (idx / count) * 0.36;
      const local = clamp((progress - staggerStart) / (1 - staggerStart), 0, 1);
      const eased = easeOutCubic(local);
      el.style.strokeDashoffset = `${len * (1 - eased)}`;
      el.style.opacity = local > 0.02 ? "1" : "0";
    });
  };

  const renderNavState = (nx, nDepth, orbY, orbScale, orbOpacity, iconKey, iconProgress) => {
    if (!controlsBarPath || !controlsOrb || !navState.width) return;
    controlsBarPath.setAttribute("d", buildBarPath(navState.width, navState.height, nx, nDepth));
    controlsOrb.style.transform = `translate3d(${nx}px, ${orbY}px, 0) scale(${orbScale})`;
    controlsOrb.style.opacity = String(orbOpacity);
    buildOrbIcon(iconKey, iconProgress);
  };

  const stepNavAnimation = (now) => {
    if (!navState.width) {
      navState.rafId = 0;
      return;
    }
    const EXIT_MS = 135;
    const SLIDE_MS = navState.slideDuration;
    const EMERGE_MS = 420;
    const elapsed = now - navState.phaseStart;

    // Etapa 1: supressão rápida do orbe na origem, mantendo o entalhe côncavo na posição inicial
    if (navState.phase === "exit") {
      const t = clamp(elapsed / EXIT_MS, 0, 1);
      const orbT = easeOutCubic(t);
      const orbY = lerp(0, 18, orbT);
      const orbScale = lerp(1, 0.42, orbT);
      const orbOpacity = 1 - smoothstep(orbT);
      const iconProgress = clamp(1 - orbT * 1.35, 0, 1);

      navState.notchX = navState.fromX;
      navState.notchDepth = NOTCH_DEPTH;
      renderNavState(navState.fromX, NOTCH_DEPTH, orbY, orbScale, orbOpacity, navState.prevKey, iconProgress);
      applyProximityOpacity(navState.fromX, NOTCH_DEPTH);

      if (t >= 1) {
        navState.phase = "slide";
        navState.phaseStart = now;
      }
      navState.rafId = requestAnimationFrame(stepNavAnimation);
      return;
    }

    // Etapa 2: deslocamento horizontal contínuo do entalhe côncavo vazio da origem até o destino
    if (navState.phase === "slide") {
      const t = clamp(elapsed / SLIDE_MS, 0, 1);
      const eased = easeInOutCubic(t);
      const nx = lerp(navState.fromX, navState.toX, eased);
      navState.notchX = nx;
      navState.notchDepth = NOTCH_DEPTH;

      renderNavState(nx, NOTCH_DEPTH, 22, 0.4, 0, navState.activeKey, 0);
      applyProximityOpacity(nx, NOTCH_DEPTH);

      if (t >= 1) {
        navState.notchX = navState.toX;
        navState.phase = "emerge";
        navState.phaseStart = now;
      }
      navState.rafId = requestAnimationFrame(stepNavAnimation);
      return;
    }

    // Etapas 3, 4 e 5: emersão vertical do orbe no destino, desprendimento e construção progressiva do ícone
    if (navState.phase === "emerge") {
      const t = clamp(elapsed / EMERGE_MS, 0, 1);
      const orbT = easeOutCubic(clamp(t / 0.78, 0, 1));
      const orbY = lerp(24, 0, orbT);
      const orbScale = lerp(0.42, 1, orbT);
      const orbOpacity = smoothstep(clamp(t / 0.34, 0, 1));
      // Leve elevação elástica da base do berço durante a emersão fundida, assentando na margem uniforme
      const mergePulse = Math.sin(clamp(t / 0.55, 0, 1) * Math.PI) * 5.5;
      const depth = NOTCH_DEPTH - mergePulse;
      const iconProgress = clamp((t - 0.18) / 0.82, 0, 1);

      navState.notchX = navState.toX;
      navState.notchDepth = depth;
      renderNavState(navState.toX, depth, orbY, orbScale, orbOpacity, navState.activeKey, iconProgress);
      applyProximityOpacity(navState.toX, NOTCH_DEPTH);

      if (t >= 1) {
        navState.phase = "rest";
        navState.notchX = navState.toX;
        navState.notchDepth = NOTCH_DEPTH;
        renderNavState(navState.toX, NOTCH_DEPTH, 0, 1, 1, navState.activeKey, 1);
        applyProximityOpacity(navState.toX, NOTCH_DEPTH);
        navState.rafId = 0;
        return;
      }
      navState.rafId = requestAnimationFrame(stepNavAnimation);
      return;
    }

    // Estado de repouso
    renderNavState(navState.notchX, NOTCH_DEPTH, 0, 1, 1, navState.activeKey, 1);
    applyProximityOpacity(navState.notchX, NOTCH_DEPTH);
    navState.rafId = 0;
  };

  const animateNavTo = (key) => {
    measureNavBar();
    const target = navState.centers.find((c) => c.key === key);
    if (!target) return;

    const changed = navState.activeKey !== key;
    const prevKey = navState.activeKey;
    navState.prevKey = prevKey;
    navState.activeKey = key;

    if (!changed || prefersReducedMotion || !navState.width) {
      navState.notchX = target.x;
      navState.fromX = target.x;
      navState.toX = target.x;
      navState.notchDepth = NOTCH_DEPTH;
      navState.phase = "rest";
      renderNavState(target.x, NOTCH_DEPTH, 0, 1, 1, key, 1);
      applyProximityOpacity(target.x, NOTCH_DEPTH);
      return;
    }

    const startX = navState.notchX || (navState.centers.find((c) => c.key === prevKey)?.x ?? target.x);
    const dist = Math.abs(target.x - startX);
    navState.fromX = startX;
    navState.toX = target.x;
    navState.slideDuration = clamp(Math.round(260 + dist * 0.65), 280, 460);
    // Se já estava deslizando com o orbe oculto, redireciona o deslizamento sem reaparecer o orbe
    navState.phase = navState.phase === "slide" ? "slide" : "exit";
    navState.phaseStart = performance.now();
    if (!navState.rafId) {
      navState.rafId = requestAnimationFrame(stepNavAnimation);
    }
  };

  const initNavBar = () => {
    if (navState.phase !== "rest") return;
    measureNavBar();
    const active = navState.centers.find((c) => c.key === navState.activeKey) || navState.centers[0];
    if (active) {
      navState.notchX = active.x;
      navState.fromX = active.x;
      navState.toX = active.x;
      navState.notchDepth = NOTCH_DEPTH;
      renderNavState(active.x, NOTCH_DEPTH, 0, 1, 1, navState.activeKey, 1);
      applyProximityOpacity(active.x, NOTCH_DEPTH);
    }
  };

  window.addEventListener("resize", () => {
    measureNavBar();
    if (!isSeatedOnSofa) {
      const preset = getViewPreset(activeView);
      if (preset) {
        targetPos.copy(preset.pos);
        targetLook.copy(preset.target);
        targetFov = preset.fov;
      }
    }
    if (navState.phase === "rest") {
      renderNavState(navState.notchX, NOTCH_DEPTH, 0, 1, 1, navState.activeKey, 1);
      applyProximityOpacity(navState.notchX, NOTCH_DEPTH);
    }
  }, { passive: true });
  requestAnimationFrame(initNavBar);
  window.setTimeout(initNavBar, 250);

  const selectPreset = (key) => {
    const preset = getViewPreset(key);
    if (!preset) return;
    activeView = key;
    isSeatedOnSofa = false;
    targetPos.copy(preset.pos);
    targetLook.copy(preset.target);
    targetFov = preset.fov;
    targetDragYaw = 0;
    targetDragPitch = 0;
    viewButtons.forEach((b) => b.classList.toggle("is-active", b.dataset.view === key));
    traitCards.forEach((card) => {
      const show = card.dataset.traitCard === key;
      card.classList.toggle("is-visible", show);
      card.setAttribute("aria-hidden", String(!show));
    });
    updateSofaSitUI();
    animateNavTo(key);
  };

  if (sofaSitBtn) {
    sofaSitBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      sitOnSofa(!isSeatedOnSofa);
    });
  }

  viewButtons.forEach((btn) => {
    btn.addEventListener("click", () => selectPreset(btn.dataset.view));
  });

  /* -------------------------------------------------------------------
     7. Loop de renderização leve (só desenha quando ativo/visível)
     ------------------------------------------------------------------- */
  const tmpDir = new THREE.Vector3();
  const spherical = new THREE.Spherical();
  const startTime = performance.now();

  const updateAtmosphere = (tSec) => {
    if (prefersReducedMotion) return;

    // 1. Poeira dourada nos feixes de sol
    const posAttr = dustGeo.attributes.position;
    const arr = posAttr.array;
    for (let i = 0; i < DUST_COUNT; i++) {
      const m = dustMeta[i];
      const p = tSec * m.speed + m.phase;
      arr[i * 3] = m.baseX + Math.sin(p * 0.7) * m.ampX;
      arr[i * 3 + 1] = m.baseY + Math.cos(p * 0.55) * m.ampY;
      arr[i * 3 + 2] = m.baseZ + Math.sin(p * 0.45 + 1.2) * m.ampZ;
    }
    posAttr.needsUpdate = true;

    // 2. Vapor delicado subindo das xícaras
    for (let i = 0; i < steamWisps.length; i++) {
      const w = steamWisps[i];
      const life = (tSec * w.speed + w.offset) % 1;
      const fade = Math.sin(life * Math.PI);
      w.sprite.position.set(
        w.origin.x + Math.sin(tSec * 0.8 + w.swayPhase) * 0.025 * life,
        w.origin.y + life * 0.28,
        w.origin.z + Math.cos(tSec * 0.65 + w.swayPhase) * 0.02 * life
      );
      const scale = 0.08 + life * 0.14;
      w.sprite.scale.set(scale, scale * 1.25, 1);
      w.sprite.material.opacity = fade * 0.34;
    }

    // 3. Brisa bem sutil nas folhas e árvores externas
    for (let i = 0; i < breezeNodes.length; i++) {
      const b = breezeNodes[i];
      const sway = Math.sin(tSec * 0.65 + b.phase);
      b.node.rotation.z = b.baseRotZ + sway * b.amp;
      b.node.rotation.x = b.baseRotX + Math.cos(tSec * 0.48 + b.phase) * (b.amp * 0.55);
    }
  };

  const renderFrame = () => {
    if (!isActive || !isModelLoaded) return;

    const tSec = (performance.now() - startTime) * 0.001;
    updateAtmosphere(tSec);

    curPos.lerp(targetPos, 0.065);
    clampInsideRoom(curPos);
    curLook.lerp(targetLook, 0.065);

    dragYawOffset = lerp(dragYawOffset, targetDragYaw, 0.09);
    dragPitchOffset = lerp(dragPitchOffset, targetDragPitch, 0.09);

    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov = lerp(camera.fov, targetFov, 0.07);
      camera.updateProjectionMatrix();
    }

    // Aplica o giro manual (drag) ao redor da direção base do preset
    tmpDir.subVectors(curLook, curPos);
    spherical.setFromVector3(tmpDir);
    spherical.theta += dragYawOffset;
    spherical.phi = clamp(spherical.phi + dragPitchOffset, 0.15, Math.PI - 0.35);
    tmpDir.setFromSpherical(spherical);

    // Respiração suave e contínua da câmera (sem saltos ao clicar ou arrastar)
    const targetBreatheY = !prefersReducedMotion && !isDragging ? Math.sin(tSec * 0.55) * 0.012 : 0;
    curBreatheY = lerp(curBreatheY, targetBreatheY, 0.05);

    camera.position.set(curPos.x, curPos.y + curBreatheY, curPos.z);
    camera.lookAt(
      curPos.x + tmpDir.x,
      curPos.y + curBreatheY + tmpDir.y,
      curPos.z + tmpDir.z
    );

    renderer.render(scene, camera);
  };

  // API pública usada pelo script.js para pausar/retomar conforme visibilidade no scroll
  const setUIReady = (ready) => {
    const next = Boolean(ready);
    if (next === isUIReady) return;
    isUIReady = next;
    if (isUIReady) {
      initNavBar();
      if (!userMutedAmbient) {
        startAmbientAudio();
      }
    } else {
      cancelGestureRetry();
      if (ambientPlaying) {
        stopAmbientAudio(true);
      }
    }
  };

  window.BrisaTour3D = {
    setActive(active) {
      const next = Boolean(active);
      const entering = !isActive && next;
      isActive = next;
      if (entering) {
        if (isModelLoaded) resize();
        initNavBar();
      }
      if (!isActive) {
        setUIReady(false);
      }
    },
    setUIReady,
    render: renderFrame,
    goToView: selectPreset,
    stopAmbientAudio,
    isLoaded: () => isModelLoaded,
    whenReady: () => modelReadyPromise
  };
}
