import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  // Bind explicitly to IPv4 loopback to avoid IPv6/hostname resolution issues
  server: {
    host: '127.0.0.1',
    port: 5177,
    strictPort: true,
    open: false,
  },
  preview: {
    host: '127.0.0.1',
    port: 5178,
    strictPort: true,
  },
})
