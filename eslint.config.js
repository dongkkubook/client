import js from '@eslint/js'
import { defineConfig, globalIgnores } from 'eslint/config'
import reactHooks from 'eslint-plugin-react-hooks'
import tseslint from 'typescript-eslint'

export default defineConfig(
  globalIgnores(['dist/', 'android/', 'src/api/schema.d.ts']),
  js.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    extends: [tseslint.configs.recommended],
    plugins: { 'react-hooks': reactHooks },
    rules: {
      // 조건문·반복문 안의 Hook 호출은 화면이 깨지므로 실패 처리
      'react-hooks/rules-of-hooks': 'error',
      // useEffect 의존성 누락은 의도한 경우도 있어 경고만 표시
      'react-hooks/exhaustive-deps': 'warn',
    },
  },
)
