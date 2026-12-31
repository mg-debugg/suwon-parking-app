const state = {
  lots: [],
  tiers: {},
  discounts: [],
  meta: null,
  district: '전체',
  onlyAvailable: false,
  onlyFirstHourFree: false,
  onlyEv: false,
  selectedDiscounts: ['disabled_mild'],
  calcLotId: 'SW-002',
  calcLot: null,
  calcMinutes: 180,
  watchedIds: JSON.parse(localStorage.getItem('suwon_watched_ids') || '[]'),
  watchedMeta: JSON.parse(localStorage.getItem('suwon_watched_meta') || '{}'),
  alertThreshold: Number(localStorage.getItem('suwon_alert_threshold') || '1'),
  alertSound: localStorage.getItem('suwon_alert_sound') !== 'false',
  alertLogs: JSON.parse(localStorage.getItem('suwon_alert_logs') || '[]'),
  prevAvailability: {},
  // Map & Location state
  focusPoint: null, // { type: 'gps' | 'dest', name, address, lat, lng }
  radiusKm: 0.5,
  // Place search & layer toggles
  parkingEnabled: false,
  listMode: 'parking', // 'places' | 'parking' | 'pay_shops'
  placeResults: [],
  lastSearchQuery: '',
  payFilter: null, // null | 'suwonpay' | 'onnuri'
  payShops: [],
  favorites: JSON.parse(localStorage.getItem('parkle_favorites') || '[]'),
  recentSearches: JSON.parse(localStorage.getItem('parkle_recent_searches') || '[]')
};

function saveRecentSearch(query) {
  const q = String(query || '').trim();
  if (!q || q.length < 1) return;
  state.recentSearches = [q, ...state.recentSearches.filter((x) => x !== q)].slice(0, 10);
  localStorage.setItem('parkle_recent_searches', JSON.stringify(state.recentSearches));
}

function renderRecentSearchesDropdown() {
  const box = $('destSuggestions');
  if (!box) return;
  const list = Array.isArray(state.recentSearches) ? state.recentSearches : [];
  if (list.length === 0) {
    if (isSearchFullscreen) {
      box.innerHTML = `
        <div class="recent-head">
          <span>최근 검색 이력</span>
        </div>
        <div class="recent-empty">최근 검색 이력이 없습니다.</div>
      `;
      box.classList.remove('hidden');
    } else {
      box.classList.add('hidden');
    }
    return;
  }
  box.innerHTML = `
    <div class="recent-head">
      <span>최근 검색 이력</span>
    </div>
    <div class="recent-list">
      ${list
        .map(
          (q, idx) => `
          <div class="recent-item" data-recent-idx="${idx}">
            <div class="recent-item-left">
              <span style="color:#94a3b8;">🕒</span>
              <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${q}</span>
            </div>
            <button type="button" class="recent-del-btn" data-recent-del="${idx}" aria-label="검색 이력 삭제" title="삭제">✕</button>
          </div>
        `
        )
        .join('')}
    </div>
    <div class="recent-footer">
      <button type="button" class="recent-clear-all" data-recent-clear-all>전체기록 삭제</button>
    </div>
  `;
  box.classList.remove('hidden');

  const clearAllBtn = box.querySelector('[data-recent-clear-all]');
  if (clearAllBtn) {
    clearAllBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      state.recentSearches = [];
      localStorage.setItem('parkle_recent_searches', '[]');
      renderRecentSearchesDropdown();
    });
  }

  box.querySelectorAll('[data-recent-del]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const idx = Number(btn.dataset.recentDel);
      state.recentSearches.splice(idx, 1);
      localStorage.setItem('parkle_recent_searches', JSON.stringify(state.recentSearches));
      renderRecentSearchesDropdown();
    });
  });

  box.querySelectorAll('[data-recent-idx]').forEach((row) => {
    row.addEventListener('click', () => {
      const q = state.recentSearches[Number(row.dataset.recentIdx)];
      if (!q) return;
      $('destInput').value = q;
      if ($('clearSearchBtn')) $('clearSearchBtn').classList.remove('hidden');
      box.classList.add('hidden');
      searchDestination(q, true);
    });
  });
}

let isSearchFullscreen = false;

function syncBottomDockVisibility() {
  const subTabOpen = Boolean(document.querySelector('.tab-view.active:not(#tab-lots)'));
  if (subTabOpen) {
    document.body.classList.remove('hide-bottom-dock');
    return;
  }
  const shouldHide = isSearchFullscreen || sheetSnap !== 'collapsed' || Boolean(state.lastSearchQuery);
  document.body.classList.toggle('hide-bottom-dock', shouldHide);
}

function openFullscreenSearch() {
  const wrap = $('destSearchWrap');
  if (!wrap) return;
  isSearchFullscreen = true;
  document.body.classList.add('search-fullscreen');
  wrap.classList.add('fullscreen-search');
  if ($('searchBackBtn')) $('searchBackBtn').classList.remove('hidden');
  if ($('searchSubmitBtn')) $('searchSubmitBtn').classList.add('hidden');
  syncBottomDockVisibility();
  const curVal = $('destInput') ? $('destInput').value.trim() : '';
  if (curVal.length === 0) {
    renderRecentSearchesDropdown();
  } else {
    searchDestination(curVal, false);
  }
}

function closeFullscreenSearch() {
  const wrap = $('destSearchWrap');
  if (!wrap) return;
  isSearchFullscreen = false;
  document.body.classList.remove('search-fullscreen');
  wrap.classList.remove('fullscreen-search');
  if ($('searchBackBtn')) $('searchBackBtn').classList.add('hidden');
  if ($('searchSubmitBtn')) $('searchSubmitBtn').classList.remove('hidden');
  if ($('destSuggestions')) $('destSuggestions').classList.add('hidden');
  if ($('destInput')) $('destInput').blur();
  syncBottomDockVisibility();
}

function clearSearchInputAndState() {
  if ($('destInput')) $('destInput').value = '';
  if ($('clearSearchBtn')) $('clearSearchBtn').classList.add('hidden');
  state.lastSearchQuery = '';
  closeFullscreenSearch();
  clearPayShopMarkers();
  kakaoFocusOverlays.forEach((o) => o.setMap(null));
  kakaoFocusOverlays = [];
  if (kakaoActivePopup) {
    kakaoActivePopup.setMap(null);
    kakaoActivePopup = null;
  }
  if (kakaoRadiusCircle) {
    kakaoRadiusCircle.setMap(null);
    kakaoRadiusCircle = null;
  }
  if (focusLayer) focusLayer.clearLayers();
  if (state.focusPoint && state.focusPoint.type === 'dest') {
    state.focusPoint = null;
  }
  setSearchHereVisible(false);
  if ($('destSuggestions')) $('destSuggestions').classList.add('hidden');
  state.placeResults = [];
  state.listMode = state.payFilter ? 'pay_shops' : 'parking';
  renderLotList();
  if (!state.parkingEnabled && !state.payFilter) setBottomSheetSnap('collapsed');
}

function isFavorite(id) {
  return state.favorites.some((f) => f.id === id);
}

function saveFavorites() {
  localStorage.setItem('parkle_favorites', JSON.stringify(state.favorites));
  renderFavoritesList();
}

function toggleFavorite(item) {
  if (!item || !item.id) return;
  const idx = state.favorites.findIndex((f) => f.id === item.id);
  if (idx >= 0) {
    state.favorites.splice(idx, 1);
    showToast('즐겨찾기', `'${item.name}' 즐겨찾기에서 삭제했습니다.`);
  } else {
    state.favorites.unshift({
      id: item.id,
      type: item.type || 'place',
      name: item.name,
      address: item.address || '',
      lotAddress: item.lotAddress || '',
      category: item.category || '',
      categoryCode: item.categoryCode || '',
      phone: item.phone || '',
      placeUrl: item.placeUrl || '',
      lat: item.lat,
      lng: item.lng,
      tier: item.tier || '',
      tierInfo: item.tierInfo || null
    });
    showToast('즐겨찾기', `⭐ '${item.name}' 즐겨찾기에 추가했습니다.`);
  }
  saveFavorites();
  renderLotList();
}

function renderFavoritesList() {
  const container = $('favList');
  const countEl = $('favCountLabel');
  if (countEl) countEl.textContent = `${state.favorites.length}곳`;
  if (!container) return;

  if (state.favorites.length === 0) {
    container.innerHTML =
      '<div class="empty-state small">지도에서 주차장이나 상점의 ⭐ 버튼을 눌러 즐겨찾기에 추가해 보세요.</div>';
    return;
  }

  container.innerHTML = state.favorites
    .map((f, idx) => {
      const tag = f.type === 'lot' ? '🅿️ 공영주차장' : f.category ? f.category.split('>').pop().trim() : '📍 장소';
      const navUrl = f.placeUrl || `https://map.kakao.com/link/to/${encodeURIComponent(f.name)},${f.lat},${f.lng}`;
      return `
        <div class="watched-item">
          <div data-fav-jump="${idx}" style="cursor:pointer;flex:1;min-width:0;">
            <strong>${f.name}</strong>
            <span>${tag}${f.address ? ` · ${f.address}` : ''}</span>
          </div>
          <div class="watched-btns">
            <a href="${navUrl}" target="_blank" rel="noopener" class="btn-outline" style="text-decoration:none;display:inline-flex;align-items:center;">길찾기</a>
            <button type="button" class="btn-outline" data-fav-del="${idx}">삭제</button>
          </div>
        </div>
      `;
    })
    .join('');

  container.querySelectorAll('[data-fav-jump]').forEach((el) => {
    el.addEventListener('click', () => {
      const f = state.favorites[Number(el.dataset.favJump)];
      if (!f) return;
      switchTab('lots');
      if (f.type === 'lot') {
        state.parkingEnabled = true;
        if ($('toggleParkingBtn')) $('toggleParkingBtn').classList.add('active');
        state.listMode = 'parking';
        if (mapProvider === 'kakao' && kakaoMap) {
          kakaoMap.setLevel(4);
          kakaoMap.setCenter(new window.kakao.maps.LatLng(f.lat, f.lng));
          setTimeout(() => {
            fetchParkingData(false);
            openKakaoLotPopup({ ...f, availableSpaces: -1, totalSpaces: 0 });
          }, 120);
        }
      } else {
        state.placeResults = [f];
        state.listMode = 'places';
        setFocusPoint({ ...f, type: 'dest' });
        renderLotList();
        setBottomSheetSnap('half');
      }
    });
  });

  container.querySelectorAll('[data-fav-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const f = state.favorites[Number(btn.dataset.favDel)];
      if (f) toggleFavorite(f);
    });
  });
}

// PWA Install Prompt state
let deferredInstallPrompt = null;

function initPwaSupport() {
  if ('serviceWorker' in navigator) {
    const isLocal = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    if (isLocal) {
      // Unregister SW on localhost so local testing always shows the latest edits immediately
      navigator.serviceWorker.getRegistrations().then((regs) => {
        regs.forEach((r) => r.unregister());
      }).catch(() => {});
      if ('caches' in window) {
        caches.keys().then((keys) => keys.forEach((k) => caches.delete(k))).catch(() => {});
      }
    } else {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }

  const installBtn = $('installPwaBtn');
  const modal = $('installModal');

  // Hide button if already running as installed standalone PWA
  if (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true) {
    if (installBtn) installBtn.classList.add('hidden');
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    if (installBtn) {
      installBtn.classList.remove('hidden');
    }
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    if (installBtn) installBtn.classList.add('hidden');
    showToast('앱 설치 완료', '홈 화면에서 공영주차장 앱을 바로 실행할 수 있습니다!');
  });

  if (installBtn) {
    installBtn.addEventListener('click', async () => {
      if (deferredInstallPrompt) {
        try {
          deferredInstallPrompt.prompt();
          const choice = await deferredInstallPrompt.userChoice;
          if (choice && choice.outcome === 'accepted') {
            showToast('설치 시작', '앱을 설치하고 있습니다...');
          }
          deferredInstallPrompt = null;
          return;
        } catch (_) {
          deferredInstallPrompt = null;
        }
      }
      if (modal) modal.classList.remove('hidden');
    });
  }

  if ($('closeInstallModalBtn')) {
    $('closeInstallModalBtn').addEventListener('click', () => modal.classList.add('hidden'));
  }
  if ($('confirmInstallModalBtn')) {
    $('confirmInstallModalBtn').addEventListener('click', () => modal.classList.add('hidden'));
  }
  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.classList.add('hidden');
    });
  }
}

// Map instances (supports both Kakao Map SDK & Leaflet + Google Korean tiles)
let mapProvider = 'google_leaflet'; // 'kakao' | 'google_leaflet'
let map = null;
let lotMarkersLayer = null;
let focusLayer = null;
const markerByLotId = {};

// Kakao Map specific state
let kakaoMap = null;
let kakaoPlaces = null;
let kakaoOverlays = [];
let kakaoFocusOverlays = [];
let kakaoActivePopup = null;
let kakaoRadiusCircle = null;

// Nationwide Illegal Parking Enforcement CCTV state
let cctvEnabled = false;
let cctvData = null; // Array of [lat, lng, label, org]
let kakaoCctvOverlays = [];
let kakaoCctvCircle = null;
let leafletCctvLayer = null;

// Pay-filter / keyword-search shop overlays on Kakao Map
let kakaoPayShopOverlays = [];
let lastOverlayClickAt = 0;
let suggestDebounce = null;
let searchSeq = 0;

// Nationwide Onnuri Gift Certificate merchant index (225,241 official data.go.kr merchants)
let onnuriHashSet = null;
let onnuriLoading = null;

// Suwon Pay official merchant index (36,146 official data.gg.go.kr merchants)
let suwonPayHashSet = null;
let suwonPayLoading = null;

function normShopName(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/주식회사|유한회사|㈜|\(주\)|비지에프리테일|지에스리테일|코리아세븐/g, '')
    .replace(/\(.*?\)/g, '')
    .replace(/[^0-9a-z가-힣]/g, '')
    .replace(/^cu(?=[가-힣0-9])|^cu$/g, '씨유')
    .replace(/^gs25/g, '지에스25')
    .replace(/^emart24r?/g, '이마트24')
    .replace(/^이마트24r(?=[가-힣])/g, '이마트24')
    .replace(/^7eleven|^seveneleven/g, '세븐일레븐')
    .replace(/^ministop/g, '미니스톱')
    .replace(/^bhc/g, '비에이치씨')
    .replace(/^bbq/g, '비비큐')
    .replace(/^kfc/g, '케이에프씨')
    .replace(/메가mgc커피|메가엠지씨커피|megacoffee|megamgccoffee/g, '메가커피')
    .replace(/파리바게트/g, '파리바게뜨')
    .replace(/베스킨라빈스/g, '배스킨라빈스')
    .replace(/서브웨이|subway/g, '써브웨이')
    .replace(/이디야커피|ediya/g, '이디야')
    .replace(/컴포즈커피|compose/g, '컴포즈')
    .replace(/투썸플레이스|twosome/g, '투썸')
    .replace(/올리브영|oliveyoung/g, '올리브영')
    .replace(/다이소|daiso/g, '다이소');
}

function extractRegionShort(addr) {
  const s = String(addr || '').trim();
  const m = s.match(/^(서울|경기|인천|부산|대구|대전|광주|울산|세종|강원|충북|충남|전북|전남|경북|경남|제주)/);
  if (m) return m[1];
  if (s.startsWith('충청북')) return '충북';
  if (s.startsWith('충청남')) return '충남';
  if (s.startsWith('전라북')) return '전북';
  if (s.startsWith('전라남')) return '전남';
  if (s.startsWith('경상북')) return '경북';
  if (s.startsWith('경상남')) return '경남';
  return s.slice(0, 2);
}

function fnvHash36(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

async function ensureOnnuriLoaded() {
  if (onnuriHashSet) return onnuriHashSet;
  if (!onnuriLoading) {
    onnuriLoading = fetch('/onnuri-index.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && Array.isArray(d.hashes)) {
          onnuriHashSet = new Set(d.hashes);
        }
        return onnuriHashSet;
      })
      .catch(() => null);
  }
  return onnuriLoading;
}

// Large corporate/mall brands that are never Onnuri-eligible
const ONNURI_EXCLUDED_BRAND_RE = /스타벅스|이마트(?!24)|홈플러스|롯데마트|트레이더스|코스트코|노브랜드|백화점|ak플라자|갤러리아|롯데몰|스타필드|타임빌라스|cgv|메가박스|롯데시네마|교보문고|영풍문고|하이마트|삼성스토어|lg전자베스트샵|뉴코아|아울렛/;

// Common nationwide franchise brands (name-only matches outside actual traditional markets cause false positives)
const ONNURI_FRANCHISE_RE = /^(씨유|지에스25|세븐일레븐|이마트24|미니스톱|메가커피|컴포즈|이디야|빽다방|투썸|할리스|폴바셋|엔제리너스|탐앤탐스|공차|설빙|파리바게뜨|뚜레쥬르|배스킨라빈스|던킨|올리브영|다이소|맥도날드|버거킹|롯데리아|케이에프씨|써브웨이|맘스터치|비에이치씨|비비큐|교촌치킨|굽네치킨|네네치킨|처갓집|노랑통닭|푸라닭|본죽|한솥|도미노피자|피자헛|파파존스|미스터피자|김밥천국|역전할머니맥주|신전떡볶이|엽기떡볶이)/;

// Official Suwon Onnuri traditional market core footprints (tight radius so neighboring streets like 향교로 are NOT falsely flagged)
const SUWON_ONNURI_ZONES = [
  { name: '지동시장', lat: 37.2779, lng: 127.0189, r: 120 },
  { name: '못골종합시장', lat: 37.2772, lng: 127.0205, r: 120 },
  { name: '영동시장', lat: 37.2768, lng: 127.0187, r: 110 },
  { name: '미나리광시장', lat: 37.2784, lng: 127.0202, r: 100 },
  { name: '팔달문시장', lat: 37.2774, lng: 127.0168, r: 110 },
  { name: '남문로데오시장', lat: 37.2756, lng: 127.0161, r: 110 },
  { name: '구천동공구시장', lat: 37.2747, lng: 127.0182, r: 110 },
  { name: '매산시장', lat: 37.2669, lng: 127.0016, r: 110 },
  { name: '수원역전시장', lat: 37.2654, lng: 127.0012, r: 100 },
  { name: '화서시장', lat: 37.2830, lng: 126.9935, r: 120 },
  { name: '권선종합시장', lat: 37.2546, lng: 127.0209, r: 130 },
  { name: '구매탄시장', lat: 37.2708, lng: 127.0432, r: 120 },
  { name: '정자시장', lat: 37.2966, lng: 126.9964, r: 120 },
  { name: '조원시장', lat: 37.3025, lng: 127.0110, r: 120 },
  { name: '북수원시장(파장)', lat: 37.3075, lng: 126.9922, r: 120 },
  { name: '반딧불이연무시장', lat: 37.2925, lng: 127.0265, r: 120 },
  { name: '세류시장', lat: 37.2512, lng: 127.0135, r: 110 }
];

function calcMetersFast(lat1, lng1, lat2, lng2) {
  const dLat = (lat2 - lat1) * 111320;
  const dLng = (lng2 - lng1) * 111320 * Math.cos((lat1 * Math.PI) / 180);
  return Math.sqrt(dLat * dLat + dLng * dLng);
}

function isInSuwonOnnuriZone(address, opts, strictRadius) {
  const fullAddr = `${address || ''} ${(opts && opts.lotAddress) || ''}`;
  if (/전통시장|시장|상점가|지하상가|로데오거리|공구상가|패션1번가|못골시장|지동시장|영동시장|미나리광|매산시장|화서시장|권선시장|정자시장|조원시장|구매탄시장|연무시장|파장시장|세류시장|북수원시장/.test(fullAddr)) {
    return true;
  }
  const lat = opts && Number(opts.lat);
  const lng = opts && Number(opts.lng);
  if (Number.isFinite(lat) && Number.isFinite(lng) && lat > 30 && lng > 120) {
    for (const z of SUWON_ONNURI_ZONES) {
      const limit = strictRadius ? Math.min(z.r, 90) : z.r;
      if (calcMetersFast(lat, lng, z.lat, z.lng) <= limit) return true;
    }
  }
  return false;
}

// Verified Onnuri merchants missing from the static data.go.kr snapshot or registered under a different legal name
const VERIFIED_ONNURI_OVERRIDES = [
  { region: '강원', addrRe: /강릉/, nameRe: /독도네/ }, // 강릉꼬막집 독도네 본점 (강원특별자치도 강릉시 옥천로 47, 동부시장)
  { region: '강원', addrRe: /강릉/, nameRe: /포항물회/ }, // 강릉 포항물회 (강원특별자치도 강릉시 동부시장3길 3, 동부시장)
  { region: '강원', addrRe: /강릉/, nameRe: /떡볶이는생각하지마세요/ } // 떡볶이는 생각하지 마세요 (강원특별자치도 강릉시 중앙시장1길 6, 강릉중앙시장)
];

function checkOnnuriMerchant(name, address, opts = null) {
  const rawName = String(name || '').trim();
  const n = normShopName(rawName);
  const lotAddr = String((opts && opts.lotAddress) || '').trim();
  const region = extractRegionShort(address) || extractRegionShort(lotAddr);
  if (!n || !region) return false;

  // 1. Always exclude corporate/mall/department store brands
  if (ONNURI_EXCLUDED_BRAND_RE.test(n)) return false;

  const fullAddr = `${address || ''} ${lotAddr}`;
  for (const ov of VERIFIED_ONNURI_OVERRIDES) {
    if (ov.region === region && ov.addrRe.test(fullAddr) && ov.nameRe.test(n)) {
      return true;
    }
  }

  if (!onnuriHashSet) return null;

  // 2. Reject overly short generic names (1-2 chars collide across whole province)
  const hasMarketCue = /시장|상점가|지하상가|로데오|수산|어시장|오일장|5일장|풍물|아케이드|골목|회센터|특화거리/.test(`${rawName} ${fullAddr}`);
  if (n.length <= 2 && !hasMarketCue) return false;

  // 3. Check official Onnuri hash match (exact + common branch suffix stripped)
  const candidates = new Set([n]);
  const suffixStripped = n.replace(/(?:본점|직영점|시장점|중앙점|별관|[0-9]+호점)$/, '');
  if (suffixStripped.length >= 3) candidates.add(suffixStripped);
  const citySuffixStripped = n.replace(/(?:속초|강릉|춘천|원주|동해|삼척|태백|영월|평창|정선|양양|고성|인제|홍천|횡성|철원|화천|양구|주문진|수원|중앙시장|전통시장)점$/, '');
  if (citySuffixStripped.length >= 3) candidates.add(citySuffixStripped);

  let matchedExact = false;
  for (const cand of candidates) {
    if (onnuriHashSet.has(fnvHash36(`${cand}|${region}`))) {
      matchedExact = true;
      break;
    }
  }
  if (!matchedExact) return false;

  // 4. Prevent name-only false positives for franchises & stores outside traditional markets/상점가
  const isFranchise = ONNURI_FRANCHISE_RE.test(n);
  const isSuwon = fullAddr.includes('수원');
  if (isSuwon) {
    // In Suwon: must actually be located inside an official traditional market / 상점가 zone
    if (!isInSuwonOnnuriZone(address, opts, isFranchise)) return false;
  } else {
    // Outside Suwon: block bare franchise/chain matches unless address/name explicitly indicates a market/상점가
    if (isFranchise && !hasMarketCue) return false;
  }

  return true;
}

async function ensureSuwonPayLoaded() {
  if (suwonPayHashSet) return suwonPayHashSet;
  if (!suwonPayLoading) {
    suwonPayLoading = fetch('/suwonpay-index.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && Array.isArray(d.hashes)) {
          suwonPayHashSet = new Set(d.hashes);
        }
        return suwonPayHashSet;
      })
      .catch(() => null);
  }
  return suwonPayLoading;
}

function extractRoadAddrKey(addr) {
  const m = String(addr || '').match(/([가-힣0-9]+(?:대로|로|길)\s*\d+(?:-\d+)?)/);
  return m ? m[1].replace(/\s+/g, '') : '';
}

function extractJibunAddrKey(addr) {
  const m = String(addr || '').match(/([가-힣0-9]+(?:동|가|리)\s*\d+(?:-\d+)?)/);
  return m ? m[1].replace(/\s+/g, '') : '';
}

function mapPayCategoryGroup(catText) {
  const s = String(catText || '');
  if (/편의점|CS2/.test(s)) return 'conv';
  if (/약국|PM9/.test(s)) return 'pharmacy';
  if (/커피|카페|디저트|찻집|CE7/.test(s)) return 'cafe';
  if (/제과|제빵|베이커리|빵/.test(s)) return 'bakery';
  if (/치킨/.test(s)) return 'chicken';
  if (/병원|의원|치과|한의원|한방|HP8/.test(s)) return 'hospital';
  if (/미용|헤어|네일|피부/.test(s)) return 'beauty';
  if (/세탁/.test(s)) return 'laundry';
  if (/안경/.test(s)) return 'optical';
  if (/슈퍼|마트|정육|축산|청과|농산물|수산물|MT1/.test(s)) return 'mart';
  if (/음식점|한식|중식|일식|서양식|양식|분식|주점|식당|고기|회|국수|피자|버거|돈까스|FD6/.test(s)) return 'food';
  return '';
}

const SUWONPAY_EXCLUDED_BRAND_RE = /스타벅스|이마트(?!24)|홈플러스|롯데마트|트레이더스|코스트코|노브랜드|백화점|ak플라자|갤러리아|롯데몰|스타필드|타임빌라스|cgv|메가박스|롯데시네마|교보문고|영풍문고|하이마트|삼성스토어|lg전자베스트샵/;

function checkSuwonPayMerchant(name, address, opts = null) {
  const fullAddr = `${address || ''} ${(opts && opts.lotAddress) || ''}`;
  if (!fullAddr.includes('수원')) return null;
  if (!suwonPayHashSet) return null;
  const n = normShopName(name);
  if (!n || n.length < 2) return false;

  // 1. Exact normalized business name match
  if (suwonPayHashSet.has(fnvHash36(n))) return true;
  if (n.endsWith('본점') && n.length >= 4 && suwonPayHashSet.has(fnvHash36(n.slice(0, -2)))) return true;

  // Skip address/category fallback for large non-SuwonPay corporate chains
  if (SUWONPAY_EXCLUDED_BRAND_RE.test(n)) return false;

  const roadKey = extractRoadAddrKey(address);
  const jibunKey = extractJibunAddrKey((opts && opts.lotAddress) || address);
  const catGroup = mapPayCategoryGroup(`${(opts && opts.categoryCode) || ''} ${(opts && opts.category) || ''}`);

  // 2. Road / Jibun address + first 2 chars (e.g. 하하회수산 <-> 하하수산)
  if (roadKey && suwonPayHashSet.has(fnvHash36(`addr|${roadKey}|${n.slice(0, 2)}`))) return true;
  if (jibunKey && suwonPayHashSet.has(fnvHash36(`lot|${jibunKey}|${n.slice(0, 2)}`))) return true;

  // 3. Exact road / jibun address + same business category (e.g. (주)한산25 <-> GS25 at 인계로 21)
  if (roadKey && catGroup && suwonPayHashSet.has(fnvHash36(`addrCat|${roadKey}|${catGroup}`))) return true;
  if (jibunKey && catGroup && suwonPayHashSet.has(fnvHash36(`lotCat|${jibunKey}|${catGroup}`))) return true;

  // 4. ~25m coordinate cell + first 2 chars (catches corner buildings with dual road names)
  const lat = opts && Number(opts.lat);
  const lng = opts && Number(opts.lng);
  if (Number.isFinite(lat) && Number.isFinite(lng) && lat > 30 && lng > 120) {
    const latC = Math.round(lat * 4000);
    const lngC = Math.round(lng * 3200);
    for (let dLat = -1; dLat <= 1; dLat++) {
      for (let dLng = -1; dLng <= 1; dLng++) {
        if (suwonPayHashSet.has(fnvHash36(`geo|${latC + dLat}|${lngC + dLng}|${n.slice(0, 2)}`))) {
          return true;
        }
      }
    }
  }
  return false;
}

// CHAK(한국조폐공사 착) 지원 지자체 목록 및 지역화폐명
const CHAK_REGIONS = [
  { match: /고창군/, name: '고창사랑상품권' },
  { match: /성남시/, name: '성남사랑상품권' },
  { match: /시흥시/, name: '시흥화폐 시루' },
  { match: /군산시/, name: '군산사랑상품권' },
  { match: /정읍시/, name: '정읍사랑상품권' },
  { match: /남원시/, name: '남원사랑상품권' },
  { match: /진주시/, name: '진주사랑상품권' },
  { match: /사천시/, name: '사천사랑상품권' },
  { match: /통영시/, name: '통영사랑상품권' },
  { match: /거제시/, name: '거제사랑상품권' },
  { match: /공주시/, name: '공주페이' },
  { match: /서산시/, name: '서산사랑상품권' },
  { match: /아산시/, name: '아산페이' },
  { match: /당진시/, name: '당진사랑상품권' },
  { match: /논산시/, name: '논산사랑상품권' },
  { match: /계룡시/, name: '계룡사랑상품권' },
  { match: /보령시/, name: '보령사랑상품권' },
  { match: /부여군/, name: '굿뜨래페이' },
  { match: /서천군/, name: '서천사랑상품권' },
  { match: /제천시/, name: '제천화폐 모아' },
  { match: /단양군/, name: '단양사랑상품권' },
  { match: /영주시/, name: '영주사랑상품권' },
  { match: /영천시/, name: '영천사랑상품권' },
  { match: /경산시/, name: '경산사랑상품권' },
  { match: /상주시/, name: '상주화폐' },
  { match: /문경시/, name: '문경사랑상품권' },
  { match: /울진군/, name: '울진사랑카드' },
  { match: /여수시/, name: '여수사랑상품권' },
  { match: /순천시/, name: '순천사랑상품권' },
  { match: /나주시/, name: '나주사랑상품권' },
  { match: /영광군/, name: '영광사랑상품권' },
  { match: /해남군/, name: '해남사랑상품권' },
  { match: /진도군/, name: '진도아리랑상품권' },
  { match: /담양군/, name: '담양사랑상품권' },
  { match: /강진군/, name: '강진사랑상품권' },
  { match: /완도군/, name: '완도사랑상품권' },
  { match: /속초시/, name: '속초사랑상품권' },
  { match: /횡성군/, name: '횡성사랑카드' },
  { match: /평창군/, name: '평창사랑상품권' },
  { match: /영월군/, name: '영월별빛고운카드' }
];

function getChakRegionInfo(address) {
  const addr = String(address || '');
  for (const r of CHAK_REGIONS) {
    if (r.match.test(addr)) return r;
  }
  return null;
}

// User's Currently Held Cards & Benefit Recommender (easily editable when cards change)
const USER_OWNED_CARDS = {
  suwonpay: { name: '수원페이', color: '#2563eb' },
  mgs: { name: '하나 MG+ S', color: '#059669' },
  opus: { name: '우리 오퍼스블루', color: '#1d4ed8' },
  amexGold2: { name: '현대 아멕스골드2', color: '#b45309' },
  the1Sky: { name: '삼성 더원 스카이패스', color: '#0369a1' },
  aceBlue: { name: '신한 에이스 블루라벨', color: '#172554' },
  haru: { name: '신한 하루', color: '#4f46e5' }
};

function recommendBestCards(place, isSuwonPay, isOnnuri) {
  const txt = `${(place && place.name) || ''} ${(place && place.category) || ''} ${(place && place.categoryCode) || ''}`;
  const recs = [];
  const pushRec = (cardKey, benefit) => {
    if (recs.some((r) => r.key === cardKey)) return;
    const c = USER_OWNED_CARDS[cardKey];
    if (c) recs.push({ key: cardKey, name: c.name, color: c.color, benefit });
  };

  // 1. Airport parking special (인천/김포공항 주차장 3만원↑ 1만원 할인)
  if (/(인천공항|김포공항).*주차|주차.*(인천공항|김포공항)/.test(txt)) {
    pushRec('opus', '3만원↑ 1만원 할인 (월 2회)');
  }

  // 2. Suwon Pay merchant (6~10% incentive)
  if (isSuwonPay) {
    pushRec('suwonpay', '6~10% 인센티브 (가맹점)');
  }

  // 2-1. Medical / Hospital (동물병원 제외) -> Shinhan The ACE BLUE LABEL 10% discount
  if (/병원|의원|치과|한의원|보건소|HP8/i.test(txt) && !/동물병원/i.test(txt)) {
    pushRec('aceBlue', '의료업종 10% 할인 (월3만·연20만)');
  }

  // 2-2. JDC Duty Free -> Shinhan The ACE BLUE LABEL 8% discount
  if (/jdc.*면세|제주.*면세/i.test(txt)) {
    pushRec('aceBlue', 'JDC 면세점 8% 할인 (월 최대 3.2만)');
  }

  // 3. Outback special: Hyundai Amex Gold2 Be My Guest (6만↑ 3만 할인) + Woori OPUS Blue (10%)
  if (/아웃백|outback/i.test(txt)) {
    pushRec('amexGold2', '6만↑ 3만원 할인 (월1·연3 · 실물)');
    pushRec('opus', '10% 할인 (1만원↑ 결제 시)');
  }

  // 3-1. Paul Bassett -> Shinhan The ACE BLUE LABEL (4,900원↑ 월2회 할인) + Woori OPUS Blue (1만원↑ 10%)
  if (/폴바셋|paul\s*bassett/i.test(txt)) {
    pushRec('aceBlue', '4,900원↑ 월 2회 할인 (월 1.14만)');
    pushRec('opus', '10% 할인 (1만원↑ 결제 시)');
  }

  // 4. Woori OPUS Blue 10% lifestyle brands (1만원↑ 10% 할인)
  if (/스타벅스|블루보틀|폴바셋|투썸플레이스|투썸|아웃백|빕스|vips|올리브영|다이소|카카오t주차/i.test(txt)) {
    pushRec('opus', '10% 할인 (1만원↑ 결제 시)');
  }

  // 4. Hyundai Amex Gold Edition2 5대 특화 (1,000원당 3 MR) + OPUS Blue 3%
  if (/호텔|리조트|골프|면세점|항공|여행사/i.test(txt)) {
    pushRec('amexGold2', '1,000원당 3 MR (5대 특화)');
    pushRec('opus', '특별 3% 포인트 적립');
  }

  // 5. GS Caltex -> Shinhan The ACE BLUE LABEL 3% point + mileage
  if (/gs칼텍스|gs\s*caltex/i.test(txt)) {
    pushRec('aceBlue', 'GS칼텍스 3% 적립 + 마일리지');
  }

  // 5. Department store / Outlet / Hypermarket / Gas station -> OPUS Blue 3% + Samsung THE 1 2마일
  if (/백화점|아울렛|스타필드|이마트(?!24)|홈플러스|롯데마트|트레이더스|코스트코|대형마트|주유소|충전소|OL7/i.test(txt)) {
    pushRec('opus', '일상 3% 포인트 적립');
    if (/백화점|주유소|충전소|OL7/i.test(txt)) {
      pushRec('the1Sky', '1,000원당 2마일 (국내형)');
    }
  }

  // 6. Fitness / Health / Leisure -> OPUS Blue 3%
  if (/헬스|피트니스|필라테스|수영장|볼링|레저/i.test(txt)) {
    pushRec('opus', '레저 3% 특별 적립');
  }

  // 7. Convenience store / Cafe -> Samsung THE 1 2마일 + Hana MG+ S 10% (1만원↑ 간편결제)
  if (/편의점|CS2|GS25|CU|세븐일레븐|이마트24|커피|카페|CE7/i.test(txt)) {
    pushRec('the1Sky', '1,000원당 2마일 (국내형)');
    pushRec('mgs', '간편결제 10% 할인 (1만원↑)');
  }

  // 8. General offline merchants -> Hana MG+ S 10% (1만원↑ 간편결제) & Samsung THE 1 / OPUS Blue base
  pushRec('mgs', '간편결제 10% 할인 (1만원↑)');
  pushRec('the1Sky', '무실적 1,000원당 1마일');
  pushRec('opus', '무실적 국내 1% 적립');

  return recs.slice(0, 2);
}

function buildCardRecHtml(place, isSuwonPay, isOnnuri) {
  const recs = recommendBestCards(place, isSuwonPay, isOnnuri);
  if (!recs.length) return '';
  const extraOnnuri = isOnnuri ? '<span style="color:#ea580c;font-weight:700;">온누리 10% 가능</span>' : '보유 카드 기준';
  return `
    <div class="card-rec-box">
      <div class="card-rec-head">
        <span>추천 결제 카드</span>
        <span>${extraOnnuri}</span>
      </div>
      ${recs
        .map(
          (r, i) => `
          <div class="card-rec-item">
            <span class="card-rec-badge">
              <span class="card-rec-rank" style="background:${r.color};">${i + 1}</span>
              ${r.name}
            </span>
            <span class="card-rec-desc">${r.benefit}</span>
          </div>
        `
        )
        .join('')}
    </div>
  `;
}

// Online Popular Sites Card Recommendation Catalog (based on USER_OWNED_CARDS)
const ONLINE_SITES_CATALOG = [
  { name: '네이버쇼핑 · 네이버페이', cat: '쇼핑', kw: '네이버 쇼핑 naver npay 스마트스토어 컬리n마트', p1: ['mgs', '네이버페이 10% 청구할인 (1만원↑)'], p2: ['the1Sky', '무실적 1,000원당 1마일'], tip: '네이버플러스 멤버십 정기결제는 하나 MG+ S 50% 할인' },
  { name: '네이버 예약 · 주문', cat: '배달·생활', kw: '네이버예약 네이버주문 미용실 티켓 자동차검사 booking', p1: ['mgs', '네이버페이 10% 청구할인 (1만원↑)'], p2: ['the1Sky', '무실적 1,000원당 1마일'], tip: '미용실·식당 주문·티켓 예약 등 네이버페이 1만원↑ 결제 시 10% 할인' },
  { name: '쿠팡 (Coupang)', cat: '쇼핑', kw: '쿠팡 coupang 로켓배송 쿠팡이츠', p1: ['opus', '온라인쇼핑 3% 적립 (쿠팡 직접결제)'], p2: ['mgs', '토스/간편결제 10% · 와우멤버십 50%'], tip: '쿠팡페이 직결제는 오퍼스블루 3%, 와우멤버십 정기결제는 하나 MG+ S 50%' },
  { name: '4910 (에이블리 남성)', cat: '패션', kw: '4910 에이블리 남성패션 옷', p1: ['mgs', '네이버/카카오/토스페이 10% 할인 (1만원↑)'], p2: ['the1Sky', '무실적 1,000원당 1마일'], tip: '결제수단에서 네이버페이·카카오페이·토스페이 선택 시 10% 할인' },
  { name: '무신사 (MUSINSA)', cat: '패션', kw: '무신사 musinsa 29cm 패션 옷', p1: ['mgs', '네이버/카카오/토스페이 10% 할인 (1만원↑)'], p2: ['opus', '무신사 3% 포인트 적립'], tip: '1만원↑ 간편결제는 하나 MG+ S 10%, 한도 초과 시 우리 오퍼스블루 3%' },
  { name: 'A-RT(ABC마트) · 슈마커 · 유니클로', cat: '패션', kw: 'abc마트 a-rt 슈마커 유니클로 uniqlo 신발 의류', p1: ['mgs', '네이버/카카오/토스페이 10% 할인 (1만원↑)'], p2: ['the1Sky', '무실적 1,000원당 1마일'], tip: '공식 온라인몰에서 네이버페이·카카오페이 선택 시 10% 청구할인' },
  { name: 'GS SHOP · 롯데홈쇼핑 · Hmall', cat: '쇼핑', kw: 'gsshop gs샵 롯데홈쇼핑 hmall 현대홈쇼핑 홈쇼핑', p1: ['mgs', '네이버/카카오/토스페이 10% 할인 (1만원↑)'], p2: ['opus', 'Hmall 3% · 기타 무실적 1%'], tip: '홈쇼핑 앱에서 간편결제 선택 시 10% 할인' },
  { name: '롯데하이마트 (가전 온라인)', cat: '쇼핑', kw: '하이마트 롯데하이마트 himart 가전 전자제품', p1: ['mgs', '간편결제 10% 할인 (월 한도 내)'], p2: ['the1Sky', '고액 가전 1,000원당 1마일'], tip: '소액은 하나 MG+ S 10%, 고액 가전은 한도 초과분 삼성 더원/오퍼스블루' },
  { name: 'SSG닷컴 (쓱닷컴)', cat: '쇼핑', kw: 'ssg 쓱닷컴 이마트몰 신세계몰', p1: ['mgs', 'SSG페이 10% 청구할인 (1만원↑)'], p2: ['opus', 'SSG닷컴 3% 포인트 적립'], tip: 'SSG페이 등록 결제 시 하나 MG+ S 10% 할인' },
  { name: 'G마켓 · 옥션', cat: '쇼핑', kw: '지마켓 gmarket 옥션 auction 스마일페이', p1: ['mgs', '스마일페이 10% 청구할인 (1만원↑)'], p2: ['the1Sky', '무실적 1,000원당 1마일'], tip: '스마일페이에 하나 MG+ S 등록 후 1만원↑ 결제' },
  { name: '11번가', cat: '쇼핑', kw: '11번가 11st 11pay', p1: ['mgs', '11pay·카카오페이 10% 할인 (1만원↑)'], p2: ['the1Sky', '무실적 1,000원당 1마일'], tip: '11pay 또는 카카오페이 결제 시 10% 청구할인' },
  { name: '컬리 (마켓컬리)', cat: '쇼핑', kw: '컬리 마켓컬리 kurly 새벽배송', p1: ['mgs', '간편결제 10% · 컬리멤버스 50%'], p2: ['opus', '무실적 1% 적립'], tip: '네이버/카카오/토스페이 10% + 컬리멤버스 정기결제 50%' },
  { name: '롯데온 (LOTTE ON)', cat: '쇼핑', kw: '롯데온 lotteon', p1: ['mgs', '간편결제 10% 할인 (1만원↑)'], p2: ['opus', '롯데온 3% 포인트 적립'], tip: '간편결제 한도 내 하나 MG+ S, 초과 시 오퍼스블루 3%' },
  { name: '오늘의집', cat: '쇼핑', kw: '오늘의집 인테리어 가구', p1: ['mgs', '네이버/카카오/토스페이 10% 할인 (1만원↑)'], p2: ['the1Sky', '무실적 1,000원당 1마일'], tip: '간편결제로 1만원↑ 결제 시 10% 할인' },
  { name: '카카오톡 선물하기', cat: '쇼핑', kw: '카카오톡 선물하기 카카오쇼핑', p1: ['mgs', '카카오페이 10% 청구할인 (1만원↑)'], p2: ['the1Sky', '무실적 1,000원당 1마일'], tip: '단, 상품권/기프트카드류는 실적·할인 제외 유의' },
  { name: '29CM · 크림(KREAM)', cat: '패션', kw: '29cm 크림 kream 스니커즈 한정판', p1: ['mgs', '네이버/카카오/토스페이 10% 할인 (1만원↑)'], p2: ['the1Sky', '무실적 1,000원당 1마일'], tip: '네이버페이·카카오페이·토스페이로 10% 청구할인' },
  { name: '에이블리 · 지그재그 · W컨셉', cat: '패션', kw: '에이블리 지그재그 w컨셉 패션', p1: ['mgs', '간편결제 10% 할인 (1만원↑)'], p2: ['the1Sky', '무실적 1,000원당 1마일'], tip: '간편결제 선택 시 10% 청구할인' },
  { name: '배달의민족 · 쿠팡이츠 · 도미노피자', cat: '배달·생활', kw: '배달의민족 배민 쿠팡이츠 요기요 도미노피자 피자 배달', p1: ['mgs', '네이버/카카오/토스페이 10% 할인 (1만원↑)'], p2: ['the1Sky', '무실적 1,000원당 1마일'], tip: '배달앱·프랜차이즈 온라인 주문 시 네이버페이·카카오페이·토스페이 선택' },
  { name: '아웃백 · 빕스 (레스토랑)', cat: '배달·생활', kw: '아웃백 outback 빕스 vips 레스토랑 스테이크 패밀리레스토랑', p1: ['amexGold2', '6만↑ 3만원 할인 (Be My Guest)'], p2: ['opus', '아웃백·빕스 10% 할인 (1만원↑)'], tip: '6만원 이상 현장결제는 현아골 3만원 할인, 그 외는 우리 오퍼스블루 10%' },
  { name: '메가박스 · CGV · 롯데시네마', cat: '배달·생활', kw: '메가박스 megabox cgv 롯데시네마 영화 예매', p1: ['mgs', '네이버/카카오/토스페이 10% 할인 (1만원↑)'], p2: ['the1Sky', '무실적 1,000원당 1마일'], tip: '온라인 예매 시 간편결제 선택하면 1만원↑ 10% 청구할인' },
  { name: '올리브영 온라인몰', cat: '배달·생활', kw: '올리브영 oliveyoung 화장품', p1: ['opus', '올리브영 10% 할인 (1만원↑)'], p2: ['mgs', '간편결제 10% 할인 (1만원↑)'], tip: '우리 오퍼스블루 기본 10% 할인 대상' },
  { name: '다이소몰', cat: '배달·생활', kw: '다이소 daiso 생활용품', p1: ['opus', '다이소 10% 할인 (1만원↑)'], p2: ['mgs', '간편결제 10% 할인 (1만원↑)'], tip: '우리 오퍼스블루 10% 할인 대상' },
  { name: '카카오T (택시 · 주차)', cat: '배달·생활', kw: '카카오t 택시 주차 대리', p1: ['opus', '카카오T 10% 할인 (1만원↑)'], p2: ['the1Sky', '택시 1,000원당 2마일 (국내형)'], tip: '1만원↑은 오퍼스블루 10%, 소액 택시는 삼성 더원 2마일' },
  { name: '넷플릭스 · 티빙 · 디즈니+ · 웨이브', cat: '구독·AI', kw: '넷플릭스 netflix 티빙 tving 디즈니 웨이브 wavve ott', p1: ['mgs', 'OTT 정기결제 50% 청구할인'], p2: ['opus', '무실적 1% 적립'], tip: '인앱·간편결제 경유 말고 공식 웹사이트 직접 정기결제 등록' },
  { name: '유튜브 프리미엄', cat: '구독·AI', kw: '유튜브 youtube premium', p1: ['mgs', '정기결제 50% 청구할인'], p2: ['opus', '유튜브 10% 할인'], tip: '하나 MG+ S 직접 정기결제 시 50% 할인 (인앱결제 제외)' },
  { name: 'ChatGPT · Claude · Grok', cat: '구독·AI', kw: '챗gpt chatgpt claude 클로드 grok 그록 ai 인공지능', p1: ['opus', 'AI 구독 10% 할인 (1만원↑)'], p2: ['amexGold2', '해외결제 1,000원당 3 MR'], tip: '우리 오퍼스블루 AI 특화 10% 할인 대상' },
  { name: '네이버플러스 · 쿠팡와우 · 컬리멤버스', cat: '구독·AI', kw: '멤버십 네이버플러스 쿠팡와우 컬리멤버스', p1: ['mgs', '디지털 멤버십 50% 청구할인'], p2: ['opus', '무실적 1% 적립'], tip: '월 정기결제 등록 시 50% 청구할인' },
  { name: '트립닷컴 · 아고다 · 야놀자 · 여기어때', cat: '여행·직구', kw: '트립닷컴 trip.com 아고다 agoda 야놀자 여기어때 부킹닷컴 호텔 숙박 여행', p1: ['amexGold2', '호텔·여행 1,000원당 3 MR'], p2: ['opus', '호텔·항공 3% 특별 적립'], tip: '네이버페이 1만원↑ 소액 숙박·티켓은 하나 MG+ S 10%, 고액은 아멕스골드2 3MR' },
  { name: '대한항공 · 아시아나 · 항공사', cat: '여행·직구', kw: '대한항공 아시아나 진에어 제주항공 항공 비행기', p1: ['amexGold2', '항공 1,000원당 3 MR'], p2: ['opus', '항공 3% 특별 적립'], tip: '고액 항공권은 아멕스골드2 3MR 또는 오퍼스블루 3%' },
  { name: '일본 직구 (아마존JP · 라쿠텐 · 호시노)', cat: '여행·직구', kw: '일본 직구 아마존jp 라쿠텐 호시노리조트 엔화', p1: ['haru', '일본 결제 3.5% 적립 (호시노 최대 30%)'], p2: ['amexGold2', '해외 1,000원당 3 MR'], tip: '엔화·일본 가맹점 결제는 신한 하루(Haru) 3.5% 최강' },
  { name: '알리익스프레스 · 아마존 · 테무 · 아이허브', cat: '여행·직구', kw: '아마존 amazon 알리 알리익스프레스 aliexpress 테무 temu 아이허브 직구 해외', p1: ['amexGold2', '해외 1,000원당 3 MR'], p2: ['opus', '해외 3% 특별 적립'], tip: '원화 네이버페이 결제(알리 등) 시 하나 MG+ S 10%(1만원↑)도 유리' }
];

let activeOnlineCat = '전체';

// Detailed Per-Card Benefits (including Mastercard World / Amex Platinum Elite / JCB Platinum hotel & valet networks)
const MY_CARD_BENEFITS = [
  {
    id: 'opus',
    name: '우리 the OPUS blue',
    network: 'Mastercard World',
    plateText: 'OPUS',
    gradient: 'linear-gradient(135deg, #1e3a8a, #2563eb)',
    meta: '연회비 30만 · 전월 50만 · Master World',
    tags: ['생활 10%', '쇼핑·여행 3%', '라운지 연4회', '발렛 월3회'],
    pay: [
      ['스타벅스·블루보틀·폴바셋·투썸·아웃백·빕스', '10% 할인 (1만↑)', true],
      ['올리브영·다이소·카카오T·유튜브·AI구독', '10% 할인 (1만↑)', true],
      ['백화점·마트·주유·온라인·항공·호텔·골프', '3% 적립', true],
      ['국내 기본 적립', '1% (무실적)', false]
    ],
    perks: [
      ['바우처', '연 최대 25만원'],
      ['라운지', '마티나골드·더라운지 연 4회'],
      ['공항 주차', '인천·김포 1만원 할인 (연 8회)'],
      ['호텔 발렛', '월 3회 무료 (실물카드)']
    ],
    valetHotels: [
      '서울신라호텔', '콘래드 서울', '그랜드 하얏트 서울', '파크 하얏트 서울', '반얀트리 서울',
      'JW 메리어트 서울', 'JW 메리어트 동대문', '그랜드 워커힐 서울', '비스타 워커힐 서울', '더 플라자',
      '소피텔 앰배서더 서울', '레스케이프 명동', '몬드리안 이태원', '르메르디앙 명동', '노보텔 강남',
      '노보텔 동대문', '서울드래곤시티', '앰배서더 풀만', '호텔 나루 엠갤러리', '오크우드 코엑스',
      '메이필드 호텔', '코트야드 타임스퀘어', '스위스 그랜드', '서울가든호텔', '임피리얼 팰리스 강남',
      '글래드 강남 코엑스', '호텔 리베라 청담', '코리아나호텔', '더블트리 판교', '소노캄 고양',
      '그랜드 하얏트 인천', '인스파이어 리조트', '파라다이스시티', '호텔 오노마 대전', '대구 메리어트',
      '인터불고 대구', '그랜드 조선 부산', '파라다이스 부산', '파크 하얏트 부산', '윈덤 그랜드 부산',
      '그랜드 머큐어 창원', '힐튼 경주', '쏠비치 남해', '소노캄 여수', '세인트존스 강릉', 'JW 메리어트 제주'
    ],
    extraKw: '마스터카드 월드 발렛 발레파킹 인천공항 김포공항 주차 라운지 마티나골드 바우처 신세계 아웃백 빕스 레스토랑 카페 스타벅스 투썸 폴바셋 블루보틀 쇼핑 백화점 마트 올리브영 다이소 호텔'
  },
  {
    id: 'amexGold2',
    name: '현대 아멕스 골드 에디션2',
    network: 'Amex Platinum Elite',
    plateText: 'AMEX',
    gradient: 'linear-gradient(135deg, #92400e, #d97706)',
    meta: '연회비 30만 · 전월 50만 · Amex',
    tags: ['5대특화 3MR', '라운지 연10회', '발렛 월5회'],
    pay: [
      ['해외·특급호텔·항공/여행·골프·면세점', '1,000원당 3 MR', true],
      ['국내외 기본 적립 (유효기간 없음)', '1,000원당 1 MR', false]
    ],
    perks: [
      ['바우처', '연 25만원 럭셔리 바우처'],
      ['라운지', '더라운지(마티나 등) 연 10회'],
      ['발레파킹', '인천공항·특급호텔 월 5회'],
      ['레스토랑', '아웃백·호텔 6만↑ 3만원 할인'],
      ['호텔 델리', '4만↑ 2만원 할인 (연 3회)'],
      ['호텔 특전', '업그레이드 + $100 크레딧']
    ],
    valetHotels: [
      '인천공항 제1터미널', '인천공항 제2터미널',
      '포시즌스 호텔 서울', '서울신라호텔', '페어몬트 앰배서더 서울', '그랜드 인터컨티넨탈 파르나스',
      '안다즈 서울 강남', '콘래드 서울', '파크 하얏트 서울', '그랜드 하얏트 서울', '반얀트리 서울',
      'JW 메리어트 서울', 'JW 메리어트 동대문', '소피텔 앰배서더 서울', '그랜드 워커힐 서울',
      '비스타 워커힐 서울', '호텔 나루 엠갤러리', '몬드리안 이태원', '르메르디앙 명동', '노보텔 강남',
      '노보텔 동대문', '서울드래곤시티', '앰배서더 풀만', '오크우드 코엑스', '힐튼 가든 인 강남',
      '메이필드 호텔', '코트야드 타임스퀘어', '서울가든호텔', '아셈타워', '그랜드 하얏트 인천',
      '소노캄 고양', '소노캄 여수', '호텔 오노마 대전', '대구 메리어트', '인터불고 대구',
      '힐튼 경주', '그랜드 조선 부산', '웨스틴 조선 부산', '파크 하얏트 부산', '그랜드 조선 제주'
    ],
    extraKw: '아멕스 amex 발렛 발레파킹 인천공항 라운지 바우처 호텔 업그레이드 크레딧 골프 면세점 아웃백 레스토랑 델리 베이커리 비마이게스트 bemyguest 마켓키친 컨펙션 블랑제리 더델리 플레임즈 1955그로세리아'
  },
  {
    id: 'the1Sky',
    name: '삼성 THE 1 스카이패스',
    network: 'Amex Platinum Elite',
    plateText: 'THE 1',
    gradient: 'linear-gradient(135deg, #0c4a6e, #0284c7)',
    meta: '연회비 25만 · 발렛 전월 30만 · Amex',
    tags: ['특화 2마일', '무실적 1마일', '기프트 15만', '발렛 월5회'],
    pay: [
      ['백화점·주유·커피·편의점·택시 (국내형)', '1,000원당 2마일', true],
      ['해외 가맹점·직구 (해외형)', '1,000원당 2마일', true],
      ['국내외 전 가맹점 무제한', '1,000원당 1마일', false]
    ],
    perks: [
      ['기프트', '연 15만원 (신세계·뷔페·항공)'],
      ['라운지', '인천공항 마티나 등 본인 무료'],
      ['호텔 발렛', '특급호텔 월 5회 (3시간 주차)'],
      ['공항·일상', '인천공항 주차·스타벅스·택시']
    ],
    valetHotels: [
      '서울신라호텔', '그랜드 하얏트 서울', '파크 하얏트 서울', '반얀트리 서울', '더 플라자',
      'JW 메리어트 서울', 'JW 메리어트 동대문', '안다즈 서울 강남', '그랜드 워커힐 서울',
      '비스타 워커힐 서울', '글래드 여의도', '힐튼 가든 인 강남', '노보텔 강남', '노보텔 동대문',
      '서울드래곤시티', '앰배서더 풀만', '스위스 그랜드', '오크우드 코엑스', '메이필드 호텔',
      '코트야드 타임스퀘어', '서울가든호텔', '그랜드 하얏트 인천', '소노캄 고양', '소노캄 여수',
      '호텔 오노마 대전', '대구 메리어트', '인터불고 대구', '힐튼 경주', '그랜드 조선 부산',
      '파크 하얏트 부산', '호텔농심 부산', '포시즌스 뷔페(기프트)', '콘래드 뷔페(기프트)', '신라스테이(기프트)'
    ],
    extraKw: '아멕스 amex 플래티넘 엘리트 발렛 발레파킹 대한항공 마일리지 스카이패스 인천공항 라운지 기프트 바우처 스타벅스 카페 쇼핑 백화점 편의점 주유 택시 호텔 뷔페 레스토랑'
  },
  {
    id: 'aceBlue',
    name: '신한 The ACE BLUE LABEL',
    network: 'VISA Infinite',
    plateText: 'ACE',
    gradient: 'linear-gradient(135deg, #0f172a, #1e3a8a)',
    meta: '연회비 70.5만 · 전월 30만 · VISA Infinite',
    tags: ['의료 10%', '기프트 연1회', 'PP 라운지', '발렛 월5회'],
    pay: [
      ['병원·치과·한의원·보건소 (동물병원 제외)', '10% 할인 (월3만·연20만)', true],
      ['폴바셋 (4,900원↑ · 지정매장 현장)', '월 2회 할인 (월 1.14만)', true],
      ['GS칼텍스 주유 (월 30만 · LPG 제외)', '3% 마이신한포인트', true],
      ['제주 JDC 면세점 (전월 30/60만)', '8% 할인 (월 8천/3.2만)', true],
      ['특급호텔·해외·면세·골프 (오프라인)', '1% 특별 적립', true],
      ['국내외 마일리지 (대한 1,500원 / 아시아나 1,000원)', '1마일 적립', false],
      ['분기 1천만원 이상 이용 시 보너스', '25,000P 적립', false]
    ],
    perks: [
      ['Gift Option', '연 1회 (호텔멤버십·동반자항공·해외호텔2박)'],
      ['Premium Box', '월1·연3회 (클럽라운지·스파10만·골프공)'],
      ['공항 라운지', 'PP/LKP 본인 무료 · VISA 라운지 연3회'],
      ['공항 발렛', '인천(T1·T2)·김포공항 월 3회'],
      ['호텔 발렛', '국내 특급호텔 통합 월 5회 (2~3시간)']
    ],
    valetHotels: [
      '인천공항 제1터미널', '인천공항 제2터미널', '김포공항 국내선',
      '서울신라호텔', '그랜드 인터컨티넨탈 파르나스', '페어몬트 앰배서더 서울', '안다즈 서울 강남',
      '콘래드 서울', '그랜드 하얏트 서울', '반얀트리 서울', 'JW 메리어트 서울', 'JW 메리어트 동대문',
      '그랜드 워커힐 서울', '비스타 워커힐 서울', '더 플라자', '레스케이프 명동', '몬드리안 이태원',
      '호텔 나루 엠갤러리', '앰배서더 풀만', '노보텔 강남', '노보텔 동대문', '서울드래곤시티',
      '오크우드 코엑스', '메이필드 호텔', '코트야드 타임스퀘어', '스위스 그랜드', '서울가든호텔',
      '글래드 강남 코엑스', '메리어트 이그제큐티브 아파트먼트 서울', 'AC호텔 바이 메리어트 서울 강남',
      '그랜드 하얏트 인천', '파라다이스 부산', '롯데호텔 부산', '파크 하얏트 부산',
      '그랜드 머큐어 창원', '대구 메리어트', '인터불고 대구', '힐튼 경주'
    ],
    extraKw: '신한 에이스 블루라벨 비자 인피니트 visa infinite 발렛 발레파킹 인천공항 김포공항 라운지 pp priority pass 라운지키 마티나 스카이허브 기프트 바우처 프리미엄박스 클럽라운지 스파 골프 골프공 병원 의료 치과 한의원 폴바셋 카페 커피 gs칼텍스 주유 jdc 면세점 호텔 대한항공 아시아나 마일리지'
  },
  {
    id: 'mgs',
    name: '하나 MG+ S',
    network: '국내·간편결제 특화',
    plateText: 'MG+S',
    gradient: 'linear-gradient(135deg, #065f46, #10b981)',
    meta: '전월 30/60/100만 · 할인건 실적포함',
    tags: ['간편결제 10%', 'OTT 50%', '멤버십 50%'],
    pay: [
      ['간편결제 (네이버·카카오·토스·SSG·스마일)', '10% 청구할인 (1만↑)', true],
      ['OTT (넷플릭스·유튜브·티빙·디즈니+·웨이브)', '50% 청구할인', true],
      ['멤버십 (네이버+·쿠팡와우·컬리멤버스)', '50% 청구할인', true]
    ],
    perks: [
      ['월 한도', '1.5만 / 3만 / 최대 6만원'],
      ['실적 장점', '할인 결제건 전월실적 포함']
    ],
    valetHotels: [],
    extraKw: '간편결제 네이버페이 카카오페이 토스페이 쇼핑 ott 넷플릭스 유튜브 티빙 디즈니 쿠팡와우 컬리 카페 레스토랑'
  },
  {
    id: 'haru',
    name: '신한 하루 (Haru)',
    network: 'JCB Platinum',
    plateText: 'Haru',
    gradient: 'linear-gradient(135deg, #312e81, #6366f1)',
    meta: '연회비 3만 · 전월 30만 · JCB',
    tags: ['일본 3.5%', '해외 2%', '호시노 30%'],
    pay: [
      ['일본 현지 · 일본 온라인 결제', '3.5% 적립', true],
      ['기타 해외 결제', '2% 적립', true],
      ['국내 가맹점', '1% 적립', false]
    ],
    perks: [
      ['호시노', '호시노 리조트 최대 30% 할인'],
      ['라운지', '일본·해외 공항 · USJ 라운지']
    ],
    valetHotels: ['호시노야', '호시노 리조트 카이', '호시노 리조트 리조나레', '호시노 OMO', '호시노 BEB'],
    extraKw: '일본 여행 직구 엔화 jcb 플래티넘 라운지 호시노 리조트 료칸 호텔 유니버설'
  },
  {
    id: 'suwonpay',
    name: '수원페이',
    network: '수원시 지역화폐',
    plateText: '수원',
    gradient: 'linear-gradient(135deg, #1d4ed8, #38bdf8)',
    meta: '연회비 0원 · 무실적',
    tags: ['상시 6~10%', '명절 최대 20%', '소득공제 30%'],
    pay: [
      ['수원시 지역화폐 가맹점', '6~10% 인센티브', true],
      ['명절 특별 기간', '최대 10~20% 혜택', true]
    ],
    perks: [
      ['🧾 소득공제', '30% 소득공제 (전통시장 40%)']
    ],
    valetHotels: [],
    extraKw: '수원페이 지역화폐 수원시 인센티브 전통시장 소득공제'
  }
];

const CARD_ISSUER_URLS = {
  opus: 'https://www.card-gorilla.com/card/detail/3022',
  amexGold2: 'https://www.hyundaicard.com/cpc/cr/CPCCR0201_01.hc?cardWcd=AMGLE2',
  the1Sky: 'https://www.samsungcard.com/home/card/cardinfo/PGHPPCCCardCardinfoDetails001?code=AAP1450',
  aceBlue: 'https://www.shinhancard.com/pconts/html/card/apply/premium/1188283_2205.html',
  mgs: 'https://www.card-gorilla.com/card/detail/2862',
  haru: 'https://www.shinhancard.com/pconts/html/card/apply/credit/1233082_2207.html',
  suwonpay: 'https://www.gmoney.or.kr/base/contents/view?contentsNo=11&menuLevel=2&menuNo=74'
};

const REAL_CARD_IMAGES = {
  opus: '/cards/woori.png',
  amexGold2: '/cards/amex.png',
  the1Sky: '/cards/samsung.png',
  aceBlue: '/cards/shinhan-ace.png',
  mgs: '/cards/hana.png',
  haru: '/cards/shinhan.png'
};

function buildCardArtSvg(id) {
  if (REAL_CARD_IMAGES[id]) {
    return `<img class="toss-card-real-img" src="${REAL_CARD_IMAGES[id]}" alt="${id}" loading="lazy" draggable="false" />`;
  }
  return `<svg width="54" height="35" viewBox="0 0 54 35" xmlns="http://www.w3.org/2000/svg">
    <defs><linearGradient id="gSuwon" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1d4ed8"/><stop offset="100%" stop-color="#38bdf8"/></linearGradient></defs>
    <rect width="54" height="35" rx="5" fill="url(#gSuwon)"/>
    <rect x="6" y="10" width="8.5" height="6.5" rx="1.2" fill="#e0f2fe" opacity="0.88"/>
    <text x="6" y="28" fill="#ffffff" font-size="7" font-weight="800" font-family="sans-serif">수원페이</text>
  </svg>`;
}

function getOrderedMyCards() {
  try {
    const saved = JSON.parse(localStorage.getItem('parkle_card_order') || '[]');
    if (Array.isArray(saved) && saved.length > 0) {
      const byId = new Map(MY_CARD_BENEFITS.map((c) => [c.id, c]));
      const ordered = [];
      for (const id of saved) {
        if (byId.has(id)) {
          ordered.push(byId.get(id));
          byId.delete(id);
        }
      }
      for (const rest of byId.values()) ordered.push(rest);
      return ordered;
    }
  } catch (_) {}
  return MY_CARD_BENEFITS.slice();
}

function saveMyCardOrder(ids) {
  localStorage.setItem('parkle_card_order', JSON.stringify(ids));
}

const PERK_TRACKERS = {
  opus: [
    { key: 'valet', label: '호텔 발렛', period: 'month', max: 3 },
    { key: 'lounge', label: '공항 라운지', period: 'year', max: 4 },
    { key: 'airportPark', label: '공항 주차할인', period: 'year', max: 8 },
    { key: 'voucher', label: '연간 바우처', period: 'year', max: 1 }
  ],
  amexGold2: [
    { key: 'valet', label: '공항·호텔 발렛', period: 'month', max: 5 },
    { key: 'lounge', label: '공항 라운지', period: 'year', max: 10 },
    { key: 'dining', label: '아웃백·레스토랑 3만', period: 'year', max: 3 },
    { key: 'deli', label: '호텔 델리 2만', period: 'year', max: 3 },
    { key: 'voucher', label: '연간 바우처', period: 'year', max: 1 }
  ],
  the1Sky: [
    { key: 'valet', label: '호텔 발렛', period: 'month', max: 5 },
    { key: 'gift', label: '연간 기프트 15만', period: 'year', max: 1 }
  ],
  aceBlue: [
    { key: 'valet', label: '호텔 발렛', period: 'month', max: 5 },
    { key: 'airportValet', label: '공항 발렛', period: 'month', max: 3 },
    { key: 'paulBassett', label: '폴바셋 할인', period: 'month', max: 2 },
    { key: 'visaLounge', label: 'VISA 공항 라운지', period: 'year', max: 3 },
    { key: 'premiumBox', label: 'Premium Box', period: 'year', max: 3 },
    { key: 'gift', label: 'Gift Option', period: 'year', max: 1 }
  ]
};

function getPerkPeriodKey(period) {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return period === 'month' ? `${y}-${m}` : `${y}`;
}

function getPerkUsageCount(cardId, key, period) {
  try {
    const raw = JSON.parse(localStorage.getItem('parkle_perk_usage') || '{}');
    const pk = getPerkPeriodKey(period);
    const entry = raw[`${cardId}:${key}`];
    if (entry && entry.periodKey === pk) return Number(entry.count) || 0;
  } catch (_) {}
  return 0;
}

function adjustPerkUsage(cardId, key, period, max, delta) {
  let raw = {};
  try {
    raw = JSON.parse(localStorage.getItem('parkle_perk_usage') || '{}');
  } catch (_) {}
  const pk = getPerkPeriodKey(period);
  const id = `${cardId}:${key}`;
  const cur = raw[id] && raw[id].periodKey === pk ? Number(raw[id].count) || 0 : 0;
  const next = Math.max(0, Math.min(max, cur + delta));
  raw[id] = { periodKey: pk, count: next };
  localStorage.setItem('parkle_perk_usage', JSON.stringify(raw));
  renderMyCardBenefits();
}

function buildPerkTrackerHtml(cardId) {
  const list = PERK_TRACKERS[cardId];
  if (!list || list.length === 0) return '';
  return `
    <div class="toss-sec-label">남은 혜택 사용 체크 (자동 초기화)</div>
    <div class="perk-tracker-list">
      ${list
        .map((item) => {
          const used = getPerkUsageCount(cardId, item.key, item.period);
          const periodLabel = item.period === 'month' ? '월간' : '연간';
          const isFull = used >= item.max;
          return `
            <div class="perk-tracker-row">
              <span class="perk-tracker-name">${item.label}<span class="perk-tracker-period">${periodLabel}</span></span>
              <div class="perk-stepper">
                <button type="button" class="perk-step-btn" data-perk-step="${cardId}|${item.key}|${item.period}|${item.max}|-1" aria-label="감소">−</button>
                <span class="perk-step-count${isFull ? ' full' : ''}">${used} / ${item.max}</span>
                <button type="button" class="perk-step-btn" data-perk-step="${cardId}|${item.key}|${item.period}|${item.max}|1" aria-label="증가">+</button>
              </div>
            </div>
          `;
        })
        .join('')}
    </div>
  `;
}

const expandedCardIds = new Set();

const BENEFIT_SYNONYMS = {
  발렛: ['발렛', '발레파킹'],
  레스토랑: ['레스토랑', '아웃백', '빕스', '뷔페', '다이닝', '델리'],
  카페: ['카페', '커피', '스타벅스', '투썸', '폴바셋', '블루보틀'],
  쇼핑: ['쇼핑', '백화점', '마트', '온라인', '올리브영', '다이소', '간편결제', '신세계'],
  공항: ['공항', '인천공항', '김포공항', '라운지', '항공'],
  호텔: ['호텔', '리조트', '호시노', '발레파킹', '델리'],
  바우처: ['바우처', '기프트', 'gift'],
  라운지: ['라운지', '더라운지', '마티나', '마티나골드', '스카이허브', 'pp'],
  마티나: ['마티나', '마티나골드'],
  마티나골드: ['마티나골드'],
  스카이허브: ['스카이허브', '더라운지'],
  더라운지: ['더라운지', '마티나', '스카이허브']
};

// Brand / real merchant name -> card benefit category terms (so searching "아시아나", "이마트", "GS칼텍스", "아고다" etc. matches the right benefit rows!)
const BRAND_CATEGORY_GROUPS = [
  [['아시아나', '대한항공', '진에어', '제주항공', '티웨이', '에어부산', '에어서울', '이스타', '비행기', '항공사', '항공권'], ['항공', '항공/여행', '항공권']],
  [['신세계백화점', '롯데백화점', '현대백화점', '더현대', '갤러리아', 'ak플라자'], ['백화점']],
  [['이마트', '트레이더스', '홈플러스', '롯데마트', '코스트코', '하나로마트'], ['마트']],
  [['sk에너지', 'gs칼텍스', '에스오일', 's-oil', 'soil', '현대오일뱅크', '주유소', '기름'], ['주유']],
  [['신라면세점', '롯데면세점', '신세계면세점', '현대면세점', 'jdc면세점', '면세'], ['면세점']],
  [['gs25', 'cu', '세븐일레븐', '이마트24', '미니스톱'], ['편의점']],
  [['골프장', '골프존', '스크린골프', '골프연습장'], ['골프']],
  [['아고다', '트립닷컴', '야놀자', '여기어때', '부킹닷컴', '익스피디아', '에어비앤비', '하나투어', '모두투어', '숙박'], ['여행', '호텔', '항공/여행']],
  [['쿠팡', '무신사', '네이버쇼핑', '배민', '배달의민족', '쿠팡이츠', '요기요', '11번가', '지마켓', '옥션', '오늘의집', '29cm', '크림', '에이블리', '지그재그', '4910', 'ssg', '메가박스', 'cgv', '롯데시네마'], ['온라인', '간편결제']],
  [['챗gpt', 'chatgpt', 'gpt', '클로드', 'claude', '그록', 'grok', '제미나이', 'gemini', 'ai'], ['ai구독']],
  [['넷플릭스', 'netflix', '티빙', 'tving', '디즈니', '웨이브', 'wavve', '유튜브', 'youtube'], ['ott', '유튜브']],
  [['카카오택시', '카카오t', '우버', '타다'], ['택시', '카카오t']],
  [['vips', '빕스'], ['빕스', '아웃백']],
  [['스타벅스', '스벅', '투썸', '투썸플레이스', '폴바셋', '블루보틀', '메가커피', '컴포즈'], ['커피', '스타벅스', '투썸', '폴바셋', '블루보틀']],
  [['병원', '치과', '한의원', '보건소', '의원', '내과', '피부과', '안과', '정형외과', '이비인후과', '소아과', '의료'], ['병원', '치과', '한의원']],
  [['알리', '알리익스프레스', '아마존', '테무', '아이허브', '직구'], ['해외', '직구']]
];

function expandBenefitQueryTerms(q) {
  const qNorm = String(q || '').toLowerCase().trim();
  const qNoSpace = qNorm.replace(/\s+/g, '');
  const out = new Set([qNorm]);
  if (BENEFIT_SYNONYMS[qNoSpace]) BENEFIT_SYNONYMS[qNoSpace].forEach((t) => out.add(t));
  if (BENEFIT_SYNONYMS[qNorm]) BENEFIT_SYNONYMS[qNorm].forEach((t) => out.add(t));
  for (const [brands, targets] of BRAND_CATEGORY_GROUPS) {
    if (brands.some((b) => qNoSpace.includes(b) || (qNoSpace.length >= 2 && b.includes(qNoSpace)))) {
      targets.forEach((t) => out.add(t));
    }
  }
  return Array.from(out);
}

function matchesBenefitTerm(text, q) {
  const t = String(text || '').toLowerCase();
  const tNoSpace = t.replace(/\s+/g, '');
  const terms = expandBenefitQueryTerms(q);
  return terms.some((term) => {
    const tn = term.replace(/\s+/g, '');
    return t.includes(term) || (tn.length > 0 && tNoSpace.includes(tn));
  });
}

function renderMyCardBenefits() {
  const container = $('myCardBenefitsList');
  if (!container) return;
  const q = ($('benefitSearchInput') ? $('benefitSearchInput').value : '').trim().toLowerCase();

  const orderedCards = getOrderedMyCards();
  const matches = orderedCards.map((c) => {
    const matchedHotels = q ? c.valetHotels.filter((h) => h.toLowerCase().includes(q)) : [];
    const matchedPay = q ? c.pay.filter(([k, v]) => matchesBenefitTerm(`${k} ${v}`, q)) : c.pay;
    const matchedPerks = q
      ? c.perks.filter(([k, v]) => {
          if (matchesBenefitTerm(`${k} ${v}`, q)) return true;
          if (matchedHotels.length > 0 && /발레파킹|호시노|호텔/.test(`${k} ${v}`)) return true;
          return false;
        })
      : c.perks;
    const nameHit = q && matchesBenefitTerm(`${c.name} ${c.network}`, q);
    const isHit = !q || nameHit || matchedPay.length > 0 || matchedPerks.length > 0 || matchedHotels.length > 0;
    return {
      c,
      isHit,
      matchedHotels,
      displayPay: q && !nameHit ? matchedPay : c.pay,
      displayPerks: q && !nameHit ? matchedPerks : c.perks
    };
  }).filter((x) => x.isHit);

  if (matches.length === 0) {
    container.innerHTML = `<div class="empty-state small">'${q}' 관련 혜택이 등록된 보유 카드가 없습니다.</div>`;
    return;
  }

  container.innerHTML = matches
    .map(({ c, matchedHotels, displayPay, displayPerks }) => {
      const isOpen = Boolean(q) || expandedCardIds.has(c.id);
      const showPay = displayPay.length > 0;
      const showPerks = displayPerks.length > 0;
      const hitBadge =
        q && matchedHotels.length > 0
          ? `<span class="toss-mini-tag hit">✓ ${matchedHotels[0]}${matchedHotels.length > 1 ? ` 외 ${matchedHotels.length - 1}` : ''} 가능</span>`
          : '';

      const issuerUrl = CARD_ISSUER_URLS[c.id] || '#';
      const ddayPillHtml = buildCardDDayPillHtml(c.id);
      return `
        <article class="toss-card-box${isOpen ? ' expanded' : ''}" data-card-toggle="${c.id}" data-card-id="${c.id}">
          <div class="toss-card-head">
            <div class="toss-card-art">${buildCardArtSvg(c.id)}</div>
            <div style="min-width:0;">
              <div class="toss-card-title" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;"><span>${c.name}</span>${ddayPillHtml}</div>
              <div class="toss-card-meta">${c.meta}</div>
            </div>
            <div class="toss-card-actions">
              <a href="${issuerUrl}" target="_blank" rel="noopener" class="toss-card-link-btn" onclick="event.stopPropagation()" title="${c.name} 공식 혜택 페이지" aria-label="${c.name} 공식 혜택 페이지">↗</a>
              ${!q ? `<span class="toss-card-chevron">${isOpen ? '▴' : '▾'}</span><span class="toss-card-drag-handle" data-card-drag-handle aria-label="카드 순서 변경" title="꾹 누르거나 끌어 순서 변경">⋮⋮</span>` : ''}
            </div>
          </div>

          ${
            !q
              ? `<div class="toss-card-summary">${c.tags.map((t) => `<span class="toss-mini-tag">${t}</span>`).join('')}</div>`
              : hitBadge
              ? `<div class="toss-card-summary">${hitBadge}</div>`
              : ''
          }

          <div class="toss-card-detail${isOpen ? '' : ' hidden'}">
            ${
              showPay
                ? `
              <div class="toss-sec-label">결제 혜택</div>
              <div class="toss-benefit-rows">
                ${displayPay
                  .map(
                    ([k, v, acc]) => `
                  <div class="toss-benefit-row">
                    <span class="toss-benefit-k">${k}</span>
                    <span class="toss-benefit-v${acc ? ' accent' : ''}">${v}</span>
                  </div>
                `
                  )
                  .join('')}
              </div>
            `
                : ''
            }

            ${
              showPerks
                ? `
              <div class="toss-sec-label">추가 · 프리미엄 혜택 (${c.network})</div>
              <div class="toss-perk-chips">
                ${displayPerks
                  .map(
                    ([k, v]) => `
                  <div class="toss-perk-line">
                    <span>${k}</span>
                    <strong>${v}</strong>
                  </div>
                `
                  )
                  .join('')}
              </div>
            `
                : ''
            }

            ${!q ? buildPerkTrackerHtml(c.id) : ''}

            ${
              q && matchedHotels.length > 0
                ? `
              <div class="toss-sec-label">일치 제휴처 (${matchedHotels.length}곳)</div>
              <div class="toss-hotel-list">
                ${matchedHotels
                  .map((h) => `<span class="toss-hotel-chip match">${h}</span>`)
                  .join('')}
              </div>
            `
                : ''
            }
          </div>
        </article>
      `;
    })
    .join('');

  // Perk usage tracker stepper clicks (never toggle card or trigger drag)
  container.querySelectorAll('[data-perk-step]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const [cid, key, period, maxStr, deltaStr] = btn.dataset.perkStep.split('|');
      adjustPerkUsage(cid, key, period, Number(maxStr), Number(deltaStr));
    });
  });

  // Tap to expand + Long-press (280ms) or handle drag-to-reorder cards (when not searching)
  let suppressNextClick = false;
  container.querySelectorAll('[data-card-toggle]').forEach((cardEl) => {
    cardEl.addEventListener('click', (e) => {
      if (
        e.target.closest('.toss-card-link-btn') ||
        e.target.closest('.perk-stepper') ||
        e.target.closest('[data-card-drag-handle]')
      ) {
        return;
      }
      if (suppressNextClick || q) {
        suppressNextClick = false;
        return;
      }
      const id = cardEl.dataset.cardToggle;
      if (expandedCardIds.has(id)) expandedCardIds.delete(id);
      else expandedCardIds.add(id);
      renderMyCardBenefits();
    });

    if (q) return;

    cardEl.addEventListener('contextmenu', (e) => {
      e.preventDefault();
    });
    cardEl.addEventListener('dragstart', (e) => {
      e.preventDefault();
    });

    let holdTimer = null;
    let dragging = false;
    let startY = 0;
    let startScrollTop = 0;
    const scrollParent = cardEl.closest('.tab-view, .card-page, main') || document.scrollingElement;

    const startDrag = () => {
      if (dragging) return;
      dragging = true;
      suppressNextClick = true;
      cardEl.classList.add('reordering');
      container.classList.add('is-reordering');
      if (navigator.vibrate) {
        try { navigator.vibrate(20); } catch (_) {}
      }
    };

    const moveDrag = (clientY) => {
      if (!dragging) {
        const movedY = Math.abs(clientY - startY);
        const scrolled = scrollParent ? Math.abs(scrollParent.scrollTop - startScrollTop) : 0;
        if (movedY > 10 || scrolled > 6) {
          clearTimeout(holdTimer);
          holdTimer = null;
        }
        return;
      }
      const siblings = Array.from(container.querySelectorAll('.toss-card-box'));
      for (const sib of siblings) {
        if (sib === cardEl) continue;
        const rect = sib.getBoundingClientRect();
        const mid = rect.top + rect.height / 2;
        if (clientY < mid && (cardEl.compareDocumentPosition(sib) & Node.DOCUMENT_POSITION_PRECEDING)) {
          container.insertBefore(cardEl, sib);
          break;
        } else if (clientY > mid && (cardEl.compareDocumentPosition(sib) & Node.DOCUMENT_POSITION_FOLLOWING)) {
          container.insertBefore(cardEl, sib.nextSibling);
          break;
        }
      }
    };

    const endDrag = () => {
      clearTimeout(holdTimer);
      holdTimer = null;
      if (!dragging) return;
      dragging = false;
      cardEl.classList.remove('reordering');
      container.classList.remove('is-reordering');
      const newOrder = Array.from(container.querySelectorAll('.toss-card-box')).map((el) => el.dataset.cardId);
      saveMyCardOrder(newOrder);
      showToast('카드 순서', '카드 순서가 저장되었습니다.');
      setTimeout(() => { suppressNextClick = false; }, 160);
    };

    const isInteractiveTarget = (target) =>
      Boolean(target.closest('.toss-card-link-btn') || target.closest('.perk-stepper'));

    // Touch events (mobile)
    cardEl.addEventListener('touchstart', (e) => {
      if (isInteractiveTarget(e.target) || e.touches.length !== 1) return;
      startY = e.touches[0].clientY;
      startScrollTop = scrollParent ? scrollParent.scrollTop : 0;
      if (e.target.closest('[data-card-drag-handle]')) {
        if (e.cancelable) e.preventDefault();
        startDrag();
      } else {
        holdTimer = setTimeout(startDrag, 280);
      }
    }, { passive: false });
    cardEl.addEventListener('touchmove', (e) => {
      if (e.touches.length !== 1) return;
      if (dragging && e.cancelable) e.preventDefault();
      moveDrag(e.touches[0].clientY);
    }, { passive: false });
    cardEl.addEventListener('touchend', endDrag);
    cardEl.addEventListener('touchcancel', endDrag);

    // Mouse events (desktop)
    cardEl.addEventListener('mousedown', (e) => {
      if (e.button !== 0 || isInteractiveTarget(e.target)) return;
      startY = e.clientY;
      startScrollTop = scrollParent ? scrollParent.scrollTop : 0;
      if (e.target.closest('[data-card-drag-handle]')) {
        e.preventDefault();
        startDrag();
      } else {
        holdTimer = setTimeout(startDrag, 280);
      }
      const onMouseMove = (me) => {
        if (dragging) me.preventDefault();
        moveDrag(me.clientY);
      };
      const onMouseUp = () => {
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
        endDrag();
      };
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
    });
  });
}

function estimateCardSavingHtml(desc, amount) {
  const amt = Number(amount) || 0;
  if (amt <= 0) return '';
  const d = String(desc || '');
  if (d.includes('6만↑') && d.includes('3만원')) {
    return amt >= 60000
      ? `<span class="card-saving-pill">약 30,000원 할인</span>`
      : `<span class="card-saving-pill warn">6만원 미만 제외</span>`;
  }
  if (d.includes('1만원↑') && amt < 10000) {
    return `<span class="card-saving-pill warn">1만원 미만 제외</span>`;
  }
  const pctMatch = d.match(/(\d+(?:\.\d+)?)%/);
  if (pctMatch) {
    const pct = Number(pctMatch[1]);
    const saved = Math.round((amt * pct) / 100);
    const kind = d.includes('할인') ? '할인' : '적립';
    return `<span class="card-saving-pill">약 ${saved.toLocaleString('ko-KR')}원 ${kind}</span>`;
  }
  const mrMatch = d.match(/1,000원당\s*(\d+(?:\.\d+)?)\s*MR/i);
  if (mrMatch) {
    const mr = Math.floor((amt / 1000) * Number(mrMatch[1]));
    return `<span class="card-saving-pill">약 ${mr.toLocaleString('ko-KR')} MR</span>`;
  }
  const mileMatch = d.match(/1,000원당\s*(\d+(?:\.\d+)?)\s*마일/);
  if (mileMatch) {
    const miles = Math.floor((amt / 1000) * Number(mileMatch[1]));
    return `<span class="card-saving-pill">약 ${miles.toLocaleString('ko-KR')}마일</span>`;
  }
  return '';
}

function renderOnlineCardList() {
  const container = $('onlineCardList');
  if (!container) return;
  const q = ($('onlineSiteInput') ? $('onlineSiteInput').value : '').trim().toLowerCase();
  const amt = $('onlineAmountInput') ? Number($('onlineAmountInput').value) || 0 : 0;

  const filtered = ONLINE_SITES_CATALOG.filter((s) => {
    if (activeOnlineCat !== '전체' && s.cat !== activeOnlineCat) return false;
    if (!q) return true;
    return `${s.name} ${s.cat} ${s.kw} ${s.tip}`.toLowerCase().includes(q);
  });

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="online-site-card">
        <div class="online-site-top">
          <span class="online-site-name">'${q}' 일반 온라인 결제</span>
          <span class="online-site-cat">일반 추천</span>
        </div>
        <div class="card-rec-item">
          <span class="card-rec-badge"><span class="card-rec-rank" style="background:#059669;">1</span>하나 MG+ S</span>
          <span class="card-rec-desc">간편결제 10% 할인 (1만원↑)${estimateCardSavingHtml('간편결제 10% 할인 (1만원↑)', amt)}</span>
        </div>
        <div class="card-rec-item">
          <span class="card-rec-badge"><span class="card-rec-rank" style="background:#0369a1;">2</span>삼성 더원 스카이패스</span>
          <span class="card-rec-desc">무실적 1,000원당 1마일${estimateCardSavingHtml('무실적 1,000원당 1마일', amt)}</span>
        </div>
      </div>
    `;
    return;
  }

  container.innerHTML = filtered
    .map((s) => {
      const c1 = USER_OWNED_CARDS[s.p1[0]];
      const c2 = s.p2 ? USER_OWNED_CARDS[s.p2[0]] : null;
      return `
        <article class="online-site-card">
          <div class="online-site-top">
            <span class="online-site-name">${s.name}</span>
            <span class="online-site-cat">${s.cat}</span>
          </div>
          <div class="card-rec-item">
            <span class="card-rec-badge">
              <span class="card-rec-rank" style="background:${c1.color};">1</span>${c1.name}
            </span>
            <span class="card-rec-desc">${s.p1[1]}${estimateCardSavingHtml(s.p1[1], amt)}</span>
          </div>
          ${
            c2
              ? `<div class="card-rec-item">
                  <span class="card-rec-badge">
                    <span class="card-rec-rank" style="background:${c2.color};">2</span>${c2.name}
                  </span>
                  <span class="card-rec-desc">${s.p2[1]}${estimateCardSavingHtml(s.p2[1], amt)}</span>
                </div>`
              : ''
          }
        </article>
      `;
    })
    .join('');
}

function buildPayDotsHtml(isSuwonPay, isOnnuri, chakRegion) {
  let html = '';
  if (isSuwonPay === true) html += '<span class="pay-dot suwon" title="수원페이">수</span>';
  if (isOnnuri === true) html += '<span class="pay-dot onnuri" title="온누리상품권">온</span>';
  if (chakRegion) html += `<span class="pay-dot chak" title="CHAK ${chakRegion.name}">착</span>`;
  return html;
}

function openDestPayPopup(fp) {
  if (!fp || fp.type !== 'dest' || mapProvider !== 'kakao' || !kakaoMap) return;
  if (kakaoActivePopup) kakaoActivePopup.setMap(null);

  const isOnnuri = checkOnnuriMerchant(fp.name, fp.address, fp);
  const isSuwon = String(fp.address || '').includes('수원');
  const isSuwonPay = isSuwon ? checkSuwonPayMerchant(fp.name, fp.address, fp) : false;
  const chakRegion = !isSuwon ? getChakRegionInfo(fp.address) : null;
  const dotsHtml = buildPayDotsHtml(isSuwonPay, isOnnuri, chakRegion);

  if (isOnnuri === null) {
    ensureOnnuriLoaded().then((set) => {
      if (set && state.focusPoint && state.focusPoint.name === fp.name) {
        openDestPayPopup(fp);
      }
    });
  }

  const wrap = document.createElement('div');
  wrap.className = 'dest-pill-popup';
  wrap.innerHTML = `
    <strong>${fp.name}</strong>
    ${dotsHtml}
  `;

  kakaoActivePopup = new window.kakao.maps.CustomOverlay({
    position: new window.kakao.maps.LatLng(fp.lat, fp.lng),
    content: wrap,
    xAnchor: 0.5,
    yAnchor: -0.18,
    zIndex: 42,
    clickable: true
  });
  kakaoActivePopup.setMap(kakaoMap);
}

const $ = (id) => document.getElementById(id);

function formatWon(num) {
  return `${Math.round(Number(num) || 0).toLocaleString('ko-KR')}원`;
}

function formatDistance(meters) {
  if (meters === null || meters === undefined) return '';
  if (meters < 1000) return `${meters}m`;
  return `${(meters / 1000).toFixed(1)}km`;
}

function formatDuration(mins) {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}분`;
  if (m === 0) return `${h}시간`;
  return `${h}시간 ${m}분`;
}

function formatTime(iso) {
  const d = iso ? new Date(iso) : new Date();
  return d.toLocaleTimeString('ko-KR', { hour12: false });
}

// Gentle Web Audio notification chime
function playAlertSound() {
  if (!state.alertSound) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [587.33, 880];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.14, ctx.currentTime + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.14 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.14);
      osc.stop(ctx.currentTime + idx * 0.14 + 0.36);
    });
  } catch (_) {}
}

let toastTimer = null;
function showToast(title, message) {
  const banner = $('toastBanner');
  if (banner) banner.classList.add('hidden');
  const pill = $('backExitToast');
  if (!pill) return;
  const text = message || title || '';
  if (!text) return;
  pill.textContent = text;
  pill.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    pill.classList.add('hidden');
  }, 2000);
}

function fireVacancyNotification(lot) {
  const title = `🅿️ 빈자리 발생: ${lot.name}`;
  const body = `현재 잔여 ${lot.availableSpaces}석 / 전체 ${lot.totalSpaces}석 (${lot.district})`;

  showToast(title, body);
  playAlertSound();

  if ('Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(title, { body });
    } catch (_) {}
  }

  state.alertLogs.unshift({
    time: formatTime(),
    lotName: lot.name,
    available: lot.availableSpaces,
    total: lot.totalSpaces
  });
  state.alertLogs = state.alertLogs.slice(0, 20);
  localStorage.setItem('suwon_alert_logs', JSON.stringify(state.alertLogs));
  renderAlertLogs();
}

function saveWatchedState() {
  localStorage.setItem('suwon_watched_ids', JSON.stringify(state.watchedIds));
  localStorage.setItem('suwon_watched_meta', JSON.stringify(state.watchedMeta));
  localStorage.setItem('suwon_alert_threshold', String(state.alertThreshold));
  localStorage.setItem('suwon_alert_sound', String(state.alertSound));
  updateSummaryStats();
  renderWatchedList();
}

function toggleWatch(lotId) {
  const idx = state.watchedIds.indexOf(lotId);
  const lot = state.lots.find((l) => l.id === lotId);
  if (idx >= 0) {
    state.watchedIds.splice(idx, 1);
    delete state.watchedMeta[lotId];
    if (lot) showToast('빈자리 알림 해제', `${lot.name} 알림을 해제했습니다.`);
  } else {
    state.watchedIds.push(lotId);
    if (lot) {
      state.watchedMeta[lotId] = { name: lot.name, address: lot.address, totalSpaces: lot.totalSpaces };
      showToast('빈자리 알림 등록', `${lot.name} — ${state.alertThreshold}석 이상 비면 알려드려요!`);
    }
  }
  saveWatchedState();
  renderLotList();
  renderMapMarkers();
}

function switchTab(tabName) {
  document.querySelectorAll('.tab-view').forEach((el) => {
    if (el.id !== 'tab-lots') {
      el.classList.remove('active', 'sub-tab-dragging');
      el.style.transform = '';
    }
  });
  document.querySelectorAll('.nav-item').forEach((el) => el.classList.remove('active'));
  const targetNav = document.querySelector(`.nav-item[data-tab="${tabName}"]`);
  if (targetNav) targetNav.classList.add('active');

  if (tabName === 'lots') {
    lockCardVault(false);
    window.scrollTo(0, 0);
    setTimeout(() => {
      if (mapProvider === 'kakao' && kakaoMap) kakaoMap.relayout();
      else if (map) map.invalidateSize();
    }, 80);
  } else {
    if (tabName !== 'cards') lockCardVault(false);
    const targetView = $(`tab-${tabName}`);
    if (targetView) {
      targetView.scrollTop = 0;
      targetView.style.transform = '';
      targetView.classList.add('active');
    }
  }
  syncBottomDockVisibility();
}

function isPublicParkingItem(item) {
  const name = item.place_name || '';
  const cat = item.category_name || '';
  if (/민영|사설|유료민영|아파트|빌딩|오피스텔|병원전용|고객전용/.test(name)) return false;
  return /공영|노외|노상|시영|구영|환승|시청|구청|행정복지|주민센터|공원|시장|운동장|도서관|문화/.test(name) ||
         cat.includes('공영주차장');
}

function kakaoPlaceToLot(item) {
  const dist = Number(item.distance || 0);
  const addr = item.road_address_name || item.address_name || '대한민국';
  const regionMatch = addr.match(/^(서울|경기|인천|부산|대구|대전|광주|울산|세종|강원|충북|충남|전북|전남|경북|경남|제주)/);
  return {
    id: `KAKAO-${item.id}`,
    name: item.place_name,
    district: regionMatch ? regionMatch[1] : '전국',
    address: addr,
    lat: Number(item.y),
    lng: Number(item.x),
    tier: 'tier2',
    tierInfo: state.tiers.tier2 || { label: '공영', per10Min: 300, dailyMax: 7000 },
    firstHourFree: addr.includes('수원'),
    totalSpaces: 0,
    availableSpaces: -1, // -1: 실시간 빈자리 정보 없음 (요금 정보만 표시)
    disabledSpaces: 0,
    evSpaces: 0,
    hours: '',
    type: '공영',
    phone: item.phone || '',
    placeUrl: item.place_url || '',
    distanceMeters: dist,
    walkMinutes: Math.max(1, Math.round(dist / 67)),
    fromKakao: true
  };
}

function getCurrentMapBounds() {
  if (mapProvider === 'kakao' && kakaoMap) {
    const b = kakaoMap.getBounds();
    const sw = b.getSouthWest();
    const ne = b.getNorthEast();
    const c = kakaoMap.getCenter();
    return {
      kakaoBounds: b,
      swLat: sw.getLat(),
      swLng: sw.getLng(),
      neLat: ne.getLat(),
      neLng: ne.getLng(),
      centerLat: c.getLat(),
      centerLng: c.getLng()
    };
  }
  if (map) {
    const b = map.getBounds();
    const sw = b.getSouthWest();
    const ne = b.getNorthEast();
    const c = map.getCenter();
    return {
      kakaoBounds: null,
      swLat: sw.lat,
      swLng: sw.lng,
      neLat: ne.lat,
      neLng: ne.lng,
      centerLat: c.lat,
      centerLng: c.lng
    };
  }
  return null;
}

function isLotInBounds(lot, bounds) {
  if (!bounds) return true;
  return (
    lot.lat >= bounds.swLat &&
    lot.lat <= bounds.neLat &&
    lot.lng >= bounds.swLng &&
    lot.lng <= bounds.neLng
  );
}

async function searchKakaoInMapBounds(bounds) {
  if (mapProvider !== 'kakao' || !kakaoPlaces || !bounds || !bounds.kakaoBounds) return [];
  const opts = {
    bounds: bounds.kakaoBounds
  };

  const runKeyword = (kw) =>
    new Promise((resolve) => {
      kakaoPlaces.keywordSearch(
        kw,
        (data, status) => {
          if (status === window.kakao.maps.services.Status.OK && Array.isArray(data)) {
            resolve(data);
          } else {
            resolve([]);
          }
        },
        opts
      );
    });

  const runCategoryPK6 = () =>
    new Promise((resolve) => {
      kakaoPlaces.categorySearch(
        'PK6',
        (data, status) => {
          if (status === window.kakao.maps.services.Status.OK && Array.isArray(data)) {
            resolve(data.filter(isPublicParkingItem));
          } else {
            resolve([]);
          }
        },
        opts
      );
    });

  const [kwPublic, kwOffstreet, catPublic] = await Promise.all([
    runKeyword('공영주차장'),
    runKeyword('노외주차장'),
    runCategoryPK6()
  ]);

  const byId = new Map();
  for (const item of [...kwPublic, ...kwOffstreet, ...catPublic]) {
    if (!item || !item.id) continue;
    const isPark = item.category_group_code === 'PK6' || (item.place_name || '').includes('주차');
    if (!isPark) continue;
    if (!byId.has(item.id)) {
      const lot = kakaoPlaceToLot(item);
      if (!lot.distanceMeters && bounds) {
        const R = 6371000;
        const toRad = (d) => (d * Math.PI) / 180;
        const dLat = toRad(lot.lat - bounds.centerLat);
        const dLng = toRad(lot.lng - bounds.centerLng);
        const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(bounds.centerLat)) * Math.cos(toRad(lot.lat)) * Math.sin(dLng / 2) ** 2;
        lot.distanceMeters = Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
        lot.walkMinutes = Math.max(1, Math.round(lot.distanceMeters / 67));
      }
      byId.set(item.id, lot);
    }
  }

  const rawLots = Array.from(byId.values())
    .filter((l) => !/(입구|출구|진입로|충전소|정산소)$/.test((l.name || '').trim()))
    .sort((a, b) => (a.name || '').length - (b.name || '').length);

  const normBaseLotName = (s) =>
    String(s || '')
      .replace(/공영주차장|노외주차장|노상주차장|주차장|입구|출구|제?\d+주차장|\s+/g, '')
      .toLowerCase();

  // Deduplicate multi-POI Kakao entries for the same parking lot (e.g. 3 overlapping pins at 우만2동 공영주차장)
  const deduped = [];
  for (const lot of rawLots) {
    const base = normBaseLotName(lot.name);
    const isDup = deduped.some((kept) => {
      const dLat = Math.abs(kept.lat - lot.lat);
      const dLng = Math.abs(kept.lng - lot.lng);
      if (dLat < 0.00045 && dLng < 0.00045) return true; // within ~45m same lot
      const kBase = normBaseLotName(kept.name);
      if (base && kBase && base === kBase && dLat < 0.0012 && dLng < 0.0012) return true; // same lot name within ~120m
      return false;
    });
    if (!isDup) deduped.push(lot);
  }

  return deduped.sort((a, b) => (a.distanceMeters ?? 999999) - (b.distanceMeters ?? 999999));
}

function mergeKakaoLots(serverLots, kakaoLots) {
  const merged = serverLots.slice();
  for (const kl of kakaoLots) {
    // Avoid duplicating a lot already present in serverLots (within ~90m or similar name)
    const dup = merged.find((sl) => {
      const sameName = sl.name.replace(/\s+/g, '').includes(kl.name.replace(/\s+/g, '')) ||
                       kl.name.replace(/\s+/g, '').includes(sl.name.replace(/\s+/g, ''));
      const closeCoords = Math.abs(sl.lat - kl.lat) < 0.0008 && Math.abs(sl.lng - kl.lng) < 0.0008;
      return sameName || closeCoords;
    });
    if (!dup) {
      merged.push(kl);
    }
  }
  if (state.focusPoint) {
    merged.sort((a, b) => (a.distanceMeters ?? 999999) - (b.distanceMeters ?? 999999));
  }
  return merged;
}

function openCalculatorForLot(lotId) {
  state.calcLotId = lotId;
  const lot =
    state.lots.find((l) => l.id === lotId) ||
    (window.STATIC_PARKING_ENGINE
      ? window.STATIC_PARKING_ENGINE.getParking({ radiusKm: 0 }).lots.find((l) => l.id === lotId)
      : null);
  if (lot) {
    state.calcLot = lot;
    const sel = $('calcLotSelect');
    if (sel) {
      if (!Array.from(sel.options).some((o) => o.value === lot.id)) {
        const opt = document.createElement('option');
        opt.value = lot.id;
        opt.textContent = lot.name;
        sel.appendChild(opt);
      }
      sel.value = lot.id;
    }
  }
  switchTab('calc');
  runFeeCalculation();
}

// Expose popup button handlers globally
window.openCalcFromMap = (lotId) => openCalculatorForLot(lotId);
window.toggleWatchFromMap = (lotId) => toggleWatch(lotId);

// --- Map Initialization (Kakao Map if key provided, else Google Korean Tiles on Leaflet) ---
function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = resolve;
    s.onerror = () => reject(new Error('스크립트 로드 실패'));
    document.head.appendChild(s);
  });
}

function loadLastMapCenter() {
  try {
    const raw = JSON.parse(localStorage.getItem('parkle_last_center') || 'null');
    if (raw && Number.isFinite(raw.lat) && Number.isFinite(raw.lng) && raw.lat > 32 && raw.lat < 39.5 && raw.lng > 124 && raw.lng < 132) {
      return { lat: raw.lat, lng: raw.lng };
    }
  } catch (_) {}
  return { lat: 37.2725, lng: 127.0185 };
}

function saveLastMapCenter(lat, lng) {
  try {
    if (Number.isFinite(lat) && Number.isFinite(lng) && lat > 32 && lat < 39.5 && lng > 124 && lng < 132) {
      localStorage.setItem('parkle_last_center', JSON.stringify({ lat, lng, ts: Date.now() }));
    }
  } catch (_) {}
}

async function initMapWithConfig(kakaoJsKey) {
  const container = $('parkingMap');
  const badge = $('mapProviderBadge');
  const initCenter = loadLastMapCenter();

  if (kakaoJsKey) {
    try {
      await loadScript(`https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(kakaoJsKey)}&libraries=services&autoload=false`);
      await new Promise((resolve) => window.kakao.maps.load(resolve));
      mapProvider = 'kakao';
      container.innerHTML = '';
      kakaoMap = new window.kakao.maps.Map(container, {
        center: new window.kakao.maps.LatLng(initCenter.lat, initCenter.lng),
        level: 6
      });
      kakaoPlaces = new window.kakao.maps.services.Places();
      let parkingMoveTimer = null;
      const scheduleParkingRefresh = () => {
        if (!state.parkingEnabled) return;
        clearTimeout(parkingMoveTimer);
        parkingMoveTimer = setTimeout(() => {
          if (state.parkingEnabled) fetchParkingData(false);
        }, 250);
      };
      window.kakao.maps.event.addListener(kakaoMap, 'dragend', () => {
        if ($('destInput').value.trim().length > 0) {
          setSearchHereVisible(true, true);
        }
        if (cctvEnabled) renderCctvMarkers();
        scheduleParkingRefresh();
      });
      window.kakao.maps.event.addListener(kakaoMap, 'zoom_changed', () => {
        if ($('destInput').value.trim().length > 0) {
          setSearchHereVisible(true, true);
        }
        if (cctvEnabled) renderCctvMarkers();
        scheduleParkingRefresh();
      });
      window.kakao.maps.event.addListener(kakaoMap, 'click', (mouseEvent) => {
        if (Date.now() - lastOverlayClickAt < 450) return;
        // When search/pay pins are displayed on map, do not trigger background map tap behind them!
        if (kakaoPayShopOverlays.length > 0) return;
        if (kakaoMap.getLevel() <= 4) {
          handleKakaoMapTap(mouseEvent.latLng);
        } else {
          if (kakaoActivePopup) { kakaoActivePopup.setMap(null); kakaoActivePopup = null; }
          if (kakaoCctvCircle) { kakaoCctvCircle.setMap(null); kakaoCctvCircle = null; }
        }
      });
      badge.textContent = '카카오맵';
      if ($('kakaoModeBadge')) {
        $('kakaoModeBadge').textContent = '연결됨';
        $('kakaoModeBadge').className = 'badge badge-green';
      }
      return;
    } catch (err) {
      showToast('카카오맵 로드 실패', '키 또는 Web 도메인(http://localhost:3000) 등록을 확인하세요. 구글맵(한글)으로 표시합니다.');
    }
  }

  // Default: Google Maps Korean street tiles via Leaflet (zero API key needed)
  if (typeof L === 'undefined') return;
  mapProvider = 'google_leaflet';
  badge.textContent = '구글맵(한글) · 카카오맵 전환 ▸';
  map = L.map('parkingMap', {
    center: [initCenter.lat, initCenter.lng],
    zoom: 13,
    zoomControl: false
  });

  L.tileLayer('https://mt{s}.google.com/vt/lyrs=m&hl=ko&x={x}&y={y}&z={z}', {
    subdomains: ['0', '1', '2', '3'],
    attribution: '&copy; Google',
    maxZoom: 20
  }).addTo(map);

  lotMarkersLayer = L.layerGroup().addTo(map);
  focusLayer = L.layerGroup().addTo(map);
  leafletCctvLayer = L.layerGroup().addTo(map);
  let leafletParkTimer = null;
  map.on('dragend zoomend', () => {
    if ($('destInput').value.trim().length > 0) {
      setSearchHereVisible(true, true);
    }
    if (cctvEnabled) renderCctvMarkers();
    if (state.parkingEnabled) {
      clearTimeout(leafletParkTimer);
      leafletParkTimer = setTimeout(() => {
        if (state.parkingEnabled) fetchParkingData(false);
      }, 250);
    }
  });
}

function getFilteredLots() {
  let filtered = state.lots.slice();
  if (state.district !== '전체') {
    filtered = filtered.filter((l) => l.district === state.district || (l.address || '').includes(state.district));
  }
  if (state.onlyAvailable) {
    filtered = filtered.filter((l) => l.availableSpaces > 0 || l.availableSpaces === -1);
  }
  if (state.onlyFirstHourFree) {
    filtered = filtered.filter((l) => l.firstHourFree);
  }
  if (state.onlyEv) {
    filtered = filtered.filter((l) => l.evSpaces > 0);
  }
  return filtered;
}

function getStatusColor(avail, total) {
  if (avail === -1) return 'green';
  if (avail <= 0) return 'red';
  const ratio = avail / Math.max(1, total);
  return ratio >= 0.15 ? 'green' : 'amber';
}

// --- Nationwide Parking Enforcement CCTV Layer (10,766 official data.go.kr cameras) ---
async function ensureCctvDataLoaded() {
  if (cctvData) return cctvData;
  const res = await fetch('/cctv-data.json');
  if (!res.ok) throw new Error('CCTV 데이터 로드 실패');
  cctvData = await res.json();
  return cctvData;
}

function clearCctvMarkers() {
  kakaoCctvOverlays.forEach((o) => o.setMap(null));
  kakaoCctvOverlays = [];
  if (kakaoCctvCircle) {
    kakaoCctvCircle.setMap(null);
    kakaoCctvCircle = null;
  }
  if (leafletCctvLayer) leafletCctvLayer.clearLayers();
}

function getCctvEnforcementSchedule(label, org) {
  const txt = `${label || ''} ${org || ''}`;
  const now = new Date();
  const day = now.getDay(); // 0=Sun, 6=Sat
  const isWeekend = day === 0 || day === 6;
  const mins = now.getHours() * 60 + now.getMinutes();

  if (/어린이|스쿨존|초교|초등학교|유치원/.test(txt)) {
    const isActive = !isWeekend && mins >= 8 * 60 && mins < 20 * 60;
    return {
      status: isActive ? 'active' : 'grace',
      statusLabel: isActive ? '단속중' : '상시 주의',
      weekday: '평일 08:00~20:00',
      weekend: '주말·공휴일 상시 주의',
      lunch: '점심유예 제외 (어린이보호구역)'
    };
  }
  if (txt.includes('수원')) {
    let status = 'ended';
    let statusLabel = '단속종료';
    if (!isWeekend) {
      if (mins >= 11 * 60 && mins < 14 * 60 + 30) {
        status = 'grace';
        statusLabel = '점심유예중';
      } else if (mins >= 7 * 60 && mins < 21 * 60) {
        status = 'active';
        statusLabel = '단속중';
      }
    } else if (mins >= 9 * 60 && mins < 18 * 60) {
      status = 'active';
      statusLabel = '단속중';
    }
    return {
      status,
      statusLabel,
      weekday: '평일 07:00~21:00',
      weekend: '주말·공휴일 09:00~18:00',
      lunch: '점심유예 11:00~14:30 (금지구역 제외)'
    };
  }

  let status = 'ended';
  let statusLabel = '단속종료';
  if (!isWeekend) {
    if (mins >= 11 * 60 + 30 && mins < 14 * 60) {
      status = 'grace';
      statusLabel = '점심유예중';
    } else if (mins >= 7 * 60 && mins < 21 * 60) {
      status = 'active';
      statusLabel = '단속중';
    }
  } else if (mins >= 9 * 60 && mins < 18 * 60) {
    status = 'active';
    statusLabel = '단속중';
  }
  return {
    status,
    statusLabel,
    weekday: '평일 07:00~21:00',
    weekend: '주말·공휴일 09:00~18:00',
    lunch: '점심유예 11:30~14:00 (구역별 상이)'
  };
}

function openKakaoCctvPopup(lat, lng, label, org) {
  if (!kakaoMap) return;
  if (kakaoActivePopup) kakaoActivePopup.setMap(null);
  if (kakaoCctvCircle) kakaoCctvCircle.setMap(null);

  const pos = new window.kakao.maps.LatLng(lat, lng);
  kakaoCctvCircle = new window.kakao.maps.Circle({
    center: pos,
    radius: 50,
    strokeWeight: 1.5,
    strokeColor: '#dc2626',
    strokeOpacity: 0.85,
    fillColor: '#ef4444',
    fillOpacity: 0.18
  });
  kakaoCctvCircle.setMap(kakaoMap);

  let xAnchor = 0.5;
  let yAnchor = 1.22;
  try {
    const mapEl = $('parkingMap');
    const proj = kakaoMap.getProjection();
    if (mapEl && proj) {
      const pt = proj.containerPointFromCoords(pos);
      const w = mapEl.clientWidth || 360;
      if (pt.x < 115) xAnchor = 0.12;
      else if (pt.x > w - 115) xAnchor = 0.88;
      if (pt.y < 140) yAnchor = -0.22;
    }
  } catch (_) {}

  const sched = getCctvEnforcementSchedule(label, org);
  const wrap = document.createElement('div');
  wrap.style.background = '#fff';
  wrap.style.borderRadius = '12px';
  wrap.style.padding = '10px 12px';
  wrap.style.maxWidth = '245px';
  wrap.style.boxShadow = '0 8px 24px rgba(15,23,42,0.25)';
  wrap.style.border = '1.5px solid #fecaca';
  wrap.innerHTML = `
    <div class="map-popup">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
        <div style="display:flex;align-items:center;gap:6px;">
          <strong style="color:#dc2626;">🚨 단속 CCTV</strong>
          <span class="cctv-status-badge ${sched.status}">${sched.statusLabel}</span>
        </div>
        <span data-close-pop style="cursor:pointer;color:#94a3b8;font-size:13px;">✕</span>
      </div>
      <div class="pop-meta" style="margin-bottom:0;line-height:1.45;">
        <b>${label}</b><br/>
        • ${sched.weekday}<br/>
        • ${sched.weekend}<br/>
        • ${sched.lunch}
      </div>
    </div>
  `;
  wrap.querySelector('[data-close-pop]').addEventListener('click', () => {
    if (kakaoActivePopup) kakaoActivePopup.setMap(null);
    if (kakaoCctvCircle) kakaoCctvCircle.setMap(null);
  });

  kakaoActivePopup = new window.kakao.maps.CustomOverlay({
    position: pos,
    content: wrap,
    xAnchor,
    yAnchor,
    zIndex: 45,
    clickable: true
  });
  kakaoActivePopup.setMap(kakaoMap);
}

function updateMapLegend() {
  const el = $('mapLegendPill');
  if (!el) return;
  const parts = [];
  if (state.parkingEnabled) parts.push('🟢 P 공영주차장');
  if (cctvEnabled) parts.push('🔴 C 단속중 · ⚪ C 단속종료');
  if (parts.length === 0) {
    el.classList.add('hidden');
  } else {
    el.innerHTML = parts.join('<span style="color:#cbd5e1;">|</span>');
    el.classList.remove('hidden');
  }
}

function renderCctvMarkers() {
  clearCctvMarkers();
  updateMapLegend();
  if (!cctvEnabled || !cctvData) return;

  const bounds = getCurrentMapBounds();
  if (!bounds) return;

  // Zoom-aware density & spatial de-cluttering so CCTV markers never pile into a dense blob
  const zoomLvl = mapProvider === 'kakao' && kakaoMap ? kakaoMap.getLevel() : 4;
  const maxCctv = zoomLvl >= 7 ? 20 : zoomLvl === 6 ? 30 : zoomLvl === 5 ? 48 : 80;
  const minDistDeg = zoomLvl >= 6 ? 0.0022 : zoomLvl === 5 ? 0.0012 : 0.00035;

  const visible = [];
  for (let i = 0; i < cctvData.length; i++) {
    const item = cctvData[i];
    const lat = item[0];
    const lng = item[1];
    if (lat >= bounds.swLat && lat <= bounds.neLat && lng >= bounds.swLng && lng <= bounds.neLng) {
      let tooClose = false;
      for (let j = 0; j < visible.length; j++) {
        if (Math.abs(visible[j][0] - lat) < minDistDeg && Math.abs(visible[j][1] - lng) < minDistDeg) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;
      visible.push(item);
      if (visible.length >= maxCctv) break;
    }
  }

  if (mapProvider === 'kakao' && kakaoMap) {
    for (const [lat, lng, label, org] of visible) {
      const sched = getCctvEnforcementSchedule(label, org);
      const el = document.createElement('div');
      el.className = `cctv-marker${sched.status === 'ended' ? ' ended' : ''}`;
      el.title = `단속 CCTV (${sched.statusLabel}): ${label}`;
      el.textContent = 'C';
      const ov = new window.kakao.maps.CustomOverlay({
        position: new window.kakao.maps.LatLng(lat, lng),
        content: el,
        yAnchor: 0.5,
        zIndex: 14,
        clickable: true
      });
      ov.setMap(kakaoMap);
      kakaoCctvOverlays.push(ov);
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        lastOverlayClickAt = Date.now();
        openKakaoCctvPopup(lat, lng, label, org);
      });
    }
    return;
  }

  if (map && leafletCctvLayer) {
    for (const [lat, lng, label, org] of visible) {
      const icon = L.divIcon({
        className: '',
        html: '<div class="cctv-marker">C</div>',
        iconSize: [24, 24],
        iconAnchor: [12, 12]
      });
      const sched = getCctvEnforcementSchedule(label, org);
      L.marker([lat, lng], { icon })
        .bindPopup(`<b style="color:#dc2626;">🚨 주정차 단속 CCTV</b><br/><b>${label}</b><br/>• ${sched.weekday}<br/>• ${sched.weekend}<br/>• ${sched.lunch}`)
        .addTo(leafletCctvLayer);
    }
  }
}

async function toggleCctvLayer() {
  const btn = $('toggleCctvBtn');
  cctvEnabled = !cctvEnabled;
  if (btn) btn.classList.toggle('active', cctvEnabled);

  if (!cctvEnabled) {
    clearCctvMarkers();
    showToast('CCTV', '단속 CCTV 표시를 껐습니다.');
    return;
  }

  try {
    await ensureCctvDataLoaded();
    renderCctvMarkers();
    showToast('CCTV', `현재 화면 단속 CCTV ${kakaoCctvOverlays.length}대 표시`);
  } catch (_) {
    cctvEnabled = false;
    if (btn) btn.classList.remove('active');
    showToast('CCTV 로드 실패', '단속 CCTV 데이터를 불러오지 못했습니다.');
  }
}

function renderMapMarkers() {
  const filtered = state.parkingEnabled ? getFilteredLots() : [];

  if (mapProvider === 'kakao' && kakaoMap) {
    kakaoOverlays.forEach((ov) => ov.setMap(null));
    kakaoOverlays = [];
    updateMapLegend();

    const zoomLvl = kakaoMap.getLevel();
    const minSepDeg = zoomLvl >= 7 ? 0.0022 : zoomLvl === 6 ? 0.0012 : zoomLvl === 5 ? 0.0006 : 0.00018;
    const placed = [];

    for (const lot of filtered) {
      let lat = lot.lat;
      let lng = lot.lng;
      // Nudge slightly if two parking markers would overlap at current zoom level
      for (const p of placed) {
        if (Math.abs(p.lat - lat) < minSepDeg && Math.abs(p.lng - lng) < minSepDeg) {
          lat += minSepDeg * 0.55;
          lng += minSepDeg * 0.55;
        }
      }
      placed.push({ lat, lng });

      const hasLiveCount = lot.availableSpaces >= 0 && lot.totalSpaces > 0;
      const color = hasLiveCount ? getStatusColor(lot.availableSpaces, lot.totalSpaces) : 'green';
      const label = !hasLiveCount ? 'P' : lot.availableSpaces > 0 ? String(lot.availableSpaces) : '만차';
      const el = document.createElement('div');
      el.className = `park-marker ${color}`;
      el.style.width = '34px';
      el.style.height = '34px';
      el.style.cursor = 'pointer';
      el.textContent = label;

      const pos = new window.kakao.maps.LatLng(lat, lng);
      const overlay = new window.kakao.maps.CustomOverlay({
        position: pos,
        content: el,
        yAnchor: 0.5,
        zIndex: 28,
        clickable: true
      });
      overlay.setMap(kakaoMap);
      kakaoOverlays.push(overlay);

      el.addEventListener('click', (e) => {
        e.stopPropagation();
        lastOverlayClickAt = Date.now();
        openKakaoLotPopup(lot);
      });
    }
    return;
  }

  if (!map || !lotMarkersLayer) return;
  lotMarkersLayer.clearLayers();
  Object.keys(markerByLotId).forEach((k) => delete markerByLotId[k]);

  for (const lot of filtered) {
    const color = getStatusColor(lot.availableSpaces, lot.totalSpaces);
    const label = lot.availableSpaces > 0 ? String(lot.availableSpaces) : '만차';
    const icon = L.divIcon({
      className: '',
      html: `<div class="park-marker ${color}" style="width:32px;height:32px;">${label}</div>`,
      iconSize: [32, 32],
      iconAnchor: [16, 16]
    });

    const tier = lot.tierInfo || { label: '1급지', per10Min: 500 };
    const distLine =
      lot.distanceMeters !== null && lot.distanceMeters !== undefined
        ? ` · ${formatDistance(lot.distanceMeters)} (도보 ${lot.walkMinutes}분)`
        : '';
    const isWatched = state.watchedIds.includes(lot.id);

    const popupHtml = `
      <div class="map-popup">
        <strong>${lot.name}</strong>
        <div class="pop-meta">
          ${lot.availableSpaces > 0 ? `잔여 <b>${lot.availableSpaces}석</b> / ${lot.totalSpaces}면` : '<b style="color:#dc2626">만차</b>'}<br/>
          ${tier.label} (10분 ${tier.per10Min}원)${distLine}
        </div>
        <div class="pop-btns">
          <button onclick="window.openCalcFromMap('${lot.id}')">요금·할인</button>
          <button class="secondary" onclick="window.toggleWatchFromMap('${lot.id}')">${isWatched ? '알림 중' : '빈자리 알림'}</button>
        </div>
      </div>
    `;

    const marker = L.marker([lot.lat, lot.lng], { icon }).bindPopup(popupHtml);
    marker.addTo(lotMarkersLayer);
    markerByLotId[lot.id] = marker;
  }
}

function getLotWelfareRule(lot) {
  const addr = lot ? `${lot.address || ''} ${lot.name || ''}` : '';
  if (window.STATIC_PARKING_ENGINE && window.STATIC_PARKING_ENGINE.getRegionWelfareRule) {
    return window.STATIC_PARKING_ENGINE.getRegionWelfareRule(addr);
  }
  return { region: '수원시', freeMinutes: 120, discountRate: 0.5, label: '2시간 무료 + 이후 50% 할인' };
}

function getLotFreeOpenInfo(lot) {
  const name = String((lot && lot.name) || '');
  const now = new Date();
  const day = now.getDay();
  const h = now.getHours();
  const isWeekend = day === 0 || day === 6;

  if (/시청|구청|행정복지센터|주민센터|동사무소|도서관|복지관|보건소/.test(name)) {
    const freeNow = isWeekend || h >= 19 || h < 8;
    return {
      text: '야간(19~08시) · 주말·공휴일 무료개방',
      freeNow
    };
  }
  if (/노상/.test(name)) {
    const freeNow = day === 0 || h >= 19 || h < 9;
    return {
      text: '야간(19~09시) · 일요일·공휴일 무료',
      freeNow
    };
  }
  const freeNow = h >= 21 || h < 8;
  return {
    text: '야간(21~08시) 무료개방 (24시 유료 구역 제외)',
    freeNow
  };
}

function openKakaoLotPopup(lot) {
  if (!kakaoMap) return;
  if (kakaoActivePopup) kakaoActivePopup.setMap(null);

  const tier = lot.tierInfo || { label: '2급지', per10Min: 300, dailyMax: 7000 };
  const welfareRule = getLotWelfareRule(lot);
  const pos = new window.kakao.maps.LatLng(lot.lat, lot.lng);

  // Prevent popup from clipping off left/right/top edges of the map
  let xAnchor = 0.5;
  let yAnchor = 1.22;
  try {
    const mapEl = $('parkingMap');
    const proj = kakaoMap.getProjection();
    if (mapEl && proj) {
      const pt = proj.containerPointFromCoords(pos);
      const w = mapEl.clientWidth || 360;
      const marginX = 115;
      if (pt.x < marginX) xAnchor = 0.12;
      else if (pt.x > w - marginX) xAnchor = 0.88;
      if (pt.y < 155) yAnchor = -0.22;

      // Also gently pan toward center if very close to any edge
      if (pt.x < 70 || pt.x > w - 70 || pt.y < 110) {
        kakaoMap.panTo(pos);
        xAnchor = 0.5;
        yAnchor = 1.22;
      }
    }
  } catch (_) {}

  const wrap = document.createElement('div');
  wrap.style.background = '#fff';
  wrap.style.borderRadius = '12px';
  wrap.style.padding = '10px 12px';
  wrap.style.maxWidth = '230px';
  wrap.style.boxShadow = '0 8px 24px rgba(15,23,42,0.25)';
  wrap.style.border = '1px solid #e2e8f0';
  const kakaoUrl = lot.placeUrl || `https://map.kakao.com/link/to/${encodeURIComponent(lot.name)},${lot.lat},${lot.lng}`;
  const freeInfo = getLotFreeOpenInfo(lot);
  const favNow = isFavorite(lot.id);
  const availLine =
    lot.availableSpaces > 0
      ? `잔여 <b style="color:#16a34a;">${lot.availableSpaces}석</b> / ${lot.totalSpaces}면<br/>`
      : lot.availableSpaces === 0
      ? `<b style="color:#dc2626;">만차</b> / ${lot.totalSpaces}면<br/>`
      : '';
  wrap.innerHTML = `
    <div class="map-popup">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
        <strong onclick="window.openCalcFromMap('${lot.id}')" style="cursor:pointer;color:#1d4ed8;text-decoration:underline;">${lot.name}</strong>
        <span data-close-pop style="cursor:pointer;color:#94a3b8;font-size:13px;">✕</span>
      </div>
      <div class="pop-meta">
        ${availLine}
        <b>일반</b>: 10분 ${tier.per10Min}원 · 일 최대 ${formatWon(tier.dailyMax)}<br/>
        <b>할인 (${welfareRule.region})</b>: ${welfareRule.label}<br/>
        <span style="color:#0f766e;"><b>무료개방</b>: ${freeInfo.text}${freeInfo.freeNow ? ' · <b style="color:#16a34a;">현재 무료</b>' : ''}</span>
      </div>
      <div class="pop-btns">
        <button type="button" data-pop-fav class="secondary" style="flex:0 0 auto;padding:5px 9px;">${favNow ? '⭐' : '☆'}</button>
        <a href="${kakaoUrl}" target="_blank" rel="noopener" style="flex:1;text-align:center;text-decoration:none;border-radius:6px;padding:5px 6px;font-size:11.5px;font-weight:700;background:#2563eb;color:#fff;">길찾기</a>
      </div>
    </div>
  `;
  wrap.querySelector('[data-pop-fav]').addEventListener('click', (e) => {
    e.stopPropagation();
    toggleFavorite({ ...lot, type: 'lot' });
    openKakaoLotPopup(lot);
  });
  wrap.querySelector('[data-close-pop]').addEventListener('click', () => {
    if (kakaoActivePopup) kakaoActivePopup.setMap(null);
  });

  kakaoActivePopup = new window.kakao.maps.CustomOverlay({
    position: pos,
    content: wrap,
    xAnchor,
    yAnchor,
    zIndex: 40,
    clickable: true
  });
  kakaoActivePopup.setMap(kakaoMap);
}

// KakaoMap-style category-aware teardrop SVG pin
function buildCategoryPinHtml(categoryCode, categoryName) {
  const cat = `${categoryCode || ''} ${categoryName || ''}`;
  let fill = '#2563EB'; // default royal blue
  let glyph = '<circle cx="19" cy="18" r="5" fill="#ffffff"/>';

  if (cat.includes('FD6') || /음식점|식당|한식|중식|일식|양식|치킨|분식|고기|회|국수|베이커리|제과/.test(cat)) {
    fill = '#F97316'; // coral-orange (restaurant)
    glyph = '<path d="M15.2 11.5v5.2c0 1.1.8 1.9 1.8 2v5.8h1.6v-5.8c1-.1 1.8-.9 1.8-2v-5.2h-1.3v4.2h-.9v-4.2h-1.2v4.2h-.5v-4.2h-1.3zm7.4 0c-1.1.2-1.9 1.4-1.9 3.4v2.6h1.3v7h1.6v-13h-1z" fill="#ffffff"/>';
  } else if (cat.includes('CE7') || /카페|커피|디저트|찻집/.test(cat)) {
    fill = '#92400E'; // coffee brown (cafe)
    glyph = '<path d="M13 14h9.5a2.5 2.5 0 0 1 0 5H21v1a3.5 3.5 0 0 1-3.5 3.5h-2A3.5 3.5 0 0 1 12 20v-6h1zm8 3.5h1.3a1 1 0 0 0 0-2H21v2z" fill="#ffffff"/>';
  } else if (cat.includes('CS2') || cat.includes('MT1') || /편의점|마트|시장|상점|쇼핑|백화점|아울렛|슈퍼/.test(cat)) {
    fill = '#0D9488'; // teal (shop/store)
    glyph = '<path d="M14.5 15h9l.9 8.5a1.5 1.5 0 0 1-1.5 1.5h-7.8a1.5 1.5 0 0 1-1.5-1.5L14.5 15zm2.2 0v-1.2a2.3 2.3 0 0 1 4.6 0V15h-1.4v-1.2a.9.9 0 0 0-1.8 0V15h-1.4z" fill="#ffffff"/>';
  } else if (cat.includes('HP8') || cat.includes('PM9') || /병원|의원|약국|치과|한의원/.test(cat)) {
    fill = '#E11D48'; // rose red (medical)
    glyph = '<path d="M17.5 12.5h3v4h4v3h-4v4h-3v-4h-4v-3h4v-4z" fill="#ffffff"/>';
  } else if (cat.includes('SW8') || /지하철|역|터미널/.test(cat)) {
    fill = '#4F46E5'; // indigo (transit)
    glyph = '<rect x="13.5" y="12.5" width="11" height="10" rx="2.5" fill="#ffffff"/><circle cx="16.5" cy="19.5" r="1.1" fill="#4F46E5"/><circle cx="21.5" cy="19.5" r="1.1" fill="#4F46E5"/>';
  }

  return `
    <div class="dest-pin-marker">
      <svg width="20" height="24" viewBox="0 0 38 46" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M19 2C9.611 2 2 9.611 2 19C2 30.8 19 44 19 44C19 44 36 30.8 36 19C36 9.611 28.389 2 19 2Z" fill="${fill}" stroke="#FFFFFF" stroke-width="2.6"/>
        ${glyph}
      </svg>
    </div>
  `;
}

function renderFocusOnMap() {
  const focusBar = $('activeFocusBar');
  const radiusSelect = $('radiusSelect');
  const gpsBtn = $('myLocationBtn');

  if (mapProvider === 'kakao' && kakaoMap) {
    kakaoFocusOverlays.forEach((o) => o.setMap(null));
    kakaoFocusOverlays = [];
    if (kakaoRadiusCircle) {
      kakaoRadiusCircle.setMap(null);
      kakaoRadiusCircle = null;
    }
    const gpsBtn = $('myLocationBtn');
    const mapGpsBtn = $('mapMyLocationBtn');
    if (!state.focusPoint) {
      focusBar.classList.add('hidden');
      radiusSelect.classList.add('hidden');
      gpsBtn.classList.remove('active');
      if (mapGpsBtn) mapGpsBtn.classList.remove('active');
      return;
    }
    const fp = state.focusPoint;
    focusBar.classList.remove('hidden');
    radiusSelect.classList.remove('hidden');
    gpsBtn.classList.toggle('active', fp.type === 'gps');
    if (mapGpsBtn) mapGpsBtn.classList.toggle('active', fp.type === 'gps');

    const radiusText =
      state.radiusKm <= 0
        ? '전체 거리'
        : state.radiusKm < 1
        ? `반경 ${Math.round(state.radiusKm * 1000)}m`
        : `반경 ${state.radiusKm}km`;
    $('activeFocusText').textContent =
      fp.type === 'gps'
        ? `📍 내 위치 기준 (${radiusText})`
        : fp.type === 'map'
        ? `🗺️ 현 지도 중심 (${radiusText})`
        : `📌 목적지: ${fp.name} (${radiusText})`;

    const pos = new window.kakao.maps.LatLng(fp.lat, fp.lng);
    const pinHtml =
      fp.type === 'gps'
        ? '<div class="user-pin-marker"></div>'
        : buildCategoryPinHtml(fp.categoryCode, fp.category);
    const pinOverlay = new window.kakao.maps.CustomOverlay({
      position: pos,
      content: pinHtml,
      yAnchor: fp.type === 'gps' ? 0.5 : 1.0,
      clickable: true
    });
    pinOverlay.setMap(kakaoMap);
    kakaoFocusOverlays.push(pinOverlay);

    if (!fp.keepViewport) {
      kakaoMap.setLevel(4);
      kakaoMap.setCenter(pos);
      // Offset center downward by ~42% of bottom sheet height so the pin lands dead-center in the visible map area!
      const sheetEl = $('lotBottomSheet');
      const offsetY = sheetEl ? Math.round(sheetEl.getBoundingClientRect().height * 0.42) : 140;
      if (offsetY > 40) {
        setTimeout(() => {
          if (kakaoMap) kakaoMap.panBy(0, offsetY);
        }, 40);
      }
    }
    return;
  }

  if (!map || !focusLayer) return;
  focusLayer.clearLayers();

  if (!state.focusPoint) {
    focusBar.classList.add('hidden');
    radiusSelect.classList.add('hidden');
    gpsBtn.classList.remove('active');
    return;
  }

  const fp = state.focusPoint;
  focusBar.classList.remove('hidden');
  radiusSelect.classList.remove('hidden');
  gpsBtn.classList.toggle('active', fp.type === 'gps');

  const radiusText =
    state.radiusKm <= 0
      ? '전체 거리'
      : state.radiusKm < 1
      ? `반경 ${Math.round(state.radiusKm * 1000)}m`
      : `반경 ${state.radiusKm}km`;
  $('activeFocusText').textContent =
    fp.type === 'gps'
      ? `📍 내 위치 기준 (${radiusText})`
      : fp.type === 'map'
      ? `🗺️ 현 지도 중심 (${radiusText})`
      : `📌 목적지: ${fp.name} (${radiusText})`;

  const pinIcon =
    fp.type === 'gps'
      ? L.divIcon({
          className: '',
          html: '<div class="user-pin-marker"></div>',
          iconSize: [18, 18],
          iconAnchor: [9, 9]
        })
      : L.divIcon({
          className: '',
          html: buildCategoryPinHtml(fp.categoryCode, fp.category),
          iconSize: [20, 24],
          iconAnchor: [10, 23]
        });

  L.marker([fp.lat, fp.lng], { icon: pinIcon, zIndexOffset: 500 })
    .bindPopup(`<b>${fp.type === 'gps' ? '현재 내 위치' : fp.name}</b><br/>${fp.address || ''}`)
    .addTo(focusLayer);

  if (!fp.keepViewport) {
    map.setView([fp.lat, fp.lng], 14, { animate: true });
  }
}

function clearPayShopMarkers() {
  kakaoPayShopOverlays.forEach((o) => o.setMap(null));
  kakaoPayShopOverlays = [];
}

async function searchPayShopsInViewport() {
  clearPayShopMarkers();
  if (!state.payFilter || mapProvider !== 'kakao' || !kakaoPlaces || !kakaoMap) return;

  await Promise.all([ensureOnnuriLoaded(), ensureSuwonPayLoaded()]);
  const bounds = getCurrentMapBounds();
  if (!bounds || !bounds.kakaoBounds) return;

  const opts = { bounds: bounds.kakaoBounds };
  const codes = ['FD6', 'CE7', 'CS2', 'MT1', 'HP8', 'PM9'];
  const queries = codes.map(
    (code) =>
      new Promise((resolve) => {
        kakaoPlaces.categorySearch(
          code,
          (data, status) => {
            if (status === window.kakao.maps.services.Status.OK && Array.isArray(data)) {
              resolve(data);
            } else {
              resolve([]);
            }
          },
          opts
        );
      })
  );

  const rawList = (await Promise.all(queries)).flat();
  const byId = new Map();
  for (const item of rawList) {
    if (!item || !item.id || byId.has(item.id)) continue;
    const addr = item.road_address_name || item.address_name || '';
    const isSuwonPay = checkSuwonPayMerchant(item.place_name, addr, {
      lotAddress: item.address_name || '',
      category: item.category_name || '',
      categoryCode: item.category_group_code || '',
      lat: Number(item.y),
      lng: Number(item.x)
    }) === true;
    const isOnnuri = checkOnnuriMerchant(item.place_name, addr, {
      lotAddress: item.address_name || '',
      category: item.category_name || '',
      lat: Number(item.y),
      lng: Number(item.x)
    }) === true;

    if (state.payFilter === 'suwonpay' && !isSuwonPay) continue;
    if (state.payFilter === 'onnuri' && !isOnnuri) continue;

    byId.set(item.id, {
      id: item.id,
      name: item.place_name,
      category: item.category_name || '',
      categoryCode: item.category_group_code || '',
      phone: item.phone || '',
      placeUrl: item.place_url || '',
      address: addr,
      lotAddress: item.address_name || '',
      lat: Number(item.y),
      lng: Number(item.x),
      isSuwonPay,
      isOnnuri
    });
  }

  const shops = Array.from(byId.values());
  state.payShops = shops;
  state.listMode = 'pay_shops';

  for (const shop of shops) {
    const el = document.createElement('div');
    const cls = shop.isSuwonPay && shop.isOnnuri ? 'both' : shop.isSuwonPay ? 'suwon' : 'onnuri';
    el.className = `pay-shop-pin ${cls}`;
    el.textContent = shop.name.length > 8 ? `${shop.name.slice(0, 8)}…` : shop.name;

    const ov = new window.kakao.maps.CustomOverlay({
      position: new window.kakao.maps.LatLng(shop.lat, shop.lng),
      content: el,
      yAnchor: 0.5,
      zIndex: 18,
      clickable: true
    });
    ov.setMap(kakaoMap);
    kakaoPayShopOverlays.push(ov);

    el.addEventListener('click', (e) => {
      e.stopPropagation();
      lastOverlayClickAt = Date.now();
      state.placeResults = [shop];
      state.lastSearchQuery = shop.name;
      state.listMode = 'places';
      setFocusPoint({
        type: 'dest',
        name: shop.name,
        address: shop.address,
        lotAddress: shop.lotAddress,
        category: shop.category,
        categoryCode: shop.categoryCode,
        phone: shop.phone,
        placeUrl: shop.placeUrl,
        lat: shop.lat,
        lng: shop.lng,
        keepViewport: true
      });
      renderLotList();
      setBottomSheetSnap('half');
    });
  }

  renderLotList();
  setBottomSheetSnap('half');
}

function togglePayFilter(mode) {
  const next = state.payFilter === mode ? null : mode;
  state.payFilter = next;
  if ($('filterSuwonPayBtn')) $('filterSuwonPayBtn').classList.toggle('active', state.payFilter === 'suwonpay');
  if ($('filterOnnuriBtn')) $('filterOnnuriBtn').classList.toggle('active', state.payFilter === 'onnuri');

  if (!state.payFilter) {
    clearPayShopMarkers();
    state.payShops = [];
    state.listMode = 'parking';
    setSearchHereVisible(false);
    renderLotList();
    return;
  }

  setSearchHereVisible(false);
  if (mapProvider !== 'kakao' || !kakaoPlaces) {
    showToast('안내', '카카오맵 연결 후 가맹점 필터를 사용할 수 있습니다.');
    return;
  }
  searchPayShopsInViewport();
}

function setSearchHereVisible(visible, emphasize = false) {
  const sBtn = $('searchHereBtn');
  const spBtn = $('filterSuwonPayBtn');
  const onBtn = $('filterOnnuriBtn');
  if (!sBtn) return;
  if (visible) {
    sBtn.classList.remove('hidden');
    sBtn.classList.toggle('moved', emphasize);
    if (spBtn) spBtn.classList.add('hidden');
    if (onBtn) onBtn.classList.add('hidden');
  } else {
    sBtn.classList.add('hidden');
    sBtn.classList.remove('moved');
    if (spBtn) spBtn.classList.remove('hidden');
    if (onBtn) onBtn.classList.remove('hidden');
  }
}

function toggleParkingLayer() {
  state.parkingEnabled = !state.parkingEnabled;
  const btn = $('toggleParkingBtn');
  if (btn) btn.classList.toggle('active', state.parkingEnabled);
  if (state.parkingEnabled) {
    state.listMode = 'parking';
    fetchParkingData(false);
    setBottomSheetSnap('half');
  } else {
    renderMapMarkers();
    if (state.listMode === 'parking') renderLotList();
  }
}

function searchInCurrentMap() {
  let lat = 37.2725;
  let lng = 127.0185;
  if (mapProvider === 'kakao' && kakaoMap) {
    const c = kakaoMap.getCenter();
    lat = c.getLat();
    lng = c.getLng();
  } else if (map) {
    const c = map.getCenter();
    lat = c.lat;
    lng = c.lng;
  }
  setSearchHereVisible(false);
  if (state.payFilter) {
    searchPayShopsInViewport();
    return;
  }
  const kw = $('destInput').value.trim();
  if (kw) {
    searchKeywordInCurrentViewport(kw);
    return;
  }
  state.listMode = 'parking';
  setFocusPoint({
    type: 'map',
    name: '현 지도 중심',
    address: `위도 ${lat.toFixed(4)}, 경도 ${lng.toFixed(4)}`,
    lat,
    lng,
    keepViewport: true
  });
}

function setFocusPoint(point) {
  state.focusPoint = point;
  state.district = '전체';
  $('districtChips').querySelectorAll('.chip').forEach((c) => {
    c.classList.toggle('active', c.dataset.district === '전체');
  });
  $('destSuggestions').classList.add('hidden');
  renderFocusOnMap();
  fetchParkingData(false);

  // If user searched a restaurant/shop, load official Onnuri + SuwonPay DBs and show popup!
  if (point && point.type === 'dest') {
    Promise.all([ensureOnnuriLoaded(), ensureSuwonPayLoaded()]).then(() => {
      if (state.focusPoint === point) openDestPayPopup(point);
    });
  }
}

// Tap anywhere on Kakao Map to inspect the nearest shop/restaurant/cafe/store at that spot!
let tapLookupSeq = 0;
async function handleKakaoMapTap(latLng) {
  if (!kakaoPlaces || !latLng) return;
  const seq = ++tapLookupSeq;
  const opts = {
    location: latLng,
    radius: 15,
    sort: window.kakao.maps.services.SortBy.DISTANCE
  };

  // Query key POI categories in parallel around the tapped point
  const codes = ['FD6', 'CE7', 'CS2', 'MT1', 'HP8', 'PM9'];
  const queries = codes.map(
    (code) =>
      new Promise((resolve) => {
        kakaoPlaces.categorySearch(
          code,
          (data, status) => {
            if (status === window.kakao.maps.services.Status.OK && Array.isArray(data) && data.length > 0) {
              resolve(data[0]);
            } else {
              resolve(null);
            }
          },
          opts
        );
      })
  );

  const hits = (await Promise.all(queries)).filter(Boolean);
  if (seq !== tapLookupSeq) return; // stale tap

  if (hits.length === 0) {
    // Tapped empty map area -> close any open popup cleanly
    if (kakaoActivePopup) {
      kakaoActivePopup.setMap(null);
      kakaoActivePopup = null;
    }
    return;
  }

  // Pick the closest tapped shop
  hits.sort((a, b) => Number(a.distance || 999) - Number(b.distance || 999));
  const top = hits[0];
  const picked = {
    id: top.id,
    name: top.place_name,
    category: top.category_name || '',
    categoryCode: top.category_group_code || '',
    phone: top.phone || '',
    placeUrl: top.place_url || '',
    address: top.road_address_name || top.address_name || '',
    lotAddress: top.address_name || '',
    lat: Number(top.y),
    lng: Number(top.x)
  };

  await Promise.all([ensureOnnuriLoaded(), ensureSuwonPayLoaded()]);
  if (seq !== tapLookupSeq) return;

  state.placeResults = [picked];
  state.listMode = 'places';
  setFocusPoint({
    type: 'dest',
    name: picked.name,
    address: picked.address,
    lotAddress: picked.lotAddress,
    category: picked.category,
    categoryCode: picked.categoryCode,
    phone: picked.phone,
    placeUrl: picked.placeUrl,
    lat: picked.lat,
    lng: picked.lng,
    keepViewport: true
  });
  renderLotList();
  setBottomSheetSnap('half');
}

function clearFocusPoint() {
  state.focusPoint = null;
  $('destInput').value = '';
  renderFocusOnMap();
  if (mapProvider === 'kakao' && kakaoMap) {
    kakaoMap.setCenter(new window.kakao.maps.LatLng(37.2725, 127.0185));
    kakaoMap.setLevel(6);
  } else if (map) {
    map.setView([37.2725, 127.0185], 13, { animate: true });
  }
  fetchParkingData(false);
}

async function showMultiSearchPinsOnMap(results, queryLabel) {
  clearPayShopMarkers();
  if (kakaoActivePopup) { kakaoActivePopup.setMap(null); kakaoActivePopup = null; }
  kakaoFocusOverlays.forEach((o) => o.setMap(null));
  kakaoFocusOverlays = [];

  await Promise.all([ensureOnnuriLoaded(), ensureSuwonPayLoaded()]);
  state.lastSearchQuery = queryLabel;
  state.placeResults = [];
  state.listMode = 'parking';

  const bounds = mapProvider === 'kakao' && kakaoMap ? new window.kakao.maps.LatLngBounds() : null;

  for (const item of results) {
    const isSuwon = String(item.address || '').includes('수원');
    const isSuwonPay = isSuwon ? checkSuwonPayMerchant(item.name, item.address, item) === true : false;
    const isOnnuri = checkOnnuriMerchant(item.name, item.address, item) === true;
    const chakRegion = !isSuwon ? getChakRegionInfo(item.address) : null;
    const dotsHtml = buildPayDotsHtml(isSuwonPay, isOnnuri, chakRegion);

    if (mapProvider === 'kakao' && kakaoMap) {
      const pos = new window.kakao.maps.LatLng(item.lat, item.lng);
      bounds.extend(pos);

      const el = document.createElement('div');
      el.style.display = 'flex';
      el.style.flexDirection = 'column';
      el.style.alignItems = 'center';
      el.style.cursor = 'pointer';
      el.style.pointerEvents = 'auto';
      el.innerHTML = `
        ${buildCategoryPinHtml(item.categoryCode, item.category)}
        <div class="dest-pill-popup" style="margin-top:-4px;">
          <strong>${item.name}</strong>${dotsHtml}
        </div>
      `;

      const ov = new window.kakao.maps.CustomOverlay({
        position: pos,
        content: el,
        xAnchor: 0.5,
        yAnchor: 0.72,
        zIndex: 30,
        clickable: true
      });
      ov.setMap(kakaoMap);
      kakaoPayShopOverlays.push(ov);

      const onPinPick = (e) => {
        e.stopPropagation();
        lastOverlayClickAt = Date.now();
        kakaoPayShopOverlays.forEach((o) => {
          if (o && typeof o.setZIndex === 'function') o.setZIndex(30);
        });
        ov.setZIndex(60);
        state.placeResults = [item];
        state.listMode = 'places';
        renderLotList();
        setBottomSheetSnap('half');
      };
      el.addEventListener('mousedown', (e) => { e.stopPropagation(); lastOverlayClickAt = Date.now(); });
      el.addEventListener('touchstart', (e) => { e.stopPropagation(); lastOverlayClickAt = Date.now(); }, { passive: true });
      el.addEventListener('click', onPinPick);
    }
  }

  $('listTitleText').textContent = `'${queryLabel}' 검색 결과`;
  $('listCountText').textContent = `${results.length}곳`;
  setBottomSheetSnap('collapsed');
  setSearchHereVisible(true, false);

  if (results.length > 0 && kakaoMap) {
    // Always focus on the nearest top result instead of zooming out to a nationwide map
    const nearest = results[0];
    kakaoMap.setLevel(4);
    kakaoMap.setCenter(new window.kakao.maps.LatLng(nearest.lat, nearest.lng));
    if (kakaoPayShopOverlays[0] && typeof kakaoPayShopOverlays[0].setZIndex === 'function') {
      kakaoPayShopOverlays[0].setZIndex(60);
    }
  }
}

async function searchKeywordInCurrentViewport(q) {
  if (mapProvider !== 'kakao' || !kakaoPlaces || !kakaoMap) return;
  const b = getCurrentMapBounds();
  if (!b || !b.kakaoBounds) return;
  const data = await new Promise((resolve) => {
    kakaoPlaces.keywordSearch(
      q,
      (res, status) => {
        if (status === window.kakao.maps.services.Status.OK && Array.isArray(res)) resolve(res);
        else resolve([]);
      },
      { bounds: b.kakaoBounds }
    );
  });
  const mapped = data.slice(0, 15).map((item) => ({
    id: item.id,
    name: item.place_name,
    category: item.category_name || '',
    categoryCode: item.category_group_code || '',
    phone: item.phone || '',
    placeUrl: item.place_url || '',
    address: item.road_address_name || item.address_name || '',
    lotAddress: item.address_name || '',
    lat: Number(item.y),
    lng: Number(item.x)
  }));
  await showMultiSearchPinsOnMap(mapped, q);
}

// Destination search: uses Kakao Places API when Kakao Map is active, otherwise backend /api/geocode + local fallback
async function searchDestination(queryText, autoPickFirst = false) {
  const q = String(queryText || '').trim();
  const box = $('destSuggestions');
  const mySeq = ++searchSeq;
  if (autoPickFirst) {
    clearTimeout(suggestDebounce);
    closeFullscreenSearch();
    if (q) saveRecentSearch(q);
  }
  if (!q) {
    box.classList.add('hidden');
    return;
  }

  let results = [];

  // 1. Kakao Places keyword search (연관 검색 + 거리순 검색 병합 후 현재 지도 중심에서 가까운 순 정렬!)
  if (mapProvider === 'kakao' && kakaoPlaces) {
    const center = kakaoMap ? kakaoMap.getCenter() : null;
    const cLat = center ? center.getLat() : 37.2725;
    const cLng = center ? center.getLng() : 127.0185;

    const runKw = (opts) =>
      new Promise((resolve) => {
        kakaoPlaces.keywordSearch(
          q,
          (data, status) => {
            if (status === window.kakao.maps.services.Status.OK && Array.isArray(data)) {
              resolve(data);
            } else {
              resolve([]);
            }
          },
          opts
        );
      });

    const [accHits, distHits] = await Promise.all([
      center ? runKw({ location: center, sort: window.kakao.maps.services.SortBy.ACCURACY }) : runKw({}),
      center ? runKw({ location: center, sort: window.kakao.maps.services.SortBy.DISTANCE }) : Promise.resolve([])
    ]);

    const qLower = q.toLowerCase().trim();
    const calcMatchTier = (placeName, catCode) => {
      const n = String(placeName || '').toLowerCase().trim();
      if (n === qLower) return 0;
      // Exact brand/keyword + space or parenthesis (e.g. "이마트 수원점" vs "이마트24 인계아울렛점")
      if (n.startsWith(`${qLower} `) || n.startsWith(`${qLower}(`)) return 1;
      if (n.includes(` ${qLower} `) || n.endsWith(` ${qLower}`)) return 2;
      if (n.startsWith(qLower)) return catCode === 'CS2' ? 4 : 3;
      return 5;
    };

    const byId = new Map();
    const ingest = (list, isAcc) => {
      list.forEach((item, idx) => {
        if (!item || !item.id) return;
        const existing = byId.get(item.id);
        if (existing) {
          if (isAcc && idx < existing.accRank) existing.accRank = idx;
          return;
        }
        const lat = Number(item.y);
        const lng = Number(item.x);
        const R = 6371000;
        const toRad = (d) => (d * Math.PI) / 180;
        const dLat = toRad(lat - cLat);
        const dLng = toRad(lng - cLng);
        const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(cLat)) * Math.cos(toRad(lat)) * Math.sin(dLng / 2) ** 2;
        const distM = Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));

        byId.set(item.id, {
          id: item.id,
          name: item.place_name,
          category: item.category_name || '',
          categoryCode: item.category_group_code || '',
          phone: item.phone || '',
          placeUrl: item.place_url || '',
          address: item.road_address_name || item.address_name || '',
          lotAddress: item.address_name || '',
          distanceMeters: distM,
          matchTier: calcMatchTier(item.place_name, item.category_group_code || ''),
          accRank: isAcc ? idx : 99,
          lat,
          lng
        });
      });
    };

    ingest(accHits, true);
    ingest(distHits, false);

    results = Array.from(byId.values())
      .sort((a, b) => {
        // Group exact name & exact-keyword+branch matches (tier 0~2) together and sort strictly by nearest distance!
        const aExact = a.matchTier <= 2 ? 0 : 1;
        const bExact = b.matchTier <= 2 ? 0 : 1;
        if (aExact !== bExact) return aExact - bExact;
        if (aExact === 0) {
          return (a.distanceMeters ?? 99999999) - (b.distanceMeters ?? 99999999);
        }
        // For partial matches, strongly favor nearest distance
        const aScore = (a.distanceMeters ?? 99999999) + a.accRank * 120;
        const bScore = (b.distanceMeters ?? 99999999) + b.accRank * 120;
        return aScore - bScore;
      })
      .slice(0, 12);
  }

  // 2. Backend /api/geocode (Suwon 50+ landmarks + Nominatim)
  if (mySeq !== searchSeq) return; // ignore stale async autocomplete responses after submit!

  if (results.length === 0) {
    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`);
      if (res.ok) {
        const data = await res.json();
        results = data.results || [];
      }
    } catch (_) {}
  }

  // 3. Client-side fallback against loaded parking lots
  if (results.length === 0 && state.lots.length > 0) {
    const norm = q.toLowerCase().replace(/\s+/g, '');
    results = state.lots
      .filter((l) => `${l.name}${l.address}${l.district}`.toLowerCase().replace(/\s+/g, '').includes(norm))
      .slice(0, 5)
      .map((l) => ({ name: l.name, address: l.address, lat: l.lat, lng: l.lng }));
  }

  if (mySeq !== searchSeq) return; // ignore stale async autocomplete responses after submit!

  if (results.length === 0) {
    const needKakaoMsg =
      mapProvider !== 'kakao'
        ? `<button type="button" class="dest-item" id="goKakaoSetupBtn">
             <strong>🔑 '${q}' 같은 식당·상호 검색은 카카오맵 키가 필요해요</strong>
             <span>여기를 눌러 무료 카카오 JavaScript 키를 연결하면 모든 상호가 검색됩니다 →</span>
           </button>`
        : '<div class="dest-item"><strong>검색 결과가 없습니다</strong><span>수원 내 상호명, 역명, 주소로 다시 검색해 보세요.</span></div>';
    box.innerHTML = needKakaoMsg;
    box.classList.remove('hidden');
    const setupBtn = $('goKakaoSetupBtn');
    if (setupBtn) {
      setupBtn.addEventListener('click', () => {
        box.classList.add('hidden');
        switchTab('api');
        setTimeout(() => $('kakaoKeyInput').focus(), 150);
      });
    }
    return;
  }

  if (autoPickFirst) {
    box.classList.add('hidden');
    // Always focus the nearest result on the map (never zoom out nationwide); show only nearby pins within 5km
    const top = results[0];
    const nearby = results.filter(
      (r) => calcMetersFast(top.lat, top.lng, r.lat, r.lng) <= 5000
    );
    if (nearby.length > 1) {
      await showMultiSearchPinsOnMap(nearby, q);
      return;
    }
    clearPayShopMarkers();
    state.placeResults = [top];
    state.lastSearchQuery = top.name;
    state.listMode = 'places';
    $('destInput').value = top.name;
    setSearchHereVisible(true, false);
    await Promise.all([ensureOnnuriLoaded(), ensureSuwonPayLoaded()]);
    setFocusPoint({
      type: 'dest',
      name: top.name,
      address: top.address,
      lotAddress: top.lotAddress || '',
      category: top.category || '',
      categoryCode: top.categoryCode || '',
      phone: top.phone || '',
      placeUrl: top.placeUrl || '',
      lat: top.lat,
      lng: top.lng
    });
    renderLotList();
    setBottomSheetSnap('half');
    return;
  }

  box.innerHTML = results
    .map(
      (r, i) => `
      <button type="button" class="dest-item" data-idx="${i}">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <strong>${r.name}</strong>
          ${r.distanceMeters !== null && r.distanceMeters !== undefined ? `<span style="color:#2563eb;font-weight:700;font-size:11.5px;white-space:nowrap;">${formatDistance(r.distanceMeters)}</span>` : ''}
        </div>
        <span>${r.address}${r.category ? ` · ${r.category.split('>').pop().trim()}` : ''}</span>
      </button>
    `
    )
    .join('');
  box.classList.remove('hidden');

  box.querySelectorAll('.dest-item[data-idx]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const picked = results[Number(btn.dataset.idx)];
      saveRecentSearch(picked.name);
      state.placeResults = [picked];
      state.lastSearchQuery = picked.name;
      state.listMode = 'places';
      $('destInput').value = picked.name;
      if ($('clearSearchBtn')) $('clearSearchBtn').classList.remove('hidden');
      closeFullscreenSearch();
      setSearchHereVisible(true, false);
      await Promise.all([ensureOnnuriLoaded(), ensureSuwonPayLoaded()]);
      setFocusPoint({
        type: 'dest',
        name: picked.name,
        address: picked.address,
        lotAddress: picked.lotAddress || '',
        category: picked.category || '',
        categoryCode: picked.categoryCode || '',
        phone: picked.phone || '',
        placeUrl: picked.placeUrl || '',
        lat: picked.lat,
        lng: picked.lng
      });
      renderLotList();
      setBottomSheetSnap('half');
    });
  });
}

// My Location (Real GPS on mobile + calibrated fallback on desktop IP-location)
function getSavedMyLocation() {
  try {
    const raw = localStorage.getItem('saved_my_location');
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null;
  }
}

function saveCurrentAsMyLocation() {
  let lat, lng, name;
  if (state.focusPoint) {
    lat = state.focusPoint.lat;
    lng = state.focusPoint.lng;
    name = state.focusPoint.name || '저장된 내 위치';
  } else if (mapProvider === 'kakao' && kakaoMap) {
    const c = kakaoMap.getCenter();
    lat = c.getLat();
    lng = c.getLng();
    name = '저장된 내 위치';
  } else if (map) {
    const c = map.getCenter();
    lat = c.lat;
    lng = c.lng;
    name = '저장된 내 위치';
  } else {
    return;
  }
  localStorage.setItem('saved_my_location', JSON.stringify({ lat, lng, name }));
  setFocusPoint({
    type: 'gps',
    name: '내 위치 (보정됨)',
    address: name,
    lat,
    lng
  });
  showToast('내 위치 보정 완료', '이제 PC에서 내 위치 버튼을 누르면 이 위치로 바로 이동합니다!');
}

let lastKnownGpsPos = null;

function applyGpsPosition(lat, lng, accM, savedLoc, keepViewport = false) {
  $('destInput').value = '';
  if (accM > 300 && savedLoc) {
    saveLastMapCenter(savedLoc.lat, savedLoc.lng);
    setFocusPoint({
      type: 'gps',
      name: '내 위치 (보정됨)',
      address: savedLoc.name,
      lat: savedLoc.lat,
      lng: savedLoc.lng,
      keepViewport
    });
    return;
  }
  saveLastMapCenter(lat, lng);
  setFocusPoint({
    type: 'gps',
    name: '내 위치',
    address: `정확도 약 ${accM}m`,
    lat,
    lng,
    keepViewport
  });
}

function autoLocateOnStartup() {
  if (!('geolocation' in navigator)) return;
  let movedOnce = false;
  let bestAcc = Infinity;

  const onPos = (pos) => {
    const lat = pos.coords.latitude;
    const lng = pos.coords.longitude;
    const accM = Math.round(pos.coords.accuracy || 0);
    lastKnownGpsPos = { lat, lng, accM, ts: Date.now() };
    saveLastMapCenter(lat, lng);

    // Don't interrupt if user already started a search or opened a place
    if (($('destInput') && $('destInput').value.trim().length > 0) || (state.placeResults && state.placeResults.length > 0)) {
      return;
    }

    if (!movedOnce || accM < bestAcc - 20) {
      bestAcc = accM;
      const keepViewport = movedOnce;
      movedOnce = true;
      setFocusPoint({
        type: 'gps',
        name: '내 위치',
        address: `정확도 약 ${accM}m`,
        lat,
        lng,
        keepViewport
      });
    }
  };

  // Fast Wi-Fi/Cell/cached position for immediate jump to user location on launch
  navigator.geolocation.getCurrentPosition(
    onPos,
    () => {},
    { enableHighAccuracy: false, timeout: 4000, maximumAge: 120000 }
  );

  // Silent high-accuracy GPS refinement in background
  navigator.geolocation.getCurrentPosition(
    onPos,
    () => {},
    { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 }
  );
}

function locateUser() {
  const savedLoc = getSavedMyLocation();

  if (!('geolocation' in navigator)) {
    if (savedLoc) {
      setFocusPoint({ type: 'gps', name: '내 위치 (보정됨)', address: savedLoc.name, lat: savedLoc.lat, lng: savedLoc.lng });
      showToast('내 위치', '저장된 위치로 이동했습니다.');
    } else {
      showToast('위치 미지원', '이 브라우저는 위치 인식을 지원하지 않습니다.');
    }
    return;
  }

  showToast('내 위치', '내 위치로 이동 중...');

  let movedOnce = false;
  let bestAcc = Infinity;

  // 1. Instant jump if we have a recent fix (< 2 min)
  if (lastKnownGpsPos && Date.now() - lastKnownGpsPos.ts < 120000) {
    movedOnce = true;
    bestAcc = lastKnownGpsPos.accM;
    applyGpsPosition(lastKnownGpsPos.lat, lastKnownGpsPos.lng, lastKnownGpsPos.accM, savedLoc, false);
  }

  const onPos = (pos) => {
    const lat = pos.coords.latitude;
    const lng = pos.coords.longitude;
    const accM = Math.round(pos.coords.accuracy || 0);
    lastKnownGpsPos = { lat, lng, accM, ts: Date.now() };
    if (!movedOnce || accM < bestAcc - 20) {
      bestAcc = accM;
      const isRefine = movedOnce;
      movedOnce = true;
      applyGpsPosition(lat, lng, accM, savedLoc, isRefine);
    }
  };

  // 2. Fast Wi-Fi/Cell/cached position (~50-200ms) for immediate response
  navigator.geolocation.getCurrentPosition(
    onPos,
    () => {
      if (!movedOnce && savedLoc) {
        movedOnce = true;
        setFocusPoint({ type: 'gps', name: '내 위치 (보정됨)', address: savedLoc.name, lat: savedLoc.lat, lng: savedLoc.lng });
      }
    },
    { enableHighAccuracy: false, timeout: 2500, maximumAge: 60000 }
  );

  // 3. Silent high-accuracy GPS refinement in background
  navigator.geolocation.getCurrentPosition(
    onPos,
    () => {},
    { enableHighAccuracy: true, timeout: 6000, maximumAge: 15000 }
  );
}

function updateSummaryStats() {
  const availLots = state.lots.filter((l) => l.availableSpaces > 0 || l.availableSpaces === -1).length;
  const fullLots = state.lots.filter((l) => l.availableSpaces === 0).length;
  $('statAvailable').textContent = `${availLots}곳`;
  $('statFull').textContent = `${fullLots}곳`;
  $('statWatched').textContent = `${state.watchedIds.length}곳`;

  const navBadge = $('navAlertBadge');
  if (navBadge) {
    if (state.watchedIds.length > 0) {
      navBadge.textContent = String(state.watchedIds.length);
      navBadge.classList.remove('hidden');
    } else {
      navBadge.classList.add('hidden');
    }
  }
}

function getStatusClass(avail, total) {
  if (avail === -1) return 'status-green';
  if (avail <= 0) return 'status-red';
  const ratio = avail / Math.max(1, total);
  return ratio >= 0.15 ? 'status-green' : 'status-amber';
}

function buildPlaceValetHtml(p) {
  if (!p || !p.name) return '';
  const normPlace = String(p.name).toLowerCase().replace(/\s+/g, '');
  if (normPlace.length < 2) return '';
  const hits = [];
  for (const c of MY_CARD_BENEFITS) {
    if (!c.valetHotels || c.valetHotels.length === 0) continue;
    const matched = c.valetHotels.find((h) => {
      if (h.includes('(기프트)')) return false;
      const nh = h.toLowerCase().replace(/\s+/g, '');
      if (normPlace.includes(nh) || (normPlace.length >= 4 && nh.includes(normPlace))) return true;
      // Match distinctive brand tokens like 파르나스, 신라호텔, 포시즌스, 페어몬트, 콘래드, 안다즈, 소피텔, 반얀트리
      const tokens = h
        .toLowerCase()
        .split(/\s+/)
        .filter((t) => t.length >= 3 && !['호텔', '서울', '그랜드', '리조트', '인천', '부산', '제주', '강남', '명동', '동대문', '제1터미널', '제2터미널'].includes(t));
      return tokens.some((tk) => normPlace.includes(tk));
    });
    if (matched) {
      const isAirportMatch = /공항/.test(matched);
      const limit = c.id === 'opus' ? '월 3회' : c.id === 'aceBlue' && isAirportMatch ? '월 3회' : '월 5회';
      const shortName =
        c.id === 'opus'
          ? '우리 오퍼스블루'
          : c.id === 'amexGold2'
          ? '현대 아멕스골드2'
          : c.id === 'the1Sky'
          ? '삼성 THE 1'
          : c.id === 'aceBlue'
          ? '신한 에이스 블루라벨'
          : c.name;
      hits.push({ name: shortName, limit });
    }
  }
  if (hits.length === 0) return '';
  return `
    <div class="place-valet-box">
      <div class="place-valet-title"><span class="valet-dot"></span>무료 발렛 가능 카드</div>
      <div class="place-valet-chips">
        ${hits.map((h) => `<span class="place-valet-chip">${h.name} <em>${h.limit}</em></span>`).join('')}
      </div>
    </div>
  `;
}

function renderPlaceSearchResults() {
  const container = $('lotList');
  const items = (state.placeResults || []).slice(0, 1);
  if (items.length === 0) {
    $('listTitleText').textContent = '검색 결과';
    $('listCountText').textContent = '0곳';
    container.innerHTML = '<div class="empty-state">검색된 장소가 없습니다.</div>';
    return;
  }

  const p = items[0];
  const shortCat = p.category ? p.category.split('>').slice(-2).join(' > ').trim() : '장소 정보';
  $('listTitleText').textContent = p.name;
  $('listCountText').textContent = shortCat.split('>').pop().trim();

  const isSuwon = String(p.address || '').includes('수원');
  const isOnnuri = checkOnnuriMerchant(p.name, p.address, p);
  if (isOnnuri === null) {
    ensureOnnuriLoaded().then((set) => {
      if (set && state.listMode === 'places' && state.placeResults && state.placeResults[0] === p) {
        renderPlaceSearchResults();
      }
    });
  }
  const isSuwonPay = isSuwon ? checkSuwonPayMerchant(p.name, p.address, p) : false;
  const chakRegion = !isSuwon ? getChakRegionInfo(p.address) : null;
  const dotsHtml = buildPayDotsHtml(isSuwonPay, isOnnuri, chakRegion);

  const kakaoDetailUrl = p.placeUrl || `https://map.kakao.com/link/map/${encodeURIComponent(p.name)},${p.lat},${p.lng}`;
  const kakaoNavUrl = `https://map.kakao.com/link/to/${encodeURIComponent(p.name)},${p.lat},${p.lng}`;
  const showLotAddr = p.lotAddress && p.lotAddress !== p.address;

  const placeId = p.id || `PLACE-${p.name}-${p.lat}`;
  const placeFav = isFavorite(placeId);
  const valetHtml = buildPlaceValetHtml(p);
  const cardRecHtml = buildCardRecHtml(p, isSuwonPay, isOnnuri);

  container.innerHTML = `
    <article class="lot-card place-detail-card">
      <div class="lot-top" data-focus-place="0" style="cursor:pointer;">
        <div style="flex:1;min-width:0;">
          <div style="display:flex;align-items:center;gap:6px;margin-bottom:6px;">
            <button type="button" class="subpage-back-btn" data-place-back style="padding:4px 10px;font-size:11.5px;">← 목록</button>
          </div>
          <div class="title-with-dots">
            <h3 class="lot-title" style="font-size:19px;letter-spacing:-0.02em;color:#191f28;">${p.name}</h3>
            ${dotsHtml}
          </div>
          <div class="place-card-meta">${p.category || '장소'}</div>
        </div>
        <button type="button" class="fav-star-btn ${placeFav ? 'active' : ''}" data-fav-place="0" title="즐겨찾기">${placeFav ? '⭐' : '☆'}</button>
      </div>

      ${valetHtml}
      ${cardRecHtml}

      <div class="place-detail-rows">
        ${p.address ? `<div class="place-detail-row"><span class="place-row-label">주소</span><span>${p.address}</span></div>` : ''}
        ${showLotAddr ? `<div class="place-detail-row"><span class="place-row-label">지번</span><span style="color:#6b7684;">${p.lotAddress}</span></div>` : ''}
        ${p.phone ? `<div class="place-detail-row"><span class="place-row-label">전화</span><a href="tel:${p.phone}" style="color:#3182f6;font-weight:600;text-decoration:none;">${p.phone}</a></div>` : ''}
      </div>

      <div class="lot-actions three-col place-actions-clean">
        <button type="button" class="lot-btn place-act-sub" data-nearby-parking="0">주변 주차장</button>
        <a class="lot-btn place-act-sub" href="${kakaoDetailUrl}" target="_blank" rel="noopener">상세보기 ↗</a>
        <a class="lot-btn place-act-primary" href="${kakaoNavUrl}" target="_blank" rel="noopener">길찾기</a>
      </div>
    </article>
  `;

  const placeBackBtn = container.querySelector('[data-place-back]');
  if (placeBackBtn) {
    placeBackBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      state.placeResults = [];
      state.listMode = state.payFilter ? 'pay_shops' : 'parking';
      renderLotList();
      if (!state.parkingEnabled && !state.payFilter) setBottomSheetSnap('collapsed');
    });
  }

  const favPlaceBtn = container.querySelector('[data-fav-place="0"]');
  if (favPlaceBtn) {
    favPlaceBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleFavorite({ ...p, id: placeId, type: 'place' });
    });
  }

  container.querySelector('[data-focus-place="0"]').addEventListener('click', () => {
    setFocusPoint({
      type: 'dest',
      name: p.name,
      address: p.address,
      lotAddress: p.lotAddress || '',
      category: p.category || '',
      categoryCode: p.categoryCode || '',
      phone: p.phone || '',
      placeUrl: p.placeUrl || '',
      lat: p.lat,
      lng: p.lng
    });
  });

  container.querySelector('[data-nearby-parking="0"]').addEventListener('click', () => {
    state.parkingEnabled = true;
    if ($('toggleParkingBtn')) $('toggleParkingBtn').classList.add('active');
    state.listMode = 'parking';
    setFocusPoint({
      type: 'dest',
      name: p.name,
      address: p.address,
      category: p.category || '',
      categoryCode: p.categoryCode || '',
      lat: p.lat,
      lng: p.lng
    });
  });
}

function renderPayShopsList() {
  const container = $('lotList');
  const shops = state.payShops || [];
  const titleLabel = state.payFilter === 'suwonpay' ? '수원페이 가맹 상점' : '온누리 가맹 상점';
  $('listTitleText').textContent = titleLabel;
  $('listCountText').textContent = `${shops.length}곳`;

  if (shops.length === 0) {
    container.innerHTML = `<div class="empty-state">현재 지도 화면에 ${titleLabel}이 없습니다.<br/>지도를 확대하거나 옮겨 '현 지도에서 검색'을 눌러보세요.</div>`;
    return;
  }

  container.innerHTML = shops
    .map((p, idx) => {
      const dotsHtml = buildPayDotsHtml(p.isSuwonPay, p.isOnnuri, null);
      const shortCat = p.category ? p.category.split('>').slice(-2).join(' > ').trim() : '';
      const kakaoDetailUrl = p.placeUrl || `https://map.kakao.com/link/map/${encodeURIComponent(p.name)},${p.lat},${p.lng}`;
      const kakaoNavUrl = `https://map.kakao.com/link/to/${encodeURIComponent(p.name)},${p.lat},${p.lng}`;

      return `
        <article class="lot-card">
          <div class="lot-top" data-pay-shop="${idx}" style="cursor:pointer;">
            <div>
              <div class="title-with-dots">
                <h3 class="lot-title">${p.name}</h3>
                ${dotsHtml}
              </div>
              ${shortCat ? `<div class="place-card-meta">${shortCat}</div>` : ''}
            </div>
          </div>
          <div class="lot-actions three-col" style="margin-top:8px;">
            <button type="button" class="lot-btn calc-btn" data-pay-nearby="${idx}">🅿️ 주변 주차장</button>
            <a class="lot-btn" href="${kakaoDetailUrl}" target="_blank" rel="noopener">카카오 상세 ↗</a>
            <a class="lot-btn" href="${kakaoNavUrl}" target="_blank" rel="noopener">길찾기</a>
          </div>
        </article>
      `;
    })
    .join('');

  container.querySelectorAll('[data-pay-shop]').forEach((el) => {
    el.addEventListener('click', () => {
      const p = shops[Number(el.dataset.payShop)];
      if (!p) return;
      state.placeResults = [p];
      state.listMode = 'places';
      setFocusPoint({
        type: 'dest',
        name: p.name,
        address: p.address,
        lotAddress: p.lotAddress,
        category: p.category,
        categoryCode: p.categoryCode,
        phone: p.phone,
        placeUrl: p.placeUrl,
        lat: p.lat,
        lng: p.lng
      });
      renderLotList();
    });
  });

  container.querySelectorAll('[data-pay-nearby]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = shops[Number(btn.dataset.payNearby)];
      if (!p) return;
      state.parkingEnabled = true;
      if ($('toggleParkingBtn')) $('toggleParkingBtn').classList.add('active');
      state.listMode = 'parking';
      setFocusPoint({
        type: 'dest',
        name: p.name,
        address: p.address,
        category: p.category,
        categoryCode: p.categoryCode,
        lat: p.lat,
        lng: p.lng
      });
    });
  });
}

function renderLotList() {
  if (state.listMode === 'pay_shops' && state.payFilter) {
    renderPayShopsList();
    return;
  }
  if (state.listMode === 'places' && state.placeResults.length > 0) {
    renderPlaceSearchResults();
    return;
  }

  const container = $('lotList');
  if (!state.parkingEnabled) {
    $('listTitleText').textContent = '공영주차장 꺼짐';
    $('listCountText').textContent = 'OFF';
    container.innerHTML = '<div class="empty-state">우측 <b>P</b> 버튼을 켜면 주변 공영주차장이 표시됩니다.</div>';
    return;
  }

  const filtered = getFilteredLots();

  if (state.focusPoint) {
    const label = state.focusPoint.type === 'gps' ? '내 위치 주변 공영주차장' : `${state.focusPoint.name} 근처 공영주차장`;
    $('listTitleText').textContent = `${label} (거리순)`;
  } else {
    $('listTitleText').textContent =
      state.district === '전체' ? '현 지도 주변 공영주차장' : `${state.district} 공영주차장`;
  }
  $('listCountText').textContent = `${filtered.length}곳`;

  if (filtered.length === 0) {
    container.innerHTML = state.focusPoint
      ? '<div class="empty-state">설정한 반경 내에 조건에 맞는 공영주차장이 없습니다.<br/>반경을 넓히거나 필터를 해제해 보세요.</div>'
      : '<div class="empty-state">조건에 맞는 공영주차장이 없습니다.</div>';
    return;
  }

  const hasLiveFeed = state.meta && state.meta.mode === 'live_api' && filtered.some((l) => l.availableSpaces >= 0);
  const timeTxt = state.meta && state.meta.lastSync ? formatTime(state.meta.lastSync) : formatTime(new Date().toISOString());
  const metaBarHtml = hasLiveFeed
    ? `
    <div class="parking-meta-bar">
      <span class="parking-legend">
        <span><i class="legend-dot green"></i>여유</span>
        <span><i class="legend-dot amber"></i>혼잡</span>
        <span><i class="legend-dot red"></i>만차</span>
      </span>
      <span>실시간 공공API · ${timeTxt} 기준</span>
    </div>
  `
    : `
    <div class="parking-meta-bar">
      <span>공영주차장 위치 · 요금 안내</span>
      <span>실시간 미연동 구역은 숫자 미표시</span>
    </div>
  `;

  container.innerHTML =
    metaBarHtml +
    filtered
    .map((lot) => {
      const statusCls = getStatusClass(lot.availableSpaces, lot.totalSpaces);
      const isKakaoOnly = lot.availableSpaces === -1;
      const fillPct = isKakaoOnly ? 100 : Math.round((lot.availableSpaces / Math.max(1, lot.totalSpaces)) * 100);
      const isWatched = state.watchedIds.includes(lot.id);
      const tier = lot.tierInfo || { label: '2급지', per10Min: 300, dailyMax: 7000 };
      const kakaoUrl = lot.placeUrl || `https://map.kakao.com/link/to/${encodeURIComponent(lot.name)},${lot.lat},${lot.lng}`;
      const distBadge =
        lot.distanceMeters !== null && lot.distanceMeters !== undefined
          ? `<span class="dist-badge">📍 ${formatDistance(lot.distanceMeters)} · 도보 ${lot.walkMinutes}분</span>`
          : '';

      const welfareRule = getLotWelfareRule(lot);
      const freeInfo = getLotFreeOpenInfo(lot);
      const isFav = isFavorite(lot.id);

      return `
        <article class="lot-card ${statusCls}">
          <div class="lot-top" data-calc-id="${lot.id}" style="cursor:pointer;" title="눌러서 요금 확인">
            <div>
              <h3 class="lot-title">${lot.name}</h3>
            </div>
            <div style="display:flex;align-items:center;gap:8px;">
              <div class="avail-box">
                ${
                  isKakaoOnly
                    ? `<div class="avail-count" style="font-size:15px;color:#1d4ed8;">10분 ${tier.per10Min}원</div>
                       <div class="avail-sub">일 최대 ${formatWon(tier.dailyMax)}</div>`
                    : `<div class="avail-count">${lot.availableSpaces > 0 ? `${lot.availableSpaces}석` : '만차'}</div>
                       <div class="avail-sub">총 ${lot.totalSpaces}면</div>`
                }
              </div>
              <div style="display:flex;flex-direction:column;align-items:center;gap:5px;">
                <button type="button" class="fav-star-btn ${isFav ? 'active' : ''}" data-fav-lot="${lot.id}" title="즐겨찾기">${isFav ? '⭐' : '☆'}</button>
                <div style="display:flex;gap:4px;">
                  <a class="lot-btn" href="https://parking.suwonudc.co.kr" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()" style="padding:4px 7px;font-size:11px;min-height:0;white-space:nowrap;background:#eff6ff;color:#1d4ed8;border-color:#bfdbfe;" title="수원시 주차요금 정산">정산</a>
                  <a class="lot-btn" href="${kakaoUrl}" target="_blank" rel="noopener" onclick="event.stopPropagation()" style="padding:4px 8px;font-size:11px;min-height:0;white-space:nowrap;">길찾기</a>
                </div>
              </div>
            </div>
          </div>

          ${
            isKakaoOnly
              ? ''
              : `<div class="cap-bar">
                   <div class="cap-fill" style="width: ${lot.availableSpaces > 0 ? Math.max(6, fillPct) : 100}%"></div>
                 </div>`
          }

          ${distBadge ? `<div class="lot-tags" style="margin-top:8px;">${distBadge}</div>` : ''}

          <div class="lot-meta-line" style="margin-top:${distBadge ? '0' : '8px'};">
            일반 일 최대 ${formatWon(tier.dailyMax)} · <strong>할인 ${welfareRule.label}</strong>
          </div>

          <div class="free-open-row">
            <span>🆓 ${freeInfo.text}</span>
            ${freeInfo.freeNow ? '<span class="free-now-pill">현재 무료</span>' : ''}
          </div>
        </article>
      `;
    })
    .join('');

  container.querySelectorAll('[data-pan-id]').forEach((el) => {
    el.addEventListener('click', () => {
      const lot = state.lots.find((l) => l.id === el.dataset.panId);
      if (!lot) return;
      if (mapProvider === 'kakao' && kakaoMap) {
        kakaoMap.panTo(new window.kakao.maps.LatLng(lot.lat, lot.lng));
        kakaoMap.setLevel(4);
        openKakaoLotPopup(lot);
      } else if (map) {
        map.setView([lot.lat, lot.lng], 15, { animate: true });
        const marker = markerByLotId[lot.id];
        if (marker) marker.openPopup();
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  container.querySelectorAll('[data-fav-lot]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const lot = state.lots.find((l) => l.id === btn.dataset.favLot);
      if (lot) toggleFavorite({ ...lot, type: 'lot' });
    });
  });
  container.querySelectorAll('[data-calc-id]').forEach((btn) => {
    btn.addEventListener('click', () => openCalculatorForLot(btn.dataset.calcId));
  });
  container.querySelectorAll('[data-watch-id]').forEach((btn) => {
    btn.addEventListener('click', () => toggleWatch(btn.dataset.watchId));
  });
}

function populateCalculatorControls() {
  const select = $('calcLotSelect');
  if (select) {
    const curVal = state.calcLotId || select.value || '';
    const staticLots = window.STATIC_PARKING_ENGINE
      ? window.STATIC_PARKING_ENGINE.getParking({ radiusKm: 0 }).lots.filter((l) => (l.address || '').includes('수원'))
      : [];
    const pool = state.lots.length > 0 ? state.lots : staticLots;
    const opts = ['<option value="">수원시 2급지 대표 요율 기준 (주차장 미선택)</option>'];
    const seen = new Set();
    for (const lot of pool) {
      if (!lot || !lot.id || seen.has(lot.id)) continue;
      seen.add(lot.id);
      const tierLabel = lot.tierInfo ? lot.tierInfo.label : '2급지';
      opts.push(`<option value="${lot.id}">${lot.name} (${tierLabel})</option>`);
    }
    if (state.calcLot && state.calcLot.id && !seen.has(state.calcLot.id)) {
      const tierLabel = state.calcLot.tierInfo ? state.calcLot.tierInfo.label : '2급지';
      opts.push(`<option value="${state.calcLot.id}">${state.calcLot.name} (${tierLabel})</option>`);
    }
    select.innerHTML = opts.join('');
    if (curVal && Array.from(select.options).some((o) => o.value === curVal)) {
      select.value = curVal;
    }
  }

  const grid = $('discountGrid');
  if (grid.children.length === 0) {
    const twoOptions = [
      { id: 'none', shortName: '일반', summary: '정상 요금 적용' },
      { id: 'disabled_mild', shortName: '할인', summary: '지역 기준 할인 적용' }
    ];
    grid.innerHTML = twoOptions
      .map((d) => {
        const isSel = state.selectedDiscounts.includes(d.id);
        return `
          <button type="button" class="discount-card ${isSel ? 'selected' : ''}" data-discount-id="${d.id}">
            <strong>${d.shortName}</strong>
            <span>${d.summary}</span>
          </button>
        `;
      })
      .join('');

    grid.querySelectorAll('[data-discount-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedDiscounts = [btn.dataset.discountId];
        grid.querySelectorAll('[data-discount-id]').forEach((el) => {
          el.classList.toggle('selected', state.selectedDiscounts.includes(el.dataset.discountId));
        });
        runFeeCalculation();
      });
    });
  }
}

async function runFeeCalculation() {
  const sel = $('calcLotSelect');
  const lotId = state.calcLotId || (sel && sel.value);
  const lot =
    state.lots.find((l) => l.id === lotId) ||
    (state.calcLot && state.calcLot.id === lotId ? state.calcLot : null) ||
    state.calcLot;
  const welfareRule = getLotWelfareRule(lot);
  const firstHourFree = false;
  const minutes = state.calcMinutes;

  $('calcDurationLabel').textContent = formatDuration(minutes);
  if ($('receiptLotName')) {
    $('receiptLotName').textContent = lot ? lot.name : '수원시 공영주차장 2급지 기준 (미선택)';
  }

  // Update the 할인 card subtitle dynamically for the selected lot's region!
  const welfareCardSub = document.querySelector('[data-discount-id="disabled_mild"] span');
  if (welfareCardSub) {
    welfareCardSub.textContent = `${welfareRule.region}: ${welfareRule.label}`;
  }

  try {
    let r = null;
    if (window.STATIC_PARKING_ENGINE) {
      r = window.STATIC_PARKING_ENGINE.calculate({
        tierId: lot ? lot.tier : 'tier2',
        firstHourFree,
        minutes,
        discountIds: state.selectedDiscounts,
        address: lot ? `${lot.address || ''} ${lot.name || ''}` : ''
      });
    }
    if (!r) return;
    const tierTxt = lot && lot.tierInfo && lot.tierInfo.label ? `${lot.tierInfo.label} · ` : '';
    $('receiptTierBadge').textContent =
      r.appliedDiscount.id === 'none' ? `${tierTxt}일반` : `${tierTxt}할인 (${welfareRule.region})`;
    $('receiptFinalFee').textContent = formatWon(r.finalFee);
    $('receiptNormalFee').textContent = formatWon(r.normalFee);
    $('receiptDiscountName').textContent =
      r.appliedDiscount.id === 'none' ? '일반 (정상 요금)' : `할인 (${welfareRule.region}: ${welfareRule.label})`;
    $('receiptRateInfo').textContent = `10분당 ${formatWon(r.per10Min)} · 1일 최대 ${formatWon(r.dailyMax)}`;

    const savedBadge = $('receiptSavedBadge');
    if (r.savedAmount > 0) {
      savedBadge.textContent = `-${formatWon(r.savedAmount)} 할인`;
      savedBadge.classList.remove('hidden');
    } else {
      savedBadge.classList.add('hidden');
    }
  } catch (_) {}
}

function renderWatchedList() {
  const container = $('watchedList');
  if (!container) return;
  if ($('watchedCountLabel')) $('watchedCountLabel').textContent = `${state.watchedIds.length}곳`;

  if (state.watchedIds.length === 0) {
    container.innerHTML =
      '<div class="empty-state small">지도 탭에서 공영주차장의 🔔 버튼을 눌러 빈자리 알림을 등록해 보세요.</div>';
    return;
  }

  const staticLots = window.STATIC_PARKING_ENGINE
    ? window.STATIC_PARKING_ENGINE.getParking({ radiusKm: 0 }).lots
    : [];

  container.innerHTML = state.watchedIds
    .map((id) => {
      const lot = state.lots.find((l) => l.id === id) || staticLots.find((l) => l.id === id);
      const saved = state.watchedMeta[id];
      const name = lot ? lot.name : saved && saved.name ? saved.name : `등록된 공영주차장 (${id})`;
      const statusTxt = lot
        ? lot.availableSpaces === -1
          ? '공영주차장 (빈자리 모니터링 중)'
          : lot.availableSpaces > 0
          ? `현재 잔여 ${lot.availableSpaces}석 / 총 ${lot.totalSpaces}면`
          : `현재 만차 / 총 ${lot.totalSpaces}면`
        : (saved && saved.address) || '알림 등록됨';
      const canSim = lot && !lot.fromKakao;
      return `
        <div class="watched-item">
          <div>
            <strong>${name}</strong>
            <span>${statusTxt}</span>
          </div>
          <div class="watched-btns">
            ${canSim ? `<button type="button" class="btn-outline" data-sim-lot="${id}" title="빈자리 발생 테스트">+빈자리</button>` : ''}
            <button type="button" class="btn-outline" data-unwatch-id="${id}">해제</button>
          </div>
        </div>
      `;
    })
    .join('');

  container.querySelectorAll('[data-unwatch-id]').forEach((btn) => {
    btn.addEventListener('click', () => toggleWatch(btn.dataset.unwatchId));
  });
  container.querySelectorAll('[data-sim-lot]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const lotId = btn.dataset.simLot;
      await fetch('/api/simulate-vacancy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lotId })
      });
      await fetchParkingData(true);
    });
  });
}

function renderAlertLogs() {
  const container = $('alertLogList');
  if (!container) return;
  if (state.alertLogs.length === 0) {
    container.innerHTML = '<div class="empty-state small">아직 감지된 빈자리 알림이 없습니다.</div>';
    return;
  }
  container.innerHTML = state.alertLogs
    .map(
      (item) => `
      <div class="log-item">
        <div><strong>${item.lotName}</strong> — 빈자리 ${item.available}석 감지</div>
        <span class="log-time">${item.time}</span>
      </div>
    `
    )
    .join('');
}

let liveParkingCache = { ts: 0, lots: [], ok: false, lastSync: null };

async function fetchLiveParkingFeed(force = false) {
  if (!force && Date.now() - liveParkingCache.ts < 30000) return liveParkingCache;
  try {
    const res = await fetch('/api/live-parking?laeId=31010');
    if (res.ok) {
      const json = await res.json();
      if (json && json.ok && Array.isArray(json.lots) && json.lots.length > 0) {
        liveParkingCache = { ts: Date.now(), lots: json.lots, ok: true, lastSync: json.lastSync || new Date().toISOString() };
        return liveParkingCache;
      }
    }
  } catch (_) {}
  liveParkingCache = { ts: Date.now(), lots: [], ok: false, lastSync: null };
  return liveParkingCache;
}

async function fetchParkingData(checkAlerts = true) {
  const btn = $('refreshBtn');
  btn.classList.add('spinning');
  try {
    const bounds = getCurrentMapBounds();
    const refLat = state.focusPoint ? state.focusPoint.lat : bounds ? bounds.centerLat : null;
    const refLng = state.focusPoint ? state.focusPoint.lng : bounds ? bounds.centerLng : null;

    const params = new URLSearchParams();
    if (refLat !== null && refLng !== null) {
      params.set('lat', String(refLat));
      params.set('lng', String(refLng));
    }

    let data = null;
    try {
      const res = await fetch(`/api/parking?${params.toString()}`);
      if (res.ok) data = await res.json();
    } catch (_) {}

    if (!data && window.STATIC_PARKING_ENGINE) {
      data = window.STATIC_PARKING_ENGINE.getParking({
        lat: refLat,
        lng: refLng,
        radiusKm: 0
      });
    }
    if (!data) throw new Error('데이터 로드 실패');

    if (checkAlerts && Object.keys(state.prevAvailability).length > 0) {
      for (const lot of data.lots) {
        if (!state.watchedIds.includes(lot.id)) continue;
        const prev = state.prevAvailability[lot.id];
        if (prev !== undefined && prev < state.alertThreshold && lot.availableSpaces >= state.alertThreshold) {
          fireVacancyNotification(lot);
        }
      }
    }

    for (const lot of data.lots) {
      state.prevAvailability[lot.id] = lot.availableSpaces;
    }

    state.tiers = data.tiers;
    state.discounts = data.discounts;
    state.meta = data.meta;

    // Only display vacancy numbers when a REAL live public API feed is connected;
    // never display simulated/guessed vacancy counts on unlinked parking lots!
    const liveFeed = await fetchLiveParkingFeed(checkAlerts);
    const isLiveApi = Boolean((data.meta && data.meta.mode === 'live_api') || liveFeed.ok);
    const liveSourceLots = liveFeed.ok ? liveFeed.lots : isLiveApi ? data.lots : [];
    if (liveFeed.ok) {
      state.meta = {
        ...(state.meta || {}),
        mode: 'live_api',
        sourceLabel: '경기도 교통정보센터 실시간 API',
        lastSync: liveFeed.lastSync
      };
    }

    let combinedLots = [];
    if (mapProvider === 'kakao' && kakaoPlaces && bounds && bounds.kakaoBounds) {
      combinedLots = await searchKakaoInMapBounds(bounds);
      for (const kl of combinedLots) {
        const n2 = (kl.name || '').replace(/\s+/g, '');
        const staticMatched =
          data.lots.find((sl) => {
            const n1 = (sl.name || '').replace(/\s+/g, '');
            return n1 && n2 && (n1 === n2 || n1.includes(n2) || n2.includes(n1));
          }) ||
          data.lots.find((sl) => Math.abs(sl.lat - kl.lat) < 0.00035 && Math.abs(sl.lng - kl.lng) < 0.00035);
        if (staticMatched) {
          kl.evSpaces = staticMatched.evSpaces || kl.evSpaces;
          kl.firstHourFree = staticMatched.firstHourFree ?? kl.firstHourFree;
          if (staticMatched.tier) kl.tier = staticMatched.tier;
          if (staticMatched.tierInfo) kl.tierInfo = staticMatched.tierInfo;
        }

        const liveMatched = isLiveApi
          ? liveSourceLots.find((sl) => {
              const n1 = (sl.name || '').replace(/\s+/g, '');
              return n1 && n2 && (n1 === n2 || n1.includes(n2) || n2.includes(n1));
            }) ||
            liveSourceLots.find(
              (sl) => sl.lat && sl.lng && Math.abs(sl.lat - kl.lat) < 0.00045 && Math.abs(sl.lng - kl.lng) < 0.00045
            )
          : null;

        if (liveMatched && liveMatched.availableSpaces >= 0) {
          kl.totalSpaces = liveMatched.totalSpaces || liveMatched.availableSpaces;
          kl.availableSpaces = liveMatched.availableSpaces;
        } else {
          kl.totalSpaces = 0;
          kl.availableSpaces = -1;
        }
      }
    } else {
      combinedLots = (bounds ? data.lots.filter((l) => isLotInBounds(l, bounds)) : data.lots).map((l) =>
        isLiveApi ? l : { ...l, availableSpaces: -1, totalSpaces: 0 }
      );
    }

    combinedLots.sort((a, b) => (a.distanceMeters ?? 999999) - (b.distanceMeters ?? 999999));
    state.lots = combinedLots;

    const badge = $('apiModeBadge');
    if (badge) {
      if (data.meta.mode === 'live_api') {
        badge.textContent = '실시간 공공API';
        badge.className = 'badge badge-green';
      } else {
        badge.textContent = '시뮬레이션';
        badge.className = 'badge badge-amber';
      }
    }

    $('syncStatusText').textContent = `${data.meta.sourceLabel} · ${formatTime(data.meta.lastSync)}`;

    updateSummaryStats();
    renderLotList();
    renderMapMarkers();
    if (cctvEnabled) renderCctvMarkers();
    populateCalculatorControls();
    renderWatchedList();
    runFeeCalculation();
  } catch (err) {
    $('syncStatusText').textContent = '서버 연결 오류 — 재시도 중';
  } finally {
    setTimeout(() => btn.classList.remove('spinning'), 350);
  }
}

async function loadApiConfig() {
  const localKakao = localStorage.getItem('custom_kakao_js_key') || '';
  try {
    const res = await fetch('/api/config');
    if (res.ok) {
      const cfg = await res.json();
      if (cfg.apiEndpoint && $('apiEndpointInput')) $('apiEndpointInput').value = cfg.apiEndpoint;
      if (cfg.hasApiKey && $('apiKeyInput')) {
        $('apiKeyInput').placeholder = `저장된 키: ${cfg.maskedKey} (변경 시 새로 입력)`;
      }
      if (cfg.hasKakaoKey) {
        if ($('kakaoKeyInput')) $('kakaoKeyInput').placeholder = '저장된 카카오맵 키 있음 (변경 시 새로 입력)';
        if ($('kakaoModeBadge')) {
          $('kakaoModeBadge').textContent = '연결됨';
          $('kakaoModeBadge').className = 'badge badge-green';
        }
      }
      return cfg;
    }
  } catch (_) {}

  // Static PWA fallback config
  const fallbackKey = localKakao || (window.STATIC_PARKING_ENGINE ? window.STATIC_PARKING_ENGINE.DEFAULT_KAKAO_JS_KEY : '');
  if (fallbackKey && $('kakaoModeBadge')) {
    $('kakaoModeBadge').textContent = '연결됨';
    $('kakaoModeBadge').className = 'badge badge-green';
  }
  return { kakaoJsKey: fallbackKey, hasKakaoKey: Boolean(fallbackKey) };
}

function initSubTabPullToClose() {
  const sheetIds = ['tab-favs', 'tab-calc', 'tab-cards'];
  sheetIds.forEach((id) => {
    const sheet = $(id);
    if (!sheet) return;

    let tracking = false;
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let lastDy = 0;
    let startTime = 0;
    let fromHandleZone = false;

    const isBlockedTarget = (target) =>
      Boolean(
        target.closest('input[type="range"]') ||
        target.closest('select') ||
        target.closest('[data-card-drag-handle]') ||
        target.closest('.toss-card-box.reordering')
      );

    const startTrack = (clientX, clientY, target) => {
      if (!sheet.classList.contains('active')) return;
      if (isBlockedTarget(target)) return;
      const rect = sheet.getBoundingClientRect();
      fromHandleZone = clientY - rect.top <= 44;
      if (!fromHandleZone && sheet.scrollTop > 0) return;

      tracking = true;
      dragging = false;
      startX = clientX;
      startY = clientY;
      lastDy = 0;
      startTime = Date.now();
    };

    const moveTrack = (clientX, clientY, e) => {
      if (!tracking) return;
      const dy = clientY - startY;
      const dx = clientX - startX;

      if (!dragging) {
        if (sheet.querySelector('.toss-card-box.reordering')) {
          tracking = false;
          return;
        }
        // Cancel if user scrolled up (moving finger up) or scrolled content
        if (dy < -8 || (!fromHandleZone && sheet.scrollTop > 0)) {
          tracking = false;
          return;
        }
        // Wait for clear vertical downward drag
        if (dy > 10 && Math.abs(dy) > Math.abs(dx) * 1.1) {
          dragging = true;
          sheet.classList.add('sub-tab-dragging');
        } else {
          return;
        }
      }

      if (e && e.cancelable) e.preventDefault();
      lastDy = Math.max(0, dy);
      sheet.style.transform = `translate(-50%, ${lastDy}px)`;
    };

    const endTrack = () => {
      if (!tracking && !dragging) return;
      tracking = false;
      if (!dragging) return;
      dragging = false;

      const elapsed = Math.max(1, Date.now() - startTime);
      const shouldClose = lastDy > 95 || (lastDy > 45 && elapsed < 260);
      sheet.classList.remove('sub-tab-dragging');
      sheet.style.transform = '';
      if (shouldClose) {
        switchTab('lots');
      }
    };

    sheet.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) return;
      startTrack(e.touches[0].clientX, e.touches[0].clientY, e.target);
    }, { passive: true });

    sheet.addEventListener('touchmove', (e) => {
      if (e.touches.length !== 1) return;
      moveTrack(e.touches[0].clientX, e.touches[0].clientY, e);
    }, { passive: false });

    sheet.addEventListener('touchend', endTrack);
    sheet.addEventListener('touchcancel', endTrack);

    // Desktop mouse support on the top handle bar zone
    sheet.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      const rect = sheet.getBoundingClientRect();
      if (e.clientY - rect.top > 30) return;
      startTrack(e.clientX, e.clientY, e.target);
      if (!tracking) return;
      const onMouseMove = (me) => moveTrack(me.clientX, me.clientY, me);
      const onMouseUp = () => {
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
        endTrack();
      };
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
    });
  });
}

function initEvents() {
  initSubTabPullToClose();

  // Bottom Nav (re-clicking active tab returns to list / map cleanly)
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tab;
      const isAlreadyActive = btn.classList.contains('active');
      if (isAlreadyActive && target === 'lots') {
        state.placeResults = [];
        state.listMode = state.payFilter ? 'pay_shops' : 'parking';
        renderLotList();
        setBottomSheetSnap('collapsed');
        return;
      }
      if (isAlreadyActive && target !== 'lots') {
        switchTab('lots');
        return;
      }
      switchTab(target);
    });
  });

  if ($('calcBackToMapBtn')) {
    $('calcBackToMapBtn').addEventListener('click', () => switchTab('lots'));
  }
  if ($('cardsBackToMapBtn')) {
    $('cardsBackToMapBtn').addEventListener('click', () => switchTab('lots'));
  }
  document.querySelectorAll('[data-card-sub]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sub = btn.dataset.cardSub;
      const onlineInp = $('onlineSiteInput');
      const benefitInp = $('benefitSearchInput');
      // Auto-sync search query between '온라인 추천' and '내 카드 혜택' tabs!
      if (sub === 'benefits' && onlineInp && benefitInp) {
        const val = onlineInp.value.trim();
        if (val !== benefitInp.value.trim()) {
          benefitInp.value = val;
          if ($('clearBenefitSearchBtn')) $('clearBenefitSearchBtn').classList.toggle('hidden', val.length === 0);
          renderMyCardBenefits();
        }
      } else if (sub === 'online' && onlineInp && benefitInp) {
        const val = benefitInp.value.trim();
        if (val !== onlineInp.value.trim()) {
          onlineInp.value = val;
          if ($('clearOnlineSearchBtn')) $('clearOnlineSearchBtn').classList.toggle('hidden', val.length === 0);
          renderOnlineCardList();
        }
      }
      document.querySelectorAll('[data-card-sub]').forEach((b) => b.classList.toggle('active', b === btn));
      if ($('cardSubOnline')) $('cardSubOnline').classList.toggle('hidden', sub !== 'online');
      if ($('cardSubBenefits')) $('cardSubBenefits').classList.toggle('hidden', sub !== 'benefits');
      if ($('cardSubVault')) $('cardSubVault').classList.add('hidden');
      lockCardVault(false);
    });
  });

  if ($('openVaultBtn')) {
    $('openVaultBtn').addEventListener('click', () => {
      if ($('cardSubOnline')) $('cardSubOnline').classList.add('hidden');
      if ($('cardSubBenefits')) $('cardSubBenefits').classList.add('hidden');
      if ($('cardSubVault')) $('cardSubVault').classList.remove('hidden');
      const cardsView = $('tab-cards');
      if (cardsView) cardsView.scrollTop = 0;
      renderCardVault();
    });
  }

  // Online payment amount simulator
  if ($('onlineAmountInput')) {
    $('onlineAmountInput').addEventListener('input', () => {
      const val = Number($('onlineAmountInput').value) || 0;
      document.querySelectorAll('.online-amount-presets button').forEach((b) => {
        b.classList.toggle('active', Number(b.dataset.amt) === val);
      });
      renderOnlineCardList();
    });
  }
  document.querySelectorAll('.online-amount-presets button[data-amt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const inp = $('onlineAmountInput');
      if (!inp) return;
      const targetAmt = Number(btn.dataset.amt);
      const isSame = Number(inp.value) === targetAmt;
      inp.value = isSame ? '' : String(targetAmt);
      document.querySelectorAll('.online-amount-presets button').forEach((b) => {
        b.classList.toggle('active', !isSame && b === btn);
      });
      renderOnlineCardList();
    });
  });

  const syncBenefitClearBtn = () => {
    const btn = $('clearBenefitSearchBtn');
    const inp = $('benefitSearchInput');
    if (btn && inp) btn.classList.toggle('hidden', inp.value.trim().length === 0);
  };
  if ($('benefitSearchInput')) {
    $('benefitSearchInput').addEventListener('input', () => {
      syncBenefitClearBtn();
      renderMyCardBenefits();
    });
  }
  if ($('clearBenefitSearchBtn')) {
    $('clearBenefitSearchBtn').addEventListener('click', () => {
      const inp = $('benefitSearchInput');
      if (inp) {
        inp.value = '';
        inp.focus();
      }
      if ($('benefitQuickChips')) {
        $('benefitQuickChips').querySelectorAll('[data-bkw]').forEach((c) => c.classList.remove('active'));
      }
      syncBenefitClearBtn();
      renderMyCardBenefits();
    });
  }
  if ($('benefitQuickChips')) {
    $('benefitQuickChips').querySelectorAll('[data-bkw]').forEach((chip) => {
      chip.addEventListener('click', () => {
        const kw = chip.dataset.bkw;
        const inp = $('benefitSearchInput');
        if (!inp) return;
        const isSame = inp.value.trim() === kw;
        inp.value = isSame ? '' : kw;
        $('benefitQuickChips').querySelectorAll('[data-bkw]').forEach((c) => {
          c.classList.toggle('active', !isSame && c === chip);
        });
        syncBenefitClearBtn();
        renderMyCardBenefits();
      });
    });
  }

  const syncOnlineClearBtn = () => {
    const btn = $('clearOnlineSearchBtn');
    const inp = $('onlineSiteInput');
    if (btn && inp) btn.classList.toggle('hidden', inp.value.trim().length === 0);
  };
  if ($('onlineSiteInput')) {
    $('onlineSiteInput').addEventListener('input', () => {
      syncOnlineClearBtn();
      renderOnlineCardList();
    });
  }
  if ($('clearOnlineSearchBtn')) {
    $('clearOnlineSearchBtn').addEventListener('click', () => {
      const inp = $('onlineSiteInput');
      if (inp) {
        inp.value = '';
        inp.focus();
      }
      syncOnlineClearBtn();
      renderOnlineCardList();
    });
  }
  if ($('onlineCatChips')) {
    $('onlineCatChips').querySelectorAll('[data-ocat]').forEach((chip) => {
      chip.addEventListener('click', () => {
        activeOnlineCat = chip.dataset.ocat;
        $('onlineCatChips').querySelectorAll('[data-ocat]').forEach((c) => {
          c.classList.toggle('active', c.dataset.ocat === activeOnlineCat);
        });
        renderOnlineCardList();
      });
    });
  }

  // Header refresh & toast close
  $('refreshBtn').addEventListener('click', async () => {
    await fetchParkingData(true);
    showToast('새로고침', '최신 주차장 정보를 반영했습니다.');
  });
  if ($('toastCloseBtn')) $('toastCloseBtn').addEventListener('click', () => $('toastBanner').classList.add('hidden'));

  // Destination search form, clear button, voice search & live suggestions
  const syncClearBtn = () => {
    const clearBtn = $('clearSearchBtn');
    if (clearBtn) clearBtn.classList.toggle('hidden', $('destInput').value.trim().length === 0);
  };

  $('destInput').addEventListener('focus', () => {
    openFullscreenSearch();
  });

  if ($('searchBackBtn')) {
    $('searchBackBtn').addEventListener('click', () => {
      closeFullscreenSearch();
    });
  }

  $('destInput').addEventListener('input', (e) => {
    syncClearBtn();
    clearTimeout(suggestDebounce);
    const val = e.target.value.trim();
    if (!val) {
      state.lastSearchQuery = '';
      clearPayShopMarkers();
      setSearchHereVisible(false);
      renderRecentSearchesDropdown();
      return;
    }
    suggestDebounce = setTimeout(() => searchDestination(val, false), 250);
  });

  if ($('clearSearchBtn')) {
    $('clearSearchBtn').addEventListener('click', () => {
      $('destInput').value = '';
      syncClearBtn();
      state.lastSearchQuery = '';
      clearPayShopMarkers();
      setSearchHereVisible(false);
      $('destInput').focus();
      openFullscreenSearch();
      renderRecentSearchesDropdown();
    });
  }

  // Korean Voice Search (Web Speech API)
  const voiceBtn = $('voiceSearchBtn');
  if (voiceBtn) {
    let activeRecog = null;
    voiceBtn.addEventListener('click', () => {
      const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRec) {
        showToast('음성 검색', '이 브라우저는 음성 검색을 지원하지 않습니다.');
        return;
      }
      if (activeRecog) {
        try { activeRecog.stop(); } catch (_) {}
        activeRecog = null;
        voiceBtn.classList.remove('listening');
        return;
      }
      try {
        const recog = new SpeechRec();
        activeRecog = recog;
        recog.lang = 'ko-KR';
        recog.interimResults = false;
        recog.maxAlternatives = 1;
        voiceBtn.classList.add('listening');
        showToast('음성 검색', '🎤 듣고 있습니다... 목적지를 말씀해 주세요');

        recog.onresult = (ev) => {
          const transcript = ev.results && ev.results[0] && ev.results[0][0] ? ev.results[0][0].transcript.trim() : '';
          if (transcript) {
            $('destInput').value = transcript;
            syncClearBtn();
            showToast('음성 검색', `🎤 '${transcript}' 검색 중...`);
            searchDestination(transcript, true);
          }
        };
        recog.onerror = (ev) => {
          if (ev && ev.error === 'not-allowed') {
            showToast('마이크 권한', '브라우저에서 마이크 권한을 허용해 주세요.');
          } else if (ev && ev.error === 'no-speech') {
            showToast('음성 검색', '음성이 인식되지 않았습니다. 다시 말씀해 주세요.');
          } else {
            showToast('음성 검색', '음성 인식을 완료하지 못했습니다.');
          }
        };
        recog.onend = () => {
          activeRecog = null;
          voiceBtn.classList.remove('listening');
        };
        recog.start();
      } catch (_) {
        activeRecog = null;
        voiceBtn.classList.remove('listening');
        showToast('음성 검색', '음성 검색을 시작할 수 없습니다.');
      }
    });
  }

  $('destSearchForm').addEventListener('submit', (e) => {
    e.preventDefault();
    clearTimeout(suggestDebounce);
    $('destSuggestions').classList.add('hidden');
    searchDestination($('destInput').value, true);
  });

  // Close suggestions when clicking outside
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.dest-search-wrap')) {
      $('destSuggestions').classList.add('hidden');
    }
  });

  // Quick destination chips
  $('quickDestRow').querySelectorAll('.quick-dest-chip[data-dest]').forEach((chip) => {
    chip.addEventListener('click', () => {
      searchDestination(chip.dataset.dest, true);
    });
  });

  // My Location GPS buttons (header, quick chip, map floating button)
  $('myLocationBtn').addEventListener('click', locateUser);
  if ($('quickMyLocationBtn')) $('quickMyLocationBtn').addEventListener('click', locateUser);
  if ($('mapMyLocationBtn')) $('mapMyLocationBtn').addEventListener('click', locateUser);

  // Clear focus point & Save calibrated PC location
  $('clearFocusBtn').addEventListener('click', clearFocusPoint);
  if ($('saveMyLocBtn')) $('saveMyLocBtn').addEventListener('click', saveCurrentAsMyLocation);

  // Draggable KakaoMap-style Bottom Sheet
  initBottomSheet();

  // Map provider badge click -> jump to Kakao Map setup
  $('mapProviderBadge').addEventListener('click', () => {
    switchTab('api');
    setTimeout(() => $('kakaoKeyInput').focus(), 150);
  });

  // Search in current map view & Pay Shop Filters (수원페이 / 온누리)
  $('searchHereBtn').addEventListener('click', searchInCurrentMap);
  if ($('filterSuwonPayBtn')) $('filterSuwonPayBtn').addEventListener('click', () => togglePayFilter('suwonpay'));
  if ($('filterOnnuriBtn')) $('filterOnnuriBtn').addEventListener('click', () => togglePayFilter('onnuri'));

  // Parking ON/OFF toggle & CCTV toggle
  if ($('toggleParkingBtn')) $('toggleParkingBtn').addEventListener('click', toggleParkingLayer);
  if ($('toggleCctvBtn')) $('toggleCctvBtn').addEventListener('click', toggleCctvLayer);

  // Radius filter
  $('radiusSelect').addEventListener('change', (e) => {
    state.radiusKm = Number(e.target.value);
    renderFocusOnMap();
    fetchParkingData(false);
  });

  // District & filter chips
  $('districtChips').querySelectorAll('.chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      $('districtChips').querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      state.district = chip.dataset.district;
      renderLotList();
      renderMapMarkers();
    });
  });

  $('filterAvailableOnly').addEventListener('change', (e) => {
    state.onlyAvailable = e.target.checked;
    renderLotList();
    renderMapMarkers();
  });
  $('filterFirstHourFree').addEventListener('change', (e) => {
    state.onlyFirstHourFree = e.target.checked;
    renderLotList();
    renderMapMarkers();
  });
  $('filterEv').addEventListener('change', (e) => {
    state.onlyEv = e.target.checked;
    renderLotList();
    renderMapMarkers();
  });

  // Calculator
  $('calcLotSelect').addEventListener('change', (e) => {
    state.calcLotId = e.target.value;
    const staticLots = window.STATIC_PARKING_ENGINE
      ? window.STATIC_PARKING_ENGINE.getParking({ radiusKm: 0 }).lots
      : [];
    state.calcLot =
      state.lots.find((l) => l.id === state.calcLotId) ||
      staticLots.find((l) => l.id === state.calcLotId) ||
      null;
    runFeeCalculation();
  });

  $('calcMinutesSlider').addEventListener('input', (e) => {
    state.calcMinutes = Number(e.target.value);
    document.querySelectorAll('.preset-btn').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.min) === state.calcMinutes);
    });
    runFeeCalculation();
  });

  document.querySelectorAll('.preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = Number(btn.dataset.min);
      state.calcMinutes = m;
      $('calcMinutesSlider').value = Math.min(1440, m);
      document.querySelectorAll('.preset-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      runFeeCalculation();
    });
  });

  // Alerts Tab (only if present)
  if ($('alertThresholdSelect')) {
    $('alertThresholdSelect').value = String(state.alertThreshold);
    $('alertThresholdSelect').addEventListener('change', (e) => {
      state.alertThreshold = Number(e.target.value);
      saveWatchedState();
    });
  }
  if ($('alertSoundToggle')) {
    $('alertSoundToggle').checked = state.alertSound;
    $('alertSoundToggle').addEventListener('change', (e) => {
      state.alertSound = e.target.checked;
      saveWatchedState();
    });
  }
  if ($('enableNotifBtn')) {
    $('enableNotifBtn').addEventListener('click', async () => {
      if (!('Notification' in window)) {
        showToast('알림 미지원', '현재 브라우저는 시스템 알림을 지원하지 않습니다.');
        return;
      }
      const perm = await Notification.requestPermission();
      if (perm === 'granted') {
        showToast('알림 허용 완료', '이제 빈자리가 생기면 시스템 알림을 보내드립니다!');
        $('enableNotifBtn').textContent = '알림 허용됨 ✓';
      } else {
        showToast('알림 차단됨', '브라우저 설정에서 알림 권한을 허용해 주세요.');
      }
    });
    if ('Notification' in window && Notification.permission === 'granted') {
      $('enableNotifBtn').textContent = '알림 허용됨 ✓';
    }
  }
  if ($('testAlertBtn')) {
    $('testAlertBtn').addEventListener('click', () => {
      const sampleLot = state.lots[1] || {
        name: '화성행궁 노외 공영주차장',
        availableSpaces: 4,
        totalSpaces: 210,
        district: '팔달구'
      };
      fireVacancyNotification(sampleLot);
    });
  }
  if ($('clearLogBtn')) {
    $('clearLogBtn').addEventListener('click', () => {
      state.alertLogs = [];
      localStorage.setItem('suwon_alert_logs', '[]');
      renderAlertLogs();
    });
  }

  // Kakao Map Key save (only if legacy API tab exists)
  if ($('saveKakaoBtn')) $('saveKakaoBtn').addEventListener('click', async () => {
    const feedback = $('kakaoFeedback');
    const keyVal = $('kakaoKeyInput').value.trim();
    feedback.textContent = '카카오맵 설정 저장 중...';
    localStorage.setItem('custom_kakao_js_key', keyVal);
    try {
      await fetch('/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kakaoJsKey: keyVal })
      });
    } catch (_) {}
    feedback.textContent = keyVal
      ? '✅ 저장 완료! 잠시 후 카카오맵으로 새로고침됩니다...'
      : 'ℹ️ 기본 설정으로 새로고침됩니다...';
    setTimeout(() => window.location.reload(), 650);
  });

  // API Config Tab (only if legacy API tab exists)
  if ($('saveApiBtn')) $('saveApiBtn').addEventListener('click', async () => {
    const feedback = $('apiFeedback');
    feedback.textContent = '공공API 연결 확인 중...';
    try {
      const res = await fetch('/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ggApiKey: $('apiKeyInput').value.trim(),
          apiEndpoint: $('apiEndpointInput').value.trim()
        })
      });
      const data = await res.json();
      if (data.syncResult && data.syncResult.ok) {
        feedback.textContent = `✅ 연결 성공! (${data.syncResult.matchedCount}개 주차장 실시간 반영)`;
        showToast('공공API 연결 완료', '경기도 실시간 주차장 데이터가 연동되었습니다.');
      } else {
        feedback.textContent = `ℹ️ ${data.syncResult ? data.syncResult.reason : '시뮬레이션 모드로 동작합니다.'}`;
      }
      await fetchParkingData(false);
    } catch (err) {
      feedback.textContent = `❌ 저장 실패: ${err.message}`;
    }
  });
}

// KakaoMap-style Draggable Bottom Sheet Controller
let sheetSnap = 'collapsed'; // 'collapsed' | 'half' | 'expanded'

function setBottomSheetSnap(snap) {
  const sheet = $('lotBottomSheet');
  const toggleBtn = $('sheetToggleBtn');
  if (!sheet) return;
  sheetSnap = snap;
  sheet.style.height = '';
  sheet.classList.remove('sheet-collapsed', 'sheet-half', 'sheet-expanded');
  sheet.classList.add(`sheet-${snap}`);

  if (toggleBtn) {
    if (snap === 'collapsed') toggleBtn.textContent = '▲ 올리기';
    else if (snap === 'half') toggleBtn.textContent = '▼ 내리기';
    else toggleBtn.textContent = '▼ 접기';
  }
  syncBottomDockVisibility();
}

function initBottomSheet() {
  const sheet = $('lotBottomSheet');
  const handle = $('sheetHandleArea');
  const body = sheet ? sheet.querySelector('.sheet-body') : null;
  const toggleBtn = $('sheetToggleBtn');
  if (!sheet || !handle) return;
  setBottomSheetSnap('collapsed');

  let startY = 0;
  let lastY = 0;
  let startHeight = 0;
  let startTime = 0;
  let startSnap = 'collapsed';
  let isDragging = false;
  let moved = false;
  let lastDragEndAt = 0;

  const onStart = (clientY) => {
    isDragging = true;
    moved = false;
    startY = clientY;
    lastY = clientY;
    startTime = Date.now();
    startSnap = sheetSnap;
    startHeight = sheet.getBoundingClientRect().height;
    sheet.classList.add('dragging');
  };

  const onMove = (clientY) => {
    if (!isDragging) return;
    lastY = clientY;
    const delta = startY - clientY; // > 0 means dragged UP, < 0 means dragged DOWN
    if (Math.abs(delta) > 6) moved = true;
    const parentH = sheet.parentElement ? sheet.parentElement.getBoundingClientRect().height : window.innerHeight;
    const nextH = Math.max(72, Math.min(parentH, startHeight + delta));
    sheet.style.height = `${nextH}px`;
  };

  const onEnd = () => {
    if (!isDragging) return;
    isDragging = false;
    sheet.classList.remove('dragging');
    if (!moved) {
      sheet.style.height = '';
      return;
    }
    lastDragEndAt = Date.now();

    const parentH = sheet.parentElement ? sheet.parentElement.getBoundingClientRect().height : window.innerHeight;
    const delta = startY - lastY; // > 0 UP, < 0 DOWN
    const elapsed = Math.max(1, Date.now() - startTime);
    const velocity = delta / elapsed; // px/ms
    const currentRatio = sheet.getBoundingClientRect().height / parentH;

    // Directional & velocity-aware snap so a clean flick up/down NEVER bounces back!
    if (delta > 36 || velocity > 0.35) {
      if (startSnap === 'collapsed') {
        setBottomSheetSnap(currentRatio > 0.65 ? 'expanded' : 'half');
      } else {
        setBottomSheetSnap('expanded');
      }
      return;
    }
    if (delta < -36 || velocity < -0.35) {
      if (startSnap === 'expanded') {
        setBottomSheetSnap(currentRatio < 0.3 ? 'collapsed' : 'half');
      } else {
        setBottomSheetSnap('collapsed');
      }
      return;
    }

    if (currentRatio < 0.26) setBottomSheetSnap('collapsed');
    else if (currentRatio < 0.66) setBottomSheetSnap('half');
    else setBottomSheetSnap('expanded');
  };

  handle.addEventListener('pointerdown', (e) => {
    if (e.target.closest('#sheetToggleBtn')) return;
    try { handle.setPointerCapture(e.pointerId); } catch (_) {}
    onStart(e.clientY);
  });
  handle.addEventListener('pointermove', (e) => {
    if (!isDragging) return;
    e.preventDefault();
    onMove(e.clientY);
  });
  handle.addEventListener('pointerup', onEnd);
  handle.addEventListener('pointercancel', onEnd);

  // Also allow smooth pull-down from top of list body when scrolled to top (native KakaoMap feel)
  if (body) {
    let bodyStartY = 0;
    let bodyPulling = false;
    body.addEventListener('touchstart', (e) => {
      if (body.scrollTop <= 0 && e.touches.length === 1) {
        bodyStartY = e.touches[0].clientY;
        bodyPulling = true;
      } else {
        bodyPulling = false;
      }
    }, { passive: true });
    body.addEventListener('touchmove', (e) => {
      if (!bodyPulling || e.touches.length !== 1) return;
      const y = e.touches[0].clientY;
      const downDelta = y - bodyStartY;
      if (!isDragging && downDelta > 12 && body.scrollTop <= 0) {
        onStart(bodyStartY);
      }
      if (isDragging) {
        if (e.cancelable) e.preventDefault();
        onMove(y);
      }
    }, { passive: false });
    body.addEventListener('touchend', () => {
      bodyPulling = false;
      if (isDragging) onEnd();
    });
    body.addEventListener('touchcancel', () => {
      bodyPulling = false;
      if (isDragging) onEnd();
    });
  }

  if (toggleBtn) {
    toggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (sheetSnap === 'collapsed') setBottomSheetSnap('half');
      else if (sheetSnap === 'half') setBottomSheetSnap('collapsed');
      else setBottomSheetSnap('half');
    });
  }

  handle.addEventListener('click', (e) => {
    if (Date.now() - lastDragEndAt < 280 || moved || e.target.closest('#sheetToggleBtn')) return;
    if (sheetSnap === 'collapsed') setBottomSheetSnap('half');
    else if (sheetSnap === 'half') setBottomSheetSnap('expanded');
    else setBottomSheetSnap('collapsed');
  });
  // Allow pulling down from top of any slide-up sheet tab (즐겨찾기/주차/카드) to dismiss back to map
  ['tab-favs', 'tab-calc', 'tab-cards'].forEach((id) => {
    const el = $(id);
    if (!el) return;
    let sy = 0;
    let pulling = false;
    el.addEventListener('touchstart', (e) => {
      if (el.scrollTop <= 0 && e.touches.length === 1) {
        sy = e.touches[0].clientY;
        pulling = true;
      } else {
        pulling = false;
      }
    }, { passive: true });
    el.addEventListener('touchend', (e) => {
      if (!pulling) return;
      pulling = false;
      const ey = e.changedTouches && e.changedTouches[0] ? e.changedTouches[0].clientY : sy;
      if (el.scrollTop <= 0 && ey - sy > 70) {
        switchTab('lots');
      }
    }, { passive: true });
  });
}

// Double-back-to-exit guard for mobile PWA / Android browser
let lastBackPressAt = 0;
let backExitTimer = null;

function initBackButtonExitGuard() {
  try {
    if (!window.history.state || !window.history.state.parkleGuard) {
      window.history.pushState({ parkleGuard: true }, '', window.location.href);
    }
  } catch (_) {}

  window.addEventListener('popstate', () => {
    // 0a. If fullscreen search overlay is open, Back closes fullscreen search cleanly!
    if (isSearchFullscreen) {
      closeFullscreenSearch();
      try {
        window.history.pushState({ parkleGuard: true }, '', window.location.href);
      } catch (_) {}
      return;
    }

    // 0. If a slide-up sheet tab (즐겨찾기/주차/카드) is open, Back slides it down to the map!
    const openSheet = document.querySelector('#tab-favs.active, #tab-calc.active, #tab-cards.active');
    if (openSheet) {
      switchTab('lots');
      try {
        window.history.pushState({ parkleGuard: true }, '', window.location.href);
      } catch (_) {}
      return;
    }

    // 1. If search text or search pins/suggestions are active, first Back clears search cleanly!
    const hasSearchText = $('destInput') && $('destInput').value.trim().length > 0;
    const hasSearchUi =
      hasSearchText ||
      kakaoPayShopOverlays.length > 0 ||
      kakaoFocusOverlays.length > 0 ||
      kakaoActivePopup !== null ||
      ($('destSuggestions') && !$('destSuggestions').classList.contains('hidden')) ||
      state.listMode === 'places';

    if (hasSearchUi) {
      clearSearchInputAndState();
      try {
        window.history.pushState({ parkleGuard: true }, '', window.location.href);
      } catch (_) {}
      return;
    }

    // 2. Otherwise, standard double-back-to-exit guard
    const now = Date.now();
    const toast = $('backExitToast');
    if (now - lastBackPressAt < 2200) {
      if (toast) toast.classList.add('hidden');
      clearTimeout(backExitTimer);
      window.history.back();
      return;
    }
    lastBackPressAt = now;
    try {
      window.history.pushState({ parkleGuard: true }, '', window.location.href);
    } catch (_) {}
    if (toast) {
      toast.textContent = '뒤로가기 버튼을 한 번 더 누르면 종료됩니다.';
      toast.classList.remove('hidden');
      clearTimeout(backExitTimer);
      backExitTimer = setTimeout(() => {
        toast.classList.add('hidden');
      }, 2200);
    }
  });
}

// ===== Private Card Vault (PIN Lock + AES-GCM Local Encryption + 1-Year Cancel D-Day + One-Tap Copy) =====
const vaultState = {
  unlocked: false,
  pin: '',
  setupStep: 1, // 1: enter new PIN, 2: confirm PIN
  setupFirstPin: '',
  inputPin: '',
  error: '',
  data: {}, // { [cardId]: { issueDate, cardNumber, expiry, memo } }
  revealedIds: new Set(),
  editingId: null
};

function loadCardIssueDatesPublic() {
  try {
    return JSON.parse(localStorage.getItem('parkle_card_ddays') || '{}');
  } catch (_) {
    return {};
  }
}

function saveCardIssueDatesPublic(mapObj) {
  localStorage.setItem('parkle_card_ddays', JSON.stringify(mapObj));
}

function calcCancelDDayInfo(issueDateStr) {
  if (!issueDateStr || !/^\d{4}-\d{2}-\d{2}$/.test(issueDateStr)) return null;
  const [y, m, d] = issueDateStr.split('-').map(Number);
  // Exactly 365 days from issue date
  const cancelDate = new Date(y, m - 1, d + 365);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((cancelDate.getTime() - today.getTime()) / 86400000);
  const cancelStr = `${cancelDate.getFullYear()}.${String(cancelDate.getMonth() + 1).padStart(2, '0')}.${String(cancelDate.getDate()).padStart(2, '0')}`;
  let label = '';
  let cls = 'normal';
  if (diffDays > 0) {
    label = `D-${diffDays}`;
    cls = diffDays <= 30 ? 'urgent' : diffDays <= 90 ? 'soon' : 'normal';
  } else if (diffDays === 0) {
    label = 'D-Day';
    cls = 'urgent';
  } else {
    label = `D+${Math.abs(diffDays)}`;
    cls = 'urgent';
  }
  return { diffDays, cancelStr, label, cls };
}

function buildCardDDayPillHtml(cardId) {
  const dates = loadCardIssueDatesPublic();
  const info = calcCancelDDayInfo(dates[cardId]);
  if (!info) return '';
  return `<span class="vault-dday-pill ${info.cls}" title="발급일 +365일 해지일: ${info.cancelStr}">${info.label}</span>`;
}

async function hashVaultPin(pin, salt) {
  if (window.crypto && window.crypto.subtle) {
    const enc = new TextEncoder().encode(`${salt}:${pin}:parkle-vault`);
    const buf = await window.crypto.subtle.digest('SHA-256', enc);
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  return btoa(`${salt}:${pin}:parkle-vault`);
}

async function deriveVaultCryptoKey(pin, salt) {
  const enc = new TextEncoder();
  const baseKey = await window.crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveKey']);
  return window.crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: enc.encode(salt), iterations: 60000, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function encryptVaultPayload(obj, pin, salt) {
  const json = JSON.stringify(obj);
  if (window.crypto && window.crypto.subtle) {
    const key = await deriveVaultCryptoKey(pin, salt);
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const ct = await window.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(json));
    return JSON.stringify({
      v: 1,
      iv: Array.from(iv),
      ct: Array.from(new Uint8Array(ct))
    });
  }
  return JSON.stringify({ v: 0, b64: btoa(unescape(encodeURIComponent(json))) });
}

async function decryptVaultPayload(rawStr, pin, salt) {
  if (!rawStr) return {};
  const parsed = JSON.parse(rawStr);
  if (parsed.v === 1 && window.crypto && window.crypto.subtle) {
    const key = await deriveVaultCryptoKey(pin, salt);
    const iv = new Uint8Array(parsed.iv);
    const ct = new Uint8Array(parsed.ct);
    const plain = await window.crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct);
    return JSON.parse(new TextDecoder().decode(plain));
  }
  if (parsed.v === 0 && parsed.b64) {
    return JSON.parse(decodeURIComponent(escape(atob(parsed.b64))));
  }
  return {};
}

function getVaultMeta() {
  try {
    return JSON.parse(localStorage.getItem('parkle_vault_meta') || 'null');
  } catch (_) {
    return null;
  }
}

function lockCardVault(rerender = true) {
  vaultState.unlocked = false;
  vaultState.pin = '';
  vaultState.inputPin = '';
  vaultState.error = '';
  vaultState.data = {};
  vaultState.revealedIds.clear();
  vaultState.editingId = null;
  if (rerender) renderCardVault();
}

function formatCardNumberPretty(numStr) {
  const digits = String(numStr || '').replace(/\D/g, '').slice(0, 16);
  if (!digits) return '';
  if (digits.length === 15) {
    return `${digits.slice(0, 4)}-${digits.slice(4, 10)}-${digits.slice(10)}`;
  }
  return digits.replace(/(\d{4})(?=\d)/g, '$1-');
}

function maskCardNumber(numStr) {
  const digits = String(numStr || '').replace(/\D/g, '');
  if (digits.length < 4) return digits || '번호 미등록';
  const last4 = digits.slice(-4);
  return digits.length === 15 ? `•••• - •••••• - •${last4}` : `•••• - •••• - •••• - ${last4}`;
}

async function handleVaultPinDigit(digit) {
  if (vaultState.inputPin.length >= 4) return;
  vaultState.inputPin += digit;
  vaultState.error = '';
  renderCardVault();

  if (vaultState.inputPin.length < 4) return;

  const meta = getVaultMeta();
  if (!meta) {
    // First-time PIN setup
    if (vaultState.setupStep === 1) {
      vaultState.setupFirstPin = vaultState.inputPin;
      vaultState.inputPin = '';
      vaultState.setupStep = 2;
      renderCardVault();
      return;
    }
    if (vaultState.inputPin !== vaultState.setupFirstPin) {
      vaultState.error = '비밀번호가 일치하지 않습니다. 다시 설정해 주세요.';
      vaultState.setupStep = 1;
      vaultState.setupFirstPin = '';
      vaultState.inputPin = '';
      renderCardVault();
      return;
    }
    const salt = `s${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    const hash = await hashVaultPin(vaultState.inputPin, salt);
    localStorage.setItem('parkle_vault_meta', JSON.stringify({ salt, hash }));
    vaultState.pin = vaultState.inputPin;
    vaultState.inputPin = '';
    vaultState.setupStep = 1;
    vaultState.setupFirstPin = '';
    vaultState.unlocked = true;
    vaultState.data = {};
    const enc = await encryptVaultPayload(vaultState.data, vaultState.pin, salt);
    localStorage.setItem('parkle_vault_enc', enc);
    showToast('비밀번호 설정', '나만의 카드 관리가 활성화되었습니다.');
    renderCardVault();
    return;
  }

  // Unlock existing vault
  const entered = vaultState.inputPin;
  const hash = await hashVaultPin(entered, meta.salt);
  if (hash !== meta.hash) {
    vaultState.error = '비밀번호가 틀렸습니다.';
    vaultState.inputPin = '';
    renderCardVault();
    return;
  }

  try {
    const encStr = localStorage.getItem('parkle_vault_enc') || '';
    vaultState.data = encStr ? await decryptVaultPayload(encStr, entered, meta.salt) : {};
    vaultState.pin = entered;
    vaultState.inputPin = '';
    vaultState.unlocked = true;
    renderCardVault();
  } catch (_) {
    vaultState.error = '데이터 복호화 오류가 발생했습니다.';
    vaultState.inputPin = '';
    renderCardVault();
  }
}

async function saveVaultCardEntry(cardId, entry) {
  const meta = getVaultMeta();
  if (!meta || !vaultState.unlocked || !vaultState.pin) return;
  vaultState.data[cardId] = entry;
  const enc = await encryptVaultPayload(vaultState.data, vaultState.pin, meta.salt);
  localStorage.setItem('parkle_vault_enc', enc);

  // Sync non-sensitive issueDate for D-Day badge on '내 카드 혜택'
  const pub = loadCardIssueDatesPublic();
  if (entry.issueDate) pub[cardId] = entry.issueDate;
  else delete pub[cardId];
  saveCardIssueDatesPublic(pub);

  vaultState.editingId = null;
  renderMyCardBenefits();
  renderCardVault();
  showToast('저장 완료', '카드 정보가 기기에 암호화 저장되었습니다.');
}

function renderCardVault() {
  const container = $('cardSubVault');
  if (!container) return;
  const meta = getVaultMeta();

  if (!vaultState.unlocked) {
    const title = !meta
      ? vaultState.setupStep === 1
        ? '내 카드 관리 비밀번호 설정'
        : '비밀번호를 한 번 더 입력해 주세요'
      : '내 카드 관리 잠금 해제';
    const sub = !meta
      ? '카드번호와 발급일은 이 기기에만 암호화 저장됩니다.'
      : '4자리 비밀번호를 입력하면 카드번호·해지 D-Day를 볼 수 있습니다.';

    const dots = [0, 1, 2, 3]
      .map((i) => `<span class="vault-pin-dot${i < vaultState.inputPin.length ? ' filled' : ''}"></span>`)
      .join('');

    container.innerHTML = `
      <div class="vault-top-bar">
        <button type="button" class="vault-lock-btn" id="vaultBackBtn">← 돌아가기</button>
        <span class="vault-top-info">나만 보기</span>
      </div>
      <div class="vault-lock-card">
        <div class="vault-lock-ico">🔒</div>
        <div class="vault-lock-title">${title}</div>
        <div class="vault-lock-sub">${sub}</div>
        <div class="vault-pin-dots">${dots}</div>
        <div class="vault-pin-error">${vaultState.error || ''}</div>
        <div class="vault-keypad">
          ${[1, 2, 3, 4, 5, 6, 7, 8, 9]
            .map((n) => `<button type="button" class="vault-key" data-vkey="${n}">${n}</button>`)
            .join('')}
          <button type="button" class="vault-key sub" data-vkey="clear">초기화</button>
          <button type="button" class="vault-key" data-vkey="0">0</button>
          <button type="button" class="vault-key sub" data-vkey="back">⌫</button>
        </div>
        ${
          meta
            ? `<button type="button" class="vault-reset-link" id="vaultForgotBtn">비밀번호·저장데이터 초기화</button>`
            : ''
        }
      </div>
    `;

    container.querySelectorAll('[data-vkey]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.dataset.vkey;
        if (k === 'clear') {
          vaultState.inputPin = '';
          vaultState.error = '';
          renderCardVault();
        } else if (k === 'back') {
          vaultState.inputPin = vaultState.inputPin.slice(0, -1);
          renderCardVault();
        } else {
          handleVaultPinDigit(k);
        }
      });
    });

    const backBtn = $('vaultBackBtn');
    if (backBtn) {
      backBtn.addEventListener('click', () => {
        lockCardVault(false);
        if ($('cardSubVault')) $('cardSubVault').classList.add('hidden');
        if ($('cardSubBenefits')) $('cardSubBenefits').classList.remove('hidden');
      });
    }

    const forgotBtn = $('vaultForgotBtn');
    if (forgotBtn) {
      forgotBtn.addEventListener('click', () => {
        if (window.confirm('저장된 카드번호와 비밀번호를 모두 초기화할까요?')) {
          localStorage.removeItem('parkle_vault_meta');
          localStorage.removeItem('parkle_vault_enc');
          localStorage.removeItem('parkle_card_ddays');
          lockCardVault(false);
          renderMyCardBenefits();
          renderCardVault();
          showToast('초기화 완료', '새 비밀번호를 설정해 주세요.');
        }
      });
    }
    return;
  }

  // Unlocked view
  const orderedCards = getOrderedMyCards();
  container.innerHTML = `
    <div class="vault-top-bar">
      <button type="button" class="vault-lock-btn" id="vaultBackUnlockedBtn">← 돌아가기</button>
      <button type="button" class="vault-lock-btn" id="vaultLockNowBtn">🔒 잠그기</button>
    </div>
    <div class="vault-card-list">
      ${orderedCards
        .map((c) => {
          const entry = vaultState.data[c.id] || {};
          const dday = calcCancelDDayInfo(entry.issueDate);
          const hasNum = Boolean(entry.cardNumber && entry.cardNumber.replace(/\D/g, '').length >= 4);
          const isRevealed = vaultState.revealedIds.has(c.id);
          const isEditing = vaultState.editingId === c.id;
          const displayNum = hasNum
            ? isRevealed
              ? formatCardNumberPretty(entry.cardNumber)
              : maskCardNumber(entry.cardNumber)
            : '카드번호 미등록';

          return `
            <article class="vault-card-item">
              <div class="vault-card-head">
                <div class="toss-card-art">${buildCardArtSvg(c.id)}</div>
                <div class="vault-card-info">
                  <div class="vault-card-name-row">
                    <span class="vault-card-name">${c.name}</span>
                    ${dday ? `<span class="vault-dday-pill ${dday.cls}">${dday.label}</span>` : ''}
                  </div>
                  <div class="vault-card-sub">
                    ${
                      dday
                        ? `발급 ${entry.issueDate.replace(/-/g, '.')} · 365일 해지일 ${dday.cancelStr}`
                        : '발급일을 입력하면 +365일 해지 D-Day가 표시됩니다'
                    }
                  </div>
                </div>
                <button type="button" class="vault-edit-toggle" data-vedit="${c.id}">${isEditing ? '닫기' : '입력·수정'}</button>
              </div>

              ${
                !isEditing
                  ? `
                <div class="vault-num-box">
                  <span class="vault-num-text">${displayNum}</span>
                  ${
                    hasNum
                      ? `<div class="vault-num-actions">
                          <button type="button" class="vault-eye-btn" data-veye="${c.id}">${isRevealed ? '숨김' : '보기'}</button>
                          <button type="button" class="vault-copy-btn" data-vcopy="${c.id}">번호 복사</button>
                        </div>`
                      : ''
                  }
                </div>
                ${
                  entry.expiry || entry.cvc || entry.memo
                    ? `<div class="vault-meta-line">
                        ${entry.expiry ? `<span>유효기간 ${entry.expiry}</span>` : ''}
                        ${entry.cvc ? `<span>CVC ${isRevealed ? entry.cvc : '•••'}</span>` : ''}
                        ${entry.memo ? `<span>${entry.memo}</span>` : ''}
                      </div>`
                    : ''
                }
              `
                  : `
                <form class="vault-edit-form" data-vform="${c.id}">
                  <div class="vault-field">
                    <label>카드번호 (숫자만 입력해도 자동 정리)</label>
                    <input type="text" name="cardNumber" inputmode="numeric" maxlength="19" placeholder="0000-0000-0000-0000" value="${formatCardNumberPretty(entry.cardNumber || '')}" autocomplete="off" />
                  </div>
                  <div class="vault-field-row">
                    <div class="vault-field">
                      <label>유효기간 (MM/YY)</label>
                      <input type="text" name="expiry" maxlength="5" placeholder="08/30" value="${entry.expiry || ''}" autocomplete="off" />
                    </div>
                    <div class="vault-field">
                      <label>CVC / CID (3~4자리)</label>
                      <input type="text" name="cvc" inputmode="numeric" maxlength="4" placeholder="123" value="${entry.cvc || ''}" autocomplete="off" />
                    </div>
                  </div>
                  <div class="vault-field-row">
                    <div class="vault-field">
                      <label>발급일 (+365일 해지 D-Day 기준)</label>
                      <input type="date" name="issueDate" value="${entry.issueDate || ''}" />
                    </div>
                    <div class="vault-field">
                      <label>메모 (선택)</label>
                      <input type="text" name="memo" maxlength="40" placeholder="예: 결제일 14일" value="${entry.memo || ''}" autocomplete="off" />
                    </div>
                  </div>
                  <div class="vault-form-btns">
                    <button type="button" class="vault-cancel-btn" data-vcancel>취소</button>
                    <button type="submit" class="vault-save-btn">저장</button>
                  </div>
                </form>
              `
              }
            </article>
          `;
        })
        .join('')}
    </div>
  `;

  const lockBtn = $('vaultLockNowBtn');
  if (lockBtn) lockBtn.addEventListener('click', () => lockCardVault(true));
  const backUnlockedBtn = $('vaultBackUnlockedBtn');
  if (backUnlockedBtn) {
    backUnlockedBtn.addEventListener('click', () => {
      lockCardVault(false);
      if ($('cardSubVault')) $('cardSubVault').classList.add('hidden');
      if ($('cardSubBenefits')) $('cardSubBenefits').classList.remove('hidden');
    });
  }

  container.querySelectorAll('[data-vedit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.vedit;
      vaultState.editingId = vaultState.editingId === id ? null : id;
      renderCardVault();
    });
  });

  container.querySelectorAll('[data-veye]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.veye;
      if (vaultState.revealedIds.has(id)) vaultState.revealedIds.delete(id);
      else vaultState.revealedIds.add(id);
      renderCardVault();
    });
  });

  container.querySelectorAll('[data-vcopy]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.vcopy;
      const digits = String((vaultState.data[id] && vaultState.data[id].cardNumber) || '').replace(/\D/g, '');
      if (!digits) return;
      try {
        await navigator.clipboard.writeText(digits);
      } catch (_) {
        const ta = document.createElement('textarea');
        ta.value = digits;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      const orig = btn.textContent;
      btn.textContent = '복사됨 ✓';
      setTimeout(() => { btn.textContent = orig; }, 1400);
      showToast('복사 완료', '카드번호가 클립보드에 복사되었습니다.');
    });
  });

  container.querySelectorAll('[data-vcancel]').forEach((btn) => {
    btn.addEventListener('click', () => {
      vaultState.editingId = null;
      renderCardVault();
    });
  });

  container.querySelectorAll('[data-vform]').forEach((form) => {
    const numInp = form.querySelector('input[name="cardNumber"]');
    if (numInp) {
      numInp.addEventListener('input', () => {
        numInp.value = formatCardNumberPretty(numInp.value);
      });
    }
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = form.dataset.vform;
      const fd = new FormData(form);
      await saveVaultCardEntry(id, {
        cardNumber: String(fd.get('cardNumber') || '').replace(/\D/g, '').slice(0, 16),
        issueDate: String(fd.get('issueDate') || '').trim(),
        expiry: String(fd.get('expiry') || '').trim(),
        cvc: String(fd.get('cvc') || '').replace(/\D/g, '').slice(0, 4),
        memo: String(fd.get('memo') || '').trim()
      });
    });
  });
}

// Allow typing PIN digits on desktop keyboard when vault lock screen is visible
document.addEventListener('keydown', (e) => {
  const vaultPane = $('cardSubVault');
  const cardsTab = $('tab-cards');
  if (!vaultPane || !cardsTab || !cardsTab.classList.contains('active') || vaultPane.classList.contains('hidden')) return;
  if (vaultState.unlocked) return;
  if (/^[0-9]$/.test(e.key)) {
    handleVaultPinDigit(e.key);
  } else if (e.key === 'Backspace') {
    vaultState.inputPin = vaultState.inputPin.slice(0, -1);
    renderCardVault();
  }
});

// Parked Car Location Saver & Live Timer
function loadParkedCar() {
  try {
    const raw = localStorage.getItem('parkle_parked_car');
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null;
  }
}

function renderParkedCarUI() {
  const parked = loadParkedCar();
  const pill = $('parkedCarPill');
  const pillText = $('parkedCarPillText');
  const emptyBox = $('parkedCarEmpty');
  const activeBox = $('parkedCarActive');

  if (!parked) {
    if (pill) pill.classList.add('hidden');
    if (emptyBox) emptyBox.classList.remove('hidden');
    if (activeBox) activeBox.classList.add('hidden');
    return;
  }

  const elapsedMins = Math.max(0, Math.floor((Date.now() - parked.ts) / 60000));
  const elapsedStr = formatDuration(elapsedMins);
  const spotText = parked.spot || '주차 위치 저장됨';

  if (pill && pillText) {
    pillText.textContent = `${parked.spot ? `${parked.spot} · ` : ''}${elapsedStr} 경과`;
    pill.classList.remove('hidden');
  }
  if (emptyBox) emptyBox.classList.add('hidden');
  if (activeBox) activeBox.classList.remove('hidden');
  if ($('parkedElapsedBadge')) $('parkedElapsedBadge').textContent = `${elapsedStr} 경과`;
  if ($('parkedSpotLabel')) $('parkedSpotLabel').textContent = spotText;
  if ($('parkedTimeLabel')) {
    const d = new Date(parked.ts);
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    $('parkedTimeLabel').textContent = `${hh}:${mm} 입차`;
  }
  if ($('navParkedCarBtn')) {
    $('navParkedCarBtn').href = `https://map.kakao.com/link/to/${encodeURIComponent(`내 차 (${spotText})`)},${parked.lat},${parked.lng}`;
  }
  if ($('parkedEstFeeLabel') && window.STATIC_PARKING_ENGINE) {
    const calcMins = Math.max(10, elapsedMins);
    const res = window.STATIC_PARKING_ENGINE.calculateFee({
      tierKey: (state.calcLot && state.calcLot.tier) || 'tier2',
      minutes: calcMins,
      discountId: state.calcDiscountId || 'none',
      firstHourFree: Boolean(state.calcLot && state.calcLot.firstHourFree)
    });
    $('parkedEstFeeLabel').textContent = `예상 공영주차 요금: ${formatWon(res.finalFee)} (현재 계산기 기준)`;
  }
}

function initParkedCarFeature() {
  const saveBtn = $('saveParkedCarBtn');
  const clearBtn = $('clearParkedCarBtn');
  const focusBtn = $('focusParkedCarBtn');
  const pill = $('parkedCarPill');

  if (saveBtn) {
    saveBtn.addEventListener('click', () => {
      const spot = $('parkedSpotInput') ? $('parkedSpotInput').value.trim() : '';
      const commitSave = (lat, lng) => {
        localStorage.setItem('parkle_parked_car', JSON.stringify({ lat, lng, spot, ts: Date.now() }));
        if ($('parkedSpotInput')) $('parkedSpotInput').value = '';
        renderParkedCarUI();
        showToast('주차 저장', spot ? `'${spot}' 위치가 저장되었습니다.` : '현재 주차 위치가 저장되었습니다.');
      };
      const fallbackCenter = () => {
        if (mapProvider === 'kakao' && kakaoMap) {
          const c = kakaoMap.getCenter();
          return [c.getLat(), c.getLng()];
        }
        if (map) {
          const c = map.getCenter();
          return [c.lat, c.lng];
        }
        return [37.2725, 127.0185];
      };
      if ('geolocation' in navigator) {
        navigator.geolocation.getCurrentPosition(
          (pos) => commitSave(pos.coords.latitude, pos.coords.longitude),
          () => {
            const [lat, lng] = fallbackCenter();
            commitSave(lat, lng);
          },
          { enableHighAccuracy: true, timeout: 3000, maximumAge: 30000 }
        );
      } else {
        const [lat, lng] = fallbackCenter();
        commitSave(lat, lng);
      }
    });
  }

  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      localStorage.removeItem('parkle_parked_car');
      renderParkedCarUI();
      showToast('출차 완료', '주차 기록을 종료했습니다.');
    });
  }

  const jumpToParked = () => {
    const parked = loadParkedCar();
    if (!parked) return;
    switchTab('lots');
    setFocusPoint({
      type: 'gps',
      name: `🚗 내 차 (${parked.spot || '주차 위치'})`,
      address: `${formatDuration(Math.max(0, Math.floor((Date.now() - parked.ts) / 60000)))} 경과`,
      lat: parked.lat,
      lng: parked.lng
    });
  };

  if (focusBtn) focusBtn.addEventListener('click', jumpToParked);
  if (pill) {
    pill.addEventListener('click', () => switchTab('calc'));
  }

  renderParkedCarUI();
  setInterval(renderParkedCarUI, 30000);
}

// Bootstrap
(async () => {
  if (window.__PARKLE_BLOCKED__) return;
  // Detect installed Android App (TWA / standalone) and hide web-only download button
  const isNativeApp =
    (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
    window.navigator.standalone === true ||
    String(document.referrer || '').startsWith('android-app://');
  if (isNativeApp) document.body.classList.add('is-native-app');

  initPwaSupport();
  initBackButtonExitGuard();
  initEvents();
  initParkedCarFeature();
  renderFavoritesList();
  renderOnlineCardList();
  renderMyCardBenefits();
  renderAlertLogs();
  ensureOnnuriLoaded();
  const cfg = await loadApiConfig();
  await initMapWithConfig(cfg.kakaoJsKey || '');
  autoLocateOnStartup();
  await fetchParkingData(false);
  setInterval(() => fetchParkingData(true), 10000);
})();
