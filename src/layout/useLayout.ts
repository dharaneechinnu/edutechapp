import { type DimensionValue, Platform, useWindowDimensions } from 'react-native';

/** Laptop and desktop widths: sidebar navigation instead of the bottom tab bar. */
export const WIDE = 1024;
/** From here the sidebar shows labels; between WIDE and FULL it is an icon rail. */
export const FULL = 1280;
/** Reading width for page content on wide screens. */
export const CONTENT_MAX = 1120;
/** Tablets (and phones in landscape) keep the mobile layout, centred at this width. */
export const TABLET = 640;
export const TABLET_MAX = 720;
/** Column width for list, form and detail pages (settings, notifications, certificates…). */
export const NARROW = 760;

/**
 * One source of truth for responsive layout. Phones (and the web on a phone) get the mobile layout unchanged;
 * wide windows get the sidebar, centred content and multi-column grids.
 */
export function useLayout() {
  const { width, height } = useWindowDimensions();
  const wide = width >= WIDE;
  return {
    width,
    height,
    wide,
    /** Sidebar with labels (true) or icon rail (false). Only meaningful when wide. */
    full: width >= FULL,
    /** Columns for course and card grids. */
    cols: width >= FULL ? 4 : wide ? 3 : width >= 640 ? 3 : 2,
    /** Horizontal page padding. */
    gutter: wide ? 32 : 20,
  };
}

/**
 * Width for one cell in a wrapping row with `gap` px between `cols` cells.
 * Exact on the web (CSS calc); on native a percentage that leaves about 3% per gap.
 */
export const cell = (cols: number, gap: number): DimensionValue =>
  Platform.OS === 'web' ? (`calc((100% - ${gap * (cols - 1)}px) / ${cols})` as DimensionValue) : `${(100 - (cols - 1) * 3.5) / cols}%`;
