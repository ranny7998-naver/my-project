# 밤늦게 도착하는 날 시간표에 24시를 넘는 "숙소 출발" 시각이 보인다

**Symptom**: 도착 일시가 23:00인 여행을 만들면 도착일 탭 머리에 "숙소 출발 25:00"이 보이고, 하루 마감은 그보다 이른 20:00으로 나온다.

**Observed evidence**: `buildTimetable`에 도착 `2027-01-10T23:00`, 출발 `2027-01-12T18:00`, 장소 없음을 넣으면 첫날 결과가 `kind: arrival, departAt: 25:00, cutoff: 20:00`이다(vitest로 값 출력, 2026-12-17 로컬). 화면은 `components/trips/day-timetable.tsx`에서 `day.departAt`을 그대로 쓴다.

**Suspected cause**: `lib/itinerary/schedule.ts`의 `dayFrames`가 도착일 시작을 `도착 + 120분`으로만 계산하고 하루 마감(20:00)과 비교하지 않으며, `formatClock`은 24시를 넘는 분 값을 그대로 출력한다.

**What was tried**: 첫 작업 단위 리뷰에서 발견했고 고치지 않았다. 장소가 들어가지 않는 것은 맞게 동작한다(시작이 마감 뒤라 아무 장소도 들어가지 않는다).

**Proposed next step**: 시작 시각이 하루 마감 이후인 도착일에는 "숙소 출발"을 숨기고 "이날은 일정이 없습니다"만 보이도록 할지 정한 뒤, 이 경우를 `lib/itinerary/schedule.test.ts`에 테스트로 추가한다.
