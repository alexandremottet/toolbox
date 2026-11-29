const v = (name) => `rgb(var(--bana-${name}) / <alpha-value>)`

module.exports = {
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        bg: v('bg'),
        fg: v('fg'),
        muted: v('muted'),
        subtle: v('subtle'),
        card: v('card'),
        line: v('line'),
        sidebar: v('sidebar'),
        accent: { DEFAULT: v('accent'), fg: v('accent-fg') },
        up: v('up'),
        down: v('down'),
        warn: v('warn'),
        hero: { DEFAULT: v('hero'), fg: v('hero-fg') },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 1px 2px rgb(0 0 0 / 0.04), 0 4px 16px rgb(0 0 0 / 0.06)',
        pill: '0 1px 2px rgb(0 0 0 / 0.05), 0 8px 24px rgb(0 0 0 / 0.07)',
      },
      borderRadius: { '2xl': '1rem', '3xl': '1.5rem' },
    },
  },
}
