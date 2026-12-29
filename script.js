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

      // Acompanha carregamento real dos recursos com fallback seguro
      const resourcesReady = new Promise((resolve) => {
        if (document.readyState === "complete") {
          resolve();
          return;
        }
        const finish = () => {
          window.clearTimeout(fallbackTimer);
          resolve();
        };
        const fallbackTimer = window.setTimeout(finish, 2200);
        window.addEventListener("load", finish, { once: true });
      });

      const syncPct = () => {
        loaderPct.textContent = formatLoaderPct(loaderState.p * 100);
      };

      waveRafId = window.requestAnimationFrame(updateWaveClip);

      // Fase 2: Progresso não linear com pausas, saltos secos e subidas fluidas
      const tlProgress = gsap.timeline({
        onUpdate: syncPct
      });

      tlProgress
        .to(loaderState, { p: 0.17, duration: 0.34, ease: "power3.out" })
        .to({}, { duration: 0.28 })
        .to(loaderState, { p: 0.44, duration: 0.26, ease: "power4.out" })
        .to({}, { duration: 0.24 })
        .to(loaderState, { p: 0.76, duration: 0.42, ease: "power2.inOut" })
        .add(() => {
          resourcesReady.then(() => {
            gsap.to(loaderState, {
              p: 1,
              duration: 0.34,
              ease: "power3.out",
              onUpdate: syncPct,
              onComplete: startExitSequence
            });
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

      const overDirections = dirRect.top <= sampleY && dirRect.bottom > sampleY;
      const overFooter = footerRect ? footerRect.top <= sampleY : false;
      const useLightTheme = overDirections && !overFooter;

      siteHeader.classList.toggle("on-light", useLightTheme);
      siteHeader.classList.toggle("on-dark", !useLightTheme);
    };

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
            interiorStage.setAttribute("data-interactive", String(interactiveReady));
            interiorUI.classList.toggle("is-visible", interactiveReady);
            interiorUI.setAttribute("aria-hidden", String(!interactiveReady));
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
    interiorStage.setAttribute("data-interactive", "true");
    interiorUI.classList.add("is-visible");
    interiorUI.setAttribute("aria-hidden", "false");
    if (directionsCurvePath) {
      directionsCurvePath.setAttribute("d", "M0,76 Q720,76 1440,76 L1440,90 L0,90 Z");
    }
  }

  /* -------------------------------------------------------------------
     5. Renderizador 3D estilizado do interior (Canvas 2D com perspectiva)
     ------------------------------------------------------------------- */
  const interiorCanvas = document.getElementById("interior-canvas");
  const iCtx = interiorCanvas.getContext("2d");

  const viewPresets = {
    geral: { yaw: 0, pitch: 0.04, zoom: 1.0 },
    poltronas: { yaw: -0.32, pitch: 0.09, zoom: 1.14 },
    balcao: { yaw: 0.34, pitch: 0.03, zoom: 1.12 },
    janela: { yaw: -0.18, pitch: -0.02, zoom: 1.08 }
  };

  let targetYaw = 0;
  let targetPitch = 0.04;
  let targetZoom = 1.0;
  let curYaw = 0;
  let curPitch = 0.04;
  let curZoom = 1.0;
  let isDraggingRoom = false;
  let lastPointerX = 0;
  let lastPointerY = 0;

  const dustMotes = Array.from({ length: 28 }, (_, i) => ({
    x: (Math.sin(i * 17.3) * 0.5 + 0.5),
    y: (Math.cos(i * 9.7) * 0.5 + 0.5),
    r: 1 + (i % 3) * 0.7,
    speed: 0.008 + (i % 5) * 0.0025,
    phase: i * 1.1
  }));

  // Redimensiona canvases apenas no carregamento e no resize (zero reflow por frame)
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

  const drawInteriorScene = (timeSec) => {
    const { w, h } = resizeCanvasToDisplay(interiorCanvas);
    iCtx.save();
    iCtx.clearRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.52;
    const panX = curYaw * w * 0.24;
    const panY = curPitch * h * 0.16;

    iCtx.translate(cx, cy);
    iCtx.scale(curZoom, curZoom);
    iCtx.translate(-cx, -cy);

    // Parede de fundo
    const wallGrad = iCtx.createLinearGradient(0, 0, 0, h * 0.72);
    wallGrad.addColorStop(0, "#48251d");
    wallGrad.addColorStop(0.45, "#744337");
    wallGrad.addColorStop(1, "#9a6b52");
    iCtx.fillStyle = wallGrad;
    iCtx.fillRect(0, 0, w, h * 0.72);

    // Teto quente
    const ceilGrad = iCtx.createLinearGradient(0, 0, 0, h * 0.24);
    ceilGrad.addColorStop(0, "#2f1914");
    ceilGrad.addColorStop(1, "#48251d");
    iCtx.fillStyle = ceilGrad;
    iCtx.beginPath();
    iCtx.moveTo(0, 0);
    iCtx.lineTo(w, 0);
    iCtx.lineTo(w, h * 0.22 + panY * 0.25);
    iCtx.lineTo(0, h * 0.22 + panY * 0.25);
    iCtx.closePath();
    iCtx.fill();

    // Piso de madeira com perspectiva
    const floorY = h * 0.64 + panY * 0.3;
    const floorGrad = iCtx.createLinearGradient(0, floorY, 0, h);
    floorGrad.addColorStop(0, "#5a3528");
    floorGrad.addColorStop(0.5, "#49291e");
    floorGrad.addColorStop(1, "#361e18");
    iCtx.fillStyle = floorGrad;
    iCtx.fillRect(0, floorY, w, h - floorY);

    iCtx.strokeStyle = "rgba(236, 220, 157, 0.06)";
    iCtx.lineWidth = 1.2;
    for (let i = -8; i <= 8; i++) {
      const topX = cx + i * w * 0.045 + panX * 0.35;
      const botX = cx + i * w * 0.14 + panX * 0.9;
      iCtx.beginPath();
      iCtx.moveTo(topX, floorY);
      iCtx.lineTo(botX, h);
      iCtx.stroke();
    }

    // Janela à esquerda com luz dourada
    const winX = w * 0.13 + panX * 0.45;
    const winY = h * 0.21 + panY * 0.3;
    const winW = w * 0.2;
    const winH = h * 0.36;

    const sunGlow = iCtx.createLinearGradient(winX, winY, winX + winW * 1.6, floorY + h * 0.28);
    sunGlow.addColorStop(0, "rgba(236, 220, 157, 0.26)");
    sunGlow.addColorStop(0.6, "rgba(218, 194, 166, 0.08)");
    sunGlow.addColorStop(1, "rgba(218, 194, 166, 0)");
    iCtx.fillStyle = sunGlow;
    iCtx.beginPath();
    iCtx.moveTo(winX, winY);
    iCtx.lineTo(winX + winW, winY);
    iCtx.lineTo(winX + winW * 2.2, h * 0.95);
    iCtx.lineTo(winX - winW * 0.15, h * 0.95);
    iCtx.closePath();
    iCtx.fill();

    const skyGrad = iCtx.createLinearGradient(winX, winY, winX, winY + winH);
    skyGrad.addColorStop(0, "#ecdc9d");
    skyGrad.addColorStop(1, "#b58963");
    iCtx.fillStyle = skyGrad;
    iCtx.beginPath();
    iCtx.roundRect(winX, winY, winW, winH, [winW * 0.45, winW * 0.45, 6, 6]);
    iCtx.fill();

    iCtx.strokeStyle = "#48251d";
    iCtx.lineWidth = Math.max(4, w * 0.005);
    iCtx.stroke();

    iCtx.beginPath();
    iCtx.moveTo(winX + winW * 0.5, winY);
    iCtx.lineTo(winX + winW * 0.5, winY + winH);
    iCtx.moveTo(winX, winY + winH * 0.55);
    iCtx.lineTo(winX + winW, winY + winH * 0.55);
    iCtx.stroke();

    // Balcão de madeira à direita
    const barX = w * 0.61 + panX * 0.5;
    const barY = floorY - h * 0.14;
    const barW = w * 0.28;
    const barH = h * 0.22;

    iCtx.fillStyle = "#5c3628";
    iCtx.fillRect(barX, barY - h * 0.16, barW, h * 0.014);
    iCtx.fillRect(barX, barY - h * 0.08, barW, h * 0.014);

    for (let j = 0; j < 6; j++) {
      const px = barX + barW * (0.1 + j * 0.14);
      const ph = h * (0.042 + (j % 3) * 0.01);
      iCtx.fillStyle = j % 2 === 0 ? "#dac2a6" : "#b58963";
      iCtx.beginPath();
      iCtx.roundRect(px, barY - h * 0.16 - ph, barW * 0.07, ph, 5);
      iCtx.fill();
    }

    const counterGrad = iCtx.createLinearGradient(barX, barY, barX, barY + barH);
    counterGrad.addColorStop(0, "#8d5e43");
    counterGrad.addColorStop(1, "#543022");
    iCtx.fillStyle = counterGrad;
    iCtx.beginPath();
    iCtx.roundRect(barX, barY, barW, barH, [8, 8, 0, 0]);
    iCtx.fill();

    iCtx.fillStyle = "#e6d3bd";
    iCtx.fillRect(barX - 6, barY - 6, barW + 12, 10);

    // Quadro sutil na parede central
    const frameX = w * 0.42 + panX * 0.4;
    const frameY = h * 0.28 + panY * 0.25;
    const frameW = w * 0.13;
    const frameH = h * 0.2;
    iCtx.fillStyle = "#48251d";
    iCtx.fillRect(frameX - 8, frameY - 8, frameW + 16, frameH + 16);
    iCtx.fillStyle = "#e6d3bd";
    iCtx.fillRect(frameX, frameY, frameW, frameH);
    iCtx.strokeStyle = "#65382e";
    iCtx.lineWidth = Math.max(2, w * 0.0028);
    iCtx.beginPath();
    iCtx.arc(frameX + frameW * 0.5, frameY + frameH * 0.52, frameW * 0.26, Math.PI, 0);
    iCtx.stroke();
    iCtx.beginPath();
    iCtx.moveTo(frameX + frameW * 0.2, frameY + frameH * 0.62);
    iCtx.quadraticCurveTo(
      frameX + frameW * 0.42,
      frameY + frameH * 0.52,
      frameX + frameW * 0.8,
      frameY + frameH * 0.6
    );
    iCtx.stroke();

    // Poltronas e mesa em primeiro plano
    const drawArmchair = (x, y, scale, flip = 1) => {
      iCtx.save();
      iCtx.translate(x, y);
      iCtx.scale(scale * flip, scale);
      iCtx.fillStyle = "rgba(28, 13, 10, 0.34)";
      iCtx.beginPath();
      iCtx.ellipse(0, 62, 58, 13, 0, 0, Math.PI * 2);
      iCtx.fill();
      iCtx.strokeStyle = "#3f2218";
      iCtx.lineWidth = 7;
      iCtx.lineCap = "round";
      iCtx.beginPath();
      iCtx.moveTo(-34, 24);
      iCtx.lineTo(-42, 60);
      iCtx.moveTo(34, 24);
      iCtx.lineTo(42, 60);
      iCtx.stroke();
      iCtx.fillStyle = "#dac2a6";
      iCtx.beginPath();
      iCtx.roundRect(-48, -42, 96, 62, [34, 34, 16, 16]);
      iCtx.fill();
      iCtx.fillStyle = "#e6d3bd";
      iCtx.beginPath();
      iCtx.roundRect(-52, 6, 104, 28, 14);
      iCtx.fill();
      iCtx.fillStyle = "#cbb090";
      iCtx.beginPath();
      iCtx.roundRect(-56, -8, 22, 36, 10);
      iCtx.fill();
      iCtx.restore();
    };

    const tableCenterX = w * 0.44 + panX * 0.85;
    const tableCenterY = floorY + h * 0.08 + panY * 0.45;
    const scaleBase = Math.min(w / 1280, h / 720) * 1.15;

    drawArmchair(tableCenterX - 125 * scaleBase, tableCenterY + 6 * scaleBase, scaleBase, 1);
    drawArmchair(tableCenterX + 125 * scaleBase, tableCenterY + 6 * scaleBase, scaleBase, -1);

    iCtx.save();
    iCtx.translate(tableCenterX, tableCenterY);
    iCtx.fillStyle = "rgba(28, 13, 10, 0.36)";
    iCtx.beginPath();
    iCtx.ellipse(0, 68 * scaleBase, 68 * scaleBase, 14 * scaleBase, 0, 0, Math.PI * 2);
    iCtx.fill();
    iCtx.fillStyle = "#48251d";
    iCtx.fillRect(-10 * scaleBase, -6 * scaleBase, 20 * scaleBase, 72 * scaleBase);
    iCtx.fillStyle = "#b58963";
    iCtx.beginPath();
    iCtx.ellipse(0, -10 * scaleBase, 84 * scaleBase, 20 * scaleBase, 0, 0, Math.PI * 2);
    iCtx.fill();
    iCtx.fillStyle = "#cbb090";
    iCtx.beginPath();
    iCtx.ellipse(0, -14 * scaleBase, 80 * scaleBase, 16 * scaleBase, 0, 0, Math.PI * 2);
    iCtx.fill();

    iCtx.fillStyle = "#e6d3bd";
    iCtx.beginPath();
    iCtx.roundRect(-10 * scaleBase, -30 * scaleBase, 20 * scaleBase, 14 * scaleBase, [2, 2, 6, 6]);
    iCtx.fill();
    iCtx.strokeStyle = "rgba(236, 220, 157, 0.45)";
    iCtx.lineWidth = 2;
    const steamShift = Math.sin(timeSec * 1.1) * 4 * scaleBase;
    iCtx.beginPath();
    iCtx.moveTo(-2 * scaleBase, -34 * scaleBase);
    iCtx.quadraticCurveTo(steamShift, -48 * scaleBase, -3 * scaleBase, -60 * scaleBase);
    iCtx.stroke();
    iCtx.restore();

    // Planta à direita
    const plantX = w * 0.87 + panX * 0.95;
    const plantY = floorY + h * 0.08 + panY * 0.45;
    iCtx.save();
    iCtx.translate(plantX, plantY);
    iCtx.fillStyle = "#cbb090";
    iCtx.beginPath();
    iCtx.roundRect(-24 * scaleBase, 0, 48 * scaleBase, 56 * scaleBase, [8, 8, 18, 18]);
    iCtx.fill();
    iCtx.fillStyle = "#5c6848";
    const leaves = [-24, -10, 4, 18, 28];
    leaves.forEach((deg, idx) => {
      iCtx.save();
      const sway = Math.sin(timeSec * 0.7 + idx) * 0.03;
      iCtx.rotate((deg * Math.PI) / 180 + sway);
      iCtx.beginPath();
      iCtx.ellipse(0, -48 * scaleBase, 14 * scaleBase, 42 * scaleBase, 0, 0, Math.PI * 2);
      iCtx.fill();
      iCtx.restore();
    });
    iCtx.restore();

    // Luminárias pendentes
    const drawLamp = (lx, cordLen) => {
      const x = lx + panX * 0.65;
      const y = cordLen + panY * 0.2;
      const cone = iCtx.createRadialGradient(x, y + 18, 10, x, y + 120, h * 0.42);
      cone.addColorStop(0, "rgba(236, 220, 157, 0.36)");
      cone.addColorStop(0.45, "rgba(218, 194, 166, 0.12)");
      cone.addColorStop(1, "rgba(218, 194, 166, 0)");
      iCtx.fillStyle = cone;
      iCtx.beginPath();
      iCtx.arc(x, y + 120, h * 0.42, 0, Math.PI * 2);
      iCtx.fill();

      iCtx.strokeStyle = "#2b1611";
      iCtx.lineWidth = 2.5;
      iCtx.beginPath();
      iCtx.moveTo(x, 0);
      iCtx.lineTo(x, y);
      iCtx.stroke();

      iCtx.fillStyle = "#361e18";
      iCtx.beginPath();
      iCtx.arc(x, y + 18, 34 * scaleBase, Math.PI, 0);
      iCtx.closePath();
      iCtx.fill();

      iCtx.fillStyle = "#ecdc9d";
      iCtx.beginPath();
      iCtx.ellipse(x, y + 19, 28 * scaleBase, 6 * scaleBase, 0, 0, Math.PI * 2);
      iCtx.fill();
    };

    drawLamp(w * 0.44, h * 0.24);
    drawLamp(w * 0.74, h * 0.21);

    // Partículas lentas de luz
    iCtx.fillStyle = "rgba(236, 220, 157, 0.26)";
    dustMotes.forEach((m) => {
      const mx = ((m.x + timeSec * m.speed * 0.4) % 1) * w;
      const my = (m.y + Math.sin(timeSec * 0.4 + m.phase) * 0.02) * h * 0.8;
      iCtx.beginPath();
      iCtx.arc(mx, my, m.r, 0, Math.PI * 2);
      iCtx.fill();
    });

    // Vinheta suave
    const vig = iCtx.createRadialGradient(cx, cy, h * 0.28, cx, cy, Math.max(w, h) * 0.72);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, "rgba(38, 19, 14, 0.5)");
    iCtx.fillStyle = vig;
    iCtx.fillRect(0, 0, w, h);

    iCtx.restore();
  };

  interiorStage.addEventListener("pointerdown", (e) => {
    if (interiorStage.getAttribute("data-interactive") !== "true") return;
    isDraggingRoom = true;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    interiorStage.setPointerCapture?.(e.pointerId);
  });

  interiorStage.addEventListener("pointermove", (e) => {
    if (!isDraggingRoom) return;
    const dx = (e.clientX - lastPointerX) / Math.max(300, window.innerWidth);
    const dy = (e.clientY - lastPointerY) / Math.max(300, window.innerHeight);
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    targetYaw = clamp(targetYaw + dx * 1.4, -0.45, 0.45);
    targetPitch = clamp(targetPitch + dy * 0.9, -0.14, 0.16);
  });

  const endRoomDrag = () => {
    isDraggingRoom = false;
  };
  interiorStage.addEventListener("pointerup", endRoomDrag);
  interiorStage.addEventListener("pointercancel", endRoomDrag);

  viewButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const preset = viewPresets[btn.dataset.view];
      if (!preset) return;
      targetYaw = preset.yaw;
      targetPitch = preset.pitch;
      targetZoom = preset.zoom;
      viewButtons.forEach((b) => b.classList.toggle("is-active", b === btn));
    });
  });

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
    syncCanvasResolution(interiorCanvas, 1.5);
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

    // Ambiente 3D: só renderiza quando visível e após o overlay começar a abrir
    if (visibility.concept && interiorRevealed) {
      curYaw = lerp(curYaw, targetYaw, 0.075);
      curPitch = lerp(curPitch, targetPitch, 0.075);
      curZoom = lerp(curZoom, targetZoom, 0.075);
      drawInteriorScene(timeSec);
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
