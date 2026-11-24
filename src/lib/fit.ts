import { useWindowDimensions } from 'react-native';

// Screens come in every size: a small iPhone, an iPad in a split view, an iPad
// Pro turned sideways. Big fixed heights become clamps against the window.
export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
export const COLUMN = 560;

export function useFit() {
  const { width, height } = useWindowDimensions();
  return {
    w: width,
    h: height,
    /** The content column's width (screens centre a 560 column on wide windows). */
    col: Math.min(width, COLUMN),
    short: height < 720,
    wide: width >= 900,
    /** A height that is `share` of the window, never smaller than `lo` or taller than `hi`. */
    tall: (share: number, lo: number, hi: number) => Math.round(clamp(height * share, lo, hi)),
  };
}
