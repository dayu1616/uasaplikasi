import type { Config } from 'tailwindcss';

/**
 * Stoqo — token desain
 * Kanvas lavender-abu, permukaan putih, sidebar indigo, primer ungu, aksen biru.
 * Radius per peran: container 16px, panel 14px, kontrol 10px, badge pill.
 */
const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#F4F5FB',
        surface: '#FFFFFF',
        inset: '#F8F9FD',
        sidebar: {
          DEFAULT: '#28236F',
          950: '#1B184F',
          900: '#211D5E',
          800: '#28236F',
          700: '#322C85',
          600: '#4038A0',
          500: '#5B4FE0',
        },
        ink: {
          DEFAULT: '#1F2340',
          2: '#5C6280',
          3: '#8B90A7',
        },
        line: {
          DEFAULT: '#E7E9F2',
          strong: '#D5D9E8',
        },
        primary: {
          DEFAULT: '#5745D9',
          600: '#4A39C4',
          700: '#3D2FA4',
          50: '#F2F0FE',
          100: '#E8E5FD',
        },
        accent: {
          DEFAULT: '#2563EB',
          600: '#1D4ED8',
          50: '#EDF4FF',
          100: '#DDEAFF',
        },
        success: {
          DEFAULT: '#147D58',
          700: '#0F6446',
          soft: '#E7F6EF',
          line: '#BFE7D6',
        },
        warning: {
          DEFAULT: '#A96400',
          700: '#844E00',
          soft: '#FFF4DC',
          line: '#F3D9A4',
          bright: '#F5B93B',
        },
        danger: {
          DEFAULT: '#D33A43',
          600: '#B92730',
          700: '#9A1F27',
          soft: '#FDECEE',
          line: '#F5C6CA',
        },
        carrefour: {
          red: '#E1251B',
          blue: '#004E9F',
        },
      },
      fontFamily: {
        sans: ['var(--font-jakarta)', 'system-ui', 'Segoe UI', 'sans-serif'],
      },
      fontSize: {
        '2xs': ['0.6875rem', { lineHeight: '1rem' }],
        xs: ['0.75rem', { lineHeight: '1.125rem' }],
        sm: ['0.8125rem', { lineHeight: '1.25rem' }],
        base: ['0.875rem', { lineHeight: '1.4rem' }],
        md: ['0.9375rem', { lineHeight: '1.5rem' }],
        lg: ['1.0625rem', { lineHeight: '1.55rem' }],
        xl: ['1.25rem', { lineHeight: '1.75rem' }],
        '2xl': ['1.5rem', { lineHeight: '2rem' }],
        '3xl': ['1.875rem', { lineHeight: '2.25rem' }],
        '4xl': ['2.25rem', { lineHeight: '2.6rem' }],
      },
      boxShadow: {
        overlay:
          '0 2px 6px rgba(20, 23, 58, 0.08), 0 24px 60px -16px rgba(20, 23, 58, 0.32)',
        popover: '0 2px 6px rgba(20, 23, 58, 0.06), 0 12px 32px -12px rgba(20, 23, 58, 0.22)',
        primary: '0 8px 18px -10px rgba(87, 69, 217, 0.7)',
        card: '0 1px 2px rgba(20, 23, 58, 0.04), 0 16px 36px -30px rgba(20, 23, 58, 0.30)',
        hero: '0 28px 60px -32px rgba(20, 23, 58, 0.65)',
      },
      borderRadius: {
        card: '16px',
        panel: '14px',
        control: '10px',
        pill: '999px',
      },
      keyframes: {
        'fade-in': {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
        'fade-up': {
          from: { opacity: '0', transform: 'translateY(8px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'slide-in-right': {
          from: { transform: 'translateX(100%)' },
          to: { transform: 'translateX(0)' },
        },
        'toast-in': {
          from: { opacity: '0', transform: 'translateY(10px) scale(0.98)' },
          to: { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        shimmer: {
          '100%': { transform: 'translateX(100%)' },
        },
      },
      animation: {
        'fade-in': 'fade-in 160ms cubic-bezier(0.2, 0, 0, 1)',
        'fade-up': 'fade-up 220ms cubic-bezier(0.16, 1, 0.3, 1)',
        'slide-in-right': 'slide-in-right 240ms cubic-bezier(0.16, 1, 0.3, 1)',
        'toast-in': 'toast-in 200ms cubic-bezier(0.16, 1, 0.3, 1)',
      },
      transitionTimingFunction: {
        out: 'cubic-bezier(0.16, 1, 0.3, 1)',
      },
    },
  },
  plugins: [],
};

export default config;
