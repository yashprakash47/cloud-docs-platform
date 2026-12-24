export const EASE_OUT_EXPO = [0.22, 1, 0.36, 1] as const;

export const DURATION = {
  fast: 0.14,
  base: 0.24,
  slow: 0.45,
} as const;

export const TRANSITION_FAST = {
  duration: DURATION.fast,
  ease: EASE_OUT_EXPO,
} as const;

export const TRANSITION_BASE = {
  duration: DURATION.base,
  ease: EASE_OUT_EXPO,
} as const;

export const TRANSITION_SLOW = {
  duration: DURATION.slow,
  ease: EASE_OUT_EXPO,
} as const;

export const BACKDROP_MOTION = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
  transition: TRANSITION_FAST,
} as const;

export const MODAL_MOTION = {
  initial: { opacity: 0, scale: 0.96, y: 8 },
  animate: { opacity: 1, scale: 1, y: 0 },
  exit: { opacity: 0, scale: 0.96, y: 8 },
  transition: TRANSITION_BASE,
} as const;

export const DRAWER_MOTION = {
  initial: { opacity: 0, x: 28 },
  animate: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: 28 },
  transition: TRANSITION_BASE,
} as const;

export const TOAST_MOTION = {
  initial: { opacity: 0, y: 12, scale: 0.96 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: 8, scale: 0.96 },
  transition: TRANSITION_BASE,
} as const;

export const LIST_CROSSFADE_MOTION = {
  initial: { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -4 },
  transition: TRANSITION_FAST,
} as const;

export const SCROLL_REVEAL_VIEWPORT = {
  once: true,
  amount: 0.2,
} as const;
