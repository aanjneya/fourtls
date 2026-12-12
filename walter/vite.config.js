import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import {execFileSync} from 'node:child_process'
const sample=execFileSync('python3',['-c', "from agents.briefs import previews; import json; print(json.dumps(previews(json.load(open('src/recording.json')))))"],{encoding:'utf8'}).trim()
export default defineConfig({
  base: './',
  define:{__SAMPLE_REVIEWS__:sample},
  plugins: [react()],
  resolve: { dedupe: ['react', 'react-dom', 'three'] },
  build: { assetsInlineLimit: 180000, cssCodeSplit: false, chunkSizeWarningLimit: 1700 },
})
