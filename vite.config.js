import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// https://vite.dev/config/
export default defineConfig({
  base: './',
  plugins: [vue()],
  server: {
    port: 5173,
    // The proxy will be configured at runtime based on user input.
    // Leave this empty - we'll use direct axios calls with full URLs.
  },
})

