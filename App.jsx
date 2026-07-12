import React, { useState, useMemo, useEffect, useRef, useCallback } from "react";
import {
  Heart, MapPin, Clock, Search, Settings2, X, Trophy, ArrowLeft,
  Store, Route as RouteIcon, Phone, Info, Check, Sparkles, AlertTriangle,
} from "lucide-react";

/* ----------------------------- 네이버 지도 설정 ----------------------------- */

const NAVER_CLIENT_ID = "vwjrwmzjff";
const DEFAULT_CENTER = { lat: 37.5665, lng: 126.978 }; // 서울시청 (위치 권한 거부 시 기본값)

/* ----------------------------- 목(mock) 가게 데이터 ----------------------------- */
/* 위치는 실제 지명 기준 근사 좌표입니다. 영업시간·복권 종류·당첨이력은
   데모용 가상 데이터이며, 실제 서비스에서는 직접 수집한 데이터로 교체해야 합니다. */

const REGIONS = ["전체", "서울", "부산", "대구", "인천"];

const SHOPS = [
  { id: 1, region: "서울", name: "행운복권 강남점", addr: "서울 강남구 테헤란로 152", lat: 37.5006, lng: 127.0364,
    open: "09:00", close: "23:00", closedDay: null, tel: "02-521-1234",
    types: ["로또6/45", "연금복권520", "스피또"], wins: [{ rank: "1등", when: "2024.11" }, { rank: "2등", when: "2025.03" }] },
  { id: 2, region: "서울", name: "종로대박마트", addr: "서울 종로구 종로 34", lat: 37.5704, lng: 126.991,
    open: "08:00", close: "22:00", closedDay: "일", tel: "02-733-5678",
    types: ["로또6/45", "연금복권520"], wins: [{ rank: "1등", when: "2023.06" }] },
  { id: 3, region: "서울", name: "홍대별빛복권방", addr: "서울 마포구 양화로 45", lat: 37.5563, lng: 126.9236,
    open: "10:00", close: "24:00", closedDay: null, tel: "02-334-9911",
    types: ["로또6/45", "스피또", "토토"], wins: [] },
  { id: 4, region: "서울", name: "잠실행운센터", addr: "서울 송파구 올림픽로 25", lat: 37.5133, lng: 127.1,
    open: "09:00", close: "21:00", closedDay: "월", tel: "02-421-7890",
    types: ["로또6/45"], wins: [{ rank: "1등", when: "2022.09" }] },
  { id: 5, region: "부산", name: "해운대금복상회", addr: "부산 해운대구 해운대해변로 10", lat: 35.1587, lng: 129.1604,
    open: "08:30", close: "22:30", closedDay: null, tel: "051-742-3344",
    types: ["로또6/45", "연금복권520", "스피또"], wins: [{ rank: "1등", when: "2025.01" }] },
  { id: 6, region: "부산", name: "서면대운복권", addr: "부산 부산진구 서면로 20", lat: 35.1579, lng: 129.0594,
    open: "09:00", close: "22:00", closedDay: null, tel: "051-808-2233",
    types: ["로또6/45", "토토"], wins: [] },
  { id: 7, region: "대구", name: "동성로백만복권", addr: "대구 중구 동성로 5", lat: 35.8688, lng: 128.594,
    open: "09:00", close: "21:30", closedDay: "일", tel: "053-421-6677",
    types: ["로또6/45", "연금복권520"], wins: [{ rank: "2등", when: "2024.05" }] },
  { id: 8, region: "인천", name: "구월동복주머니", addr: "인천 남동구 구월로 12", lat: 37.4483, lng: 126.7052,
    open: "08:00", close: "23:00", closedDay: null, tel: "032-467-9900",
    types: ["로또6/45", "스피또"], wins: [] },
  { id: 9, region: "인천", name: "송도바다행운점", addr: "인천 연수구 송도과학로 30", lat: 37.3894, lng: 126.6564,
    open: "10:00", close: "22:00", closedDay: "화", tel: "032-833-1122",
    types: ["로또6/45", "연금복권520", "토토"], wins: [{ rank: "1등", when: "2023.12" }] },
];

/* ----------------------------- 유틸 함수 ----------------------------- */

function isOpenNow(shop) {
  const now = new Date();
  const dayNames = ["일", "월", "화", "수", "목", "금", "토"];
  if (shop.closedDay && dayNames[now.getDay()] === shop.closedDay) return false;
  const cur = now.getHours() * 60 + now.getMinutes();
  const [oh, om] = shop.open.split(":").map(Number);
  const [ch, cm] = shop.close.split(":").map(Number);
  return cur >= oh * 60 + om && cur <= ch * 60 + cm;
}

// 하버사인 거리 (km)
function haversine(a, b) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const la1 = (a.lat * Math.PI) / 180;
  const la2 = (b.lat * Math.PI) / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

function nearestNeighborRoute(start, points) {
  const remaining = [...points];
  const order = [];
  let current = start;
  while (remaining.length) {
    let bestIdx = 0;
    let bestDist = Infinity;
    remaining.forEach((p, i) => {
      const d = haversine(current, p);
      if (d < bestDist) { bestDist = d; bestIdx = i; }
    });
    const next = remaining.splice(bestIdx, 1)[0];
    order.push({ ...next, legDist: bestDist });
    current = next;
  }
  return order;
}

function pouchIconHtml(filled, size, numberLabel) {
  const fill = filled ? "#E8A93B" : "#ffffff";
  const dot = filled ? "#C93838" : "#E8A93B";
  return `
    <div style="position:relative;width:${size}px;height:${size}px;">
      <svg viewBox="0 0 24 24" width="${size}" height="${size}">
        <path d="M12 2c-.9 0-1.6.6-1.9 1.4L9 6.2C5.6 6.9 3 9.9 3 13.5 3 18.2 6.8 22 11.5 22h1C17.2 22 21 18.2 21 13.5c0-3.6-2.6-6.6-6-7.3l-1.1-2.8C13.6 2.6 12.9 2 12 2z"
          fill="${fill}" stroke="#C93838" stroke-width="1.6"/>
        <circle cx="12" cy="14" r="2.6" fill="${dot}"/>
      </svg>
      ${numberLabel ? `<span style="position:absolute;top:-4px;right:-4px;background:#1E3A5F;color:#fff;font-size:9px;font-weight:700;border-radius:9999px;width:16px;height:16px;display:flex;align-items:center;justify-content:center;">${numberLabel}</span>` : ""}
    </div>`;
}

/* ----------------------------- 네이버 지도 스크립트 로더 훅 ----------------------------- */

function useNaverMapsScript() {
  const [status, setStatus] = useState("loading"); // loading | ready | error

  useEffect(() => {
    if (window.naver && window.naver.maps) {
      setStatus("ready");
      return;
    }
    const existing = document.getElementById("naver-maps-sdk");
    if (existing) {
      existing.addEventListener("load", () => setStatus("ready"));
      existing.addEventListener("error", () => setStatus("error"));
      return;
    }
    const script = document.createElement("script");
    script.id = "naver-maps-sdk";
    script.src = `https://oapi.map.naver.com/openapi/v3/maps.js?ncpClientId=${NAVER_CLIENT_ID}&submodules=geocoder`;
    script.async = true;
    script.onload = () => {
      // 인증 실패 시에도 스크립트 자체는 로드되지만 window.naver.maps.Map 생성 시 오류가 남
      if (window.naver && window.naver.maps) setStatus("ready");
      else setStatus("error");
    };
    script.onerror = () => setStatus("error");
    document.head.appendChild(script);

    // 네이버 지도 인증 실패 시 전역으로 alert를 띄우는 콜백을 가로채 상태만 갱신
    window.navermap_authFailure = () => setStatus("error");

    return () => {};
  }, []);

  return status;
}

/* ----------------------------- 실제 네이버 지도 컴포넌트 ----------------------------- */

function NaverMap({ status, center, zoom = 14, shops = [], favorites = [], onMarkerClick, userLoc, routeMode = false, height }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef([]);
  const polylineRef = useRef(null);

  const clearOverlays = () => {
    markersRef.current.forEach((m) => m.setMap(null));
    markersRef.current = [];
    if (polylineRef.current) { polylineRef.current.setMap(null); polylineRef.current = null; }
  };

  useEffect(() => {
    if (status !== "ready" || !containerRef.current) return;
    const { naver } = window;
    if (!mapRef.current) {
      mapRef.current = new naver.maps.Map(containerRef.current, {
        center: new naver.maps.LatLng(center.lat, center.lng),
        zoom,
        zoomControl: true,
        zoomControlOptions: { position: naver.maps.Position.TOP_RIGHT },
      });
    } else {
      mapRef.current.setCenter(new naver.maps.LatLng(center.lat, center.lng));
      mapRef.current.setZoom(zoom);
    }

    clearOverlays();
    const { naver: nv } = window;
    const map = mapRef.current;

    if (userLoc) {
      const um = new nv.maps.Marker({
        position: new nv.maps.LatLng(userLoc.lat, userLoc.lng),
        map,
        icon: {
          content: `<div style="width:16px;height:16px;border-radius:9999px;background:#2F7A4F;border:4px solid rgba(47,122,79,0.25);"></div>`,
          anchor: new nv.maps.Point(8, 8),
        },
      });
      markersRef.current.push(um);
    }

    const path = userLoc ? [new nv.maps.LatLng(userLoc.lat, userLoc.lng)] : [];

    shops.forEach((s, i) => {
      const marker = new nv.maps.Marker({
        position: new nv.maps.LatLng(s.lat, s.lng),
        map,
        icon: {
          content: pouchIconHtml(favorites.includes(s.id), routeMode ? 28 : 26, routeMode ? i + 1 : null),
          anchor: new nv.maps.Point(routeMode ? 14 : 13, routeMode ? 28 : 26),
        },
      });
      if (onMarkerClick) {
        nv.maps.Event.addListener(marker, "click", () => onMarkerClick(s));
      }
      markersRef.current.push(marker);
      if (routeMode) path.push(new nv.maps.LatLng(s.lat, s.lng));
    });

    if (routeMode && path.length > 1) {
      polylineRef.current = new nv.maps.Polyline({
        map,
        path,
        strokeColor: "#C93838",
        strokeWeight: 3,
        strokeStyle: "shortdash",
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, center.lat, center.lng, zoom, JSON.stringify(shops.map((s) => s.id)), JSON.stringify(favorites), routeMode, userLoc && userLoc.lat, userLoc && userLoc.lng]);

  if (status === "error") {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-3xl bg-[#F3EFDF] border-2 border-[#EFE7D3] text-center px-4" style={{ height }}>
        <AlertTriangle size={28} className="text-[#C93838]" />
        <p className="text-[13px] text-[#7A7462] leading-relaxed">
          네이버 지도를 불러오지 못했어요.<br />
          Client ID가 올바른지, 콘솔의 <b>Web 서비스 URL</b>에 지금 이 주소가 등록되어 있는지 확인해주세요.
        </p>
      </div>
    );
  }

  return (
    <div className="relative rounded-3xl overflow-hidden border-2 border-[#EFE7D3]" style={{ height }}>
      <div ref={containerRef} className="w-full h-full" />
      {status === "loading" && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#F3EFDF] text-[#9B9483] text-[13px]">
          지도를 불러오는 중...
        </div>
      )}
    </div>
  );
}

/* ----------------------------- 작은 UI 컴포넌트 ----------------------------- */

function Badge({ children, tone = "gold" }) {
  const tones = {
    gold: "bg-[#FFF3D9] text-[#8A5B00]",
    red: "bg-[#FCE7E7] text-[#C93838]",
    green: "bg-[#E4F3E9] text-[#2F7A4F]",
    gray: "bg-[#F0EEE8] text-[#6B6B6B]",
    navy: "bg-[#E7EEF5] text-[#1E3A5F]",
  };
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-bold ${tones[tone]}`}>
      {children}
    </span>
  );
}

/* ----------------------------- 메인 앱 ----------------------------- */

export default function CatchLuckApp() {
  const mapStatus = useNaverMapsScript();
  const [tab, setTab] = useState("map");
  const [easy, setEasy] = useState(false);
  const [region, setRegion] = useState("전체");
  const [query, setQuery] = useState("");
  const [favorites, setFavorites] = useState([1, 5]);
  const [selected, setSelected] = useState(null);
  const [userLoc, setUserLoc] = useState(null);

  useEffect(() => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => setUserLoc({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => setUserLoc(null),
      { timeout: 4000 }
    );
  }, []);

  const effectiveUserLoc = userLoc || DEFAULT_CENTER;

  const filtered = useMemo(() => {
    return SHOPS.filter((s) => {
      const inRegion = region === "전체" || s.region === region;
      const q = query.trim();
      const inQuery = !q || s.name.includes(q) || s.addr.includes(q);
      return inRegion && inQuery;
    });
  }, [region, query]);

  const mapCenter = useMemo(() => {
    if (filtered.length === 0) return effectiveUserLoc;
    if (region === "전체") return effectiveUserLoc;
    const lat = filtered.reduce((s, x) => s + x.lat, 0) / filtered.length;
    const lng = filtered.reduce((s, x) => s + x.lng, 0) / filtered.length;
    return { lat, lng };
  }, [filtered, region, effectiveUserLoc]);

  const toggleFav = (id) => setFavorites((f) => (f.includes(id) ? f.filter((x) => x !== id) : [...f, id]));

  const favShops = SHOPS.filter((s) => favorites.includes(s.id));
  const favByRegion = useMemo(() => {
    const groups = {};
    favShops.forEach((s) => { groups[s.region] = groups[s.region] || []; groups[s.region].push(s); });
    return groups;
  }, [favShops]);

  const fontScale = easy ? "text-[19px]" : "text-[15px]";

  return (
    <div className={`w-full h-full min-h-[760px] flex flex-col bg-[#FFFBF2] font-body ${fontScale}`}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Black+Han+Sans&family=Noto+Sans+KR:wght@400;500;700;900&display=swap');
        .font-display { font-family: 'Black Han Sans', 'Noto Sans KR', sans-serif; }
        .font-body { font-family: 'Noto Sans KR', sans-serif; }
      `}</style>

      <header className="sticky top-0 z-20 bg-[#FFFBF2]/95 backdrop-blur border-b border-[#EFE7D3] px-4 pt-4 pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div dangerouslySetInnerHTML={{ __html: pouchIconHtml(true, easy ? 34 : 28) }} />
            <h1 className={`font-display text-[#C93838] ${easy ? "text-[28px]" : "text-[22px]"}`}>캐치행운</h1>
          </div>
          <button
            onClick={() => setEasy((v) => !v)}
            className={`flex items-center gap-1.5 rounded-full border-2 ${
              easy ? "bg-[#1E3A5F] border-[#1E3A5F] text-white" : "bg-white border-[#E0D9C4] text-[#1E3A5F]"
            } px-3 py-1.5 font-bold`}
          >
            <Settings2 size={easy ? 20 : 16} />
            {easy ? "쉬운모드 켜짐" : "쉬운모드"}
          </button>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto pb-24">
        {tab === "map" && (
          <MapTab
            easy={easy} region={region} setRegion={setRegion} query={query} setQuery={setQuery}
            filtered={filtered} favorites={favorites} toggleFav={toggleFav} setSelected={setSelected}
            mapStatus={mapStatus} mapCenter={mapCenter} userLoc={effectiveUserLoc}
          />
        )}
        {tab === "favorites" && (
          <FavoritesTab easy={easy} favShops={favShops} toggleFav={toggleFav} setSelected={setSelected} />
        )}
        {tab === "route" && (
          <RouteTab easy={easy} favByRegion={favByRegion} mapStatus={mapStatus} userLoc={effectiveUserLoc} />
        )}
        {tab === "settings" && <SettingsTab easy={easy} mapStatus={mapStatus} />}
      </main>

      <nav className="fixed bottom-0 inset-x-0 z-20 bg-white border-t border-[#EFE7D3] flex justify-around py-2 max-w-md mx-auto left-0 right-0">
        <NavBtn active={tab === "map"} onClick={() => setTab("map")} icon={<MapPin />} label="지도" easy={easy} />
        <NavBtn active={tab === "favorites"} onClick={() => setTab("favorites")} icon={<Heart />} label="찜한곳" easy={easy} count={favorites.length} />
        <NavBtn active={tab === "route"} onClick={() => setTab("route")} icon={<RouteIcon />} label="경로" easy={easy} />
        <NavBtn active={tab === "settings"} onClick={() => setTab("settings")} icon={<Info />} label="안내" easy={easy} />
      </nav>

      {selected && (
        <ShopDetail
          shop={selected} easy={easy} isFav={favorites.includes(selected.id)}
          onClose={() => setSelected(null)} onToggleFav={() => toggleFav(selected.id)}
        />
      )}
    </div>
  );
}

function NavBtn({ active, onClick, icon, label, easy, count }) {
  return (
    <button onClick={onClick} className="relative flex flex-col items-center gap-0.5 px-3 py-1">
      <span className={`${active ? "text-[#C93838]" : "text-[#9B9483]"}`}>
        {React.cloneElement(icon, { size: easy ? 28 : 22, strokeWidth: active ? 2.6 : 2 })}
      </span>
      <span className={`${easy ? "text-[13px]" : "text-[11px]"} font-bold ${active ? "text-[#C93838]" : "text-[#9B9483]"}`}>{label}</span>
      {count > 0 && (
        <span className="absolute -top-0.5 right-1 bg-[#C93838] text-white text-[9px] font-bold rounded-full w-4 h-4 flex items-center justify-center">
          {count}
        </span>
      )}
    </button>
  );
}

/* ----------------------------- 지도 탭 ----------------------------- */

function MapTab({ easy, region, setRegion, query, setQuery, filtered, favorites, toggleFav, setSelected, mapStatus, mapCenter, userLoc }) {
  return (
    <div className="px-4 pt-3">
      <div className={`flex items-center gap-2 bg-white rounded-2xl border-2 border-[#EFE7D3] px-3 ${easy ? "py-3.5" : "py-2.5"}`}>
        <Search size={easy ? 24 : 18} className="text-[#9B9483]" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="지역, 가게 이름으로 검색"
          className={`flex-1 outline-none bg-transparent placeholder:text-[#B8B096] ${easy ? "text-[19px]" : "text-[15px]"}`}
        />
        {query && <button onClick={() => setQuery("")}><X size={18} className="text-[#B8B096]" /></button>}
      </div>

      <div className="flex gap-2 mt-3 overflow-x-auto pb-1">
        {REGIONS.map((r) => (
          <button
            key={r}
            onClick={() => setRegion(r)}
            className={`shrink-0 rounded-full px-4 font-bold border-2 ${easy ? "py-2 text-[17px]" : "py-1.5 text-[14px]"} ${
              region === r ? "bg-[#1E3A5F] border-[#1E3A5F] text-white" : "bg-white border-[#EFE7D3] text-[#5B5748]"
            }`}
          >
            {r}
          </button>
        ))}
      </div>

      <div className="mt-3">
        <NaverMap
          status={mapStatus}
          center={mapCenter}
          zoom={region === "전체" ? 12 : 13}
          shops={filtered}
          favorites={favorites}
          onMarkerClick={setSelected}
          userLoc={userLoc}
          height={easy ? 220 : 260}
        />
      </div>

      <div className="mt-4 flex flex-col gap-3">
        <p className={`font-bold text-[#5B5748] ${easy ? "text-[17px]" : "text-[13px]"}`}>주변 복권집 {filtered.length}곳</p>
        {filtered.map((s) => (
          <ShopCard key={s.id} shop={s} easy={easy} isFav={favorites.includes(s.id)} onToggleFav={() => toggleFav(s.id)} onOpen={() => setSelected(s)} />
        ))}
        {filtered.length === 0 && <div className="text-center py-10 text-[#9B9483]">검색 결과가 없어요. 다른 지역이나 이름으로 찾아보세요.</div>}
      </div>
    </div>
  );
}

function ShopCard({ shop, easy, isFav, onToggleFav, onOpen }) {
  const open = isOpenNow(shop);
  const hasFirstPrize = shop.wins.some((w) => w.rank === "1등");
  return (
    <div className="bg-white rounded-2xl border-2 border-[#EFE7D3] p-3.5 flex gap-3">
      <button onClick={onOpen} className="flex-1 text-left flex flex-col gap-1.5">
        <div className="flex items-center gap-2 flex-wrap">
          <span className={`font-bold ${easy ? "text-[19px]" : "text-[15px]"}`}>{shop.name}</span>
          <Badge tone={open ? "green" : "gray"}>{open ? "영업중" : "영업종료"}</Badge>
          {hasFirstPrize && <Badge tone="gold"><Trophy size={12} />1등 배출점</Badge>}
        </div>
        <p className={`text-[#7A7462] flex items-center gap-1 ${easy ? "text-[15px]" : "text-[12.5px]"}`}><MapPin size={easy ? 16 : 13} />{shop.addr}</p>
        <p className={`text-[#7A7462] flex items-center gap-1 ${easy ? "text-[15px]" : "text-[12.5px]"}`}>
          <Clock size={easy ? 16 : 13} />{shop.open} ~ {shop.close}{shop.closedDay ? ` · 매주 ${shop.closedDay}요일 휴무` : ""}
        </p>
        <div className="flex gap-1.5 flex-wrap mt-0.5">{shop.types.map((t) => <Badge key={t} tone="navy">{t}</Badge>)}</div>
      </button>
      <button onClick={onToggleFav} className="self-start p-1.5">
        <Heart size={easy ? 30 : 24} fill={isFav ? "#C93838" : "none"} color={isFav ? "#C93838" : "#C9C2AC"} strokeWidth={2} />
      </button>
    </div>
  );
}

function FavoritesTab({ easy, favShops, toggleFav, setSelected }) {
  return (
    <div className="px-4 pt-4">
      <h2 className={`font-display text-[#1E3A5F] mb-3 ${easy ? "text-[24px]" : "text-[19px]"}`}>찜한 복권집</h2>
      {favShops.length === 0 ? (
        <div className="text-center py-16 flex flex-col items-center gap-3">
          <div dangerouslySetInnerHTML={{ __html: pouchIconHtml(false, easy ? 48 : 40) }} />
          <p className={`text-[#9B9483] ${easy ? "text-[18px]" : "text-[14px]"}`}>아직 찜한 복권집이 없어요.<br />지도에서 하트를 눌러 담아보세요.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {favShops.map((s) => (
            <ShopCard key={s.id} shop={s} easy={easy} isFav onToggleFav={() => toggleFav(s.id)} onOpen={() => setSelected(s)} />
          ))}
        </div>
      )}
    </div>
  );
}

function RouteTab({ easy, favByRegion, mapStatus, userLoc }) {
  const regionKeys = Object.keys(favByRegion);
  return (
    <div className="px-4 pt-4">
      <h2 className={`font-display text-[#1E3A5F] mb-1 ${easy ? "text-[24px]" : "text-[19px]"}`}>최적 경로</h2>
      <p className={`text-[#7A7462] mb-4 ${easy ? "text-[15px]" : "text-[12.5px]"}`}>지역별로 찜한 곳을 가장 가깝게 돌 수 있는 순서로 정리했어요.</p>

      {regionKeys.length === 0 && (
        <div className="text-center py-16 flex flex-col items-center gap-3">
          <RouteIcon size={easy ? 44 : 36} className="text-[#C9C2AC]" />
          <p className={`text-[#9B9483] ${easy ? "text-[18px]" : "text-[14px]"}`}>찜한 복권집이 있어야 경로를 만들 수 있어요.</p>
        </div>
      )}

      {regionKeys.map((region) => {
        const shops = favByRegion[region];
        const ordered = nearestNeighborRoute(userLoc, shops);
        const totalKm = ordered.reduce((sum, o) => sum + o.legDist, 0);
        const totalMin = Math.round((totalKm / 4) * 60);
        const center = { lat: shops.reduce((s, x) => s + x.lat, 0) / shops.length, lng: shops.reduce((s, x) => s + x.lng, 0) / shops.length };
        return (
          <div key={region} className="mb-6 bg-white rounded-2xl border-2 border-[#EFE7D3] overflow-hidden">
            <div className="px-4 py-3 bg-[#FFF3D9] flex items-center justify-between">
              <span className={`font-bold text-[#8A5B00] ${easy ? "text-[18px]" : "text-[15px]"}`}>{region} 지역 · {shops.length}곳</span>
              <span className={`text-[#8A5B00] font-bold ${easy ? "text-[16px]" : "text-[12.5px]"}`}>약 {totalKm.toFixed(1)}km · 도보 {totalMin}분</span>
            </div>
            <div className="p-3">
              <NaverMap status={mapStatus} center={center} zoom={13} shops={ordered} favorites={ordered.map((o) => o.id)} routeMode userLoc={userLoc} height={160} />
            </div>
            <div className="px-4 pb-4 flex flex-col gap-2">
              {ordered.map((s, i) => (
                <div key={s.id} className="flex items-start gap-3">
                  <span className="shrink-0 mt-0.5 w-6 h-6 rounded-full bg-[#1E3A5F] text-white text-[12px] font-bold flex items-center justify-center">{i + 1}</span>
                  <div>
                    <p className={`font-bold ${easy ? "text-[17px]" : "text-[14px]"}`}>{s.name}</p>
                    <p className={`text-[#7A7462] ${easy ? "text-[14px]" : "text-[12px]"}`}>{s.addr}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function SettingsTab({ easy, mapStatus }) {
  return (
    <div className="px-4 pt-4 flex flex-col gap-4">
      <h2 className={`font-display text-[#1E3A5F] ${easy ? "text-[24px]" : "text-[19px]"}`}>캐치행운 안내</h2>
      <div className="bg-white rounded-2xl border-2 border-[#EFE7D3] p-4 flex flex-col gap-3">
        <p className={`font-bold flex items-center gap-2 ${easy ? "text-[18px]" : "text-[15px]"}`}><Sparkles size={easy ? 22 : 18} className="text-[#C93838]" />이 앱은 이렇게 사용해요</p>
        <ol className={`list-decimal pl-5 flex flex-col gap-2 text-[#5B5748] ${easy ? "text-[17px]" : "text-[14px]"}`}>
          <li>지도 탭에서 내 주변이나 가고 싶은 지역의 복권집을 찾아요.</li>
          <li>마음에 드는 곳은 하트를 눌러 찜해두세요.</li>
          <li>경로 탭에서 찜한 곳을 가장 가깝게 도는 순서를 확인해요.</li>
          <li>쉬운모드를 켜면 글씨와 아이콘이 더 크게 보여요.</li>
        </ol>
      </div>
      <div className="bg-white rounded-2xl border-2 border-[#EFE7D3] p-4 flex flex-col gap-2">
        <p className={`font-bold flex items-center gap-2 ${easy ? "text-[18px]" : "text-[15px]"}`}><Info size={easy ? 22 : 18} className="text-[#1E3A5F]" />지도 연동 상태</p>
        <p className={`text-[#7A7462] ${easy ? "text-[16px]" : "text-[13px]"}`}>
          {mapStatus === "ready" && "네이버 지도가 정상적으로 연결되었어요."}
          {mapStatus === "loading" && "네이버 지도를 불러오는 중이에요."}
          {mapStatus === "error" && "네이버 지도 연결에 실패했어요. Client ID와 등록된 Web 서비스 URL을 확인해주세요."}
        </p>
        <p className={`text-[#7A7462] ${easy ? "text-[16px]" : "text-[13px]"}`}>가게 정보(영업시간·판매 상품·당첨 이력)는 아직 데모용 데이터예요. 실제 서비스에는 직접 수집한 데이터가 필요해요.</p>
      </div>
    </div>
  );
}

function ShopDetail({ shop, easy, isFav, onClose, onToggleFav }) {
  const open = isOpenNow(shop);
  return (
    <div className="fixed inset-0 z-30 bg-black/40 flex items-end justify-center">
      <div className="w-full max-w-md bg-[#FFFBF2] rounded-t-3xl max-h-[85%] overflow-y-auto">
        <div className="sticky top-0 bg-[#FFFBF2] flex items-center justify-between px-4 py-3 border-b border-[#EFE7D3]">
          <button onClick={onClose} className="p-1.5"><ArrowLeft size={easy ? 26 : 22} /></button>
          <span className={`font-bold ${easy ? "text-[18px]" : "text-[15px]"}`}>가게 정보</span>
          <button onClick={onClose} className="p-1.5"><X size={easy ? 26 : 22} /></button>
        </div>
        <div className="px-5 py-4 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className={`font-display text-[#1E3A5F] ${easy ? "text-[26px]" : "text-[21px]"}`}>{shop.name}</h3>
              <div className="flex gap-2 mt-1.5 flex-wrap">
                <Badge tone={open ? "green" : "gray"}>{open ? "지금 영업중" : "영업 종료"}</Badge>
                {shop.wins.some((w) => w.rank === "1등") && <Badge tone="gold"><Trophy size={12} />1등 배출점</Badge>}
              </div>
            </div>
            <button onClick={onToggleFav} className="shrink-0 p-2 rounded-full bg-white border-2 border-[#EFE7D3]">
              <Heart size={easy ? 30 : 24} fill={isFav ? "#C93838" : "none"} color={isFav ? "#C93838" : "#C9C2AC"} />
            </button>
          </div>
          <InfoRow icon={<MapPin size={easy ? 20 : 17} />} text={shop.addr} easy={easy} />
          <InfoRow icon={<Clock size={easy ? 20 : 17} />} text={`영업시간 ${shop.open} ~ ${shop.close}${shop.closedDay ? ` · 매주 ${shop.closedDay}요일 휴무` : " · 연중무휴"}`} easy={easy} />
          <InfoRow icon={<Phone size={easy ? 20 : 17} />} text={shop.tel} easy={easy} />
          <div>
            <p className={`font-bold mb-2 ${easy ? "text-[17px]" : "text-[14px]"}`}>판매하는 복권 종류</p>
            <div className="flex gap-1.5 flex-wrap">{shop.types.map((t) => <Badge key={t} tone="navy">{t}</Badge>)}</div>
          </div>
          <div>
            <p className={`font-bold mb-2 flex items-center gap-1.5 ${easy ? "text-[17px]" : "text-[14px]"}`}><Trophy size={easy ? 20 : 16} className="text-[#C93838]" />당첨 이력</p>
            {shop.wins.length === 0 ? (
              <p className={`text-[#9B9483] ${easy ? "text-[15px]" : "text-[13px]"}`}>등록된 당첨 이력이 없어요.</p>
            ) : (
              <div className="flex flex-col gap-2">
                {shop.wins.map((w, i) => (
                  <div key={i} className="flex items-center justify-between bg-white rounded-xl border-2 border-[#EFE7D3] px-3 py-2.5">
                    <Badge tone={w.rank === "1등" ? "gold" : "red"}>{w.rank} 당첨</Badge>
                    <span className={`text-[#7A7462] ${easy ? "text-[15px]" : "text-[13px]"}`}>{w.when}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
          <button
            onClick={onToggleFav}
            className={`mt-2 rounded-2xl font-bold text-white flex items-center justify-center gap-2 ${isFav ? "bg-[#9B9483]" : "bg-[#C93838]"} ${easy ? "py-4 text-[19px]" : "py-3 text-[15px]"}`}
          >
            {isFav ? <Check size={20} /> : <Heart size={20} />}
            {isFav ? "찜 해제하기" : "찜하기"}
          </button>
        </div>
      </div>
    </div>
  );
}

function InfoRow({ icon, text, easy }) {
  return (
    <div className={`flex items-center gap-2.5 text-[#5B5748] ${easy ? "text-[16px]" : "text-[13.5px]"}`}>
      <span className="text-[#1E3A5F]">{icon}</span>
      <span>{text}</span>
    </div>
  );
}
