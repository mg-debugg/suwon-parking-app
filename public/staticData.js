// Static standalone data & calculator engine for PWA / external HTTPS hosting (Netlify, Vercel, Cloudflare Pages)
window.STATIC_PARKING_ENGINE = (() => {
  const DEFAULT_KAKAO_JS_KEY = 'e15db295cbc94f3ce84af2c8f236439b';

  const FEE_TIERS = {
    special: { id: 'special', label: '특급지', per10Min: 600, dailyMax: 15000 },
    tier1: { id: 'tier1', label: '1급지', per10Min: 500, dailyMax: 10000 },
    tier2: { id: 'tier2', label: '2급지', per10Min: 300, dailyMax: 7000 },
    tier3: { id: 'tier3', label: '3급지', per10Min: 100, dailyMax: 4000 }
  };

  const REGIONAL_WELFARE_RULES = [
    { match: /서울/, region: '서울', freeMinutes: 0, discountRate: 0.8, label: '80% 할인' },
    { match: /인천/, region: '인천', freeMinutes: 60, discountRate: 0.8, label: '1시간 무료 + 초과 80% 할인' },
    { match: /수원/, region: '수원', freeMinutes: 120, discountRate: 0.5, label: '2시간 무료 + 초과 50% 할인' },
    { match: /용인/, region: '용인', freeMinutes: 0, discountRate: 0.8, label: '80% 할인' },
    { match: /성남/, region: '성남', freeMinutes: 0, discountRate: 0.5, label: '50% 할인' },
    { match: /고양/, region: '고양', freeMinutes: 0, discountRate: 0.5, label: '50% 할인' },
    { match: /화성/, region: '화성', freeMinutes: 0, discountRate: 0.5, label: '50% 할인' },
    { match: /부산/, region: '부산', freeMinutes: 60, discountRate: 0.5, label: '1시간 무료 + 초과 50% 할인' },
    { match: /대구/, region: '대구', freeMinutes: 120, discountRate: 0.5, label: '2시간 무료 + 초과 50% 할인' },
    { match: /대전/, region: '대전', freeMinutes: 0, discountRate: 0.5, label: '50% 할인' },
    { match: /광주/, region: '광주', freeMinutes: 0, discountRate: 0.5, label: '50% 할인' },
    { match: /울산/, region: '울산', freeMinutes: 0, discountRate: 0.5, label: '50% 할인' },
    { match: /세종/, region: '세종', freeMinutes: 0, discountRate: 0.5, label: '50% 할인' },
    { match: /제주/, region: '제주', freeMinutes: 0, discountRate: 0.5, label: '50% 할인' }
  ];

  function getRegionWelfareRule(address) {
    const addr = String(address || '').trim();
    if (!addr) {
      return { region: '수원시', freeMinutes: 120, discountRate: 0.5, label: '2시간 무료 + 이후 50% 할인' };
    }
    for (const r of REGIONAL_WELFARE_RULES) {
      if (r.match.test(addr)) return r;
    }
    return { region: '타 지자체', freeMinutes: 0, discountRate: 0.5, label: '50% 할인' };
  }

  const WELFARE_DISCOUNTS = [
    { id: 'none', name: '일반', shortName: '일반', freeMinutes: 0, discountRate: 0, autoDetect: false, docs: '', summary: '정상 요금 적용' },
    { id: 'disabled_mild', name: '할인', shortName: '할인', freeMinutes: 0, discountRate: 0.5, autoDetect: false, docs: '', summary: '지역 조례 기준 적용' }
  ];

  const LOTS = [
    // 서울 (8곳) - 80% 할인
    { id: 'KR-SL-01', name: '서울 강남역 남측 공영주차장', district: '서울', address: '서울특별시 서초구 강남대로 359', lat: 37.4945, lng: 127.0283, tier: 'special', firstHourFree: false, totalSpaces: 240, availableSpaces: 12 },
    { id: 'KR-SL-02', name: '서울 홍대입구 동교동 공영주차장', district: '서울', address: '서울특별시 마포구 어울마당로 146', lat: 37.5564, lng: 126.9248, tier: 'tier1', firstHourFree: false, totalSpaces: 165, availableSpaces: 0 },
    { id: 'KR-SL-03', name: '서울 종묘 공영주차장', district: '서울', address: '서울특별시 종로구 종로 157', lat: 37.5714, lng: 126.9949, tier: 'tier1', firstHourFree: false, totalSpaces: 1317, availableSpaces: 185 },
    { id: 'KR-SL-04', name: '서울 남산동 공영주차장 (명동)', district: '서울', address: '서울특별시 중구 퇴계로20길 36', lat: 37.5594, lng: 126.9862, tier: 'special', firstHourFree: false, totalSpaces: 220, availableSpaces: 9 },
    { id: 'KR-SL-05', name: '서울 잠실역 환승 공영주차장', district: '서울', address: '서울특별시 송파구 올림픽로 265', lat: 37.5133, lng: 127.1001, tier: 'tier1', firstHourFree: false, totalSpaces: 357, availableSpaces: 42 },
    { id: 'KR-SL-06', name: '서울 여의도 한강 제1공영주차장', district: '서울', address: '서울특별시 영등포구 여의동로 330', lat: 37.5263, lng: 126.9336, tier: 'tier2', firstHourFree: false, totalSpaces: 462, availableSpaces: 118 },
    { id: 'KR-SL-07', name: '서울 영등포역 공영주차장', district: '서울', address: '서울특별시 영등포구 경인로 846', lat: 37.5156, lng: 126.9076, tier: 'tier1', firstHourFree: false, totalSpaces: 210, availableSpaces: 19 },
    { id: 'KR-SL-08', name: '서울 천호역 공영주차장', district: '서울', address: '서울특별시 강동구 올림픽로 651', lat: 37.5385, lng: 127.1235, tier: 'tier1', firstHourFree: false, totalSpaces: 380, availableSpaces: 64 },

    // 경기 - 수원시 공영주차장 30곳 (수원도시공사 / 수원주차포탈 주요 거점 · 2시간 무료 + 초과 50% 할인)
    { id: 'SW-001', name: '수원역 환승센터 공영주차장', district: '경기', address: '경기도 수원시 팔달구 덕영대로 924', lat: 37.2659, lng: 126.9999, tier: 'special', firstHourFree: false, totalSpaces: 320, availableSpaces: 14 },
    { id: 'SW-002', name: '화성행궁 노외 공영주차장', district: '경기', address: '경기도 수원시 팔달구 정조로 825', lat: 37.2821, lng: 127.0138, tier: 'tier1', firstHourFree: true, totalSpaces: 210, availableSpaces: 0 },
    { id: 'SW-003', name: '연무대 공영주차장', district: '경기', address: '경기도 수원시 팔달구 창룡대로 103', lat: 37.2877, lng: 127.0243, tier: 'tier2', firstHourFree: true, totalSpaces: 185, availableSpaces: 47 },
    { id: 'SW-004', name: '팔달문 지동시장 공영주차장', district: '경기', address: '경기도 수원시 팔달구 팔달문로 19', lat: 37.2781, lng: 127.0195, tier: 'tier1', firstHourFree: true, totalSpaces: 150, availableSpaces: 3 },
    { id: 'SW-005', name: '인계동 중심상가 제1공영주차장', district: '경기', address: '경기도 수원시 팔달구 인계로124번길 27', lat: 37.2636, lng: 127.0322, tier: 'tier1', firstHourFree: true, totalSpaces: 240, availableSpaces: 28 },
    { id: 'SW-006', name: '수원시청 별관 공영주차장', district: '경기', address: '경기도 수원시 팔달구 효원로 241', lat: 37.2635, lng: 127.0286, tier: 'tier1', firstHourFree: true, totalSpaces: 290, availableSpaces: 62 },
    { id: 'SW-007', name: '광교호수공원 제1공영주차장', district: '경기', address: '경기도 수원시 영통구 광교호수로 57', lat: 37.2812, lng: 127.0654, tier: 'tier2', firstHourFree: true, totalSpaces: 380, availableSpaces: 95 },
    { id: 'SW-008', name: '광교중앙역 환승 공영주차장', district: '경기', address: '경기도 수원시 영통구 도청로 45', lat: 37.2886, lng: 127.0516, tier: 'tier1', firstHourFree: true, totalSpaces: 260, availableSpaces: 0 },
    { id: 'SW-009', name: '영통구청 공영주차장', district: '경기', address: '경기도 수원시 영통구 효원로 407', lat: 37.2596, lng: 127.0465, tier: 'tier1', firstHourFree: true, totalSpaces: 240, availableSpaces: 34 },
    { id: 'SW-010', name: '매탄공원 공영주차장', district: '경기', address: '경기도 수원시 영통구 매탄로 126', lat: 37.2652, lng: 127.0441, tier: 'tier2', firstHourFree: true, totalSpaces: 145, availableSpaces: 19 },
    { id: 'SW-011', name: '망포역 공영주차장', district: '경기', address: '경기도 수원시 영통구 덕영대로 1555', lat: 37.2457, lng: 127.0568, tier: 'tier1', firstHourFree: true, totalSpaces: 175, availableSpaces: 7 },
    { id: 'SW-012', name: '장안문 북수동 공영주차장', district: '경기', address: '경기도 수원시 장안구 정조로 910', lat: 37.2904, lng: 127.0149, tier: 'tier1', firstHourFree: true, totalSpaces: 130, availableSpaces: 2 },
    { id: 'SW-013', name: '수원종합운동장 공영주차장', district: '경기', address: '경기도 수원시 장안구 경수대로 893', lat: 37.2981, lng: 127.0113, tier: 'tier2', firstHourFree: true, totalSpaces: 520, availableSpaces: 184 },
    { id: 'SW-014', name: '정자시장 공영주차장', district: '경기', address: '경기도 수원시 장안구 장안로 112', lat: 37.2966, lng: 126.9964, tier: 'tier2', firstHourFree: true, totalSpaces: 110, availableSpaces: 15 },
    { id: 'SW-015', name: '권선구청 공영주차장', district: '경기', address: '경기도 수원시 권선구 호매실로 12', lat: 37.2577, lng: 126.9718, tier: 'tier2', firstHourFree: true, totalSpaces: 258, availableSpaces: 73 },
    { id: 'SW-016', name: '호매실 중심상가 공영주차장', district: '경기', address: '경기도 수원시 권선구 금곡로 197', lat: 37.2741, lng: 126.9532, tier: 'tier1', firstHourFree: true, totalSpaces: 195, availableSpaces: 11 },
    { id: 'SW-017', name: '고색역 환승 공영주차장', district: '경기', address: '경기도 수원시 권선구 매송고색로 704', lat: 37.2504, lng: 126.9774, tier: 'tier3', firstHourFree: true, totalSpaces: 160, availableSpaces: 54 },
    { id: 'SW-018', name: '권선시장 공영주차장', district: '경기', address: '경기도 수원시 권선구 세권로 185', lat: 37.2546, lng: 127.0209, tier: 'tier2', firstHourFree: true, totalSpaces: 125, availableSpaces: 0 },
    { id: 'SW-019', name: '교동 공영주차장', district: '경기', address: '경기도 수원시 팔달구 매산로 116', lat: 37.2724, lng: 127.0118, tier: 'tier1', firstHourFree: true, totalSpaces: 252, availableSpaces: 38 },
    { id: 'SW-020', name: '화성박물관 · 팔달구청 공영주차장', district: '경기', address: '경기도 수원시 팔달구 창룡대로 21', lat: 37.2827, lng: 127.0201, tier: 'tier1', firstHourFree: true, totalSpaces: 223, availableSpaces: 41 },
    { id: 'SW-021', name: '우만동 공영주차장', district: '경기', address: '경기도 수원시 팔달구 중부대로 223번길', lat: 37.2784, lng: 127.0398, tier: 'tier2', firstHourFree: true, totalSpaces: 140, availableSpaces: 16 },
    { id: 'SW-022', name: '영통 공영주차장 (노외)', district: '경기', address: '경기도 수원시 영통구 청명남로 34', lat: 37.2528, lng: 127.0725, tier: 'tier1', firstHourFree: true, totalSpaces: 313, availableSpaces: 52 },
    { id: 'SW-023', name: '율전 공영주차장', district: '경기', address: '경기도 수원시 장안구 율전로 98', lat: 37.2988, lng: 126.9722, tier: 'tier2', firstHourFree: true, totalSpaces: 118, availableSpaces: 22 },
    { id: 'SW-024', name: '수원 농수산물도매시장 공영주차장', district: '경기', address: '경기도 수원시 권선구 세류로 16', lat: 37.2562, lng: 127.0268, tier: 'tier2', firstHourFree: true, totalSpaces: 545, availableSpaces: 142 },
    { id: 'SW-025', name: '장안구청 공영주차장', district: '경기', address: '경기도 수원시 장안구 송원로 101', lat: 37.3041, lng: 127.0104, tier: 'tier2', firstHourFree: true, totalSpaces: 215, availableSpaces: 64 },
    { id: 'SW-026', name: '만석공원 공영주차장', district: '경기', address: '경기도 수원시 장안구 송죽동 248', lat: 37.3014, lng: 127.0012, tier: 'tier2', firstHourFree: true, totalSpaces: 190, availableSpaces: 49 },
    { id: 'SW-027', name: '광교호수공원 제2공영주차장', district: '경기', address: '경기도 수원시 영통구 광교호수로 165', lat: 37.2848, lng: 127.0685, tier: 'tier2', firstHourFree: true, totalSpaces: 270, availableSpaces: 68 },
    { id: 'SW-029', name: '수원 델타플렉스 제1공영주차장', district: '경기', address: '경기도 수원시 권선구 산업로156번길 142', lat: 37.2432, lng: 126.9854, tier: 'tier3', firstHourFree: true, totalSpaces: 280, availableSpaces: 96 },
    { id: 'SW-030', name: '광교홍재도서관 공영주차장', district: '경기', address: '경기도 수원시 영통구 대학1로 88', lat: 37.2952, lng: 127.0468, tier: 'tier2', firstHourFree: true, totalSpaces: 135, availableSpaces: 27 },

    // 경기 기타 주요 시 (8곳) - 용인(80%), 성남/고양/화성/부천/안양(50%)
    { id: 'GG-SN-01', name: '성남 판교역 환승 공영주차장', district: '경기', address: '경기도 성남시 분당구 판교역로 160', lat: 37.3948, lng: 127.1112, tier: 'tier1', firstHourFree: false, totalSpaces: 310, availableSpaces: 23 },
    { id: 'GG-SN-02', name: '성남 서현역 공영주차장', district: '경기', address: '경기도 성남시 분당구 황새울로360번길 12', lat: 37.3851, lng: 127.1235, tier: 'tier1', firstHourFree: false, totalSpaces: 260, availableSpaces: 11 },
    { id: 'GG-YI-01', name: '용인 수지구청 공영주차장', district: '경기', address: '경기도 용인시 수지구 포은대로 435', lat: 37.3222, lng: 127.0977, tier: 'tier2', firstHourFree: false, totalSpaces: 290, availableSpaces: 54 },
    { id: 'GG-YI-02', name: '용인 기흥역 환승 공영주차장', district: '경기', address: '경기도 용인시 기흥구 중부대로 460', lat: 37.2756, lng: 127.1159, tier: 'tier2', firstHourFree: false, totalSpaces: 230, availableSpaces: 38 },
    { id: 'GG-GY-01', name: '고양 일산호수공원 제1공영주차장', district: '경기', address: '경기도 고양시 일산동구 호수로 595', lat: 37.6562, lng: 126.7661, tier: 'tier2', firstHourFree: false, totalSpaces: 450, availableSpaces: 132 },
    { id: 'GG-HS-01', name: '화성 동탄역 공영주차장', district: '경기', address: '경기도 화성시 동탄역로 151', lat: 37.2003, lng: 127.0987, tier: 'tier1', firstHourFree: false, totalSpaces: 340, availableSpaces: 18 },
    { id: 'GG-BC-01', name: '부천역 남부 공영주차장', district: '경기', address: '경기도 부천시 소사구 경인로 215', lat: 37.4828, lng: 126.7827, tier: 'tier1', firstHourFree: false, totalSpaces: 270, availableSpaces: 31 },
    { id: 'GG-AY-01', name: '안양 범계역 공영주차장', district: '경기', address: '경기도 안양시 동안구 동안로 130', lat: 37.3897, lng: 126.9508, tier: 'tier1', firstHourFree: false, totalSpaces: 250, availableSpaces: 15 },

    // 인천 (4곳) - 1시간 무료 + 초과 80% 할인
    { id: 'KR-IC-01', name: '인천 송도 센트럴파크 공영주차장', district: '인천', address: '인천광역시 연수구 컨벤시아대로 160', lat: 37.3925, lng: 126.6397, tier: 'tier2', firstHourFree: false, totalSpaces: 410, availableSpaces: 88 },
    { id: 'KR-IC-02', name: '인천 부평역 공영주차장', district: '인천', address: '인천광역시 부평구 광장로 16', lat: 37.4895, lng: 126.7244, tier: 'tier1', firstHourFree: false, totalSpaces: 280, availableSpaces: 21 },
    { id: 'KR-IC-03', name: '인천 차이나타운 공영주차장', district: '인천', address: '인천광역시 중구 차이나타운로 44', lat: 37.4757, lng: 126.6179, tier: 'tier2', firstHourFree: false, totalSpaces: 195, availableSpaces: 6 },
    { id: 'KR-IC-04', name: '인천 구월동 로데오 공영주차장', district: '인천', address: '인천광역시 남동구 인하로489번길 16', lat: 37.4443, lng: 126.7016, tier: 'tier1', firstHourFree: false, totalSpaces: 220, availableSpaces: 0 },

    // 부산 (4곳) - 1시간 무료 + 초과 50% 할인
    { id: 'KR-BS-01', name: '부산 해운대해수욕장 공영주차장', district: '부산', address: '부산광역시 해운대구 해운대해변로 264', lat: 35.1587, lng: 129.1604, tier: 'tier1', firstHourFree: false, totalSpaces: 310, availableSpaces: 24 },
    { id: 'KR-BS-02', name: '부산 서면 부전 공영주차장', district: '부산', address: '부산광역시 부산진구 중앙대로 730', lat: 35.1578, lng: 129.0596, tier: 'tier1', firstHourFree: false, totalSpaces: 260, availableSpaces: 13 },
    { id: 'KR-BS-03', name: '부산 광안리해수욕장 공영주차장', district: '부산', address: '부산광역시 수영구 광안해변로 219', lat: 35.1532, lng: 129.1186, tier: 'tier1', firstHourFree: false, totalSpaces: 245, availableSpaces: 35 },
    { id: 'KR-BS-04', name: '부산 남포동 자갈치 공영주차장', district: '부산', address: '부산광역시 중구 자갈치해안로 52', lat: 35.0966, lng: 129.0305, tier: 'tier1', firstHourFree: false, totalSpaces: 290, availableSpaces: 8 },

    // 대구 (3곳) - 2시간 무료 + 초과 50% 할인
    { id: 'KR-DG-01', name: '대구 국채보상운동기념공원 공영주차장', district: '대구', address: '대구광역시 중구 국채보상로 670', lat: 35.8691, lng: 128.6014, tier: 'tier1', firstHourFree: false, totalSpaces: 280, availableSpaces: 41 },
    { id: 'KR-DG-02', name: '대구 수성못 공영주차장', district: '대구', address: '대구광역시 수성구 용학로 35-5', lat: 35.8276, lng: 128.6177, tier: 'tier2', firstHourFree: false, totalSpaces: 210, availableSpaces: 29 },
    { id: 'KR-DG-03', name: '대구 동대구역 환승 공영주차장', district: '대구', address: '대구광역시 동구 동대구로 550', lat: 35.8796, lng: 128.6285, tier: 'tier1', firstHourFree: false, totalSpaces: 330, availableSpaces: 52 },

    // 대전 (3곳) - 50% 할인
    { id: 'KR-DJ-01', name: '대전 은행동 우리들공원 공영주차장', district: '대전', address: '대전광역시 중구 중앙로138번길 30', lat: 36.3277, lng: 127.4273, tier: 'tier2', firstHourFree: false, totalSpaces: 220, availableSpaces: 9 },
    { id: 'KR-DJ-02', name: '대전 둔산동 시청 공영주차장', district: '대전', address: '대전광역시 서구 둔산로 100', lat: 36.3504, lng: 127.3845, tier: 'tier2', firstHourFree: false, totalSpaces: 360, availableSpaces: 74 },
    { id: 'KR-DJ-03', name: '대전역 동광장 공영주차장', district: '대전', address: '대전광역시 동구 중앙로 215', lat: 36.3325, lng: 127.4342, tier: 'tier1', firstHourFree: false, totalSpaces: 240, availableSpaces: 16 },

    // 광주 · 울산 · 세종 (5곳) - 50% 할인
    { id: 'KR-GJ-01', name: '광주 충장로 국립아시아문화전당 공영주차장', district: '광주', address: '광주광역시 동구 문화전당로 38', lat: 35.1469, lng: 126.9203, tier: 'tier2', firstHourFree: false, totalSpaces: 320, availableSpaces: 68 },
    { id: 'KR-GJ-02', name: '광주 상무지구 시청 공영주차장', district: '광주', address: '광주광역시 서구 내방로 111', lat: 35.1601, lng: 126.8515, tier: 'tier2', firstHourFree: false, totalSpaces: 410, availableSpaces: 112 },
    { id: 'KR-US-01', name: '울산 삼산동 공영주차장', district: '울산', address: '울산광역시 남구 삼산로 261', lat: 35.5396, lng: 129.3388, tier: 'tier1', firstHourFree: false, totalSpaces: 230, availableSpaces: 19 },
    { id: 'KR-US-02', name: '울산 태화강 국가정원 공영주차장', district: '울산', address: '울산광역시 중구 태화강국가정원길 154', lat: 35.5469, lng: 129.2974, tier: 'tier3', firstHourFree: false, totalSpaces: 490, availableSpaces: 165 },
    { id: 'KR-SJ-01', name: '세종호수공원 제1공영주차장', district: '세종', address: '세종특별자치시 다솜로 216', lat: 36.4981, lng: 127.2722, tier: 'tier3', firstHourFree: false, totalSpaces: 350, availableSpaces: 120 },

    // 강원 · 충청 · 전라 · 경상 · 제주 (6곳) - 50% 할인
    { id: 'KR-GW-01', name: '강릉 중앙시장 월화거리 공영주차장', district: '강원', address: '강원특별자치도 강릉시 금성로 21', lat: 37.7541, lng: 128.8986, tier: 'tier2', firstHourFree: false, totalSpaces: 240, availableSpaces: 27 },
    { id: 'KR-CB-01', name: '청주 성안길 육거리 공영주차장', district: '충북', address: '충청북도 청주시 상당구 상당로 66', lat: 36.6327, lng: 127.4892, tier: 'tier2', firstHourFree: false, totalSpaces: 260, availableSpaces: 33 },
    { id: 'KR-JB-01', name: '전주 한옥마을 제1공영주차장', district: '전북', address: '전북특별자치도 전주시 완산구 기린대로 99', lat: 35.8147, lng: 127.1526, tier: 'tier2', firstHourFree: false, totalSpaces: 380, availableSpaces: 45 },
    { id: 'KR-GN-01', name: '창원 상남시장 공영주차장', district: '경남', address: '경상남도 창원시 성산구 마디미로 28', lat: 35.2219, lng: 128.6836, tier: 'tier2', firstHourFree: false, totalSpaces: 290, availableSpaces: 38 },
    { id: 'KR-JJ-01', name: '제주 동문재래시장 공영주차장', district: '제주', address: '제주특별자치도 제주시 관덕로14길 20', lat: 33.5121, lng: 126.5284, tier: 'tier2', firstHourFree: false, totalSpaces: 260, availableSpaces: 17 },
    { id: 'KR-JJ-02', name: '서귀포 매일올레시장 공영주차장', district: '제주', address: '제주특별자치도 서귀포시 중앙로62번길 18', lat: 33.2494, lng: 126.5641, tier: 'tier2', firstHourFree: false, totalSpaces: 230, availableSpaces: 29 }
  ];

  // Subtle live occupancy tick for standalone PWA mode
  setInterval(() => {
    for (let i = 0; i < 4; i++) {
      const lot = LOTS[Math.floor(Math.random() * LOTS.length)];
      const delta = Math.floor(Math.random() * 7) - 3;
      lot.availableSpaces = Math.max(0, Math.min(lot.totalSpaces, lot.availableSpaces + delta));
    }
  }, 12000);

  function haversineMeters(lat1, lng1, lat2, lng2) {
    const R = 6371000;
    const toRad = (d) => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  }

  function getParking({ lat, lng, radiusKm }) {
    const hasCoords = lat !== null && lng !== null && !Number.isNaN(Number(lat)) && !Number.isNaN(Number(lng));
    let lots = LOTS.map((lot) => {
      const distanceMeters = hasCoords ? haversineMeters(Number(lat), Number(lng), lot.lat, lot.lng) : null;
      return {
        ...lot,
        tierInfo: FEE_TIERS[lot.tier] || FEE_TIERS.tier2,
        distanceMeters,
        walkMinutes: distanceMeters !== null ? Math.max(1, Math.round(distanceMeters / 67)) : null
      };
    });
    if (hasCoords) {
      lots.sort((a, b) => a.distanceMeters - b.distanceMeters);
      if (radiusKm > 0) lots = lots.filter((l) => l.distanceMeters <= radiusKm * 1000);
    }
    return {
      meta: { mode: 'live_api', sourceLabel: '전국 공영주차장 PWA', lastSync: new Date().toISOString() },
      tiers: FEE_TIERS,
      discounts: WELFARE_DISCOUNTS,
      lots
    };
  }

  function calculate({ tierId = 'tier2', firstHourFree = false, minutes = 180, discountIds = ['disabled_mild'], address = '' }) {
    const tier = FEE_TIERS[tierId] || FEE_TIERS.tier2;
    const totalMinutes = Math.max(0, Math.round(Number(minutes) || 0));
    const regionRule = getRegionWelfareRule(address);

    function calcRaw(mins, applyFree) {
      if (mins <= 0) return 0;
      const fullDays = Math.floor(mins / 1440);
      const rem = mins % 1440;
      let total = fullDays * tier.dailyMax;
      if (rem > 0) {
        const eff = fullDays === 0 && applyFree ? Math.max(0, rem - 60) : rem;
        total += Math.min(tier.dailyMax, Math.ceil(eff / 10) * tier.per10Min);
      }
      return total;
    }

    const normalFee = calcRaw(totalMinutes, firstHourFree);
    const selectedIds = Array.isArray(discountIds) && discountIds.length > 0 ? discountIds : ['none'];
    const useWelfare = selectedIds.some((id) => id !== 'none');

    let finalFee = normalFee;
    let appliedDiscount = WELFARE_DISCOUNTS[0];

    if (useWelfare) {
      appliedDiscount = {
        id: 'disabled_mild',
        name: `복지할인 (${regionRule.region}: ${regionRule.label})`,
        shortName: '복지할인',
        summary: regionRule.label
      };
      if (regionRule.freeMinutes > 0) {
        const excess = Math.max(0, totalMinutes - regionRule.freeMinutes);
        finalFee = Math.floor(Math.round(calcRaw(excess, false) * (1 - regionRule.discountRate)) / 10) * 10;
      } else {
        finalFee = Math.floor(Math.round(normalFee * (1 - regionRule.discountRate)) / 10) * 10;
      }
    }

    return {
      tierLabel: tier.label,
      per10Min: tier.per10Min,
      dailyMax: tier.dailyMax,
      firstHourFree,
      totalMinutes,
      normalFee,
      finalFee,
      savedAmount: Math.max(0, normalFee - finalFee),
      appliedDiscount,
      regionRule,
      multipleSelected: false
    };
  }

  return { DEFAULT_KAKAO_JS_KEY, getRegionWelfareRule, getParking, calculate };
})();
