import { existsSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
export default defineConfig({
  define: {
    'import.meta.env.HAS_TOWN_POINTS': existsSync(
      new URL('./public/data/modern/town-points.json', import.meta.url),
    ),
  },
  plugins: [react(), tailwindcss()],
  build: { chunkSizeWarningLimit: 1300 },
})
