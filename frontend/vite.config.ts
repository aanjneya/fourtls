import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig(({ mode }) => {
  const proxy = { '/api': mode === 'e2e' ? 'http://127.0.0.1:8019' : 'http://127.0.0.1:8017' }
  return { plugins: [react()], server: { proxy, port: 5177, strictPort: true }, preview: { proxy } }
})
