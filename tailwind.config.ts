import type { Config } from 'tailwindcss';
export default {
  content: ['./app/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: { ink: '#1B1229', plum: '#2B1E40', coral: 'rgb(var(--c-coral) / <alpha-value>)', gold: '#FFD58A', lilac: '#EADCFF',
        // готовые «приглушённые» оттенки текста: контраст ≥ 4.5:1 на фоне приложения
        muted: 'rgb(234 220 255 / 0.72)',
        subtle: 'rgb(234 220 255 / 0.6)',
      },
      fontFamily: { sans: ['var(--f-ui)', 'sans-serif'], hand: ['var(--f-hand)', 'cursive'] },
    },
  },
} satisfies Config;
