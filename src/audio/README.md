# 테이블 효과음

`cues.ts`에서 마찰음과 감쇠하는 공명음을 합성한다. `index.ts`는 처음 재생할 때만 각 음원을 만들고 이후에는 같은 버퍼를 재사용한다. 전체 13개를 캐시해도 모노 PCM 데이터는 약 603 KiB다. 네트워크 요청이나 별도 음악 파일은 없다.

```ts
import { audio } from './audio'

function onBet() {
  audio.unlock()
  audio.play('chips', -0.3)
}
```

- 탭이나 클릭 처리 중에 `audio.unlock()`을 호출한다. 효과음을 다시 켜는 버튼에서는 `audio.setSound(true)` 다음에 호출한다. 사용자 입력이 없으면 브라우저가 재생을 막을 수 있다.
- 좌우 위치는 `-1`부터 `1`까지이며 기본은 중앙이다. 숨겨진 탭에서 들어오는 소리는 버리고, 동시 재생 수는 10개로 제한한다.
- 카드에는 `deal`, `fold`, `flip`을 사용한다. 베팅에는 `check`, `chips`, `allin`을 사용한다. `allin`과 `win`에는 이미 칩 소리가 포함된다.
- `heartbeat`는 두 번의 짧은 맥동을 한 번 재생한다. 결과는 `win`, `lose`, `tie`로 구분한다. 버튼, 반응, 알림에는 각각 `tap`, `reaction`, `notify`를 사용한다.
- `audio.setSound(boolean)`은 기본 켜짐, `audio.setHaptics(boolean)`은 기본 꺼짐이다. 설정 저장은 UI에서 담당한다. 진동은 기기와 브라우저가 허용할 때만 작동한다.
