# 서울 여행 도시 분석 (AI와 SW 기초 팀 프로젝트)

서울 행정동별 **인구 밀집도(생활인구)**와 **여행 시설 분포**를 지도·그래프로 비교하고, 여행계획표를 만들어 PDF로 저장하는 웹앱입니다. (v7, 2026-12-11)

- 사이트: https://seoki03lee.github.io/seoul-travel-map/
- 자료 파일(CSV·XLS 4개)은 저장소에 들어 있지 않습니다. 사이트를 연 뒤 ① 자료 넣기에서 내 컴퓨터의 파일을 고르면, 파일은 서버로 올라가지 않고 브라우저 안에서만 읽힙니다.
- 지도 배경(한강·공원·길·철도)과 3D 건물은 OpenStreetMap 자료를 간략하게 줄여 `data/`에 넣었습니다. 인터넷 지도 API를 쓰지 않습니다.
- v8 재미 요소(`v8_fun.js`, `v8_fun.css`): 여행 여권 미션 스탬프 12개, 미니 게임 '어디가 1등일까?', 움직이는 머리글·하늘·활주로·그래프 연출. 스탬프는 브라우저(localStorage)에만 저장되고, PDF에는 나오지 않으며, '동작 줄이기' 설정이면 움직임을 끕니다.
- 지도 자료 © OpenStreetMap 기여자 (ODbL)

쓴 라이브러리: MapLibre GL JS 4.7.1 (BSD-3-Clause), SheetJS Community Edition 0.18.5 (Apache-2.0)

글꼴: 나눔스퀘어라운드 (NAVER, SIL Open Font License 1.1) — `lib/fonts`
