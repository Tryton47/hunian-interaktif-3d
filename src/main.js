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

const dock = $("#zoneDock");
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

function syncDock(id) {
  $$("[data-zone]", dock).forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.zone === id);
    if (btn.dataset.zone === id) btn.setAttribute("aria-current", "true");
    else btn.removeAttribute("aria-current");
  });
}

/* ---------------- selection ---------------- */

function selectZone(id, opts = {}) {
  const zone = ZONE_MAP[id];
  if (!zone) return;

  activeId = id;
  openPanel(zone);
  syncDock(id);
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
  syncDock(null);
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
        tip.innerHTML = `${zone.short}<span>${zone.index}</span>`;
        tip.style.left = `${canvasRect.left - heroRect.left + pointer.x}px`;
        tip.style.top = `${canvasRect.top - heroRect.top + pointer.y}px`;
        tip.classList.add("is-visible");
      },
      onMarkers(list) {
        for (const m of list) {
          const el = markerEls.get(m.id);
          if (!el) continue;
          el.style.left = `${m.x}%`;
          el.style.top = `${m.y}%`;
          el.classList.toggle("is-visible", m.visible);
          el.classList.toggle("is-active", m.active);
        }
      },
      onFocusChange(zone) {
        activeId = zone ? zone.id : null;
        syncDock(activeId);
      },
    });
  } catch (error) {
    console.warn("Masterplan 3D tidak dapat dimuat:", error);
    scene = null;
    $$(".marker").forEach((el) => el.classList.add("is-visible"));
  }
}

/* ---------------- interactions ---------------- */

$$("[data-zone]", dock).forEach((btn) => {
  btn.addEventListener("click", () => selectZone(btn.dataset.zone));
});

markerEls.forEach((el, id) => {
  el.addEventListener("click", () => selectZone(id));
  el.addEventListener("mouseenter", () => {
    const zone = ZONE_MAP[id];
    if (!zone || !tip) return;
    const heroRect = hero.getBoundingClientRect();
    const rect = el.getBoundingClientRect();
    tip.innerHTML = `${zone.short}<span>${zone.index}</span>`;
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
  else if (panel?.classList.contains("is-open")) closePanel();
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

/* ---------------- reveal + counters ---------------- */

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

function animateCount(el) {
  const target = Number(el.dataset.count);
  if (!Number.isFinite(target)) return;
  if (reduceMotion) {
    el.textContent = target.toLocaleString("id-ID");
    return;
  }
  const duration = 1500;
  const start = performance.now();
  const tick = (now) => {
    const p = Math.min((now - start) / duration, 1);
    const eased = 1 - Math.pow(1 - p, 3);
    el.textContent = Math.round(target * eased).toLocaleString("id-ID");
    if (p < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

const countObserver = new IntersectionObserver(
  (entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      animateCount(entry.target);
      countObserver.unobserve(entry.target);
    }
  },
  { threshold: 0.5 },
);

$$("[data-count]").forEach((el) => countObserver.observe(el));

/* ---------------- cursor + magnetic ---------------- */

if (finePointer && !reduceMotion) {
  document.body.classList.add("has-cursor");

  const dot = $(".cursor__dot");
  const ring = $(".cursor__ring");
  const target = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  const ringPos = { ...target };

  window.addEventListener(
    "pointermove",
    (e) => {
      target.x = e.clientX;
      target.y = e.clientY;
      if (dot) dot.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
      const hot = e.target?.closest?.("a, button, select, input, textarea, [data-magnetic]");
      $(".cursor")?.classList.toggle("is-hover", Boolean(hot));
    },
    { passive: true },
  );

  const loop = () => {
    ringPos.x += (target.x - ringPos.x) * 0.18;
    ringPos.y += (target.y - ringPos.y) * 0.18;
    if (ring) ring.style.transform = `translate3d(${ringPos.x}px, ${ringPos.y}px, 0)`;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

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

form?.addEventListener("submit", (e) => {
  e.preventDefault();
  const name = form.elements.name;
  const contact = form.elements.contact;

  if (!name.value.trim()) {
    formStatus.textContent = "Nama belum diisi.";
    name.focus();
    return;
  }
  if (!contact.value.trim()) {
    formStatus.textContent = "Isi WhatsApp atau email supaya kami bisa menghubungi.";
    contact.focus();
    return;
  }

  const chosen = form.elements.interest?.value || "Haven Township";
  formStatus.textContent = `Terima kasih, ${name.value.trim().split(" ")[0]}. Permintaan untuk ${chosen} sudah kami catat — tim marketing akan menghubungi ${contact.value.trim()} dalam 1×24 jam.`;
  form.reset();
  if (interestSelect) interestSelect.value = "Cozy Kost";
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

initScene();

requestAnimationFrame(() => {
  window.setTimeout(hideLoader, 420);
});

window.addEventListener("load", () => {
  window.setTimeout(hideLoader, 320);
});

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    scene?.dispose();
    scene = null;
  });
}
