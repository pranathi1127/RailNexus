import React, { useEffect, useState } from "react";
import { IconDisplay, IconMoon, IconSun } from "./Icons";

const STORAGE_KEY = "color-scheme";

function getStoredScheme() {
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    return val === "light" || val === "dark" || val === "system" ? val : "dark";
  } catch (_) {
    return "dark";
  }
}

function applyScheme(mode) {
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.content = mode === "system" ? "light dark" : mode;
  }
  try {
    if (mode === "dark") {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, mode);
    }
  } catch (_) {
    // ignore storage errors
  }
}

export function useThemeScheme() {
  const [scheme, setScheme] = useState(getStoredScheme);
  const [resolvedDark, setResolvedDark] = useState(() => {
    const stored = getStoredScheme();
    if (stored === "light") return false;
    if (stored === "dark") return true;
    return typeof window !== "undefined" && window.matchMedia
      ? window.matchMedia("(prefers-color-scheme: dark)").matches
      : true;
  });

  useEffect(() => {
    applyScheme(scheme);
    if (typeof window === "undefined" || !window.matchMedia) {
      return undefined;
    }
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => {
      if (scheme === "dark") setResolvedDark(true);
      else if (scheme === "light") setResolvedDark(false);
      else setResolvedDark(mq.matches);
    };
    update();
    if (mq.addEventListener) {
      mq.addEventListener("change", update);
    }

    const onStorage = (e) => {
      if (e.key === STORAGE_KEY) {
        const next = getStoredScheme();
        setScheme(next);
        applyScheme(next);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      if (mq.removeEventListener) {
        mq.removeEventListener("change", update);
      }
      window.removeEventListener("storage", onStorage);
    };
  }, [scheme]);

  return { scheme, setScheme, resolvedDark };
}

export function ThemeToggle({ scheme, onChange }) {
  return (
    <div className="theme-switch" role="group" aria-label="Color theme preference">
      <button
        type="button"
        aria-pressed={scheme === "system"}
        onClick={() => onChange("system")}
        title="Follow system appearance"
      >
        <IconDisplay size={13} />
        <span>Auto</span>
      </button>
      <button
        type="button"
        aria-pressed={scheme === "light"}
        onClick={() => onChange("light")}
        title="Light operations desk theme"
      >
        <IconSun size={13} />
        <span>Light</span>
      </button>
      <button
        type="button"
        aria-pressed={scheme === "dark"}
        onClick={() => onChange("dark")}
        title="Dark night-shift theme"
      >
        <IconMoon size={13} />
        <span>Dark</span>
      </button>
    </div>
  );
}
