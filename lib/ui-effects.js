export function shouldEnableRichEffects() {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return false;
  }

  if (typeof navigator !== "undefined" && navigator.connection?.saveData) {
    return false;
  }

  return window.matchMedia("(hover: hover) and (pointer: fine)").matches;
}

export function setupDelegatedLiquidInteraction(selectors) {
  if (typeof document === "undefined" || !shouldEnableRichEffects()) {
    return () => {};
  }

  const selectorText = Array.isArray(selectors) ? selectors.join(", ") : selectors;
  if (!selectorText) return () => {};

  let activeTarget = null;
  let latestPointerEvent = null;
  let frameId = 0;

  function resolveTarget(node) {
    if (!(node instanceof Element)) return null;
    return node.closest(selectorText);
  }

  function updateLighting() {
    frameId = 0;
    if (!activeTarget || !latestPointerEvent) return;

    const rect = activeTarget.getBoundingClientRect();
    const x = ((latestPointerEvent.clientX - rect.left) / Math.max(1, rect.width)) * 100;
    const y = ((latestPointerEvent.clientY - rect.top) / Math.max(1, rect.height)) * 100;
    activeTarget.style.setProperty("--lx", `${x.toFixed(2)}%`);
    activeTarget.style.setProperty("--ly", `${y.toFixed(2)}%`);
  }

  function scheduleLightingUpdate(event) {
    latestPointerEvent = event;
    if (frameId) return;
    frameId = window.requestAnimationFrame(updateLighting);
  }

  function onPointerOver(event) {
    const target = resolveTarget(event.target);
    if (!target) return;
    activeTarget = target;
    scheduleLightingUpdate(event);
  }

  function onPointerOut(event) {
    if (!activeTarget) return;
    const target = resolveTarget(event.target);
    if (target !== activeTarget) return;
    const nextTarget = resolveTarget(event.relatedTarget);
    if (nextTarget === activeTarget) return;
    activeTarget = null;
  }

  function onPointerMove(event) {
    if (!activeTarget) return;
    scheduleLightingUpdate(event);
  }

  function onPointerDown(event) {
    const target = resolveTarget(event.target);
    if (!target) return;
    target.classList.remove("glass-wobble");
    void target.offsetWidth;
    target.classList.add("glass-wobble");
  }

  function onAnimationEnd(event) {
    const target = resolveTarget(event.target);
    if (!target || event.animationName !== "wobbleGlass") return;
    target.classList.remove("glass-wobble");
  }

  document.addEventListener("pointerover", onPointerOver, { passive: true });
  document.addEventListener("pointerout", onPointerOut, { passive: true });
  document.addEventListener("pointerdown", onPointerDown);
  document.addEventListener("animationend", onAnimationEnd);
  window.addEventListener("pointermove", onPointerMove, { passive: true });

  return () => {
    document.removeEventListener("pointerover", onPointerOver);
    document.removeEventListener("pointerout", onPointerOut);
    document.removeEventListener("pointerdown", onPointerDown);
    document.removeEventListener("animationend", onAnimationEnd);
    window.removeEventListener("pointermove", onPointerMove);
    if (frameId) window.cancelAnimationFrame(frameId);
  };
}
