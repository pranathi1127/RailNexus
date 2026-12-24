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

export const IconGrid = (p) => (
  <Svg {...p}>
    <rect x="3" y="3" width="7" height="7" />
    <rect x="14" y="3" width="7" height="7" />
    <rect x="3" y="14" width="7" height="7" />
    <rect x="14" y="14" width="7" height="7" />
  </Svg>
);

export const IconRoute = (p) => (
  <Svg {...p}>
    <path d="M4 18h4l8-12h4" />
    <circle cx="4" cy="18" r="1.5" />
    <circle cx="20" cy="6" r="1.5" />
    <path d="M4 6h4M16 18h4" />
  </Svg>
);

export const IconTimeline = (p) => (
  <Svg {...p}>
    <path d="M3 5h18M3 19h18" />
    <rect x="4" y="8" width="9" height="3" />
    <rect x="11" y="13" width="9" height="3" />
  </Svg>
);

export const IconPulse = (p) => (
  <Svg {...p}>
    <path d="M2 12h4l3-7 4 14 3-7h6" />
  </Svg>
);

export const IconShield = (p) => (
  <Svg {...p}>
    <path d="M12 3l8 3v6c0 4.5-3.4 7.8-8 9-4.6-1.2-8-4.5-8-9V6l8-3z" />
    <path d="M8.5 12l2.3 2.3L15.8 9" />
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

export const IconSun = (p) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1" />
  </Svg>
);

export const IconMoon = (p) => (
  <Svg {...p}>
    <path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z" />
  </Svg>
);

export const IconDisplay = (p) => (
  <Svg {...p}>
    <rect x="3" y="4" width="18" height="12" />
    <path d="M8 20h8M12 16v4" />
  </Svg>
);

export const IconReset = (p) => (
  <Svg {...p}>
    <path d="M4 12a8 8 0 1 1 2.3 5.6" />
    <path d="M4 7v5h5" />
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
