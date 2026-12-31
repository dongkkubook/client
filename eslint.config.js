import { readdirSync } from 'node:fs'
import js from '@eslint/js'
import { defineConfig, globalIgnores } from 'eslint/config'
import reactHooks from 'eslint-plugin-react-hooks'
import tseslint from 'typescript-eslint'

const features = readdirSync(`${import.meta.dirname}/src/features`, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map(({ name }) => name)

/** 부를 수 있는 다른 기능. 여기에 없으면 기능끼리는 서로 모른다 */
const uses = { friends: ['drawing'], story: ['drawing', 'minigames'] }

/** 가져오면 안 되는 폴더. 상대 경로로 바로 들어가는 것만 막아 stages/story 같은 이름과 섞이지 않는다 */
const ban = (folders, message) => folders.map((name) => ({ regex: `^(\\.\\./)+(features/)?${name}(/|$)`, message }))
/** 기능은 index로만 가져온다. 놀이(minigames)는 놀이마다 index가 있다 */
const deep = (folders) => folders.map((name) => ({ regex: `^(\\.\\./)+(features/)?${name}/${name === 'minigames' ? '[^/]+/' : ''}.`, message: '기능은 폴더(index.ts)로만 가져옵니다.' }))
const forbid = (...patterns) => ({ 'no-restricted-imports': ['error', { patterns: patterns.flat() }] })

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
    rules: forbid(
      ban(features.filter((other) => other !== name && !uses[name]?.includes(other)), '다른 기능의 코드는 가져오지 않습니다. 함께 쓸 코드는 src/api, stores, components로 옮겨 주세요.'),
      ban(['app'], '기능은 app을 모릅니다. 필요한 것은 app이 넘겨줍니다.'),
      deep(uses[name] ?? []),
    ),
  })),
  {
    files: ['src/{api,components,drawing-engine,figma,native,screen-player,stages,stores}/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}'],
    rules: forbid(ban(['app', 'features'], '공통 코드는 app과 features를 가져오지 않습니다.')),
  },
  // 기능을 모두 부를 수 있는 곳은 app뿐이다
  { files: ['src/app/**/*.{ts,tsx}'], ignores: ['**/*.test.{ts,tsx}'], rules: forbid(deep(features)) },
)
