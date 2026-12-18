# Storyboard

English: [`README.en.md`](README.en.md)

Storyboard는 장편 소설 한 권을 **검증 가능한 작은 단계**로 나누어 쓰는 도구입니다. 작품 계약(장르·독자·
시점·분량)에서 시작해 인물·배경 카드, 시놉시스와 장 계획, 씬 시드, 씬별 초안, 검수와 재작성, 원고
조립까지 이어지고, 모든 단계가 작품 저장소 안의 파일로 남아 되돌리고 다시 돌릴 수 있습니다. 거대한
프롬프트 한 번이 아니라, 이전 본문·카드에 적힌 사실·이야기 상태 원장을 주입받는 씬 단위 생성이 핵심입니다.

두 앱이 같은 엔진을 씁니다. 작품 저장소는 git 저장소이고, AI 키는 사용자 본인의 것(`~/.storyboard/secrets.json`)입니다.
Claude Max 구독자는 구독에 포함된 월 API 크레딧으로 키를 만들 수 있습니다: [`API_KEY_GUIDE.md`](API_KEY_GUIDE.md).


| 앱                    | 이런 분께                    | 특징                         |
| -------------------- | ------------------------ | -------------------------- |
| **CLI** `storyboard` | 터미널에 익숙한 사용자, AI 에이전트    | 레퍼런스 구현. 모든 기능을 명령 한 줄로 실행 |
| **데스크톱 앱** (개발 중)   | 창에서 카드·씬·스튜디오를 다루고 싶은 작가 | 스튜디오 대화, 카드·씬 목록, 초안 생성, 설정. 아직 배포 전 |


## 설치

**CLI** — Node 20 이상이 필요합니다.

```bash
curl -fsSL https://raw.githubusercontent.com/webfic/storyboard/main/scripts/install.sh | bash
```

**데스크톱 앱** — 아직 설치 파일로 배포하지 않는 개발용 첫 골격입니다. 저장소에서 `npm ci` 뒤
`npm run start --workspace storyboard-desktop`으로 창을 띄우고, «파일 → 작품 열기…»로 `storyboard init`으로
만든 작품 폴더를 고릅니다. 마지막으로 연 작품은 `~/.storyboard/desktop.json`에 기억합니다. 왼쪽의 네 탭은
스튜디오(대화, 열린 카드의 대기 제안과 인터뷰), 카드(인물·배경 카드 목록), 씬(씬 목록과 초안 생성), 설정(프로바이더·키·작업별
모델·설정 값)이고, 설정은 CLI와 같은 `~/.storyboard/config.json`·`secrets.json`을 씁니다.

VS Code 확장은 더 이상 만들지 않습니다. 예전 릴리즈의 `.vsix`는 그 릴리즈에 남아 있습니다.

## 한 사이클

```bash
storyboard init --title "밤의 항해" --genre 미스터리 --pov third-limited --target-words 300000
storyboard setup                      # 프로바이더와 키 (claude, openai, google, grok, ollama)
storyboard card create character "무뚝뚝한 열일곱 살 궁수 하나"   # 설명 한 줄 → 스튜디오가 채운 카드
storyboard outline generate           # 계약 → 시놉시스·장 계획
storyboard scene seed                 # 장 계획 → scene/NNN-slug.card/
storyboard scene plot --all           # 씬마다 사건 비트
storyboard draft generate 001-prologue # 뼈대 → 대사 → 구간 확장 → 기계 검증 → 검수·재작성
storyboard draft check continuity 001-prologue
storyboard manuscript assemble        # draft/NNN-slug.md → 원고
```

카드와 씬은 `<종류>/<slug>.card/` 번들 폴더(`card.yaml` 머리말 + `statements.yaml` 진술)이고, 씬 번호는
`.storyboard/structure.yaml`의 순서에서 나옵니다. 씬은 `001-prologue`, `1`, `prologue` 어느 것으로도 부를
수 있습니다. 0.15 형식 작품은 열리지 않으니(변환 없음) 그 작품은 0.15.x로 계속 쓰세요. 반대로 0.15.x로
0.16 작품을 열면 목록이 비어 보이고 `status`가 스키마 오류를 내니, 0.16 작품은 0.16 이상으로만 여세요.

`storyboard novel generate`는 이 전체를 승인 없이 한 번에 돌립니다. 예산 상한(`budget.run.limitUsd`)에
닿으면 진행 중인 씬까지 마치고 멈추며, 다시 실행하면 이어서 갑니다. 실패하거나 프로세스가 끊긴 실행도 다시 돌리면 이어 갑니다. 터미널에서는 이어 갈지 처음부터 할지 묻고,
처음부터를 골라도 이미 있는 아웃라인과 씬 카드는 그대로 씁니다. 새 작품에는 `AGENTS.md`가 함께
생겨 Claude Code 같은 에이전트가 본문을 직접 쓰지 않고 이 명령들을 거치게 합니다.

## 저장소 구조

npm workspaces 모노레포입니다. 패키지는 빌드 없이 TypeScript 소스를 그대로 노출하고, 앱이 번들합니다.


| 워크스페이스                                            | 이름                         | 역할                                                |
| ------------------------------------------------- | -------------------------- | ------------------------------------------------- |
| [`apps/desktop`](apps/desktop/)                   | `storyboard-desktop`       | 데스크톱 앱(Electron) — 개발 중, 아직 배포하지 않음            |
| [`apps/cli`](apps/cli/)                           | `@storyboard/cli`          | CLI(`storyboard`) — 헤드라인 제품이자 레퍼런스 구현             |
| [`packages/story-app`](packages/story-app/)       | `@storyboard/story-app`    | 두 앱이 공유하는 컴포지션 루트와 매니저 파사드, 도메인마다의 흐름(카드·씬·기획·기억·초안과 씬 실행기·스튜디오·인터뷰·노트·원고·작품 폴더·장편 파이프라인) |
| [`packages/story-*`](packages/)                   | `@storyboard/story-*`      | 모듈 패키지: 카드·씬·기획·기억·초안(씬 파이프라인의 단계)·노트·인터뷰·스튜디오·작품 폴더·장편 실행 기록, 캐시 DB·호스트 포트 |
| [`packages/story-format`](packages/story-format/) | `@storyboard/story-format` | 요소 어휘와 파일 포맷(스키마·코덱·경로 규약·공유 픽스처), 화면도 읽음 |
| [`packages/story-contracts`](packages/story-contracts/) | `@storyboard/story-contracts` | AI 계약·카탈로그, 모듈 사이에 넘기는 기록, 화면도 읽음 |
| [`packages/story-rpc`](packages/story-rpc/)       | `@storyboard/story-rpc`    | 화면과 엔진 사이의 RPC 계약                                 |
| [`packages/story-ui`](packages/story-ui/)         | `@storyboard/story-ui`     | 화면(React, 브라우저에서 돎): 앱이 넘겨준 전송로 위에서 RPC 계약으로만 엔진과 말함 |
| [`packages/story-rpc-host`](packages/story-rpc-host/) | `@storyboard/story-rpc-host` | 화면의 RPC 호출을 엔진의 매니저 동사로 답함               |
| [`packages/story-model`](packages/story-model/)   | `@storyboard/story-model`  | 도메인 정책·경로 규칙·모듈이 나누는 저장 계약                       |
| [`packages/story-ai`](packages/story-ai/)         | `@storyboard/story-ai`     | AI 엔진: 프로바이더 레지스트리·프롬프트 카탈로그·포트                   |
| [`packages/story-settings`](packages/story-settings/) | `@storyboard/story-settings` | 공용 홈(`~/.storyboard`)의 설정 계층·시크릿 파일을 읽는 창구와 설정 스키마 |
| [`packages/story-host-node`](packages/story-host-node/)     | `@storyboard/story-host-node`   | Node 호스트 어댑터: 파일 시스템·워크스페이스 로케이터·캐시 DB·호스트 프로세스, 설정·시크릿 파일과 변경 감시. Node 를 쓰는 패키지는 이것 하나뿐 |


## 개발

```bash
npm ci            # 루트에서 전체 워크스페이스 설치
npm run lint      # 아키텍처 검사·eslint·tsc·prettier (전 워크스페이스)
npm test          # 패키지·데스크톱 앱·CLI 테스트 — API 키 없이 mock 프로바이더로 돈다
npm run build     # 데스크톱 앱·CLI 번들
npm run cli:build      # CLI 번들 빌드 (apps/cli/dist/)
npm run start --workspace storyboard-desktop   # 데스크톱 앱을 빌드해 창 하나로 띄움
```

사용법은 [CLI](apps/cli/README.md) README, 작품
저장소의 구조와 파일 형식은 [`ARCHITECTURE.md`](ARCHITECTURE.md), 릴리스 절차는 [`RELEASE.md`](RELEASE.md)를
참고하세요.

## 기여

Storyboard는 더 많은 작가가 쓰고, 쓰는 사람들이 함께 키우는 도구를 지향합니다. 버그 수정은 물론
기능을 바꾸거나 새로 더하는 PR도 적극적으로 받습니다 — 새 프로바이더, 파이프라인 단계, 화면 개선 모두
환영합니다. 써 보고 불편했던 점이나 원하는 기능을 이슈로 남겨 주는 것도 큰 기여입니다. 큰 변경은 이슈로
방향을 먼저 맞추면 더 빨리 들어갑니다.

시작은 [`CONTRIBUTING.md`](CONTRIBUTING.md)와 `good first issue`·`help wanted` 라벨에서 하세요. AI
에이전트로 작성한 기여도 받습니다. 보안 문제는 [`SECURITY.md`](SECURITY.md)를 따릅니다.

## 라이선스

Apache License 2.0 — [`LICENSE`](LICENSE)