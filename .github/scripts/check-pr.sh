#!/usr/bin/env bash
# PR 형식 검사. 환경 변수를 읽음
#   PR_TITLE    PR 제목
#   PR_BRANCH   PR 브랜치 이름
#   PR_BODY     PR 본문
#   PR_COMMITS  PR에 든 커밋 제목들 (한 줄에 하나)
set -u

title_re='^\[(Feat|Fix|Refactor|Test|Docs|Chore|CI)\] [^ ]'
branch_re='^(feat|fix|refactor|test|docs|chore|ci)/[a-z0-9][a-z0-9-]*$'
errors=0

fail() {
  echo "::error::$1"
  errors=$((errors + 1))
}

matches() {
  printf '%s\n' "$1" | grep -Eq "$2"
}

# GitHub의 Revert 버튼으로 만든 PR은 제목·브랜치·본문을 GitHub가 정하므로 통과
if matches "$PR_TITLE" '^Revert "'; then
  echo "Revert PR이라 검사 생략"
  exit 0
fi

if ! matches "$PR_TITLE" "$title_re"; then
  fail "PR 제목은 \"[머릿말] 제목\" 형식이어야 함. 머릿말: [Feat] [Fix] [Refactor] [Test] [Docs] [Chore] [CI] (지금: $PR_TITLE)"
fi

if ! matches "$PR_BRANCH" "$branch_re"; then
  fail "브랜치 이름은 \"머릿말 소문자/설명\" 형식이어야 함. 소문자·숫자·하이픈만 씀 (예: feat/mascot-upload, fix/12-stt-timeout) (지금: $PR_BRANCH)"
fi

# "## 변경 내용" 칸에서 주석과 빈 "-" 줄을 빼고 남는 게 있는지 봄
changes=$(printf '%s\n' "$PR_BODY" | tr -d '\r' \
  | awk '/^## /{in_sec = ($0 ~ /^## 변경 내용/); next} in_sec' \
  | sed -e 's/<!--.*-->//g' -e 's/^[[:space:]]*-[[:space:]]*$//' \
  | grep -v '^[[:space:]]*$')
if [ -z "$changes" ]; then
  fail "PR 본문의 \"변경 내용\" 칸이 비어 있음"
fi

while IFS= read -r commit; do
  [ -z "$commit" ] && continue
  case "$commit" in
    "Merge "*|"Revert \""*) continue ;;
  esac
  if ! matches "$commit" "$title_re"; then
    fail "커밋 제목 형식 오류: $commit (로컬 훅을 켰는지 확인: git config core.hooksPath .githooks)"
  fi
done <<< "${PR_COMMITS:-}"

if [ "$errors" -gt 0 ]; then
  echo "형식 오류 ${errors}개. 제목·본문은 PR 화면에서 고치면 검사가 다시 돎"
  exit 1
fi
echo "형식 검사 통과"
