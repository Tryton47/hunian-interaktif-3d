import { createTownshipScene } from "./scene.js";
import { ZONE_MAP } from "./township/data.js";

/* =========================================================
   Haven Township — page controller
   ========================================================= */

const $ = (sel, scope = document) => scope.querySelector(sel);
const $$ = (sel, scope = document) => [...scope.querySelectorAll(sel)];

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const finePointer = window.matchMedia("(pointer: fine)").matches;

const hero = $("#masterplan");
const heroCopy = hero?.querySelector(".hero__copy");
const canvas = $("#town-canvas");
const loader = $("#loader");
const nav = $("#nav");
const navToggle = $("#navToggle");
const navLinks = $("#navLinks");

const panel = $("#zonePanel");
const panelIndex = $("#panelIndex");
const panelTitle = $("#panelTitle");
const panelDesc = $("#panelDesc");
const panelStats = $("#panelStats");
const panelCta = $("#panelCta");
const panelClose = $("#panelClose");
const panelReset = $("#panelReset");

const markerEls = new Map($$("[data-marker]").map((el) => [el.dataset.marker, el]));
const moodButtons = $$("[data-mood]");
const tip = $("#zoneTip");
const interestSelect = $("#interest");
const form = $("#contactForm");
const formStatus = $("#formStatus");

const INTEREST_BY_ZONE = {
  kost: "Cozy Kost",
  ruko: "Ruko Signature",
  aria: "Cluster Aria",
  terra: "Cluster Terra",
};

let scene = null;
let activeId = null;

/* ---------------- panel ---------------- */

function fillPanel(zone) {
  panel.style.setProperty("--zone", zone.accent);
  panelIndex.textContent = `${zone.index} · ${zone.category}`;
  panelTitle.textContent = zone.name;
  panelDesc.textContent = zone.desc;

  panelStats.replaceChildren(
    ...zone.stats.map(([label, value]) => {
      const row = document.createElement("div");
      const dt = document.createElement("dt");
      const dd = document.createElement("dd");
      dt.textContent = label;
      dd.textContent = value;
      row.append(dt, dd);
      return row;
    }),
  );
}

function openPanel(zone) {
  fillPanel(zone);
  panel.classList.add("is-open");
  panel.setAttribute("aria-hidden", "false");
  hero.classList.add("has-panel");
}

function closePanel() {
  panel.classList.remove("is-open");
  panel.setAttribute("aria-hidden", "true");
  hero.classList.remove("has-panel");
}

/* ---------------- selection ---------------- */

function selectZone(id, opts = {}) {
  const zone = ZONE_MAP[id];
  if (!zone) return;

  activeId = id;
  openPanel(zone);
  scene?.focusZone(id);

  if (opts.scroll) {
    hero.scrollIntoView({
      behavior: reduceMotion ? "auto" : "smooth",
      block: "start",
    });
  }

  if (opts.interest) {
    setInterest(id);
  }
}

function resetView() {
  activeId = null;
  closePanel();
  scene?.resetView();
}

function setInterest(id) {
  if (!interestSelect) return;
  const wanted = INTEREST_BY_ZONE[id] || "Investasi";
  const option = [...interestSelect.options].find((o) => o.value === wanted);
  if (option) interestSelect.value = option.value;
}

/* ---------------- scene ---------------- */

function initScene() {
  if (!canvas) return;

  try {
    scene = createTownshipScene(canvas, {
      onSelect(id) {
        if (id) {
          selectZone(id);
        } else if (activeId) {
          resetView();
        }
      },
      onHover(zone, pointer) {
        if (!tip) return;
        if (!zone || !pointer) {
          tip.classList.remove("is-visible");
          return;
        }
        const heroRect = hero.getBoundingClientRect();
        const canvasRect = canvas.getBoundingClientRect();
        const span = document.createElement("span");
        span.textContent = zone.index;
        tip.replaceChildren(document.createTextNode(zone.short), span);
        tip.style.left = `${canvasRect.left - heroRect.left + pointer.x}px`;
        tip.style.top = `${canvasRect.top - heroRect.top + pointer.y}px`;
        tip.classList.add("is-visible");
      },
      onMarkers(list) {
        // simple overlap avoidance in percentage space
        const placed = [];
        const heroRect = hero.getBoundingClientRect();
        const copyRect = heroCopy?.getBoundingClientRect();
        const isDesktop = window.innerWidth >= 1024;
        for (const m of list) {
          const el = markerEls.get(m.id);
          if (!el) continue;
          let x = m.x;
          let y = m.y;
          let visible = m.visible;
          let dimmed = false;
          if (visible) {
            for (const p of placed) {
              const dx = x - p.x;
              const dy = y - p.y;
              if (Math.abs(dx) < 10 && Math.abs(dy) < 7) {
                y = p.y + 7; // nudge down
                x = p.x + (dx >= 0 ? 2 : -2);
              }
            }
            if (heroRect.width > 0) {
              const screenX = heroRect.left + (x / 100) * heroRect.width;
              const py = heroRect.top + (y / 100) * heroRect.height;
              // hide pins that intrude into left hero-text area on desktop
              if (isDesktop && screenX < window.innerWidth * 0.38) {
                dimmed = true;
              }
              // extra safety: hide if directly over hero copy box
              if (!dimmed && isDesktop && copyRect) {
                const pad = 18;
                if (screenX > copyRect.left - pad && screenX < copyRect.right + pad && py > copyRect.top - pad && py < copyRect.bottom + pad) {
                  dimmed = true;
                }
              }
            }
            if (visible && !dimmed) placed.push({ x, y });
          }
          el.style.left = `${x}%`;
          el.style.top = `${y}%`;
          el.classList.toggle("is-visible", visible && !dimmed);
          el.classList.toggle("is-active", m.active);
          // explicit fade rule for hero-text overlap zone
          if (isDesktop) {
            el.style.opacity = (visible && !dimmed) ? "1" : (visible ? "0" : "");
            el.style.pointerEvents = (visible && !dimmed) ? "auto" : (visible ? "none" : "");
          } else {
            el.style.opacity = "";
            el.style.pointerEvents = "";
          }
        }
      },
      onFocusChange(zone) {
        activeId = zone ? zone.id : null;
      },
    });
  } catch (error) {
    console.warn("Masterplan 3D tidak dapat dimuat:", error);
    scene = null;
    // Hide markers and show fallback safely
    $$(".marker").forEach((el) => el.classList.remove("is-visible"));
    hero?.classList.add("is-fallback");
  }
}

/* ---------------- interactions ---------------- */

markerEls.forEach((el, id) => {
  el.addEventListener("click", () => selectZone(id));
  el.addEventListener("mouseenter", () => {
    const zone = ZONE_MAP[id];
    if (!zone || !tip) return;
    const heroRect = hero.getBoundingClientRect();
    const rect = el.getBoundingClientRect();
    const span = document.createElement("span");
    span.textContent = zone.index;
    tip.replaceChildren(document.createTextNode(zone.short), span);
    tip.style.left = `${rect.left - heroRect.left + rect.width / 2}px`;
    tip.style.top = `${rect.top - heroRect.top}px`;
    tip.classList.add("is-visible");
  });
  el.addEventListener("mouseleave", () => tip?.classList.remove("is-visible"));
});

$$("[data-zone]").forEach((el) => {
  if (el.closest(".hero")) return;
  el.addEventListener("click", () => selectZone(el.dataset.zone, { scroll: true, interest: true }));
});

panelClose?.addEventListener("click", closePanel);
panelReset?.addEventListener("click", resetView);
panelCta?.addEventListener("click", () => {
  if (activeId) setInterest(activeId);
  closePanel();
});

$$(".hero__option").forEach((btn) => {
  btn.addEventListener("click", () => {
    let zoneId;
    if (btn.classList.contains("hero__option--sewa")) zoneId = "kost";
    else if (btn.classList.contains("hero__option--invest")) zoneId = "ruko";
    else if (btn.classList.contains("hero__option--rumah")) zoneId = "aria";
    else zoneId = "kost";
    
    selectZone(zoneId, { scroll: true, interest: true });
    // Set the interest form value
    if (interestSelect) {
      const mapping = { kost: "Cozy Kost", ruko: "Ruko Signature", aria: "Cluster Aria" };
      interestSelect.value = mapping[zoneId] || "";
    }
    // Close hero options mobile menu if open
    document.body.classList.remove("hero-options-open");
  });
});

$$("[data-zoom]").forEach((btn) => {
  btn.addEventListener("click", () => {
    scene?.zoomBy(btn.dataset.zoom === "in" ? 0.82 : 1.24);
  });
});

$$("[data-reset]").forEach((btn) => btn.addEventListener("click", resetView));

moodButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    const mood = btn.dataset.mood === "dusk" ? "dusk" : "day";
    scene?.setMood(mood);
    moodButtons.forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
  });
});

document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (navLinks?.classList.contains("is-open")) closeMenu();
  else if (panel?.classList.contains("is-open")) resetView();
});

/* ---------------- nav ---------------- */

function closeMenu() {
  navLinks?.classList.remove("is-open");
  nav?.classList.remove("is-open");
  navToggle?.setAttribute("aria-expanded", "false");
  document.body.classList.remove("menu-open");
}

navToggle?.addEventListener("click", () => {
  const open = !navLinks.classList.contains("is-open");
  navLinks.classList.toggle("is-open", open);
  nav.classList.toggle("is-open", open);
  document.body.classList.toggle("menu-open", open);
  navToggle.setAttribute("aria-expanded", String(open));
});

$$("a", navLinks).forEach((a) => a.addEventListener("click", closeMenu));

const onScroll = () => {
  nav?.classList.toggle("is-scrolled", window.scrollY > 24);
};
onScroll();
window.addEventListener("scroll", onScroll, { passive: true });

/* ---------------- reveal ---------------- */

const revealObserver = new IntersectionObserver(
  (entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add("is-in");
      revealObserver.unobserve(entry.target);
    }
  },
  { threshold: 0.12, rootMargin: "0px 0px -8% 0px" },
);

$$("[data-reveal]").forEach((el) => {
  if (reduceMotion) el.classList.add("is-in");
  else revealObserver.observe(el);
});

/* ---------------- cursor + magnetic ---------------- */

if (finePointer && !reduceMotion) {
  document.body.classList.add("has-cursor");

  const dot = $(".cursor__dot");
  const ring = $(".cursor__ring");
  const target = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  const ringPos = { ...target };
  let cursorRaf = 0;

  const loop = () => {
    cursorRaf = 0;
    if (document.hidden) return;
    ringPos.x += (target.x - ringPos.x) * 0.18;
    ringPos.y += (target.y - ringPos.y) * 0.18;
    if (ring) ring.style.transform = `translate3d(${ringPos.x.toFixed(1)}px, ${ringPos.y.toFixed(1)}px, 0)`;
    if (Math.abs(target.x - ringPos.x) > 0.15 || Math.abs(target.y - ringPos.y) > 0.15) {
      cursorRaf = requestAnimationFrame(loop);
    }
  };

  window.addEventListener(
    "pointermove",
    (e) => {
      target.x = e.clientX;
      target.y = e.clientY;
      if (dot) dot.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
      const hot = e.target?.closest?.("a, button, select, input, textarea, [data-magnetic]");
      $(".cursor")?.classList.toggle("is-hover", Boolean(hot));
      if (!cursorRaf) cursorRaf = requestAnimationFrame(loop);
    },
    { passive: true },
  );

  $$("[data-magnetic]").forEach((el) => {
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      const dx = (e.clientX - (r.left + r.width / 2)) * 0.16;
      const dy = (e.clientY - (r.top + r.height / 2)) * 0.22;
      el.style.transform = `translate(${dx.toFixed(2)}px, ${dy.toFixed(2)}px)`;
    });
    el.addEventListener("pointerleave", () => {
      el.style.transform = "";
    });
  });
}

/* ---------------- form ---------------- */

function formatWA (val) {
  if (val.includes('@')) return val
  const digits = val.replace(/\D/g, '')
  if (!digits) return val
  if (digits.startsWith('62')) return '+' + digits
  if (digits.startsWith('0')) return '+62' + digits.slice(1)
  if (digits.startsWith('8')) return '+62' + digits
  return val
}

function validateContact (val) {
  const cleaned = val.replace(/\s/g, '')
  // WhatsApp Indonesia: starts with 628 and 8-13 digits total
  const whatsApp = /^(\+628|0)8[0-9]{8,12}$/.test(cleaned.replace(/^\+/, ''))
  // Email pattern
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)
  return whatsApp || email
}

function sendToCRM (data) {
  const submitBtn = form?.querySelector('button[type="submit"]')
  if (submitBtn) submitBtn.disabled = true
  formStatus.textContent = "Mengirim permintaan…"
  // Placeholder for real endpoint - replace with your API URL
  const endpoint = 'https://api.example.com/contact'
  fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  })
    .then(res => res.ok ? res.json() : Promise.reject(new Error('HTTP ' + res.status)))
    .then(() => {
      formStatus.textContent = "Permintaan terkirim. Tim marketing akan menghubungi Anda dalam 24 jam."
      form.reset()
      if (interestSelect) interestSelect.value = ""
    })
    .catch(() => {
      formStatus.textContent = "Permintaan dicatat. Untuk respon cepat, hubungi WhatsApp kami: 0812-1234-5678"
    })
    .finally(() => {
      if (submitBtn) submitBtn.disabled = false
    })
}

form?.addEventListener("submit", (e) => {
  e.preventDefault()
  const name = form.elements.name
  const contact = form.elements.contact

  if (!name.value.trim()) {
    formStatus.textContent = "Nama belum diisi."
    name.focus()
    return
  }
  if (!contact.value.trim()) {
    formStatus.textContent = "Isi WhatsApp atau email supaya kami bisa menghubungi."
    contact.focus()
    return
  }

  // Validate format
  const contactClean = formatWA(contact.value.trim())
  if (!validateContact(contactClean)) {
    formStatus.textContent = "Format nomor WhatsApp atau email tidak valid. Contoh: 0812-1234-5678 atau nama@email.com"
    contact.focus()
    return
  }

  const chosen = form.elements.interest?.value || "Haven Township"
  const data = {
    name: name.value.trim(),
    contact: contactClean,
    interest: chosen,
    timestamp: new Date().toISOString()
  }

  // Send to real endpoint
  sendToCRM(data)
});

/* ---------------- boot ---------------- */

const yearEl = $("#year");
if (yearEl) yearEl.textContent = String(new Date().getFullYear());

let introPlayed = false;
function hideLoader() {
  loader?.classList.add("is-done");
  loader?.setAttribute("aria-hidden", "true");
  document.body.classList.remove("loading");
  if (!introPlayed) {
    introPlayed = true;
    // let the overlay fade first so the opening sweep is actually seen
    window.setTimeout(() => scene?.intro(), 240);
  }
}

requestAnimationFrame(() => {
  window.setTimeout(hideLoader, 420);
});

window.addEventListener("load", () => {
  window.setTimeout(hideLoader, 320);
});

initScene();

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    scene?.dispose();
    scene = null;
  });
}
