import type { Config } from 'tailwindcss';

/**
 * The theme is a thin shell over the CSS custom properties in globals.css.
 * Nothing here invents a colour: every utility resolves to a token, so a dark
 * band (`.on-dark`) re-points the same utilities without touching components.
 */
const config: Config = {
  darkMode: ['class'],
  content: ['./src/**/*.{ts,tsx,mdx}'],
  theme: {
    container: {
      center: true,
      padding: { DEFAULT: '1.25rem', md: '2rem', xl: '2.5rem' },
      screens: { '2xl': '1240px' },
    },
    extend: {
      colors: {
        background: 'var(--background)',
        foreground: 'var(--foreground)',

        border: 'var(--border)',
        input: 'var(--input)',
        ring: 'var(--ring)',

        card: { DEFAULT: 'var(--card)', foreground: 'var(--card-foreground)' },
        popover: { DEFAULT: 'var(--popover)', foreground: 'var(--popover-foreground)' },

        primary: {
          DEFAULT: 'var(--primary)',
          foreground: 'var(--primary-foreground)',
          soft: 'var(--primary-soft)',
        },
        action: {
          DEFAULT: 'var(--action)',
          foreground: 'var(--action-foreground)',
          hover: 'var(--action-hover)',
        },
        secondary: { DEFAULT: 'var(--secondary)', foreground: 'var(--secondary-foreground)' },
        muted: { DEFAULT: 'var(--muted)', foreground: 'var(--muted-foreground)' },
        accent: { DEFAULT: 'var(--accent)', foreground: 'var(--accent-foreground)' },

        info: { DEFAULT: 'var(--info)', foreground: 'var(--info-foreground)', soft: 'var(--info-soft)' },
        success: { DEFAULT: 'var(--success)', foreground: 'var(--success-foreground)', soft: 'var(--success-soft)' },
        warning: { DEFAULT: 'var(--warning)', foreground: 'var(--warning-foreground)', soft: 'var(--warning-soft)' },
        destructive: {
          DEFAULT: 'var(--destructive)',
          foreground: 'var(--destructive-foreground)',
          soft: 'var(--destructive-soft)',
        },

        /* Raw palette, for illustration and one-off art only. */
        ink: {
          950: 'var(--c-ink-950)',
          900: 'var(--c-ink-900)',
          850: 'var(--c-ink-850)',
          800: 'var(--c-ink-800)',
          700: 'var(--c-ink-700)',
          600: 'var(--c-ink-600)',
          500: 'var(--c-ink-500)',
        },
        paper: {
          DEFAULT: 'var(--c-paper)',
          raised: 'var(--c-paper-raised)',
          sunk: 'var(--c-paper-sunk)',
        },
        brand: {
          900: 'var(--c-brand-900)',
          800: 'var(--c-brand-800)',
          700: 'var(--c-brand-700)',
          600: 'var(--c-brand-600)',
          500: 'var(--c-brand-500)',
        },
        mint: {
          100: 'var(--c-mint-100)',
          500: 'var(--c-mint-500)',
          600: 'var(--c-mint-600)',
          700: 'var(--c-mint-700)',
        },
        amber: { 100: 'var(--c-amber-100)', 500: 'var(--c-amber-500)', 600: 'var(--c-amber-600)', 700: 'var(--c-amber-700)' },
        sky: { 100: 'var(--c-sky-100)', 500: 'var(--c-sky-500)', 700: 'var(--c-sky-700)' },
      },
      borderRadius: {
        xs: 'var(--r-xs)',
        sm: 'var(--r-sm)',
        md: 'var(--r-md)',
        lg: 'var(--r-lg)',
        xl: 'var(--r-xl)',
        pill: 'var(--r-pill)',
      },
      fontFamily: {
        sans: ['var(--font-sans)'],
      },
      boxShadow: {
        sm: 'var(--shadow-sm)',
        card: 'var(--shadow-sm)',
        md: 'var(--shadow-md)',
        pop: 'var(--shadow-md)',
        lg: 'var(--shadow-lg)',
      },
      maxWidth: {
        prose: '68ch',
        measure: '46ch',
      },
      transitionTimingFunction: {
        out: 'cubic-bezier(0.22, 1, 0.36, 1)',
        inout: 'cubic-bezier(0.65, 0.05, 0.36, 1)',
      },
      transitionDuration: {
        1: '140ms',
        2: '280ms',
        3: '560ms',
      },
      keyframes: {
        'fade-in': { from: { opacity: '0', transform: 'translateY(6px)' }, to: { opacity: '1', transform: 'none' } },
        'slide-up': { from: { opacity: '0', transform: 'translateY(14px)' }, to: { opacity: '1', transform: 'none' } },
      },
      animation: {
        'fade-in': 'fade-in 240ms cubic-bezier(0.22,1,0.36,1)',
        'slide-up': 'slide-up 420ms cubic-bezier(0.22,1,0.36,1)',
      },
    },
  },
  plugins: [],
};

export default config;
