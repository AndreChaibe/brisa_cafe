/* =====================================================================
   Brisa Café — Interações e coreografia (GSAP + ScrollTrigger + Lenis)
   Toda animação de rolagem roda via GSAP e ScrollTrigger.
   Sem APIs externas, sem formulários, respeitando prefers-reduced-motion.
   ===================================================================== */

(() => {
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const gsap = window.gsap;
  const ScrollTrigger = window.ScrollTrigger;
  const hasGsap = Boolean(gsap && ScrollTrigger);

  const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
  const lerp = (start, end, amount) => start + (end - start) * amount;

  if ("scrollRestoration" in history) {
    history.scrollRestoration = "manual";
  }
  window.scrollTo(0, 0);

  if (hasGsap) {
    gsap.registerPlugin(ScrollTrigger);
  }

  /* -------------------------------------------------------------------
     1. Lenis sincronizado com o ticker oficial do GSAP + ScrollTrigger
     ------------------------------------------------------------------- */
  let lenisInstance = null;
  if (!prefersReducedMotion && window.Lenis) {
    lenisInstance = new window.Lenis({
      lerp: 0.1,
      wheelMultiplier: 1,
      smoothWheel: true
    });
    lenisInstance.scrollTo(0, { immediate: true });

    if (hasGsap) {
      lenisInstance.on("scroll", ScrollTrigger.update);
      gsap.ticker.add((time) => {
        lenisInstance.raf(time * 1000);
      });
      gsap.ticker.lagSmoothing(0);
    } else {
      const rafFallback = (time) => {
        lenisInstance.raf(time);
        window.requestAnimationFrame(rafFallback);
      };
      window.requestAnimationFrame(rafFallback);
    }
  }

  const isPortalMode = () =>
    !prefersReducedMotion && hasGsap && window.innerHeight > 540;

  const getHeroRunway = () => {
    const heroEl = document.getElementById("hero");
    return heroEl ? Math.max(1, heroEl.offsetHeight - window.innerHeight) : window.innerHeight;
  };

  // Progresso exato de tlConcept onde o Ato 1 já está visível na tela (logo na entrada esfumaçada)
  let conceptAct1ReadyProgress = 0.056;

  const getConceptLandingScroll = () => {
    const heroRunway = getHeroRunway();
    const trackEl = document.getElementById("concept-track");
    if (!trackEl) return heroRunway;
    const conceptRange = Math.max(0, trackEl.offsetHeight - window.innerHeight * 2 - heroRunway);
    return Math.round(heroRunway + conceptRange * conceptAct1ReadyProgress);
  };

  // Obtém a posição real da seção no fluxo do documento (ignora deslocamento sticky e top negativo)
  const getSectionFlowTop = (el) => {
    if (window.getComputedStyle(el).position !== "sticky") {
      return Math.max(0, Math.round(el.getBoundingClientRect().top + window.scrollY));
    }
    const prevPosition = el.style.position;
    const prevTop = el.style.top;
    el.style.position = "relative";
    el.style.top = "0px";
    const top = el.getBoundingClientRect().top + window.scrollY;
    el.style.position = prevPosition;
    el.style.top = prevTop;
    return Math.max(0, Math.round(top));
  };

  // Gaveta editorial com cortina curva (mobile/tablet)
  const navToggle = document.getElementById("nav-toggle");
  const mobileMenu = document.getElementById("mobile-menu");
  const mobileMenuClose = document.getElementById("mobile-menu-close");
  let isMobileMenuOpen = false;

  const setMobileMenuOpen = (open) => {
    if (!mobileMenu || !navToggle || isMobileMenuOpen === open) return;
    isMobileMenuOpen = open;
    mobileMenu.classList.toggle("is-open", open);
    mobileMenu.setAttribute("aria-hidden", String(!open));
    navToggle.setAttribute("aria-expanded", String(open));
    document.documentElement.style.overflow = open ? "hidden" : "";
    if (lenisInstance) {
      if (open) {
        lenisInstance.stop();
      } else {
        lenisInstance.start();
      }
    }
    if (open) {
      mobileMenuClose?.focus({ preventScroll: true });
    }
  };

  if (navToggle && mobileMenu) {
    navToggle.addEventListener("click", () => setMobileMenuOpen(true));
    mobileMenuClose?.addEventListener("click", () => setMobileMenuOpen(false));

    mobileMenu.querySelectorAll('a[href^="#"]').forEach((link) => {
      link.addEventListener("click", () => {
        setMobileMenuOpen(false);
      });
    });

    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && isMobileMenuOpen) {
        setMobileMenuOpen(false);
        navToggle.focus({ preventScroll: true });
      }
    });

    window.addEventListener(
      "resize",
      () => {
        if (window.innerWidth > 640 && isMobileMenuOpen) {
          setMobileMenuOpen(false);
        }
      },
      { passive: true }
    );
  }

  // Rolagem suave para links internos sem conflitar com o Lenis
  document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener("click", (e) => {
      const id = anchor.getAttribute("href");
      if (!id || id === "#") return;
      const target = document.querySelector(id);
      if (!target) return;
      e.preventDefault();
      // Remove o foco após clique com mouse/toque para não bloquear a ocultação reativa do header
      if (e.detail > 0 && (anchor.closest("#site-header") || anchor.closest("#mobile-menu"))) {
        anchor.blur();
      }
      // No modo portal, navega direto para o ponto em que o Ato 1 de #conceito já aparece na tela
      const destination =
        id === "#conceito" && isPortalMode()
          ? getConceptLandingScroll()
          : id === "#hero"
            ? 0
            : getSectionFlowTop(target);
      if (lenisInstance) {
        lenisInstance.scrollTo(destination, { duration: 1.0 });
      } else {
        window.scrollTo({
          top: destination,
          behavior: prefersReducedMotion ? "auto" : "smooth"
        });
      }
    });
  });

  window.__brisaLibs = {
    three: Boolean(window.THREE),
    gsap: hasGsap,
    lenis: Boolean(lenisInstance)
  };

  /* -------------------------------------------------------------------
     2. Tela de carregamento líquida com cortina curva
     (referencias/Documentação_Técnica_tela-de-carregamento.pdf)
     Onda em loop independente do progresso não linear + saída em fases.
     ------------------------------------------------------------------- */
  const pageLoader = document.getElementById("page-loader");
  const loaderMark = document.getElementById("page-loader-mark");
  const loaderFooter = document.getElementById("page-loader-footer");
  const loaderPct = document.getElementById("page-loader-pct");
  const loaderWavePath = document.getElementById("loader-wave-path");

  const formatLoaderPct = (value) => String(clamp(Math.round(value), 0, 100)).padStart(3, "0");

  const resetToHero = () => {
    window.scrollTo(0, 0);
    if (lenisInstance) {
      lenisInstance.scrollTo(0, { immediate: true });
    }
  };

  if (pageLoader) {
    resetToHero();

    if (prefersReducedMotion) {
      pageLoader.classList.add("is-gone");
    } else if (hasGsap && loaderPct && loaderWavePath && loaderMark && loaderFooter) {
      document.documentElement.style.overflow = "hidden";
      lenisInstance?.stop();

      const loaderState = { p: 0 };
      let waveActive = true;
      let waveRafId = 0;
      let wavePhase = 0;
      let lastWaveTime = performance.now();

      // Constrói uma única onda contínua (coordenadas normalizadas 0..1)
      // atravessando todo o logo oficial de ponta a ponta.
      const updateWaveClip = (now) => {
        if (!waveActive) return;
        const dt = Math.min(0.05, (now - lastWaveTime) / 1000);
        lastWaveTime = now;
        wavePhase += dt * 4.4;

        const progress = clamp(loaderState.p, 0, 1);
        // Margem de 0.06 garante cobertura total do topo/base da imagem no 0% e 100%
        const level = 1.04 - progress * 1.1;
        const amp = progress >= 0.995 ? 0 : 0.048 * Math.min(1, (1 - progress) * 8);

        const y = (offset) => (level + Math.sin(wavePhase + offset) * amp).toFixed(4);
        loaderWavePath.setAttribute(
          "d",
          `M-0.05,${y(0)} Q0.20,${y(1.6)} 0.45,${y(3.1)} T0.95,${y(4.7)} T1.10,${y(6.2)} L1.10,1.08 L-0.05,1.08 Z`
        );

        waveRafId = window.requestAnimationFrame(updateWaveClip);
      };

      const startExitSequence = () => {
        // Garante que o usuário veja a Hero ao final da tela de carregamento
        resetToHero();

        const tlExit = gsap.timeline({
          onComplete: () => {
            waveActive = false;
            window.cancelAnimationFrame(waveRafId);
            pageLoader.classList.add("is-gone");
            resetToHero();
          }
        });

        tlExit
          // Fase 3: Confirmação (onda some, marca sólida, breve pausa estática)
          .to({}, { duration: 0.36 })
          // Fase 4.1: Marca central desaparece primeiro subindo levemente
          .to(loaderMark, {
            opacity: 0,
            y: -14,
            duration: 0.38,
            ease: "power2.out"
          })
          // Fase 4.2: Contador e status se apagam logo depois
          .to(
            loaderFooter,
            {
              opacity: 0,
              duration: 0.28,
              ease: "power2.out"
            },
            "-=0.12"
          )
          // Fase 4.3: Respiro com painel vazio antes da cortina
          .to({}, { duration: 0.18 })
          // Libera rolagem e abre a cortina curva para cima
          .add(() => {
            pageLoader.classList.add("is-open");
            document.documentElement.style.overflow = "";
            lenisInstance?.start();
            resetToHero();
          })
          // Fase 5: Cortina sobe revelando a Hero de baixo para cima
          .to(pageLoader, {
            yPercent: -120,
            duration: 0.95,
            ease: "power3.inOut"
          });
      };

      // Acompanha carregamento REAL de todos os recursos antes de concluir o loading:
      // 1) Documento + fontes, 2) Imagens (DOM + CSS), 3) Vídeo da Hero, 4) Músicas, 5) Modelo 3D GLB
      const withTimeout = (promise, ms) =>
        Promise.race([
          promise,
          new Promise((resolve) => window.setTimeout(resolve, ms))
        ]);

      const waitForWindowLoad = () =>
        new Promise((resolve) => {
          if (document.readyState === "complete") {
            resolve();
            return;
          }
          window.addEventListener("load", resolve, { once: true });
        });

      const waitForFonts = () =>
        document.fonts && document.fonts.ready
          ? withTimeout(document.fonts.ready.catch(() => {}), 5000)
          : Promise.resolve();

      const waitForImage = (img) =>
        withTimeout(
          new Promise((resolve) => {
            const done = () => {
              if (typeof img.decode === "function") {
                img.decode().catch(() => {}).finally(resolve);
              } else {
                resolve();
              }
            };
            if (img.complete && img.naturalWidth > 0) {
              done();
              return;
            }
            img.addEventListener("load", done, { once: true });
            img.addEventListener("error", resolve, { once: true });
          }),
          6000
        );

      const waitForCssImage = (url) => {
        const img = new Image();
        img.decoding = "async";
        img.src = url;
        return waitForImage(img);
      };

      const waitForMediaElement = (mediaEl, minReadyState = 3, timeoutMs = 8000) => {
        if (!mediaEl) return Promise.resolve();
        return withTimeout(
          new Promise((resolve) => {
            if (mediaEl.readyState >= minReadyState) {
              resolve();
              return;
            }
            const finish = () => {
              mediaEl.removeEventListener("canplaythrough", finish);
              mediaEl.removeEventListener("canplay", finish);
              mediaEl.removeEventListener("loadeddata", finish);
              mediaEl.removeEventListener("error", finish);
              resolve();
            };
            mediaEl.addEventListener("canplaythrough", finish, { once: true });
            mediaEl.addEventListener("canplay", finish, { once: true });
            if (minReadyState <= 2) {
              mediaEl.addEventListener("loadeddata", finish, { once: true });
            }
            mediaEl.addEventListener("error", finish, { once: true });
            if (mediaEl.readyState === 0) {
              try {
                mediaEl.load();
              } catch {}
            }
          }),
          timeoutMs
        );
      };

      const waitForTour3D = (onProgress) =>
        withTimeout(
          new Promise((resolve) => {
            if (window.__brisaTour3DReady || window.BrisaTour3D?.isLoaded?.()) {
              onProgress?.(1);
              resolve();
              return;
            }
            if (typeof window.__brisaTour3DProgress === "number") {
              onProgress?.(window.__brisaTour3DProgress);
            }
            const handleProgress = (e) => {
              if (e?.detail && typeof e.detail.progress === "number") {
                onProgress?.(e.detail.progress);
              }
            };
            const finish = () => {
              window.removeEventListener("brisa:tour3d-progress", handleProgress);
              window.removeEventListener("brisa:tour3d-ready", finish);
              onProgress?.(1);
              resolve();
            };
            window.addEventListener("brisa:tour3d-progress", handleProgress);
            window.addEventListener("brisa:tour3d-ready", finish, { once: true });
            if (window.BrisaTour3D?.whenReady) {
              window.BrisaTour3D.whenReady().then(finish);
            }
          }),
          14000
        );

      // Pesos proporcionais ao impacto real de carregamento
      const weights = {
        doc: 0.12,
        images: 0.18,
        video: 0.20,
        audio: 0.15,
        model3d: 0.35
      };
      const progressParts = {
        doc: 0,
        images: 0,
        video: 0,
        audio: 0,
        model3d: 0
      };

      const syncPct = () => {
        loaderPct.textContent = formatLoaderPct(loaderState.p * 100);
      };

      let targetRealProgress = 0;
      let progressTween = null;

      const updateRealProgress = () => {
        const total =
          progressParts.doc * weights.doc +
          progressParts.images * weights.images +
          progressParts.video * weights.video +
          progressParts.audio * weights.audio +
          progressParts.model3d * weights.model3d;
        // Mantém teto de 0.96 até todas as promises concluírem juntas
        targetRealProgress = Math.max(targetRealProgress, Math.min(0.96, total));
        if (loaderState.p < targetRealProgress) {
          progressTween?.kill();
          progressTween = gsap.to(loaderState, {
            p: targetRealProgress,
            duration: 0.42,
            ease: "power2.out",
            onUpdate: syncPct
          });
        }
      };

      const docTask = Promise.all([waitForWindowLoad(), waitForFonts()]).then(() => {
        progressParts.doc = 1;
        updateRealProgress();
      });

      const domImages = Array.from(document.querySelectorAll("img"));
      const cssImages = ["assets/background-de-madeira-de-mesa.jpeg"];
      const totalImages = domImages.length + cssImages.length;
      let loadedImages = 0;
      const markImageDone = () => {
        loadedImages++;
        progressParts.images = totalImages > 0 ? loadedImages / totalImages : 1;
        updateRealProgress();
      };
      const imagesTask = Promise.all([
        ...domImages.map((img) => waitForImage(img).then(markImageDone)),
        ...cssImages.map((url) => waitForCssImage(url).then(markImageDone))
      ]);

      const videoTask = waitForMediaElement(document.getElementById("hero-video"), 3, 9000).then(() => {
        progressParts.video = 1;
        updateRealProgress();
      });

      const audioEls = [
        document.getElementById("interior-audio"),
        document.getElementById("cafe-audio")
      ].filter(Boolean);
      let loadedAudios = 0;
      const audioTask = Promise.all(
        audioEls.map((el) =>
          waitForMediaElement(el, 3, 7000).then(() => {
            loadedAudios++;
            progressParts.audio = audioEls.length > 0 ? loadedAudios / audioEls.length : 1;
            updateRealProgress();
          })
        )
      );

      const model3DTask = waitForTour3D((ratio) => {
        progressParts.model3d = clamp(ratio, 0, 1);
        updateRealProgress();
      });

      // Tempo mínimo curto para a animação líquida ser apreciada mesmo com cache local
      const minShowcaseTime = new Promise((resolve) => window.setTimeout(resolve, 1100));

      waveRafId = window.requestAnimationFrame(updateWaveClip);

      // Só libera a página depois que TODOS os recursos reais terminarem de carregar
      Promise.all([docTask, imagesTask, videoTask, audioTask, model3DTask, minShowcaseTime]).then(() => {
        progressTween?.kill();
        gsap.to(loaderState, {
          p: 1,
          duration: 0.45,
          ease: "power3.out",
          onUpdate: syncPct,
          onComplete: startExitSequence
        });
      });
    } else {
      pageLoader.classList.add("is-gone");
    }
  }

  /* -------------------------------------------------------------------
     3. Referências de DOM e visibilidade por ScrollTrigger
     ------------------------------------------------------------------- */
  const siteHeader = document.getElementById("site-header");
  const heroSection = document.getElementById("hero");
  const heroVideo = document.getElementById("hero-video");
  const heroHint = document.getElementById("hero-scroll-hint");
  const heroContent = document.querySelector(".hero__content");

  const conceptSection = document.getElementById("conceito");
  const conceptTrack = document.getElementById("concept-track");
  const conceptSticky = document.getElementById("concept-sticky");
  const conceptOverlay = document.getElementById("concept-overlay");
  const conceptTextLayer = document.getElementById("concept-text-layer");
  const conceptKicker = document.getElementById("concept-kicker");
  const conceptAct1 = document.getElementById("concept-act-1");
  const conceptAct2 = document.getElementById("concept-act-2");
  const conceptDust = document.getElementById("concept-dust");
  const conceptCaption = document.getElementById("concept-caption");
  const fillLines = Array.from(document.querySelectorAll(".fill-line"));
  const inlineCapsules = Array.from(document.querySelectorAll(".inline-capsule__media"));
  const interiorStage = document.getElementById("interior-stage");
  const interiorUI = document.getElementById("interior-ui");
  const viewButtons = Array.from(document.querySelectorAll(".interior-ui__controls .chip-btn"));

  const cafesSection = document.getElementById("cafes");
  const directionsSection = document.getElementById("como-chegar");
  const directionsCurvePath = document.getElementById("directions-curve-path");
  const footerSection = document.getElementById("rodape");

  const visibility = {
    hero: true,
    concept: false,
    cafes: false
  };

  let videoReady = false;
  let targetVideoTime = 0;
  let currentVideoTime = 0;
  let interiorRevealed = prefersReducedMotion;
  let interiorInteractiveReady = prefersReducedMotion;
  let syncHeaderTheme = () => {};

  const onVideoReady = () => {
    videoReady = true;
    if (prefersReducedMotion && heroVideo.duration) {
      heroVideo.currentTime = heroVideo.duration * 0.85;
    } else {
      heroVideo.pause();
      heroVideo.currentTime = 0;
    }
  };

  if (heroVideo.readyState >= 1) {
    onVideoReady();
  } else {
    heroVideo.addEventListener("loadedmetadata", onVideoReady, { once: true });
  }

  /* -------------------------------------------------------------------
     4.0 Ocultação e reexibição reativa do header pela direção do scroll
     Modulação exclusiva de opacidade no contêiner, sem deslocamento.
     ------------------------------------------------------------------- */
  if (siteHeader) {
    let lastScrollY = Math.max(0, window.scrollY || document.documentElement.scrollTop || 0);
    let headerTicking = false;

    const navLinks = Array.from(
      document.querySelectorAll('.site-nav__list a[href^="#"], .mobile-menu__list a[href^="#"]')
    );
    let currentActiveNavId = null;

    const setActiveNav = (id) => {
      if (currentActiveNavId === id) return;
      currentActiveNavId = id;
      navLinks.forEach((link) => {
        const isActive = link.getAttribute("href") === id;
        link.classList.toggle("is-active", isActive);
        if (isActive) {
          link.setAttribute("aria-current", "true");
        } else {
          link.removeAttribute("aria-current");
        }
      });
    };

    const updateActiveNav = () => {
      if (navLinks.length === 0) return;
      const probeY = window.innerHeight * 0.45;
      const maxScroll = Math.max(
        0,
        document.documentElement.scrollHeight - window.innerHeight
      );
      const scrollY = Math.max(
        0,
        window.scrollY || document.documentElement.scrollTop || 0
      );

      // Se o usuário chegou ao fim da página, destaca "Contatos" mesmo que o rodapé seja mais curto
      if (footerSection && maxScroll > 0 && scrollY >= maxScroll - 8) {
        setActiveNav("#rodape");
        return;
      }

      if (footerSection && footerSection.getBoundingClientRect().top <= probeY) {
        setActiveNav("#rodape");
        return;
      }

      if (directionsSection && directionsSection.getBoundingClientRect().top <= probeY) {
        setActiveNav("");
        return;
      }

      if (cafesSection && cafesSection.getBoundingClientRect().top <= probeY) {
        setActiveNav("#cafes");
        return;
      }

      if (conceptSection) {
        const portalOpen = conceptSection.classList.contains("is-portal-open");
        const inConceptFlow = !isPortalMode() && conceptSection.getBoundingClientRect().top <= probeY;
        if (portalOpen || inConceptFlow) {
          setActiveNav("#conceito");
          return;
        }
      }

      setActiveNav("");
    };

    const updateHeaderTheme = () => {
      if (!directionsSection) return;
      const headerRect = siteHeader.getBoundingClientRect();
      const sampleY = Math.max(24, headerRect.top + headerRect.height * 0.5);
      const dirRect = directionsSection.getBoundingClientRect();
      const footerRect = footerSection ? footerSection.getBoundingClientRect() : null;
      const conceptRect = conceptSection ? conceptSection.getBoundingClientRect() : null;
      const cafesRect = cafesSection ? cafesSection.getBoundingClientRect() : null;

      const overDirections = dirRect.top <= sampleY && dirRect.bottom > sampleY;
      const overFooter = footerRect ? footerRect.top <= sampleY : false;
      const overConcept3D = Boolean(
        interiorInteractiveReady &&
        conceptRect &&
        conceptRect.top <= sampleY &&
        conceptRect.bottom > sampleY &&
        (!cafesRect || cafesRect.top > sampleY)
      );
      const useLightTheme = (overDirections && !overFooter) || overConcept3D;

      siteHeader.classList.toggle("on-light", useLightTheme);
      siteHeader.classList.toggle("on-dark", !useLightTheme);
      siteHeader.classList.toggle("on-3d", overConcept3D);
    };
    syncHeaderTheme = updateHeaderTheme;

    const updateHeaderVisibility = () => {
      headerTicking = false;
      const currentScrollY = Math.max(
        0,
        window.scrollY || document.documentElement.scrollTop || 0
      );

      updateHeaderTheme();
      updateActiveNav();

      if (currentScrollY <= 0) {
        siteHeader.classList.remove("is-hidden");
        lastScrollY = 0;
        return;
      }

      if (currentScrollY > lastScrollY) {
        siteHeader.classList.add("is-hidden");
      } else if (currentScrollY < lastScrollY) {
        siteHeader.classList.remove("is-hidden");
      }

      lastScrollY = currentScrollY;
    };

    const scheduleHeaderUpdate = () => {
      if (!headerTicking) {
        headerTicking = true;
        window.requestAnimationFrame(updateHeaderVisibility);
      }
    };

    updateHeaderTheme();
    updateActiveNav();
    if (lenisInstance) {
      lenisInstance.on("scroll", scheduleHeaderUpdate);
    }
    window.addEventListener("scroll", scheduleHeaderUpdate, { passive: true });
    window.addEventListener(
      "resize",
      () => {
        updateHeaderTheme();
        updateActiveNav();
      },
      { passive: true }
    );
  }

  /* -------------------------------------------------------------------
     4. Coreografia completa de rolagem com GSAP + ScrollTrigger
     ------------------------------------------------------------------- */
  const stickyOverlapSections = [cafesSection, directionsSection].filter(Boolean);

  const updateOverlapOffsets = () => {
    if (prefersReducedMotion || window.innerHeight <= 540) return;
    // Faz #conceito iniciar exatamente atrás do Hero para ser revelado pelo portal circular
    if (conceptSection && heroSection) {
      conceptSection.style.marginTop = `-${heroSection.offsetHeight}px`;
    }
    // Faz #cafes iniciar 100vh acima (sobre a cauda sticky de #conceito) para subir sobre o 3D fixo
    if (cafesSection) {
      cafesSection.style.marginTop = `-${window.innerHeight}px`;
    }
    stickyOverlapSections.forEach((sec) => {
      const topOffset = Math.min(0, window.innerHeight - sec.offsetHeight);
      sec.style.position = "sticky";
      sec.style.top = `${Math.round(topOffset)}px`;
    });
  };

  if (hasGsap) {
    // 4.1 Header discreto ao rolar (ScrollTrigger)
    ScrollTrigger.create({
      start: 40,
      end: "max",
      onEnter: () => siteHeader.classList.add("is-scrolled"),
      onLeaveBack: () => siteHeader.classList.remove("is-scrolled")
    });

    // 4.2 Visibilidade das seções com canvas/vídeo via ScrollTrigger (evita desenhar fora da tela)
    [
      { el: heroSection, key: "hero" },
      { el: conceptTrack, key: "concept" },
      { el: cafesSection, key: "cafes" }
    ].forEach(({ el, key }) => {
      if (!el) return;
      ScrollTrigger.create({
        trigger: el,
        start: "top bottom+=180",
        end: "bottom top-=180",
        onToggle: (self) => {
          visibility[key] = self.isActive;
        }
      });
    });

    const mm = gsap.matchMedia();

    mm.add("(prefers-reduced-motion: no-preference) and (min-height: 541px)", () => {
      // Recalcula offsets sticky e do portal antes de cada refresh do ScrollTrigger
      updateOverlapOffsets();
      ScrollTrigger.addEventListener("refreshInit", updateOverlapOffsets);

      // Estado inicial do portal e da leitura de O ambiente
      gsap.set(conceptSticky, {
        clipPath: "circle(0% at 50% 50%)",
        pointerEvents: "none"
      });
      gsap.set(conceptTextLayer, { opacity: 0, y: 14 });

      // Controle único e determinístico da camada de texto do conceito:
      // separa o fade-in automático da abertura do portal (portalReveal.v)
      // do fade-out sincronizado ao scroll para o 3D (conceptExit),
      // evitando conflitos de overwrite ou captura de estado intermediário ao pular seções.
      const portalReveal = { v: 0 };
      let conceptExit = 0;
      let heroFullyOpen = false;
      let portalRevealTween = null;

      const applyConceptTextState = () => {
        if (!conceptTextLayer) return;
        const opacity = portalReveal.v * (1 - conceptExit);
        const y = (1 - portalReveal.v) * 14 - conceptExit * 22;
        gsap.set(conceptTextLayer, { opacity, y });
      };

      const setPortalRevealTarget = (open, instant = false) => {
        if (heroFullyOpen === open && !instant) return;
        heroFullyOpen = open;
        portalRevealTween?.kill();
        if (instant) {
          portalReveal.v = open ? 1 : 0;
          applyConceptTextState();
          return;
        }
        portalRevealTween = gsap.to(portalReveal, {
          v: open ? 1 : 0,
          duration: open ? 0.48 : 0.2,
          ease: open ? "power2.out" : "power2.in",
          onUpdate: applyConceptTextState
        });
      };

      // 4.3 HERO + PORTAL CIRCULAR — Vídeo da fachada + saída do texto + expansão do portal
      const heroState = { door: 0 };
      const tlHero = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: {
          trigger: heroSection,
          start: "top top",
          end: "bottom bottom",
          scrub: 0.9,
          invalidateOnRefresh: true,
          onUpdate: (self) => {
            const p = self.progress;
            const fullyOpen = p >= 0.97;
            conceptSection?.classList.toggle("is-portal-open", fullyOpen);
            if (conceptSticky) {
              conceptSticky.style.pointerEvents = fullyOpen ? "auto" : "none";
            }

            // Assim que o portal cobre os 4 cantos, revela o texto automaticamente (sem exigir mais scroll)
            setPortalRevealTarget(fullyOpen);
          }
        }
      });

      tlHero
        .to(
          heroState,
          {
            door: 1,
            duration: 1,
            onUpdate: () => {
              if (videoReady && heroVideo.duration) {
                targetVideoTime = heroState.door * (heroVideo.duration - 0.05);
              }
            }
          },
          0
        )
        // Texto anterior sai completamente antes da entrada do próximo
        .to(heroHint, { opacity: 0, duration: 0.16 }, 0)
        .to(heroContent, { opacity: 0, y: 18, duration: 0.2 }, 0.08)
        // Portal circular expande exatamente até cobrir os 4 cantos (70.71% -> 75% de margem)
        .fromTo(
          conceptSticky,
          { clipPath: "circle(0% at 50% 50%)" },
          { clipPath: "circle(75% at 50% 50%)", duration: 0.64, ease: "power1.inOut" },
          0.36
        );

      // 4.4 O AMBIENTE — Aparição/Saída de Texto Esfumaçado (Ato 1 → Ato 2) + Text Fill + 3D Interno
      // Especificação: referencias/Documentacao_Tecnica_Animação de Aparição do Texto Esfumaçado.pdf
      const act1Rows = conceptAct1 ? Array.from(conceptAct1.querySelectorAll(".fill-row")) : [];
      const act2Rows = conceptAct2 ? Array.from(conceptAct2.querySelectorAll(".fill-row")) : [];

      const conceptSequence = [
        { type: "smokyIn", act: conceptAct1, rows: act1Rows },
        { type: "line", el: fillLines[0] },
        { type: "capsule", el: inlineCapsules[0] },
        { type: "line", el: fillLines[1] },
        { type: "line", el: fillLines[2] },
        { type: "capsule", el: inlineCapsules[1] },
        { type: "line", el: fillLines[3] },
        { type: "line", el: fillLines[4] },
        { type: "capsule", el: inlineCapsules[2] },
        { type: "line", el: fillLines[5] },
        { type: "smokyOut", act: conceptAct1, rows: act1Rows },
        { type: "smokyIn", act: conceptAct2, rows: act2Rows },
        { type: "line", el: fillLines[6] },
        { type: "line", el: fillLines[7] },
        { type: "line", el: fillLines[8] },
        { type: "smokyOut", act: conceptAct2, rows: act2Rows }
      ].filter((item) =>
        item.type === "smokyIn" || item.type === "smokyOut"
          ? Boolean(item.act && item.rows.length)
          : Boolean(item.el)
      );

      const tlConcept = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: {
          trigger: conceptTrack,
          // Inicia exatamente quando o portal circular conclui a abertura (sem faixa marrom parada)
          start: () => `top+=${getHeroRunway()} top`,
          // Reserva o último 100vh da faixa para #conceito ficar fixo enquanto #cafes sobe por cima
          end: () => `bottom-=${window.innerHeight * 2} top`,
          scrub: 1.35,
          invalidateOnRefresh: true,
          onUpdate: (self) => {
            const p = self.progress;
            // Se o usuário já avançou pela faixa de #conceito (ex.: salto pela navbar),
            // garante que o estado de abertura do portal esteja consolidado em 1.
            if (p >= 0.25 && portalReveal.v < 1) {
              setPortalRevealTarget(true, true);
            }
            // Ambos os atos já entram e saem via efeito esfumaçado; mantém a camada base ativa até o 3D
            conceptExit = clamp((p - 0.77) / 0.06, 0, 1);
            applyConceptTextState();

            interiorRevealed = p > 0.72;
            // Só libera e exibe a UI de interação depois que a máscara (0.76 -> 0.86) sumir totalmente
            const interactiveReady = p >= 0.87;
            const interactiveChanged = interactiveReady !== interiorInteractiveReady;
            interiorInteractiveReady = interactiveReady;
            interiorStage.setAttribute("data-interactive", String(interactiveReady));
            interiorUI.classList.toggle("is-visible", interactiveReady);
            interiorUI.setAttribute("aria-hidden", String(!interactiveReady));
            if (interactiveChanged) {
              syncHeaderTheme();
            }
            const cafesCoveringNow = cafesSection ? cafesSection.getBoundingClientRect().top <= window.innerHeight * 0.25 : false;
            if (window.BrisaTour3D) {
              if (interactiveReady && visibility.concept && !cafesCoveringNow) {
                window.BrisaTour3D.setActive(true);
              }
              window.BrisaTour3D.setUIReady?.(interactiveReady && visibility.concept && !cafesCoveringNow);
            }
          }
        }
      });

      // Pesos: linhas preenchem devagar; cápsulas abrem rápido; entrada/saída esfumaçadas mais suaves
      const getStepWeight = (item) => {
        if (item.type === "capsule") return 0.38;
        if (item.type === "smokyIn") return 1.28;
        if (item.type === "smokyOut") return 1.28;
        return 1;
      };
      const totalWeight = conceptSequence.reduce((sum, item) => sum + getStepWeight(item), 0);
      const fillWindow = 0.78;
      // Atualiza o ponto exato de chegada ao clicar em "O ambiente" (frame final da entrada do Ato 1)
      conceptAct1ReadyProgress = (1.28 / Math.max(1, totalWeight)) * fillWindow * 0.88;
      let cursor = 0;

      // Estado latente inicial: ambos os atos ocultos com desfoque suave, escala reduzida e abaixo do eixo
      if (conceptAct1) {
        gsap.set(conceptAct1, { scale: 0.92, y: 22, transformOrigin: "center center" });
      }
      if (act1Rows.length) {
        gsap.set(act1Rows, { opacity: 0, filter: "blur(14px)" });
      }
      if (conceptAct2) {
        gsap.set(conceptAct2, { scale: 0.92, y: 22, transformOrigin: "center center" });
      }
      if (act2Rows.length) {
        gsap.set(act2Rows, { opacity: 0, filter: "blur(14px)" });
      }

      // Luz quente de fundo acompanha suavemente a altura da leitura
      if (conceptOverlay) {
        tlConcept.fromTo(
          conceptOverlay,
          { "--glow-y": "30%" },
          { "--glow-y": "68%", duration: fillWindow, ease: "none" },
          0
        );
      }

      // Helpers de materialização/dissolução esfumaçada com defasagem entre linhas
      // immediateRender: false evita que tweens posteriores sobrescrevam o estado inicial (progress = 0)
      const addSmokyIn = (act, rows, startAt, dur) => {
        tlConcept.fromTo(
          act,
          { scale: 0.92, y: 22 },
          { scale: 1, y: 0, duration: dur, ease: "power1.inOut", immediateRender: false },
          startAt
        );
        const lineDur = dur * 0.74;
        const staggerSpan = rows.length > 1 ? dur - lineDur : 0;
        const staggerStep = rows.length > 1 ? staggerSpan / (rows.length - 1) : 0;
        rows.forEach((row, i) => {
          tlConcept.fromTo(
            row,
            { opacity: 0, filter: "blur(14px)" },
            { opacity: 1, filter: "blur(0px)", duration: lineDur, ease: "power1.inOut", immediateRender: false },
            startAt + i * staggerStep
          );
        });
      };

      const addSmokyOut = (act, rows, startAt, dur, extraFadeEl = null) => {
        tlConcept.fromTo(
          act,
          { scale: 1, y: 0 },
          { scale: 0.92, y: 22, duration: dur, ease: "power1.inOut", immediateRender: false },
          startAt
        );
        const lineDur = dur * 0.74;
        const staggerSpan = rows.length > 1 ? dur - lineDur : 0;
        const staggerStep = rows.length > 1 ? staggerSpan / (rows.length - 1) : 0;
        // Defasagem espelhada na saída: última linha dissolve antes da primeira
        rows
          .slice()
          .reverse()
          .forEach((row, i) => {
            tlConcept.fromTo(
              row,
              { opacity: 1, filter: "blur(0px)" },
              { opacity: 0, filter: "blur(14px)", duration: lineDur, ease: "power1.inOut", immediateRender: false },
              startAt + i * staggerStep
            );
          });
        // A tag "O AMBIENTE" acompanha a saída esfumaçada do segundo parágrafo
        if (extraFadeEl) {
          tlConcept.fromTo(
            extraFadeEl,
            { opacity: 1, filter: "blur(0px)", y: 0 },
            { opacity: 0, filter: "blur(10px)", y: 10, duration: dur * 0.85, ease: "power1.inOut", immediateRender: false },
            startAt + dur * 0.15
          );
        }
      };

      if (conceptKicker) {
        gsap.set(conceptKicker, { opacity: 1, filter: "blur(0px)", y: 0 });
      }

      conceptSequence.forEach((item) => {
        const dur = (getStepWeight(item) / Math.max(1, totalWeight)) * fillWindow;
        if (item.type === "smokyIn") {
          addSmokyIn(item.act, item.rows, cursor, dur);
        } else if (item.type === "smokyOut") {
          addSmokyOut(
            item.act,
            item.rows,
            cursor,
            dur,
            item.act === conceptAct2 ? conceptKicker : null
          );
        } else if (item.type === "line") {
          tlConcept.fromTo(
            item.el,
            { "--line-fill": "-18%" },
            { "--line-fill": "120%", duration: dur, immediateRender: false },
            cursor
          );
        } else if (item.type === "capsule") {
          tlConcept.fromTo(
            item.el,
            { "--cap-w": "0%", "--cap-o": 0, "--cap-p": 0 },
            { "--cap-w": "100%", "--cap-o": 1, "--cap-p": 1, duration: dur, immediateRender: false },
            cursor
          );
        }
        cursor += dur;
      });

      tlConcept
        .to(conceptCaption, { opacity: 0, duration: 0.45 }, 0)
        .to(conceptOverlay, { opacity: 0, duration: 0.1 }, 0.76)
        .to({}, { duration: 0.06 }, 0.86);

      // 4.5 ENTRADA ASCENDENTE SOBREPOSTA (Conceito -> Cafés -> Como chegar -> Rodapé)
      // Enquanto #cafes sobe por cima do 3D fixo de #conceito, o interior recua suavemente em profundidade
      if (cafesSection && interiorStage) {
        gsap.fromTo(
          interiorStage,
          { scale: 1, opacity: 1 },
          {
            scale: 0.96,
            opacity: 0.42,
            ease: "none",
            scrollTrigger: {
              trigger: cafesSection,
              start: "top bottom",
              end: "top top",
              scrub: true
            }
          }
        );
      }

      // Enquanto #como-chegar sobe por cima de #cafes, o conteúdo de Cafés recua suavemente em profundidade
      const coffeesInner = cafesSection?.querySelector(".coffees__inner");
      if (directionsSection && coffeesInner) {
        gsap.fromTo(
          coffeesInner,
          { scale: 1, opacity: 1 },
          {
            scale: 0.96,
            opacity: 0.42,
            transformOrigin: "center 65%",
            ease: "none",
            immediateRender: false,
            scrollTrigger: {
              trigger: directionsSection,
              start: "top bottom",
              end: "top top",
              scrub: true
            }
          }
        );
      }

      [
        { trigger: cafesSection, target: ".coffees__inner" },
        { trigger: directionsSection, target: ".directions__inner" },
        { trigger: footerSection, target: ".site-footer > .wrap" }
      ].forEach(({ trigger, target }) => {
        const el = trigger?.querySelector(target) || document.querySelector(target);
        if (!trigger || !el) return;
        gsap.fromTo(
          el,
          { y: 44 },
          {
            y: 0,
            ease: "none",
            scrollTrigger: {
              trigger,
              start: "top bottom",
              end: "top 45%",
              scrub: 0.5
            }
          }
        );
      });

      // 4.6 CURVATURA EXCLUSIVA DE FIM DE SEÇÃO (Como chegar -> Rodapé, 1:1 até linha reta)
      if (directionsSection && directionsCurvePath) {
        const curveState = { apexY: 0 };
        gsap.to(curveState, {
          apexY: 76,
          ease: "none",
          scrollTrigger: {
            trigger: directionsSection,
            start: "bottom bottom+=340",
            end: "bottom bottom",
            scrub: true
          },
          onUpdate: () => {
            directionsCurvePath.setAttribute(
              "d",
              `M0,76 Q720,${Math.round(curveState.apexY)} 1440,76 L1440,90 L0,90 Z`
            );
          }
        });
      }

      return () => {
        ScrollTrigger.removeEventListener("refreshInit", updateOverlapOffsets);
        if (conceptSection) {
          conceptSection.style.marginTop = "";
          conceptSection.classList.remove("is-portal-open");
        }
        if (conceptSticky) {
          conceptSticky.style.clipPath = "";
          conceptSticky.style.pointerEvents = "";
        }
        if (cafesSection) cafesSection.style.marginTop = "";
      };
    });

    mm.add("(prefers-reduced-motion: reduce), (max-height: 540px)", () => {
      interiorRevealed = true;
      interiorInteractiveReady = true;
      interiorStage.setAttribute("data-interactive", "true");
      interiorUI.classList.add("is-visible");
      interiorUI.setAttribute("aria-hidden", "false");
      conceptSection?.classList.add("is-portal-open");
      if (conceptSticky) {
        conceptSticky.style.clipPath = "none";
        conceptSticky.style.pointerEvents = "auto";
      }
      if (conceptTextLayer) {
        gsap.set(conceptTextLayer, { opacity: 1, y: 0 });
      }
      if (directionsCurvePath) {
        directionsCurvePath.setAttribute("d", "M0,76 Q720,76 1440,76 L1440,90 L0,90 Z");
      }
    });

    window.addEventListener("load", () => ScrollTrigger.refresh(), { once: true });
  } else if (prefersReducedMotion) {
    interiorRevealed = true;
    interiorInteractiveReady = true;
    interiorStage.setAttribute("data-interactive", "true");
    interiorUI.classList.add("is-visible");
    interiorUI.setAttribute("aria-hidden", "false");
    if (directionsCurvePath) {
      directionsCurvePath.setAttribute("d", "M0,76 Q720,76 1440,76 L1440,90 L0,90 Z");
    }
  }

  /* -------------------------------------------------------------------
     5. Utilitários de resolução de Canvas & delegação para Tour 3D WebGL
     ------------------------------------------------------------------- */
  const interiorCanvas = document.getElementById("interior-canvas");

  // Redimensiona canvases 2D apenas no carregamento e no resize (zero reflow por frame)
  const canvasSizeCache = new WeakMap();
  const syncCanvasResolution = (canvas, maxDpr = 1.5) => {
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const size = { w, h, dpr };
    canvasSizeCache.set(canvas, size);
    return size;
  };

  const resizeCanvasToDisplay = (canvas) => {
    return canvasSizeCache.get(canvas) || syncCanvasResolution(canvas);
  };

  // O controle de câmera, drag, presets e renderização WebGL é feito por tour3d.js (window.BrisaTour3D)
  const drawInteriorScene = () => {
    if (window.BrisaTour3D) {
      window.BrisaTour3D.setActive(true);
      window.BrisaTour3D.render();
    }
  };

  /* -------------------------------------------------------------------
     6. Cafés — Xícara interativa, colher para mexer e música opcional
     ------------------------------------------------------------------- */
  const coffeesData = {
    latte: {
      name: "Latte",
      price: "R$ 16,00",
      desc: "O mais acolhedor. Muito leite vaporizado, textura macia e sabor suave, que convida a demorar na mesa.",
      texture: "Macia e aveludada",
      moment: "Para demorar na mesa",
      liquid: "#b68660",
      foam: "#e6d3bd",
      swirl: "#8c5b3b",
      speckles: false,
      mochaSwirl: false
    },
    cappuccino: {
      name: "Cappuccino",
      price: "R$ 16,00",
      desc: "O clássico de quem quer parar um momento. Equilibrado, com espuma cremosa e cacau ou canela por cima.",
      texture: "Espuma cremosa",
      moment: "Pausa clássica do dia",
      liquid: "#9a6845",
      foam: "#e6d3bd",
      swirl: "#6e4228",
      speckles: true,
      mochaSwirl: false
    },
    "flat-white": {
      name: "Flat White",
      price: "R$ 17,00",
      desc: "Aveludado e cremoso, com o café presente sem ser agressivo. Dá o toque mais elegante e minimalista.",
      texture: "Fina e sedosa",
      moment: "Elegante e equilibrado",
      liquid: "#945f3e",
      foam: "#dac2a6",
      swirl: "#643a24",
      speckles: false,
      mochaSwirl: false
    },
    mocha: {
      name: "Mocha",
      price: "R$ 19,00",
      desc: "Doce e reconfortante, bom para dias frios ou chuvosos. Traz o lado mais aconchegante do cardápio.",
      texture: "Densa e aconchegante",
      moment: "Dias frios ou chuvosos",
      liquid: "#6f402a",
      foam: "#dac2a6",
      swirl: "#48251d",
      speckles: false,
      mochaSwirl: true
    }
  };

  let activeCoffeeKey = "latte";
  const coffeeOptions = Array.from(document.querySelectorAll(".coffee-option"));
  const coffeeDetail = document.getElementById("coffee-detail");
  const coffeeNameEl = document.getElementById("coffee-name");
  const coffeePriceEl = document.getElementById("coffee-price");
  const coffeeDescEl = document.getElementById("coffee-desc");
  const coffeeTextureEl = document.getElementById("coffee-texture");
  const coffeeMomentEl = document.getElementById("coffee-moment");

  const cupCanvas = document.getElementById("cup-canvas");
  const cCtx = cupCanvas.getContext("2d");
  const stirButton = document.getElementById("stir-button");
  const cupHint = document.getElementById("cup-hint");

  let spoonAngle = -0.55;
  let swirlAngle = 0;
  let stirVelocity = 0;
  let isDraggingSpoon = false;
  let lastSpoonDragAngle = 0;

  coffeeOptions.forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.coffee;
      if (!coffeesData[key] || key === activeCoffeeKey) return;
      activeCoffeeKey = key;
      coffeeOptions.forEach((b) => {
        const active = b === btn;
        b.classList.toggle("is-active", active);
        b.setAttribute("aria-selected", String(active));
      });

      const data = coffeesData[key];
      coffeeDetail.classList.add("is-switching");
      window.setTimeout(() => {
        coffeeNameEl.textContent = data.name;
        coffeePriceEl.textContent = data.price;
        coffeeDescEl.textContent = data.desc;
        coffeeTextureEl.textContent = data.texture;
        coffeeMomentEl.textContent = data.moment;
        coffeeDetail.classList.remove("is-switching");
      }, 220);

      stirVelocity = Math.max(stirVelocity, 0.045);
    });
  });

  const getPointerAngle = (event) => {
    const rect = cupCanvas.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.52;
    return Math.atan2(event.clientY - cy, event.clientX - cx);
  };

  cupCanvas.addEventListener("pointerdown", (e) => {
    isDraggingSpoon = true;
    lastSpoonDragAngle = getPointerAngle(e);
    cupCanvas.setPointerCapture?.(e.pointerId);
    cupHint.textContent = "Continue girando devagar para misturar o creme…";
  });

  cupCanvas.addEventListener("pointermove", (e) => {
    if (!isDraggingSpoon) return;
    const angle = getPointerAngle(e);
    let delta = angle - lastSpoonDragAngle;
    if (delta > Math.PI) delta -= Math.PI * 2;
    if (delta < -Math.PI) delta += Math.PI * 2;
    lastSpoonDragAngle = angle;

    spoonAngle = angle;
    swirlAngle += delta * 1.15;
    stirVelocity = clamp(stirVelocity + Math.abs(delta) * 0.35, 0, 0.14);
  });

  const endSpoonDrag = () => {
    isDraggingSpoon = false;
  };
  cupCanvas.addEventListener("pointerup", endSpoonDrag);
  cupCanvas.addEventListener("pointercancel", endSpoonDrag);

  stirButton.addEventListener("click", () => {
    stirVelocity = 0.09;
    cupHint.textContent = "Mexendo devagar — sinta o aroma.";
  });

  const drawCupScene = (timeSec) => {
    const { w, h } = resizeCanvasToDisplay(cupCanvas);
    const data = coffeesData[activeCoffeeKey];
    const cx = w * 0.5;
    const cy = h * 0.52;
    const scale = Math.min(w / 640, h / 560);

    cCtx.clearRect(0, 0, w, h);

    // Sombra suave do pires
    cCtx.fillStyle = "rgba(34, 17, 13, 0.34)";
    cCtx.beginPath();
    cCtx.ellipse(cx + 12 * scale, cy + 20 * scale, 215 * scale, 198 * scale, 0, 0, Math.PI * 2);
    cCtx.fill();

    // Pires
    const saucerGrad = cCtx.createRadialGradient(cx - 50 * scale, cy - 60 * scale, 30 * scale, cx, cy, 212 * scale);
    saucerGrad.addColorStop(0, "#e6d3bd");
    saucerGrad.addColorStop(0.75, "#dac2a6");
    saucerGrad.addColorStop(1, "#b58963");
    cCtx.fillStyle = saucerGrad;
    cCtx.beginPath();
    cCtx.arc(cx, cy, 206 * scale, 0, Math.PI * 2);
    cCtx.fill();

    cCtx.strokeStyle = "rgba(101, 56, 46, 0.18)";
    cCtx.lineWidth = 2 * scale;
    cCtx.beginPath();
    cCtx.arc(cx, cy, 182 * scale, 0, Math.PI * 2);
    cCtx.stroke();

    // Alça da xícara
    cCtx.save();
    cCtx.translate(cx + 132 * scale, cy - 8 * scale);
    cCtx.fillStyle = "#e6d3bd";
    cCtx.beginPath();
    cCtx.roundRect(0, -24 * scale, 48 * scale, 48 * scale, 22 * scale);
    cCtx.fill();
    cCtx.fillStyle = "#cbb090";
    cCtx.beginPath();
    cCtx.roundRect(10 * scale, -12 * scale, 24 * scale, 24 * scale, 12 * scale);
    cCtx.fill();
    cCtx.restore();

    // Borda externa da xícara
    const cupGrad = cCtx.createRadialGradient(cx - 35 * scale, cy - 40 * scale, 18 * scale, cx, cy, 152 * scale);
    cupGrad.addColorStop(0, "#efe2cf");
    cupGrad.addColorStop(0.85, "#dac2a6");
    cupGrad.addColorStop(1, "#b58963");
    cCtx.fillStyle = cupGrad;
    cCtx.beginPath();
    cCtx.arc(cx, cy, 148 * scale, 0, Math.PI * 2);
    cCtx.fill();

    // Interior líquido
    cCtx.save();
    cCtx.beginPath();
    cCtx.arc(cx, cy, 124 * scale, 0, Math.PI * 2);
    cCtx.clip();

    const liqGrad = cCtx.createRadialGradient(cx - 24 * scale, cy - 28 * scale, 10 * scale, cx, cy, 130 * scale);
    liqGrad.addColorStop(0, data.liquid);
    liqGrad.addColorStop(1, data.swirl);
    cCtx.fillStyle = liqGrad;
    cCtx.fillRect(cx - 130 * scale, cy - 130 * scale, 260 * scale, 260 * scale);

    cCtx.save();
    cCtx.translate(cx, cy);
    cCtx.rotate(swirlAngle);

    for (let r = 24; r <= 96; r += 22) {
      cCtx.strokeStyle = data.mochaSwirl
        ? "rgba(230, 211, 189, 0.28)"
        : "rgba(236, 220, 157, 0.34)";
      cCtx.lineWidth = (r === 46 ? 12 : 6) * scale;
      cCtx.lineCap = "round";
      cCtx.beginPath();
      cCtx.arc(0, 0, r * scale, r * 0.2, r * 0.2 + Math.PI * (1.05 + Math.min(stirVelocity * 4, 0.55)));
      cCtx.stroke();
    }

    cCtx.fillStyle = data.foam;
    cCtx.globalAlpha = 0.86;
    cCtx.beginPath();
    cCtx.ellipse(0, -10 * scale, 34 * scale, 28 * scale, 0, 0, Math.PI * 2);
    cCtx.fill();
    cCtx.beginPath();
    cCtx.moveTo(-26 * scale, 4 * scale);
    cCtx.quadraticCurveTo(0, 52 * scale, 26 * scale, 4 * scale);
    cCtx.closePath();
    cCtx.fill();
    cCtx.globalAlpha = 1;

    if (data.mochaSwirl) {
      cCtx.strokeStyle = "#361e18";
      cCtx.lineWidth = 4 * scale;
      cCtx.beginPath();
      for (let t = 0; t < 3.6; t += 0.1) {
        const rad = t * 18 * scale;
        const sx = Math.cos(t * 2.2) * rad;
        const sy = Math.sin(t * 2.2) * rad;
        if (t === 0) cCtx.moveTo(sx, sy);
        else cCtx.lineTo(sx, sy);
      }
      cCtx.stroke();
    }

    if (data.speckles) {
      cCtx.fillStyle = "rgba(86, 46, 28, 0.55)";
      for (let i = 0; i < 42; i++) {
        const ang = i * 2.399;
        const dist = (10 + (i % 7) * 14) * scale;
        cCtx.beginPath();
        cCtx.arc(Math.cos(ang) * dist, Math.sin(ang) * dist, (1.4 + (i % 3) * 0.7) * scale, 0, Math.PI * 2);
        cCtx.fill();
      }
    }

    cCtx.restore();

    const sheen = cCtx.createRadialGradient(cx - 48 * scale, cy - 52 * scale, 4, cx - 48 * scale, cy - 52 * scale, 70 * scale);
    sheen.addColorStop(0, "rgba(236, 220, 157, 0.24)");
    sheen.addColorStop(1, "rgba(236, 220, 157, 0)");
    cCtx.fillStyle = sheen;
    cCtx.fillRect(cx - 130 * scale, cy - 130 * scale, 260 * scale, 260 * scale);

    cCtx.restore();

    // Colher
    cCtx.save();
    cCtx.translate(cx, cy);
    cCtx.rotate(spoonAngle);
    const orbit = 58 * scale;
    cCtx.strokeStyle = "#b58963";
    cCtx.lineWidth = 10 * scale;
    cCtx.lineCap = "round";
    cCtx.beginPath();
    cCtx.moveTo(orbit, 0);
    cCtx.lineTo(orbit + 150 * scale, 0);
    cCtx.stroke();

    cCtx.strokeStyle = "#dac2a6";
    cCtx.lineWidth = 4 * scale;
    cCtx.beginPath();
    cCtx.moveTo(orbit + 8 * scale, -2 * scale);
    cCtx.lineTo(orbit + 146 * scale, -2 * scale);
    cCtx.stroke();

    cCtx.fillStyle = "#cbb090";
    cCtx.beginPath();
    cCtx.ellipse(orbit - 8 * scale, 0, 22 * scale, 14 * scale, 0, 0, Math.PI * 2);
    cCtx.fill();
    cCtx.restore();

    // Vapor suave
    if (!prefersReducedMotion) {
      cCtx.strokeStyle = "rgba(236, 220, 157, 0.34)";
      cCtx.lineWidth = 4 * scale;
      cCtx.lineCap = "round";
      for (let s = -1; s <= 1; s++) {
        const phase = timeSec * 0.85 + s * 1.3;
        const baseX = cx + s * 34 * scale;
        const baseY = cy - 40 * scale;
        const drift = Math.sin(phase) * 14 * scale;
        cCtx.beginPath();
        cCtx.moveTo(baseX, baseY);
        cCtx.bezierCurveTo(
          baseX + drift,
          baseY - 40 * scale,
          baseX - drift,
          baseY - 82 * scale,
          baseX + drift * 0.5,
          baseY - 122 * scale
        );
        cCtx.stroke();
      }
    }
  };

  /* --- Música oficial da seção Cafés (assets/musica-para-um-cafe.mp3, opcional) --- */
  const cafeAudio = document.getElementById("cafe-audio");
  const audioToggle = document.getElementById("audio-toggle");
  const audioVolumeWrap = document.getElementById("audio-volume-wrap");
  const audioVolume = document.getElementById("audio-volume");
  const audioLabel = audioToggle.querySelector(".audio-toggle__label");

  let audioPlaying = false;
  let audioFadeTimer = null;

  const getTargetVolume = () => clamp(Number(audioVolume.value) / 100, 0, 1);

  const clearAudioFade = () => {
    if (audioFadeTimer) {
      window.clearInterval(audioFadeTimer);
      audioFadeTimer = null;
    }
  };

  const fadeAudioTo = (target, durationMs, onComplete) => {
    clearAudioFade();
    const startVol = cafeAudio.volume;
    const steps = Math.max(1, Math.round(durationMs / 40));
    let step = 0;

    audioFadeTimer = window.setInterval(() => {
      step++;
      const t = clamp(step / steps, 0, 1);
      cafeAudio.volume = clamp(lerp(startVol, target, t), 0, 1);
      if (t >= 1) {
        clearAudioFade();
        onComplete?.();
      }
    }, 40);
  };

  const setAudioUI = (playing) => {
    audioPlaying = playing;
    audioToggle.setAttribute("aria-pressed", String(playing));
    audioToggle.setAttribute(
      "aria-label",
      playing ? "Pausar música ambiente" : "Ativar música ambiente suave"
    );
    audioLabel.textContent = playing ? "Pausar música" : "Ouvir música ambiente";
    audioVolumeWrap.hidden = !playing;
  };

  const stopAudio = () => {
    setAudioUI(false);
    fadeAudioTo(0, 500, () => {
      cafeAudio.pause();
    });
  };

  const startAudio = async () => {
    try {
      window.BrisaTour3D?.stopAmbientAudio?.();
      clearAudioFade();
      cafeAudio.volume = 0;
      await cafeAudio.play();
      setAudioUI(true);
      fadeAudioTo(getTargetVolume(), 900);
    } catch {
      setAudioUI(false);
      audioLabel.textContent = "Toque novamente para ouvir";
    }
  };

  window.BrisaCafeAudio = {
    stop: () => {
      if (audioPlaying) stopAudio();
    }
  };

  audioToggle.addEventListener("click", () => {
    if (audioPlaying) stopAudio();
    else startAudio();
  });

  audioVolume.addEventListener("input", () => {
    if (!audioPlaying) return;
    clearAudioFade();
    cafeAudio.volume = getTargetVolume();
  });

  cafeAudio.addEventListener("ended", () => {
    if (!cafeAudio.loop) setAudioUI(false);
  });

  /* -------------------------------------------------------------------
     7. Como chegar — Mapa editorial aberto fictício (sem API)
     ------------------------------------------------------------------- */
  const mapSvg = document.getElementById("fictional-map");
  const zoomInBtn = document.getElementById("map-zoom-in");
  const zoomOutBtn = document.getElementById("map-zoom-out");
  const resetBtn = document.getElementById("map-reset");
  const mapPointTitle = document.getElementById("map-point-title");
  const mapPointDesc = document.getElementById("map-point-desc");
  const mapPointTime = document.getElementById("map-point-time");
  const routeButtons = Array.from(document.querySelectorAll(".route-buttons .map-chip"));
  const mapPins = Array.from(document.querySelectorAll(".map-pin"));
  const mapRoutes = Array.from(document.querySelectorAll(".map-route"));

  const routeCopy = {
    praca: {
      title: "Da Praça Serena até a Brisa Café",
      desc: "Caminhada ilustrativa de cerca de 4 minutos saindo da praça pela Alameda das Sombras. Clique em outro ponto no mapa ou acima para comparar.",
      time: "~4 min a pé"
    },
    onibus: {
      title: "Do Ponto de ônibus até a Brisa Café",
      desc: "Trajeto fictício de cerca de 3 minutos em linha reta e uma curva suave até a entrada da cafeteria.",
      time: "~3 min a pé"
    },
    estacao: {
      title: "Da Estação Central até a Brisa Café",
      desc: "Caminhada calma de cerca de 7 minutos seguindo pela Rua da Brisa até chegar ao nosso espaço.",
      time: "~7 min a pé"
    },
    brisa: {
      title: "Brisa Café — seu refúgio",
      desc: "Rua das Brisas, 128 · Jardim Sereno, Vila Serena – PA. Atendimento exclusivamente presencial, sem pressa.",
      time: "Destino"
    }
  };

  let mapZoom = 1;
  const applyMapZoom = () => {
    mapSvg.style.transform = `scale(${mapZoom.toFixed(2)})`;
  };

  const syncMapViewBox = () => {
    if (!mapSvg) return;
    if (window.innerWidth <= 980) {
      mapSvg.setAttribute("viewBox", "415 65 395 400");
      mapSvg.setAttribute("preserveAspectRatio", "xMidYMid meet");
    } else {
      mapSvg.setAttribute("viewBox", "0 0 900 540");
      mapSvg.setAttribute("preserveAspectRatio", "xMidYMid slice");
    }
  };
  syncMapViewBox();
  window.addEventListener("resize", syncMapViewBox, { passive: true });

  zoomInBtn.addEventListener("click", () => {
    mapZoom = clamp(mapZoom + 0.18, 1, 1.72);
    applyMapZoom();
  });

  zoomOutBtn.addEventListener("click", () => {
    mapZoom = clamp(mapZoom - 0.18, 1, 1.72);
    applyMapZoom();
  });

  resetBtn.addEventListener("click", () => {
    mapZoom = 1;
    applyMapZoom();
  });

  const selectRoute = (key) => {
    const info = routeCopy[key];
    if (!info) return;
    mapPointTitle.textContent = info.title;
    mapPointDesc.textContent = info.desc;
    if (mapPointTime) mapPointTime.textContent = info.time;

    routeButtons.forEach((b) => b.classList.toggle("is-active", b.dataset.route === key));
    mapRoutes.forEach((r) => r.classList.toggle("is-active", r.id === `route-${key}`));
  };

  routeButtons.forEach((btn) => {
    btn.addEventListener("click", () => selectRoute(btn.dataset.route));
  });

  mapPins.forEach((pin) => {
    pin.addEventListener("click", () => selectRoute(pin.dataset.point));
    pin.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        selectRoute(pin.dataset.point);
      }
    });
  });

  /* -------------------------------------------------------------------
     8. Renderização sob demanda dos canvases e vídeo (no ticker do GSAP)
     ------------------------------------------------------------------- */
  const syncAllCanvasSizes = () => {
    // O tamanho do #interior-canvas agora é gerenciado pelo WebGLRenderer em tour3d.js
    syncCanvasResolution(cupCanvas, 1.75);
  };
  syncAllCanvasSizes();
  window.addEventListener("resize", syncAllCanvasSizes, { passive: true });

  const renderFrame = (timeSec) => {
    // Interpolação suave do vídeo do hero (apenas quando visível)
    if (!prefersReducedMotion && videoReady && heroVideo.duration && visibility.hero) {
      const diff = targetVideoTime - currentVideoTime;
      if (Math.abs(diff) > 0.01) {
        currentVideoTime = lerp(currentVideoTime, targetVideoTime, 0.085);
        if (!heroVideo.seeking && Math.abs(heroVideo.currentTime - currentVideoTime) > 0.018) {
          heroVideo.currentTime = currentVideoTime;
        }
      }
    }

    // Poeira dourada à luz da tarde (Canvas 2D leve, apenas quando #conceito está visível)
    if (conceptDust && !prefersReducedMotion && visibility.concept && !interiorRevealed) {
      drawConceptDust(timeSec);
    }

    // Ambiente 3D: só renderiza enquanto o 3D está visível; áudio inicia assim que a UI ficar disponível
    const cafesCovering = cafesSection ? cafesSection.getBoundingClientRect().top <= window.innerHeight * 0.25 : false;
    const tourVisible = visibility.concept && interiorRevealed && !cafesCovering;
    const tourUIReady = visibility.concept && interiorInteractiveReady && !cafesCovering;
    if (tourVisible) {
      drawInteriorScene(timeSec);
    } else if (window.BrisaTour3D) {
      window.BrisaTour3D.setActive(false);
    }
    if (window.BrisaTour3D?.setUIReady) {
      window.BrisaTour3D.setUIReady(tourUIReady);
    }

    // Xícara: só renderiza quando a seção Cafés está visível
    if (visibility.cafes) {
      if (!isDraggingSpoon && stirVelocity > 0.0006) {
        spoonAngle += stirVelocity;
        swirlAngle += stirVelocity * 0.85;
        stirVelocity *= 0.965;
      }
      drawCupScene(timeSec);
    }
  };

  // Poeira dourada sutil à luz da tarde sobre o fundo de "O ambiente"
  const dustCtx = conceptDust ? conceptDust.getContext("2d") : null;
  let dustWidth = 0;
  let dustHeight = 0;
  const ambientDustMotes = Array.from({ length: 18 }, (_, i) => ({
    x: (i * 0.6180339887) % 1,
    y: (i * 0.3819660113 + 0.13) % 1,
    r: 0.9 + (i % 4) * 0.48,
    alpha: 0.08 + (i % 5) * 0.04,
    driftX: 0.004 + (i % 3) * 0.0022,
    driftY: 0.007 + (i % 4) * 0.0028,
    phase: i * 1.37
  }));

  const resizeConceptDust = () => {
    if (!conceptDust || !dustCtx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    dustWidth = conceptDust.clientWidth || window.innerWidth;
    dustHeight = conceptDust.clientHeight || window.innerHeight;
    conceptDust.width = Math.round(dustWidth * dpr);
    conceptDust.height = Math.round(dustHeight * dpr);
    dustCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  if (conceptDust && !prefersReducedMotion) {
    resizeConceptDust();
    window.addEventListener("resize", resizeConceptDust, { passive: true });
  }

  let lastDustTime = 0;
  const drawConceptDust = (timeSec) => {
    if (!dustCtx || !dustWidth || !dustHeight) return;
    const dt = lastDustTime ? Math.min(0.05, timeSec - lastDustTime) : 0.016;
    lastDustTime = timeSec;
    const scrollBoost = lenisInstance ? clamp(Math.abs(lenisInstance.velocity || 0) * 0.06, 0, 2.2) : 0;

    dustCtx.clearRect(0, 0, dustWidth, dustHeight);

    ambientDustMotes.forEach((m) => {
      m.x = (m.x + m.driftX * dt * (1 + scrollBoost * 0.35) + 1) % 1;
      m.y = (m.y - m.driftY * dt * (1 + scrollBoost * 0.65) + 1) % 1;
      const sway = Math.sin(timeSec * 0.45 + m.phase) * 14;
      const twinkle = 0.72 + Math.sin(timeSec * 0.7 + m.phase * 1.3) * 0.28;

      const px = m.x * dustWidth + sway;
      const py = m.y * dustHeight;

      dustCtx.beginPath();
      dustCtx.arc(px, py, m.r, 0, Math.PI * 2);
      dustCtx.fillStyle = `rgba(246, 233, 184, ${(m.alpha * twinkle).toFixed(3)})`;
      dustCtx.fill();
    });
  };

  if (hasGsap) {
    gsap.ticker.add((time) => renderFrame(time));
  } else {
    const rafOnly = (nowMs) => {
      renderFrame(nowMs * 0.001);
      window.requestAnimationFrame(rafOnly);
    };
    window.requestAnimationFrame(rafOnly);
  }
})();
