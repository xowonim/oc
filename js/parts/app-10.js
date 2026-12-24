  // ---------- 사이트 설정(제목/로고/파비콘) 저장소 연동 ----------
  async function fetchSiteForSave() {
    const token = getToken();
    const headers = { Accept: 'application/vnd.github+json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(
      `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${SITE_PATH}?ref=${GITHUB_BRANCH}`,
      { headers, cache: 'no-store' }
    );
    if (res.status === 404) return { data: {}, sha: undefined };
    if (!res.ok) throw new Error(`사이트 설정 파일을 불러오지 못했어요 (${res.status})`);
    const body = await res.json();
    return { data: JSON.parse(b64DecodeUnicode(body.content)), sha: body.sha };
  }

  // 동시에 여러 번 눌러도 한 번에 하나씩 순서대로 저장되게 줄을 세운다. 저장할 때마다 깃허브의
  // 최신 내용을 받아서 그 위에 이번 변경만 적용하므로, 제목/로고/파비콘이 서로 덮어쓰지 않는다.
  let siteSaveQueue = Promise.resolve();
  function saveSiteWithMutation(mutateFn) {
    const run = siteSaveQueue.then(async () => {
      if (!getToken()) return { ok: false, message: '토큰이 없어요.' };
      const maxAttempts = 4;
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        try {
          const { data, sha } = await fetchSiteForSave();
          mutateFn(data);
          await githubPutFile(SITE_PATH, b64EncodeUnicode(JSON.stringify(data, null, 2)), 'Update site settings', sha);
          applySiteConfig(data);
          writeSiteCache(data);
          return { ok: true };
        } catch (err) {
          const isConflict = /sha|does not match|expected/i.test(err.message || '');
          if (!isConflict || attempt === maxAttempts - 1) {
            console.error(err);
            return { ok: false, message: err.message || '알 수 없는 오류' };
          }
          await new Promise((r) => setTimeout(r, 150 + Math.random() * 250));
        }
      }
      return { ok: false, message: '알 수 없는 오류' };
    });
    siteSaveQueue = run.catch(() => ({ ok: false }));
    return run;
  }

  // file: 사용자가 고른 원본 파일이거나 자르기 결과(blob). ext: 파일 확장자(점 없이).
  async function uploadSiteImage(file, kind, ext) {
    const e = (ext || (file.name || 'x.png').split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '') || 'png';
    const path = `${ASSETS_DIR}/site/${kind}-${Date.now()}.${e}`;
    const b64 = file instanceof File ? await fileToBase64(file) : await blobToBase64(file);
    await githubPutFile(path, b64, `Upload site ${kind}`);
    return path;
  }

  // 로고/파비콘 이미지는 올리기 전에 자르기 창을 먼저 띄운다. 로고는 5:1, 파비콘은 1:1.
  // 반환: 올릴 { file, ext } 또는 (창을 그냥 닫으면) null. 자르기 도구를 못 불러왔으면 원본 그대로.
  function pickSiteImage(file, cropOpts) {
    return new Promise((resolve) => {
      if (typeof Cropper === 'undefined') {
        resolve({ file, ext: null });
        return;
      }
      let done = false;
      const finish = (v) => { if (!done) { done = true; resolve(v); } };
      openCropModal(file, (blob) => finish({ file: blob, ext: 'png' }), Object.assign({
        mime: 'image/png',
        onSkip: () => finish({ file, ext: null }),
      }, cropOpts));
      // X 버튼/바깥 클릭으로 닫으면 취소
      let seenOpen = false;
      const watch = setInterval(() => {
        const open = cropOverlayEl.classList.contains('is-open');
        if (open) seenOpen = true;
        else if (seenOpen) {
          clearInterval(watch);
          setTimeout(() => finish(null), 50);
        }
        if (done) clearInterval(watch);
      }, 150);
    });
  }

  // 새 이미지로 바꾸거나 기본으로 되돌린 뒤, 더 안 쓰는 예전 이미지 파일은 저장소에서 지운다.
  // 지우다 실패해도 사이트 동작에는 영향이 없으니 조용히 넘어간다.
  async function deleteSiteImageQuietly(path) {
    try {
      await githubDeleteFile(path, 'Remove unused site image');
    } catch (err) {
      console.warn('예전 사이트 이미지를 지우지 못했어요:', path, err);
    }
  }

  // ---------- 카테고리 / 템플릿 설정 화면 ----------
  const FIELD_TYPE_LABELS = {
    text: '텍스트', tags: '태그', textarea: '긴 글', collapse: '접은 글',
    rating: '레이팅', entries: '엔트리', category: '분류',
  };
  let catBusy = false;

  // 카테고리(=worlds.json의 세계관) 구조를 바꾸고, 사이드바/갤러리/이 화면을 같이 갱신한다.
  async function catMutate(mutateFn) {
    if (catBusy) return false;
    catBusy = true;
    const ok = await saveWorldsWithMutation(mutateFn);
    catBusy = false;
    if (activeWorld !== 'all' && !worldById(activeWorld)) {
      activeWorld = 'all';
      activeSubFilter = null;
    }
    renderSidebar();
    renderGallery();
    renderCategorySettings();
    return ok;
  }

  function makeEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text != null) el.textContent = text;
    return el;
  }

  // 끌어서 순서를 바꾸는 손잡이(점 두 줄). 터치 화면에서는 잠깐 누른 채로 끌면 움직인다.
  function makeGrip(extraClass) {
    const g = makeEl('div', 'drag-grip ' + extraClass, '\u22ee\u22ee');
    g.title = '끌어서 순서 변경';
    g.style.cssText = 'cursor:grab;touch-action:none;-webkit-user-select:none;user-select:none;padding:6px 8px;line-height:1;font-size:16px;letter-spacing:-2px;color:var(--sub-text);';
    return g;
  }

  function renderCategorySettings() {
    settingsBody.innerHTML = '';
    const back = makeEl('button', 'settings-back', '← 설정으로');
    back.type = 'button';
    back.addEventListener('click', () => {
      settingsView = 'main';
      renderSettingsBody();
    });
    settingsBody.appendChild(back);
    settingsBody.appendChild(makeEl('h2', 'form-title', '카테고리 / 템플릿 설정'));
    const catHint = makeEl('p', 'form-hint');
    catHint.innerHTML = '각 카테고리의 순서, 이름, 프로필 템플릿을 변경/삭제할 수 있어요.<br>모든 변경 사항은 자동으로 저장됩니다.';
    settingsBody.appendChild(catHint);

    const list = makeEl('div', 'cat-list');
    worlds.forEach((w, idx) => {
      const item = makeEl('div', 'cat-item');
      item.dataset.catId = w.id;
      const row = makeEl('div', 'cat-row');

      const moveWrap = makeEl('div', 'field-manager-move');
      const up = makeEl('button', 'field-manager-move-btn', '▲');
      up.type = 'button';
      up.disabled = idx === 0;
      up.addEventListener('click', () => catMutate((fw) => {
        const i = fw.findIndex((x) => x.id === w.id);
        if (i > 0) { const [it] = fw.splice(i, 1); fw.splice(i - 1, 0, it); }
      }));
      const down = makeEl('button', 'field-manager-move-btn', '▼');
      down.type = 'button';
      down.disabled = idx === worlds.length - 1;
      down.addEventListener('click', () => catMutate((fw) => {
        const i = fw.findIndex((x) => x.id === w.id);
        if (i !== -1 && i < fw.length - 1) { const [it] = fw.splice(i, 1); fw.splice(i + 1, 0, it); }
      }));
      if (typeof Sortable !== 'undefined') {
        moveWrap.appendChild(makeGrip('cat-grip'));
      } else {
        moveWrap.appendChild(up);
        moveWrap.appendChild(down);
      }
      row.appendChild(moveWrap);

      const nameInput = makeEl('input', 'form-input cat-name-input');
      nameInput.type = 'text';
      nameInput.value = w.name;
      nameInput.addEventListener('change', () => {
        const v = nameInput.value.trim();
        if (!v || v === w.name) { nameInput.value = w.name; return; }
        catMutate((fw) => {
          const t = fw.find((x) => x.id === w.id);
          if (t) { t.name = v; t.shortName = v; }
        });
      });
      row.appendChild(nameInput);

      const isOpen = openTemplateWorldId === w.id;
      const tplBtn = makeEl('button', 'settings-small-btn' + (isOpen ? ' is-primary' : ''), isOpen ? '템플릿 닫기' : '템플릿');
      tplBtn.type = 'button';
      tplBtn.addEventListener('click', () => {
        openTemplateWorldId = isOpen ? null : w.id;
        renderCategorySettings();
      });
      row.appendChild(tplBtn);

      const delBtn = makeEl('button', 'settings-small-btn is-danger', '삭제');
      delBtn.type = 'button';
      delBtn.addEventListener('click', () => {
        if (worlds.length <= 1) {
          window.alert('카테고리가 하나뿐이라 삭제할 수 없어요.');
          return;
        }
        if (!window.confirm(`"${w.name}" 카테고리를 삭제할까요? (이 카테고리로 만든 기존 캐릭터의 데이터는 남지만, 화면에서 이 카테고리 자체는 사라져요)`)) return;
        if (openTemplateWorldId === w.id) openTemplateWorldId = null;
        catMutate((fw) => {
          const i = fw.findIndex((x) => x.id === w.id);
          if (i !== -1) fw.splice(i, 1);
        });
      });
      row.appendChild(delBtn);

      item.appendChild(row);
      if (isOpen) item.appendChild(buildTemplateEditor(w));
      list.appendChild(item);
    });
    settingsBody.appendChild(list);
    if (typeof Sortable !== 'undefined') {
      Sortable.create(list, {
        draggable: '.cat-item',
        handle: '.cat-grip',
        animation: 150,
        delay: 150,
        delayOnTouchOnly: true,
        touchStartThreshold: 5,
        onEnd: () => {
          const ids = Array.from(list.children).map((el) => el.dataset.catId).filter(Boolean);
          if (catBusy) { renderCategorySettings(); return; }
          catMutate((fw) => {
            const byId = new Map(fw.map((x) => [x.id, x]));
            const re = ids.map((id) => byId.get(id)).filter(Boolean);
            fw.forEach((x) => { if (!ids.includes(x.id)) re.push(x); }); // 빠진 게 있으면 뒤에 붙여 유실 방지
            fw.splice(0, fw.length, ...re);
          });
        },
      });
    }

    const addRow = makeEl('div', 'cat-add-row');
    const addInput = makeEl('input', 'form-input');
    addInput.type = 'text';
    addInput.id = 'catNewName';
    addInput.placeholder = '새 카테고리 이름';
    const addBtn = makeEl('button', 'settings-small-btn is-primary', '+ 카테고리 추가');
    addBtn.type = 'button';
    addBtn.addEventListener('click', () => {
      const name = addInput.value.trim();
      if (!name) return;
      const newId = slugify();
      openTemplateWorldId = newId;
      catMutate((fw) => {
        fw.push({
          id: newId, name, shortName: name, description: '', color: '#9a9a9a',
          fields: [{ key: 'name', label: '이름', type: 'text', core: true }],
        });
      });
    });
    addRow.appendChild(addInput);
    addRow.appendChild(addBtn);
    settingsBody.appendChild(addRow);
  }

  // 한 카테고리의 프로필 템플릿(입력 항목 목록) 편집기. 순서 변경, 이름 변경, 삭제, 추가,
  // 분류/태그 항목의 사이드바·갤러리 역할 설정을 할 수 있다.
  function buildTemplateEditor(w) {
    const box = makeEl('div', 'tpl-editor');
    const fields = w.fields || [];

    function mutateField(key, fn) {
      return catMutate((fw) => {
        const t = fw.find((x) => x.id === w.id);
        const f = t && (t.fields || []).find((ff) => ff.key === key);
        if (f) fn(f, t);
      });
    }

    fields.forEach((f, idx) => {
      const row = makeEl('div', 'tpl-row');
      row.dataset.tplKey = f.key;
      const top = makeEl('div', 'tpl-row-top');

      const moveWrap = makeEl('div', 'field-manager-move');
      const up = makeEl('button', 'field-manager-move-btn', '▲');
      up.type = 'button';
      up.disabled = idx === 0;
      up.addEventListener('click', () => catMutate((fw) => {
        const t = fw.find((x) => x.id === w.id);
        const arr = t && t.fields;
        if (!arr) return;
        const i = arr.findIndex((ff) => ff.key === f.key);
        if (i > 0) [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]];
      }));
      const down = makeEl('button', 'field-manager-move-btn', '▼');
      down.type = 'button';
      down.disabled = idx === fields.length - 1;
      down.addEventListener('click', () => catMutate((fw) => {
        const t = fw.find((x) => x.id === w.id);
        const arr = t && t.fields;
        if (!arr) return;
        const i = arr.findIndex((ff) => ff.key === f.key);
        if (i !== -1 && i < arr.length - 1) [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]];
      }));
      if (typeof Sortable !== 'undefined') {
        moveWrap.appendChild(makeGrip('tpl-grip'));
      } else {
        moveWrap.appendChild(up);
        moveWrap.appendChild(down);
      }
      top.appendChild(moveWrap);

      const labelInput = makeEl('input', 'form-input tpl-label-input');
      labelInput.type = 'text';
      labelInput.value = f.label;
      labelInput.addEventListener('change', () => {
        const v = labelInput.value.trim();
        if (!v || v === f.label) { labelInput.value = f.label; return; }
        mutateField(f.key, (ff) => { ff.label = v; });
      });
      top.appendChild(labelInput);

      const typeLabel = f.core ? '필수 항목' : (FIELD_TYPE_LABELS[f.type] || f.type);
      top.appendChild(makeEl('span', 'field-type-tag', typeLabel));

      if (!f.core) {
        const del = makeEl('button', 'settings-small-btn is-danger', '삭제');
        del.type = 'button';
        del.addEventListener('click', () => {
          if (!window.confirm('이 항목을 삭제할까요? (기존 캐릭터의 값은 남아있지만 화면에 더 이상 보이지 않아요)')) return;
          catMutate((fw) => {
            const t = fw.find((x) => x.id === w.id);
            if (t) t.fields = (t.fields || []).filter((ff) => ff.key !== f.key);
          });
        });
        top.appendChild(del);
      }
      row.appendChild(top);

      const roles = [];
      if (f.core) roles.push({ label: '템플릿 외 항목 추가', checked: !!w.perCharacterFields, apply: (checked) => catMutate((fw) => {
        const t = fw.find((x) => x.id === w.id);
        if (t) t.perCharacterFields = checked;
      }) });
      if (f.type === 'tags' || f.type === 'category') {
        roles.push({ label: '사이드바 세부 카테고리로 사용', checked: !!f.sidebarFilter, apply: (c) => mutateField(f.key, (ff) => { ff.sidebarFilter = c; }) });
        roles.push({ label: '갤러리 세부 구분으로 사용', checked: !!f.galleryGroup, apply: (c) => mutateField(f.key, (ff) => { ff.galleryGroup = c; }) });
      }
      if (f.type === 'tags') {
        roles.push({ label: '부가 설명 사용', checked: !!f.galleryAux, apply: (c) => mutateField(f.key, (ff) => { ff.galleryAux = c; }) });
      }
      if (roles.length) {
        const roleRow = makeEl('div', 'field-category-roles');
        roles.forEach((r) => {
          const lab = makeEl('label', 'field-category-role-chk');
          const chk = document.createElement('input');
          chk.type = 'checkbox';
          chk.checked = r.checked;
          chk.addEventListener('change', () => r.apply(chk.checked));
          lab.appendChild(chk);
          lab.appendChild(document.createTextNode(' ' + r.label));
          roleRow.appendChild(lab);
        });
        row.appendChild(roleRow);
      }
      box.appendChild(row);
    });

    const addRow = makeEl('div', 'tpl-add-row');
    const addInput = makeEl('input', 'form-input');
    addInput.type = 'text';
    addInput.placeholder = '새 항목 이름 (예: 취미)';
    const typeSel = makeEl('select', 'form-input');
    [
      ['text', '텍스트 입력'], ['tags', '태그 입력'], ['textarea', '긴 글(소개·성격 등)'],
      ['collapse', '접은 글(눌러야 펼쳐짐)'], ['rating', '레이팅(별점)'],
      ['entries', '엔트리 목록(이미지+이름+설명)'], ['category', '분류(사이드바·갤러리 세부 구분)'],
    ].forEach(([v, l]) => {
      const o = document.createElement('option');
      o.value = v;
      o.textContent = l;
      typeSel.appendChild(o);
    });
    const addBtn = makeEl('button', 'settings-small-btn is-primary', '+ 항목 추가');
    addBtn.type = 'button';
    addBtn.addEventListener('click', () => {
      const label = addInput.value.trim();
      if (!label) return;
      const key = 'f_' + Date.now();
      const type = typeSel.value;
      catMutate((fw) => {
        const t = fw.find((x) => x.id === w.id);
        if (t) {
          t.fields = t.fields || [];
          t.fields.push({ key, label, type });
        }
      });
    });
    addRow.appendChild(addInput);
    addRow.appendChild(typeSel);
    addRow.appendChild(addBtn);
    box.appendChild(addRow);
    if (typeof Sortable !== 'undefined') {
      Sortable.create(box, {
        draggable: '.tpl-row',
        handle: '.tpl-grip',
        animation: 150,
        delay: 150,
        delayOnTouchOnly: true,
        touchStartThreshold: 5,
        onEnd: () => {
          const keys = Array.from(box.querySelectorAll(':scope > .tpl-row')).map((el) => el.dataset.tplKey).filter(Boolean);
          if (catBusy) { renderCategorySettings(); return; }
          catMutate((fw) => {
            const t = fw.find((x) => x.id === w.id);
            if (!t) return;
            const arr = t.fields || [];
            const byKey = new Map(arr.map((ff) => [ff.key, ff]));
            const re = keys.map((k) => byKey.get(k)).filter(Boolean);
            arr.forEach((ff) => { if (!keys.includes(ff.key)) re.push(ff); });
            t.fields = re;
          });
        },
      });
    }
    return box;
  }

  if (settingsFabEl) {
    settingsFabEl.addEventListener('click', () => {
      settingsView = 'main';
      openTemplateWorldId = null;
      renderSettingsBody();
      settingsOverlay.classList.add('is-open');
    });
  }

  createTopBtnEl.addEventListener('click', () => {
    const world = activeWorld === 'all' ? worlds[0] : worldById(activeWorld);
    const preset = activeSubFilter || null;
    openEditForm(null, world, preset);
  });

  if (orderEditBtnEl) {
    orderEditBtnEl.addEventListener('click', () => {
      editOrderMode = !editOrderMode;
      updateOrderEditButton();
      const world = activeWorld === 'all' ? null : worldById(activeWorld);
      refreshSortableInstances(world);
    });
  }

  // 캐릭터 생성 버튼도 수정하기/삭제와 마찬가지로, 저장용 개인 토큰을 등록해둔
  // 사람(=실제 운영자)한테만 보이게 한다. 토큰을 넣고 뺄 때마다 다시 확인한다.
  function refreshCreateButtonVisibility() {
    createTopBtnEl.style.display = canEditNow() && !(showNotice && noticeEnabled()) ? '' : 'none';
  }
  refreshCreateButtonVisibility();

  applyDarkMode();
  const sitePromise = loadSite();
  [worlds, characters] = await Promise.all([loadWorlds(), loadCharacters()]);
  await sitePromise;
  showNotice = noticeEnabled();

  renderSidebar();
  renderGallery();

  // 화면 크기가 모바일/넓은 화면 기준을 넘나들 때(가로세로 전환 등) 하위 카테고리 위치가
  // 맞는 쪽으로 다시 그려지도록 한다.
  let wasMobileNav = window.matchMedia('(max-width: 640px)').matches;
  window.addEventListener('resize', () => {
    const isMobileNav = window.matchMedia('(max-width: 640px)').matches;
    if (isMobileNav !== wasMobileNav) {
      wasMobileNav = isMobileNav;
      renderSidebar();
    }
  });
})();
