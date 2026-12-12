import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({base:'./',plugins:[react()],build:{assetsInlineLimit:180000,cssCodeSplit:false,chunkSizeWarningLimit:1700}})
