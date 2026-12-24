  // ETC처럼 세계관 하나에 출처가 다 제각각인 캐릭터들이 섞여 있을 때를 위한 섹션.
  // 템플릿(worlds.json)에는 손대지 않고, 지금 이 캐릭터 하나한테만 적용되는 항목을
  // 자유롭게 추가/삭제/이름변경 할 수 있다 — 저장은 "저장하기"를 눌렀을 때 이 캐릭터의
  // JSON 파일 안에 customFields로 같이 담겨서 이뤄진다.
  // 전용 프로필 묶음(점선 상자)을 템플릿 항목 목록 안의 저장된 자리로 옮기고,
  // 제목을 잡고 끌어서 다른 항목 사이로 옮길 수 있게 한다.
  function placeCustomBlock(block) {
    const rowsWrap = document.querySelector('#dynamicFieldsContainer .field-manager-rows');
    if (!rowsWrap) return;
    const rows = Array.from(rowsWrap.children).filter((el) => el !== block);
    let ref = null; // 이 요소 "앞"에 끼운다. null이면 맨 끝.
    if (currentCustomAfter === '__top') ref = rows[0] || null;
    else if (currentCustomAfter) {
      const idx = rows.findIndex((el) => el.dataset.rowFieldKey === currentCustomAfter);
      if (idx !== -1) ref = rows[idx + 1] || null;
    }
    rowsWrap.insertBefore(block, ref);
    if (typeof Sortable === 'undefined') return;
    // 다시 그릴 때마다 중복으로 걸리지 않게, 이전에 건 드래그는 먼저 정리한다.
    if (rowsWrap._customSortable) rowsWrap._customSortable.destroy();
    // 주의: draggable을 전용 블록 하나로 좁히면 다른 항목 위로 지나가도 "놓을 자리"로 인식되지 않아서
    // 안 움직인다. 그래서 draggable은 기본(모든 줄)으로 두고, 손잡이(handle)만 블록 제목으로 한정한다.
    rowsWrap._customSortable = Sortable.create(rowsWrap, {
      handle: '#customFieldsContainer > .form-section-title',
      animation: 150,
      delay: 150,
      delayOnTouchOnly: true,
      touchStartThreshold: 5,
      onEnd: () => {
        const prev = block.previousElementSibling;
        if (!prev) currentCustomAfter = '__top';
        else if (!block.nextElementSibling) currentCustomAfter = '';
        else currentCustomAfter = prev.dataset.rowFieldKey || '';
      },
    });
  }

  function renderCustomFieldsSection(w, existingValues) {
    const container = document.getElementById('customFieldsContainer');
    if (!container) return;
    container.innerHTML = '';
    container.classList.remove('form-chapter');
    if (!w || !w.perCharacterFields) return;
    container.classList.add('form-chapter');

    const header = document.createElement('h3');
    header.className = 'form-section-title';
    header.textContent = '캐릭터 전용 프로필';
    container.appendChild(header);
    const hint = document.createElement('p');
    hint.className = 'form-hint';
    hint.textContent = '템플릿 외의 프로필 항목을 추가할 수 있어요. 제목을 끌어서 원하는 항목 사이로 옮길 수 있어요.';
    container.appendChild(hint);

    const fieldMgr = document.createElement('div');
    fieldMgr.className = 'field-manager';
    const typeBadgeText = { tags: '태그', textarea: '긴 글', collapse: '접은 글', rating: '레이팅', entries: '엔트리' };

    currentCustomFields.forEach((f) => {
      const rawVal = existingValues ? existingValues[f.key] : null;
      const row = document.createElement('div');
      row.className = 'field-manager-row';

      const label = document.createElement('div');
      label.className = 'form-label field-manager-label';

      const labelEditRow = document.createElement('div');
      labelEditRow.className = 'field-manager-label-edit-row';
      const labelInput = document.createElement('input');
      labelInput.type = 'text';
      labelInput.className = 'field-manager-label-edit';
      labelInput.value = f.label;
      labelInput.addEventListener('change', () => {
        const v = labelInput.value.trim();
        f.label = v || f.label;
        labelInput.value = f.label;
      });
      labelEditRow.appendChild(labelInput);
      if (typeBadgeText[f.type]) {
        const badge = document.createElement('span');
        badge.className = 'field-type-tag';
        badge.textContent = typeBadgeText[f.type];
        labelEditRow.appendChild(badge);
      }
      label.appendChild(labelEditRow);


      if (f.type === 'tags') {
        const c = document.createElement('div');
        label.appendChild(c);
        currentFieldWidgets[f.key] = mountTagInput(c, rawVal);
      } else if (f.type === 'textarea' || f.type === 'collapse') {
        mountRichText(label, f.key, rawVal);
      } else if (f.type === 'rating') {
        const c = document.createElement('div');
        label.appendChild(c);
        currentFieldWidgets[f.key] = mountRatingInput(c, rawVal);
      } else if (f.type === 'entries') {
        const c = document.createElement('div');
        label.appendChild(c);
        currentFieldWidgets[f.key] = mountEntryListInput(c, Array.isArray(rawVal) ? rawVal : []);
      } else {
        mountRichText(label, f.key, rawVal, true);
      }
      row.appendChild(label);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'field-manager-del';
      delBtn.textContent = '×';
        delBtn.title = '삭제';
        delBtn.setAttribute('aria-label', '삭제');
      delBtn.addEventListener('click', () => {
        const snap = snapshotFieldValues(currentCustomFields);
        currentCustomFields = currentCustomFields.filter((x) => x.key !== f.key);
        renderCustomFieldsSection(w, { ...(existingValues || {}), ...snap });
      });
      row.appendChild(delBtn);

      fieldMgr.appendChild(row);
    });

    const addRow = document.createElement('div');
    addRow.className = 'field-manager-add';
    addRow.innerHTML = `
      <input type="text" class="form-input" id="newCustomFieldLabel" placeholder="새 항목 이름 (예: 포켓몬 타입)">
      <select class="form-input" id="newCustomFieldType">
        <option value="text">텍스트 입력</option>
        <option value="tags">태그 입력</option>
        <option value="textarea">긴 글(소개·성격 등)</option>
        <option value="collapse">접은 글(눌러야 펼쳐짐)</option>
        <option value="rating">레이팅(별점)</option>
        <option value="entries">엔트리 목록(이미지+이름+설명)</option>
      </select>
      <button type="button" class="field-manager-add-btn" id="newCustomFieldBtn">+ 이 캐릭터에 항목 추가</button>
    `;
    fieldMgr.appendChild(addRow);
    container.appendChild(fieldMgr);

    placeCustomBlock(container);

    document.getElementById('newCustomFieldBtn').addEventListener('click', () => {
      const labelVal = document.getElementById('newCustomFieldLabel').value.trim();
      const typeVal = document.getElementById('newCustomFieldType').value;
      if (!labelVal) return;
      const snap = snapshotFieldValues(currentCustomFields);
      currentCustomFields.push({ key: 'cf_' + Date.now() + Math.random().toString(36).slice(2, 6), label: labelVal, type: typeVal });
      renderCustomFieldsSection(w, { ...(existingValues || {}), ...snap });
    });
  }

  // 다른 탭/다른 기기에서 이 사이트를 동시에 열어놓고 있을 수 있으므로, worlds.json은
  // 절대 "내가 기억하는 예전 버전 전체"를 그대로 덮어쓰지 않는다. 대신 저장할 때마다
  // 깃허브에 실제로 올라가 있는 최신 내용을 다시 받아와서, 그 위에 "이번에 하려던 변경 하나"만
  // 다시 적용한 다음 저장한다. 이러면 다른 곳에서 그 사이에 만들어둔 변경이 있어도
  // 서로 덮어쓰지 않고 같이 남는다.
  async function fetchLiveWorlds() {
    // cache: 'no-store'가 중요하다 — 브라우저가 이 GET 응답을 잠깐이라도 캐시해버리면,
    // "최신 sha를 다시 받아서 재시도"를 해도 실제로는 캐시된 옛날 sha를 또 받아오게 되고,
    // 그러면 재시도를 몇 번을 해도 계속 같은 "does not match" 충돌이 반복된다.
    const token = getToken();
    const headers = { Accept: 'application/vnd.github+json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(
      `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${WORLDS_PATH}?ref=${GITHUB_BRANCH}`,
      { headers, cache: 'no-store' }
    );
    if (!res.ok) throw new Error(`세계관 파일을 불러오지 못했어요 (${res.status})`);
    const data = await res.json();
    const decoded = b64DecodeUnicode(data.content);
    return { data: JSON.parse(decoded), sha: data.sha };
  }

  // mutateFn(freshWorlds)는 방금 깃허브에서 받아온 "가장 최신" worlds 배열을 직접 바꾸는
  // 함수다. 저장이 sha 충돌로 실패하면, 최신 내용을 다시 받아서 mutateFn을 한 번 더
  // 적용해보는 식으로 최대 다섯 번까지 재시도한다(재시도 사이에 짧게 무작위 지연을 둬서
  // 다른 탭/기기와 동시에 계속 부딪히는 걸 줄인다).
  async function applyWorldsChange(mutateFn) {
    const token = getToken();
    if (!token) {
      window.alert('세계관/항목 구조를 저장하려면 먼저 왼쪽 아래 설정 아이콘에서 토큰을 등록해주세요.');
      return false;
    }
    const maxAttempts = 5;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        const { data: freshWorlds, sha } = await fetchLiveWorlds();
        mutateFn(freshWorlds);
        const content = b64EncodeUnicode(JSON.stringify(freshWorlds, null, 2));
        const result = await githubPutFile(WORLDS_PATH, content, 'Update worlds.json (field template)', sha);
        worlds = freshWorlds;
        worldsSha = result.content ? result.content.sha : undefined;
        return true;
      } catch (err) {
        const isConflict = /sha|does not match|expected/i.test(err.message || '');
        if (!isConflict || attempt === maxAttempts - 1) {
          console.error(err);
          window.alert('세계관 저장에 실패했어요: ' + err.message);
          return false;
        }
        await new Promise((r) => setTimeout(r, 150 + Math.random() * 250));
        // 충돌이면 루프를 다시 돌면서 최신 내용을 받아 다시 시도한다.
      }
    }
    return false;
  }

  // 항목을 빠르게 여러 번 연달아 바꾸면(체크박스 연속 클릭 등) 저장 요청이 동시에 여러 번
  // 실행될 수 있으므로, 한 번에 하나씩 순서대로만 실행되도록 줄을 세운다.
  let worldsSaveQueue = Promise.resolve(true);
  function saveWorldsWithMutation(mutateFn) {
    const run = worldsSaveQueue.then(() => applyWorldsChange(mutateFn));
    worldsSaveQueue = run.catch(() => false);
    return run;
  }

  // 항목 하나짜리 값을 지금 화면(DOM)에서 그대로 읽어오는 공통 로직. 템플릿 공통 항목
  // (world.fields)이든, 캐릭터 전용 항목(currentCustomFields)이든 똑같이 쓸 수 있다.
  function snapshotFieldValues(fieldsArr) {
    const snap = {};
    (fieldsArr || []).forEach((f) => {
      if (f.key === 'name') return;
      if (f.type === 'tags' || (f.type === 'category' && f.multi)) {
        snap[f.key] = currentFieldWidgets[f.key] ? currentFieldWidgets[f.key].getValues() : [];
      } else if (f.type === 'rating') {
        snap[f.key] = currentFieldWidgets[f.key] ? currentFieldWidgets[f.key].getValue() : 0;
      } else if (f.type === 'entries') {
        // 참고: 엔트리 안에서 새로 고른(아직 저장 안 된) 이미지 파일은 스냅샷에 담을 수 없어서
        // 항목을 추가/삭제하는 등 폼이 다시 그려지면 그 이미지 선택은 다시 해야 한다
        // (캐릭터 이미지(1)/(2) 칸도 원래 같은 제약이 있다).
        snap[f.key] = currentFieldWidgets[f.key] ? currentFieldWidgets[f.key].getEntries() : [];
      } else if (f.type === 'textarea' || f.type === 'collapse' || f.type === 'text') {
        const rt = document.querySelector(`.richtext-editable[data-field-key="${f.key}"]`);
        snap[f.key] = rt ? rt.innerHTML : '';
      } else {
        const inp = document.querySelector(`[data-field-key="${f.key}"]`);
        snap[f.key] = inp ? inp.value : '';
      }
    });
    return snap;
  }

  // 항목을 추가/삭제/순서변경 하면서 다시 그릴 때, 이미 폼에 입력해둔 값을 잃지 않도록
  // 현재 화면에 있는 값을 먼저 스냅샷으로 떠 둔다.
  function snapshotFormValues(world) {
    const nameInput = document.querySelector('[data-field-key="name"]');
    const snap = { name: nameInput ? nameInput.value : '', fields: {} };
    if (world.useGradeClass) {
      const g = document.getElementById('fGrade');
      const c = document.getElementById('fClass');
      snap.grade = g && g.value !== '' ? Number(g.value) : null;
      snap.class = c ? c.value : null;
    }
    Object.assign(snap.fields, snapshotFieldValues(world.fields || []));
    Object.assign(snap.fields, snapshotFieldValues(currentCustomFields));
    if (partOverrideWidget) {
      snap.fields.partOverrides = partOverrideWidget.getValue();
      snap.fields.seriesCharacter = currentSeriesOn;
    }
    return snap;
  }

  async function addFieldToWorld(world, label, type) {
    const snap = snapshotFormValues(world);
    const key = 'f_' + Date.now();
    const ok = await saveWorldsWithMutation((freshWorlds) => {
      const w = freshWorlds.find((x) => x.id === world.id);
      if (w) {
        w.fields = w.fields || [];
        w.fields.push({ key, label, type });
      }
    });
    const freshWorld = worldById(world.id) || world;
    if (ok) renderDynamicSection(freshWorld, snap, null);
  }

  async function removeFieldFromWorld(world, key) {
    if (!window.confirm('이 항목을 삭제할까요? (기존 캐릭터의 값은 남아있지만 화면에 더 이상 보이지 않아요)')) return;
    const snap = snapshotFormValues(world);
    const ok = await saveWorldsWithMutation((freshWorlds) => {
      const w = freshWorlds.find((x) => x.id === world.id);
      if (w) w.fields = (w.fields || []).filter((f) => f.key !== key);
    });
    const freshWorld = worldById(world.id) || world;
    if (ok) renderDynamicSection(freshWorld, snap, null);
  }

  // 항목 순서를 ▲▼ 한 칸씩 말고 드래그로 한 번에 옮기기 위한 SortableJS 연결.
  // 폼이 다시 그려질 때마다(항목 추가/삭제/이름변경 등으로 renderDynamicSection이 재호출될
  // 때마다) 새 rowsWrap에 다시 걸어야 하므로, 이전 인스턴스가 있으면 먼저 정리한다.
  let fieldManagerSortable = null;
  function wireFieldManagerDrag(rowsWrap, world) {
    if (fieldManagerSortable) {
      fieldManagerSortable.destroy();
      fieldManagerSortable = null;
    }
    if (typeof Sortable === 'undefined') return;
    fieldManagerSortable = Sortable.create(rowsWrap, {
      handle: '.field-manager-move',
      animation: 150,
      delay: 150,
      delayOnTouchOnly: true,
      touchStartThreshold: 5,
      onEnd: () => {
        const order = Array.from(rowsWrap.children)
          .map((row) => row.dataset.rowFieldKey)
          .filter(Boolean);
        reorderFieldsInWorld(world, order);
      },
    });
  }

  // 드래그로 정해진 새 순서(키 배열) 그대로 worlds.json에 저장한다.
  async function reorderFieldsInWorld(world, newKeyOrder) {
    const snap = snapshotFormValues(world);
    const ok = await saveWorldsWithMutation((freshWorlds) => {
      const w = freshWorlds.find((x) => x.id === world.id);
      if (!w) return;
      const arr = w.fields || [];
      const byKey = new Map(arr.map((f) => [f.key, f]));
      const reordered = newKeyOrder.map((k) => byKey.get(k)).filter(Boolean);
      // 혹시 드래그 순간 다른 곳에서 먼저 바뀌어 빠진 항목이 있으면 유실되지 않게 맨 뒤에 붙인다.
      arr.forEach((f) => {
        if (!newKeyOrder.includes(f.key)) reordered.push(f);
      });
      w.fields = reordered;
    });
    if (!ok) {
      window.alert('순서 저장에 실패했어요. 다시 시도해주세요.');
    }
    const freshWorld = worldById(world.id) || world;
    renderDynamicSection(freshWorld, snap, null);
  }

  async function moveFieldInWorld(world, key, direction) {
    const snap = snapshotFormValues(world);
    const ok = await saveWorldsWithMutation((freshWorlds) => {
      const w = freshWorlds.find((x) => x.id === world.id);
      if (!w) return;
      const arr = w.fields || [];
      const idx = arr.findIndex((f) => f.key === key);
      const newIdx = idx + direction;
      if (idx === -1 || newIdx < 0 || newIdx >= arr.length) return;
      [arr[idx], arr[newIdx]] = [arr[newIdx], arr[idx]];
    });
    if (ok) {
      const freshWorld = worldById(world.id) || world;
      renderDynamicSection(freshWorld, snap, null);
    }
  }

  async function renameFieldInWorld(world, key, newLabel) {
    const f = (world.fields || []).find((f) => f.key === key);
    if (!f || f.label === newLabel) return;
    const prevLabel = f.label;
    const ok = await saveWorldsWithMutation((freshWorlds) => {
      const w = freshWorlds.find((x) => x.id === world.id);
      const target = w && (w.fields || []).find((ff) => ff.key === key);
      if (target) target.label = newLabel;
    });
    if (!ok) {
      // 저장 실패: 입력창을 원래 라벨로 되돌린다
      document.querySelectorAll('.field-manager-label-edit').forEach((inp) => {
        if (inp.value === newLabel) inp.value = prevLabel;
      });
    }
  }

