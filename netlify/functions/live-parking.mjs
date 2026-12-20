// Netlify Function: Live Gyeonggi / Suwon Public Parking Availability Proxy
// Endpoint: /api/live-parking?laeId=31010

function extractXmlItems(xml) {
  const items = [];
  const itemMatches = String(xml || '').match(/<item\b[^>]*>[\s\S]*?<\/item>/gi) || [];
  for (const block of itemMatches) {
    const obj = {};
    const fieldRe = /<([a-zA-Z0-9_]+)>([\s\S]*?)<\/\1>/g;
    let m;
    while ((m = fieldRe.exec(block)) !== null) {
      obj[m[1]] = m[2].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim();
    }
    items.push(obj);
  }
  return items;
}

function parseLiveResponse(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed) return { items: [], message: 'empty' };
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const j = JSON.parse(trimmed);
      const list =
        j?.response?.body?.items?.item ||
        j?.body?.items ||
        j?.items ||
        (Array.isArray(j) ? j : []);
      return { items: Array.isArray(list) ? list : [list].filter(Boolean), message: j?.response?.header?.resultMsg || '' };
    } catch (_) {}
  }
  const msgMatch = trimmed.match(/<resultMsg>([\s\S]*?)<\/resultMsg>/i);
  return { items: extractXmlItems(trimmed), message: msgMatch ? msgMatch[1].trim() : '' };
}

function normalizeLiveLots(availItems, infoItems) {
  const infoById = new Map();
  for (const it of infoItems) {
    const id = it.pkltId || it.prkplceNo || it.parkingId || it.id || '';
    if (id) infoById.set(String(id), it);
  }

  const lots = [];
  for (const it of availItems) {
    const id = String(it.pkltId || it.prkplceNo || it.parkingId || it.id || '');
    const info = infoById.get(id) || {};
    const name = it.pkltNm || it.prkplceNm || info.pkltNm || info.prkplceNm || '';
    const lat = Number(it.lat || it.yCrdn || info.lat || info.yCrdn || 0);
    const lng = Number(it.lng || it.lon || it.xCrdn || info.lng || info.lon || info.xCrdn || 0);

    const total = Number(
      it.totPrkCnt ?? it.prkcmprt ?? it.totalCnt ?? info.totPrkCnt ?? info.prkcmprt ?? 0
    );
    let avail = Number(
      it.avblPrkCnt ?? it.ableCnt ?? it.availCnt ?? it.rmnPrkCnt ?? -1
    );
    if (avail < 0 && total > 0 && (it.nowPrkVhclCnt !== undefined || it.curPrkCnt !== undefined)) {
      const used = Number(it.nowPrkVhclCnt ?? it.curPrkCnt ?? 0);
      if (Number.isFinite(used)) avail = Math.max(0, total - used);
    }

    if (!name && (!lat || !lng)) continue;
    if (!Number.isFinite(avail) || avail < 0) continue;

    lots.push({
      id: id ? `GITS-${id}` : `GITS-${name}`,
      name,
      lat,
      lng,
      totalSpaces: Number.isFinite(total) && total > 0 ? total : avail,
      availableSpaces: avail,
      address: it.rdnmadr || it.lnmadr || info.rdnmadr || info.lnmadr || ''
    });
  }
  return lots;
}

export default async (req) => {
  const url = new URL(req.url);
  const laeId = url.searchParams.get('laeId') || '31010'; // 31010 = 수원시
  const serviceKey =
    (typeof Netlify !== 'undefined' && Netlify.env && Netlify.env.get('GG_GITS_API_KEY')) ||
    process.env.GG_GITS_API_KEY ||
    'd92654367d571f1481af2da1fcf9cd9c30fb8c';

  const availUrl = `https://openapigits.gg.go.kr/api/rest/getParkingPlaceAvailabilityInfoList?serviceKey=${encodeURIComponent(serviceKey)}&laeId=${encodeURIComponent(laeId)}`;
  const infoUrl = `https://openapigits.gg.go.kr/api/rest/getParkingPlaceInfoList?serviceKey=${encodeURIComponent(serviceKey)}&laeId=${encodeURIComponent(laeId)}`;

  try {
    const [availRes, infoRes] = await Promise.all([
      fetch(availUrl, { signal: AbortSignal.timeout(5000) }),
      fetch(infoUrl, { signal: AbortSignal.timeout(5000) }).catch(() => null)
    ]);

    const availText = availRes.ok ? await availRes.text() : '';
    const infoText = infoRes && infoRes.ok ? await infoRes.text() : '';

    const parsedAvail = parseLiveResponse(availText);
    const parsedInfo = parseLiveResponse(infoText);
    const lots = normalizeLiveLots(parsedAvail.items, parsedInfo.items);

    return Response.json(
      {
        ok: lots.length > 0,
        mode: lots.length > 0 ? 'live_api' : 'pending_approval',
        sourceLabel: '경기도 교통정보센터 실시간 API',
        lastSync: new Date().toISOString(),
        message: parsedAvail.message || (lots.length > 0 ? 'OK' : '인증키 승인 대기 중'),
        lots
      },
      {
        headers: {
          'Cache-Control': 'public, max-age=30'
        }
      }
    );
  } catch (err) {
    return Response.json(
      {
        ok: false,
        mode: 'unavailable',
        sourceLabel: '경기도 교통정보센터 실시간 API',
        lastSync: new Date().toISOString(),
        message: err.message || 'API 호출 실패',
        lots: []
      },
      { status: 200 }
    );
  }
};

export const config = {
  path: '/api/live-parking'
};
