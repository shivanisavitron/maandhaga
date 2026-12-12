import type { ThemeColors } from '../types/site'

/** theme.colors key -> the CSS variable Tailwind's utilities read (src/index.css @theme). */
export const THEME_VARIABLES: Record<keyof ThemeColors, string> = {
  white: '--color-brand-white',
  beige: '--color-beige',
  nude: '--color-nude',
  charcoal: '--color-charcoal',
  muted: '--color-muted',
}

const HEX = /^#[0-9a-f]{6}$/i

/** Applies the CMS palette to `:root`. Invalid values are ignored so a bad setting can never break the page. */
export function applyTheme(colors: Partial<ThemeColors> | undefined, root: HTMLElement = document.documentElement): void {
  for (const key of Object.keys(THEME_VARIABLES) as (keyof ThemeColors)[]) {
    const value = colors?.[key]
    if (typeof value === 'string' && HEX.test(value)) root.style.setProperty(THEME_VARIABLES[key], value)
    else root.style.removeProperty(THEME_VARIABLES[key])
  }
}
