  async function toggleFieldRole(world, key, roleKey, checked) {
    // 실패하든, multi(여러 개 선택) 전환처럼 입력 위젯 자체가 바뀌든, 다시 그려야 할 수 있으니
    // 미리 지금 폼에 입력해둔 값을 스냅샷해둔다.
    const snap = snapshotFormValues(world);
    const ok = await saveWorldsWithMutation((freshWorlds) => {
      const w = freshWorlds.find((x) => x.id === world.id);
      const f = w && (w.fields || []).find((ff) => ff.key === key);
      if (f) f[roleKey] = checked;
    });
    const freshWorld = worldById(world.id) || world;
    if (!ok || roleKey === 'multi') {
      renderDynamicSection(freshWorld, snap, null);
    }
  }

  // ---- 템플릿(세계관) 자체 생성/삭제 ----
  function slugify() {
    return 'w_' + Date.now();
  }

  async function addTemplate() {
    const name = window.prompt('새 템플릿(세계관) 이름을 입력해주세요.');
    if (!name || !name.trim()) return;
    const newWorld = {
      id: slugify(),
      name: name.trim(),
      shortName: name.trim(),
      description: '',
      color: '#9a9a9a',
      fields: [{ key: 'name', label: '이름', type: 'text', core: true }],
    };
    const ok = await saveWorldsWithMutation((freshWorlds) => {
      freshWorlds.push(newWorld);
    });
    if (!ok) return;
    renderSidebar();
    return worldById(newWorld.id);
  }

  async function renameTemplate(world) {
    const newName = window.prompt('템플릿 이름을 바꿔주세요.', world.name);
    if (!newName || !newName.trim() || newName.trim() === world.name) return null;
    const trimmed = newName.trim();
    const ok = await saveWorldsWithMutation((freshWorlds) => {
      const w = freshWorlds.find((x) => x.id === world.id);
      if (w) {
        w.name = trimmed;
        w.shortName = trimmed;
      }
    });
    if (!ok) return null;
    renderSidebar();
    return worldById(world.id);
  }

  async function removeTemplate(world) {
    if (worlds.length <= 1) {
      window.alert('템플릿이 하나뿐이라 삭제할 수 없어요.');
      return null;
    }
    if (!window.confirm(`"${world.name}" 템플릿을 삭제할까요? (이 템플릿으로 만든 기존 캐릭터의 데이터는 남지만, 화면에서 이 템플릿 자체는 사라져요)`)) {
      return null;
    }
    const ok = await saveWorldsWithMutation((freshWorlds) => {
      const idx = freshWorlds.findIndex((w) => w.id === world.id);
      if (idx !== -1) freshWorlds.splice(idx, 1);
    });
    if (!ok) return null;
    if (activeWorld === world.id) {
      activeWorld = 'all';
      activeSubFilter = null;
      renderGallery();
    }
    renderSidebar();
    return worlds[0];
  }

  async function moveTemplate(world, dir) {
    let moved = false;
    const ok = await saveWorldsWithMutation((freshWorlds) => {
      const idx = freshWorlds.findIndex((w) => w.id === world.id);
      const target = idx + dir;
      if (idx === -1 || target < 0 || target >= freshWorlds.length) return;
      const [item] = freshWorlds.splice(idx, 1);
      freshWorlds.splice(target, 0, item);
      moved = true;
    });
    if (!ok || !moved) return null;
    renderSidebar();
    return worldById(world.id);
  }

  async function toggleWorldFlag(world, flagKey, checked) {
    const ok = await saveWorldsWithMutation((freshWorlds) => {
      const w = freshWorlds.find((x) => x.id === world.id);
      if (w) w[flagKey] = checked;
    });
    if (!ok) return null;
    renderGallery();
    return worldById(world.id);
  }

  // dupFrom: "복제"로 열 때 원본 캐릭터. 이름과 이미지만 비우고 나머지 입력값·전용 프로필 구성은
  // 그대로 가져와서 "새 캐릭터 만들기" 폼으로 연다(저장 전까지는 아무것도 바뀌지 않는다).
  function openEditForm(existing, world, presetSubcategory, dupFrom) {
    const isEdit = !!existing;
    const w = world || (existing ? worldById(existing.world) : (dupFrom ? worldById(dupFrom.world) : null) || worlds[0]);
    const dupCopy = dupFrom
      ? Object.assign(JSON.parse(JSON.stringify(dupFrom)), { name: '', image: null, profileImage: null })
      : null;
    const baseChar = existing || dupCopy;
    // 이 캐릭터(수정 중이면 그 id, 새로 만드는 중이면 이 세계관)로 임시저장해둔 내용이
    // 있으면 불러온다 — 저장된 캐릭터 값(existing) 대신 이 초안으로 폼을 채운다.
    let draft = dupFrom ? null : loadDraft(existing, w);
    // 임시저장본이 만들어진 뒤에 그 캐릭터가 이미 다시 저장됐다면(sha가 달라졌다면) 그
    // 임시저장본은 낡은 것이다. 그대로 불러오면 최신 내용을 옛날 내용이 덮어쓰게 되므로 버린다.
    if (draft && isEdit && draft.sha !== existing._sha) {
      clearDraft(existing, w);
      draft = null;
    }
    const renderData = draft ? draft.snap : baseChar;
    const customValuesSource = draft ? draft.snap.fields : (baseChar ? baseChar.fields : null);
    // 폼을 다시 열 때(초안 버리고 다시 열기 등) 이전에 돌고 있던 임시저장 타이머가
    // 남아있으면 먼저 멈춘다 — 안 그러면 여러 개가 겹쳐서 돌게 된다.
    if (formAutosaveTimer) {
      clearInterval(formAutosaveTimer);
      formAutosaveTimer = null;
    }

    formBody.innerHTML = `
      <h2 class="form-title">${isEdit ? '캐릭터 수정' : (dupFrom ? '캐릭터 복제' : '캐릭터 생성')}</h2>
      ${dupFrom ? `<p class="form-hint">복제한 내용이에요. 이름을 적고 이미지를 골라 저장해 주세요. 이미지는 복사되지 않아요.</p>` : ''}
      ${draft ? `<p class="form-hint draft-restored-hint">작성하다 만 내용을 불러왔어요. <a href="#" id="discardDraftLink">처음부터 다시 쓰기</a></p>` : ''}

      <div class="image-area">
        <div class="template-select-row">
          <select class="template-select" id="fWorld">
            ${worlds.map((wo) => `<option value="${wo.id}" ${wo.id === w.id ? 'selected' : ''}>${wo.name}</option>`).join('')}
          </select>
        </div>
        <div class="image-slot-row">
          <label class="form-label">이미지 1 — 썸네일
            <input type="file" accept="image/*" class="form-input" id="fImage">
            ${isEdit && existing.image ? `<img class="image-slot-preview" src="${escapeAttr(assetUrl(existing.image))}" alt="">` : ''}
          </label>
          <label class="form-label">이미지 2 — 전신
            <input type="file" accept="image/*" class="form-input" id="fProfileImage">
            ${isEdit && existing.profileImage ? `<img class="image-slot-preview" src="${escapeAttr(assetUrl(existing.profileImage))}" alt="">` : ''}
          </label>
        </div>
      </div>

      <div id="dynamicFieldsContainer"></div>
      <div id="customFieldsContainer"></div>
      <div id="seriesContainer"></div>

      <p class="form-error" id="formError"></p>
      <button class="form-submit" id="formSubmit">${isEdit ? '저장하기' : '만들기'}</button>
    `;

    renderDynamicSection(w, renderData, presetSubcategory);

    // 이 캐릭터만의 항목(customFields)은 지금 고른 세계관이 이 캐릭터가 원래 속한
    // 세계관과 같을 때만(=수정 중일 때) 기존 값을 그대로 가져오고, 그 외에는 빈 목록에서 시작한다.
    // (새로 추가했다가 아직 저장 안 한 항목 자체는 초안에 담기지 않고, 그 항목에 입력해둔
    // 값만 customValuesSource로 복원된다.)
    currentCustomFields = baseChar && baseChar.world === w.id && Array.isArray(baseChar.customFields)
      ? JSON.parse(JSON.stringify(baseChar.customFields))
      : [];
    currentCustomAfter = baseChar && baseChar.world === w.id && baseChar.customAfter ? baseChar.customAfter : '';
    renderCustomFieldsSection(w, customValuesSource);
    window.__refreshCustomFieldsSection = (updatedWorld) => {
      renderCustomFieldsSection(updatedWorld, baseChar && baseChar.world === updatedWorld.id ? baseChar.fields : null);
    };

    if (draft) {
      const discardLink = document.getElementById('discardDraftLink');
      if (discardLink) {
        discardLink.addEventListener('click', (e) => {
          e.preventDefault();
          clearDraft(existing, w);
          openEditForm(existing, world, presetSubcategory);
        });
      }
    }

    pendingCroppedFiles = {};
    wireImageCropInput(document.getElementById('fImage'), 'image');
    wireImageCropInput(document.getElementById('fProfileImage'), 'profileImage');

    let selectedWorldId = w.id;

    function refreshWorldSelect(selectId) {
      const sel = document.getElementById('fWorld');
      sel.innerHTML = worlds.map((wo) => `<option value="${wo.id}" ${wo.id === selectId ? 'selected' : ''}>${wo.name}</option>`).join('');
    }

    function switchToWorld(newWorld) {
      selectedWorldId = newWorld.id;
      refreshWorldSelect(newWorld.id);
      renderDynamicSection(newWorld, baseChar || null, null);
      currentCustomFields = baseChar && baseChar.world === newWorld.id && Array.isArray(baseChar.customFields)
        ? JSON.parse(JSON.stringify(baseChar.customFields))
        : [];
      currentCustomAfter = baseChar && baseChar.world === newWorld.id && baseChar.customAfter ? baseChar.customAfter : '';
      renderCustomFieldsSection(newWorld, baseChar && baseChar.world === newWorld.id ? baseChar.fields : null);
      window.__refreshCustomFieldsSection = (updatedWorld) => {
        renderCustomFieldsSection(updatedWorld, baseChar && baseChar.world === updatedWorld.id ? baseChar.fields : null);
      };
    }

    document.getElementById('fWorld').addEventListener('change', (e) => {
      selectedWorldId = e.target.value;
      switchToWorld(worldById(selectedWorldId));
    });

    document.getElementById('formSubmit').addEventListener('click', () => {
      submitForm(isEdit, existing, worldById(selectedWorldId));
    });

    formOverlay.classList.add('is-open');

    // 몇 초마다 지금까지 입력한 내용을 조용히 임시저장해둔다. 실수로 창을 닫거나
    // 다른 화면을 눌러서 나가도, 다시 이 캐릭터(또는 이 세계관의 새 캐릭터 만들기)를
    // 열면 여기서 복원된다 — 실제로 저장(formSubmit 성공)하면 그때 지워진다.
    // (복제 폼은 "새 캐릭터" 임시저장본을 덮어쓰지 않도록 임시저장을 하지 않는다.)
    if (!dupFrom) {
      formAutosaveTimer = setInterval(() => {
        saveDraftNow(existing, worldById(selectedWorldId) || w);
      }, 4000);
    }
  }

  function buildGithubNewFileUrl(world, presetSubcategory, existing) {
    const obj = existing ? { ...existing } : { id: 'character-id', world: world.id, name: '캐릭터 이름', image: null };
    delete obj._path;
    delete obj._sha;
    if (world.useGradeClass) {
      obj.grade = obj.grade ?? null;
      obj.class = obj.class ?? null;
    }
    obj.fields = obj.fields || {};
    (world.fields || [])
      .filter((f) => f.key !== 'name')
      .forEach((f) => {
        if (obj.fields[f.key] !== undefined) return;
        if (f.type === 'tags' || (f.type === 'category' && f.multi)) {
          obj.fields[f.key] = presetSubcategory ? [presetSubcategory] : [];
        } else if (f.type === 'category') obj.fields[f.key] = presetSubcategory || '';
        else if (f.type === 'rating') obj.fields[f.key] = 0;
        else if (f.type === 'entries') obj.fields[f.key] = [];
        else if (f.type === 'textarea' || f.type === 'collapse') obj.fields[f.key] = '';
        else obj.fields[f.key] = '-';
      });

    const path = existing ? existing._path : `${CHARACTERS_DIR}/새캐릭터.json`;
    const value = JSON.stringify(obj, null, 2);
    return existing
      ? `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/edit/${GITHUB_BRANCH}/${path}`
      : `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/new/${GITHUB_BRANCH}?filename=${encodeURIComponent(path)}&value=${encodeURIComponent(value)}`;
  }

  function b64EncodeUnicode(str) {
    return btoa(String.fromCharCode(...new TextEncoder().encode(str)));
  }

  function b64DecodeUnicode(str) {
    return new TextDecoder().decode(Uint8Array.from(atob(str.replace(/\n/g, '')), (c) => c.charCodeAt(0)));
  }

  function fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.substring(reader.result.indexOf(',') + 1));
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  // 해당 경로에 이미 파일이 있으면 그 sha를 가져온다(깃허브는 기존 파일을 덮어쓸 때 sha가 꼭 필요함).
  // 없으면(새 파일이면) undefined를 반환한다.
  async function getFileSha(path) {
    try {
      const res = await fetch(
        `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${path}?ref=${GITHUB_BRANCH}`,
        { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' }
      );
      if (res.ok) {
        const data = await res.json();
        return data.sha;
      }
    } catch (err) {
      // 조회 실패는 "새 파일"로 간주하고 넘어간다.
    }
    return undefined;
  }

  async function githubPutFile(path, base64Content, message, sha) {
    const token = getToken();
    if (!token) throw new Error('NO_TOKEN');
    const res = await fetch(`https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${path}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' },
      body: JSON.stringify({ message, content: base64Content, branch: GITHUB_BRANCH, ...(sha ? { sha } : {}) }),
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.message || `GitHub 저장 실패 (${res.status})`);
    }
    return res.json();
  }

  async function githubDeleteFile(path, message) {
    const token = getToken();
    if (!token) throw new Error('NO_TOKEN');
    const sha = await getFileSha(path);
    if (!sha) return; // 이미 없는 파일이면 조용히 넘어간다.
    const res = await fetch(`https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${path}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' },
      body: JSON.stringify({ message, sha, branch: GITHUB_BRANCH }),
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.message || `GitHub 삭제 실패 (${res.status})`);
    }
    return res.json();
  }

  async function deleteCharacter(c) {
    if (!window.confirm(`"${c.name}" 캐릭터를 정말 삭제할까요?\n이 작업은 되돌릴 수 없어요.`)) return;

    if (!getToken()) {
      const t = window.prompt(
        '삭제하려면 먼저 깃허브 개인 토큰(Contents: Read and write 권한)을 붙여넣어주세요.'
      );
      if (!t) return;
      setToken(t.trim());
    }

    try {
      await githubDeleteFile(c._path, `Delete character: ${c.name}`);
      // 이미지 파일도 함께 정리한다(실패해도 캐릭터 삭제 자체는 이미 끝난 상태라 무시하고 진행).
      if (c.image) {
        try { await githubDeleteFile(c.image, `Delete image for ${c.name}`); } catch (e) { console.warn(e); }
      }
      if (c.profileImage) {
        try { await githubDeleteFile(c.profileImage, `Delete profile image for ${c.name}`); } catch (e) { console.warn(e); }
      }
      characters = characters.filter((x) => x._path !== c._path);
      closeModal();
      renderSidebar();
      renderGallery();
    } catch (err) {
      console.error(err);
      window.alert('삭제에 실패했어요: ' + err.message);
    }
  }

  async function submitForm(isEdit, existing, world) {
    const errorEl = document.getElementById('formError');
    errorEl.textContent = '';

    const nameInput = document.querySelector('[data-field-key="name"]');
    const name = nameInput ? nameInput.value.trim() : '';
    if (!name) {
      errorEl.textContent = '이름을 입력해주세요.';
      return;
    }
    if (!getToken()) {
      const t = window.prompt(
        '깃허브 저장을 위한 개인 토큰(fine-grained PAT, Contents: Read and write 권한)을 붙여넣어주세요.\n한 번 저장하면 이 기기에서는 다시 묻지 않아요.'
      );
      if (!t) {
        errorEl.textContent = '토큰이 없으면 저장할 수 없어요. 아래 "깃허브에서 직접 만들기"를 이용해주세요.';
        return;
      }
      setToken(t.trim());
    }

    const submitBtn = document.getElementById('formSubmit');
    submitBtn.disabled = true;
    submitBtn.textContent = '저장 중...';

    // 아래 전체(화면 값 읽어오기 + 실제 저장)를 하나의 try로 묶어서, 어디서 문제가
    // 생기든 (화면에 입력한 값을 읽는 단계에서 생긴 예상 못한 오류까지 포함해서)
    // 사용자한테 "저장에 실패했어요" 메시지가 반드시 보이게 한다. 예전에는 값을
    // 읽어오는 부분이 이 try 밖에 있어서, 거기서 오류가 나면 버튼도 그대로 멈춰있고
    // 아무 메시지도 안 뜨는 채로 저장이 조용히 실패하는 경우가 있었다.
    try {
      const obj = {
        id: isEdit ? existing.id : `char-${Date.now()}`,
        world: world.id,
        name,
        image: isEdit ? existing.image || null : null,
        profileImage: isEdit ? existing.profileImage || null : null,
      };

      if (world.useGradeClass) {
        const gradeVal = document.getElementById('fGrade').value;
        obj.grade = gradeVal === '' ? null : Number(gradeVal);
        obj.class = document.getElementById('fClass').value.trim() || null;
      }

      // "캐릭터마다 다른 항목 추가 허용"이 켜진 템플릿이면, 템플릿 공통 항목(world.fields)에
      // 이 캐릭터만의 항목(currentCustomFields)을 더해서 같이 처리한다.
      const allValueFields = [...(world.fields || []), ...currentCustomFields];

      obj.fields = {};
      allValueFields.forEach((f) => {
        if (f.key === 'name') return; // 이름은 obj.name(최상위)에 이미 저장됨
        if (f.type === 'tags' || (f.type === 'category' && f.multi)) {
          obj.fields[f.key] = currentFieldWidgets[f.key] ? currentFieldWidgets[f.key].getValues() : [];
        } else if (f.type === 'rating') {
          obj.fields[f.key] = currentFieldWidgets[f.key] ? currentFieldWidgets[f.key].getValue() : 0;
        } else if (f.type === 'entries') {
          const list = currentFieldWidgets[f.key] ? currentFieldWidgets[f.key].getEntries() : [];
          obj.fields[f.key] = list.map((e) => ({ id: e.id, name: e.name || '', desc: e.desc || '', image: e.image || null }));
        } else if (f.type === 'textarea' || f.type === 'collapse' || f.type === 'text') {
          const rt = document.querySelector(`.richtext-editable[data-field-key="${f.key}"]`);
          obj.fields[f.key] = rt ? stripTrailingBr(rt.innerHTML) : '';
        } else if (f.type === 'category') {
          const input = document.querySelector(`[data-field-key="${f.key}"]`);
          obj.fields[f.key] = input ? input.value.trim() : '';
        } else {
          const input = document.querySelector(`[data-field-key="${f.key}"]`);
          obj.fields[f.key] = input ? input.value.trim() || '-' : '-';
        }
      });

      if (world.perCharacterFields) {
        obj.customFields = currentCustomFields.map((f) => ({ key: f.key, label: f.label, type: f.type }));
        if (currentCustomAfter) obj.customAfter = currentCustomAfter;
      }

      if (partOverrideWidget) {
        obj.fields.partOverrides = partOverrideWidget.getValue();
        obj.fields.seriesCharacter = currentSeriesOn;
      }

      const imageFile = document.getElementById('fImage').files[0];
      const croppedImage = pendingCroppedFiles.image;
      if (croppedImage || imageFile) {
        const ext = croppedImage ? croppedImage.ext : imageFile.name.split('.').pop();
        const imagePath = `${ASSETS_DIR}/${obj.id}.${ext}`;
        const base64 = croppedImage ? await blobToBase64(croppedImage.blob) : await fileToBase64(imageFile);
        const existingImageSha = await getFileSha(imagePath);
        await githubPutFile(imagePath, base64, `Add image for ${name}`, existingImageSha);
        obj.image = imagePath;
      }
      const profileImageFile = document.getElementById('fProfileImage').files[0];
      const croppedProfileImage = pendingCroppedFiles.profileImage;
      if (croppedProfileImage || profileImageFile) {
        const ext = croppedProfileImage ? croppedProfileImage.ext : profileImageFile.name.split('.').pop();
        const imagePath = `${ASSETS_DIR}/${obj.id}-profile.${ext}`;
        const base64 = croppedProfileImage
          ? await blobToBase64(croppedProfileImage.blob)
          : await fileToBase64(profileImageFile);
        const existingProfileSha = await getFileSha(imagePath);
        await githubPutFile(imagePath, base64, `Add profile image for ${name}`, existingProfileSha);
        obj.profileImage = imagePath;
      }

      // 엔트리 목록 항목들 안에 새로 고른 이미지가 있으면 각각 업로드하고, 그 경로를
      // 해당 엔트리의 image 값으로 채워 넣는다.
      for (const f of allValueFields) {
        if (f.type !== 'entries') continue;
        const widget = currentFieldWidgets[f.key];
        if (!widget) continue;
        const pending = widget.getPendingFiles();
        const list = obj.fields[f.key] || [];
        for (const entry of list) {
          const file = pending[entry.id];
          if (!file) continue;
          const ext = file.name.split('.').pop() || 'png';
          const entryImagePath = `${ASSETS_DIR}/${obj.id}-${f.key}-${entry.id}.${ext}`;
          const base64 = await fileToBase64(file);
          const existingEntrySha = await getFileSha(entryImagePath);
          await githubPutFile(entryImagePath, base64, `Add entry image for ${name}`, existingEntrySha);
          entry.image = entryImagePath;
        }
      }

      const path = isEdit ? existing._path : `${CHARACTERS_DIR}/${obj.id}.json`;
      const content = b64EncodeUnicode(JSON.stringify(obj, null, 2));
      const result = await githubPutFile(
        path, content,
        isEdit ? `Update character: ${name}` : `Add character: ${name}`,
        isEdit ? existing._sha : undefined
      );

      obj._path = path;
      obj._sha = result.content ? result.content.sha : undefined;

      if (isEdit) {
        const idx = characters.findIndex((c) => c._path === existing._path);
        if (idx !== -1) characters[idx] = obj;
      } else {
        characters.push(obj);
      }

      // 실제로 저장이 끝났으니, 그동안 쌓인 임시저장본은 이제 필요 없다.
      clearDraft(existing, world);
      closeFormModal();
      renderSidebar();
      renderGallery();
    } catch (err) {
      console.error(err);
      errorEl.textContent = err.message === 'NO_TOKEN'
        ? '토큰이 없어서 저장할 수 없어요.'
        : '저장에 실패했어요: ' + (err && err.message ? err.message : '알 수 없는 오류') + ' (토큰 권한을 확인해주세요)';
      // 오류 문구가 버튼 바로 위라 스크롤 위치에 따라 눈에 안 띌 수 있어서, 실패했을
      // 때는 그 문구가 확실히 화면에 보이도록 당겨오고 잠깐 눈에 띄게 한다.
      errorEl.scrollIntoView({ block: 'center', behavior: 'smooth' });
      errorEl.classList.add('form-error-flash');
      setTimeout(() => errorEl.classList.remove('form-error-flash'), 1600);
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = isEdit ? '저장하기' : '만들기';
    }
  }

