import '@/global.css';

import { Platform } from 'react-native';

// Farben der PWA (Version 2): Lila statt Schwarz als Grundfläche. Es gibt nur dieses eine Schema.
const PwaColors = {
  text: '#ffffff',
  textSecondary: '#d8dfd4',
  background: '#32175a',
  /** Karten */
  backgroundElement: 'rgba(255, 255, 255, 0.08)',
  /** gedrückt, Trennlinien */
  backgroundSelected: 'rgba(255, 255, 255, 0.14)',
  border: 'rgba(255, 255, 255, 0.22)',
  /** Buttons und Flächen */
  accent: '#35185a',
  /** Hintergrund des Folgen-Dialogs */
  sheet: '#35185a',
  cardBorder: 'rgba(255, 255, 255, 0.18)',
  /** gesehene Folgen in der Liste */
  viewed: 'rgba(53, 24, 90, 0.35)',
  viewedBorder: 'rgba(255, 255, 255, 0.28)',
  /** Eingabefelder */
  input: 'rgba(16, 22, 18, 0.55)',
  inputBorder: 'rgba(244, 241, 232, 0.28)',
  /** Navigationsleiste (Pille) und Symbole darin */
  nav: '#a276cf',
  navIcon: '#2e1456',
  /** Statistik-Menü und Profilbild-Ring auf der Profilseite */
  menu: '#9f75ce',
  /** noch nicht gesehene Folgen in der Liste: dunkles Anthrazit, Schrift bleibt weiß */
  unrated: '#1c1b21',
  unratedBorder: 'rgba(255, 255, 255, 0.12)',
  /** Bedienfeld auf der Social-Seite */
  panel: '#5a4079',
  /** dunkle Schrift auf hellem Lila (Freundeskarten) */
  onNav: '#291344',
  onAccent: '#ffffff',
  danger: '#ff9b9b',
} as const;

export const Colors = { light: PwaColors, dark: PwaColors } as const;

export type ThemeColor = keyof typeof PwaColors;

/** Futura wie in der PWA: "Black" für Überschriften und Buttons, "Light" für Fließtext; "hand" für Post-its. */
export const Fonts = {
  black: 'FuturaBlack',
  light: 'FuturaLight',
  hand: 'Caveat',
  mono: Platform.select({ ios: 'ui-monospace', web: 'var(--font-mono)', default: 'monospace' }),
} as const;

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const MaxContentWidth = 800;
