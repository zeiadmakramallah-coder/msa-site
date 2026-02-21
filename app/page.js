"use client";

import Image from "next/image";
import { useEffect } from "react";
import { setupDelegatedLiquidInteraction, shouldEnableRichEffects } from "../lib/ui-effects";

const teams = [
  {
    id: "aa-1",
    name: "Academic Aid",
    meta: "Guides, Anki, peer support, and academic resources.",
    accent: "aa",
    cta: "View team ->",
    aria: "Academic Aid team",
  },
  {
    id: "aa-2",
    name: "Academic Aid",
    meta: "Guides, Anki, peer support, and academic resources.",
    accent: "aa",
    cta: "View team ->",
    aria: "Academic Aid team",
  },
  {
    id: "aa-3",
    name: "Academic Aid",
    meta: "Guides, Anki, peer support, and academic resources.",
    accent: "aa",
    cta: "View team ->",
    aria: "Academic Aid team",
  },
  {
    id: "events-1",
    name: "Events",
    meta: "From planning to execution, we run the big moments.",
    accent: "events",
    cta: "View team ->",
    aria: "Events team",
  },
  {
    id: "treasury-1",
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

    const cleanups = [];
    cleanups.push(
      setupDelegatedLiquidInteraction(["#photogallery", ".nav a", ".team-card"]),
    );

    const canUseParallax =
      shouldEnableRichEffects() &&
      window.matchMedia &&
      window.matchMedia("(min-width: 900px)").matches;
    if (!canUseParallax) {
      hero.style.setProperty("--parallax", "0px");
      return () => cleanups.forEach((fn) => fn());
    }

    let ticking = false;
    let heroVisible = true;
    let rafId = 0;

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
      if (!heroVisible || ticking) return;
      ticking = true;
      rafId = window.requestAnimationFrame(update);
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    cleanups.push(() => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    });

    if ("IntersectionObserver" in window) {
      const observer = new IntersectionObserver(
        (entries) => {
          heroVisible = Boolean(entries[0]?.isIntersecting);
          if (heroVisible) onScroll();
        },
        { rootMargin: "200px 0px" },
      );
      observer.observe(hero);
      cleanups.push(() => observer.disconnect());
    }

    onScroll();

    return () => cleanups.forEach((fn) => fn());
  }, []);

  return (
    <div className="page">
      <section className="hero" id="photogallery" aria-label="Recent event highlight">
        <div className="hero-media" aria-hidden="true">
          <Image
            src="/DSC09697.jpg"
            alt=""
            fill
            sizes="100vw"
            priority
            quality={68}
            style={{ objectFit: "cover", objectPosition: "center" }}
          />
        </div>
        <div className="_edge" aria-hidden="true" />
        <div className="_noise" aria-hidden="true" />
        <p className="label">Our Event Archive</p>
        <p className="title">One Size Fails Most</p>
        <p className="subtitle">Academic Aid</p>
        <p className="date">29/1/2026 • Explore full archive in Gallery</p>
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
                key={team.id}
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
