import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { pokerPwa } from './build/pwa'
import { tableFonts } from './build/fonts'

export default defineConfig({
  base: './',
  plugins: [tableFonts(), react(), pokerPwa()],
  build: {
    target: 'es2022',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (/[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return 'react'
        },
      },
    },
  },
})
