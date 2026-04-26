import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  optimizeDeps: {
    // Force esbuild to pre-bundle these CJS packages into proper ESM.
    // Without this, Vite's native ESM handling resolves the default import
    // as the module namespace object instead of the actual component.
    include: ['react-plotly.js', 'plotly.js'],
  },
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
    },
  },
})
