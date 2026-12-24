  function closeModal() {
    modalOverlay.classList.remove('is-open');
  }

  modalClose.addEventListener('click', closeModal);
  modalOverlay.addEventListener('click', (e) => {
    if (e.target === modalOverlay) closeModal();
  });
  // 모바일에서는 프로필 창이 화면을 꽉 채워서 뒷배경(오버레이)을 누르기 어려우니,
  // 수정하기/삭제/접은글 펼치기 같은 버튼이 아닌 곳이면 카드 안쪽을 눌러도 그냥 닫히게 한다.
  const MODAL_TAP_CLOSE_EXCLUDE = '.modal-collapse-toggle, .modal-edit-btn, .modal-delete-btn, .modal-close, a';
  modalBody.addEventListener('click', (e) => {
    if (e.target.closest(MODAL_TAP_CLOSE_EXCLUDE)) return;
    closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeModal();
      closeFormModal();
      closeSettingsModal();
    }
  });

  (function wireMobileLogo() {
    const el = document.getElementById('mobileLogo');
    if (el) el.addEventListener('click', () => logoHomeEl.click());
  })();

  logoHomeEl.addEventListener('click', () => {
    activeWorld = 'all';
    activeSubFilter = null;
    showNotice = noticeEnabled();
    renderSidebar();
    renderGallery();
  });

  // ---------- 생성/수정 폼 ----------
  const formOverlay = document.getElementById('formOverlay');
  const formBody = document.getElementById('formBody');
  const formClose = document.getElementById('formClose');

  // ---- 작성 중인 내용 임시저장(초안) ----
  // 캐릭터 생성/수정 창을 열어둔 동안 몇 초마다 입력값을 브라우저에 임시로 저장해뒀다가,
  // 실수로 창을 닫거나 다른 화면을 눌러서 나가도 다시 열면 그대로 돌아오게 한다.
  // 저장이 실제로 성공했을 때만 이 임시 저장본을 지운다(저장 전까지는 계속 남아있음).
  let formAutosaveTimer = null;
  function draftStorageKey(existing, world) {
    return existing ? `oc_draft_edit_${existing.id}` : `oc_draft_new_${world.id}`;
  }
  function loadDraft(existing, world) {
    try {
      const raw = localStorage.getItem(draftStorageKey(existing, world));
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }
  function saveDraftNow(existing, world) {
    try {
      localStorage.setItem(
        draftStorageKey(existing, world),
        JSON.stringify({ savedAt: Date.now(), sha: existing ? existing._sha : null, snap: snapshotFormValues(world) })
      );
    } catch (e) {
      // 저장 공간이 꽉 찼거나 브라우저가 막아둔 경우: 임시저장이 실패해도 작업 자체는
      // 막지 않고 조용히 넘어간다.
    }
  }
  function clearDraft(existing, world) {
    try {
      localStorage.removeItem(draftStorageKey(existing, world));
    } catch (e) {
      // ignore
    }
  }

  function closeFormModal() {
    if (formAutosaveTimer) {
      clearInterval(formAutosaveTimer);
      formAutosaveTimer = null;
    }
    formOverlay.classList.remove('is-open');
  }
  formClose.addEventListener('click', closeFormModal);
  formOverlay.addEventListener('click', (e) => {
    if (e.target === formOverlay) closeFormModal();
  });

  // 태그 입력 위젯: container 안에 렌더링하고 현재 값 배열을 반환하는 getValues()를 붙인다.
  function mountTagInput(container, initialTags) {
    let tags = Array.isArray(initialTags) ? [...initialTags] : [];

    const wrap = document.createElement('div');
    wrap.className = 'tag-input-wrap';

    function redraw() {
      wrap.innerHTML = '';
      tags.forEach((t, idx) => {
        const chip = document.createElement('span');
        chip.className = 'tag-chip';
        chip.innerHTML = `${t} <button type="button" class="tag-chip-remove">×</button>`;
        chip.querySelector('.tag-chip-remove').addEventListener('click', () => {
          tags.splice(idx, 1);
          redraw();
        });
        wrap.appendChild(chip);
      });
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'tag-input-box';
      input.placeholder = '입력 후 Enter';
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ',') {
          e.preventDefault();
          const v = input.value.trim();
          if (v) {
            tags.push(v);
            input.value = '';
            redraw();
          }
        }
      });
      wrap.appendChild(input);
    }

    redraw();
    container.appendChild(wrap);
    return { getValues: () => tags };
  }

  // "시리즈 소속 정리" 입력 위젯(예전 이름: 부별 소속 재정의). 행마다 [부 이름(자유 입력)] + [그 부에서의
  // 소속(태그, 여러 개 가능)]을 쓸 수 있고, 비워둔 부는 그냥 기본 소속을 그대로 쓴다.
  // initialOverrides는 { "3부": ["오토리 일행"], ... } 형태의 객체.
  function mountPartOverrideInput(container, initialOverrides) {
    const rows = Object.entries(initialOverrides && typeof initialOverrides === 'object' ? initialOverrides : {}).map(
      ([part, tags]) => ({ part, tags: Array.isArray(tags) ? [...tags] : [], tagWidget: null })
    );

    const wrap = document.createElement('div');
    wrap.className = 'part-override-wrap';

    function redraw() {
      wrap.innerHTML = '';
      rows.forEach((row, idx) => {
        const rowEl = document.createElement('div');
        rowEl.className = 'part-override-row';

        const partInput = document.createElement('input');
        partInput.type = 'text';
        partInput.className = 'form-input part-override-part';
        partInput.placeholder = '시리즈 (예: 3부)';
        partInput.value = row.part;
        partInput.addEventListener('change', () => {
          row.part = partInput.value.trim();
        });
        rowEl.appendChild(partInput);

        const tagContainer = document.createElement('div');
        tagContainer.className = 'part-override-tags';
        row.tagWidget = mountTagInput(tagContainer, row.tags);
        rowEl.appendChild(tagContainer);

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'field-manager-del';
        delBtn.textContent = '×';
        delBtn.title = '삭제';
        delBtn.setAttribute('aria-label', '삭제');
        delBtn.addEventListener('click', () => {
          rows.splice(idx, 1);
          redraw();
        });
        rowEl.appendChild(delBtn);

        wrap.appendChild(rowEl);
      });

      const addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.className = 'field-manager-add-btn';
      addBtn.textContent = '+ 시리즈 추가';
      addBtn.addEventListener('click', () => {
        rows.push({ part: '', tags: [], tagWidget: null });
        redraw();
      });
      wrap.appendChild(addBtn);
    }

    redraw();
    container.appendChild(wrap);

    return {
      getValue: () => {
        const obj = {};
        rows.forEach((row) => {
          const part = (row.part || '').trim();
          const tags = row.tagWidget ? row.tagWidget.getValues() : row.tags;
          if (part && tags && tags.length) obj[part] = tags;
        });
        return obj;
      },
    };
  }

  // 별점 입력 위젯: 0~5점, 별을 클릭해서 점수를 정한다(같은 별을 다시 누르면 0점으로 초기화).
  function mountRatingInput(container, initialValue) {
    let value = Math.max(0, Math.min(5, Number(initialValue) || 0));
    const wrap = document.createElement('div');
    wrap.className = 'rating-input-wrap';

    function redraw() {
      wrap.innerHTML = '';
      for (let i = 1; i <= 5; i++) {
        const star = document.createElement('button');
        star.type = 'button';
        star.className = 'rating-star-btn';
        star.textContent = i <= value ? '★' : '☆';
        star.addEventListener('click', () => {
          value = value === i ? 0 : i;
          redraw();
        });
        wrap.appendChild(star);
      }
    }

    redraw();
    container.appendChild(wrap);
    return { getValue: () => value };
  }

  // "엔트리 목록" 입력 위젯: 이미지 + 이름 + 간단한 설명을 한 세트로 하는 항목을 여러 개
  // 추가/삭제할 수 있다(예: 포켓몬 기반 캐릭터의 파티원 목록). 이미지 파일은 저장(submitForm)
  // 시점에 업로드되므로, 여기서는 아직 업로드 안 된 파일을 entry.id별로 따로 들고 있는다.
  function mountEntryListInput(container, initialEntries) {
    let entries = Array.isArray(initialEntries) ? initialEntries.map((e) => ({ ...e })) : [];
    const pendingFiles = {};

    const listWrap = document.createElement('div');
    listWrap.className = 'entry-list-wrap';

    function newEntryId() {
      return 'en_' + Date.now() + Math.random().toString(36).slice(2, 6);
    }

    function redraw() {
      listWrap.innerHTML = '';
      entries.forEach((entry, idx) => {
        const row = document.createElement('div');
        row.className = 'entry-row';

        const imgLabel = document.createElement('label');
        imgLabel.className = 'entry-image-wrap';
        const previewSrc = pendingFiles[entry.id] ? URL.createObjectURL(pendingFiles[entry.id]) : assetUrl(entry.image);
        if (previewSrc) {
          imgLabel.innerHTML = `<img src="${previewSrc}" class="entry-image-preview" alt="">`;
        } else {
          imgLabel.innerHTML = `<span class="entry-image-placeholder">사진</span>`;
        }
        const fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.accept = 'image/*';
        fileInput.className = 'entry-image-input';
        fileInput.addEventListener('change', () => {
          const file = fileInput.files[0];
          if (!file) return;
          if (typeof Cropper === 'undefined') {
            pendingFiles[entry.id] = file;
            redraw();
            return;
          }
          // 적용 전에 먼저 이미지 편집(자르기) 창을 띄운다.
          openCropModal(file, (blob) => {
            pendingFiles[entry.id] = new File([blob], 'entry.jpg', { type: 'image/jpeg' });
            redraw();
          }, {
            onSkip: () => {
              pendingFiles[entry.id] = file;
              redraw();
            },
          });
        });
        imgLabel.appendChild(fileInput);
        row.appendChild(imgLabel);

        const textCol = document.createElement('div');
        textCol.className = 'entry-text-col';
        const nameInput = document.createElement('input');
        nameInput.type = 'text';
        nameInput.className = 'form-input entry-name-input';
        nameInput.placeholder = '이름(예: 포켓몬 이름)';
        nameInput.value = entry.name || '';
        nameInput.addEventListener('input', () => {
          entry.name = nameInput.value;
        });
        const descInput = document.createElement('textarea');
        descInput.className = 'form-input entry-desc-input';
        descInput.placeholder = '간략한 설명';
        descInput.value = entry.desc || '';
        descInput.addEventListener('input', () => {
          entry.desc = descInput.value;
        });
        textCol.appendChild(nameInput);
        textCol.appendChild(descInput);
        row.appendChild(textCol);

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'entry-del-btn';
        delBtn.textContent = '×';
        delBtn.title = '삭제';
        delBtn.setAttribute('aria-label', '삭제');
        delBtn.addEventListener('click', () => {
          entries.splice(idx, 1);
          delete pendingFiles[entry.id];
          redraw();
        });
        row.appendChild(delBtn);

        listWrap.appendChild(row);
      });

      const addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.className = 'entry-add-btn';
      addBtn.textContent = '+ 엔트리 추가';
      addBtn.addEventListener('click', () => {
        entries.push({ id: newEntryId(), name: '', desc: '', image: null });
        redraw();
      });
      listWrap.appendChild(addBtn);
    }

    redraw();
    container.appendChild(listWrap);
    return {
      getEntries: () => entries,
      getPendingFiles: () => pendingFiles,
    };
  }

  // 지금 선택된 글자의 크기를 한 단계 키우거나 줄인다. 선택한 범위가 없으면 아무 일도 하지 않는다.
  function applyFontSizeStep(editable, step) {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (!editable.contains(range.commonAncestorContainer) || range.collapsed) return;

    let baseNode = range.startContainer;
    baseNode = baseNode.nodeType === 3 ? baseNode.parentElement : baseNode;
    const currentSize = parseFloat(getComputedStyle(baseNode).fontSize) || 15;
    const nextSize = Math.max(11, Math.min(32, Math.round(currentSize + step * 2)));

    const span = document.createElement('span');
    span.style.fontSize = nextSize + 'px';
    span.appendChild(range.extractContents());
    range.insertNode(span);

    sel.removeAllRanges();
    const newRange = document.createRange();
    newRange.selectNodeContents(span);
    sel.addRange(newRange);
  }

  // 굵게/기울임/밑줄/글자 크기 서식을 쓸 수 있는 입력 위젯(긴 글, 접은 글, 일반 텍스트 항목에 사용).
  // contenteditable div를 입력창으로 쓰고, 값은 innerHTML(HTML 형식의 서식 있는 텍스트)로 주고받는다.
  // 줄바꿈은 contenteditable 기본 동작으로 이미 가능하다(Enter 키).
  // 서식 입력칸은 지웠다 다시 쓰면 끝에 <br>이 남을 수 있어서, 저장할 때 앞뒤의 빈 줄바꿈을 걷어낸다.
  function stripTrailingBr(html) {
    return String(html || '')
      .replace(/^(\s|&nbsp;|<br\s*\/?>)+/gi, '')
      .replace(/(\s|&nbsp;|<br\s*\/?>)+$/gi, '')
      .trim();
  }

  function mountRichText(container, key, initialHtml, compact) {
    const wrap = document.createElement('div');
    wrap.className = 'richtext-wrap' + (compact ? ' is-compact' : '');

    const toolbar = document.createElement('div');
    toolbar.className = 'richtext-toolbar';
    toolbar.innerHTML = `
      <button type="button" class="richtext-btn" data-cmd="bold" title="굵게"><b>B</b></button>
      <button type="button" class="richtext-btn" data-cmd="italic" title="기울임"><i>I</i></button>
      <button type="button" class="richtext-btn" data-cmd="underline" title="밑줄"><u>U</u></button>
      <button type="button" class="richtext-btn" data-cmd="fontUp" title="글자 크게">A+</button>
      <button type="button" class="richtext-btn" data-cmd="fontDown" title="글자 작게">A-</button>
    `;

    const editable = document.createElement('div');
    editable.className = 'richtext-editable';
    editable.contentEditable = 'true';
    editable.setAttribute('data-field-key', key);
    editable.setAttribute('data-placeholder', '내용을 입력해주세요');
    editable.innerHTML = initialHtml || '';

    // Cmd(맥/아이패드) 또는 Ctrl(윈도우) + B/I/U 단축키로도 서식이 바로 적용되게 한다.
    editable.addEventListener('keydown', (e) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      const k = e.key.toLowerCase();
      if (k === 'b') { e.preventDefault(); document.execCommand('bold'); }
      else if (k === 'i') { e.preventDefault(); document.execCommand('italic'); }
      else if (k === 'u') { e.preventDefault(); document.execCommand('underline'); }
    });

    toolbar.querySelectorAll('.richtext-btn').forEach((btn) => {
      // mousedown에서 기본 동작을 막아야 클릭해도 편집 중이던 선택 영역이 풀리지 않는다.
      btn.addEventListener('mousedown', (e) => e.preventDefault());
      btn.addEventListener('click', () => {
        editable.focus();
        const cmd = btn.getAttribute('data-cmd');
        if (cmd === 'fontUp') applyFontSizeStep(editable, 1);
        else if (cmd === 'fontDown') applyFontSizeStep(editable, -1);
        else document.execCommand(cmd);
      });
    });

    wrap.appendChild(toolbar);
    wrap.appendChild(editable);
    container.appendChild(wrap);
  }

  // ---------- 이미지 확대/자르기 모달 ----------
  const cropOverlayEl = document.getElementById('cropOverlay');
  const cropImageEl = document.getElementById('cropImage');
  const cropCloseEl = document.getElementById('cropClose');
  let activeCropper = null;

  function closeCropModal() {
    cropOverlayEl.classList.remove('is-open');
    if (activeCropper) {
      activeCropper.destroy();
      activeCropper = null;
    }
  }
  cropCloseEl.addEventListener('click', closeCropModal);
  cropOverlayEl.addEventListener('click', (e) => {
    if (e.target === cropOverlayEl) closeCropModal();
  });

  // 버튼에 리스너를 계속 새로 붙이면(이미지 슬롯 두 개, 여러 번 열기) 예전 리스너가 쌓이므로,
  // 버튼을 복제해서 바꿔치기하는 방식으로 매번 깨끗하게 새 리스너만 남긴다.
  function freshButton(id) {
    const el = document.getElementById(id);
    const clone = el.cloneNode(true);
    el.parentNode.replaceChild(clone, el);
    return clone;
  }

