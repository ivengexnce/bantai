/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}'
  ],
  theme: {
    extend: {
      colors: {
        bantai: {
          base: '#0a0a0f',
          raised: '#11121a',
          float: '#171925',
          autoBlack: '#181a24',
          marigold: '#f0b232',
          indigo: '#f0b232',
          cyan: '#fbbf24',
          amber: '#f59e0b',
          red: '#ef4444',
          emerald: '#10b981',
          ink: '#f4f1ea'
        }
      },
      fontFamily: {
        display: ['"Space Grotesk"', '"Plus Jakarta Sans"', 'sans-serif'],
        sans: ['"Plus Jakarta Sans"', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace']
      },
      borderRadius: {
        card: '16px',
        button: '10px',
        bubble: '22px'
      },
      boxShadow: {
        'glow-marigold': '0 0 24px -4px rgba(240, 178, 50, 0.42)',
        'glow-indigo': '0 0 24px -4px rgba(240, 178, 50, 0.38)',
        'glow-cyan': '0 0 24px -4px rgba(251, 191, 36, 0.35)',
        'glow-amber': '0 0 24px -4px rgba(245, 158, 11, 0.42)',
        'glow-red': '0 0 24px -4px rgba(239, 68, 68, 0.42)'
      },
      animation: {
        'cursor-blink': 'cursor-blink 1s steps(1) infinite'
      },
      keyframes: {
        'cursor-blink': {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0' }
        }
      }
    }
  },
  plugins: []
};
