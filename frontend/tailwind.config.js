/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          DEFAULT: '#142B45',
          dark: '#0E1F33',
          light: '#1E3C5E',
        },
        secondaryBlue: '#315A78',
        mutedTeal: {
          DEFAULT: '#397F78',
          dark: '#2D6660',
          light: '#EBF5F4',
        },
        canvas: '#F7F9FB',
        surface: '#FFFFFF',
        ink: {
          DEFAULT: '#263445',
          muted: '#64748B',
        },
        borderSubtle: '#E2E8F0',
        statusSuccess: '#15803D',
        statusWarning: '#D97706',
        statusError: '#DC2626',
      },
      fontFamily: {
        sans: ['Inter', 'Noto Sans Telugu', 'Noto Sans Devanagari', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      boxShadow: {
        subtle: '0 1px 2px 0 rgba(20, 43, 69, 0.05)',
        card: '0 1px 3px 0 rgba(20, 43, 69, 0.08), 0 1px 2px -1px rgba(20, 43, 69, 0.04)',
      },
    },
  },
  plugins: [],
};
