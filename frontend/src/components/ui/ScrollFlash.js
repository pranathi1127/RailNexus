import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { revealSound } from "../../lib/revealSound";

/**
 * Tracks whether a section container is visible in the viewport so every
 * line and word inside triggers its slow sequential flash-sweep reveal on arrival.
 */
const SectionRevealContext = createContext(true);

export function RevealSection({
  as: Tag = "section",
  className = "",
  children,
  resetKey,
  ...rest
}) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    setVisible(false);
    const el = ref.current;
    if (!el) return undefined;

    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return undefined;
    }

    let scrollCheck = null;
    const clearScrollCheck = () => {
      if (scrollCheck) {
        window.removeEventListener("scroll", scrollCheck);
        scrollCheck = null;
      }
    };

    const tryReveal = (target) => {
      const isHeroConsole = target.classList.contains("hero-console");
      const style = typeof window !== "undefined" ? window.getComputedStyle(target) : null;
      const isHiddenBehindHero =
        !isHeroConsole &&
        style &&
        (style.visibility === "hidden" || parseFloat(style.opacity || "1") <= 0.05);
      if (isHiddenBehindHero) {
        if (!scrollCheck && typeof window !== "undefined") {
          scrollCheck = () => {
            const rect = target.getBoundingClientRect();
            if (rect.top < window.innerHeight && rect.bottom > 0) {
              tryReveal(target);
            }
          };
          window.addEventListener("scroll", scrollCheck, { passive: true });
        }
        return false;
      }
      clearScrollCheck();
      setVisible(true);
      if (!isHeroConsole) {
        revealSound.playLineTick(0);
      }
      observer.unobserve(target);
      return true;
    };

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            tryReveal(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: "0px 0px -16px 0px" }
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
      clearScrollCheck();
    };
  }, [resetKey]);

  return (
    <SectionRevealContext.Provider value={visible}>
      <Tag
        ref={ref}
        className={`reveal-section ${visible ? "is-revealed" : ""} ${className}`.trim()}
        {...rest}
      >
        {children}
      </Tag>
    </SectionRevealContext.Provider>
  );
}

/**
 * Renders text word-by-word with a slow, sequential phosphor flash sweep
 * triggered when the enclosing RevealSection arrives in the viewport.
 * Use baseDelayMs to chain multiple lines one after another.
 */
export function FlashText({
  text,
  className = "",
  baseDelayMs = 0,
  stepMs = 78,
  maxDelayMs = 1350,
  as: Tag = "span",
  ...rest
}) {
  const revealed = useContext(SectionRevealContext);
  const safeText = String(text ?? "");
  const words = safeText.split(/(\s+)/);
  let wordIndex = 0;

  return (
    <Tag
      className={`flash-phrase ${revealed ? "is-active" : ""} ${className}`.trim()}
      aria-label={safeText}
      {...rest}
    >
      {words.map((token, idx) => {
        if (/^\s+$/.test(token)) {
          return <React.Fragment key={idx}>{token}</React.Fragment>;
        }
        const delay = Math.min(baseDelayMs + maxDelayMs, baseDelayMs + wordIndex * stepMs);
        wordIndex += 1;
        return (
          <span
            key={idx}
            aria-hidden="true"
            className="flash-word"
            style={{ "--flash-delay": `${delay}ms` }}
          >
            {token}
          </span>
        );
      })}
    </Tag>
  );
}
