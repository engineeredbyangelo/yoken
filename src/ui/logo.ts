/**
 * The Yoken wordmark. Each line gets one color from GRADIENT (top → bottom).
 * install.sh prints the same art. Keep them in sync if you change it.
 */
export const LOGO = [
  "██╗   ██╗ ██████╗ ██╗  ██╗███████╗███╗   ██╗",
  "╚██╗ ██╔╝██╔═══██╗██║ ██╔╝██╔════╝████╗  ██║",
  " ╚████╔╝ ██║   ██║█████╔╝ █████╗  ██╔██╗ ██║",
  "  ╚██╔╝  ██║   ██║██╔═██╗ ██╔══╝  ██║╚██╗██║",
  "   ██║   ╚██████╔╝██║  ██╗███████╗██║ ╚████║",
  "   ╚═╝    ╚═════╝ ╚═╝  ╚═╝╚══════╝╚═╝  ╚═══╝",
];

export const LOGO_WIDTH = Math.max(...LOGO.map((l) => l.length));

/** Cyan → indigo → violet. */
export const GRADIENT = ["#22d3ee", "#38bdf8", "#60a5fa", "#818cf8", "#a78bfa", "#c084fc"];

export const TAGLINE = "An open source harness that helps humans work better with AI agents.";
