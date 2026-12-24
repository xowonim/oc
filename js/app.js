// 앱 본문은 js/parts/ 아래의 여러 조각 파일로 나뉘어 있어요.
// 여기서 조각들을 순서대로 이어 붙여 하나의 스크립트처럼 실행합니다.
// (조각을 이어 붙인 결과는 예전의 app.js 한 파일과 똑같아요.)
(function () {
  var PARTS = [
    'app-01.js',
    'app-02.js',
    'app-03.js',
    'app-04.js',
    'app-05.js',
    'app-06.js',
    'app-07.js',
    'app-08.js',
    'app-09.js',
    'app-10.js'
  ];
  var scriptEl = document.currentScript;
  var src = scriptEl && scriptEl.src ? scriptEl.src : location.href;
  var base = src.replace(/[?#].*$/, '').replace(/[^/]*$/, '') + 'parts/';

  Promise.all(PARTS.map(function (name) {
    // no-cache: 매번 "바뀌었는지"만 확인해서, 조각을 고쳐 올리면 바로 반영된다.
    return fetch(base + name, { cache: 'no-cache' }).then(function (res) {
      if (!res.ok) throw new Error(name + ' ' + res.status);
      return res.text();
    });
  })).then(function (texts) {
    var s = document.createElement('script');
    s.textContent = texts.join('');
    document.body.appendChild(s);
  }).catch(function (err) {
    console.error('앱을 불러오지 못했어요:', err);
    var msg = document.createElement('p');
    msg.style.cssText = 'padding:24px;font:14px/1.6 sans-serif';
    msg.textContent = '페이지를 불러오지 못했어요. 새로고침해 주세요.';
    document.body.appendChild(msg);
  });
})();
