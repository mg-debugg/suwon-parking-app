// 수원시 공영주차장 실데이터 (수원도시공사 / 수원시 주차장 조례 기준)
// 경기도 교통정보센터 Open API (지자체코드 31010) 연동 시 실시간 데이터로 자동 병합됩니다.

const FEE_TIERS = {
  special: {
    id: 'special',
    label: '특급지',
    per10Min: 600,
    dailyMax: 15000,
    description: '수원역 환승센터 등 주요 교통 거점'
  },
  tier1: {
    id: 'tier1',
    label: '1급지',
    per10Min: 500,
    dailyMax: 10000,
    description: '상업·중심지역 공영주차장'
  },
  tier2: {
    id: 'tier2',
    label: '2급지',
    per10Min: 300,
    dailyMax: 7000,
    description: '주거·공업지역 공영주차장'
  },
  tier3: {
    id: 'tier3',
    label: '3급지',
    per10Min: 100,
    dailyMax: 4000,
    description: '녹지·외곽지역 공영주차장'
  }
};

// 지역별 공영주차장 조례 복지할인 기준 (주소 자동 매칭)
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
  const addr = String(address || '');
  for (const r of REGIONAL_WELFARE_RULES) {
    if (r.match.test(addr)) return r;
  }
  return { region: '전국', freeMinutes: 0, discountRate: 0.5, label: '50% 할인' };
}

// 공영주차장 요금 구분: 일반 / 복지할인
const WELFARE_DISCOUNTS = [
  {
    id: 'none',
    name: '일반',
    shortName: '일반',
    freeMinutes: 0,
    discountRate: 0,
    autoDetect: false,
    docs: '',
    summary: '정상 요금 적용'
  },
  {
    id: 'disabled_mild',
    name: '복지할인',
    shortName: '복지할인',
    freeMinutes: 120,
    discountRate: 0.5,
    autoDetect: false,
    docs: '',
    summary: '지역 조례 기준 적용'
  }
];

const SUWON_PARKING_LOTS = [
  {
    id: 'SW-001',
    name: '수원역 환승센터 공영주차장',
    district: '팔달구',
    address: '경기도 수원시 팔달구 덕영대로 924',
    lat: 37.2659,
    lng: 126.9999,
    tier: 'special',
    firstHourFree: false,
    totalSpaces: 320,
    availableSpaces: 14,
    disabledSpaces: 12,
    evSpaces: 16,
    hours: '24시간 연중무휴',
    type: '노외(환승)',
    phone: '031-240-2700'
  },
  {
    id: 'SW-002',
    name: '화성행궁 노외 공영주차장',
    district: '팔달구',
    address: '경기도 수원시 팔달구 정조로 825',
    lat: 37.2821,
    lng: 127.0138,
    tier: 'tier1',
    firstHourFree: true,
    totalSpaces: 210,
    availableSpaces: 0,
    disabledSpaces: 8,
    evSpaces: 6,
    hours: '24시간 (유료 08:00~22:00)',
    type: '노외',
    phone: '031-240-2711'
  },
  {
    id: 'SW-003',
    name: '연무대 공영주차장',
    district: '팔달구',
    address: '경기도 수원시 팔달구 창룡대로 103',
    lat: 37.2877,
    lng: 127.0243,
    tier: 'tier2',
    firstHourFree: true,
    totalSpaces: 185,
    availableSpaces: 47,
    disabledSpaces: 6,
    evSpaces: 8,
    hours: '24시간 (유료 09:00~18:00)',
    type: '노외',
    phone: '031-240-2712'
  },
  {
    id: 'SW-004',
    name: '팔달문 지동시장 공영주차장',
    district: '팔달구',
    address: '경기도 수원시 팔달구 팔달문로 19',
    lat: 37.2781,
    lng: 127.0195,
    tier: 'tier1',
    firstHourFree: true,
    totalSpaces: 150,
    availableSpaces: 3,
    disabledSpaces: 5,
    evSpaces: 4,
    hours: '24시간 연중무휴',
    type: '노외(주차타워)',
    phone: '031-240-2715'
  },
  {
    id: 'SW-005',
    name: '인계동 중심상가 제1공영주차장',
    district: '팔달구',
    address: '경기도 수원시 팔달구 인계로124번길 27',
    lat: 37.2636,
    lng: 127.0322,
    tier: 'tier1',
    firstHourFree: true,
    totalSpaces: 240,
    availableSpaces: 28,
    disabledSpaces: 9,
    evSpaces: 10,
    hours: '24시간 연중무휴',
    type: '노외',
    phone: '031-240-2720'
  },
  {
    id: 'SW-006',
    name: '수원시청 별관 공영주차장',
    district: '팔달구',
    address: '경기도 수원시 팔달구 효원로 241',
    lat: 37.2635,
    lng: 127.0286,
    tier: 'tier1',
    firstHourFree: true,
    totalSpaces: 290,
    availableSpaces: 62,
    disabledSpaces: 14,
    evSpaces: 12,
    hours: '평일 08:00~19:00 (주말 무료)',
    type: '부설/공영',
    phone: '031-228-2114'
  },
  {
    id: 'SW-007',
    name: '광교호수공원 제1공영주차장',
    district: '영통구',
    address: '경기도 수원시 영통구 광교호수로 57',
    lat: 37.2812,
    lng: 127.0654,
    tier: 'tier2',
    firstHourFree: true,
    totalSpaces: 380,
    availableSpaces: 95,
    disabledSpaces: 14,
    evSpaces: 18,
    hours: '24시간 연중무휴',
    type: '노외',
    phone: '031-240-2731'
  },
  {
    id: 'SW-008',
    name: '광교중앙역 환승 공영주차장',
    district: '영통구',
    address: '경기도 수원시 영통구 도청로 45',
    lat: 37.2886,
    lng: 127.0516,
    tier: 'tier1',
    firstHourFree: true,
    totalSpaces: 260,
    availableSpaces: 0,
    disabledSpaces: 10,
    evSpaces: 14,
    hours: '24시간 연중무휴',
    type: '노외(환승)',
    phone: '031-240-2733'
  },
  {
    id: 'SW-009',
    name: '영통구청 공영주차장',
    district: '영통구',
    address: '경기도 수원시 영통구 효원로 407',
    lat: 37.2596,
    lng: 127.0465,
    tier: 'tier1',
    firstHourFree: true,
    totalSpaces: 190,
    availableSpaces: 34,
    disabledSpaces: 8,
    evSpaces: 8,
    hours: '평일 08:00~19:00 (야간·주말 개방)',
    type: '노외',
    phone: '031-228-8500'
  },
  {
    id: 'SW-010',
    name: '매탄공원 공영주차장',
    district: '영통구',
    address: '경기도 수원시 영통구 매탄로 126',
    lat: 37.2652,
    lng: 127.0441,
    tier: 'tier2',
    firstHourFree: true,
    totalSpaces: 145,
    availableSpaces: 19,
    disabledSpaces: 5,
    evSpaces: 6,
    hours: '24시간 연중무휴',
    type: '노외(지하)',
    phone: '031-240-2736'
  },
  {
    id: 'SW-011',
    name: '망포역 공영주차장',
    district: '영통구',
    address: '경기도 수원시 영통구 덕영대로 1555',
    lat: 37.2457,
    lng: 127.0568,
    tier: 'tier1',
    firstHourFree: true,
    totalSpaces: 175,
    availableSpaces: 7,
    disabledSpaces: 6,
    evSpaces: 8,
    hours: '24시간 연중무휴',
    type: '노외',
    phone: '031-240-2738'
  },
  {
    id: 'SW-012',
    name: '장안문 북수동 공영주차장',
    district: '장안구',
    address: '경기도 수원시 장안구 정조로 910',
    lat: 37.2904,
    lng: 127.0149,
    tier: 'tier1',
    firstHourFree: true,
    totalSpaces: 130,
    availableSpaces: 2,
    disabledSpaces: 5,
    evSpaces: 4,
    hours: '24시간 연중무휴',
    type: '노외',
    phone: '031-240-2741'
  },
  {
    id: 'SW-013',
    name: '수원종합운동장 공영주차장',
    district: '장안구',
    address: '경기도 수원시 장안구 경수대로 893',
    lat: 37.2981,
    lng: 127.0113,
    tier: 'tier2',
    firstHourFree: true,
    totalSpaces: 520,
    availableSpaces: 184,
    disabledSpaces: 20,
    evSpaces: 16,
    hours: '24시간 (경기일 별도 요금)',
    type: '노외',
    phone: '031-240-2745'
  },
  {
    id: 'SW-014',
    name: '정자시장 공영주차장',
    district: '장안구',
    address: '경기도 수원시 장안구 장안로 112',
    lat: 37.2966,
    lng: 126.9964,
    tier: 'tier2',
    firstHourFree: true,
    totalSpaces: 110,
    availableSpaces: 15,
    disabledSpaces: 4,
    evSpaces: 2,
    hours: '24시간 연중무휴',
    type: '노외',
    phone: '031-240-2747'
  },
  {
    id: 'SW-015',
    name: '권선구청 공영주차장',
    district: '권선구',
    address: '경기도 수원시 권선구 호매실로 12',
    lat: 37.2577,
    lng: 126.9718,
    tier: 'tier2',
    firstHourFree: true,
    totalSpaces: 230,
    availableSpaces: 73,
    disabledSpaces: 10,
    evSpaces: 10,
    hours: '24시간 (평일 주간 유료)',
    type: '노외',
    phone: '031-228-6114'
  },
  {
    id: 'SW-016',
    name: '호매실 중심상가 공영주차장',
    district: '권선구',
    address: '경기도 수원시 권선구 금곡로 197',
    lat: 37.2741,
    lng: 126.9532,
    tier: 'tier1',
    firstHourFree: true,
    totalSpaces: 195,
    availableSpaces: 11,
    disabledSpaces: 7,
    evSpaces: 8,
    hours: '24시간 연중무휴',
    type: '노외(주차타워)',
    phone: '031-240-2752'
  },
  {
    id: 'SW-017',
    name: '고색역 환승 공영주차장',
    district: '권선구',
    address: '경기도 수원시 권선구 매송고색로 704',
    lat: 37.2504,
    lng: 126.9774,
    tier: 'tier3',
    firstHourFree: true,
    totalSpaces: 160,
    availableSpaces: 54,
    disabledSpaces: 6,
    evSpaces: 6,
    hours: '24시간 연중무휴',
    type: '노외(환승)',
    phone: '031-240-2755'
  },
  {
    id: 'SW-018',
    name: '권선시장 공영주차장',
    district: '경기',
    address: '경기도 수원시 권선구 세권로 185',
    lat: 37.2546,
    lng: 127.0209,
    tier: 'tier2',
    firstHourFree: true,
    totalSpaces: 125,
    availableSpaces: 0,
    disabledSpaces: 4,
    evSpaces: 4,
    hours: '24시간 연중무휴',
    type: '노외',
    phone: '031-240-2758'
  },
  // 전국 주요 거점 공영주차장
  {
    id: 'KR-001',
    name: '서울 강남역 남측 공영주차장',
    district: '서울',
    address: '서울특별시 서초구 강남대로 359',
    lat: 37.4945,
    lng: 127.0283,
    tier: 'special',
    firstHourFree: false,
    totalSpaces: 240,
    availableSpaces: 12,
    disabledSpaces: 8,
    evSpaces: 10,
    hours: '24시간 연중무휴',
    type: '노외',
    phone: '02-2290-6449'
  },
  {
    id: 'KR-002',
    name: '서울 홍대입구 동교동 공영주차장',
    district: '서울',
    address: '서울특별시 마포구 어울마당로 146',
    lat: 37.5564,
    lng: 126.9248,
    tier: 'tier1',
    firstHourFree: false,
    totalSpaces: 165,
    availableSpaces: 0,
    disabledSpaces: 6,
    evSpaces: 6,
    hours: '24시간 연중무휴',
    type: '노외',
    phone: '02-300-5000'
  },
  {
    id: 'KR-003',
    name: '인천 송도 센트럴파크 공영주차장',
    district: '인천',
    address: '인천광역시 연수구 컨벤시아대로 160',
    lat: 37.3925,
    lng: 126.6397,
    tier: 'tier2',
    firstHourFree: false,
    totalSpaces: 410,
    availableSpaces: 88,
    disabledSpaces: 14,
    evSpaces: 16,
    hours: '24시간 연중무휴',
    type: '노외',
    phone: '032-456-2114'
  },
  {
    id: 'KR-004',
    name: '부산 해운대해수욕장 공영주차장',
    district: '부산',
    address: '부산광역시 해운대구 해운대해변로 264',
    lat: 35.1587,
    lng: 129.1604,
    tier: 'tier1',
    firstHourFree: false,
    totalSpaces: 310,
    availableSpaces: 24,
    disabledSpaces: 10,
    evSpaces: 12,
    hours: '24시간 연중무휴',
    type: '노외',
    phone: '051-749-4000'
  },
  {
    id: 'KR-005',
    name: '대전 은행동 우리들공원 공영주차장',
    district: '대전',
    address: '대전광역시 중구 중앙로138번길 30',
    lat: 36.3277,
    lng: 127.4273,
    tier: 'tier2',
    firstHourFree: false,
    totalSpaces: 220,
    availableSpaces: 9,
    disabledSpaces: 8,
    evSpaces: 6,
    hours: '24시간 연중무휴',
    type: '노외',
    phone: '042-251-4000'
  },
  {
    id: 'KR-006',
    name: '대구 국채보상운동기념공원 공영주차장',
    district: '대구',
    address: '대구광역시 중구 국채보상로 670',
    lat: 35.8691,
    lng: 128.6014,
    tier: 'tier1',
    firstHourFree: false,
    totalSpaces: 280,
    availableSpaces: 41,
    disabledSpaces: 10,
    evSpaces: 8,
    hours: '24시간 연중무휴',
    type: '노외',
    phone: '053-803-0114'
  },
  {
    id: 'KR-007',
    name: '제주 동문재래시장 공영주차장',
    district: '제주',
    address: '제주특별자치도 제주시 관덕로14길 20',
    lat: 33.5121,
    lng: 126.5284,
    tier: 'tier2',
    firstHourFree: false,
    totalSpaces: 260,
    availableSpaces: 17,
    disabledSpaces: 8,
    evSpaces: 10,
    hours: '24시간 연중무휴',
    type: '노외(주차타워)',
    phone: '064-728-2751'
  }
];

function calculateParkingFee({ tierId, firstHourFree = false, minutes = 120, discountIds = ['none'], address = '' }) {
  const tier = FEE_TIERS[tierId] || FEE_TIERS.tier1;
  const totalMinutes = Math.max(0, Math.round(Number(minutes) || 0));
  const regionRule = getRegionWelfareRule(address);

  function calcChargeForMinutes(mins, applyFirstHourFree) {
    if (mins <= 0) return 0;
    const fullDays = Math.floor(mins / 1440);
    const rem = mins % 1440;
    let total = fullDays * tier.dailyMax;
    if (rem > 0) {
      const effectiveRem = (fullDays === 0 && applyFirstHourFree) ? Math.max(0, rem - 60) : rem;
      const units = Math.ceil(effectiveRem / 10);
      total += Math.min(tier.dailyMax, units * tier.per10Min);
    }
    return total;
  }

  const normalFee = calcChargeForMinutes(totalMinutes, firstHourFree);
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
      const excessMinutes = Math.max(0, totalMinutes - regionRule.freeMinutes);
      const excessRawFee = calcChargeForMinutes(excessMinutes, false);
      finalFee = Math.floor(Math.round(excessRawFee * (1 - regionRule.discountRate)) / 10) * 10;
    } else {
      finalFee = Math.floor(Math.round(normalFee * (1 - regionRule.discountRate)) / 10) * 10;
    }
  }

  const savedAmount = Math.max(0, normalFee - finalFee);

  return {
    tierLabel: tier.label,
    per10Min: tier.per10Min,
    dailyMax: tier.dailyMax,
    firstHourFree,
    totalMinutes,
    normalFee,
    finalFee,
    savedAmount,
    appliedDiscount,
    regionRule,
    multipleSelected: false
  };
}

module.exports = {
  FEE_TIERS,
  WELFARE_DISCOUNTS,
  SUWON_PARKING_LOTS,
  getRegionWelfareRule,
  calculateParkingFee
};
