"use client";

import { useEffect } from "react";

const teams = [
  {
    name: "Academic Aid",
    meta: "Guides, Anki, peer support, and academic resources.",
    accent: "aa",
    cta: "View team ->",
    aria: "Academic Aid team",
  },
  {
    name: "Academic Aid",
    meta: "Guides, Anki, peer support, and academic resources.",
    accent: "aa",
    cta: "View team ->",
    aria: "Academic Aid team",
  },
  {
    name: "Academic Aid",
    meta: "Guides, Anki, peer support, and academic resources.",
    accent: "aa",
    cta: "View team ->",
    aria: "Academic Aid team",
  },
  {
    name: "Events",
    meta: "From planning to execution, we run the big moments.",
    accent: "events",
    cta: "View team ->",
    aria: "Events team",
  },
  {
    name: "Treasury",
    meta: "Budgeting, sponsorships, and keeping things sustainable.",
    accent: "treasury",
    cta: "View team ->",
    aria: "Treasury team",
  },
];

export default function HomePage() {
  useEffect(() => {
    const hero = document.getElementById("photogallery");
    if (!hero) return undefined;

    const prefersReduced =
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return undefined;

    const cleanups = [];

    function setLightVars(el, ev) {
      const r = el.getBoundingClientRect();
      const x = ((ev.clientX - r.left) / Math.max(1, r.width)) * 100;
      const y = ((ev.clientY - r.top) / Math.max(1, r.height)) * 100;
      el.style.setProperty("--lx", `${x.toFixed(2)}%`);
      el.style.setProperty("--ly", `${y.toFixed(2)}%`);
    }

    function enableLiquidInteraction(el) {
      if (!el) return;

      const onPointerMove = (ev) => setLightVars(el, ev);
      const onPointerDown = () => {
        el.classList.remove("glass-wobble");
        void el.offsetWidth;
        el.classList.add("glass-wobble");
      };
      const onAnimationEnd = (ev) => {
        if (ev.animationName === "wobbleGlass") {
          el.classList.remove("glass-wobble");
        }
      };

      el.addEventListener("pointermove", onPointerMove, { passive: true });
      el.addEventListener("pointerdown", onPointerDown);
      el.addEventListener("animationend", onAnimationEnd);

      cleanups.push(() => {
        el.removeEventListener("pointermove", onPointerMove);
        el.removeEventListener("pointerdown", onPointerDown);
        el.removeEventListener("animationend", onAnimationEnd);
      });
    }

    let ticking = false;

    function update() {
      ticking = false;
      const rect = hero.getBoundingClientRect();
      const vh = window.innerHeight || 0;
      const mid = rect.top + rect.height / 2;
      const norm = (mid - vh / 2) / (vh / 2 || 1);
      const offset = Math.max(-180, Math.min(180, -norm * 140));

      hero.style.setProperty("--parallax", `${offset}px`);
      hero.style.setProperty("--ly", `${50 + offset / 10}%`);
    }

    function onScroll() {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(update);
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    cleanups.push(() => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    });

    update();

    document.querySelectorAll(".nav a").forEach(enableLiquidInteraction);
    document.querySelectorAll(".team-card").forEach(enableLiquidInteraction);
    enableLiquidInteraction(hero);

    return () => cleanups.forEach((fn) => fn());
  }, []);

  return (
    <div className="page">
      <nav className="nav" aria-label="Primary">
        <a href="#teams">Teams</a>
        <a href="#photogallery">Photo Gallery</a>
        <a href="#contact">Contact Us</a>
      </nav>
      <section className="hero" id="photogallery" aria-label="Recent event highlight">
        <div className="_edge" aria-hidden="true" />
        <div className="_noise" aria-hidden="true" />
        <p className="label">Our Recent Events!</p>
        <p className="title">One Size Fails Most</p>
        <p className="subtitle">Academic Aid</p>
        <p className="date">29/1/2026</p>
      </section>
      <section className="section" id="about">
        <div className="_noise" aria-hidden="true" />
        <h1>What is the MSA?</h1>
        <p>
          Lorem ipsum dolor sit amet consectetur adipisicing elit. Sit iure eos
          ipsa minima nostrum, quae natus unde expedita officia ipsam suscipit
          rerum corrupti obcaecati architecto vero explicabo culpa non pariatur?
          Lorem, ipsum dolor sit amet consectetur adipisicing elit. Asperiores
          itaque magnam incidunt iure odio eius aperiam fugit, nulla voluptatibus,
          blanditiis, facere dolore. Perferendis quae omnis dicta totam neque,
          alias laborum. Lorem ipsum dolor, sit amet consectetur adipisicing elit.
          Quaerat accusantium, tempore autem praesentium sapiente amet cupiditate
          ipsam vero accusamus consequuntur recusandae dignissimos at, distinctio,
          eligendi deserunt est eius. Odio, blanditiis? Lorem ipsum, dolor sit
          amet consectetur adipisicing elit. Doloribus ex modi delectus cum earum
          beatae, praesentium neque recusandae distinctio porro nobis atque quam
          quo! Autem, animi et. Delectus, nesciunt sapiente.
        </p>
      </section>

      <section className="section" id="teams">
        <div className="_noise" aria-hidden="true" />
        <h1>Teams</h1>
        <p>
          Pick a team to explore. This will later link to each team&apos;s page with
          members, resources, and recent work.
        </p>

        <div className="teams-scroll" aria-label="MSA teams">
          <div className="teams-grid">
            {teams.map((team) => (
              <a
                className="team-card"
                data-accent={team.accent}
                href="#"
                aria-label={team.aria}
                key={team.name}
              >
                <div className="_noise" aria-hidden="true" />
                <div className="top">
                  <div>
                    <h2 className="name">{team.name}</h2>
                    <p className="meta">{team.meta}</p>
                  </div>
                  <div className="logo" aria-hidden="true">
                    Logo
                  </div>
                </div>
                <div className="cta">{team.cta}</div>
              </a>
            ))}
          </div>
        </div>
      </section>

      <section className="section" id="contact">
        <div className="_noise" aria-hidden="true" />
        <h1>Contact Us</h1>
        <p>Coming soon.</p>
      </section>
    </div>
  );
}
