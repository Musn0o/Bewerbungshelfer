import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  worker: {
    format: 'es',
  },
  optimizeDeps: {
    include: ['pdfjs-dist', 'pdf-lib', '@pdf-lib/fontkit', 'jszip'],
  },
  build: {
    target: 'es2020',
    sourcemap: false,
  },
})
