import type { Config } from 'tailwindcss';

// Semantic colour tokens (values live in src/app/globals.css as RGB triplets).
const token = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        background: token('background'),
        foreground: token('foreground'),
        card: token('card'),
        muted: token('muted'),
        'muted-foreground': token('muted-foreground'),
        border: token('border'),
        primary: token('primary'),
        'primary-foreground': token('primary-foreground'),
        accent: token('accent'),
        'accent-foreground': token('accent-foreground'),
        success: token('success'),
        'success-soft': token('success-soft'),
        warning: token('warning'),
        'warning-soft': token('warning-soft'),
        destructive: token('destructive'),
        'destructive-soft': token('destructive-soft'),
        ring: token('ring'),
      },
      fontFamily: {
        // System stack: zero font downloads, covers Devanagari on every phone.
        sans: [
          'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'Noto Sans', 'Noto Sans Devanagari',
          'Helvetica Neue', 'Arial', 'sans-serif',
        ],
      },
      borderRadius: { xl: '0.875rem', '2xl': '1.125rem' },
    },
  },
  plugins: [],
};

export default config;
