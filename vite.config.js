import {defineConfig} from 'vite'

export default defineConfig({
  server: {
    fs: {deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/data/**']},
    proxy: {'/api': 'http://127.0.0.1:8787'}
  }
})
