// Colours from the web app's globals.css, one set per theme.
export const THEMES = {
  light: {
    bg: "#f3f5f9", panel: "#ffffff", line: "#d9e0eb", fg: "#0b1324", soft: "#37425b",
    sun: "#0a7a64", sky: "#5642d6", coral: "#c2223c", ink: "#ffffff",
  },
  dark: {
    bg: "#070b14", panel: "#0e1424", line: "#34436a", fg: "#f3f6fc", soft: "#bcc6dc",
    sun: "#4fe3c1", sky: "#b3a6ff", coral: "#ff7a8e", ink: "#032019",
  },
  contrast: {
    bg: "#000000", panel: "#000000", line: "#ffffff", fg: "#ffffff", soft: "#ffffff",
    sun: "#ffe600", sky: "#5ee7ff", coral: "#ff7b7b", ink: "#000000",
  },
};

// Atkinson Hyperlegible: designed for low-vision readers.
export const FONT = {
  regular: "AtkinsonHyperlegible_400Regular",
  bold: "AtkinsonHyperlegible_700Bold",
};
