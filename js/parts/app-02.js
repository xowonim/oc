  function gradeClassCompare(a, b) {
    const ga = a.grade == null ? Infinity : a.grade;
    const gb = b.grade == null ? Infinity : b.grade;
    if (ga !== gb) return ga - gb;
    const ca = a.class == null ? '' : String(a.class);
    const cb = b.class == null ? '' : String(b.class);
    return ca.localeCompare(cb, 'ko');
  }

  // ---- "분류(category)" 타입 항목: 사이드바 필터로 쓸지 / 갤러리 구역으로 쓸지는
  // 항목 자체에 붙은 sidebarFilter / galleryGroup 표시로 정해진다 (세계관마다 자유롭게 다르게 설정 가능).
  function sidebarCategoryField(world) {
    if (!world || !world.fields) return null;
    return world.fields.find((f) => (f.type === 'category' || f.type === 'tags') && f.sidebarFilter) || null;
  }

  function galleryCategoryField(world) {
    if (!world || !world.fields) return null;
    return world.fields.find((f) => (f.type === 'category' || f.type === 'tags') && f.galleryGroup) || null;
  }

  function fieldValue(c, key) {
    return c.fields ? c.fields[key] : null;
  }

  // 세계관 태그(캐릭터 이름 밑에 뜨는 알약 모양) 색상: 특정 세계관은 worlds.json에 저장된
  // world.color 대신 이 값을 우선 쓴다. 목록에 없는 세계관(OC 등)은 기존 world.color 그대로.
  const WORLD_TAG_COLOR_OVERRIDES = {
    sinsekai: '#a3ccb2',
    '神世界': '#a3ccb2',
    YMKB: '#9786aa',
  };
  function worldTagColor(world) {
    if (!world) return '#999';
    return (
      WORLD_TAG_COLOR_OVERRIDES[world.id] ||
      WORLD_TAG_COLOR_OVERRIDES[world.name] ||
      WORLD_TAG_COLOR_OVERRIDES[world.shortName] ||
      world.color
    );
  }

  // 오행 기호별 색(갤러리 카드에 배지로 표시할 때 배경/글자색)
  const ELEMENT_COLORS = {
    '木': { bg: '#3d7dd1', text: '#ffffff' },
    '火': { bg: '#d64545', text: '#ffffff' },
    '土': { bg: '#d9b400', text: '#3a2f00' },
    '金': { bg: '#c7c7c7', text: '#333333' },
    '水': { bg: '#736f64', text: '#ffffff' },
    '?': { bg: '#9a9a9a', text: '#ffffff' },
    '+': { bg: '#ffffff', text: '#333333', border: '#cccccc' },
    '-': { bg: '#111111', text: '#ffffff' },
  };

  // 갤러리 카드 오른쪽에 보여줄 항목을 라벨 이름으로 찾는다(항목 키가 세계관마다 달라도,
  // 라벨이 "소속"/"주 오행"인 항목을 그때그때 찾아서 쓰기 때문에 템플릿을 다시 만들어도 안 깨진다).
  function findFieldByLabel(world, label) {
    if (!world || !world.fields) return null;
    return world.fields.find((f) => f.label === label) || null;
  }

  // "시리즈물 캐릭터": 켜져 있으면 시리즈(사이드바 세부 카테고리)별로 소속 태그를 따로 정할 수 있다.
  // 스위치를 정해 저장한 적이 없는 캐릭터는, 이미 시리즈별 소속을 적어둔 게 있으면 켜진 것으로 보고
  // (그래야 기존에 적어둔 내용이 그대로 살아있다), 없으면 꺼진 것으로 본다. 새 캐릭터는 꺼진 채로 시작한다.
  function seriesCharacterOn(c) {
    const f = c && c.fields;
    if (!f) return false;
    if (typeof f.seriesCharacter === 'boolean') return f.seriesCharacter;
    const ov = f.partOverrides;
    return !!(ov && typeof ov === 'object' && Object.keys(ov).length > 0);
  }

  function isSinsekaiWorld(world) {
    return !!world && (world.id === 'sinsekai' || world.name === '神世界');
  }

  function galleryAuxField(world) {
    if (!world) return null;
    return (world.fields || []).find((f) => f.type === 'tags' && f.galleryAux) || null;
  }

  // 카드 오른쪽에 보여줄 내용의 HTML을 만든다.
  // - "All" 탭(world가 null)일 때는 그 캐릭터가 속한 세계관 이름을 보여준다.
  // - 특정 세계관 탭일 때는 그 세계관의 "소속"(또는 神世界는 "주 오행") 항목 값을 보여준다.
  function cardAuxHtml(c, world) {
    if (!world) {
      const cw = worldById(c.world);
      if (!cw) return '';
      return `<span class="char-card-aux">${cw.shortName || cw.name}</span>`;
    }
    // 다른 세계관에서 손님으로 끼어 보여지는 캐릭터(예: OC 거주지 화면의 YMKB 캐릭터)는
    // 자기 원래 세계관 이름을 배지로 보여준다 — 소속/학교 같은 값은 당연히 없을 테니.
    if (c.world !== world.id) {
      const ownWorld = worldById(c.world);
      if (ownWorld) {
        return `<span class="char-card-aux">${ownWorld.shortName || ownWorld.name}</span>`;
      }
    }
    const field = galleryAuxField(world);
    if (!field) return '';
    const raw = fieldValue(c, field.key);
    if (isSinsekaiWorld(world)) {
      const symbol = Array.isArray(raw) ? raw[0] : raw;
      if (!symbol) return '';
      const style = ELEMENT_COLORS[symbol] || { bg: '#9a9a9a', text: '#ffffff' };
      const borderStyle = style.border ? `border:1px solid ${style.border};` : '';
      return `<span class="char-card-element" style="background:${style.bg};color:${style.text};${borderStyle}">${symbol}</span>`;
    }
    const values = fieldValuesAsList(raw);
    if (values.length === 0) return '';
    return `<span class="char-card-aux">${values.join(', ')}</span>`;
  }

  // 캐릭터 데이터에서 실제로 쓰이고 있는 값만 뽑아 하위 분류 목록을 만든다.
  // (미리 정해둔 목록이 아니라, 그 값을 쓰는 캐릭터가 하나라도 생겨야 나타난다)
  // 한 캐릭터가 여러 값을 동시에 가질 수도 있으므로(예: 1부~5부 내내 등장) 배열/단일값을 모두 처리한다.
  function fieldValuesAsList(v) {
    if (Array.isArray(v)) return v.filter(Boolean);
    return v ? [v] : [];
  }

  function fieldMatches(v, target) {
    return Array.isArray(v) ? v.includes(target) : v === target;
  }

  // '기타'/'ETC'류 값은 가나다순/알파벳순으로 정렬하면 중간에 끼어버릴 수 있으니,
  // 항상 목록 맨 아래로 보낸다.
  function isMiscCategoryValue(v) {
    const t = String(v || '').trim();
    return t === '기타' || /^etc\.?$/i.test(t);
  }

  // 한글/영문/숫자로 시작하는 값보다, -, ?, +, * 같은 특수기호로 시작하는 값은
  // 항상 아래쪽에 배치되도록 정렬 그룹을 나눈다. ('기타'/'ETC'는 그보다도 더 아래)
  function categorySortGroup(v) {
    const t = String(v || '').trim();
    if (isMiscCategoryValue(t)) return 2;
    if (/^[0-9a-zA-Z가-힣ㄱ-ㅎㅏ-ㅣ]/.test(t)) return 0;
    return 1;
  }

  function distinctFieldValues(worldId, key) {
    const values = [];
    characters
      .filter((c) => c.world === worldId)
      .forEach((c) => fieldValuesAsList(fieldValue(c, key)).forEach((v) => values.push(v)));
    const unique = Array.from(new Set(values));

    // 세계관에 직접 정해둔 사이드바 순서(world.subFilterOrder)가 있으면 그 순서를
    // 그대로 따른다(예: YMKB는 "3학년, 2학년, 1학년, 중등부" 순으로 보고 싶어함).
    // 목록에 없는 새 값은 뒤에 가나다순으로 붙인다. 정해둔 순서가 없으면 예전 방식
    // (미분류류 뒤로, 그 외엔 가나다/숫자순) 그대로 쓴다.
    const world = worldById(worldId);
    if (world && Array.isArray(world.subFilterOrder) && world.subFilterOrder.length) {
      const order = world.subFilterOrder;
      return unique.sort((a, b) => {
        const ia = order.indexOf(a);
        const ib = order.indexOf(b);
        const sa = ia === -1 ? Infinity : ia;
        const sb = ib === -1 ? Infinity : ib;
        if (sa !== sb) return sa - sb;
        return a.localeCompare(b, 'ko', { numeric: true });
      });
    }

    return unique.sort((a, b) => {
      const ga = categorySortGroup(a);
      const gb = categorySortGroup(b);
      if (ga !== gb) return ga - gb;
      return a.localeCompare(b, 'ko', { numeric: true });
    });
  }

  // OC의 "거주지" 세부 화면에 한해서, YMKB 캐릭터 중 (자유 텍스트로 적어둔) "거주지"가
  // 그 값과 글자 그대로 똑같은 애들을 손님으로 같이 보여준다. OC "전체" 화면에는 안 뜨고,
  // 딱 그 거주지 화면에서만 끼워 넣는다 — OC 쪽 거주지 선택지 자체는 OC 캐릭터만 보고
  // 만들어지므로(distinctFieldValues), YMKB 쪽 입력 때문에 새 거주지 탭이 생기진 않는다.
  const OC_WORLD_ID = 'w_1790458917947';
  const YMKB_WORLD_ID = 'w_1790459708806';
  // YMKB(유메키보 고등학교) 자체가 아오소라 시에 있는 학교라서, "아오소라 시" 화면에
  // 거주지로 끼어든 YMKB 손님 캐릭터만 OC의 "학교" 구역에서 미분류 대신 이 이름으로
  // 묶어 보여준다. 다른 거주지(예: 요조라 시)로 끼어든 YMKB 손님은 유메키보 학생이
  // 아니므로 그냥 미분류로 둔다.
  const YMKB_SCHOOL_NAME_FOR_OC = '유메키보 고등학교';
  const YMKB_SCHOOL_CITY = '아오소라 시';
  function ocResidenceGuestCharacters(residenceValue) {
    if (!residenceValue) return [];
    const ymkbWorld = worldById(YMKB_WORLD_ID);
    const field = findFieldByLabel(ymkbWorld, '거주지');
    if (!ymkbWorld || !field) return [];
    const target = String(residenceValue).trim();
    return characters.filter(
      (c) => c.world === YMKB_WORLD_ID && String(fieldValue(c, field.key) || '').trim() === target
    );
  }

  function getFiltered() {
    let list = characters;
    if (activeWorld !== 'all') {
      list = list.filter((c) => c.world === activeWorld);
      const world = worldById(activeWorld);
      const field = sidebarCategoryField(world);
      if (activeSubFilter && field) {
        list = list.filter((c) => fieldMatches(fieldValue(c, field.key), activeSubFilter));
        if (activeWorld === OC_WORLD_ID && field.label === '거주지') {
          list = list.concat(ocResidenceGuestCharacters(activeSubFilter));
        }
      }
    }
    return list;
  }

  // ---------- 사이드바 ----------
  // 좁은 화면에서는 햄버거 버튼으로 여닫는 전체 화면 메뉴가 된다.
  (function wireMobileMenu() {
    const sb = document.getElementById('sidebar');
    const mb = document.getElementById('menuBtn');
    if (!sb || !mb) return;
    const setOpen = (on) => { sb.classList.toggle('open', on); mb.classList.toggle('open', on); };
    mb.addEventListener('click', () => setOpen(!sb.classList.contains('open')));
    sb.addEventListener('click', (e) => {
      if (e.target === sb || e.target.closest('.logo-home') || e.target.closest('.sub-item-btn')) { setOpen(false); return; }
      // 세부 카테고리가 없는 메뉴를 눌렀을 때는 바로 닫는다 (있으면 열어둬서 고르게 한다)
      if (e.target.closest('.nav-btn') && !sb.querySelector('.sub-list')) setOpen(false);
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setOpen(false); });
    window.addEventListener('resize', () => { if (window.innerWidth > 640) setOpen(false); });
  })();

  function renderSidebar() {
    navListEl.innerHTML = '';
    if (subListWrapEl) subListWrapEl.innerHTML = '';
    const entries = [{ id: 'all', name: 'All', shortName: 'All' }, ...worlds];

    entries.forEach((entry) => {
      const item = document.createElement('div');
      item.className = 'nav-item';

      const btn = document.createElement('button');
      btn.className = 'nav-btn' + (activeWorld === entry.id && !(showNotice && noticeEnabled()) ? ' is-active' : '');
      btn.textContent = entry.shortName || entry.name;
      btn.addEventListener('click', () => {
        activeWorld = entry.id;
        activeSubFilter = null;
        showNotice = false;
        renderSidebar();
        renderGallery();
      });
      item.appendChild(btn);

      const subField = sidebarCategoryField(entry);
      const subSource = subField ? distinctFieldValues(entry.id, subField.key) : null;
      if (subSource && subSource.length > 0 && activeWorld === entry.id) {
        const subList = document.createElement('ul');
        subList.className = 'sub-list';

        const allSub = document.createElement('li');
        allSub.className = 'sub-item';
        const allSubBtn = document.createElement('button');
        allSubBtn.className = 'sub-item-btn' + (!activeSubFilter ? ' is-active' : '');
        allSubBtn.textContent = '전체';
        allSubBtn.addEventListener('click', () => {
          activeSubFilter = null;
          renderSidebar();
          renderGallery();
        });
        allSub.appendChild(allSubBtn);
        subList.appendChild(allSub);

        subSource.forEach((sub) => {
          const li = document.createElement('li');
          li.className = 'sub-item';
          const subBtn = document.createElement('button');
          subBtn.className = 'sub-item-btn' + (activeSubFilter === sub ? ' is-active' : '');
          subBtn.textContent = sub;
          subBtn.addEventListener('click', () => {
            activeSubFilter = sub;
            renderSidebar();
            renderGallery();
          });
          li.appendChild(subBtn);
          subList.appendChild(li);
        });

        // 모바일(가로로 넘기는 탭 줄)에서만 하위 카테고리를 탭 줄 바깥의 별도 영역에 둔다.
        // 그래야 하위 카테고리 개수에 따라 탭 줄 자체의 높이가 늘어나지 않는다.
        // 그 외(세로로 나열되는 넓은 화면)에서는 원래대로 선택된 탭 바로 아래에 붙인다.
        // (좁은 화면도 이제 세로 메뉴라서, 선택된 탭 바로 아래에 붙인다)
        item.appendChild(subList);
      }

      navListEl.appendChild(item);
    });
  }

  // ---------- 갤러리 ----------
  // "순서 편집" 버튼은 (전체 보기가 아닌) 세계관 하나를 보고 있고 + 토큰이 등록돼 있을
  // 때 보여준다. 다른 세계관으로 넘어가거나 "전체"로 가면 편집 모드도 자동으로 꺼서,
  // 안 보이는 채로 계속 켜져있지 않게 한다.
  function updateOrderEditButton() {
    if (!orderEditBtnEl) return;
    const canEdit = activeWorld !== 'all' && canEditNow();
    orderEditBtnEl.style.display = canEdit ? '' : 'none';
    if (!canEdit && editOrderMode) {
      editOrderMode = false;
    }
    orderEditBtnEl.classList.toggle('is-active', editOrderMode);
    orderEditBtnEl.textContent = editOrderMode ? '✓ 순서 편집 완료' : '↕ 순서 편집';
  }

  // 수동으로 끌어서 정해둔 순서(world.groupOrder[key])가 있으면 그 위치로 당겨오고,
  // 아직 순서를 안 정한 캐릭터들끼리는 원래 있던 상대 순서(자동 정렬 결과)를 그대로
  // 유지한다 — Array.sort는 안정 정렬이라 "순서 미지정 = 동점"이면 원래 순서가 보존된다.
  function applyManualOrderOverride(list, world, key) {
    const groupOrder = world && world.groupOrder;
    const order = groupOrder && (groupOrder[`${activeViewKey()}::${key}`] || groupOrder[key]);
    if (!order || !order.length) return list;
    return [...list].sort((a, b) => {
      const ia = order.indexOf(a.id);
      const ib = order.indexOf(b.id);
      const sa = ia === -1 ? Infinity : ia;
      const sb = ib === -1 ? Infinity : ib;
      return sa - sb;
    });
  }

  // 드래그로 순서를 바꾸는 SortableJS를 각 갤러리 구역(.card-row)에 걸어준다. 편집 모드가
  // 꺼져 있거나 지금 특정 세계관을 보고 있지 않으면, 기존에 걸려있던 것만 떼어내고 끝낸다.
  function refreshSortableInstances(world) {
    sortableInstances.forEach((s) => s.destroy());
    sortableInstances = [];
    galleryEl.classList.toggle('order-editing', editOrderMode);
    if (!editOrderMode || !world) return;
    if (typeof Sortable === 'undefined') {
      console.warn('Sortable 라이브러리를 못 불러와서 순서 편집을 쓸 수 없어요.');
      return;
    }
    // 지금 "구역별로 묶어서" 보여주는 중이면(= .gallery-section들이 있으면), 구역
    // 제목(.gallery-section-title)을 손잡이 삼아 구역 전체도 드래그로 순서를 바꿀 수
    // 있게 한다. 구역이 없는(미분류 없이 쭉 나열되는) 화면에서는 걸지 않는다.
    const isGrouped = !!galleryEl.querySelector(':scope > .gallery-section');
    if (isGrouped) {
      const sectionInstance = Sortable.create(galleryEl, {
        handle: '.gallery-section-title',
        animation: 150,
        delay: 150,
        delayOnTouchOnly: true,
        touchStartThreshold: 5,
        onEnd: () => {
          const order = Array.from(galleryEl.children)
            .map((section) => section.dataset.sectionGroupName)
            .filter(Boolean);
          persistSectionOrder(world.id, order);
        },
      });
      sortableInstances.push(sectionInstance);
    }

    galleryEl.querySelectorAll('.card-row').forEach((row) => {
      const groupName = row.dataset.groupName || '__others__';
      const instance = Sortable.create(row, {
        animation: 150,
        delay: 150, // 짧게 눌러서 바로 드래그가 시작되게 하되, 스크롤하려는 손짓과는 구분되게
        delayOnTouchOnly: true,
        touchStartThreshold: 5,
        onEnd: () => {
          const ids = Array.from(row.children)
            .map((el) => el.dataset.charId)
            .filter(Boolean);
          persistGroupOrder(world.id, groupName, ids);
        },
      });
      sortableInstances.push(instance);
    });
  }

