import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  base: mode === 'demo' ? '/market-agent/' : '/',
  plugins: [react(), tailwindcss()],
  build: {
    rolldownOptions: {
      output: {
        // React and the router change only with a dependency bump, so they
        // stay cached in their own chunk across app releases.
        // (Rolldown's successor to Rollup's manualChunks.)
        codeSplitting: {
          groups: [{ name: 'react-vendor', test: /[\\/]node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/ }],
        },
      },
    },
  },
  server: {
    proxy: {
      '/v1/subjects': {
        target: process.env.RESOLVER_ORIGIN ?? 'http://127.0.0.1:4311',
        changeOrigin: true,
      },
      '/v1/chat': {
        target: process.env.CHAT_ORIGIN ?? 'http://127.0.0.1:4310',
        changeOrigin: true,
      },
      '/v1/run-activities': {
        target: process.env.CHAT_ORIGIN ?? 'http://127.0.0.1:4310',
        changeOrigin: true,
      },
      '/v1/dev': {
        target: process.env.DEV_API_ORIGIN ?? 'http://127.0.0.1:4312',
        changeOrigin: true,
      },
      '/v1/watchlists': {
        target: process.env.WATCHLISTS_ORIGIN ?? 'http://127.0.0.1:4313',
        changeOrigin: true,
      },
      '/v1/market': {
        target: process.env.MARKET_ORIGIN ?? 'http://127.0.0.1:4321',
        changeOrigin: true,
      },
      '/v1/fundamentals': {
        target: process.env.FUNDAMENTALS_ORIGIN ?? 'http://127.0.0.1:4322',
        changeOrigin: true,
      },
      // dev-api serves citation inspection; the evidence service is only the review
      // server. Must precede '/v1/evidence' because Vite uses the first matching key.
      '/v1/evidence/inspect': {
        target: process.env.DEV_API_ORIGIN ?? 'http://127.0.0.1:4312',
        changeOrigin: true,
      },
      '/v1/evidence': {
        target: process.env.EVIDENCE_ORIGIN ?? 'http://127.0.0.1:4335',
        changeOrigin: true,
      },
    },
  },
}))
