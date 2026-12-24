  // 굵게/기울임/밑줄/취소선: 브라우저 기본 명령을 쓰되, 안 먹히면(일부 iOS 환경) 직접 감싸서 적용한다.
  const INLINE_CMDS = { bold: 'b', italic: 'i', underline: 'u', strikeThrough: 's' };
  function applyNoticeInline(cmd) {
    const r = restoreNoticeSelection();
    ensureNoticeBlocks();
    let ok = false;
    const before = noticeEditorEl.innerHTML;
    try {
      document.execCommand('styleWithCSS', false, false);
      ok = document.execCommand(cmd, false, null);
    } catch (e) { ok = false; }
    const sel = window.getSelection();
    const cur = sel.rangeCount ? sel.getRangeAt(0) : r;
    if ((!ok || noticeEditorEl.innerHTML === before) && !cur.collapsed) {
      const el = document.createElement(INLINE_CMDS[cmd]);
      try {
        el.appendChild(cur.extractContents());
        cur.insertNode(el);
        sel.removeAllRanges();
        const nr = document.createRange();
        nr.selectNodeContents(el);
        sel.addRange(nr);
      } catch (e) { /* 적용 불가한 선택이면 그대로 둔다 */ }
    }
  }

  // --- 하이퍼링크 ---
  const noticeLinkBarEl = noticeOverlay.querySelector('#noticeLinkBar');
  const noticeLinkInputEl = noticeOverlay.querySelector('#noticeLinkInput');
  function anchorAt(node) {
    let n = node;
    while (n && n !== noticeEditorEl) {
      if (n.nodeType === 1 && n.tagName.toLowerCase() === 'a') return n;
      n = n.parentNode;
    }
    return null;
  }
  function applyNoticeLink(rawUrl) {
    const href = safeNoticeUrl(rawUrl);
    if (!href) return false;
    const r = restoreNoticeSelection();
    ensureNoticeBlocks();
    const sel = window.getSelection();
    const cur = sel.rangeCount ? sel.getRangeAt(0) : r;
    const existing = anchorAt(cur.startContainer);
    if (existing) { existing.setAttribute('href', href); return true; }
    if (cur.collapsed) {
      const a = document.createElement('a');
      a.setAttribute('href', href);
      a.textContent = rawUrl.trim();
      cur.insertNode(a);
      return true;
    }
    let ok = false;
    try { ok = document.execCommand('createLink', false, href); } catch (e) { ok = false; }
    const made = Array.from(noticeEditorEl.querySelectorAll('a')).some((a) => a.getAttribute('href') === href);
    if (!ok || !made) {
      const sc = cur.startContainer, ec = cur.endContainer;
      let b1 = sc, b2 = ec;
      while (b1 && b1.parentNode !== noticeEditorEl) b1 = b1.parentNode;
      while (b2 && b2.parentNode !== noticeEditorEl) b2 = b2.parentNode;
      if (b1 && b1 === b2) { // 한 줄 안의 선택일 때만 직접 감싼다
        const a = document.createElement('a');
        a.setAttribute('href', href);
        a.appendChild(cur.extractContents());
        cur.insertNode(a);
      } else {
        return false;
      }
    }
    return true;
  }
  function removeNoticeLink() {
    const r = restoreNoticeSelection();
    const sel = window.getSelection();
    const cur = sel.rangeCount ? sel.getRangeAt(0) : r;
    const anchors = new Set();
    const first = anchorAt(cur.startContainer);
    if (first) anchors.add(first);
    noticeEditorEl.querySelectorAll('a').forEach((a) => { if (cur.intersectsNode(a)) anchors.add(a); });
    anchors.forEach((a) => {
      while (a.firstChild) a.parentNode.insertBefore(a.firstChild, a);
      a.parentNode.removeChild(a);
    });
  }
  function toggleNoticeLinkBar() {
    const open = noticeLinkBarEl.hidden;
    noticeLinkBarEl.hidden = !open;
    if (open) {
      const r = noticeSavedRange;
      const a = r ? anchorAt(r.startContainer) : null;
      noticeLinkInputEl.value = a ? a.getAttribute('href') : '';
      noticeLinkInputEl.focus();
    }
  }
  noticeOverlay.querySelector('#noticeLinkApply').addEventListener('click', () => {
    if (applyNoticeLink(noticeLinkInputEl.value)) {
      noticeLinkBarEl.hidden = true;
      noticeSavedRange = selectionInEditor() ? selectionInEditor().cloneRange() : noticeSavedRange;
      updateNoticeToolbarState();
    }
  });
  noticeOverlay.querySelector('#noticeLinkRemove').addEventListener('click', () => {
    removeNoticeLink();
    noticeLinkBarEl.hidden = true;
    updateNoticeToolbarState();
  });
  noticeLinkInputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); noticeOverlay.querySelector('#noticeLinkApply').click(); }
  });
  // 적어 넣은 칸 안의 링크를 눌러도 다른 페이지로 넘어가지 않게 한다.
  noticeEditorEl.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('a')) e.preventDefault(); });

  function updateNoticeToolbarState() {
    if (!noticeOverlay.classList.contains('is-open')) return;
    const r = selectionInEditor();
    const set = (cmd, on) => {
      const b = noticeToolbarEl.querySelector(`[data-cmd="${cmd}"]`);
      if (b) b.classList.toggle('is-active', !!on);
    };
    Object.keys(INLINE_CMDS).forEach((c) => {
      let on = false;
      try { on = document.queryCommandState(c); } catch (e) {}
      set(c, on);
    });
    let block = r ? r.startContainer : null;
    while (block && block.parentNode !== noticeEditorEl) block = block.parentNode;
    const tag = block && block.nodeType === 1 ? block.tagName.toLowerCase() : '';
    const al = (block && block.style && block.style.textAlign) || 'left';
    set('header', tag === 'h2');
    set('link', r && anchorAt(r.startContainer));
    set('left', al === 'left');
    set('center', al === 'center');
    set('right', al === 'right');
  }

  noticeToolbarEl.querySelectorAll('.rte-btn').forEach((btn) => {
    // 버튼을 누를 때 글 적는 칸의 선택/키보드가 풀리지 않도록 기본 동작(포커스 이동)을 막는다.
    ['pointerdown', 'mousedown'].forEach((ev) => btn.addEventListener(ev, (e) => e.preventDefault()));
    btn.addEventListener('click', () => {
      const cmd = btn.dataset.cmd;
      if (cmd === 'link') { toggleNoticeLinkBar(); return; }
      if (INLINE_CMDS[cmd]) applyNoticeInline(cmd);
      else if (cmd === 'header') applyNoticeHeader();
      else applyNoticeAlign(cmd);
      noticeSavedRange = selectionInEditor() ? selectionInEditor().cloneRange() : noticeSavedRange;
      updateNoticeToolbarState();
    });
  });

  function openNoticeBox() {
    const html = siteConfig.notice && siteConfig.notice.html;
    noticeEditorEl.innerHTML = sanitizeNoticeHtml(html) || '<div><br></div>';
    noticeSavedRange = null;
    noticeLinkBarEl.hidden = true;
    noticeStatusEl.textContent = '';
    noticeStatusEl.classList.remove('is-error');
    noticeOverlay.classList.add('is-open');
  }

  noticeOverlay.querySelector('#noticeSave').addEventListener('click', async () => {
    ensureNoticeBlocks();
    const html = noticeHasText(noticeEditorEl.innerHTML) ? sanitizeNoticeHtml(noticeEditorEl.innerHTML) : '';
    noticeStatusEl.classList.remove('is-error');
    noticeStatusEl.textContent = '저장하는 중...';
    const r = await saveSiteWithMutation((d) => {
      d.notice = Object.assign({}, d.notice, { html });
    });
    if (r.ok) {
      // 저장되면 박스를 바로 닫는다.
      closeNoticeBox();
      if (showNotice) renderGallery();
      return;
    }
    noticeStatusEl.textContent = '저장에 실패했어요: ' + r.message;
    noticeStatusEl.classList.add('is-error');
  });

  // 토큰 설정은 따로 뜨는 박스 안에서 보여준다.
  const tokenOverlay = document.createElement('div');
  tokenOverlay.className = 'modal-overlay';
  tokenOverlay.innerHTML = `
    <div class="modal-card">
      <button class="modal-close" aria-label="닫기">&times;</button>
      <div class="modal-body" id="tokenBody"></div>
    </div>`;
  document.body.appendChild(tokenOverlay);
  const tokenBody = tokenOverlay.querySelector('#tokenBody');
  function closeTokenBox() { tokenOverlay.classList.remove('is-open'); }
  tokenOverlay.querySelector('.modal-close').addEventListener('click', closeTokenBox);
  tokenOverlay.addEventListener('click', (e) => { if (e.target === tokenOverlay) closeTokenBox(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeTokenBox(); });

  function renderTokenBox() {
    const hasToken = !!getToken();
    tokenBody.innerHTML = `
      <h2 class="form-title">토큰 설정</h2>
      <div class="token-guide">
        <p>토큰은 사이트 내에서 편집과 저장을 할 수 있는 기능을 제공해요!</p>
        <p><a class="token-link" href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">이 곳</a>에서 토큰을 발급해 주세요.</p>
        <ol>
          <li>Repository access를 사용 중인 저장소로 지정해 주세요.</li>
          <li>Permissions에서 Contents: Read and write를 선택해 주세요.</li>
          <li>토큰을 생성 후, 아래에 붙여넣고 저장해 주세요.</li>
        </ol>
        <p>(* 토큰이 생성된 페이지를 떠난 후에는 토큰을 다시 확인할 수 없으니, 필요하시다면 꼭..!! 다른 곳에 토큰을 백업해 주세요!)</p>
      </div>
      <input type="password" class="form-input" id="tokenInput" autocomplete="off" placeholder="${hasToken ? '토큰이 등록되어 있어요!' : ''}">
      <p class="form-error" id="settingsError"></p>
      <button class="form-submit" id="tokenSave">저장</button>
      ${hasToken ? '<button class="form-submit form-submit-secondary" id="tokenClear">토큰 삭제</button>' : ''}
    `;
    document.getElementById('tokenSave').addEventListener('click', () => {
      const v = document.getElementById('tokenInput').value.trim();
      if (!v) {
        document.getElementById('settingsError').textContent = hasToken
          ? '바꾸려면 새 토큰을 붙여넣어 주세요.'
          : '토큰을 입력해주세요.';
        return;
      }
      setToken(v);
      refreshEditUi();
      renderTokenBox();
      renderSettingsBody();
    });
    const tokenClearEl = document.getElementById('tokenClear');
    if (tokenClearEl) {
      tokenClearEl.addEventListener('click', () => {
        setToken('');
        refreshEditUi();
        renderTokenBox();
        renderSettingsBody();
      });
    }
  }

  // 다크모드/편집모드/토큰이 바뀔 때마다 모달을 닫지 않고 안쪽만 다시 그려서 바로 반영한다.
  function renderSettingsBody() {
    if (settingsView === 'categories') {
      renderCategorySettings();
      return;
    }
    const hasToken = !!getToken();
    const editOn = hasToken && isEditModeOn();

    settingsBody.innerHTML = `
      <h2 class="form-title">설정</h2>

      <div class="settings-row">
        <span class="settings-row-label">다크 모드</span>
        ${toggleSwitchHtml('darkModeToggle', isDarkModeOn())}
      </div>

      ${hasToken ? `
        <hr class="settings-divider">
        <div class="settings-row">
          <span class="settings-row-label">편집 모드</span>
          ${toggleSwitchHtml('editModeToggle', isEditModeOn())}
        </div>
        ${editOn ? siteSettingsHtml() : ''}
        <hr class="settings-divider">
      ` : ''}

      <div class="settings-row">
        <span class="settings-row-label">토큰 설정</span>
        <button type="button" class="settings-small-btn" id="openTokenBox">설정</button>
      </div>
    `;

    document.getElementById('darkModeToggle').addEventListener('click', () => {
      setDarkModeOn(!isDarkModeOn());
      renderSettingsBody();
    });

    const editToggleEl = document.getElementById('editModeToggle');
    if (editToggleEl) {
      editToggleEl.addEventListener('click', () => {
        setEditModeOn(!isEditModeOn());
        refreshEditUi();
        renderSettingsBody();
      });
    }

    if (editOn) wireSiteSettings();

    document.getElementById('openTokenBox').addEventListener('click', () => {
      renderTokenBox();
      tokenOverlay.classList.add('is-open');
    });
  }

  // 편집 모드/토큰이 바뀌면, 그에 따라 보이거나 숨겨져야 하는 버튼들(캐릭터 생성, 순서 편집)을
  // 다시 정리하고 갤러리를 다시 그린다.
  function refreshEditUi() {
    refreshCreateButtonVisibility();
    renderGallery();
  }

  // 사이트 설정 저장 공통 처리: 상태 글씨를 갱신하고 결과를 돌려준다.
  async function autoSaveSite(mutateFn) {
    setSiteStatus('저장하는 중...', false);
    const r = await saveSiteWithMutation(mutateFn);
    setSiteStatus(r.ok ? '저장됐어요.' : '저장에 실패했어요: ' + r.message, !r.ok);
    return r;
  }

  function wireSiteSettings() {
    // ---- 사이트 제목 ----
    const titleEl = document.getElementById('siteTitleInput');
    const saveTitle = () => {
      const v = titleEl.value.trim();
      autoSaveSite((d) => { if (v) d.title = v; else delete d.title; });
    };
    const saveTitleSoon = debounce(saveTitle, 700);
    titleEl.addEventListener('input', saveTitleSoon);
    titleEl.addEventListener('change', saveTitle);

    // ---- 로고 ----
    const modeGroup = document.getElementById('logoModeGroup');
    const logoTextEl = document.getElementById('logoTextInput');
    modeGroup.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.mode;
        modeGroup.querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('is-active', b === btn));
        document.getElementById('logoPaneImage').hidden = mode !== 'image';
        logoTextEl.hidden = mode !== 'text';
        autoSaveSite((d) => { d.logo = Object.assign({}, d.logo, { type: mode }); });
      });
    });
    const saveLogoText = () => {
      const v = logoTextEl.value.trim();
      autoSaveSite((d) => {
        d.logo = Object.assign({}, d.logo, { type: 'text' });
        if (v) d.logo.text = v; else delete d.logo.text;
      });
    };
    logoTextEl.addEventListener('input', debounce(saveLogoText, 700));
    logoTextEl.addEventListener('change', saveLogoText);
    document.getElementById('logoFileInput').addEventListener('change', async (e) => {
      const original = e.target.files[0];
      e.target.value = '';
      if (!original) return;
      const picked = await pickSiteImage(original, { aspectRatio: 5, width: 1000 });
      if (!picked) return;
      const prevImage = siteConfig.logo && siteConfig.logo.image;
      setSiteStatus('저장하는 중...', false);
      let path;
      try {
        path = await uploadSiteImage(picked.file, 'logo', picked.ext);
      } catch (err) {
        setSiteStatus('이미지를 올리지 못했어요: ' + err.message, true);
        return;
      }
      const r = await autoSaveSite((d) => {
        d.logo = Object.assign({}, d.logo, { type: 'image', image: path });
      });
      if (r.ok && prevImage && prevImage !== path) deleteSiteImageQuietly(prevImage);
      if (r.ok) { renderSettingsBody(); setSiteStatus('저장됐어요.', false); }
    });

    // ---- 파비콘 ----
    document.getElementById('faviconFileInput').addEventListener('change', async (e) => {
      const original = e.target.files[0];
      e.target.value = '';
      if (!original) return;
      const picked = await pickSiteImage(original, { aspectRatio: 1, width: 256 });
      if (!picked) return;
      const prevFavicon = siteConfig.favicon;
      setSiteStatus('저장하는 중...', false);
      let path;
      try {
        path = await uploadSiteImage(picked.file, 'favicon', picked.ext);
      } catch (err) {
        setSiteStatus('이미지를 올리지 못했어요: ' + err.message, true);
        return;
      }
      const r = await autoSaveSite((d) => { d.favicon = path; });
      if (r.ok && prevFavicon && prevFavicon !== path) deleteSiteImageQuietly(prevFavicon);
      if (r.ok) { renderSettingsBody(); setSiteStatus('저장됐어요.', false); }
    });
    const faviconRemoveEl = document.getElementById('faviconRemove');
    if (faviconRemoveEl) {
      faviconRemoveEl.addEventListener('click', async () => {
        const prevFavicon = siteConfig.favicon;
        const r = await autoSaveSite((d) => { delete d.favicon; });
        if (r.ok && prevFavicon) deleteSiteImageQuietly(prevFavicon);
        if (r.ok) { renderSettingsBody(); setSiteStatus('저장됐어요.', false); }
      });
    }

    // ---- 색상 (라이트 모드 색만 정하면, 다크 모드는 거기에 맞춰 자동으로 만들어진다) ----
    document.querySelectorAll('input[data-color]').forEach((inp) => {
      // 고르는 동안은 바로바로 화면에 미리 보여주고,
      inp.addEventListener('input', () => {
        const colors = JSON.parse(JSON.stringify(siteConfig.colors || {}));
        colors.light = Object.assign({}, colors.light, { [inp.dataset.color]: inp.value });
        siteConfig = Object.assign({}, siteConfig, { colors });
        applyDarkMode();
      });
      // 색 선택을 마치면 저장한다.
      inp.addEventListener('change', () => {
        const key = inp.dataset.color;
        const val = inp.value;
        autoSaveSite((d) => {
          d.colors = d.colors || {};
          d.colors = { light: Object.assign({}, d.colors.light, { [key]: val }) };
        });
      });
    });

    document.getElementById('openNoticeBox').addEventListener('click', openNoticeBox);
    document.getElementById('noticeToggle').addEventListener('click', async () => {
      const on = !noticeEnabled();
      const r = await autoSaveSite((d) => { d.notice = Object.assign({}, d.notice, { enabled: on }); });
      if (!r.ok) return;
      // 홈(All) 화면을 보고 있었다면 바로 공지 화면으로/에서 전환해서 보여준다.
      if (activeWorld === 'all' && !activeSubFilter) showNotice = on;
      else if (!on) showNotice = false;
      renderSidebar();
      renderGallery();
      renderSettingsBody();
      setSiteStatus('저장됐어요.', false);
    });

    document.getElementById('openCategorySettings').addEventListener('click', () => {
      settingsView = 'categories';
      renderSettingsBody();
    });
  }

