import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  base: '/asup-reader/',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': resolve(import.meta.dirname, './src'),
      '@engines': resolve(import.meta.dirname, './src/engines'),
      '@utils': resolve(import.meta.dirname, './src/utils'),
    },
  },
})
