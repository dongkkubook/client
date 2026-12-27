import { ApiError, apiRequest } from '../../../api/request'
import type { paths } from '../../../api/schema'
import { profileClient, type ChildProfile } from '../../../api/profileClient'

export interface OnboardingClient {
  readConsent(signal: AbortSignal): Promise<boolean>
  grantConsent(signal: AbortSignal): Promise<void>
  listChildren(signal: AbortSignal): Promise<readonly ChildProfile[]>
}

type ConsentApi = paths['/v1/consents/{kind}']
type Consent = ConsentApi['get']['responses'][200]['content']['application/json']
type Agreement = ConsentApi['put']['requestBody']['content']['application/json']

// W-19E에 표시하는 문구와 함께 갱신한다. 서버가 새 판을 요구해도 자동으로 동의하지 않는다.
const consentVersion = '2026-12'
const endpoint = '/v1/consents/child-ai'

export const onboardingClient: OnboardingClient = {
  async readConsent(signal) {
    const data = await apiRequest(endpoint, { signal }) as Consent
    if (typeof data?.agreed !== 'boolean' || data.latest_version !== consentVersion ||
        (data.agreed && !data.version)) {
      throw new ApiError('INVALID_RESPONSE')
    }
    return data.agreed && data.version === consentVersion
  },

  async grantConsent(signal) {
    const body: Agreement = { version: consentVersion }
    // 동의 저장 후의 최종 판정은 ParentOnboarding에서 다시 조회한 결과로 한다.
    await apiRequest(endpoint, { method: 'PUT', body, signal })
  },

  listChildren: signal => profileClient.list(signal),
}
