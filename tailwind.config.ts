import type { Config } from 'tailwindcss';
export default {
  content: ['./app/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: { ink: '#1B1229', plum: '#2B1E40', coral: '#FF7A93', gold: '#FFD58A', lilac: '#EADCFF' },
      fontFamily: { sans: ['var(--f-ui)', 'sans-serif'], hand: ['var(--f-hand)', 'cursive'] },
    },
  },
} satisfies Config;
