import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { sotPlugin } from './sotPlugin.ts'

export default defineConfig({ plugins: [react(), tailwindcss(), sotPlugin(import.meta.dirname)] })
