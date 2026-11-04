(() => {
  'use strict';

  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  /* ---------- Split hero title into letters ---------- */
  let idx = 0;
  $$('.split').forEach(el => {
    const nodes = [...el.childNodes];
    el.textContent = '';
    nodes.forEach(node => {
      const text = node.textContent;
      const wrap = node.nodeType === 1 ? node.cloneNode(false) : null;
      [...text].forEach(c => {
        const s = document.createElement('span');
        s.className = 'ch';
        s.style.setProperty('--i', idx++);
        s.textContent = c;
        (wrap || el).appendChild(s);
      });
      if (wrap) el.appendChild(wrap);
    });
  });

  /* ---------- Loader ---------- */
  const start = performance.now();
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    const wait = Math.max(0, (reduce ? 0 : 1000) - (performance.now() - start));
    setTimeout(() => {
      document.body.classList.add('loaded');
      const ld = $('.loader');
      setTimeout(() => ld && ld.classList.add('gone'), 1100);
      $$('.hero .reveal').forEach(el => el.classList.add('in'));
    }, wait);
  };
  if (document.readyState === 'complete') finish();
  else window.addEventListener('load', finish);
  setTimeout(finish, 2500);

  /* ---------- Reveal on scroll ---------- */
  // Once revealed, drop the .reveal class so element hover transforms work.
  document.addEventListener('transitionend', e => {
    const el = e.target;
    if (e.propertyName === 'opacity' && el.classList.contains('reveal') && el.classList.contains('in')) {
      el.classList.remove('reveal');
    }
  });
  const io = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (e.isIntersecting) {
        e.target.classList.add('in');
        io.unobserve(e.target);
      }
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
  $$('.reveal').forEach(el => { if (!el.closest('.hero')) io.observe(el); });

  /* ---------- Counters ---------- */
  const countIO = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      const el = e.target;
      const to = parseFloat(el.dataset.to);
      const dec = parseInt(el.dataset.dec || '0', 10);
      const dur = reduce ? 1 : 1600;
      const t0 = performance.now();
      const fmt = v => v.toFixed(dec).replace('.', ',');
      const tick = now => {
        const p = Math.min(1, (now - t0) / dur);
        const eased = 1 - Math.pow(1 - p, 4);
        el.textContent = fmt(to * eased);
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      countIO.unobserve(el);
    });
  }, { threshold: 0.6 });
  $$('.count').forEach(el => countIO.observe(el));

  /* ---------- Nav: scrolled state, active link, progress, timeline ---------- */
  const nav = $('.nav');
  const bar = $('.progress span');
  const tlLine = $('.timeline-line span');
  const timeline = $('.timeline');
  const links = $$('.nav-links a[href^="#"]:not(.nav-cta)');
  const sections = links.map(a => $(a.getAttribute('href'))).filter(Boolean);

  let ticking = false;
  const onScroll = () => {
    const y = window.scrollY;
    const h = document.documentElement.scrollHeight - window.innerHeight;
    nav.classList.toggle('scrolled', y > 20);
    bar.style.transform = `scaleX(${h > 0 ? y / h : 0})`;

    if (timeline && tlLine) {
      const r = timeline.getBoundingClientRect();
      const vh = window.innerHeight;
      const p = Math.min(1, Math.max(0, (vh * 0.6 - r.top) / r.height));
      tlLine.style.transform = `scaleY(${p})`;
    }

    let current = null;
    sections.forEach(s => { if (s.getBoundingClientRect().top < window.innerHeight * 0.4) current = s; });
    links.forEach(a => a.classList.toggle('active', current && a.getAttribute('href') === '#' + current.id));
    ticking = false;
  };
  window.addEventListener('scroll', () => { if (!ticking) { requestAnimationFrame(onScroll); ticking = true; } }, { passive: true });
  window.addEventListener('resize', onScroll);
  onScroll();

  /* ---------- Mobile menu ---------- */
  const burger = $('.burger');
  const setMenu = open => {
    nav.classList.toggle('open', open);
    burger.setAttribute('aria-expanded', String(open));
    burger.setAttribute('aria-label', open ? 'Fermer le menu' : 'Ouvrir le menu');
    document.body.style.overflow = open ? 'hidden' : '';
  };
  burger.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
  $$('.nav-links a').forEach(a => a.addEventListener('click', () => setMenu(false)));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });

  /* ---------- Magnetic buttons, tilt, spotlight ---------- */
  if (fine && !reduce) {
    $$('.magnetic').forEach(el => {
      el.addEventListener('pointermove', e => {
        const r = el.getBoundingClientRect();
        const x = e.clientX - r.left - r.width / 2;
        const y = e.clientY - r.top - r.height / 2;
        el.style.transform = `translate(${x * 0.18}px, ${y * 0.28}px)`;
      });
      el.addEventListener('pointerleave', () => {
        el.style.transition = 'transform .5s cubic-bezier(.16,1,.3,1), background .25s, box-shadow .25s';
        el.style.transform = '';
        setTimeout(() => (el.style.transition = ''), 500);
      });
    });

    $$('.tilt').forEach(el => {
      el.addEventListener('pointermove', e => {
        const r = el.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width - 0.5;
        const py = (e.clientY - r.top) / r.height - 0.5;
        el.style.transform = `perspective(1200px) rotateX(${-py * 3}deg) rotateY(${px * 4}deg) translateY(-4px)`;
      });
      el.addEventListener('pointerleave', () => {
        el.style.transition = 'transform .6s cubic-bezier(.16,1,.3,1), box-shadow .4s, border-color .4s';
        el.style.transform = '';
        setTimeout(() => (el.style.transition = ''), 600);
      });
    });
  }

  $$('.spot').forEach(el => {
    el.addEventListener('pointermove', e => {
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${e.clientX - r.left}px`);
      el.style.setProperty('--my', `${e.clientY - r.top}px`);
    });
  });

  /* ---------- Terminal typer ---------- */
  const typer = $('.typer');
  if (typer) {
    const lines = typer.dataset.lines.split('|');
    const cls = l => l.startsWith('$') ? 't-cmd' : l.startsWith('✓') ? 't-ok' : l.startsWith('⚠') ? 't-warn' : 't-dim';
    const caret = document.createElement('span');
    caret.className = 'caret';

    const render = (upto, partial) => {
      typer.innerHTML = '';
      lines.slice(0, upto).forEach(l => {
        const s = document.createElement('span');
        s.className = cls(l); s.textContent = l + '\n';
        typer.appendChild(s);
      });
      if (partial !== undefined) {
        const s = document.createElement('span');
        s.className = cls(lines[upto]); s.textContent = partial;
        typer.appendChild(s);
      }
      typer.appendChild(caret);
    };

    const run = () => {
      if (reduce) { render(lines.length); return; }
      let li = 0, ci = 0;
      const step = () => {
        if (li >= lines.length) { setTimeout(() => { li = 0; ci = 0; step(); }, 3800); return; }
        const line = lines[li];
        if (line.startsWith('$')) {
          ci++;
          render(li, line.slice(0, ci));
          if (ci < line.length) return setTimeout(step, 45 + Math.random() * 40);
          li++; ci = 0; render(li);
          return setTimeout(step, 550);
        }
        li++; render(li);
        setTimeout(step, 420 + Math.random() * 300);
      };
      step();
    };

    render(0);
    const tio = new IntersectionObserver(es => {
      if (es[0].isIntersecting) { run(); tio.disconnect(); }
    }, { threshold: 0.4 });
    tio.observe(typer);
  }

  /* ---------- Skills filter ---------- */
  const tabs = $$('.skills-tabs button');
  tabs.forEach(btn => btn.addEventListener('click', () => {
    tabs.forEach(b => { b.classList.toggle('active', b === btn); b.setAttribute('aria-selected', String(b === btn)); });
    const f = btn.dataset.filter;
    $$('.skill').forEach(s => s.classList.toggle('dim', f !== 'all' && !s.dataset.cat.split(' ').includes(f)));
  }));

  /* ---------- Copy email ---------- */
  const toast = $('.toast');
  $$('.email-btn').forEach(b => b.addEventListener('click', async () => {
    const email = b.dataset.email;
    let ok = false;
    try { await navigator.clipboard.writeText(email); ok = true; } catch (_) { /* ignore */ }
    if (!ok) { window.location.href = 'mailto:' + email; return; }
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 2200);
  }));


  /* ---------- PFE countdown ---------- */
  $$('.countdown').forEach(el => {
    const target = new Date(el.dataset.date + 'T00:00:00');
    const days = Math.max(0, Math.ceil((target - new Date()) / 86400000));
    if (reduce) { el.textContent = days; return; }
    const cio = new IntersectionObserver(es => {
      if (!es[0].isIntersecting) return;
      cio.disconnect();
      const t0 = performance.now();
      const tick = now => {
        const p = Math.min(1, (now - t0) / 1400);
        el.textContent = Math.round(days * (1 - Math.pow(1 - p, 4)));
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }, { threshold: 0.5 });
    cio.observe(el);
  });

  /* ---------- CTF : console hint ---------- */
  try {
    console.log('%cAR.', 'font: 700 42px "Times New Roman", serif; color: #1f4d36;');
    console.log('%cTu ouvres la console ? Tu es au bon endroit 👀\nUn flag AR{...} est caché sur ce site.\nIndice : le code source (Ctrl+U) contient un commentaire qui ne devrait pas être là.', 'font: 13px monospace; color: #6e685d; line-height: 1.6;');
  } catch (_) { /* ignore */ }

  /* ---------- CTF : progress & flag submission ---------- */
  const store = {
    get: k => { try { return localStorage.getItem(k); } catch (_) { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch (_) { /* ignore */ } }
  };
  const FLAG_SHA256 = 'af9c90dd5543a29d3a1733b4569ed51a444b353f9d72c01975b60d46be2702cd';
  const bars = $$('.ctf-progress span');
  const paint = () => {
    const lvl = store.get('ctf_done') ? 3 : store.get('ctf_sqli') ? 3 : store.get('ctf_bo') ? 2 : 0;
    bars.forEach((b, i) => b.classList.toggle('on', i < lvl));
    $$('.ctf-step').forEach(st => st.classList.toggle('done', Number(st.dataset.step) <= lvl));
  };
  paint();

  const sha256 = async txt => {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(txt));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  };

  const ctfForm = $('.ctf-form');
  if (ctfForm) {
    const out = $('.ctf-out');
    const win = $('.ctf-win');
    const showWin = flag => {
      out.className = 'ctf-out ok';
      out.textContent = '[+] Flag valide. Accès accordé.';
      const subject = encodeURIComponent('Flag capturé : ' + flag);
      const body = encodeURIComponent("Bonjour Alexandre,\n\nJ'ai capturé le flag de ton site : " + flag + "\n\nParlons de ton PFE !\n");
      $('.ctf-mail').href = `mailto:alexandreruiznice@gmail.com?subject=${subject}&body=${body}`;
      win.classList.add('show');
    };
    const saved = store.get('ctf_done');
    if (saved) { ctfForm.flag.value = saved; showWin(saved); }

    ctfForm.addEventListener('submit', async e => {
      e.preventDefault();
      const val = ctfForm.flag.value.trim();
      if (!window.crypto || !crypto.subtle) {
        out.className = 'ctf-out err';
        out.textContent = '[!] Ton navigateur ne permet pas la vérification (contexte non sécurisé).';
        return;
      }
      out.className = 'ctf-out';
      out.textContent = '[*] Vérification…';
      const ok = (await sha256(val)) === FLAG_SHA256;
      if (ok) {
        store.set('ctf_done', val);
        paint();
        showWin(val);
        confetti();
      } else {
        out.className = 'ctf-out err';
        out.textContent = /^AR\{.+\}$/.test(val) ? '[-] Mauvais flag. Continue à creuser…' : '[-] Format invalide. Le flag ressemble à AR{...}';
        ctfForm.classList.remove('shake'); void ctfForm.offsetWidth; ctfForm.classList.add('shake');
      }
    });
  }

  function confetti() {
    if (reduce) return;
    const c = document.createElement('canvas');
    c.className = 'confetti';
    document.body.appendChild(c);
    const x = c.getContext('2d');
    const d = Math.min(window.devicePixelRatio || 1, 2);
    c.width = innerWidth * d; c.height = innerHeight * d; x.scale(d, d);
    const cols = ['#1f4d36', '#2b6649', '#7b5b3c', '#161512', '#cbc4b4'];
    const ps = Array.from({ length: 160 }, () => ({
      x: innerWidth / 2, y: innerHeight * 0.6,
      vx: (Math.random() - 0.5) * 16, vy: -Math.random() * 16 - 6,
      s: Math.random() * 6 + 4, r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.3,
      c: cols[(Math.random() * cols.length) | 0]
    }));
    const t0 = performance.now();
    (function f(now) {
      x.clearRect(0, 0, innerWidth, innerHeight);
      ps.forEach(p => {
        p.vy += 0.35; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c;
        x.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); x.restore();
      });
      if (now - t0 < 3200) requestAnimationFrame(f); else c.remove();
    })(t0);
  }

  /* ---------- Hero network canvas ---------- */
  const canvas = $('.hero-canvas');
  if (canvas && canvas.getContext) {
    const ctx = canvas.getContext('2d');
    const hero = $('.hero');
    let W, H, pts = [], dpr = Math.min(window.devicePixelRatio || 1, 2);
    const mouse = { x: -9999, y: -9999 };
    let visible = true;

    const resize = () => {
      W = hero.clientWidth; H = hero.clientHeight;
      canvas.width = W * dpr; canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.round(Math.min(90, (W * H) / 16000));
      pts = Array.from({ length: n }, () => ({
        x: Math.random() * W, y: Math.random() * H,
        vx: (Math.random() - 0.5) * 0.25, vy: (Math.random() - 0.5) * 0.25,
        r: Math.random() * 1.6 + 0.8
      }));
    };

    const draw = () => {
      ctx.clearRect(0, 0, W, H);
      const LINK = 130;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        if (!reduce) {
          p.x += p.vx; p.y += p.vy;
          if (p.x < 0 || p.x > W) p.vx *= -1;
          if (p.y < 0 || p.y > H) p.vy *= -1;
          const dx = p.x - mouse.x, dy = p.y - mouse.y, d = Math.hypot(dx, dy);
          if (d < 140 && d > 0) { p.x += (dx / d) * 0.8; p.y += (dy / d) * 0.8; }
        }
        for (let j = i + 1; j < pts.length; j++) {
          const q = pts[j];
          const d = Math.hypot(p.x - q.x, p.y - q.y);
          if (d < LINK) {
            ctx.strokeStyle = `rgba(22,21,18,${(1 - d / LINK) * 0.10})`;
            ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
          }
        }
        const md = Math.hypot(p.x - mouse.x, p.y - mouse.y);
        if (md < 200) {
          ctx.strokeStyle = `rgba(31,77,54,${(1 - md / 200) * 0.35})`;
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(mouse.x, mouse.y); ctx.stroke();
        }
        ctx.fillStyle = 'rgba(22,21,18,.22)';
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      }
      if (visible && !reduce) requestAnimationFrame(draw);
    };

    hero.addEventListener('pointermove', e => {
      const r = hero.getBoundingClientRect();
      mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top;
    });
    hero.addEventListener('pointerleave', () => { mouse.x = mouse.y = -9999; });

    new IntersectionObserver(es => {
      const was = visible;
      visible = es[0].isIntersecting;
      if (visible && !was) requestAnimationFrame(draw);
    }).observe(hero);

    let rt;
    window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { resize(); if (reduce) draw(); }, 150); });
    resize();
    requestAnimationFrame(draw);
  }
})();
