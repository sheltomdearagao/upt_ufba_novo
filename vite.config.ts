import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  // Bind explicitly to localhost and align port with IDE preview (5176)
  server: {
    host: 'localhost',
    port: 5176,
    strictPort: true,
    open: false,
  },
  preview: {
    host: 'localhost',
    port: 5178,
    strictPort: true,
  },
})
