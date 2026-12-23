#!/usr/bin/env bash
# PR 크기 검사. 추가한 줄만 세고 지운 줄은 세지 않음
#   표준 입력   "추가줄수<탭>파일경로" (한 줄에 파일 하나)
#   PR_TITLE    PR 제목
#   PR_LABELS   PR에 붙은 라벨 (한 줄에 하나)
set -u

warn_limit=400
fail_limit=800
skip_label='large-pr'

# 직접 쓰지 않은 파일은 세지 않음
is_excluded() {
  case "$1" in
    package-lock.json|src/api/schema.d.ts|public/assets/*|*.svg) return 0 ;;
    *) return 1 ;;
  esac
}

total=0
counted=''
while IFS=$'\t' read -r added file || [ -n "${added:-}" ]; do
  [ -z "${file:-}" ] && continue
  is_excluded "$file" && continue
  total=$((total + added))
  counted+="$added"$'\t'"$file"$'\n'
done

echo "추가한 줄: ${total} (경고 ${warn_limit} 초과, 실패 ${fail_limit} 초과. 잠금 파일·자동 생성 파일·에셋 제외)"

if [ "$total" -le "$warn_limit" ]; then
  echo "크기 검사 통과"
  exit 0
fi

echo "많이 늘어난 파일:"
printf '%s' "$counted" | sort -rn | sed -n '1,5p'

if [ "$total" -le "$fail_limit" ]; then
  echo "::warning::PR이 큰 편임 (추가 ${total}줄). 나눌 수 있으면 기능 단위로 나누기"
  exit 0
fi

case "$PR_TITLE" in
  'Revert "'*)
    echo "Revert PR이라 통과"
    exit 0
    ;;
esac

if printf '%s\n' "${PR_LABELS:-}" | grep -Fxq "$skip_label"; then
  echo "::warning::추가 ${total}줄이지만 ${skip_label} 라벨이 있어 통과"
  exit 0
fi

echo "::error::PR이 너무 큼 (추가 ${total}줄, 최대 ${fail_limit}줄). 고치는 법: 1) 화면·기능 단위로 PR 나누기 2) 나누기 어려우면 본문에 이유를 적고 ${skip_label} 라벨 붙이기"
exit 1
