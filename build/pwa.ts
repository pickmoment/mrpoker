import { VitePWA } from 'vite-plugin-pwa'

// Default waiting lifecycle keeps an active table on the same version until tabs close.
export const pokerPwa = () =>
  VitePWA({
    injectRegister: 'script',
    manifest: {
      // Manifest IDs resolve against the origin, not the manifest directory.
      id: '/mrpoker/',
      name: 'Mr.Poker · 카드 게임 20종',
      description: '친구와 실시간 카드 대전, AI 연습과 하이라이트 다시 보기',
      short_name: 'Mr.Poker',
      lang: 'ko',
      start_url: './',
      scope: './',
      display: 'standalone',
      background_color: '#0c1b1e',
      theme_color: '#0c1b1e',
      icons: [
        { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
        { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    workbox: {
      globPatterns: ['**/*.{html,js,css,png,webp,woff2,svg}'],
      navigateFallback: 'index.html',
    },
  })
