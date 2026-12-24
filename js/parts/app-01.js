(async function () {
  // ---- GitHub 저장소 설정 ----
  const GITHUB_OWNER = 'xowonim';
  const GITHUB_REPO = 'oc';
  const GITHUB_BRANCH = 'main';
  const CHARACTERS_DIR = 'data/characters';
  const WORLDS_PATH = 'data/worlds.json';
  const ASSETS_DIR = 'assets';
  const TOKEN_KEY = 'oc_gh_token';
  const SITE_PATH = 'data/site.json';
  const DARK_MODE_KEY = 'oc_dark_mode';
  const EDIT_MODE_KEY = 'oc_edit_mode';
  const SITE_CACHE_KEY = 'oc_site_cache';
  const DEFAULT_SITE_TITLE = 'Untitled';

  // 이미지가 방금 막 저장된 직후에는 깃허브 페이지(배포된 사이트)가 다시 빌드될 때까지
  // (몇십 초~1~2분) 그 이미지 파일 자체가 아직 안 떠서, 사진이 깨진 것처럼(물음표 아이콘)
  // 보일 수 있다. 반면 raw.githubusercontent.com은 저장소에 커밋된 내용을 거의 바로
  // 그대로 보여주기 때문에, 이미지는 전부 이 주소를 통해 불러와서 그 지연을 없앤다.
  function assetUrl(path) {
    if (!path) return path;
    if (/^([a-z]+:)?\/\//i.test(path) || path.startsWith('data:') || path.startsWith('blob:')) return path;
    return `https://raw.githubusercontent.com/${GITHUB_OWNER}/${GITHUB_REPO}/${GITHUB_BRANCH}/${path}`;
  }

  const PERSON_ICON = `
    <svg viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
      <path d="M12 12c2.76 0 5-2.46 5-5.5S14.76 1 12 1 7 3.46 7 6.5 9.24 12 12 12zm0 2.5c-3.86 0-11 2-11 6v2.5h22V20.5c0-4-7.14-6-11-6z"/>
    </svg>`;

  const navListEl = document.getElementById('navList');
  const subListWrapEl = document.getElementById('subListWrap');
  const galleryEl = document.getElementById('gallery');
  const logoHomeEl = document.getElementById('logoHome');
  const createTopBtnEl = document.getElementById('createTopBtn');
  const orderEditBtnEl = document.getElementById('orderEditBtn');
  const modalOverlay = document.getElementById('modalOverlay');
  const modalBody = document.getElementById('modalBody');
  const modalClose = document.getElementById('modalClose');

  let worlds = [];
  let worldsSha = null;
  let characters = [];
  let activeWorld = 'all';
  // 공지가 켜져 있을 때, 지금 공지 화면(첫 화면)을 보고 있는지
  let showNotice = false;
  let activeSubFilter = null;
  // 神世界 전용 "순서 편집" 모드: 켜져 있는 동안은 카드를 눌러도 프로필이 안 열리고,
  // 대신 손가락/마우스로 끌어서 순서를 바꿀 수 있다.
  let editOrderMode = false;
  let sortableInstances = [];
  let charactersLoadFailed = false;
  let charactersLoadError = '';
  // 목록 요청은 성공했는데 일부 캐릭터 파일만 네트워크 문제로 못 불러온 경우의 이름들.
  // (전에는 그 캐릭터만 아무 표시 없이 목록에서 빠져서 "사라진 것"처럼 보였다.)
  let partiallyFailedCharacterNames = [];

  function getToken() {
    return localStorage.getItem(TOKEN_KEY) || '';
  }
  function setToken(t) {
    if (t) localStorage.setItem(TOKEN_KEY, t);
    else localStorage.removeItem(TOKEN_KEY);
  }

  // ---- 다크 모드 / 편집 모드 ----
  function isDarkModeOn() {
    try { return localStorage.getItem(DARK_MODE_KEY) === '1'; } catch (e) { return false; }
  }
  // 다크 모드 여부 + 사이트 색상(라이트/다크 각각)을 한 번에 화면에 반영한다.
  function applyDarkMode() {
    window.ocApplyTheme(siteConfig && siteConfig.colors);
  }
  function setDarkModeOn(on) {
    try { localStorage.setItem(DARK_MODE_KEY, on ? '1' : '0'); } catch (e) {}
    applyDarkMode();
  }
  // 편집 모드는 기본이 꺼짐. 토큰이 있을 때만 켤 수 있다.
  function isEditModeOn() {
    try { return localStorage.getItem(EDIT_MODE_KEY) === '1'; } catch (e) { return false; }
  }
  function setEditModeOn(on) {
    try { localStorage.setItem(EDIT_MODE_KEY, on ? '1' : '0'); } catch (e) {}
    if (!on) editOrderMode = false;
  }
  function canEditNow() {
    return !!getToken() && isEditModeOn();
  }

  // ---- 사이트 설정(제목/로고/파비콘): data/site.json ----
  let siteConfig = {};
  function readSiteCache() {
    try { return JSON.parse(localStorage.getItem(SITE_CACHE_KEY) || '{}') || {}; } catch (e) { return {}; }
  }
  function writeSiteCache(d) {
    try { localStorage.setItem(SITE_CACHE_KEY, JSON.stringify(d)); } catch (e) {}
  }
  function applySiteConfig(d) {
    siteConfig = d || {};
    document.title = siteConfig.title || DEFAULT_SITE_TITLE;
    applyDarkMode();
    const logo = siteConfig.logo || {};
    if (logo.type === 'image' && logo.image) {
      logoHomeEl.textContent = '';
      const img = document.createElement('img');
      img.className = 'logo-img';
      img.alt = siteConfig.title || DEFAULT_SITE_TITLE;
      img.src = assetUrl(logo.image);
      logoHomeEl.appendChild(img);
    } else {
      logoHomeEl.textContent = logo.text || DEFAULT_SITE_TITLE;
    }
    // 좁은 화면 위쪽 막대에 같은 로고를 보여준다.
    const mobileLogoEl = document.getElementById('mobileLogo');
    if (mobileLogoEl) mobileLogoEl.innerHTML = logoHomeEl.innerHTML;
    let link = document.getElementById('siteFavicon');
    if (siteConfig.favicon) {
      if (!link) {
        link = document.createElement('link');
        link.id = 'siteFavicon';
        link.rel = 'icon';
        document.head.appendChild(link);
      }
      link.href = assetUrl(siteConfig.favicon);
    } else if (link) {
      link.remove();
    }
  }
  async function loadSite() {
    applySiteConfig(readSiteCache());
    try {
      const res = await fetch(`https://raw.githubusercontent.com/${GITHUB_OWNER}/${GITHUB_REPO}/${GITHUB_BRANCH}/${SITE_PATH}?t=${Date.now()}`, { cache: 'no-store' });
      if (res.status === 404) { writeSiteCache({}); applySiteConfig({}); return; }
      if (!res.ok) return;
      const d = await res.json();
      writeSiteCache(d);
      applySiteConfig(d);
    } catch (e) { /* 캐시된 값을 그대로 쓴다 */ }
  }

  function worldById(id) {
    return worlds.find((w) => w.id === id);
  }

  function nameCompare(a, b) {
    return (a.name || '').localeCompare(b.name || '', 'ko');
  }

  // 세계관의 항목 중 "정렬 기준으로 쓰기"가 켜진 항목이 있으면(예: 히라가나 읽기),
  // 이름 대신 그 항목 값으로 정렬한다. 일본어(히라가나/가타카나) 읽기 순서를 그대로
  // 지원하도록 'ja' 로케일로 비교한다.
  function sortKeyField(world) {
    if (!world || !world.fields) return null;
    return world.fields.find((f) => f.sortKey) || null;
  }

  // 이름을 한글로 적어도(일본어식 이름을 한글로 음차 표기한 경우) 아이우에오(あ행) 순서로
  // 자동 정렬하고 싶을 때 쓰는 표. 각 행은 히라가나 오십음도 순서를 그대로 따르고,
  // 탁음/반탁음 행은 사전에서처럼 해당 청음 행 바로 뒤에 둔다.
  const GOJUON_ROWS = [
    ['아', '이', '우', '에', '오'], // あ
    ['카', '키', '쿠', '케', '코'], // か
    ['가', '기', '구', '게', '고'], // が
    ['사', '시', '스', '세', '소'], // さ
    ['자', '지', '즈', '제', '조'], // ざ
    ['타', '치', '츠', '테', '토'], // た
    ['다', '디', '두', '데', '도'], // だ
    ['나', '니', '누', '네', '노'], // な
    ['하', '히', '후', '헤', '호'], // は
    ['바', '비', '부', '베', '보'], // ば
    ['파', '피', '푸', '페', '포'], // ぱ
    ['마', '미', '무', '메', '모'], // ま
    ['야', '유', '요'],             // や
    ['라', '리', '루', '레', '로'], // ら
    ['와', '워', '위', '왜', '웨', '웡'], // わ (근사치)
    ['응'], // ん
  ];
  const GOJUON_INDEX = new Map();
  GOJUON_ROWS.forEach((row, rowIdx) => {
    row.forEach((ch, colIdx) => {
      if (!GOJUON_INDEX.has(ch)) GOJUON_INDEX.set(ch, rowIdx * 10 + colIdx);
    });
  });

  // 받침(종성)이 있는 글자(신, 민 등)는 표에 그 글자 그대로는 없지만, 받침을 뗀 소리
  // (신→시, 민→미)는 표에 있는 경우가 많다. 그래서 받침을 뗀 글자로도 한 번 더 찾아본다 —
  // 그래야 "신"이 "시" 바로 다음(사행)이 아니라 엉뚱하게 맨 뒤로 밀려나지 않는다.
  function hangulBaseChar(ch) {
    const code = ch.codePointAt(0);
    if (code < 0xac00 || code > 0xd7a3) return null;
    const offset = code - 0xac00;
    const lead = Math.floor(offset / (21 * 28));
    const vowel = Math.floor((offset % (21 * 28)) / 28);
    return String.fromCodePoint(0xac00 + (lead * 21 + vowel) * 28);
  }

  function gojuonCharPriority(ch) {
    if (GOJUON_INDEX.has(ch)) return GOJUON_INDEX.get(ch);
    const base = hangulBaseChar(ch);
    // 받침 없는 같은 소리가 표에 있으면 그 자리 바로 뒤(+0.5)로 — 같은 행 안에서, 받침 없는
    // 글자보다는 뒤에 오도록.
    if (base && base !== ch && GOJUON_INDEX.has(base)) return GOJUON_INDEX.get(base) + 0.5;
    return 10000 + ch.charCodeAt(0);
  }

  function gojuonCompare(a, b) {
    const sa = String(a || '');
    const sb = String(b || '');
    const len = Math.max(sa.length, sb.length);
    for (let i = 0; i < len; i++) {
      if (i >= sa.length) return -1;
      if (i >= sb.length) return 1;
      const pa = gojuonCharPriority(sa[i]);
      const pb = gojuonCharPriority(sb[i]);
      if (pa !== pb) return pa - pb;
    }
    return 0;
  }

  // 신세계: 캐릭터 프로필을 만든 순서 그대로 보여준다. id가 "char-<생성시각>" 형태라서,
  // 그 안의 숫자(생성 시각)를 그대로 순서값으로 쓴다. (예전/수동으로 만든 id처럼 숫자가
  // 없는 경우는 알 수 없으니 맨 뒤로 보낸다.)
  function creationOrderValue(c) {
    const m = String(c.id || '').match(/(\d+)$/);
    return m ? parseInt(m[1], 10) : Infinity;
  }

  // ETC: "소속"이라고 이름 붙은 항목(태그 여러 개일 수 있음)의 첫 값 기준으로 가나다순 정렬.
  function affiliationFieldForWorld(world) {
    if (!world || !world.fields) return null;
    return world.fields.find((f) => f.label === '소속') || null;
  }
  function affiliationValue(c, field) {
    if (!field) return '';
    const raw = fieldValue(c, field.key);
    if (Array.isArray(raw)) return raw.length ? String(raw[0]) : '';
    return raw ? String(raw) : '';
  }

  function sortCompare(a, b, world) {
    if (world && world.id === 'sinsekai') {
      return creationOrderValue(a) - creationOrderValue(b);
    }
    if (world && world.id === 'etc') {
      const field = affiliationFieldForWorld(world);
      const r = affiliationValue(a, field).localeCompare(affiliationValue(b, field), 'ko', { numeric: true });
      if (r !== 0) return r;
      return nameCompare(a, b);
    }
    if (world && world.sortByGojuon) {
      const r = gojuonCompare(a.name, b.name);
      if (r !== 0) return r;
      return nameCompare(a, b);
    }
    const field = sortKeyField(world);
    if (field) {
      const va = fieldValue(a, field.key) || a.name || '';
      const vb = fieldValue(b, field.key) || b.name || '';
      const r = String(va).localeCompare(String(vb), 'ja');
      if (r !== 0) return r;
    }
    return nameCompare(a, b);
  }

  // 지금 사이드바에서 고른 하위 필터(神世界라면 "부")를 기준으로, 손으로 끌어서 정해둔
  // 순서를 찾을 때 쓸 키를 만든다. "이 하위 필터 보기에서만 쓰는 순서"를 먼저 찾아보고,
  // 없으면 "하위 필터 구분 없이 저장해둔 예전 순서"로 넘어간다 — 그래야 이 기능이 생기기
  // 전에 이미 끌어서 정해둔 순서가 갑자기 사라지지 않는다.
  function activeViewKey() {
    return activeSubFilter || '__all__';
  }

  // 갤러리 구역(그룹) 안에서는, 그 구역에 대해 손으로 직접 끌어서 정해둔 순서가 있으면
  // 그걸 최우선으로 쓴다. 그 순서 목록에 없는 캐릭터(새로 추가했거나 아직 안 옮긴 경우)는
  // 항상 맨 뒤로 보내되, 그들끼리는 sortCompare()의 기본 규칙(만든 순서 등)을 그대로 따른다.
  function groupOrderCompare(a, b, world, groupName) {
    const groupOrder = world && world.groupOrder;
    const order = groupOrder && (groupOrder[`${activeViewKey()}::${groupName}`] || groupOrder[groupName]);
    if (order && order.length) {
      const ia = order.indexOf(a.id);
      const ib = order.indexOf(b.id);
      const sa = ia === -1 ? Infinity : ia;
      const sb = ib === -1 ? Infinity : ib;
      if (sa !== sb) return sa - sb;
    }
    return sortCompare(a, b, world);
  }

  async function loadWorlds() {
    // 사이트에 같이 배포된 data/worlds.json 파일은 깃허브 페이지가 새로 빌드될 때까지
    // (보통 몇십 초~1~2분) 방금 저장한 내용을 못 담고 있을 수 있다. 그래서 페이지를
    // 열 때도 배포된 파일 대신 깃허브에서 지금 이 순간의 진짜 최신 내용을 바로 받아온다.
    // ("저장하고 새로고침했는데 안 바뀌어 있다가, 한 번 더 새로고침해야 바뀌어 있는" 현상이 이것 때문)
    try {
      const { data, sha } = await fetchLiveWorlds();
      worldsSha = sha;
      return data;
    } catch (err) {
      console.warn('깃허브 API로 세계관 정보를 불러오지 못했어요. 배포된 파일로 대체합니다.', err);
      const res = await fetch('data/worlds.json?t=' + Date.now());
      return res.json();
    }
  }

  async function loadCharacters() {
    const apiUrl = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${CHARACTERS_DIR}?ref=${GITHUB_BRANCH}`;
    // 목록을 불러올 때도 토큰이 있으면 같이 보낸다. 인증 없이 GitHub API를 부르면 시간당
    // 요청 한도가 훨씬 낮아서(60회/시간), 새로고침을 자주 하면 쉽게 한도를 넘겨 "목록을
    // 못 가져오는" 상태가 되고, 그걸 아무 표시 없이 빈 목록으로 보여주고 있었다.
    const token = getToken();
    const headers = { Accept: 'application/vnd.github+json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    try {
      const listRes = await fetch(apiUrl, { headers, cache: 'no-store' });
      if (!listRes.ok) {
        const errBody = await listRes.json().catch(() => ({}));
        throw new Error(errBody.message || `GitHub API 응답 오류 (${listRes.status})`);
      }
      const entries = await listRes.json();
      if (!Array.isArray(entries)) throw new Error('폴더 목록 형식 오류');

      const jsonFiles = entries.filter(
        (e) => e.type === 'file' && e.name.endsWith('.json') && !e.name.startsWith('_')
      );

      async function fetchCharacterFile(f, attemptsLeft) {
        try {
          const raw = await fetch(f.download_url, { cache: 'no-store' });
          if (!raw.ok) throw new Error(`HTTP ${raw.status}`);
          const data = await raw.json();
          data._path = f.path;
          data._sha = f.sha;
          return data;
        } catch (err) {
          if (attemptsLeft > 0) {
            await new Promise((r) => setTimeout(r, 300));
            return fetchCharacterFile(f, attemptsLeft - 1);
          }
          console.warn('캐릭터 파일을 불러오지 못했어요:', f.name, err);
          return null;
        }
      }

      const results = await Promise.all(jsonFiles.map((f) => fetchCharacterFile(f, 2)));
      partiallyFailedCharacterNames = jsonFiles
        .filter((f, idx) => results[idx] === null)
        .map((f) => (f.name || '').replace(/\.json$/, ''));
      charactersLoadFailed = false;
      charactersLoadError = '';
      return results.filter(Boolean);
    } catch (err) {
      console.warn('GitHub API로 캐릭터 목록을 불러오지 못했어요. 로컬 데이터로 대체합니다.', err);
      charactersLoadFailed = true;
      charactersLoadError = err.message || String(err);
      partiallyFailedCharacterNames = [];
      try {
        const res = await fetch('data/characters.fallback.json');
        if (!res.ok) return [];
        return await res.json();
      } catch (fallbackErr) {
        return [];
      }
    }
  }

  // ---------- 정렬 ----------
  function sortForWorld(list, world) {
    if (!world) return [...list].sort(nameCompare);

    // 신세계/ETC는 위 sortCompare()에 전용 규칙이 있으니, 아래의 예전 방식
    // (고유 순서 목록 / 학년·학급순)보다 그걸 그대로 우선 적용한다.
    if (world.id === 'sinsekai' || world.id === 'etc') {
      return [...list].sort((a, b) => sortCompare(a, b, world));
    }

    if (world.fixedOrderList) {
      const order = world.fixedOrderList;
      return [...list].sort((a, b) => {
        const ia = order.indexOf(a.name);
        const ib = order.indexOf(b.name);
        const sa = ia === -1 ? Infinity : ia;
        const sb = ib === -1 ? Infinity : ib;
        if (sa !== sb) return sa - sb;
        return sortCompare(a, b, world);
      });
    }

    if (world.useGradeClass) {
      return [...list].sort((a, b) => {
        const gc = gradeClassCompare(a, b);
        if (gc !== 0) return gc;
        return sortCompare(a, b, world);
      });
    }

    return [...list].sort((a, b) => sortCompare(a, b, world));
  }

