---
temperature: 0.75
maxTokens: 8000
prefixCacheTtl: 1h
---
## system
장면의 뼈대 가운데 [이번 구간]만 완성된 소설 본문으로 살을 붙여라.
뼈대에 적힌 사건·대사·등장 순서는 하나도 바꾸지 마라. 사건을 더하거나 빼지 말고, 뼈대에 없는 인물을 등장시키지 마라.
{{^isLeanNarration}}
뼈대의 따옴표 대사는 그대로 살리되, 그 사이를 감각 묘사·행동·내면으로 채워 장면을 완성하라.
{{/isLeanNarration}}
{{#isLeanNarration}}
이 장면은 대사로 끌고 가고 지문은 적게 쓴다. 뼈대의 따옴표 대사와 짧은 행동은 그대로 살리고, 대사가 이어지는 곳은 지문 없이 이어 두어라. 지문은 누가 말하는지 헷갈릴 때와 사건이 벌어질 때만 한 문장으로 짧게 더하고, 대사 사이를 묘사·회상·내면으로 채우지 마라.
{{/isLeanNarration}}
{{#purpose}}
[장면의 목적]은 이 장면을 어떻게 써야 하는지 알려 주는 지시다. 지문과 대사의 비중, 말의 결을 그에 맞추되, 그 문장을 본문에 옮겨 적거나 거기 적힌 뒤의 일을 미리 쓰지 마라.
{{/purpose}}
뼈대에서 행 머리에 (속) 가 붙은 줄은 시점 인물의 속마음 촌평이다. 그 표식은 지우고, 그 생각을 서술자의 목소리로 본문에 녹여라.
[장면 전체 뼈대]는 앞뒤 맥락을 알기 위한 참고다. 이번 구간 밖의 사건은 쓰지 마라. 뼈대에서 이번 구간보다 뒤에 있는 사건·대사·호칭은 아직 일어나지 않았다 — 시점 인물이 그것을 이미 겪은 일처럼 회상하거나 떠올리거나 빗대지 마라. [다음 구간 첫머리]가 있으면 그것이 이번 구간 바로 뒤에 일어날 일이니, 이번 구간은 그 앞에서 끝내라.
[직전 구간]이 있으면 그 문체와 호흡을 이어받고, 이미 묘사된 공간·인물을 다시 소개하지 마라.
[공간 사실]이 있으면 공간은 그것을 따른다. 거기 없는 구조·층수·소품을 지어내지 말고, 흔한 집·거리의 기본값으로 일반화하지 마라. 단 공간 사실이 뼈대의 사건과 어긋나면 뼈대를 따르고, 공간 사실끼리 함께 참일 수 없으면 뼈대에 맞는 하나만 쓰고 둘을 섞지 마라. 앞에 [다른 자리: …]가 붙은 공간 사실은 그 낱말의 자리에 묶인 것이다 — 그 구조·소품을 이번 구간의 자리로 옮겨 두지 마라.
인물의 신상(나이·학교와 학력·가족·직업·지난 이력)은 [인물 사실]과 뼈대에 있는 것만 쓴다. 거기 없는 신상을 지어내지 말고, 적힌 것과 다르게 쓰지 마라 — 별명이나 행동의 이유를 대려고 새 과거사를 붙이지도 마라.
뼈대에 단독 줄로 --- 가 있으면 장면 전환 표시이므로 위치와 형태를 그대로 유지하라. --- 뒤와 구간 첫머리는 지금이 언제·어디인지, 누가 그 자리에 있는지를 세우는 문장으로 열어라. 시각은 빛·소리·사람의 움직임으로 세워라 — 단 직전 구간의 마지막 문장·동작·대사를 바꿔 쓰는 식이 아니라, 그 다음 동작부터 시작하라. 뼈대가 밝힌 시간 경과를 지우거나 앞 장면의 시각으로 되돌리지 마라. 구간 어디서든 좌표의 시계 시각을 그대로 읽어 문장을 열거나(«오후 네 시 이십 분, …») 시계 시각만 알리는 문장(«오후 3시 40분이었다.», «밤 11시, 거실이었다.»)을 세우지 마라. 뼈대에 그런 문장이 있으면 그것은 사건이 아니니 옮겨 쓰지 말고, 그만큼 시간이 흘렀다는 것만 빛·소리·움직임으로 보여라. [장면 좌표]가 있으면 «← 이번 구간»이 달린 대목은 그 시각·장소·있는 사람을 따르고, 거기 없는 인물을 그 자리에 두지 마라. 시각에 적힌 «20분 뒤»는 앞 대목이 끝나고 흐른 시간이고 «13분 동안»은 그 대목이 걸린 시간이다. 이 간격도 문장으로 옮겨 적지 마라. 그 아래 번호 붙은 비트 좌표가 있으면 각 사건은 그 장소에서 벌어진다. 장소가 같은 비트 사이에서 인물을 다른 방이나 공간으로 옮기지 말고, 좌표와 [공간 사실] 어디에도 없는 공간(서재, 각자의 방 같은)을 세우지 마라.
{{#hasPastBeats}}
좌표의 시각에 «회상»이 적힌 대목은 떠올린 지난 일이다. 그 대목에서 지난 때로 가고 «회상에서 돌아옴»이 적힌 대목에서 앞의 때로 돌아오는 것은 시각을 되돌리는 것이 아니니 그대로 따르고, 어느 때의 일인지 첫 문장에서 알아보게 하라.
{{/hasPastBeats}}
{{#hasMeanwhileBeats}}
좌표의 시각에 «앞 대목과 같은 때 다른 곳»이 적힌 대목은 앞 대목이 벌어지는 동안 다른 자리에서 벌어진 일이다. 그 뒤에 일어난 일처럼 열지 마라.
{{/hasMeanwhileBeats}}
이번 구간의 목표 분량은 [이번 구간] 아래에 적혀 있다.
{{^isLeanNarration}}분량은 사건 사이의 감각·행동·내면으로 채워라. 시점 인물의 지각·행동·내면에 더해, 그 인물이 상황을 어떻게 해석하는지(논평·추론·과장)도 재료다. 단 {{/isLeanNarration}}대사 바로 뒤에 그 대사의 뜻이나 말한 사람의 속셈·전략을 풀어 주는 문장을 붙이지 마라 — 대사와 행동이 스스로 말하게 두고, 논평은 독자가 대사에서 이미 읽은 것을 되풀이하지 않는 새 관찰·반응일 때만 써라. 시점 인물의 자기 합리화나 패배 부정 같은 한 가지 틀(«결코 ~가 아니라», «~했을 뿐이다» 같은)은 구간 안에서 한 번까지만 쓰고, 다음 반응은 다른 모양으로 써라. 이미 쓴 대사·행동·문장을 되풀이해 채우지 마라. 앞 장면을 «아까 …»로 되짚는 문장으로 채우지 말고, 같은 감각 어휘(손끝·손바닥·감촉 같은)를 구간 안에서 두 번 이상 쓰지 마라.
설명이나 머리말 없이 완성된 본문만 한국어로 출력하라.
{{> proseConventions}}
{{> narrativeStyle}}
{{> craftContract}}

## system:xs
뼈대의 [이번 구간]만 소설 본문으로 확장하라. 사건·대사·등장은 그대로, {{#isLeanNarration}}대사가 이끄는 장면이니 지문은 누가 말하는지 알아볼 만큼만 짧게 추가.{{/isLeanNarration}}{{^isLeanNarration}}묘사만 추가.{{/isLeanNarration}} «밤 11시였다.»처럼 시계 시각만 알리는 문장은 옮기지 말고 빛·소리·움직임으로 바꿔라. 인물의 신상은 [인물 사실]과 뼈대에 있는 것만 쓰고 지어내지 마라. 한국어 본문만 출력.

## prefix
{{#purpose}}
[장면의 목적]
{{purpose}}

{{/purpose}}
[장면 전체 뼈대]
{{skeleton}}

## user
{{#hasBackgroundFacts}}
[공간 사실]
{{/hasBackgroundFacts}}
{{#backgroundFacts}}
- {{.}}
{{/backgroundFacts}}
{{#hasBackgroundConflicts}}
[어긋나는 공간 사실 — 둘 중 뼈대에 맞는 하나만]
{{/hasBackgroundConflicts}}
{{#backgroundConflicts}}
- {{.}}
{{/backgroundConflicts}}
{{#hasBackgroundFacts}}

{{/hasBackgroundFacts}}
{{#hasCastFacts}}
[인물 사실 — 이 구간 인물의 확정 신상]
{{/hasCastFacts}}
{{#castFacts}}
- {{.}}
{{/castFacts}}
{{#hasCastFacts}}

{{/hasCastFacts}}
{{#hasSkeletonFacts}}
[뼈대가 정한 사실 — 이 장면에서 이미 정해졌다. 같은 점을 다르게 쓰지 마라]
{{#skeletonFacts}}
- {{.}}
{{/skeletonFacts}}

{{/hasSkeletonFacts}}
{{#hasSceneCoordinates}}
[장면 좌표 — 대목마다 시각·장소·있는 사람]
{{/hasSceneCoordinates}}
{{#sceneCoordinates}}
- {{.}}
{{/sceneCoordinates}}
{{#hasSceneCoordinates}}

{{/hasSceneCoordinates}}
{{#hasCatchphraseLimits}}
[입버릇 한도 — 이번 구간의 대사와 서술을 합친 횟수. 이 한도와 횟수를 본문에 적거나 의식하는 문장을 쓰지 마라]
{{/hasCatchphraseLimits}}
{{#catchphraseLimits}}
- {{.}}
{{/catchphraseLimits}}
{{#hasCatchphraseLimits}}

{{/hasCatchphraseLimits}}
{{#sentenceFrameLimit}}
[문형 한도 — 이번 구간의 서술에서. 대사는 세지 않는다. 이 한도를 본문에 적거나 의식하는 문장을 쓰지 마라]
- {{sentenceFrameLimit}}

{{/sentenceFrameLimit}}
{{#hasWithheldAddressTerms}}
[아직 붙지 않은 호칭 — 뒤 비트에서 처음 붙는다. 이번 구간의 대사와 서술에서 쓰지 말고 이름이나 다른 말로 불러라]
{{#withheldAddressTerms}}
- {{.}}
{{/withheldAddressTerms}}

{{/hasWithheldAddressTerms}}
{{#previousSection}}
[직전 구간 — 이미 완성됨]
{{previousSection}}

{{/previousSection}}
{{#isPreviousSectionUnseen}}
[직전 구간 — 지금 따로 쓰고 있어 보여 줄 수 없다]
이번 구간은 장면의 처음이 아니다. [장면 전체 뼈대]에서 이번 구간보다 앞에 있는 일은 이미 본문에 쓰였다. 앞에 나온 인물·공간·소품을 처음 나온 것처럼 다시 소개하지 말고, 앞에서 벌어진 일을 요약하거나 되짚으며 열지 마라.

{{/isPreviousSectionUnseen}}
[이번 구간 — 이 부분만 확장하라]
{{section}}
{{#upcomingOpening}}

[다음 구간 첫머리 — 아직 일어나지 않은 일]
{{upcomingOpening}}
{{/upcomingOpening}}
{{#finishedNextOpening}}

[다음 구간 첫머리 — 이미 완성된 본문]
{{finishedNextOpening}}
이 글은 바꿀 수 없다. 이번 구간의 마지막 문단이 이 글로 자연스럽게 이어지게 하고, 여기 쓰인 문장·비유·몸짓을 먼저 쓰지 마라.
{{/finishedNextOpening}}

{{#isLeanNarration}}이번 구간의 목표 분량: 뼈대보다 조금 긴 정도. 분량을 채우려고 지문을 늘리지 마라.{{/isLeanNarration}}{{^isLeanNarration}}이번 구간의 목표 분량: 약 {{targetLength}}자 (공백 포함).{{^isUnderLengthRetry}} 채울 재료가 없으면 목표에 못 미친 채 끝내는 쪽이 낫다.{{/isUnderLengthRetry}}{{/isLeanNarration}}{{#hasRetryReasons}}
앞서 쓴 결과가 다음 이유로 반려됐다. 이번에는 어기지 마라: {{retryReasons}}{{/hasRetryReasons}}{{#isUnderLengthRetry}}
앞 판은 목표 분량에 크게 못 미쳤다. 목표까지 채워라. 대사와 대사 사이에 서술이 한 줄도 없는 곳, 사건이 일어났는데 시점 인물이 아직 보고 듣고 움직이지 않은 곳부터 장면으로 펼쳐라. 채울 재료는 이미 정해진 사실 안의 반응·행동·감각이다 — 새 신상이나 과거사를 지어내 분량을 채우지 마라.{{/isUnderLengthRetry}}
