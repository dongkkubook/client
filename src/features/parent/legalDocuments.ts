export type LegalDocumentKind = 'P-28K' | 'P-28L'
export type LegalDocumentIcon = 'person' | 'mic' | 'lock'
export type LegalDocumentTone = 'mint' | 'sky' | 'amber'

export interface LegalDocumentSection {
  readonly icon: LegalDocumentIcon
  readonly tone: LegalDocumentTone
  readonly title: string
  readonly description: string
}

export interface LegalDocument {
  readonly kind: LegalDocumentKind
  readonly title: string
  readonly subtitle: string
  readonly statusLabel?: string
  readonly version?: string
  readonly switchLabel: string
  readonly switchTo: LegalDocumentKind
  readonly sections: readonly LegalDocumentSection[]
}

/** 법무 확정 전 임시 요약 — 부모 모드 이용약관(P-28K)·개인정보처리방침(P-28L) 정적 문서. */
export const LEGAL_DOCUMENTS: Readonly<Record<LegalDocumentKind, LegalDocument>> = {
  'P-28K': {
    kind: 'P-28K',
    title: '이용약관',
    subtitle: '가족이 함께 동화를 이용하는 방법',
    statusLabel: '문구는 법무 확인 전',
    switchLabel: '개인정보처리방침 보기',
    switchTo: 'P-28L',
    sections: [
      { icon: 'person', tone: 'mint', title: '보호자 계정과 자녀 프로필', description: '보호자가 간편 로그인으로 자녀 프로필을 만들고 아이별 안전 설정을 관리해요.' },
      { icon: 'mic', tone: 'sky', title: '동화와 목소리 등록', description: '아이가 만든 동화와 보호자 동의를 거친 목소리만 책장과 낭독에 등록해요.' },
      { icon: 'lock', tone: 'amber', title: '안전 검수와 자료 삭제', description: '아이 안전 단계에 맞춰 표현을 살피고, 부모 모드에서 자료와 계정을 삭제할 수 있어요.' },
    ],
  },
  'P-28L': {
    kind: 'P-28L',
    title: '개인정보처리방침',
    subtitle: '우리 가족의 정보는 어떻게 쓰이나요?',
    statusLabel: '문구는 법무 확인 전',
    switchLabel: '이용약관 보기',
    switchTo: 'P-28K',
    sections: [
      { icon: 'person', tone: 'mint', title: '보호자와 자녀 정보', description: '보호자 계정은 로그인에, 자녀의 애칭과 나이대는 맞춤 동화와 안전 설정에 사용해요.' },
      { icon: 'mic', tone: 'sky', title: '그림·말과 등록 목소리', description: '아이의 그림·말은 동화 제작을 위해 외부 AI 서비스로, 동의 후 등록한 목소리는 낭독을 위해 외부 음성 서비스로 보내요.' },
      { icon: 'lock', tone: 'amber', title: '정보 확인과 삭제', description: '부모 모드에서 프로필·책장·목소리를 확인하고, 원할 때 삭제하거나 탈퇴할 수 있어요.' },
    ],
  },
}
