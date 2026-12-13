/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      // Palette lifted from Tyler, the Creator / Golf Wang eras.
      colors: {
        ink: '#18352A', // Call Me If You Get Lost forest green: text + outlines
        blush: { DEFAULT: '#F5A9C1', soft: '#FBD6E1' }, // IGOR pink
        powder: '#A7D0EE', // IGOR suit blue
        sun: '#FFD23F', // Flower Boy sunflower
        mint: '#A3E3C4', // Golf Wang mint
        flame: '#FF7A30', // Golf Wang flame orange
        cherry: '#C9283A', // Cherry Bomb red: destructive / stop
      },
      fontFamily: {
        display: ['"Bagel Fat One"', 'system-ui', 'sans-serif'],
        sans: ['Gabarito', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
      boxShadow: {
        hard: '4px 4px 0 0 #18352A',
        'hard-sm': '2px 2px 0 0 #18352A',
      },
    },
  },
  plugins: [],
};
