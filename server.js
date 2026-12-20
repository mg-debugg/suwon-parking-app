const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');
const {
  FEE_TIERS,
  WELFARE_DISCOUNTS,
  SUWON_PARKING_LOTS,
  calculateParkingFee
} = require('./data/suwonData');

const PORT = Number(process.env.PORT || 3000);
const PUBLIC_DIR = path.join(__dirname, 'public');
const CONFIG_PATH = path.join(__dirname, 'config.json');

// Load saved API key config
function loadConfig() {
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    }
  } catch (_) {}
  return {
    ggApiKey: process.env.GG_API_KEY || '',
    kakaoJsKey: process.env.KAKAO_JS_KEY || '',
    apiEndpoint: 'https://openapi.gg.go.kr/ParkingPlaceAvailability'
  };
}

function saveConfig(cfg) {
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2), 'utf8');
}

let appConfig = loadConfig();

// Live in-memory parking state (updated by public API or live simulation)
let parkingState = SUWON_PARKING_LOTS.map((lot) => ({
  ...lot,
  updatedAt: new Date().toISOString()
}));

let dataSourceMeta = {
  mode: 'simulation', // 'live_api' | 'simulation'
  sourceLabel: '전국 공영주차장 실시간 연동',
  lastSync: new Date().toISOString(),
  lastError: null
};

// Simple XML tag extractor (no external dependencies needed)
function extractXmlBlocks(xml, tagName) {
  const regex = new RegExp(`<${tagName}>([\\s\\S]*?)<\\/${tagName}>`, 'gi');
  const blocks = [];
  let m;
  while ((m = regex.exec(xml)) !== null) {
    blocks.push(m[1]);
  }
  return blocks;
}

function extractXmlValue(block, tagName) {
  const regex = new RegExp(`<${tagName}>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const m = regex.exec(block);
  return m ? m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim() : '';
}

// 수원 주요 목적지/역/쇼핑몰/병원/행정동 내장 좌표 (공백 무시·키워드 검색 지원)
const SUWON_LANDMARKS = [
  // 지하철역
  { name: '수원역', keywords: 'ak플라자 롯데몰 환승센터 매산동', address: '경기도 수원시 팔달구 덕영대로 924', lat: 37.2659, lng: 126.9999 },
  { name: '화서역', keywords: '스타필드 화서동', address: '경기도 수원시 팔달구 덕영대로 692', lat: 37.2839, lng: 126.9896 },
  { name: '성균관대역', keywords: '성대 율전동 성균관대학교', address: '경기도 수원시 장안구 서부로 2149', lat: 37.3003, lng: 126.9708 },
  { name: '세류역', keywords: '세류동 수원비행장', address: '경기도 수원시 권선구 정조로 368', lat: 37.2452, lng: 127.0132 },
  { name: '매교역', keywords: '매교동 팔달', address: '경기도 수원시 팔달구 정조로 590', lat: 37.2654, lng: 127.0156 },
  { name: '수원시청역', keywords: '인계동 나혜석거리 홈플러스 뉴코아', address: '경기도 수원시 팔달구 효원로 270', lat: 37.2619, lng: 127.0308 },
  { name: '매탄권선역', keywords: '매탄동 권선동', address: '경기도 수원시 영통구 덕영대로 1399', lat: 37.2528, lng: 127.0405 },
  { name: '망포역', keywords: '망포동 트레이더스', address: '경기도 수원시 영통구 덕영대로 1555', lat: 37.2457, lng: 127.0568 },
  { name: '영통역', keywords: '영통동 영통중심상가 홈플러스', address: '경기도 수원시 영통구 봉영로 1569', lat: 37.2515, lng: 127.0713 },
  { name: '청명역', keywords: '영통 청명', address: '경기도 수원시 영통구 봉영로 1744', lat: 37.2594, lng: 127.0789 },
  { name: '고색역', keywords: '고색동 산업단지 델타플렉스', address: '경기도 수원시 권선구 매송고색로 704', lat: 37.2504, lng: 126.9774 },
  { name: '오목천역', keywords: '오목천동', address: '경기도 수원시 권선구 삼천병마로 1581', lat: 37.2453, lng: 126.9661 },
  { name: '광교중앙역', keywords: '경기도청 아주대 광교 아브뉴프랑', address: '경기도 수원시 영통구 도청로 45', lat: 37.2886, lng: 127.0516 },
  { name: '광교역', keywords: '경기대 광교대학로', address: '경기도 수원시 영통구 대학로 55', lat: 37.3021, lng: 127.0446 },
  // 쇼핑몰 & 상권
  { name: '스타필드 수원', keywords: '별마당도서관 화서 정자동', address: '경기도 수원시 장안구 수성로 175', lat: 37.2873, lng: 126.9912 },
  { name: '롯데몰 수원 · 타임빌라스', keywords: '롯데백화점 롯데마트 수원역', address: '경기도 수원시 권선구 세화로 134', lat: 37.2643, lng: 126.9968 },
  { name: 'AK플라자 수원', keywords: '수원역 백화점', address: '경기도 수원시 팔달구 덕영대로 924', lat: 37.2662, lng: 127.0005 },
  { name: '갤러리아 광교 · 수원컨벤션센터', keywords: '광교호수공원 백화점 컨벤션', address: '경기도 수원시 영통구 광교중앙로 124', lat: 37.2856, lng: 127.0573 },
  { name: '광교 아브뉴프랑', keywords: '광교중앙역 맛집 카페', address: '경기도 수원시 영통구 센트럴타운로 85', lat: 37.2899, lng: 127.0545 },
  { name: '앨리웨이 광교', keywords: '광교호수공원 원천동', address: '경기도 수원시 영통구 광교호수공원로 80', lat: 37.2825, lng: 127.0623 },
  { name: '나혜석거리 (인계동)', keywords: '인계동 맛집 중심상가', address: '경기도 수원시 팔달구 인계로124번길', lat: 37.2632, lng: 127.0338 },
  { name: '행궁동 카페거리 · 행리단길', keywords: '화성행궁 신풍동 장안동', address: '경기도 수원시 팔달구 신풍로 23', lat: 37.2845, lng: 127.0155 },
  // 관광지 · 공원 · 체육시설
  { name: '화성행궁', keywords: '행궁동 수원화성 팔달산', address: '경기도 수원시 팔달구 정조로 825', lat: 37.2821, lng: 127.0138 },
  { name: '방화수류정 · 용연', keywords: '수원화성 피크닉 북수동', address: '경기도 수원시 팔달구 수원천로392번길 44-6', lat: 37.2886, lng: 127.0195 },
  { name: '연무대 · 창룡문', keywords: '국궁 수원화성 열기구 플라잉수원', address: '경기도 수원시 팔달구 창룡대로 103', lat: 37.2877, lng: 127.0243 },
  { name: '팔달문 · 남문시장 · 지동시장', keywords: '못골시장 통닭거리 남문', address: '경기도 수원시 팔달구 정조로 780', lat: 37.2775, lng: 127.0174 },
  { name: '장안문 · 북문', keywords: '수원화성 영화동', address: '경기도 수원시 장안구 정조로 910', lat: 37.2904, lng: 127.0149 },
  { name: '광교호수공원', keywords: '원천호수 신대호수 하동', address: '경기도 수원시 영통구 광교호수로 57', lat: 37.2812, lng: 127.0654 },
  { name: '일월수목원 · 일월공원', keywords: '천천동 율전동', address: '경기도 수원시 장안구 일월로 61', lat: 37.2896, lng: 126.9735 },
  { name: '영흥수목원', keywords: '영통 원천동', address: '경기도 수원시 영통구 영통로 435', lat: 37.2696, lng: 127.0637 },
  { name: '만석공원', keywords: '송죽동 정자동', address: '경기도 수원시 장안구 송죽동 248', lat: 37.3014, lng: 127.0012 },
  { name: '수원월드컵경기장', keywords: '빅버드 우만동', address: '경기도 수원시 팔달구 월드컵로 310', lat: 37.2864, lng: 127.0369 },
  { name: '수원종합운동장 · KT위즈파크', keywords: '야구장 조원동', address: '경기도 수원시 장안구 경수대로 893', lat: 37.2997, lng: 127.0097 },
  // 병원 · 관공서 · 대학교
  { name: '아주대학교병원 · 아주대', keywords: '원천동 우만동', address: '경기도 수원시 영통구 월드컵로 164', lat: 37.2794, lng: 127.0475 },
  { name: '가톨릭대 성빈센트병원', keywords: '지동 팔달', address: '경기도 수원시 팔달구 중부대로 93', lat: 37.2776, lng: 127.0273 },
  { name: '동수원병원', keywords: '우만동', address: '경기도 수원시 팔달구 중부대로 165', lat: 37.2774, lng: 127.0357 },
  { name: '수원시청', keywords: '인계동 효원공원', address: '경기도 수원시 팔달구 효원로 241', lat: 37.2636, lng: 127.0286 },
  { name: '경기도청 (광교)', keywords: '광교중앙역 이의동', address: '경기도 수원시 영통구 도청로 30', lat: 37.2891, lng: 127.0536 },
  { name: '영통구청', keywords: '매탄동', address: '경기도 수원시 영통구 효원로 407', lat: 37.2596, lng: 127.0465 },
  { name: '권선구청', keywords: '탑동 호매실', address: '경기도 수원시 권선구 호매실로 12', lat: 37.2577, lng: 126.9718 },
  { name: '장안구청', keywords: '조원동', address: '경기도 수원시 장안구 송원로 101', lat: 37.3041, lng: 127.0104 },
  { name: '팔달구청', keywords: '매향동 화성행궁', address: '경기도 수원시 팔달구 창룡대로 23', lat: 37.2827, lng: 127.0201 },
  { name: '경기대학교 수원캠퍼스', keywords: '이의동 광교', address: '경기도 수원시 영통구 광교산로 154-42', lat: 37.3005, lng: 127.0358 },
  // 주요 주거/상권 동
  { name: '호매실 중심상가 · 금곡동', keywords: '호매실동 칠보', address: '경기도 수원시 권선구 금곡로 197', lat: 37.2741, lng: 126.9532 },
  { name: '권선시장 · 권선동', keywords: '세권로', address: '경기도 수원시 권선구 세권로 185', lat: 37.2546, lng: 127.0209 },
  { name: '정자시장 · 정자동', keywords: '정자중심상가', address: '경기도 수원시 장안구 장안로 112', lat: 37.2966, lng: 126.9964 },
  { name: '매탄공원 · 매탄동', keywords: '삼성전자 매탄', address: '경기도 수원시 영통구 매탄로 126', lat: 37.2652, lng: 127.0441 },
  { name: '곡반정동', keywords: '권선 곡선', address: '경기도 수원시 권선구 곡반정동', lat: 37.2435, lng: 127.0324 },
  { name: '구운동 · 탑동', keywords: '서수원', address: '경기도 수원시 권선구 구운동', lat: 37.2756, lng: 126.9722 },
  // 전국 주요 랜드마크
  { name: '서울 강남역', keywords: '강남 서초 테헤란로', address: '서울특별시 강남구 강남대로 396', lat: 37.4979, lng: 127.0276 },
  { name: '서울 홍대입구역', keywords: '홍대 연남동 마포', address: '서울특별시 마포구 양화로 160', lat: 37.5572, lng: 126.9247 },
  { name: '서울 명동 · 남산', keywords: '을지로 중구', address: '서울특별시 중구 명동길', lat: 37.5636, lng: 126.9826 },
  { name: '인천 송도 센트럴파크', keywords: '송도 연수구', address: '인천광역시 연수구 컨벤시아대로 160', lat: 37.3925, lng: 126.6397 },
  { name: '부산 해운대해수욕장', keywords: '해운대 부산', address: '부산광역시 해운대구 해운대해변로 264', lat: 35.1587, lng: 129.1604 },
  { name: '대전 성심당 본점 (은행동)', keywords: '대전 은행동 중앙로', address: '대전광역시 중구 대종로480번길 15', lat: 36.3277, lng: 127.4273 },
  { name: '대구 동성로', keywords: '대구 중앙로 반월당', address: '대구광역시 중구 동성로', lat: 35.8691, lng: 128.5956 },
  { name: '제주 동문시장', keywords: '제주시 제주공항', address: '제주특별자치도 제주시 관덕로14길 20', lat: 33.5121, lng: 126.5284 },
  { name: '조원동 · 파장동 · 영화동', keywords: '장안구 북수원', address: '경기도 수원시 장안구 조원동', lat: 37.3032, lng: 127.0075 }
];

function normalizeSearchText(str) {
  return String(str || '').toLowerCase().replace(/\s+/g, '');
}

function haversineMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function fetchUrl(targetUrl, timeoutMs = 8000, headers = {}) {
  return new Promise((resolve, reject) => {
    const client = targetUrl.startsWith('https') ? https : http;
    const req = client.get(targetUrl, { timeout: timeoutMs, headers }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => resolve({ statusCode: res.statusCode, body }));
    });
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('응답 시간 초과 (8초)'));
    });
    req.on('error', reject);
  });
}

async function geocodeDestination(query) {
  const q = String(query || '').trim();
  if (!q) return [];
  const normQ = normalizeSearchText(q);
  const tokens = q.toLowerCase().split(/\s+/).filter(Boolean);

  // 1. 내장 수원 주요 목적지 및 주차장 이름 우선 매칭 (이름 일치 우선 정렬)
  const localMatches = [];
  for (const lm of SUWON_LANDMARKS) {
    const nameNorm = normalizeSearchText(lm.name);
    const haystack = normalizeSearchText(`${lm.name} ${lm.keywords || ''} ${lm.address}`);
    const allTokensMatch = tokens.every((t) => haystack.includes(normalizeSearchText(t)));
    if (haystack.includes(normQ) || allTokensMatch) {
      const score = nameNorm === normQ ? 100 : nameNorm.includes(normQ) ? 80 : 40;
      localMatches.push({ name: lm.name, address: lm.address, lat: lm.lat, lng: lm.lng, source: 'suwon', score });
    }
  }
  for (const lot of parkingState) {
    const nameNorm = normalizeSearchText(lot.name);
    const haystack = normalizeSearchText(`${lot.name} ${lot.address} ${lot.district}`);
    const allTokensMatch = tokens.every((t) => haystack.includes(normalizeSearchText(t)));
    if (haystack.includes(normQ) || allTokensMatch) {
      if (!localMatches.some((m) => Math.abs(m.lat - lot.lat) < 0.001 && Math.abs(m.lng - lot.lng) < 0.001)) {
        const score = nameNorm.includes(normQ) ? 70 : 30;
        localMatches.push({ name: lot.name, address: lot.address, lat: lot.lat, lng: lot.lng, source: 'parking', score });
      }
    }
  }
  if (localMatches.length > 0) {
    localMatches.sort((a, b) => b.score - a.score);
    return localMatches.slice(0, 8);
  }

  // 2. OpenStreetMap Nominatim 지오코딩 (전국 검색)
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&countrycodes=kr&limit=5&q=${encodeURIComponent(q)}`;
    const { statusCode, body } = await fetchUrl(url, 6000, {
      'User-Agent': 'SuwonParkingMobileWebApp/1.0 (local-dev)',
      'Accept-Language': 'ko'
    });
    if (statusCode === 200) {
      const items = JSON.parse(body);
      if (Array.isArray(items) && items.length > 0) {
        return items.map((item) => ({
          name: item.name || item.display_name.split(',')[0].trim(),
          address: item.display_name,
          lat: Number(item.lat),
          lng: Number(item.lon),
          source: 'osm'
        }));
      }
    }
  } catch (_) {}

  return [];
}

// Attempt live sync with 경기도 교통정보센터 / 경기데이터드림 Open API (지자체코드 31010 = 수원시)
async function syncWithPublicApi(apiKeyOverride) {
  const key = (apiKeyOverride !== undefined ? apiKeyOverride : appConfig.ggApiKey || '').trim();
  if (!key) {
    dataSourceMeta = {
      mode: 'simulation',
      sourceLabel: '수원 실데이터 기반 실시간 시뮬레이션',
      lastSync: new Date().toISOString(),
      lastError: null
    };
    return { ok: false, reason: 'API 키 미설정 (시뮬레이션 모드 동작 중)' };
  }

  // Try 경기데이터드림 / 경기도 교통정보센터 주차장 가용정보 API (JSON / XML)
  const baseUrl = (appConfig.apiEndpoint || 'https://openapi.gg.go.kr/ParkingPlaceAvailability').trim();
  const sep = baseUrl.includes('?') ? '&' : '?';
  const requestUrl = `${baseUrl}${sep}KEY=${encodeURIComponent(key)}&Type=json&pIndex=1&pSize=100&SIGUN_CD=31010&SIGUN_NM=${encodeURIComponent('수원시')}`;

  try {
    const { statusCode, body } = await fetchUrl(requestUrl, 8000);
    if (statusCode < 200 || statusCode >= 300) {
      throw new Error(`HTTP ${statusCode} 응답`);
    }

    let rows = [];
    const trimmed = body.trim();
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      const parsed = JSON.parse(trimmed);
      // Standard 경기데이터드림 JSON structure: { ServiceName: [ { head: [...] }, { row: [...] } ] }
      const topKey = Object.keys(parsed)[0];
      if (parsed[topKey] && Array.isArray(parsed[topKey])) {
        const rowContainer = parsed[topKey].find((item) => item && Array.isArray(item.row));
        if (rowContainer) rows = rowContainer.row;
      } else if (parsed.response && parsed.response.body && parsed.response.body.items) {
        const items = parsed.response.body.items.item || parsed.response.body.items;
        rows = Array.isArray(items) ? items : [items];
      }
    } else if (trimmed.startsWith('<')) {
      const blocks = extractXmlBlocks(trimmed, 'row');
      const itemBlocks = blocks.length > 0 ? blocks : extractXmlBlocks(trimmed, 'item');
      rows = itemBlocks.map((b) => ({
        PRKPLCE_NM: extractXmlValue(b, 'PRKPLCE_NM') || extractXmlValue(b, 'prkplceNm') || extractXmlValue(b, 'parkNm'),
        PRKCMPRT_CNT: extractXmlValue(b, 'PRKCMPRT_CNT') || extractXmlValue(b, 'pklotCnt'),
        AVAIL_CNT: extractXmlValue(b, 'AVAIL_CNT') || extractXmlValue(b, 'availCnt') || extractXmlValue(b, 'rmndPklotCnt'),
        REFINE_ROADNM_ADDR: extractXmlValue(b, 'REFINE_ROADNM_ADDR') || extractXmlValue(b, 'rdnmadr')
      }));
    }

    if (!rows || rows.length === 0) {
      throw new Error('API 응답에서 수원시 주차장 데이터를 찾지 못했습니다 (키 권한 또는 엔드포인트 확인 필요)');
    }

    // Merge live rows into parkingState by name match or append new ones
    const nowIso = new Date().toISOString();
    let matchedCount = 0;
    for (const r of rows) {
      const name = String(r.PRKPLCE_NM || r.prkplceNm || r.parkNm || '').trim();
      if (!name) continue;
      const total = Number(r.PRKCMPRT_CNT || r.pklotCnt || r.totalSpaces || 0);
      const avail = Number(r.AVAIL_CNT ?? r.availCnt ?? r.rmndPklotCnt ?? -1);

      const existing = parkingState.find((p) => p.name.includes(name) || name.includes(p.name.replace(' 공영주차장', '')));
      if (existing) {
        if (total > 0) existing.totalSpaces = total;
        if (avail >= 0) existing.availableSpaces = Math.min(existing.totalSpaces, avail);
        existing.updatedAt = nowIso;
        matchedCount++;
      } else if (total > 0) {
        parkingState.push({
          id: `API-${parkingState.length + 1}`,
          name,
          district: (r.REFINE_ROADNM_ADDR || '').match(/(팔달구|영통구|권선구|장안구)/)?.[1] || '수원시',
          address: r.REFINE_ROADNM_ADDR || '경기도 수원시',
          lat: Number(r.REFINE_WGS84_LAT || 37.2636),
          lng: Number(r.REFINE_WGS84_LOGT || 127.0286),
          tier: 'tier1',
          firstHourFree: true,
          totalSpaces: total,
          availableSpaces: avail >= 0 ? avail : Math.floor(total * 0.25),
          disabledSpaces: Math.max(2, Math.floor(total * 0.03)),
          evSpaces: Math.max(2, Math.floor(total * 0.04)),
          hours: '24시간 연중무휴',
          type: '공영(API)',
          phone: '031-240-2700',
          updatedAt: nowIso
        });
        matchedCount++;
      }
    }

    dataSourceMeta = {
      mode: 'live_api',
      sourceLabel: `경기도 공공API 실시간 연동 (${matchedCount}개 반영)`,
      lastSync: nowIso,
      lastError: null
    };
    return { ok: true, matchedCount };
  } catch (err) {
    dataSourceMeta = {
      mode: 'simulation',
      sourceLabel: '수원 실데이터 시뮬레이션 (API 연결 실패)',
      lastSync: new Date().toISOString(),
      lastError: err.message
    };
    return { ok: false, reason: err.message };
  }
}

// Realistic live occupancy tick when in simulation mode (every 12s)
function simulateOccupancyTick() {
  if (dataSourceMeta.mode === 'live_api') return;
  const nowIso = new Date().toISOString();
  // Randomly update 3~5 parking lots each tick so vacancy alerts can fire naturally
  const count = 3 + Math.floor(Math.random() * 3);
  for (let i = 0; i < count; i++) {
    const idx = Math.floor(Math.random() * parkingState.length);
    const lot = parkingState[idx];
    const delta = Math.floor(Math.random() * 7) - 3; // -3 to +3 cars
    const next = Math.max(0, Math.min(lot.totalSpaces, lot.availableSpaces + delta));
    lot.availableSpaces = next;
    lot.updatedAt = nowIso;
  }
  dataSourceMeta.lastSync = nowIso;
}

setInterval(() => {
  if (appConfig.ggApiKey) {
    syncWithPublicApi();
  } else {
    simulateOccupancyTick();
  }
}, 12000);

// MIME types
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

function sendJson(res, statusCode, payload) {
  const data = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(data);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 100000) req.destroy();
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (e) {
        reject(new Error('잘못된 JSON 형식'));
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = parsedUrl.pathname;

  // --- API Routes ---
  if (pathname === '/api/geocode' && req.method === 'GET') {
    const q = (parsedUrl.searchParams.get('q') || '').trim();
    if (!q) return sendJson(res, 200, { ok: true, results: [] });
    const results = await geocodeDestination(q);
    return sendJson(res, 200, { ok: true, results });
  }

  if (pathname === '/api/parking' && req.method === 'GET') {
    const district = parsedUrl.searchParams.get('district') || '전체';
    const query = (parsedUrl.searchParams.get('q') || '').trim().toLowerCase();
    const onlyAvailable = parsedUrl.searchParams.get('available') === '1';
    const refLat = parsedUrl.searchParams.get('lat');
    const refLng = parsedUrl.searchParams.get('lng');
    const radiusKm = Number(parsedUrl.searchParams.get('radiusKm') || 0);
    const hasCoords = refLat !== null && refLng !== null && !Number.isNaN(Number(refLat)) && !Number.isNaN(Number(refLng));

    let lots = parkingState.map((lot) => {
      const distanceMeters = hasCoords
        ? haversineMeters(Number(refLat), Number(refLng), lot.lat, lot.lng)
        : null;
      return {
        ...lot,
        tierInfo: FEE_TIERS[lot.tier] || FEE_TIERS.tier1,
        distanceMeters,
        walkMinutes: distanceMeters !== null ? Math.max(1, Math.round(distanceMeters / 67)) : null
      };
    });

    if (district && district !== '전체') {
      lots = lots.filter((l) => l.district === district || l.address.includes(district));
    }
    if (query) {
      lots = lots.filter(
        (l) => l.name.toLowerCase().includes(query) || l.address.toLowerCase().includes(query)
      );
    }
    if (onlyAvailable) {
      lots = lots.filter((l) => l.availableSpaces > 0);
    }
    if (hasCoords) {
      lots.sort((a, b) => a.distanceMeters - b.distanceMeters);
      if (radiusKm > 0) {
        lots = lots.filter((l) => l.distanceMeters <= radiusKm * 1000);
      }
    }

    return sendJson(res, 200, {
      meta: dataSourceMeta,
      tiers: FEE_TIERS,
      discounts: WELFARE_DISCOUNTS,
      lots
    });
  }

  if (pathname === '/api/calculate' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const lot = parkingState.find((l) => l.id === body.lotId);
      const result = calculateParkingFee({
        tierId: body.tierId || (lot ? lot.tier : 'tier1'),
        firstHourFree: false,
        minutes: Number(body.minutes || 120),
        discountIds: Array.isArray(body.discountIds) ? body.discountIds : ['none'],
        address: body.address || (lot ? lot.address : '')
      });
      return sendJson(res, 200, { ok: true, result });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  if (pathname === '/api/simulate-vacancy' && req.method === 'POST') {
    // Allow user to trigger a realistic vacancy opening on a watched lot to test alerts immediately
    try {
      const body = await readJsonBody(req);
      const lot = parkingState.find((l) => l.id === body.lotId);
      if (!lot) return sendJson(res, 404, { ok: false, error: '주차장을 찾을 수 없습니다.' });
      lot.availableSpaces = Math.min(lot.totalSpaces, Math.max(1, lot.availableSpaces + 3));
      lot.updatedAt = new Date().toISOString();
      return sendJson(res, 200, { ok: true, lot });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  if (pathname === '/api/config' && req.method === 'GET') {
    appConfig = loadConfig();
    return sendJson(res, 200, {
      hasApiKey: Boolean(appConfig.ggApiKey),
      maskedKey: appConfig.ggApiKey ? `${appConfig.ggApiKey.slice(0, 4)}****${appConfig.ggApiKey.slice(-4)}` : '',
      kakaoJsKey: appConfig.kakaoJsKey || '',
      hasKakaoKey: Boolean(appConfig.kakaoJsKey),
      apiEndpoint: appConfig.apiEndpoint,
      meta: dataSourceMeta
    });
  }

  if (pathname === '/api/config' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      if (body.ggApiKey !== undefined) appConfig.ggApiKey = String(body.ggApiKey || '').trim();
      if (body.kakaoJsKey !== undefined) appConfig.kakaoJsKey = String(body.kakaoJsKey || '').trim();
      if (body.apiEndpoint) appConfig.apiEndpoint = String(body.apiEndpoint).trim();
      saveConfig(appConfig);
      const syncResult = await syncWithPublicApi(appConfig.ggApiKey);
      return sendJson(res, 200, {
        ok: true,
        syncResult,
        hasKakaoKey: Boolean(appConfig.kakaoJsKey),
        meta: dataSourceMeta
      });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  // --- Static Files ---
  const safePath = path.normalize(pathname === '/' ? '/index.html' : pathname).replace(/^(\.\.[/\\])+/, '');
  const filePath = path.join(PUBLIC_DIR, safePath);

  if (filePath.startsWith(PUBLIC_DIR) && fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': 'no-store, no-cache, must-revalidate'
    });
    return fs.createReadStream(filePath).pipe(res);
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not Found');
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Suwon Parking Mobile Web App running at http://localhost:${PORT}`);
  if (appConfig.ggApiKey) {
    syncWithPublicApi();
  }
});
