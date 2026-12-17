<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# 언어

모든 대화는 한글로 한다. 답변, 질문, 커밋 메시지, PR 문안까지 해당된다.

경로, 명령어, 식별자, 라이브러리 이름, 로그 인용은 원문을 유지한다.

# 프로젝트 스킬 설치 방식

- `.claude/skills/<name>`과 `.agents/skills/<name>`은 symlink 없이 실제 디렉터리 복사본으로 둔다. Git for Windows는 기본 설정에서 symlink를 경로 한 줄짜리 텍스트 파일로 받아 와서 Claude Code가 스킬을 읽지 못한다.
- 새로 설치할 때는 `skills add`에 `--copy`를 붙인다. 붙이지 않으면 symlink로 설치된다. `skills-lock.json`에 `installMode: copy`가 남아 있으면 `skills update`와 `skills install`도 복사로 설치한다.
- `update-project-skills` 등 스킬 본문이 `.claude/skills/<name>`을 symlink로 가정하거나 검증하더라도 이 방식이 우선한다.

# 브라우저 검증

- 실행 중인 앱의 런타임 검증은 `next-dev-loop` 스킬(`/_next/mcp` + `agent-browser`)로 한다. 브라우저 확인을 요구하는 다른 스킬(`implement`, `build-prototype` 등)도 같은 도구를 쓴다.
- `agent-browser`를 세션에서 처음 쓰기 전에 `agent-browser skills get core`를 실행해 설치된 버전의 사용법을 읽고 따른다.
- Playwright(`e2e/*.spec.ts`, `bun run test:e2e`)는 반복 실행할 E2E 테스트 코드 전용이다. 런타임 검증을 Playwright 스크립트로 대신하지 않는다.

# OpenTripMap

<!-- stack-context:opentripmap:start -->
- 관광지·식당 데이터에 OpenTripMap API(`https://api.opentripmap.com/0.1`)를 쓴다. 관련 작업을 시작할 때 공식 명세 `https://dev.opentripmap.org/openapi.en.json`과 문서 `https://dev.opentripmap.org/docs`를 그때그때 받아 읽고, 코드가 호출하는 버전(`0.1`)과 맞는지 확인한다.
- 공식 개발자 사이트는 `dev.opentripmap.org`다. `opentripmap.io`는 2026-12 확인 시 관련 없는 광고 사이트로 넘어갔으므로 출처로 쓰지 않는다.
- 데이터는 OpenStreetMap 기반 ODbL이므로 화면에 출처 표기를 둔다.
<!-- stack-context:opentripmap:end -->

# OpenStreetMap 지도 타일

<!-- stack-context:osm-tiles:start -->
- 지도 화면에 OpenStreetMap 표준 타일을 쓴다. 지도 관련 작업을 시작할 때 타일 사용 정책 `https://operations.osmfoundation.org/policies/tiles/`을 그때그때 받아 읽고 현재 요구 사항(출처 표기, 식별 가능한 요청, 대량 사용 금지 등)을 지킨다.
<!-- stack-context:osm-tiles:end -->
