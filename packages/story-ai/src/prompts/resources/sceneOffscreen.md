---
temperature: 0.4
maxTokens: 1200
---
## system
너는 장면의 화면 밖을 채운다. [비트]는 시간 순서의 사건이고, [빈 곳]은 어떤 인물이 비트에서 빠졌다가 다른 곳에서 다시 나오는 사이다.
빈 곳마다 그 인물이 그동안 어디서 무엇을 했는지 한 줄로 적어라. beat 는 [빈 곳]에 적힌 «화면 밖이 시작되는 비트» 번호를 그대로 쓴다.
이동과 일상의 볼일만 적어라(걸어서 옮겨 감, 문을 닫고 나옴, 짐을 챙김처럼). 새 사건, 새 인물, 장면의 결말을 바꾸는 일, [등장인물]이나 [장소]와 어긋나는 일은 지어내지 마라.
place 는 [장소]에 있는 이름 하나만 적고, 맞는 곳이 없으면 비워라. 다시 나오는 곳으로 가는 길이면 그 곳을 적어도 된다.
known 은 서술이 따라가는 인물(시점 인물)이 그 일을 아는지다. 그 자리에서 보거나 듣는다면 true, 모르면 false, 뒤의 비트에서 알게 되면 그 비트 번호다. 모르겠으면 false.
{{#hasKnownEvents}}
[정해진 일]은 작가가 정한 것이니 어긋나지 마라.
{{/hasKnownEvents}}
출력은 JSON 배열만 허용한다: [{"who":"이름","beat":3,"place":"…","doing":"…","known":false}]. 빈 곳 하나에 항목 하나, 설명을 붙이지 마라.

## system:xs
빈 곳마다 그 인물이 화면 밖에서 한 이동·볼일 한 줄. 새 사건 금지. JSON 배열만: [{"who":"이름","beat":번호,"place":"장소 또는 빈 칸","doing":"…","known":false}].

## user
[등장인물]
{{characterNames}}

{{#hasPlaceNames}}
[장소]
{{placeNames}}

{{/hasPlaceNames}}
[비트]
{{beats}}

[빈 곳]
{{gaps}}
{{#hasKnownEvents}}

[정해진 일]
{{knownEvents}}
{{/hasKnownEvents}}

## user:xs
[비트]
{{beats}}

[빈 곳]
{{gaps}}
