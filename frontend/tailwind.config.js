/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['DM Mono', 'monospace'],
        display: ['Syne', 'sans-serif'],
        serif: ['Fraunces', 'serif'],
      },
      colors: {
        ink: '#0a0d12',
        surface: '#0e1219',
        panel: '#141924',
        border: '#1e2733',
        accent: {
          DEFAULT: '#00d4aa',
          hover: '#00f0c0',
        },
        blue: { brand: '#0066ff' },
        warn: '#ff6b35',
        gold: '#f5c842',
        muted: '#4a5568',
        'text-base': '#c8d5e8',
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4,0,0.6,1) infinite',
        'fade-up': 'fadeUp 0.4s ease both',
      },
      keyframes: {
        fadeUp: {
          from: { opacity: '0', transform: 'translateY(12px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
      },
    },
  },
  plugins: [require('@tailwindcss/forms')],
};
