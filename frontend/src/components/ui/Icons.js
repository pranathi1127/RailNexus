import React from "react";

function Svg({ size = 16, strokeWidth = 1.65, className, children, style }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      className={className}
      style={{ flexShrink: 0, ...style }}
    >
      {children}
    </svg>
  );
}

/* Asymmetric signal-console frame mirroring the golden-ratio desk layout */
export const IconGrid = (p) => (
  <Svg {...p}>
    <rect x="3" y="3.5" width="18" height="17" />
    <path d="M3 9.5h18M13.5 9.5v11" />
    <rect x="5.5" y="5.8" width="5" height="1.6" fill="currentColor" stroke="none" />
  </Svg>
);

/* Railway turnout switchpoint: straight main line + diverging junction */
export const IconRoute = (p) => (
  <Svg {...p}>
    <path d="M2.5 16.5h19" />
    <path d="M7 16.5L15 7.5h6.5" />
    <rect x="17.5" y="6" width="3" height="3" fill="currentColor" stroke="none" />
    <path d="M5 14v5M12 14v5" />
  </Svg>
);

/* Interlocking Gantt possession bars on vertical clock hairlines */
export const IconTimeline = (p) => (
  <Svg {...p}>
    <path d="M4 4v16M12 4v16M20 4v16" opacity="0.45" />
    <rect x="4" y="6.5" width="9" height="3.2" fill="currentColor" stroke="none" />
    <rect x="9" y="12.5" width="11" height="3.2" />
  </Svg>
);

/* Orthogonal stepped delay-shift waveform (not a generic ECG pulse) */
export const IconPulse = (p) => (
  <Svg {...p}>
    <path d="M2.5 15.5h5v-7h5.5v10h4.5v-5h4" />
    <rect x="10.5" y="7" width="2.4" height="2.4" fill="currentColor" stroke="none" />
  </Svg>
);

/* Chamfered rail interlocking signal plate with key verification mark */
export const IconShield = (p) => (
  <Svg {...p}>
    <polygon points="8,3 16,3 21,8 21,16 16,21 8,21 3,16 3,8" />
    <path d="M8.5 12.2l2.6 2.6 4.7-5.4" />
  </Svg>
);

export const IconRail = (p) => (
  <Svg {...p}>
    <path d="M7 20l2.5-16M17 20l-2.5-16" />
    <path d="M5 17h14M6.5 13h11M7.5 9h9" />
  </Svg>
);

export const IconClose = (p) => (
  <Svg {...p}>
    <path d="M5 5l14 14M19 5L5 19" />
  </Svg>
);

export const IconMenu = (p) => (
  <Svg {...p}>
    <path d="M3 6h18M3 12h18M3 18h18" />
  </Svg>
);

/* Light mode: industrial beacon reticle (solid core + broken cardinal ring) */
export const IconSun = (p) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="3" fill="currentColor" stroke="none" />
    <path d="M12 3v3.5M12 17.5V21M3 12h3.5M17.5 12H21" />
    <path d="M7.5 7.5a6.4 6.4 0 0 1 9 0M16.5 16.5a6.4 6.4 0 0 1-9 0" strokeOpacity="0.65" />
  </Svg>
);

/* Dark mode: precision notched lunar eclipse disk */
export const IconMoon = (p) => (
  <Svg {...p}>
    <path
      d="M17.8 14.6A6.8 6.8 0 0 1 9.4 6.2a7.5 7.5 0 1 0 8.4 8.4z"
      fill="currentColor"
      stroke="none"
    />
    <path d="M16.5 4.5v3M15 6h3" />
  </Svg>
);

/* Auto / System mode: Braun-style split contrast dial */
export const IconDisplay = (p) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="7.5" />
    <path d="M12 4.5A7.5 7.5 0 0 1 12 19.5V4.5z" fill="currentColor" stroke="none" />
    <path d="M12 2v1.5M12 20.5V22" />
  </Svg>
);

/* Circular instrument recalibration arc */
export const IconReset = (p) => (
  <Svg {...p}>
    <path d="M4.5 12A7.5 7.5 0 1 0 6.8 6.6L4.5 9" />
    <path d="M4.5 4.5V9H9" />
  </Svg>
);

export const IconPlay = (p) => (
  <Svg {...p}>
    <polygon points="7,5 19,12 7,19" fill="currentColor" stroke="none" />
  </Svg>
);

export const IconAlert = (p) => (
  <Svg {...p}>
    <path d="M12 3l10 17H2L12 3z" />
    <path d="M12 9v5M12 17v.5" />
  </Svg>
);

export const IconPass = (p) => (
  <Svg {...p}>
    <rect x="3" y="3" width="18" height="18" />
    <path d="M7.5 12l3 3 6-6" />
  </Svg>
);

export const IconFail = (p) => (
  <Svg {...p}>
    <rect x="3" y="3" width="18" height="18" />
    <path d="M8.5 8.5l7 7M15.5 8.5l-7 7" />
  </Svg>
);

export const IconInfo = (p) => (
  <Svg {...p}>
    <rect x="3" y="3" width="18" height="18" />
    <path d="M12 10v7M12 7v.5" />
  </Svg>
);

export const IconLayers = (p) => (
  <Svg {...p}>
    <path d="M12 4l9 5-9 5-9-5 9-5z" />
    <path d="M3 13l9 5 9-5" />
  </Svg>
);

export const IconBolt = (p) => (
  <Svg {...p}>
    <path d="M13 2L4 14h7l-1 8 10-12h-7l0-8z" />
  </Svg>
);

export const IconPin = (p) => (
  <Svg {...p}>
    <path d="M12 21s7-6.2 7-11a7 7 0 0 0-14 0c0 4.8 7 11 7 11z" />
    <circle cx="12" cy="10" r="2.2" />
  </Svg>
);

export const IconSliders = (p) => (
  <Svg {...p}>
    <path d="M4 6h16M4 12h16M4 18h16" />
    <rect x="7" y="4" width="3" height="4" fill="currentColor" stroke="none" />
    <rect x="14" y="10" width="3" height="4" fill="currentColor" stroke="none" />
    <rect x="9" y="16" width="3" height="4" fill="currentColor" stroke="none" />
  </Svg>
);

export const IconSearch = (p) => (
  <Svg {...p}>
    <circle cx="10.5" cy="10.5" r="6" />
    <path d="M15.2 15.2L20 20" />
  </Svg>
);

export const IconBranch = (p) => (
  <Svg {...p}>
    <circle cx="6" cy="6" r="2" />
    <circle cx="6" cy="18" r="2" />
    <circle cx="18" cy="12" r="2" />
    <path d="M6 8v8M8 6h3c2.5 0 3 2.5 5 6" />
  </Svg>
);

export const IconUsers = (p) => (
  <Svg {...p}>
    <circle cx="9" cy="8" r="3" />
    <path d="M3 19c0-3.3 2.7-5 6-5s6 1.7 6 5" />
    <circle cx="17" cy="9" r="2.2" />
    <path d="M16 14c2.8 0 5 1.5 5 4.2" />
  </Svg>
);

export const IconClock = (p) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7v5l3.5 2" />
  </Svg>
);

export const IconCpu = (p) => (
  <Svg {...p}>
    <rect x="6" y="6" width="12" height="12" />
    <rect x="9.5" y="9.5" width="5" height="5" />
    <path d="M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3" />
  </Svg>
);

export const IconFlask = (p) => (
  <Svg {...p}>
    <path d="M9 3h6M10 3v6l-5 11h14l-5-11V3" />
    <path d="M7.5 15h9" />
  </Svg>
);

export const IconArrowRight = (p) => (
  <Svg {...p}>
    <path d="M4 12h15M13 6l6 6-6 6" />
  </Svg>
);

/* Official RAILNEXUS Compass Rose Brand Logo (orange #FE704B, celadon #C4D8C6, dark #3A3D3A) */
export function BrandLogo({ size = 22, className, style, decorative = true }) {
  return (
    <img
      src={`${process.env.PUBLIC_URL || ""}/logo.svg`}
      width={size}
      height={size}
      alt={decorative ? "" : "RAILNEXUS"}
      aria-hidden={decorative ? "true" : undefined}
      className={className}
      draggable="false"
      style={{ flexShrink: 0, display: "block", objectFit: "contain", ...style }}
    />
  );
}
