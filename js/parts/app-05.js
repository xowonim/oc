  // file: 사용자가 고른 원본 이미지 파일. onApply(blob): "적용" 눌렀을 때 잘라낸 결과(jpeg blob)를 받는 콜백.
  // opts: { aspectRatio(가로/세로, 없으면 자유), width(결과 가로 px), mime('image/png' 등), onSkip() }
  function openCropModal(file, onApply, opts) {
    opts = opts || {};
    const reader = new FileReader();
    reader.onload = () => {
      cropOverlayEl.classList.add('is-open');
      cropImageEl.onload = () => {
        if (activeCropper) {
          activeCropper.destroy();
          activeCropper = null;
        }
        activeCropper = new Cropper(cropImageEl, {
          viewMode: 1,
          aspectRatio: opts.aspectRatio || NaN,
          autoCropArea: 1,
          background: false,
          responsive: true,
        });
      };
      cropImageEl.src = reader.result;
    };
    reader.readAsDataURL(file);

    const applyBtn = freshButton('cropApply');
    const skipBtn = freshButton('cropSkip');
    const zoomInBtn = freshButton('cropZoomIn');
    const zoomOutBtn = freshButton('cropZoomOut');
    const rotateBtn = freshButton('cropRotate');
    const resetBtn = freshButton('cropReset');

    zoomInBtn.addEventListener('click', () => activeCropper && activeCropper.zoom(0.1));
    zoomOutBtn.addEventListener('click', () => activeCropper && activeCropper.zoom(-0.1));
    rotateBtn.addEventListener('click', () => activeCropper && activeCropper.rotate(90));
    resetBtn.addEventListener('click', () => activeCropper && activeCropper.reset());

    applyBtn.addEventListener('click', () => {
      if (!activeCropper) return;
      const canvasOpts = { imageSmoothingQuality: 'high' };
      if (opts.width) canvasOpts.width = opts.width;
      activeCropper.getCroppedCanvas(canvasOpts).toBlob(
        (blob) => {
          onApply(blob);
          closeCropModal();
        },
        opts.mime || 'image/jpeg',
        0.92
      );
    });

    skipBtn.addEventListener('click', () => {
      closeCropModal();
      if (opts.onSkip) opts.onSkip();
    });
  }

  // 이미지 파일 입력창에 파일을 고르면 곧바로 자르기 모달을 띄운다. "적용"을 누르면
  // 잘라낸 결과가 pendingCroppedFiles[slotKey]에 저장되고, 저장 시 원본 파일 대신 이걸 쓴다.
  // "자르지 않고 원본 그대로"를 누르면 아무 것도 저장하지 않고, 원본 파일 입력값이 그대로 쓰인다.
  function wireImageCropInput(inputEl, slotKey) {
    // 고른(또는 기존) 이미지를 입력칸 바로 아래 미리보기로 보여준다.
    function showPreview(fileOrBlob) {
      let img = inputEl.parentNode.querySelector('.image-slot-preview');
      if (!img) {
        img = document.createElement('img');
        img.className = 'image-slot-preview';
        img.alt = '';
        inputEl.insertAdjacentElement('afterend', img);
      }
      img.src = URL.createObjectURL(fileOrBlob);
    }
    inputEl.addEventListener('change', () => {
      const file = inputEl.files[0];
      delete pendingCroppedFiles[slotKey];
      if (!file) return;
      // 자르기 도구(cdnjs)를 못 불러온 상태라면(네트워크 문제 등) 자르기 단계 없이
      // 원본 파일을 그대로 쓴다 — 저장 자체가 막히면 안 되니까.
      if (typeof Cropper === 'undefined') { showPreview(file); return; }
      openCropModal(file, (blob) => {
        pendingCroppedFiles[slotKey] = { blob, ext: 'jpg' };
        showPreview(blob);
      }, { onSkip: () => showPreview(file) });
    });
  }

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.substring(reader.result.indexOf(',') + 1));
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  function escapeAttr(str) {
    return String(str == null ? '' : str).replace(/"/g, '&quot;');
  }

  let currentFieldWidgets = {};
  // 이미지 자르기 모달에서 만들어진 결과(잘라낸 blob)를 여기에 담아둔다.
  // { image: {blob, ext}, profileImage: {blob, ext} } 형태. 자르지 않고 원본 그대로
  // 쓰기로 하면 여기에 값이 안 채워지고, 그럴 때는 파일 입력창의 원본 파일을 그대로 쓴다.
  let pendingCroppedFiles = {};
  // "캐릭터마다 다른 항목 추가 허용"이 켜진 템플릿(예: ETC)에서, 지금 열려 있는
  // 캐릭터 생성/수정 창에서만 쓰이는 이 캐릭터 전용 항목 정의 목록. 템플릿(worlds.json)에는
  // 저장되지 않고, 이 캐릭터의 JSON 파일에 customFields로 그대로 저장된다.
  let currentCustomFields = [];
  // 전용 프로필 묶음이 놓인 자리: 앞에 오는 템플릿 항목의 key, '__top'(맨 위), ''(맨 아래)
  let currentCustomAfter = '';
  // 神世界 캐릭터의 "부별 소속 재정의" 위젯(있을 때만). snapshotFormValues/submitForm에서
  // 함께 읽어서 저장한다.
  let partOverrideWidget = null;
  // 지금 열려 있는 캐릭터가 "시리즈물 캐릭터"로 켜져 있는지
  let currentSeriesOn = false;

  function renderDynamicSection(w, existing, presetSubcategory) {
    const container = document.getElementById('dynamicFieldsContainer');
    // 전용 프로필 묶음은 항목 목록 안으로 끼어 들어가 있을 수 있어서, 비우기 전에 밖으로 빼 둔다.
    const customBlockEl = document.getElementById('customFieldsContainer');
    if (customBlockEl && container.contains(customBlockEl)) container.after(customBlockEl);
    container.innerHTML = '';
    currentFieldWidgets = {};
    partOverrideWidget = null;
    const firstTagField = (w.fields || []).find((ff) => ff.type === 'tags') || null;
    currentSeriesOn = seriesCharacterOn(existing);
    let seriesSectionEl = null;

    if (w.useGradeClass) {
      const gradeLabel = document.createElement('label');
      gradeLabel.className = 'form-label';
      gradeLabel.innerHTML = `학년
        <input type="number" class="form-input" id="fGrade" value="${existing && existing.grade != null ? existing.grade : ''}">`;
      container.appendChild(gradeLabel);

      const classLabel = document.createElement('label');
      classLabel.className = 'form-label';
      classLabel.innerHTML = `학급
        <input type="text" class="form-input" id="fClass" value="${escapeAttr(existing && existing.class != null ? existing.class : '')}">`;
      container.appendChild(classLabel);
    }

    // ---- 모든 항목(이름 포함)을 하나의 목록으로 관리: 추가·삭제·이름 변경 ----
    const fieldMgr = document.createElement('div');
    fieldMgr.className = 'field-manager';

    // ▲▼ 버튼을 계속 눌러야 하는 게 귀찮다는 요청으로, 왼쪽의 ▲▼ 묶음(.field-manager-move)을
    // 손잡이 삼아 행 전체를 드래그로도 옮길 수 있게 한다. 이 묶음만 "추가" 줄(addRow)과
    // 분리된 rowsWrap 안에 넣어야, SortableJS가 "+ 항목 추가" 줄까지 같이 끌고 다니지 않는다.
    const rowsWrap = document.createElement('div');
    rowsWrap.className = 'field-manager-rows';

    (w.fields || []).forEach((f, idx, arr) => {
      const row = document.createElement('div');
      row.className = 'field-manager-row';
      // 주의: "data-field-key"는 실제 값 입력칸(예: 이름 <input>)에 이미 쓰이고 있는
      // 속성이라, 행 전체에 똑같은 걸 붙이면 document.querySelector('[data-field-key=...]')가
      // (문서 순서상 먼저 나오는) 이 행 자체를 집어버려서 이름 저장이 깨진다 — 그래서
      // 드래그 순서 추적용은 별도 이름(data-row-field-key)을 쓴다.
      row.dataset.rowFieldKey = f.key;


      // 참고: 이 한 줄(row) 안에는 "항목 이름 바꾸기" 입력창과 "실제 값" 입력창이 같이 들어있는데,
      // 이걸 <label> 태그로 감싸면 값 칸(특히 서식 있는 글 편집창)을 눌러도 브라우저가 클릭을
      // 첫 번째 입력창(이름 바꾸기 칸) 쪽으로 넘겨버려서 값 칸에 타이핑이 안 먹는 문제가 있었다.
      // 그래서 <label> 대신 그냥 <div>로 감싼다(스타일은 동일하게 유지됨).
      const label = document.createElement('div');
      label.className = 'form-label field-manager-label';
      const rawVal = f.key === 'name'
        ? (existing ? existing.name : '')
        : f.type === 'category'
          ? (existing ? fieldValue(existing, f.key) : presetSubcategory)
          : existing && existing.fields ? existing.fields[f.key] : null;

      const labelEditRow = document.createElement('div');
      labelEditRow.className = 'field-manager-label-edit-row';
      const labelText = document.createElement('span');
      labelText.className = 'field-manager-label-text';
      labelText.textContent = f.label;
      labelEditRow.appendChild(labelText);
      if (f.type === 'tags') {
        const tagBadge = document.createElement('span');
        tagBadge.className = 'field-type-tag';
        tagBadge.textContent = '태그';
        labelEditRow.appendChild(tagBadge);
      } else if (f.type === 'category') {
        const catBadge = document.createElement('span');
        catBadge.className = 'field-type-tag';
        catBadge.textContent = '분류';
        labelEditRow.appendChild(catBadge);
      } else if (f.type === 'textarea') {
        const taBadge = document.createElement('span');
        taBadge.className = 'field-type-tag';
        taBadge.textContent = '긴 글';
        labelEditRow.appendChild(taBadge);
      } else if (f.type === 'collapse') {
        const clBadge = document.createElement('span');
        clBadge.className = 'field-type-tag';
        clBadge.textContent = '접은 글';
        labelEditRow.appendChild(clBadge);
      } else if (f.type === 'rating') {
        const rtBadge = document.createElement('span');
        rtBadge.className = 'field-type-tag';
        rtBadge.textContent = '레이팅';
        labelEditRow.appendChild(rtBadge);
      } else if (f.type === 'entries') {
        const enBadge = document.createElement('span');
        enBadge.className = 'field-type-tag';
        enBadge.textContent = '엔트리';
        labelEditRow.appendChild(enBadge);
      }
      label.appendChild(labelEditRow);

      if (f.type === 'tags') {
        const tagContainer = document.createElement('div');
        label.appendChild(tagContainer);
        currentFieldWidgets[f.key] = mountTagInput(tagContainer, rawVal);

        const roleRow = document.createElement('div');
        roleRow.className = 'field-category-roles';
        const sideChk = document.createElement('label');
        sideChk.className = 'field-category-role-chk';
        sideChk.innerHTML = `<input type="checkbox" ${f.sidebarFilter ? 'checked' : ''}> 사이드바 세부 카테고리로 사용`;
        sideChk.querySelector('input').addEventListener('change', (e) => toggleFieldRole(w, f.key, 'sidebarFilter', e.target.checked));
        const galChk = document.createElement('label');
        galChk.className = 'field-category-role-chk';
        galChk.innerHTML = `<input type="checkbox" ${f.galleryGroup ? 'checked' : ''}> 갤러리 세부 구분으로 사용`;
        galChk.querySelector('input').addEventListener('change', (e) => toggleFieldRole(w, f.key, 'galleryGroup', e.target.checked));
        const auxChk = document.createElement('label');
        auxChk.className = 'field-category-role-chk';
        auxChk.innerHTML = `<input type="checkbox" ${f.galleryAux ? 'checked' : ''}> 부가 설명 사용`;
        auxChk.querySelector('input').addEventListener('change', (e) => toggleFieldRole(w, f.key, 'galleryAux', e.target.checked));
        roleRow.appendChild(sideChk);
        roleRow.appendChild(galChk);
        roleRow.appendChild(auxChk);
        label.appendChild(roleRow);

        if (firstTagField && f.key === firstTagField.key) {
          // 위의 다른 옵션들과 같은 체크박스 모양으로, 같은 줄 묶음 맨 아래에 둔다.
          const seriesChk = document.createElement('label');
          seriesChk.className = 'field-category-role-chk';
          seriesChk.innerHTML = `<input type="checkbox" ${currentSeriesOn ? 'checked' : ''}> 시리즈물 캐릭터`;
          seriesChk.querySelector('input').addEventListener('change', (e) => {
            currentSeriesOn = e.target.checked;
            if (seriesSectionEl) seriesSectionEl.hidden = !currentSeriesOn;
          });
          roleRow.appendChild(seriesChk);
        }
      } else if (f.type === 'textarea' || f.type === 'collapse') {
        mountRichText(label, f.key, rawVal);
      } else if (f.type === 'rating') {
        const ratingContainer = document.createElement('div');
        label.appendChild(ratingContainer);
        currentFieldWidgets[f.key] = mountRatingInput(ratingContainer, rawVal);
      } else if (f.type === 'entries') {
        const entryContainer = document.createElement('div');
        label.appendChild(entryContainer);
        currentFieldWidgets[f.key] = mountEntryListInput(entryContainer, Array.isArray(rawVal) ? rawVal : []);
      } else if (f.type === 'category' && f.multi) {
        const tagContainer = document.createElement('div');
        label.appendChild(tagContainer);
        const initial = Array.isArray(rawVal) ? rawVal : rawVal ? [rawVal] : [];
        currentFieldWidgets[f.key] = mountTagInput(tagContainer, initial);

        const roleRow = document.createElement('div');
        roleRow.className = 'field-category-roles';
        const sideChk = document.createElement('label');
        sideChk.className = 'field-category-role-chk';
        sideChk.innerHTML = `<input type="checkbox" ${f.sidebarFilter ? 'checked' : ''}> 사이드바 세부 카테고리로 사용`;
        sideChk.querySelector('input').addEventListener('change', (e) => toggleFieldRole(w, f.key, 'sidebarFilter', e.target.checked));
        const galChk = document.createElement('label');
        galChk.className = 'field-category-role-chk';
        galChk.innerHTML = `<input type="checkbox" ${f.galleryGroup ? 'checked' : ''}> 갤러리 세부 구분으로 사용`;
        galChk.querySelector('input').addEventListener('change', (e) => toggleFieldRole(w, f.key, 'galleryGroup', e.target.checked));
        roleRow.appendChild(sideChk);
        roleRow.appendChild(galChk);
        label.appendChild(roleRow);
      } else if (f.type === 'category') {
        const datalistId = 'dl_' + f.key;
        const suggestions = distinctFieldValues(w.id, f.key);
        const valInput = document.createElement('input');
        valInput.type = 'text';
        valInput.className = 'form-input';
        valInput.setAttribute('data-field-key', f.key);
        valInput.setAttribute('list', datalistId);
        valInput.placeholder = '자유롭게 입력 (예: 1부, 오토리 일행 등)';
        valInput.value = rawVal || '';
        label.appendChild(valInput);
        const datalist = document.createElement('datalist');
        datalist.id = datalistId;
        datalist.innerHTML = suggestions.map((v) => `<option value="${escapeAttr(v)}">`).join('');
        label.appendChild(datalist);

        const roleRow = document.createElement('div');
        roleRow.className = 'field-category-roles';
        const sideChk = document.createElement('label');
        sideChk.className = 'field-category-role-chk';
        sideChk.innerHTML = `<input type="checkbox" ${f.sidebarFilter ? 'checked' : ''}> 사이드바 세부 카테고리로 사용`;
        sideChk.querySelector('input').addEventListener('change', (e) => toggleFieldRole(w, f.key, 'sidebarFilter', e.target.checked));
        const galChk = document.createElement('label');
        galChk.className = 'field-category-role-chk';
        galChk.innerHTML = `<input type="checkbox" ${f.galleryGroup ? 'checked' : ''}> 갤러리 세부 구분으로 사용`;
        galChk.querySelector('input').addEventListener('change', (e) => toggleFieldRole(w, f.key, 'galleryGroup', e.target.checked));
        roleRow.appendChild(sideChk);
        roleRow.appendChild(galChk);
        label.appendChild(roleRow);
      } else if (f.core) {
        const valInput = document.createElement('input');
        valInput.type = 'text';
        valInput.className = 'form-input';
        valInput.setAttribute('data-field-key', f.key);
        valInput.value = rawVal || '';
        label.appendChild(valInput);

        // 이름(필수 항목) 자체에 바로 붙는 옵션들.
        // (예전엔 여기에 "아이우에오(히라가나) 순 정렬" 체크박스도 있었는데, 이제 캐릭터
        // 순서는 갤러리 화면의 "↕ 순서 편집"으로 직접 드래그해서 정하는 게 기본이라
        // 더는 필요 없어서 뺐다 — 세계관 데이터에 이미 저장돼 있던 sortByGojuon 값
        // 자체는 그대로 둬서, 아직 한 번도 드래그로 순서를 안 정해본 캐릭터들끼리는
        // 전처럼 자연스러운 순서로 보이게 한다.)
        const roleRow = document.createElement('div');
        roleRow.className = 'field-category-roles';

        // ETC처럼 세계관 하나에 출처가 다 제각각인 캐릭터들이 섞여 있을 때를 위한 옵션.
        // 켜두면, 이 템플릿의 공통 항목 말고 "이 캐릭터만의 항목"을 캐릭터마다 자유롭게
        // 추가할 수 있는 칸이 생성/수정 창 아래쪽에 따로 생긴다.
        const perCharChk = document.createElement('label');
        perCharChk.className = 'field-category-role-chk';
        perCharChk.innerHTML = `<input type="checkbox" ${w.perCharacterFields ? 'checked' : ''}> 템플릿 외 항목 추가`;
        perCharChk.querySelector('input').addEventListener('change', async (e) => {
          const checked = e.target.checked;
          const updated = await toggleWorldFlag(w, 'perCharacterFields', checked);
          if (!updated) {
            e.target.checked = !checked;
          } else if (typeof window.__refreshCustomFieldsSection === 'function') {
            window.__refreshCustomFieldsSection(updated);
          }
        });
        roleRow.appendChild(perCharChk);
        label.appendChild(roleRow);
      } else {
        // 일반 텍스트 입력도 굵게/기울임/밑줄/글자 크기 서식과 줄바꿈을 쓸 수 있게 서식 있는 입력창으로.
        // (한 줄짜리 항목이 많아서 긴 글 칸보다 높이를 2/3로 낮춘다)
        mountRichText(label, f.key, rawVal, true);
      }
      row.appendChild(label);

      if (f.core) {
        const badge = document.createElement('span');
        badge.className = 'field-manager-core-badge';
        badge.textContent = '필수 항목';
        row.appendChild(badge);
      }

      rowsWrap.appendChild(row);
    });

    fieldMgr.appendChild(rowsWrap);


    container.appendChild(fieldMgr);

    // 시리즈물 캐릭터: 시리즈(사이드바 세부 카테고리)에 따라 소속(태그)이 바뀌는 캐릭터를 위한
    // "시리즈 소속 정리" 입력칸. 위의 "시리즈물 캐릭터" 스위치를 켰을 때만 보인다.
    if (firstTagField) {
      const partOverrideSection = document.createElement('div');
      partOverrideSection.className = 'part-override-section form-chapter';
      partOverrideSection.hidden = !currentSeriesOn;
      partOverrideSection.innerHTML = `
        <p class="form-section-title">시리즈 소속 정리</p>
        <p class="form-hint">시리즈 → 사이드바 세부 카테고리를 입력하면 됩니다<br>미기입 시, 기본 태그 반영.<br>기입 시, 해당 세부 카테고리에서는 이 캐릭터의 태그(소속 등)가 기입한 대로 변경돼요</p>
      `;
      const seriesHost = document.getElementById('seriesContainer');
      if (seriesHost) { seriesHost.innerHTML = ''; seriesHost.appendChild(partOverrideSection); }
      seriesSectionEl = partOverrideSection;
      const initialOverrides = existing && existing.fields ? existing.fields.partOverrides : null;
      partOverrideWidget = mountPartOverrideInput(partOverrideSection, initialOverrides);
    }

  }

