/* ==========================================================
   노쇼제로 (NoShowZero) — main.js (vanilla JS)
   페이지는 <body data-page="..."> 로 구분합니다.
   ========================================================== */
(function () {
  'use strict';

  /* ---------- 상수 ---------- */
  var STORE_MEETING = 'nsz:meeting';
  var STORE_CHECKIN = 'nsz:checkin:';
  var TOAST_MS = 2500;
  var LIMITS = { countMin: 2, countMax: 30, depositMin: 1000, depositMax: 50000 };
  var WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
  var SAMPLE_NAMES = ['박현우', '이민준', '최서연', '정다은', '한도윤', '오세린', '윤지호', '강하늘',
    '임채원', '송유진', '배준서', '조하린', '신우진', '황예린', '문시우', '서지안', '권태윤', '홍나은',
    '유건우', '남궁별', '장서윤', '노은찬', '백소율', '하준혁', '천다인', '양태오', '구민서', '엄지후', '변수아'];

  /* ---------- 유틸 ---------- */
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var won = function (n) { return Math.round(n).toLocaleString('ko-KR') + '원'; };
  var esc = function (s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  var toISODate = function (d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  var shortName = function (name) { var s = String(name).trim(); return s.length > 2 ? s.slice(-2) : s; };

  function nextSaturday() {
    var d = new Date();
    d.setDate(d.getDate() + ((6 - d.getDay() + 7) % 7 || 7));
    return toISODate(d);
  }

  function formatTime(t) {
    if (!t) return '';
    var p = t.split(':'); var h = parseInt(p[0], 10); var m = p[1] || '00';
    var ampm = h < 12 ? '오전' : '오후';
    var h12 = h % 12 === 0 ? 12 : h % 12;
    return ampm + ' ' + h12 + ':' + m;
  }

  function formatWhen(date, time) {
    if (!date) return formatTime(time) || '일시 미정';
    var d = new Date(date + 'T00:00:00');
    if (isNaN(d)) return formatTime(time);
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + WEEKDAYS[d.getDay()] + ') ' + formatTime(time);
  }

  function randomId() {
    var chars = 'abcdefghjkmnpqrstuvwxyz23456789'; var s = '';
    for (var i = 0; i < 6; i++) s += chars[Math.floor(Math.random() * chars.length)];
    return s;
  }

  /** 노쇼 1명 발생 시 참석자 1인당 추가 환급액 (1원 미만 절사) */
  function refundPerNoShow(count, deposit) {
    return count > 1 && deposit > 0 ? Math.floor(deposit / (count - 1)) : 0;
  }

  function storageGet(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; }
  }
  function storageSet(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* 저장 불가 환경은 무시 */ }
  }

  /* ---------- 모임 데이터 ---------- */
  var DEMO_MEETING = {
    id: 'abc123', name: '토익 스터디 6기', host: '김지수', date: nextSaturday(), time: '10:00',
    place: '강남 스터디카페 2호점', count: 6, deposit: 3000, demo: true
  };

  function sanitizeMeeting(m) {
    var count = parseInt(m.count, 10); var deposit = parseInt(m.deposit, 10);
    return {
      id: String(m.id || 'abc123').replace(/[^a-z0-9]/gi, '').slice(0, 12) || 'abc123',
      name: String(m.name || DEMO_MEETING.name).slice(0, 30),
      host: String(m.host || DEMO_MEETING.host).slice(0, 12),
      date: /^\d{4}-\d{2}-\d{2}$/.test(m.date || '') ? m.date : '',
      time: /^\d{2}:\d{2}$/.test(m.time || '') ? m.time : '',
      place: String(m.place || DEMO_MEETING.place).slice(0, 40),
      count: isNaN(count) ? 6 : Math.min(LIMITS.countMax, Math.max(LIMITS.countMin, count)),
      deposit: isNaN(deposit) ? 3000 : Math.min(LIMITS.depositMax, Math.max(LIMITS.depositMin, deposit)),
      demo: !!m.demo
    };
  }

  /** URL 파라미터 → localStorage → 예시 모임 순으로 가져옵니다. */
  function getMeeting() {
    var q = new URLSearchParams(location.search);
    if (q.get('n')) {
      return sanitizeMeeting({
        id: q.get('id'), name: q.get('n'), host: q.get('h'), date: q.get('d'), time: q.get('t'),
        place: q.get('p'), count: q.get('c'), deposit: q.get('dep')
      });
    }
    var saved = storageGet(STORE_MEETING);
    if (saved && saved.name) return sanitizeMeeting(saved);
    return Object.assign({}, DEMO_MEETING);
  }

  function meetingQuery(m) {
    var q = new URLSearchParams({ id: m.id, n: m.name, h: m.host, d: m.date, t: m.time, p: m.place, c: m.count, dep: m.deposit });
    return '?' + q.toString();
  }

  function pageUrl(file, m) {
    return new URL(file + meetingQuery(m), location.href).href;
  }

  /** data-keep-query 링크에 현재 모임 정보를 붙여 페이지 간에 이어지도록 합니다. */
  function wireKeepQuery(m) {
    if (m.demo) return;
    var qs = meetingQuery(m);
    $$('a[data-keep-query]').forEach(function (a) {
      a.setAttribute('href', a.getAttribute('href').split('?')[0] + qs);
    });
  }

  /* ---------- 토스트 (2.5초 후 자동 사라짐) ---------- */
  var toastTimer = null;
  function showToast(msg, opts) {
    opts = opts || {};
    var t = $('#toast'); if (!t) return;
    $('#toast-msg').textContent = msg;
    $('#toast-icon').textContent = opts.icon || (opts.error ? '⚠️' : '✅');
    t.classList.toggle('is-error', !!opts.error);
    t.classList.remove('is-show');
    void t.offsetWidth; // 연속 호출 시 애니메이션 재시작
    t.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('is-show'); }, TOAST_MS);
  }

  /* ---------- 클립보드 ---------- */
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(function () { return legacyCopy(text); });
    }
    return legacyCopy(text);
  }
  function legacyCopy(text) {
    return new Promise(function (resolve, reject) {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:-1000px;opacity:0';
      document.body.appendChild(ta); ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      ok ? resolve() : reject(new Error('copy failed'));
    });
  }

  /* ==========================================================
     B. 모임 개설 페이지
     ========================================================== */
  function initCreate() {
    var form = $('#create-form');
    var f = {
      name: $('#f-name'), host: $('#f-host'), date: $('#f-date'), time: $('#f-time'),
      place: $('#f-place'), count: $('#f-count'), deposit: $('#f-deposit')
    };
    var today = toISODate(new Date());
    f.date.min = today;
    f.date.value = nextSaturday();

    var calcBox = $('#calc-box');
    var lastRefund = null;

    function readNums() {
      return { count: parseInt(f.count.value, 10), deposit: parseInt(f.deposit.value, 10) };
    }

    function updateCalc() {
      var v = readNums();
      var validCount = v.count >= LIMITS.countMin && v.count <= LIMITS.countMax;
      var validDeposit = v.deposit >= LIMITS.depositMin && v.deposit <= LIMITS.depositMax;

      $('[data-step="-1"]').disabled = !(v.count > LIMITS.countMin);
      $('[data-step="1"]').disabled = !(isNaN(v.count) || v.count < LIMITS.countMax);
      $$('.chip[data-deposit]').forEach(function (c) {
        c.classList.toggle('is-active', parseInt(c.dataset.deposit, 10) === v.deposit);
      });

      if (!validCount || !validDeposit) {
        calcBox.classList.add('is-invalid');
        $('#calc-deposit').textContent = validDeposit ? won(v.deposit) : '—';
        $('#calc-total').textContent = '—';
        $('#calc-refund').textContent = !validCount ? '인원 수를 확인해 주세요' : '보증금을 확인해 주세요';
        $('#calc-note').textContent = '인원 2~30명, 보증금 1,000원~50,000원 범위에서 계산돼요.';
        lastRefund = null;
        return;
      }
      calcBox.classList.remove('is-invalid');
      var refund = refundPerNoShow(v.count, v.deposit);
      $('#calc-deposit').textContent = won(v.deposit);
      $('#calc-total').textContent = won(v.count * v.deposit);
      var el = $('#calc-refund');
      el.textContent = '+' + won(refund);
      if (lastRefund !== null && lastRefund !== refund) {
        el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
      }
      lastRefund = refund;
      var note = 'QR 체크인 시 보증금 ' + won(v.deposit) + ' 전액 환급 + 노쇼 분배 ' + won(refund) + ' = 총 ' + won(v.deposit + refund);
      if (v.deposit % (v.count - 1) !== 0) note += ' (1원 미만 절사)';
      $('#calc-note').textContent = note;
    }

    function updatePreview() {
      var name = f.name.value.trim() || '모임 이름';
      var host = f.host.value.trim() || '주최자';
      var dep = parseInt(f.deposit.value, 10);
      var place = f.place.value.trim() || '장소 미정';
      $('#pv-room').textContent = '카카오톡 단톡방 · ' + name;
      $('#pv-avatar').textContent = shortName(host);
      $('#pv-msg').textContent = name + ' 보증금 ' + (dep > 0 ? won(dep) : '○○원') + ' 걸어뒀어요! 아래 링크 눌러서 결제해 주세요 🙏';
      $('#pv-meta').textContent = formatWhen(f.date.value, f.time.value) + ' · ' + place;
    }

    function clearError(fieldEl) {
      var wrap = fieldEl.closest('.field');
      if (wrap) wrap.classList.remove('has-error');
    }

    function setError(key, msg) {
      var wrap = $('[data-field="' + key + '"]');
      wrap.classList.add('has-error');
      if (msg) $('.field-error', wrap).textContent = msg;
    }

    function validate() {
      $$('.field.has-error', form).forEach(function (w) { w.classList.remove('has-error'); });
      var errors = [];
      if (!f.name.value.trim()) { setError('name', '모임 이름을 입력해 주세요.'); errors.push(f.name); }
      if (!f.host.value.trim()) { setError('host', '주최자 이름을 입력해 주세요. 참여자 결제 화면에 표시돼요.'); errors.push(f.host); }
      if (!f.date.value) { setError('date', '날짜를 선택해 주세요.'); errors.push(f.date); }
      else if (f.date.value < today) { setError('date', '지난 날짜는 선택할 수 없어요.'); errors.push(f.date); }
      if (!f.time.value) { setError('time', '시간을 선택해 주세요.'); errors.push(f.time); }
      if (!f.place.value.trim()) { setError('place', '모임 장소를 입력해 주세요.'); errors.push(f.place); }
      var v = readNums();
      if (!(v.count >= LIMITS.countMin && v.count <= LIMITS.countMax)) {
        setError('count', '인원은 2명 이상 30명 이하로 입력해 주세요.'); errors.push(f.count);
      }
      if (!(v.deposit >= LIMITS.depositMin && v.deposit <= LIMITS.depositMax)) {
        setError('deposit', '보증금은 1,000원 ~ 50,000원 사이로 입력해 주세요.'); errors.push(f.deposit);
      } else if (v.deposit % 100 !== 0) {
        setError('deposit', '보증금은 100원 단위로 입력해 주세요.'); errors.push(f.deposit);
      }
      return errors;
    }

    // 실시간 반영
    form.addEventListener('input', function (e) {
      clearError(e.target);
      updateCalc();
      updatePreview();
    });

    // 인원 스테퍼
    $$('[data-step]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var cur = parseInt(f.count.value, 10) || LIMITS.countMin;
        var next = Math.min(LIMITS.countMax, Math.max(LIMITS.countMin, cur + parseInt(btn.dataset.step, 10)));
        f.count.value = next;
        clearError(f.count);
        updateCalc();
      });
    });

    // 보증금 빠른 선택
    $$('.chip[data-deposit]').forEach(function (chip) {
      chip.addEventListener('click', function () {
        f.deposit.value = chip.dataset.deposit;
        clearError(f.deposit);
        updateCalc();
        updatePreview();
      });
    });

    var currentUrl = '';

    function doCopy(successMsg) {
      return copyText(currentUrl).then(function () {
        showToast(successMsg, { icon: '🔗' });
      }).catch(function () {
        var input = $('#link-url'); input.focus(); input.select();
        showToast('자동 복사에 실패했어요. 링크를 길게 눌러 직접 복사해 주세요.', { error: true });
      });
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var errors = validate();
      if (errors.length) {
        errors[0].focus();
        showToast('입력하지 않았거나 잘못된 항목이 ' + errors.length + '개 있어요. 빨간 칸을 확인해 주세요.', { error: true });
        return;
      }
      var v = readNums();
      var meeting = sanitizeMeeting({
        id: randomId(), name: f.name.value.trim(), host: f.host.value.trim(), date: f.date.value,
        time: f.time.value, place: f.place.value.trim(), count: v.count, deposit: v.deposit
      });
      storageSet(STORE_MEETING, meeting);
      currentUrl = pageUrl('join.html', meeting);

      $('#link-url').value = currentUrl;
      $('#open-join').href = 'join.html' + meetingQuery(meeting);
      $('#open-checkin').href = 'checkin.html' + meetingQuery(meeting);
      wireKeepQuery(meeting);

      var result = $('#link-result');
      result.classList.add('is-visible');
      $('#create-btn').textContent = '링크 새로 생성하기';
      result.scrollIntoView({ behavior: 'smooth', block: 'center' });

      doCopy('링크가 복사됐어요! 단톡방에 붙여넣어 공유하세요');
    });

    $('#copy-again').addEventListener('click', function () { doCopy('링크를 다시 복사했어요'); });
    $('#link-url').addEventListener('focus', function () { this.select(); });

    updateCalc();
    updatePreview();
  }

  /* ==========================================================
     C. 참여자 결제 페이지
     ========================================================== */
  function initJoin() {
    var m = getMeeting();
    wireKeepQuery(m);
    if (m.demo) $('#demo-notice').hidden = false;

    var refund = refundPerNoShow(m.count, m.deposit);
    var when = formatWhen(m.date, m.time);
    var paid = Math.max(0, m.count - 1);

    document.title = m.name + ' 보증금 결제 — 노쇼제로';
    $('#host-invite').textContent = m.host + '님이 약속에 초대했어요';
    $('#meet-name').textContent = m.name;
    $('#meet-when').textContent = when;
    $('#meet-place').textContent = m.place;
    $('#meet-host').textContent = m.host;
    $('#meet-count').textContent = m.count + '명';
    $('#deposit-amount').textContent = m.deposit.toLocaleString('ko-KR');
    $('#cl-deposit').textContent = won(m.deposit);
    $('#max-refund').textContent = '+' + won(m.deposit + refund);

    function setPaid(n) {
      $('#paid-status').textContent = n + ' / ' + m.count + '명 납부';
      $('#paid-bar').style.width = Math.round(n / m.count * 100) + '%';
    }
    setPaid(paid);

    var payLabelText = '카카오페이로 ' + won(m.deposit) + ' 결제하기';
    $('#pay-label').textContent = payLabelText;

    // 완료 화면
    $('#done-deposit').textContent = won(m.deposit);
    $('#rm-title').textContent = '내일 ' + m.name + '이(가) 있어요!';
    $('#rm-body').innerHTML = esc(when) + ' · ' + esc(m.place) + '<br>보증금 <strong>' + won(m.deposit) + '</strong>이 걸려 있어요 🏃';
    $('#my-paid').textContent = won(m.deposit);
    $('#my-refund').textContent = '+' + won(m.deposit);
    $('#my-max').textContent = '+' + won(m.deposit + refund);

    var payBtn = $('#pay-btn');
    payBtn.addEventListener('click', function () {
      if (payBtn.disabled) return;
      payBtn.disabled = true;
      payBtn.setAttribute('aria-busy', 'true');
      payBtn.innerHTML = '<span class="spinner" aria-hidden="true"></span><span>카카오페이 결제 진행 중…</span>';
      setTimeout(function () {
        setPaid(paid + 1);
        $('#state-pay').classList.remove('is-active');
        $('#state-done').classList.add('is-active');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        showToast(won(m.deposit) + ' 결제가 완료됐어요', { icon: '💸' });
      }, 1200);
    });

    $('#share-btn').addEventListener('click', function () {
      var url = m.demo ? location.href.split('?')[0] : pageUrl('join.html', m);
      copyText(url).then(function () {
        showToast('결제 링크가 복사됐어요', { icon: '🔗' });
      }).catch(function () {
        showToast('자동 복사에 실패했어요. 주소창의 링크를 직접 복사해 주세요.', { error: true });
      });
    });
  }

  /* ==========================================================
     D. QR 체크인 페이지
     ========================================================== */

  /** 문자열로부터 결정적인 QR 모양의 패턴을 canvas에 그립니다 (시연용 더미 QR). */
  function drawQR(canvas, seedText) {
    var ctx = canvas.getContext('2d');
    var N = 29; var size = canvas.width; var cell = size / N;
    var seed = 0;
    for (var i = 0; i < seedText.length; i++) seed = (seed * 31 + seedText.charCodeAt(i)) >>> 0;
    var rand = function () { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#111827';

    var inFinder = function (x, y) {
      return (x < 8 && y < 8) || (x > N - 9 && y < 8) || (x < 8 && y > N - 9);
    };
    var inCenter = function (x, y) { return x >= 11 && x <= 17 && y >= 11 && y <= 17; };

    for (var y = 0; y < N; y++) {
      for (var x = 0; x < N; x++) {
        if (inFinder(x, y) || inCenter(x, y)) continue;
        var timing = (x === 6 || y === 6) ? (x + y) % 2 === 0 : rand() < 0.48;
        if (timing) ctx.fillRect(x * cell, y * cell, cell + .5, cell + .5);
      }
    }
    function finder(fx, fy) {
      ctx.fillStyle = '#111827'; ctx.fillRect(fx * cell, fy * cell, 7 * cell, 7 * cell);
      ctx.fillStyle = '#fff'; ctx.fillRect((fx + 1) * cell, (fy + 1) * cell, 5 * cell, 5 * cell);
      ctx.fillStyle = '#5B5FFF'; ctx.fillRect((fx + 2) * cell, (fy + 2) * cell, 3 * cell, 3 * cell);
    }
    finder(0, 0); finder(N - 7, 0); finder(0, N - 7);

    // 중앙 로고
    var c = 11.5 * cell; var w = 6 * cell; var r = cell * 1.2;
    ctx.fillStyle = '#5B5FFF';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(c, c, w, w, r); else ctx.rect(c, c, w, w);
    ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = cell * .7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(c + w / 2, c + w / 2, w * .27, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(c + w * .3, c + w * .7); ctx.lineTo(c + w * .7, c + w * .3); ctx.stroke();
  }

  function initCheckin() {
    var m = getMeeting();
    wireKeepQuery(m);
    if (m.demo) $('#demo-notice').hidden = false;

    var key = STORE_CHECKIN + m.id;
    var when = formatWhen(m.date, m.time);

    $('#qr-title').textContent = m.name;
    $('#qr-meta').textContent = when + ' · ' + m.place;
    $('#qr-deposit').textContent = won(m.deposit);
    $('#qr-code').textContent = 'NSZ-' + m.id.toUpperCase();
    $('#modal-sub').textContent = m.name + ' · ' + when;
    drawQR($('#qr-canvas'), m.id + m.name);

    // 참여자 구성
    var others = SAMPLE_NAMES.filter(function (n) { return n !== m.host; });
    var baseMin = (function () {
      var p = (m.time || '10:00').split(':');
      return parseInt(p[0], 10) * 60 + parseInt(p[1], 10);
    })();
    var minToTime = function (min) { min = ((min % 1440) + 1440) % 1440; return pad(Math.floor(min / 60)) + ':' + pad(min % 60); };

    var state = storageGet(key);
    if (!state || !Array.isArray(state.people) || state.people.length !== m.count) {
      var noShowIdx = m.count >= 4 ? 3 : -1;
      var people = [];
      for (var i = 0; i < m.count; i++) {
        people.push({
          name: i === 0 ? m.host : (others[i - 1] || '참여자 ' + (i + 1)),
          host: i === 0,
          in: i !== noShowIdx,
          time: i !== noShowIdx ? minToTime(baseMin - 3 + i * 3) : ''
        });
      }
      state = { people: people, settled: false };
    }
    var save = function () { storageSet(key, state); };

    var list = $('#attend-list');
    var settleBtn = $('#settle-btn');

    function render() {
      var inCnt = state.people.filter(function (p) { return p.in; }).length;
      var outCnt = state.people.length - inCnt;
      $('#st-in').textContent = inCnt;
      $('#st-out').textContent = outCnt;
      $('#st-pool').innerHTML = (outCnt * m.deposit).toLocaleString('ko-KR') + '<small>원</small>';
      $('#prog-text').textContent = inCnt + ' / ' + state.people.length + '명';
      $('#prog-bar').style.width = Math.round(inCnt / state.people.length * 100) + '%';

      list.innerHTML = state.people.map(function (p, idx) {
        var role = '';
        var status = p.in
          ? '<span class="badge badge-green">참석</span><span class="attend-time">' + esc(p.time) + ' 체크인</span>'
          : '<span class="badge badge-red">노쇼</span><span class="attend-time">' + (state.settled ? '노쇼 확정' : '미체크인') + '</span>';
        var label = p.name + ' ' + (p.in ? '참석' : '노쇼') + (state.settled ? '' : ', 탭하여 상태 변경');
        return '<li><button type="button" class="attend-item' + (p.in ? '' : ' is-noshow') + '" data-idx="' + idx + '"' +
          (state.settled ? ' disabled' : '') + ' aria-label="' + esc(label) + '">' +
          '<span class="avatar ' + (p.in ? 'avatar-green' : 'avatar-red') + '">' + esc(shortName(p.name)) + '</span>' +
          '<span class="attend-info"><span class="attend-name">' + esc(p.name) + (p.host ? ' (주최자)' : '') + '</span><br>' +
          '<span class="attend-role">' + role + (p.in ? '체크인 완료 · ' + won(m.deposit) + ' 환급' : (state.settled ? '보증금 ' + won(m.deposit) + ' 분배됨' : '노쇼 처리 예정')) + '</span></span>' +
          '<span class="attend-status">' + status + '</span>' +
          '</button></li>';
      }).join('');

      settleBtn.textContent = state.settled ? '정산 완료 · 결과 다시 보기' : '모임 종료 · 자동 정산하기';
      settleBtn.classList.toggle('btn-green', state.settled);
      settleBtn.classList.toggle('btn-primary', !state.settled);
    }

    list.addEventListener('click', function (e) {
      var btn = e.target.closest('.attend-item');
      if (!btn || state.settled) return;
      var p = state.people[parseInt(btn.dataset.idx, 10)];
      p.in = !p.in;
      if (p.in) {
        var now = new Date(); p.time = pad(now.getHours()) + ':' + pad(now.getMinutes());
        showToast(p.name + '님 체크인 완료 · ' + won(m.deposit) + ' 환급', { icon: '📲' });
      } else {
        p.time = '';
        showToast(p.name + '님을 미체크인(노쇼)으로 변경했어요', { icon: '↩️' });
      }
      save(); render();
      var again = list.querySelector('[data-idx="' + btn.dataset.idx + '"]');
      if (again) again.focus();
    });

    /* ----- 정산 계산 ----- */
    function computeSettlement() {
      var attendees = state.people.filter(function (p) { return p.in; })
        .slice().sort(function (a, b) { return a.time < b.time ? -1 : a.time > b.time ? 1 : 0; });
      var noShows = state.people.filter(function (p) { return !p.in; });
      var pool = noShows.length * m.deposit;
      var share = attendees.length ? Math.floor(pool / attendees.length) : 0;
      var remainder = attendees.length ? pool - share * attendees.length : 0;
      var rows = attendees.map(function (p, i) {
        var extra = share + (i < remainder ? 1 : 0);
        return { p: p, extra: extra, total: m.deposit + extra };
      });
      return { attendees: attendees, noShows: noShows, pool: pool, share: share, remainder: remainder, rows: rows };
    }

    /* ----- 모달 ----- */
    var modal = $('#settle-modal');
    var panel = $('.modal-panel', modal);
    var lastFocus = null;

    function openModal() {
      lastFocus = document.activeElement;
      buildModal();
      modal.classList.add('is-open');
      modal.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';
      setTimeout(function () { panel.focus(); }, 50);
    }
    function closeModal() {
      modal.classList.remove('is-open');
      modal.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
      if (lastFocus) lastFocus.focus();
    }

    function buildModal() {
      var s = computeSettlement();
      var body = $('#modal-body'); var actions = $('#modal-actions');
      $('#modal-title').textContent = state.settled ? '정산 완료 ✅' : '정산 결과 미리보기';

      // 빈 상태: 참석자가 없음
      if (!s.attendees.length) {
        body.innerHTML =
          '<div class="empty-state"><div class="empty-icon">🫥</div>' +
          '<h3>체크인한 참석자가 없어요</h3>' +
          '<p>참석자가 1명 이상 있어야 노쇼 보증금을 분배할 수 있어요.<br>참여자 목록에서 체크인 상태를 확인해 주세요.</p></div>';
        actions.innerHTML = '<button type="button" class="btn btn-primary btn-block" data-close>참여자 목록 확인하기</button>';
        return;
      }

      var html = '';
      html += '<div class="settle-summary">' +
        '<div class="settle-box green"><span>참석 ' + s.attendees.length + '명 · 1인 환급</span><strong>+' + won(m.deposit + s.share) + '</strong></div>' +
        '<div class="settle-box red"><span>노쇼 ' + s.noShows.length + '명 · 1인 차감</span><strong>' + (s.noShows.length ? '−' + won(m.deposit) : '0원') + '</strong></div>' +
        '</div>';

      if (s.noShows.length) {
        html += '<div class="settle-formula">노쇼 보증금 <b>' + won(m.deposit) + ' × ' + s.noShows.length + '명 = ' + won(s.pool) + '</b><br>' +
          '÷ 참석자 ' + s.attendees.length + '명 = 1인당 <b>+' + won(s.share) + '</b> 추가 환급' +
          (s.remainder ? '<br><small>나누어떨어지지 않는 ' + won(s.remainder) + '은 먼저 체크인한 ' + s.remainder + '명에게 1원씩 추가 분배돼요.</small>' : '') +
          '</div>';
      } else {
        html += '<div class="settle-formula">🎉 <b>노쇼 0명!</b> 모두 약속을 지켰어요. 참석자 전원에게 보증금 ' + won(m.deposit) + '이 전액 환급돼요.</div>';
      }

      html += '<div class="settle-section-title">참석자 환급 내역</div>';
      html += s.rows.map(function (r) {
        return '<div class="settle-row"><span class="who"><span class="avatar avatar-green">' + esc(shortName(r.p.name)) + '</span>' +
          '<span>' + esc(r.p.name) + (r.p.host ? ' <span class="badge badge-indigo">주최자</span>' : '') + '</span></span>' +
          '<span class="amt plus">+' + won(r.total) + '<small>보증금 ' + won(m.deposit) + (r.extra ? ' + 분배 ' + won(r.extra) : '') + '</small></span></div>';
      }).join('');

      if (s.noShows.length) {
        html += '<div class="settle-section-title">노쇼 보증금 분배 내역</div>';
        html += s.noShows.map(function (p) {
          return '<div class="settle-row"><span class="who"><span class="avatar avatar-red">' + esc(shortName(p.name)) + '</span>' +
            '<span>' + esc(p.name) + '</span></span>' +
            '<span class="amt minus">−' + won(m.deposit) + '<small>참석자 ' + s.attendees.length + '명에게 분배</small></span></div>';
        }).join('');
      }

      var totalRefund = s.rows.reduce(function (a, r) { return a + r.total; }, 0);
      html += '<div class="settle-total"><span>총 예치금 ' + won(m.count * m.deposit) + ' → 총 환급액</span><span class="amt num">' + won(totalRefund) + '</span></div>';
      body.innerHTML = html;

      if (state.settled) {
        actions.innerHTML =
          '<button type="button" class="btn btn-primary btn-block" data-close>확인하기</button>' +
          '<button type="button" class="btn btn-secondary btn-block" data-reset>정산 초기화하기 (시연용)</button>';
      } else {
        actions.innerHTML =
          '<button type="button" class="btn btn-primary btn-block btn-lg" data-confirm>정산 확정하고 환급하기</button>' +
          '<button type="button" class="btn btn-secondary btn-block" data-close>체크인 현황으로 돌아가기</button>';
      }
    }

    modal.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]')) { closeModal(); return; }
      if (e.target.closest('[data-confirm]')) {
        var s = computeSettlement();
        var total = s.rows.reduce(function (a, r) { return a + r.total; }, 0);
        state.settled = true; save(); render();
        closeModal();
        showToast('정산 완료! 참석자 ' + s.attendees.length + '명에게 총 ' + won(total) + '이 환급됐어요', { icon: '🎉' });
        return;
      }
      if (e.target.closest('[data-reset]')) {
        localStorage.removeItem(key);
        state.settled = false;
        save(); render(); closeModal();
        showToast('정산을 초기화했어요. 다시 시연해 보세요', { icon: '↩️' });
      }
    });

    document.addEventListener('keydown', function (e) {
      if (!modal.classList.contains('is-open')) return;
      if (e.key === 'Escape') { closeModal(); return; }
      if (e.key === 'Tab') { // 간단한 포커스 트랩
        var items = $$('button, [href], input, [tabindex]:not([tabindex="-1"])', panel);
        if (!items.length) return;
        var first = items[0]; var last = items[items.length - 1];
        if (e.shiftKey && (document.activeElement === first || document.activeElement === panel)) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });

    settleBtn.addEventListener('click', openModal);
    render();
  }

  /* ---------- 랜딩: 현재 섹션 내비 하이라이트 ---------- */
  function initLanding() {
    var links = $$('.nav-link[href^="#"]');
    if (!('IntersectionObserver' in window) || !links.length) return;
    var map = {};
    links.forEach(function (a) { map[a.getAttribute('href').slice(1)] = a; });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          links.forEach(function (a) { a.removeAttribute('aria-current'); });
          var a = map[en.target.id]; if (a) a.setAttribute('aria-current', 'page');
        }
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    Object.keys(map).forEach(function (id) { var s = document.getElementById(id); if (s) io.observe(s); });
  }

  /* ---------- 부트스트랩 ---------- */
  document.addEventListener('DOMContentLoaded', function () {
    var page = document.body.dataset.page;
    if (page === 'landing') initLanding();
    if (page === 'create') initCreate();
    if (page === 'join') initJoin();
    if (page === 'checkin') initCheckin();
  });
})();
