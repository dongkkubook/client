import { Agent } from 'node:http'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // PoC: 줄거리 없는 종이 인형극의 시험 서버 (ai 레포의 poc/paper_play)
  server: { proxy: { '/play-api': { target: 'http://127.0.0.1:5191', /* 연결을 바로 끊으면 윈도 Docker가 큰 응답의 뒤를 잘라 버린다 */ agent: new Agent({ keepAlive: true }), rewrite: (path) => path.replace(/^\/play-api/, '/api') } } },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'three-core', test: /three\.core\.js$/ },
            { name: 'three-renderer', test: /three\.module\.js$/ },
          ],
        },
      },
    },
  },
  test: { environment: 'jsdom' },
})
