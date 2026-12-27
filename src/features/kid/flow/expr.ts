import type { Expr, VarValue } from '../data/types'

export type Vars = Record<string, VarValue>

/** Figma 프로토타입의 조건식을 셈한다. "$<변수 id>"는 변수 값, 배열은 [연산, 인자…] */
export function evaluate(expr: Expr, vars: Vars, warn: (text: string) => void = console.warn): VarValue {
  if (typeof expr === 'string' && expr[0] === '$') return vars[expr.slice(1)]
  if (!Array.isArray(expr)) return expr

  const [name, ...args] = expr
  const v = args.map((arg) => evaluate(arg, vars, warn))
  switch (name) {
    case 'EQUALS': return v[0] === v[1]
    case 'NOT_EQUAL': return v[0] !== v[1]
    case 'AND': return v.every(Boolean)
    case 'OR': return v.some(Boolean)
    case 'LESS_THAN_OR_EQUAL': return v[0] <= v[1]
    case 'GREATER_THAN_OR_EQUAL': return v[0] >= v[1]
    default:
      warn(`모르는 식: ${name}`)
      return false
  }
}
