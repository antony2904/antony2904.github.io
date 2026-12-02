/**
 * Interactive animations: neural canvas, typewriter, scroll reveals, counters,
 * 3D tilt, cursor spotlight, magnetic CTAs, and timeline progress.
 */

const prefersReducedMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Animated particle constellation reacting gently to pointer movement.
 */
export function initNeuralCanvas() {
  const canvas = document.getElementById('neuralCanvas');
  if (!canvas || prefersReducedMotion()) return;

  const ctx = canvas.getContext('2d');
  let width = 0;
  let height = 0;
  let particles = [];
  let animationId = null;
  const pointer = { x: null, y: null };

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const count = Math.min(72, Math.max(28, Math.floor((width * height) / 22000)));
    particles = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.42,
      vy: (Math.random() - 0.5) * 0.42,
      radius: Math.random() * 1.8 + 1.1,
    }));
  };

  window.addEventListener('resize', resize, { passive: true });
  window.addEventListener(
    'mousemove',
    (e) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
    },
    { passive: true },
  );
  window.addEventListener('mouseleave', () => {
    pointer.x = null;
    pointer.y = null;
  });

  const draw = () => {
    const isLight = document.documentElement.getAttribute('data-theme') === 'light';
    const nodeColor = isLight ? 'rgba(2, 132, 199, 0.55)' : 'rgba(56, 189, 248, 0.65)';
    const lineRgb = isLight ? '79, 70, 229' : '129, 140, 248';

    ctx.clearRect(0, 0, width, height);

    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;

      if (p.x < 0 || p.x > width) p.vx *= -1;
      if (p.y < 0 || p.y > height) p.vy *= -1;

      if (pointer.x !== null) {
        const dx = pointer.x - p.x;
        const dy = pointer.y - p.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 150 && dist > 1) {
          p.x -= (dx / dist) * 0.25;
          p.y -= (dy / dist) * 0.25;
        }
      }

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fillStyle = nodeColor;
      ctx.fill();

      for (let j = i + 1; j < particles.length; j += 1) {
        const q = particles[j];
        const dist = Math.hypot(p.x - q.x, p.y - q.y);
        if (dist < 135) {
          const alpha = (1 - dist / 135) * (isLight ? 0.16 : 0.22);
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(q.x, q.y);
          ctx.strokeStyle = `rgba(${lineRgb}, ${alpha.toFixed(3)})`;
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }
    }

    animationId = requestAnimationFrame(draw);
  };

  resize();
  draw();

  return () => cancelAnimationFrame(animationId);
}

/**
 * Cycles through developer roles with a typing/deleting cadence.
 */
export function initTypewriter(roles) {
  const el = document.getElementById('typewriterText');
  if (!el || !roles.length || prefersReducedMotion()) return;

  let roleIdx = 0;
  let charIdx = roles[0].length;
  let deleting = true;

  const tick = () => {
    const current = roles[roleIdx];
    if (deleting) {
      charIdx -= 1;
      el.textContent = current.slice(0, charIdx);
      if (charIdx <= 0) {
        deleting = false;
        roleIdx = (roleIdx + 1) % roles.length;
        setTimeout(tick, 320);
        return;
      }
      setTimeout(tick, 32);
    } else {
      charIdx += 1;
      el.textContent = current.slice(0, charIdx);
      if (charIdx >= current.length) {
        deleting = true;
        setTimeout(tick, 2200);
        return;
      }
      setTimeout(tick, 55);
    }
  };

  setTimeout(tick, 1800);
}

/**
 * Reveals elements smoothly as they enter the viewport.
 */
export function observeReveals(root = document) {
  const targets = root.querySelectorAll('.reveal:not(.is-visible)');
  if (!targets.length) return;

  if (prefersReducedMotion() || !('IntersectionObserver' in window)) {
    targets.forEach((el) => el.classList.add('is-visible'));
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const delay = Number(entry.target.dataset.delay || 0);
        setTimeout(() => {
          entry.target.classList.add('is-visible');
        }, delay);
        observer.unobserve(entry.target);
      });
    },
    { threshold: 0.12, rootMargin: '0px 0px -30px 0px' },
  );

  targets.forEach((el) => observer.observe(el));
}

/**
 * Animates numeric hero counters once when scrolled into view.
 */
export function initCounters() {
  const counters = document.querySelectorAll('[data-count]');
  if (!counters.length) return;

  const animateValue = (el) => {
    const target = Number(el.dataset.count || 0);
    const suffix = el.dataset.suffix || '';
    if (prefersReducedMotion()) {
      el.textContent = `${target}${suffix}`;
      return;
    }

    const duration = 1100;
    const start = performance.now();

    const step = (now) => {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      el.textContent = `${Math.round(target * eased)}${suffix}`;
      if (progress < 1) {
        requestAnimationFrame(step);
      }
    };

    requestAnimationFrame(step);
  };

  if (!('IntersectionObserver' in window)) {
    counters.forEach(animateValue);
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        animateValue(entry.target);
        observer.unobserve(entry.target);
      });
    },
    { threshold: 0.4 },
  );

  counters.forEach((el) => observer.observe(el));
}

/**
 * Updates scroll progress bar, sticky header shadow, timeline rail fill, and nav scroll-spy.
 */
export function initScrollEffects() {
  const progressBar = document.getElementById('scrollProgress');
  const header = document.getElementById('siteHeader');
  const timeline = document.getElementById('experienceTimeline');
  const timelineFill = document.getElementById('timelineFill');
  const sections = document.querySelectorAll('main section[id]');
  const navLinks = document.querySelectorAll('.nav__link');

  const onScroll = () => {
    const scrollTop = window.scrollY;
    const docHeight = document.documentElement.scrollHeight - window.innerHeight;
    const pct = docHeight > 0 ? Math.min(100, (scrollTop / docHeight) * 100) : 0;

    if (progressBar) progressBar.style.width = `${pct}%`;
    if (header) header.classList.toggle('is-scrolled', scrollTop > 20);

    if (timeline && timelineFill) {
      const rect = timeline.getBoundingClientRect();
      const viewportMid = window.innerHeight * 0.65;
      const progress = Math.min(1, Math.max(0, (viewportMid - rect.top) / rect.height));
      timelineFill.style.height = `${Math.round(progress * 100)}%`;
    }

    let currentId = '';
    sections.forEach((sec) => {
      if (scrollTop >= sec.offsetTop - 160) {
        currentId = sec.id;
      }
    });

    navLinks.forEach((link) => {
      const href = link.getAttribute('href') || '';
      link.classList.toggle('is-active', href === `#${currentId}`);
    });
  };

  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
}

/**
 * Adds cursor spotlight tracking to glass cards and subtle 3D tilt + magnetic hover.
 */
export function initInteractiveSurfaces(root = document) {
  if (prefersReducedMotion()) return;

  root.querySelectorAll('.glass-card').forEach((card) => {
    if (card.dataset.spotlightBound) return;
    card.dataset.spotlightBound = 'true';
    card.addEventListener('mousemove', (e) => {
      const rect = card.getBoundingClientRect();
      card.style.setProperty('--mouse-x', `${e.clientX - rect.left}px`);
      card.style.setProperty('--mouse-y', `${e.clientY - rect.top}px`);
    });
  });

  root.querySelectorAll('[data-tilt]').forEach((card) => {
    if (card.dataset.tiltBound) return;
    card.dataset.tiltBound = 'true';

    card.addEventListener('mousemove', (e) => {
      const rect = card.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width - 0.5;
      const y = (e.clientY - rect.top) / rect.height - 0.5;
      card.style.transform = `perspective(900px) rotateX(${(-y * 5).toFixed(2)}deg) rotateY(${(x * 5).toFixed(2)}deg) translateY(-2px)`;
    });

    card.addEventListener('mouseleave', () => {
      card.style.transform = '';
    });
  });

  root.querySelectorAll('.magnetic').forEach((btn) => {
    if (btn.dataset.magneticBound) return;
    btn.dataset.magneticBound = 'true';

    btn.addEventListener('mousemove', (e) => {
      const rect = btn.getBoundingClientRect();
      const dx = (e.clientX - (rect.left + rect.width / 2)) * 0.14;
      const dy = (e.clientY - (rect.top + rect.height / 2)) * 0.14;
      btn.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    });

    btn.addEventListener('mouseleave', () => {
      btn.style.transform = '';
    });
  });
}
