import type { CapacitorConfig } from '@capacitor/cli'

export default {
  appId: 'com.dongkkubook.app',
  appName: '동꾸북',
  webDir: 'dist',
  plugins: {
    // 시계 줄·제스처 줄 숨김. 가장자리를 밀면 잠깐 나옴
    SystemBars: { hidden: true },
  },
} satisfies CapacitorConfig
