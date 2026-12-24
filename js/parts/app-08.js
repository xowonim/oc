  // ---------- 설정 모달 ----------
  // 토큰이 없을 때: 다크 모드 / 토큰 설정
  // 토큰이 있을 때: 다크 모드 / (구분선) / 편집 모드 / [편집 모드가 켜져 있을 때만: 사이트 제목,
  // 로고, 파비콘, 카테고리·템플릿 설정] / (구분선) / 토큰 설정
  const settingsOverlay = document.getElementById('settingsOverlay');
  const settingsBody = document.getElementById('settingsBody');
  const settingsClose = document.getElementById('settingsClose');
  const settingsFabEl = document.getElementById('settingsFab');

  // 'main'(기본 설정 화면) 또는 'categories'(카테고리/템플릿 설정 화면)
  let settingsView = 'main';
  // 카테고리/템플릿 설정 화면에서 지금 템플릿(입력 항목 목록)을 펼쳐둔 카테고리 id
  let openTemplateWorldId = null;

  function closeSettingsModal() {
    settingsOverlay.classList.remove('is-open');
    settingsView = 'main';
    openTemplateWorldId = null;
  }
  settingsClose.addEventListener('click', closeSettingsModal);
  settingsOverlay.addEventListener('click', (e) => {
    if (e.target === settingsOverlay) closeSettingsModal();
  });

  function toggleSwitchHtml(id, isOn) {
    return `<button type="button" class="toggle-switch${isOn ? ' is-on' : ''}" id="${id}" role="switch" aria-checked="${isOn}"><span class="toggle-switch-knob"></span></button>`;
  }

  // 사이트 설정은 값이 바뀌는 대로 자동 저장된다. 저장 상태는 작은 회색 글씨 한 줄로만 알려준다.
  function setSiteStatus(text, isError) {
    const el = document.getElementById('siteSaveStatus');
    if (!el) return;
    el.textContent = text;
    el.classList.toggle('is-error', !!isError);
  }

  function debounce(fn, ms) {
    let t = null;
    return (...args) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...args), ms);
    };
  }

  // 사이트 제목/로고/파비콘/색상 설정 영역. 편집 모드가 켜져 있을 때만 그려진다.
  function siteSettingsHtml() {
    const logo = siteConfig.logo || {};
    const logoMode = logo.type === 'image' ? 'image' : 'text';
    const def = window.OC_DEFAULT_COLORS.light;
    const col = Object.assign({}, def, (siteConfig.colors && siteConfig.colors.light) || {});
    const logoPreview = logo.image
      ? `<img class="settings-preview" src="${escapeAttr(assetUrl(logo.image))}" alt="현재 로고">`
      : '';
    const faviconPreview = siteConfig.favicon
      ? `<img class="settings-preview settings-preview-small" src="${escapeAttr(assetUrl(siteConfig.favicon))}" alt="현재 파비콘">`
      : '';
    return `
      <div class="settings-row">
        <span class="settings-row-label">사이트 제목</span>
        <input type="text" class="settings-input" id="siteTitleInput" value="${escapeAttr(siteConfig.title || '')}" placeholder="${escapeAttr(DEFAULT_SITE_TITLE)}">
      </div>

      <div class="settings-row is-top">
        <span class="settings-row-label">로고</span>
        <div class="settings-row-right">
          <div class="seg-group" id="logoModeGroup">
            <button type="button" class="seg-btn${logoMode === 'image' ? ' is-active' : ''}" data-mode="image">이미지</button>
            <button type="button" class="seg-btn${logoMode === 'text' ? ' is-active' : ''}" data-mode="text">글씨</button>
          </div>
          <div class="settings-file-line" id="logoPaneImage" ${logoMode === 'image' ? '' : 'hidden'}>
            ${logoPreview}
            <label class="settings-small-btn">파일 선택<input type="file" accept="image/*" id="logoFileInput" hidden></label>
          </div>
          <input type="text" class="settings-input" id="logoTextInput" ${logoMode === 'text' ? '' : 'hidden'} value="${escapeAttr(logo.text || '')}" placeholder="${escapeAttr(DEFAULT_SITE_TITLE)}">
        </div>
      </div>

      <div class="settings-row">
        <span class="settings-row-label">파비콘</span>
        <div class="settings-file-line">
          ${faviconPreview}
          <label class="settings-small-btn">파일 선택<input type="file" accept="image/png,image/jpeg,image/gif,image/webp,image/x-icon,image/vnd.microsoft.icon" id="faviconFileInput" hidden></label>
          ${siteConfig.favicon ? '<button type="button" class="settings-small-btn" id="faviconRemove">제거</button>' : ''}
        </div>
      </div>

      <div class="settings-row">
        <span class="settings-row-label">색상</span>
        <div class="color-line">
          <label class="color-chip"><input type="color" data-color="bg" value="${col.bg}"><span>배경</span></label>
          <label class="color-chip"><input type="color" data-color="point" value="${col.point}"><span>포인트</span></label>
          <label class="color-chip"><input type="color" data-color="text" value="${col.text}"><span>글씨</span></label>
        </div>
      </div>

      <div class="settings-row">
        <span class="settings-row-label">메인 문구 설정</span>
        <div class="settings-row-right-inline">
          ${toggleSwitchHtml('noticeToggle', noticeEnabled())}
          <button type="button" class="settings-small-btn" id="openNoticeBox">설정</button>
        </div>
      </div>

      <div class="settings-row">
        <span class="settings-row-label">카테고리 / 템플릿</span>
        <button type="button" class="settings-small-btn" id="openCategorySettings">설정</button>
      </div>

      <p class="settings-status" id="siteSaveStatus"></p>
    `;
  }

  // ---------- 공지 ----------
  // 공지가 켜져 있으면 공지글이 사이트의 첫 화면(로고를 눌렀을 때도 이 화면)이 되고,
  // 꺼져 있으면 All(전체 캐릭터) 화면이 첫 화면이 된다.
  function noticeEnabled() {
    return !!(siteConfig.notice && siteConfig.notice.enabled);
  }

  // 공지글 HTML을 허용한 태그/속성만 남기고 정리한다. (저장할 때, 화면에 그릴 때 모두 사용)
  const NOTICE_TAG_MAP = {
    b: 'b', strong: 'b', i: 'i', em: 'i', u: 'u', s: 's', strike: 's', del: 's',
    h1: 'h2', h2: 'h2', h3: 'h2', div: 'div', p: 'div', br: 'br',
  };
  const NOTICE_BLOCKS = ['div', 'h2'];
  // 링크 주소 정리: http/https/mailto/tel만 허용하고, 주소만 적었으면 https://를 붙여준다.
  function safeNoticeUrl(raw) {
    let u = String(raw || '').trim();
    if (!u) return '';
    if (/^[a-z][a-z0-9+.-]*:/i.test(u)) {
      return /^(https?:|mailto:|tel:)/i.test(u) ? u : '';
    }
    if (u.startsWith('//')) u = 'https:' + u;
    else u = 'https://' + u;
    return u;
  }
  function sanitizeNoticeHtml(html) {
    const doc = new DOMParser().parseFromString('<body>' + String(html || '') + '</body>', 'text/html');
    function clean(node, out) {
      node.childNodes.forEach((ch) => {
        if (ch.nodeType === 3) {
          out.appendChild(document.createTextNode(ch.nodeValue));
          return;
        }
        if (ch.nodeType !== 1) return;
        const tag = ch.tagName.toLowerCase();
        if (tag === 'script' || tag === 'style') return;
        if (tag === 'a') {
          const href = safeNoticeUrl(ch.getAttribute('href'));
          if (!href) { clean(ch, out); return; }
          const a = document.createElement('a');
          a.setAttribute('href', href);
          a.setAttribute('target', '_blank');
          a.setAttribute('rel', 'noopener noreferrer');
          clean(ch, a);
          out.appendChild(a);
          return;
        }
        const mapped = NOTICE_TAG_MAP[tag];
        if (!mapped) {
          clean(ch, out); // 모르는 태그는 벗겨내고 안의 글만 남긴다.
          return;
        }
        const el = document.createElement(mapped);
        if (NOTICE_BLOCKS.indexOf(mapped) !== -1) {
          let align = (ch.style && ch.style.textAlign) || ch.getAttribute('align') || '';
          align = align.toLowerCase();
          if (align === 'left' || align === 'center' || align === 'right') el.style.textAlign = align;
        }
        if (mapped !== 'br') clean(ch, el);
        out.appendChild(el);
      });
    }
    const holder = document.createElement('div');
    clean(doc.body, holder);
    return holder.innerHTML;
  }

  function noticeHasText(html) {
    const d = document.createElement('div');
    d.innerHTML = sanitizeNoticeHtml(html);
    return d.textContent.trim().length > 0;
  }

  function renderNoticeView() {
    const wrap = document.createElement('div');
    wrap.className = 'notice-view';
    const html = siteConfig.notice && siteConfig.notice.html;
    if (noticeHasText(html)) {
      wrap.innerHTML = sanitizeNoticeHtml(html);
    }
    galleryEl.appendChild(wrap);
  }

  // 공지 설정 박스: 서식 도구 모음 + 글 적는 칸 + 저장 버튼
  const noticeOverlay = document.createElement('div');
  noticeOverlay.className = 'modal-overlay';
  noticeOverlay.innerHTML = `
    <div class="modal-card">
      <button class="modal-close" aria-label="닫기">&times;</button>
      <div class="modal-body">
        <h2 class="form-title">메인 문구 설정</h2>
        <div class="rte-toolbar" id="noticeToolbar">
          <button type="button" class="rte-btn" data-cmd="bold" aria-label="굵게"><b>B</b></button>
          <button type="button" class="rte-btn" data-cmd="italic" aria-label="기울임"><i>I</i></button>
          <button type="button" class="rte-btn" data-cmd="underline" aria-label="밑줄"><u>U</u></button>
          <button type="button" class="rte-btn" data-cmd="strikeThrough" aria-label="취소선"><s>S</s></button>
          <span class="rte-sep"></span>
          <button type="button" class="rte-btn" data-cmd="header" aria-label="헤더">H</button>
          <span class="rte-sep"></span>
          <button type="button" class="rte-btn" data-cmd="link" aria-label="하이퍼링크"><svg viewBox="0 0 16 16" width="16" height="16"><path d="M6.5 9.5a3 3 0 0 0 4.2 0l2-2a3 3 0 0 0-4.2-4.2l-.8.8M9.5 6.5a3 3 0 0 0-4.2 0l-2 2a3 3 0 0 0 4.2 4.2l.8-.8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" fill="none"/></svg></button>
          <span class="rte-sep"></span>
          <button type="button" class="rte-btn" data-cmd="left" aria-label="왼쪽 정렬"><svg viewBox="0 0 16 16" width="16" height="16"><path d="M2 3h12M2 6.5h8M2 10h12M2 13.5h8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" fill="none"/></svg></button>
          <button type="button" class="rte-btn" data-cmd="center" aria-label="가운데 정렬"><svg viewBox="0 0 16 16" width="16" height="16"><path d="M2 3h12M4 6.5h8M2 10h12M4 13.5h8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" fill="none"/></svg></button>
          <button type="button" class="rte-btn" data-cmd="right" aria-label="오른쪽 정렬"><svg viewBox="0 0 16 16" width="16" height="16"><path d="M2 3h12M6 6.5h8M2 10h12M6 13.5h8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" fill="none"/></svg></button>
        </div>
        <div class="rte-linkbar" id="noticeLinkBar" hidden>
          <input type="url" inputmode="url" autocapitalize="off" autocorrect="off" class="settings-input" id="noticeLinkInput" placeholder="https://">
          <button type="button" class="settings-small-btn is-primary" id="noticeLinkApply">적용</button>
          <button type="button" class="settings-small-btn" id="noticeLinkRemove">해제</button>
        </div>
        <div class="rte-editor" id="noticeEditor" contenteditable="true" role="textbox" aria-multiline="true" spellcheck="false"></div>
        <p class="settings-status" id="noticeStatus"></p>
        <button type="button" class="form-submit" id="noticeSave">저장</button>
      </div>
    </div>`;
  document.body.appendChild(noticeOverlay);
  const noticeEditorEl = noticeOverlay.querySelector('#noticeEditor');
  const noticeToolbarEl = noticeOverlay.querySelector('#noticeToolbar');
  const noticeStatusEl = noticeOverlay.querySelector('#noticeStatus');
  function closeNoticeBox() { noticeOverlay.classList.remove('is-open'); }
  noticeOverlay.querySelector('.modal-close').addEventListener('click', closeNoticeBox);
  noticeOverlay.addEventListener('click', (e) => { if (e.target === noticeOverlay) closeNoticeBox(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeNoticeBox(); });

  // --- 선택 영역 기억/복원 ---
  // 아이폰(iOS)에서는 도구 모음 버튼을 누르는 순간 글 적는 칸의 선택이 풀리는 일이 많아서,
  // 선택이 바뀔 때마다 마지막 선택을 기억해두고, 버튼을 누르면 그 선택을 되살린 뒤에 서식을 적용한다.
  let noticeSavedRange = null;
  function selectionInEditor() {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return null;
    const r = sel.getRangeAt(0);
    return noticeEditorEl.contains(r.commonAncestorContainer) ? r : null;
  }
  document.addEventListener('selectionchange', () => {
    const r = selectionInEditor();
    if (r) {
      noticeSavedRange = r.cloneRange();
      updateNoticeToolbarState();
    }
  });
  function restoreNoticeSelection() {
    noticeEditorEl.focus({ preventScroll: true });
    const sel = window.getSelection();
    let r = noticeSavedRange;
    if (!r || !noticeEditorEl.contains(r.commonAncestorContainer)) {
      r = document.createRange();
      r.selectNodeContents(noticeEditorEl);
      r.collapse(false);
    }
    sel.removeAllRanges();
    sel.addRange(r);
    return r;
  }

  // --- 줄(블록) 정리: 맨 위에 바로 적힌 글이 있으면 div로 감싸 준다 ---
  function ensureNoticeBlocks() {
    if (!noticeEditorEl.firstChild) {
      noticeEditorEl.innerHTML = '<div><br></div>';
      return;
    }
    const sel = window.getSelection();
    const anchor = sel && sel.anchorNode, anchorOff = sel ? sel.anchorOffset : 0;
    let moved = false;
    let run = null;
    Array.from(noticeEditorEl.childNodes).forEach((n) => {
      const isBlock = n.nodeType === 1 && NOTICE_BLOCKS.indexOf(n.tagName.toLowerCase()) !== -1;
      if (isBlock) { run = null; return; }
      if (!run) {
        run = document.createElement('div');
        noticeEditorEl.insertBefore(run, n);
      }
      run.appendChild(n);
      moved = true;
    });
    if (moved && anchor && noticeEditorEl.contains(anchor)) {
      const r = document.createRange();
      r.setStart(anchor, Math.min(anchorOff, anchor.nodeType === 3 ? anchor.length : anchor.childNodes.length));
      r.collapse(true);
      sel.removeAllRanges();
      sel.addRange(r);
    }
  }
  noticeEditorEl.addEventListener('input', ensureNoticeBlocks);
  noticeEditorEl.addEventListener('focus', ensureNoticeBlocks);

  // 선택 영역(드래그한 글자 또는 커서 하나)이 걸쳐 있는 "줄"들을 돌려준다.
  // 글자를 선택하지 않고 커서만 있어도, 빈 칸이어도 커서가 있는 줄 하나를 돌려준다.
  function topBlocksOfRange(r) {
    const kids = Array.from(noticeEditorEl.children);
    if (!kids.length) return [];
    function indexOf(container, offset) {
      if (container === noticeEditorEl) {
        return Math.max(0, Math.min(offset, kids.length - 1));
      }
      let n = container;
      while (n && n.parentNode !== noticeEditorEl) n = n.parentNode;
      const i = n ? kids.indexOf(n) : -1;
      return i === -1 ? kids.length - 1 : i;
    }
    let i1 = indexOf(r.startContainer, r.startOffset);
    let i2 = indexOf(r.endContainer, r.endOffset);
    if (i1 > i2) [i1, i2] = [i2, i1];
    // 선택이 다음 줄의 맨 앞에서 끝났다면(줄 전체 선택 등) 그 다음 줄은 제외한다.
    if (i2 > i1 && r.endOffset === 0 && r.endContainer !== noticeEditorEl) {
      const endBlock = kids[i2];
      if (r.endContainer === endBlock || (endBlock.firstChild === r.endContainer)) i2 -= 1;
    }
    return kids.slice(i1, i2 + 1);
  }

  function applyNoticeAlign(align) {
    const r = restoreNoticeSelection();
    ensureNoticeBlocks();
    const sel0 = window.getSelection();
    const blocks = topBlocksOfRange(sel0.rangeCount ? sel0.getRangeAt(0) : r);
    const allSame = blocks.length > 0 && blocks.every((b) => b.style.textAlign === align);
    blocks.forEach((b) => { b.style.textAlign = allSame && align !== 'left' ? '' : align; });
  }

  function applyNoticeHeader() {
    restoreNoticeSelection();
    ensureNoticeBlocks();
    const sel = window.getSelection();
    const r = sel.getRangeAt(0);
    const blocks = topBlocksOfRange(r);
    if (!blocks.length) return;
    const toDiv = blocks.every((b) => b.tagName.toLowerCase() === 'h2');
    // 선택 영역의 끝점이 바뀐 줄 안에 있으면, 줄이 새 요소로 바뀐 뒤에도 같은 자리를 다시 잡아준다.
    const pts = [[r.startContainer, r.startOffset], [r.endContainer, r.endOffset]];
    const map = new Map();
    blocks.forEach((b) => {
      const nb = document.createElement(toDiv ? 'div' : 'h2');
      if (b.style.textAlign) nb.style.textAlign = b.style.textAlign;
      while (b.firstChild) nb.appendChild(b.firstChild);
      if (!nb.firstChild) nb.appendChild(document.createElement('br'));
      b.parentNode.replaceChild(nb, b);
      map.set(b, nb);
    });
    const fix = (c) => (map.has(c) ? map.get(c) : c);
    try {
      const nr = document.createRange();
      nr.setStart(fix(pts[0][0]), pts[0][1]);
      nr.setEnd(fix(pts[1][0]), pts[1][1]);
      sel.removeAllRanges();
      sel.addRange(nr);
    } catch (e) { /* 선택을 못 되살려도 서식은 이미 적용됨 */ }
  }

