import { readdirSync } from 'node:fs'
import js from '@eslint/js'
import { defineConfig, globalIgnores } from 'eslint/config'
import reactHooks from 'eslint-plugin-react-hooks'
import tseslint from 'typescript-eslint'

const features = readdirSync(`${import.meta.dirname}/src/features`, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map(({ name }) => name)

/** 부를 수 있는 다른 기능. kid는 app이 생길 때까지 기능을 조립한다 (#211) */
const uses = { friends: ['drawing'], kid: ['drawing', 'friends', 'home', 'minigames', 'shelf', 'story'], story: ['drawing', 'minigames'] }

/** 가져오면 안 되는 폴더. 상대 경로로 바로 들어가는 것만 막아 stages/story 같은 이름과 섞이지 않는다 */
const forbid = (folders, message) => ({ 'no-restricted-imports': ['error', { patterns: folders.map((name) => ({ regex: `^(\\.\\./)+(features/)?${name}(/|$)`, message })) }] })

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
  // 기능끼리는 서로 가져오지 않는다. 함께 쓰는 것은 api, stores, components에 둔다
  ...features.map((name) => ({
    files: [`src/features/${name}/**/*.{ts,tsx}`],
    ignores: ['**/*.test.{ts,tsx}'],
    rules: forbid(features.filter((other) => other !== name && !uses[name]?.includes(other)), '다른 기능의 코드는 가져오지 않습니다. 함께 쓸 코드는 src/api, stores, components로 옮겨 주세요.'),
  })),
  {
    files: ['src/{api,components,drawing-engine,figma,screen-player,stages,stores}/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}'],
    rules: forbid(['features'], '공통 코드는 features를 가져오지 않습니다.'),
  },
)
