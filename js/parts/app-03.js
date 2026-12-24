  // 지금 보고 있는 하위 필터(神世界라면 "부") 화면에서, 구역들이 뜨는 순서를 저장한다.
  async function persistSectionOrder(worldId, order) {
    const key = activeViewKey();
    const ok = await saveWorldsWithMutation((freshWorlds) => {
      const w = freshWorlds.find((x) => x.id === worldId);
      if (!w) return;
      w.sectionOrder = w.sectionOrder || {};
      w.sectionOrder[key] = order;
    });
    if (!ok) {
      window.alert('구역 순서 저장에 실패했어요. 다시 시도해주세요 (새로고침하면 방금 바꾼 순서는 사라져요).');
    }
  }

  // 이 세계관(worldId)의 이 구역(groupName)에 대한 새 순서를, "지금 보고 있던 하위
  // 필터" 기준으로 저장한다(예: 신세계라면 지금 고른 "부"별로 따로). 다른 데서 먼저
  // 저장해서 버전이 어긋나 있어도 applyWorldsChange()가 최신 내용을 다시 받아 자동으로
  // 재시도한다.
  async function persistGroupOrder(worldId, groupName, ids) {
    const key = `${activeViewKey()}::${groupName}`;
    const ok = await saveWorldsWithMutation((freshWorlds) => {
      const w = freshWorlds.find((x) => x.id === worldId);
      if (!w) return;
      w.groupOrder = w.groupOrder || {};
      w.groupOrder[key] = ids;
    });
    if (!ok) {
      window.alert('순서 저장에 실패했어요. 다시 시도해주세요 (새로고침하면 방금 바꾼 순서는 사라져요).');
    }
  }

  function renderGallery() {
    updateOrderEditButton();
    refreshCreateButtonVisibility();
    galleryEl.innerHTML = '';

    if (showNotice && noticeEnabled()) {
      renderNoticeView();
      refreshSortableInstances(null);
      return;
    }

    // 캐릭터 목록 자체를 못 불러온 상태라면, "아직 등록된 캐릭터가 없어요"처럼
    // 실제로 비어있는 것과 헷갈릴 수 있는 문구 대신 진짜 원인을 보여준다.
    if (charactersLoadFailed) {
      const warn = document.createElement('p');
      warn.className = 'empty-msg';
      warn.textContent = `캐릭터 목록을 불러오지 못했어요 (${charactersLoadError || '알 수 없는 오류'}). 잠시 후 새로고침해주세요.`;
      galleryEl.appendChild(warn);
      refreshSortableInstances(null);
      return;
    }

    if (partiallyFailedCharacterNames.length > 0) {
      const warn = document.createElement('p');
      warn.className = 'empty-msg partial-load-warn';
      warn.textContent = `${partiallyFailedCharacterNames.join(', ')} 캐릭터를 불러오지 못했어요(네트워크 문제로 보여요 — 저장된 내용이 지워진 건 아니에요). 새로고침해보세요.`;
      galleryEl.appendChild(warn);
    }

    const world = activeWorld === 'all' ? null : worldById(activeWorld);
    const filtered = getFiltered();
    const groupField = world ? galleryCategoryField(world) : null;
    // 神世界(sinsekai)는 세부 카테고리를 고르지 않았을 때도 갤러리 구역 나누기를 유지하고,
    // 그 외 세계관은 "전체"를 눌렀을 때(하위 필터를 고르지 않았을 때)는 구역 나누기 없이
    // 그냥 이름순으로 쭉 보여준다.
    const keepGrouping = world && (world.id === 'sinsekai' || !!activeSubFilter);

    if (world && groupField && keepGrouping) {
      renderGroupedGallery(filtered, world, groupField);
    } else {
      renderFlatGallery(sortForWorld(filtered, world), world);
    }
    refreshSortableInstances(world);
  }

  function renderFlatGallery(list, world) {
    if (list.length === 0) {
      const msg = document.createElement('p');
      msg.className = 'empty-msg';
      msg.textContent = '아직 등록된 캐릭터가 없어요.';
      galleryEl.appendChild(msg);
    }
    const grid = document.createElement('div');
    grid.className = 'card-row';
    grid.dataset.groupName = '__flat__';
    const ordered = applyManualOrderOverride(list, world, '__flat__');
    ordered.forEach((c) => grid.appendChild(buildCard(c, world)));
    galleryEl.appendChild(grid);
  }

  // 보통은 그 캐릭터의 실제 항목 값(들)을 그대로 구역 이름으로 쓰지만, 두 가지 예외가 있다.
  // 1) OC의 "아오소라 시" 화면에 거주지로 끼어든 YMKB 손님 캐릭터는 "학교" 항목 값이 아예
  //    없다. YMKB(유메키보 고등학교) 자체가 아오소라 시에 있는 학교라는 설정이라, 미분류로
  //    두지 않고 이 이름으로 고정해서 묶어 보여준다. 다른 거주지(예: 요조라 시)로 끼어든
  //    YMKB 손님은 유메키보 학생이라고 할 수 없으니 그냥 미분류로 둔다.
  // 2) 神世界 캐릭터가 지금 보고 있는 "부"에 대해 소속을 따로 정해둔 경우(예: 평소엔 이원향
  //    소속이지만 3부에서만 오토리 일행으로 적어둔 캐릭터) — 그 부를 보고 있을 때는 기본
  //    소속 대신 그 부에 적어둔 소속으로 묶는다. 재정의가 없는 부(또는 "전체")에서는 그냥
  //    기본 소속 그대로 쓴다.
  function galleryGroupValuesFor(c, groupField, world) {
    if (world && world.id === OC_WORLD_ID && c.world === YMKB_WORLD_ID) {
      return activeSubFilter === YMKB_SCHOOL_CITY ? [YMKB_SCHOOL_NAME_FOR_OC] : [];
    }
    if (world && seriesCharacterOn(c) && activeSubFilter) {
      const overrides = c.fields && c.fields.partOverrides;
      const overridden = overrides && overrides[activeSubFilter];
      if (Array.isArray(overridden) && overridden.length) return overridden;
    }
    return fieldValuesAsList(fieldValue(c, groupField.key));
  }

  function renderGroupedGallery(list, world, groupField) {
    // 미리 정해둔 목록이 아니라, 지금 이 세계관에 실제로 존재하는 캐릭터들의
    // 값만 모아서(자모/숫자 순 정렬) 구역을 만든다.
    const known = [];
    list.forEach((c) => galleryGroupValuesFor(c, groupField, world).forEach((v) => known.push(v)));
    const groupNames = Array.from(new Set(known)).sort((a, b) => a.localeCompare(b, 'ko', { numeric: true }));

    const sections = groupNames.map((groupName) => ({
      key: groupName,
      title: groupName,
      items: list
        .filter((c) => galleryGroupValuesFor(c, groupField, world).includes(groupName))
        .sort((a, b) => groupOrderCompare(a, b, world, groupName)),
    }));

    const others = list
      .filter((c) => galleryGroupValuesFor(c, groupField, world).length === 0)
      .sort((a, b) => groupOrderCompare(a, b, world, '__others__'));
    if (others.length > 0) {
      sections.push({ key: '__others__', title: '미분류', items: others });
    }

    // 구역(소속/학교 등) 자체가 뜨는 순서도 직접 끌어서 정해둘 수 있는데, 그 순서는
    // "지금 보고 있는 하위 필터(神世界라면 부)" 별로 따로 저장돼 있다. 저장된 순서가
    // 없으면 방금 만든 가나다순 그대로 쓴다.
    const savedSectionOrder = world && world.sectionOrder && world.sectionOrder[activeViewKey()];
    if (savedSectionOrder && savedSectionOrder.length) {
      sections.sort((a, b) => {
        const ia = savedSectionOrder.indexOf(a.key);
        const ib = savedSectionOrder.indexOf(b.key);
        const sa = ia === -1 ? Infinity : ia;
        const sb = ib === -1 ? Infinity : ib;
        return sa - sb;
      });
    }

    sections.forEach(({ key, title, items }) => {
      const section = document.createElement('section');
      section.className = 'gallery-section';
      section.dataset.sectionGroupName = key;
      const header = document.createElement('h2');
      header.className = 'gallery-section-title';
      header.textContent = title;
      section.appendChild(header);
      const row = document.createElement('div');
      row.className = 'card-row';
      row.dataset.groupName = key;
      items.forEach((c) => row.appendChild(buildCard(c, world)));
      section.appendChild(row);
      galleryEl.appendChild(section);
    });
  }

  // 이미지 무단 저장 방지: 우클릭(데스크탑) / 길게 누르기(아이폰·아이패드)로 저장되지 않도록 막는다.
  // (완벽히 막을 수는 없지만 - 스크린샷까지는 못 막음 - 기본적인 저장 시도는 차단된다)
  function protectImage(img) {
    img.setAttribute('draggable', 'false');
    img.classList.add('no-save-image');
    img.addEventListener('contextmenu', (e) => e.preventDefault());
    img.addEventListener('dragstart', (e) => e.preventDefault());
  }

  function buildCard(c, world) {
    const card = document.createElement('div');
    card.className = 'char-card';
    card.dataset.charId = c.id;
    const imgWrap = document.createElement('div');
    imgWrap.className = 'char-card-image-wrap';
    if (c.image) {
      const img = document.createElement('img');
      img.className = 'char-card-image';
      img.src = assetUrl(c.image);
      img.alt = c.name;
      protectImage(img);
      img.onerror = () => {
        imgWrap.innerHTML = PERSON_ICON;
        imgWrap.querySelector('svg').classList.add('char-card-placeholder-icon');
      };
      imgWrap.appendChild(img);
    } else {
      imgWrap.innerHTML = PERSON_ICON;
      imgWrap.querySelector('svg').classList.add('char-card-placeholder-icon');
    }
    card.appendChild(imgWrap);
    const info = document.createElement('div');
    info.className = 'char-card-info';
    info.innerHTML = `<span class="char-card-name">${c.name}</span>${cardAuxHtml(c, world)}`;
    card.appendChild(info);
    card.addEventListener('click', () => {
      if (editOrderMode) return; // 순서 편집 중에는 눌러도 프로필이 안 열리고, 끌어서 옮기는 데만 쓰인다
      openModal(c);
    });
    return card;
  }

  // ---------- 태그 표시(읽기 전용) ----------
  function renderTagPills(values) {
    if (!Array.isArray(values) || values.length === 0) return '-';
    return `<span class="pill-group">${values
      .map((v) => `<span class="pill">${v}</span>`)
      .join('')}</span>`;
  }

  // ---------- 상세 모달 ----------
  function openModal(c) {
    const world = worldById(c.world);
    const worldColor = worldTagColor(world);

    // 항목을 그녀가 정렬해둔 순서 그대로 위에서부터 배치한다(텍스트 항목 - 긴 글 - 텍스트 항목
    // 순서로 섞여 있어도 그 순서 그대로 보이도록, 짧은 항목들을 모았다가 긴 글/접은글 항목을
    // 만나면 그때까지 모은 걸 먼저 내보내고 이어서 긴 글/접은글을 넣는 식으로 처리한다).
    let pendingRows = [];
    if (world && world.useGradeClass) {
      pendingRows.push({ type: 'text', label: '학년', value: c.grade ?? '-' });
      pendingRows.push({ type: 'text', label: '학급', value: c.class ?? '-' });
    }

    // 레이팅(별점) 항목은 연속으로 나오면 한 줄에 하나씩이 아니라 2열로 묶어서 보여준다.
    // 그리고 어느 쪽이든 그 줄 블록의 "맨 마지막"에는 밑줄을 안 그어서, 바로 다음에
    // 오는 접은글/긴글 섹션의 윗줄과 겹쳐서 줄이 두 개로 보이는 문제를 없앤다.
    function rowsBlockHtml(rows) {
      if (rows.length === 0) return '';
      // 일반 텍스트 항목도 레이팅 항목처럼 2열로 나란히 보여준다. 항목 개수가 홀수여서
      // 마지막 한 줄만 짝이 안 맞을 때는, 반 칸만 차지하고 비어있지 않도록 한 줄 전체를 차지하게 한다.
      const totalGridRows = Math.ceil(rows.length / 2);
      const isOddCount = rows.length % 2 === 1;
      let html = '<div class="modal-fields">';
      rows.forEach((r, idx) => {
        const gridRowIdx = Math.floor(idx / 2);
        const isLastRow = gridRowIdx === totalGridRows - 1;
        const isDanglingLast = isOddCount && idx === rows.length - 1;
        const classes = ['modal-field-row'];
        if (isLastRow) classes.push('no-border');
        if (isDanglingLast) classes.push('modal-field-row-full');
        html += `
          <div class="${classes.join(' ')}">
            <div class="modal-field-label">${r.label}</div>
            <div class="modal-field-value">${r.value}</div>
          </div>
        `;
      });
      html += '</div>';
      return html;
    }

    // 템플릿 공통 항목 뒤에, 이 캐릭터만 따로 가지고 있는 항목(customFields, ETC처럼
    // "캐릭터마다 다른 항목 추가 허용"이 켜진 템플릿에서 생긴 것)을 이어서 보여준다.
    // 전용 프로필 묶음은 작성 창에서 끌어다 둔 자리(customAfter: 앞에 오는 템플릿 항목의 key)에 끼어 들어간다.
    // '__top'이면 맨 위, 없거나 찾을 수 없으면 맨 뒤.
    const templateFields = world && world.fields ? world.fields.filter((f) => f.key !== 'name') : [];
    const customList = Array.isArray(c.customFields) ? c.customFields : [];
    const tplKeys = templateFields.map((f) => f.key);
    const blockAfter = c.customAfter || '';
    const orderedFields = blockAfter === '__top'
      ? [...customList, ...templateFields]
      : tplKeys.indexOf(blockAfter) !== -1
        ? templateFields.reduce((acc, f) => acc.concat(f.key === blockAfter ? [f, ...customList] : [f]), [])
        : [...templateFields, ...customList];
    let sectionsHtml = '';
    let collapseCounter = 0;
    let prevSectionType = null;

    // 접은 글 항목들이 전부 끝나는 지점(더 이상 접은 글이 이어지지 않는 마지막 접은 글)에
    // 가로선을 그어 마무리해준다. 접은 글끼리 바로 이어질 때 사이사이 선을 생략하는 것과는 별개.
    let lastCollapseIdx = -1;
    orderedFields.forEach((f, i) => {
      if (f.type === 'collapse') lastCollapseIdx = i;
    });

    orderedFields.forEach((f, fieldIdx) => {
      const raw = fieldValue(c, f.key);
      if (f.type === 'textarea') {
        sectionsHtml += rowsBlockHtml(pendingRows);
        pendingRows = [];
        prevSectionType = 'textarea';
        if (raw) {
          sectionsHtml += `<h3 class="modal-section-title">${f.label}</h3><div class="modal-bio">${raw}</div>`;
        }
      } else if (f.type === 'collapse') {
        // 접은글 항목이 바로 이어서 여러 개 나올 때는, 그 사이사이에 매번 구분선을
        // 그으면 선이 너무 자주 겹쳐 보이므로, 앞에도 접은글이 곧바로 있었을 때는
        // (그 사이에 다른 항목이 끼어있지 않았다면) 윗줄을 생략한다.
        const hadPending = pendingRows.length > 0;
        sectionsHtml += rowsBlockHtml(pendingRows);
        pendingRows = [];
        const noLine = prevSectionType === 'collapse' && !hadPending;
        const isLastCollapse = fieldIdx === lastCollapseIdx;
        collapseCounter += 1;
        const cid = 'modalCollapse' + collapseCounter;
        sectionsHtml += `
          <div class="modal-collapse${noLine ? ' modal-collapse-noline' : ''}${isLastCollapse ? ' modal-collapse-end' : ''}">
            <button type="button" class="modal-collapse-toggle" data-target="${cid}">
              <span class="modal-collapse-arrow">▶</span><span>${f.label}</span>
            </button>
            <div class="modal-collapse-body" id="${cid}" hidden>${raw || '-'}</div>
          </div>
        `;
        prevSectionType = 'collapse';
      } else if (f.type === 'rating') {
        const n = Math.max(0, Math.min(5, Number(raw) || 0));
        const stars = '★'.repeat(n) + '☆'.repeat(5 - n);
        pendingRows.push({ type: 'rating', label: f.label, value: `<span class="modal-rating">${stars}</span>` });
      } else if (f.type === 'entries') {
        sectionsHtml += rowsBlockHtml(pendingRows);
        pendingRows = [];
        prevSectionType = 'entries';
        const list = Array.isArray(raw) ? raw : [];
        if (list.length > 0) {
          const itemsHtml = list
            .map(
              (entry) => `
                <div class="modal-entry-row">
                  <div class="modal-entry-image-wrap">
                    ${
                      entry.image
                        ? `<img src="${assetUrl(entry.image)}" class="modal-entry-image" alt="${entry.name || ''}">`
                        : `<div class="modal-entry-image-placeholder">${PERSON_ICON}</div>`
                    }
                  </div>
                  <div class="modal-entry-text">
                    <p class="modal-entry-name">${entry.name || '-'}</p>
                    ${entry.desc ? `<p class="modal-entry-desc">${entry.desc}</p>` : ''}
                  </div>
                </div>
              `
            )
            .join('');
          sectionsHtml += `<h3 class="modal-section-title">${f.label}</h3><div class="modal-entry-list">${itemsHtml}</div>`;
        }
      } else {
        const val = f.type === 'tags' || Array.isArray(raw) ? renderTagPills(raw) : raw || '-';
        pendingRows.push({ type: 'text', label: f.label, value: val });
      }
    });
    sectionsHtml += rowsBlockHtml(pendingRows);

    const profileImg = c.profileImage || c.image;
    // 수정하기/캐릭터 삭제는 저장용 개인 토큰을 등록해둔 사람(=실제 운영자)한테만 보이게 한다.
    // 그냥 구경하러 온 사람 화면에는 이 버튼들이 아예 나타나지 않는다.
    const canEdit = canEditNow();

    modalBody.innerHTML = `
      <div class="modal-image-wrap" id="modalImageWrap"></div>
      <p class="modal-name">${c.name}</p>
      <span class="modal-world-tag" style="background:${worldColor}">${world ? world.name : ''}</span>
      ${sectionsHtml}
      ${canEdit ? `<div class="modal-action-row"><button class="modal-edit-btn" id="modalDupBtn">복제</button><button class="modal-edit-btn" id="modalEditBtn">수정</button><button class="modal-delete-btn" id="modalDeleteBtn">삭제</button></div>` : ''}
    `;

    modalBody.querySelectorAll('.modal-collapse-toggle').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = document.getElementById(btn.getAttribute('data-target'));
        const wasHidden = target.hasAttribute('hidden');
        if (wasHidden) target.removeAttribute('hidden');
        else target.setAttribute('hidden', '');
        btn.classList.toggle('is-expanded', wasHidden);
      });
    });

    modalBody.querySelectorAll('.modal-entry-image').forEach((img) => protectImage(img));

    const imageWrap = document.getElementById('modalImageWrap');
    if (profileImg) {
      const img = document.createElement('img');
      img.className = 'modal-image';
      img.src = assetUrl(profileImg);
      img.alt = c.name;
      protectImage(img);
      img.onerror = () => {
        imageWrap.innerHTML = `<div class="modal-image-placeholder">${PERSON_ICON}</div>`;
      };
      imageWrap.appendChild(img);
    } else {
      imageWrap.innerHTML = `<div class="modal-image-placeholder">${PERSON_ICON}</div>`;
    }

    const groupField = world ? galleryCategoryField(world) : null;
    if (canEdit) {
      document.getElementById('modalEditBtn').addEventListener('click', () => {
        closeModal();
        openEditForm(c, world, groupField ? fieldValue(c, groupField.key) : null);
      });
      document.getElementById('modalDupBtn').addEventListener('click', () => {
        closeModal();
        openEditForm(null, world, groupField ? fieldValue(c, groupField.key) : null, c);
      });
      document.getElementById('modalDeleteBtn').addEventListener('click', () => {
        deleteCharacter(c);
      });
    }

    modalOverlay.classList.add('is-open');
  }

