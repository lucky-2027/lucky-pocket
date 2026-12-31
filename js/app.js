/* =========================================================
   LUCKY POCKET · 기능 (jQuery)
   - 문구 · 이름 · 날짜는 js/messages.js 에서 고치세요
   - 순서: 설정 → 유틸 → NFC 태그 → 특별한 날 → 행운 카드
          → 이미지 저장 → 편지 → 워리스톤 → 태그 횟수
   ========================================================= */

$(function () {

  /* ---------------------------------------------------------
     0. messages.js 를 불러왔는지 확인
     --------------------------------------------------------- */
  if (typeof MESSAGES === "undefined" || typeof CONFIG === "undefined") {
    $("body").html(`
      <div style="max-width:360px;margin:80px auto;padding:24px;font-family:sans-serif;text-align:center;color:#1F3328;line-height:1.7">
        <b style="font-size:18px">messages.js를 불러오지 못했어요</b><br><br>
        ① <b>js 폴더</b> 안에 있는지<br>
        ② 파일 이름이 정확히 <b>messages.js</b>인지<br>
        ③ messages.js 안의 따옴표·쉼표가 빠지지 않았는지<br>
        확인해 주세요.
      </div>`);
    return;
  }


  /* ---------------------------------------------------------
     1. 설정값
     --------------------------------------------------------- */

  // 행운 등급 (w = 뽑힐 가중치, 합계 100 → 퍼센트와 같음)
  const TIERS = [
    { key: "legend",  name: "황금 네잎클로버", w: 1  },
    { key: "daegil",  name: "네잎클로버",     w: 10 },
    { key: "junggil", name: "세잎클로버",     w: 32 },
    { key: "sogil",   name: "새싹",           w: 57 },
  ];

  // 카드 테마 (위쪽 라벨 · 이미지 저장할 때 쓰는 색)
  const THEMES = {
    luck:   { label: "TODAY'S LUCK",     bg: "#F5F8F0", line: "#DCE5D3", accent: "#3F7656" },
    sleep:  { label: "SWEET DREAMS",     bg: "#EFF0F7", line: "#D9DCEB", accent: "#56608F" },
    tired:  { label: "TAKE A BREATH",    bg: "#F0F4F3", line: "#D9E3E1", accent: "#4C7175" },
    praise: { label: "COMPLIMENT",       bg: "#F7F5EA", line: "#E6E1C8", accent: "#7F7642" },
    jujeop: { label: "JUJEOP",           bg: "#F7F0F1", line: "#E8D7DB", accent: "#93596A" },
    night:  { label: "DAY CLEAR",        bg: "#E9EBF4", line: "#CDD2E6", accent: "#34395A" },
    special:{ label: "SPECIAL DAY",      bg: "#FBF6E4", line: "#E9D9A6", accent: "#9C7A1E" },
  };

  const LUCK_FOOT  = "오늘 운 다 너 거임";
  const STONE_GOAL = 2400;   // 워리스톤을 다 문지르기까지 필요한 거리(px)


  /* ---------------------------------------------------------
     1-1. 테스트용 주소 옵션 (만드는 사람 확인용, 받는 사람은 쓸 일 없어요)
       ?date=2027-02-13   그 날짜인 것처럼 동작 (생일·설날·1월 1일 테스트)
       ?reset             이 폰에 저장된 기록(본 문장 등) 초기화
       ?night             낮에도 밤 모드(하루 마무리 한마디)로 보기 · ?day 는 반대
       여러 개 같이 쓰기: ?date=2027-02-13&reset
     --------------------------------------------------------- */
  const params = new URLSearchParams(location.search);
  const testDate = /^\d{4}-\d{2}-\d{2}$/.test(params.get("date") || "") ? params.get("date") : null;

  // 밤 모드: 밤 10시 ~ 새벽 3시에는 '오늘의 행운' 대신 '하루 마무리 한마디'
  const NIGHT_FROM = 22, NIGHT_TO = 3;
  const isNight = (() => {
    if (typeof NIGHT === "undefined" || params.has("day")) return false;
    if (params.has("night")) return true;
    const h = new Date().getHours();
    return h >= NIGHT_FROM || h < NIGHT_TO;
  })();

  // 오늘 날짜 (테스트 날짜가 있으면 그 날짜)
  function now() {
    return testDate ? new Date(testDate + "T09:00:00") : new Date();
  }


  /* ---------------------------------------------------------
     2. 유틸
     --------------------------------------------------------- */

  // 폰에 기록 저장 (localStorage, 실패해도 페이지는 그대로 동작)
  const store = {
    get(key, fallback) {
      try {
        const value = localStorage.getItem("lp_" + key);
        return value == null ? fallback : JSON.parse(value);
      } catch (e) {
        return fallback;
      }
    },
    set(key, value) {
      try { localStorage.setItem("lp_" + key, JSON.stringify(value)); } catch (e) {}
    },
  };

  // {name}, {from} 같은 자리를 실제 이름으로 바꿔요
  function fill(text, extra = {}) {
    let out = text
      .replaceAll("{name}", CONFIG.to)
      .replaceAll("{from}", CONFIG.from);
    $.each(extra, (key, value) => { out = out.replaceAll("{" + key + "}", value); });
    return out;
  }

  // 오늘 날짜를 2026-12-16 형태로
  function dateKey(d = now()) {
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  // 친구 부르듯 이름 뒤에 '이' 붙이기 (받침 있을 때만)
  // 예) 예빈 → 예빈이, 지수 → 지수
  function callName(name) {
    const code = name.charCodeAt(name.length - 1) - 0xAC00;
    const hasBatchim = code >= 0 && code <= 11171 && code % 28 !== 0;
    return hasBatchim ? name + "이" : name;
  }

  function rand(list) {
    return list[Math.floor(Math.random() * list.length)];
  }

  // 바로 직전에 나온 문장은 다시 안 나오게 고르기
  const lastShown = {};
  function pickNew(key, list, getText = (x) => x) {
    const prev = lastShown[key];
    const candidates = list.length > 1 ? list.filter((x) => getText(x) !== prev) : list;
    const pick = rand(candidates.length ? candidates : list);
    lastShown[key] = getText(pick);
    return pick;
  }

  // 아이폰·아이패드인지 구분 (최신 아이패드는 Mac처럼 보여서 터치 여부로 함께 확인)
  const isIOS =
    /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  // 진동: 안드로이드는 vibrate, 아이폰(iOS 18+ Safari)은 숨은 스위치로 햅틱
  // ※ 아이폰 햅틱은 '터치하는 그 순간'에만 울려요 (setTimeout 안에서는 무시됨)
  const canVibrate = typeof navigator.vibrate === "function";

  function haptic() {
    try {
      if (canVibrate) navigator.vibrate(15);
      else $("#hapticLabel")[0].click();
    } catch (e) {}
  }

  function buzz(pattern) {
    try { if (canVibrate) navigator.vibrate(pattern); } catch (e) {}
  }

  // 화면 아래 짧은 알림
  let toastTimer = null;
  function toast(message) {
    const $toast = $("#toast").text(message).addClass("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $toast.removeClass("show"), 2200);
  }

  // 같은 애니메이션을 다시 재생하고 싶을 때 (클래스 뺐다가 다시 넣기)
  function replay($el, className) {
    $el.removeClass(className);
    void $el[0].offsetWidth;
    $el.addClass(className);
  }

  // 모든 행운 문장을 한 줄로 펼친 목록  예) { id:"sogil-3", tier:"sogil", text:"..." }
  const POOL = [];
  $.each(MESSAGES, (tier, list) => {
    $.each(list, (i, text) => POOL.push({ id: `${tier}-${i}`, tier, text }));
  });

  $("#date").text(dateKey());


  /* ---------------------------------------------------------
     3. NFC 태그 감지 (태그 URL 끝에 ?tap 을 붙여 두세요)
     --------------------------------------------------------- */
  // 테스트: 기록 초기화
  if (params.has("reset")) {
    try {
      Object.keys(localStorage)
        .filter((key) => key.startsWith("lp_"))
        .forEach((key) => localStorage.removeItem(key));
    } catch (e) {}
  }

  // 키링을 대서 들어왔는지 (들어오면 행운 카드를 자동으로 뽑아요)
  const fromTag = params.has("tap");

  // 한 번만 처리할 옵션(tap · reset)은 주소에서 지워요
  // → 새로고침해도 다시 자동으로 뽑히지 않게. 테스트 날짜(date)는 남겨둬요
  if (fromTag || params.has("reset")) {
    const keep = testDate ? "?date=" + testDate : "";
    history.replaceState(null, "", location.pathname + keep);
  }

  // 테스트 날짜로 보는 중이면 알려주기
  if (testDate) {
    setTimeout(() => toast(`🧪 테스트 날짜: ${testDate}`), 400);
  }


  /* ---------------------------------------------------------
     4. 특별한 날 (생일 · 설날 · 1월 1일)
        그날은 클로버 아래 배지가 빛나고, 누르면 그날 메시지가 카드에 나와요
        (오늘의 행운 뽑기 등 다른 버튼은 평소와 똑같이 동작)
     --------------------------------------------------------- */
  const specialDay = (() => {
    const today = dateKey();
    const monthDay = today.slice(5);

    if (monthDay === CONFIG.birthday) {
      return { badge: "생일 축하해", label: `HAPPY ${CONFIG.toEn || "BIRTH"} DAY`, text: CONFIG.birthdayMsg, foot: "오늘은 온전히 너의 날." };
    }
    if (today === CONFIG.seollal) {
      return { badge: "설날 덕담 도착", label: "HAPPY NEW YEAR", text: CONFIG.seollalMsg, foot: "올해도 잘 부탁해." };
    }
    if (monthDay === "01-01") {
      return { badge: "새해 첫 인사", label: "HAPPY NEW YEAR", text: CONFIG.newYearMsg, foot: "2027년의 첫날." };
    }
    return null;
  })();


  /* ---------------------------------------------------------
     5. 행운 카드
     --------------------------------------------------------- */
  let current = null;   // 지금 카드에 떠 있는 내용 (이미지 저장에 사용)

  // 행운 한 장 뽑기
  function draw() {
    // 1) 확률로 등급 고르기
    let roll = Math.random() * TIERS.reduce((sum, t) => sum + t.w, 0);
    let tier = TIERS[TIERS.length - 1];
    $.each(TIERS, (i, t) => {
      roll -= t.w;
      if (roll < 0) { tier = t; return false; }
    });

    // 2) 그 등급에서 아직 안 본 문장 우선으로 고르기
    const seen = new Set(store.get("seen", []));
    const all = POOL.filter((p) => p.tier === tier.key);
    const fresh = all.filter((p) => !seen.has(p.id));
    const pick = pickNew("luck", fresh.length ? fresh : all, (p) => p.text);

    seen.add(pick.id);
    store.set("seen", [...seen]);
    return pick;
  }

  // 카드 내용 바꾸기 (뒤집히는 애니메이션 포함)
  function showCard(card) {
    current = card;
    const $card = $("#luck");

    $card.addClass("has-card");   // 저장 아이콘 보이기
    replay($card, "flip");
    replay($("#clover"), "spin");

    // 카드가 반쯤 뒤집혔을 때 내용 교체
    setTimeout(() => {
      $card.attr({ "data-tier": card.tier || "", "data-theme": card.theme || "luck" });
      $("#label").text(card.label);
      $("#msg").text(fill(card.text)).toggleClass("small", card.text.length > 30);
      $("#foot").text(card.foot);
    }, 300);

    if (card.tier === "legend") {
      setTimeout(() => buzz([60, 40, 60, 40, 120]), 900);
    }
  }

  function drawNight() {
    showCard({
      label: THEMES.night.label,
      theme: "night",
      tier:  "",
      text:  pickNew("night", NIGHT.list),
      foot:  NIGHT.foot,
    });
    $("#drawBtn").text("한마디 더 🌙");
  }

  function drawLuck() {
    if (isNight) return drawNight();
    const pick = draw();
    showCard({
      label: THEMES.luck.label,
      theme: "luck",
      tier:  pick.tier,
      text:  pick.text,
      foot:  LUCK_FOOT,
    });
    $("#drawBtn").text("행운 한 번 더 🍀");
  }

  // 밤에는 버튼 이름·색도 밤 모드로
  if (isNight) {
    $("#drawBtn").text("오늘 하루 마무리 🌙").addClass("night");
    $("#luck").attr("data-theme", "night");
    $("#label").text(THEMES.night.label);
    $("#msg").html("오늘 하루는 어땠어?");
    $("#foot").text(NIGHT.foot);
  }

  // 오늘의 행운 뽑기 버튼 (밤에는 하루 마무리 한마디)
  $("#drawBtn").on("click", () => {
    haptic();
    drawLuck();
  });

  // 오늘의 칭찬 · 조금 지친 날 · 잠이 잘 안 올 때 · 오늘의 주접 버튼
  $("[data-mood]").on("click", function () {
    const mood = $(this).data("mood");
    haptic();
    showCard({
      label: THEMES[mood].label,
      theme: mood,
      tier:  "",
      text:  pickNew(mood, MOODS[mood].list),
      foot:  MOODS[mood].foot,
    });
    // 다른 버튼을 누르면 메인 버튼 이름을 처음대로
    $("#drawBtn").text(isNight ? "오늘 하루 마무리 🌙" : "오늘의 행운 뽑기 🍀");
  });

  // 특별한 날 배지 → 누르면 그날 메시지
  if (specialDay) {
    $("#event")
      .text(specialDay.badge)
      .addClass("show")
      .on("click", function () {
        haptic();
        $(this).addClass("opened");      // 한 번 열면 반짝임은 은은하게
        showCard({
          label: specialDay.label,
          theme: "special",
          tier:  "legend",               // 금빛 테두리
          text:  specialDay.text,
          foot:  specialDay.foot,
        });
      });
  }

  // NFC로 들어왔으면 자동으로 한 장 뽑기
  if (fromTag) setTimeout(drawLuck, 700);


  /* ---------------------------------------------------------
     6. 이미지로 간직하기 (카드를 1080×1920 이미지로)
     ※ 그림 그리기는 canvas 기능이라 jQuery 대신 기본 문법을 써요
     --------------------------------------------------------- */

  // 긴 문장을 폭에 맞게 여러 줄로 나누기
  // 문구 안의 \n 은 그 자리에서 줄바꿈, 나머지는 카드 폭에 맞춰 자동 줄바꿈
  function wrapLines(ctx, text, maxWidth) {
    const lines = [];
    text.split("\n").forEach((paragraph) => {
      let line = "";
      paragraph.split(" ").forEach((word) => {
        const test = line ? line + " " + word : word;
        if (ctx.measureText(test).width > maxWidth && line) {
          lines.push(line);
          line = word;
        } else {
          line = test;
        }
      });
      lines.push(line);
    });
    return lines;
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
  }

  async function saveImage() {
    haptic();
    if (!current) {
      toast("먼저 행운을 뽑아 주세요 🍀");
      return;
    }
    try { await document.fonts.ready; } catch (e) {}

    const W = 1080, H = 1920;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    const FONT = "Pretendard, 'Apple SD Gothic Neo', sans-serif";
    const theme = THEMES[current.theme || "luck"];
    const isLegend = current.tier === "legend";

    // 배경 + 상단
    ctx.fillStyle = "#F4F5EC";
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = "center";
    ctx.fillStyle = "#7C8578";
    ctx.font = `700 30px ${FONT}`;
    ctx.fillText("2027", W / 2, 300);
    ctx.font = "120px serif";
    ctx.fillText("🍀", W / 2, 470);

    // 카드
    const cx = 110, cy = 700, cw = 860, ch = 760;
    ctx.shadowColor = "rgba(43,86,64,.12)";
    ctx.shadowBlur = 60;
    ctx.shadowOffsetY = 20;
    ctx.fillStyle = theme.bg;
    roundRect(ctx, cx, cy, cw, ch, 56);
    ctx.fill();
    ctx.shadowColor = "transparent";

    ctx.lineWidth = isLegend ? 8 : 3;
    ctx.strokeStyle = isLegend ? "#D9B54F" : theme.line;
    roundRect(ctx, cx, cy, cw, ch, 56);
    ctx.stroke();

    // 라벨 + 날짜
    ctx.font = `700 26px ${FONT}`;
    ctx.textAlign = "left";
    ctx.fillStyle = theme.accent;
    ctx.fillText(current.label, cx + 60, cy + 90);
    ctx.textAlign = "right";
    ctx.fillStyle = theme.sub || "#7C8578";
    ctx.fillText(dateKey(), cx + cw - 60, cy + 90);

    // 문장
    ctx.textAlign = "center";
    ctx.fillStyle = theme.text || "#1F3328";
    ctx.font = `700 58px ${FONT}`;
    const lines = wrapLines(ctx, fill(current.text), 680);
    const lineHeight = 88;
    let y = cy + 400 - (lines.length - 1) * lineHeight / 2;
    $.each(lines, (i, text) => {
      ctx.fillText(text, W / 2, y);
      y += lineHeight;
    });

    // 카드 아래 한 줄 + 하단
    ctx.font = `500 30px ${FONT}`;
    ctx.fillStyle = theme.accent;
    ctx.fillText(current.foot, W / 2, cy + ch - 70);
    ctx.fillStyle = "#7C8578";
    ctx.fillText(`${callName(CONFIG.to)}의 행운`, W / 2, 1600);

    // 저장
    //  - 아이폰: 공유 시트 → '이미지 저장'을 눌러야 사진 앱에 들어가요
    //            (아이폰 Safari는 웹에서 사진 앱에 바로 저장하는 걸 막아둬서 이 방법뿐이에요)
    //  - 안드로이드 · PC: 바로 다운로드 (안드로이드는 갤러리 · 다운로드 폴더에서 보여요)
    // ※ 알림은 '저장이 끝난 게 확실할 때'만 띄워요
    canvas.toBlob(async (blob) => {
      if (!blob) return;   // 이미지 만들기 실패 → 알림 없음
      const file = new File([blob], "my-luck-2027.png", { type: "image/png" });

      // 1) 아이폰 → 공유 시트
      //    사용자가 '이미지 저장' 등을 끝까지 눌러야 성공으로 끝나요
      if (isIOS && navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: "LUCKY POCKET" });
          toast("이미지를 간직했어요 🍀");   // 공유 시트에서 저장을 마친 경우만
        } catch (e) {
          // 취소(AbortError)나 실패 → 알림 없음
        }
        return;
      }

      // 2) 안드로이드 · PC (또는 공유 시트가 없는 옛날 아이폰) → 바로 다운로드
      //    브라우저가 성공 여부를 알려주지 않아서 알림은 띄우지 않아요
      //    (다운로드가 되면 휴대폰 · 브라우저 자체 다운로드 알림이 떠요)
      const url = URL.createObjectURL(blob);
      $("<a>", { href: url, download: file.name })[0].click();
      setTimeout(() => URL.revokeObjectURL(url), 3000);
    }, "image/png");
  }

  $("#saveBtn").on("click", saveImage);


  /* ---------------------------------------------------------
     7. 편지 (손글씨 이미지가 있으면 이미지, 없으면 글자)
     --------------------------------------------------------- */
  const $letterBody = $("#letterBody");

  function showLetterText() {
    $letterBody.empty().append($("<p>").text(fill(CONFIG.letter)));
  }

  if (CONFIG.letterImage) {
    // 손편지 종이: 줄 노트 + 마스킹테이프 + 직접 쓴 손글씨 이미지
    const $paper = $("<div>", { class: "letter-paper" });
    $("<p>", { class: "letter-tag", text: "12월 어느날, 쓴 손편지" }).appendTo($letterBody);
    if (CONFIG.letterToImage) {
      $("<img>", { class: "letter-to", src: CONFIG.letterToImage, alt: fill("To. {name}"), decoding: "async" })
        .on("error", function () { $(this).remove(); })
        .appendTo($paper);
    }
    $("<div>", { class: "letter-lines" })
      .append($("<img>", {
        class:    "letter-img",
        src:      CONFIG.letterImage,
        alt:      fill(CONFIG.letter),
        decoding: "async",
      }).on("error", showLetterText))   // 이미지가 안 불러와지면 글자로
      .appendTo($paper);
    $paper.appendTo($letterBody);
  } else {
    showLetterText();
  }

  $("#letterRow").on("click", () => {
    $("#letter").toggleClass("open");
    haptic();
  });


  /* ---------------------------------------------------------
     8. 걱정 문지르기 돌 (문지를수록 표정이 풀려요)
     --------------------------------------------------------- */
  const $stone = $("#stone");
  const $meter = $("#stoneMeter");
  const $stoneMsg = $("#stoneMsg");
  const $stoneWrap = $stone.parent();

  // 문지르는 동안 손가락을 따라다니는 손바닥
  const $hand = $("<span>", { class: "rub-hand", text: "🫳", "aria-hidden": "true" }).appendTo($stoneWrap);
  function moveHand(e) {
    const box = $stoneWrap[0].getBoundingClientRect();
    $hand.css({ left: e.clientX - box.left + "px", top: e.clientY - box.top + "px" });
  }

  let rubbed = 0;          // 지금까지 문지른 거리
  let lastPoint = null;    // 직전 손가락 위치
  let finished = false;    // 다 문질렀는지
  let justFinished = false;

  function setFace(face) {
    if ($stone.attr("data-face") !== face) $stone.attr("data-face", face);
  }

  function setWarmth(ratio) {
    $stone.css("--w", ratio.toFixed(3));
    $meter.css("width", ratio * 100 + "%");
  }

  // 다 문질렀을 때 하트가 퐁퐁
  function popHearts(count) {
    for (let i = 0; i < count; i++) {
      const $heart = $("<span>", { class: "heart", text: rand(["💚", "🍀", "✨", "💛"]) })
        .css({
          left: $stoneWrap.width() / 2 - 70 + Math.random() * 140 + "px",
          top: $stone[0].offsetTop + 20 + Math.random() * 40 + "px",
          animationDelay: i * 0.08 + "s",
        })
        .appendTo($stoneWrap);
      setTimeout(() => $heart.remove(), 1800);
    }
  }

  function resetStone() {
    rubbed = 0;
    finished = false;
    $stone.removeClass("done");
    setWarmth(0);
    setFace("worry");
    $stoneMsg.removeClass("said").text("또 걱정이 생겼구나. 다시 문질러 줘.");
  }

  function finishStone() {
    finished = true;
    justFinished = true;
    lastPoint = null;
    $hand.removeClass("on");
    $stone.removeClass("rub").addClass("done");
    setFace("done");
    $stoneMsg.text(fill(pickNew("stone", STONE_DONE)));
    replay($stoneMsg, "said");   // 말풍선
    popHearts(7);
    buzz([30, 60, 30]);
  }

  $stone.on("pointerdown", function (e) {
    e.preventDefault();
    if (finished) resetStone();
    lastPoint = { x: e.clientX, y: e.clientY };
    this.setPointerCapture(e.pointerId);
    $stone.addClass("rub");
    moveHand(e);
    $hand.addClass("on");
  });

  $stone.on("pointermove", function (e) {
    if (!lastPoint || finished) return;
    moveHand(e);

    rubbed += Math.hypot(e.clientX - lastPoint.x, e.clientY - lastPoint.y);
    lastPoint = { x: e.clientX, y: e.clientY };

    const ratio = Math.min(1, rubbed / STONE_GOAL);
    setWarmth(ratio);

    if (ratio >= 1) {
      finishStone();
    } else if (ratio < 0.3) {
      setFace("worry");
      $stoneMsg.text("천천히, 걱정을 하나씩 떠올리면서…");
    } else if (ratio < 0.7) {
      setFace("calm");
      $stoneMsg.text("찰리브라운 표정이 조금 풀렸어요.");
    } else {
      setFace("happy");
      $stoneMsg.text("찰리브라운이 손을 흔들어요. 조금만 더!");
    }
  });

  $stone.on("pointerup pointercancel", () => {
    lastPoint = null;
    $hand.removeClass("on");
    $stone.removeClass("rub");
    if (justFinished) {          // 아이폰 햅틱은 손 떼는 순간에
      justFinished = false;
      haptic();
    }
  });

  $("#stoneRow").on("click", () => {
    $("#stoneFold").toggleClass("open");
    haptic();
  });



  /* ---------- 추천 플레이리스트 ---------- */
  if (typeof PLAYLIST !== "undefined" && PLAYLIST.length) {
    let pt = 0, ps = 0;
    try {
      const saved = JSON.parse(localStorage.getItem("lp_music") || "null");
      if (saved && PLAYLIST[saved.t] && PLAYLIST[saved.t].songs[saved.s]) { pt = saved.t; ps = saved.s; }
    } catch (e) {}
    const pad = n => String(n).padStart(2, "0");
    const ytSearch = s => "https://www.youtube.com/results?search_query=" + encodeURIComponent(s[0] + " " + s[1]);

    function renderChips() {
      $("#plChips").empty();
      PLAYLIST.forEach((pl, i) => {
        $("<button>", { type: "button", class: "pl-chip" + (i === pt ? " on" : ""), text: pl.theme })
          .on("click", () => { if (i === pt) return; pt = i; ps = 0; swap(); haptic(); })
          .appendTo("#plChips");
      });
    }
    function renderList() {
      const $l = $("#plList").empty();
      PLAYLIST[pt].songs.forEach((s, i) => {
        $("<li>").toggleClass("on", i === ps)
          .append($("<b>").text(pad(i + 1)), $("<div>").text(s[0] + " · ").append($("<em>").text(s[1])), $("<span>").text(i === ps ? "▶ 재생 중" : ""))
          .on("click", () => { if (i === ps) return; ps = i; swap(); haptic(); })
          .appendTo($l);
      });
    }
    const CD_COLORS = {
      blue:   ["#D9E6F2", "#B9CDE3", "#3D5A78", "rgba(60,90,130,.2)"],
      pink:   ["#FBE3EA", "#F2BFCD", "#9A3F5C", "rgba(170,70,100,.2)"],
      green:  ["#E2F1E5", "#B5DABF", "#2F6A47", "rgba(47,106,71,.2)"],
      yellow: ["#FCF1CF", "#F3D98B", "#8A6A10", "rgba(160,120,30,.2)"],
      purple: ["#ECE6F6", "#CDBFE8", "#55497F", "rgba(85,64,122,.2)"],
      peach:  ["#FCE8DA", "#F4C6A8", "#9A5A34", "rgba(150,80,50,.2)"],
    };
    const CD_ORDER = ["blue", "purple", "pink", "green", "yellow", "peach"];
    function cdColor() {
      const c = CD_COLORS[PLAYLIST[pt].color] || CD_COLORS[CD_ORDER[pt % CD_ORDER.length]];
      $("#cdStage").css({ "--cd1": c[0], "--cd2": c[1], "--cdt": c[2], "--cds": c[3] });
    }
    function renderNow() {
      cdColor();
      const s = PLAYLIST[pt].songs[ps];
      $("#cdTitle, #nowT").text(s[0]);
      $("#cdArtist, #nowA").text(s[1]);
      $("#nowNote").text(s[3] || "").toggle(!!s[3]);
      $("#nowVideo").attr("href", s[2] || "#").toggle(!!s[2]);
      $(".now-extra").toggle(!!(s[2] || s[3]));
      $("#nowK").text(PLAYLIST[pt].theme + " · " + pad(ps + 1));
      $("#ytBtn").attr("href", ytSearch(s));
      try { localStorage.setItem("lp_music", JSON.stringify({ t: pt, s: ps })); } catch (e) {}
    }
    function render() { renderChips(); renderList(); renderNow(); }
    function swap() {
      const $st = $("#cdStage").removeClass("spin").addClass("swap");
      setTimeout(() => { render(); $st.removeClass("swap"); }, 300);
    }
    render();

    $("#cdStage").on("click", () => {
      ps = (ps + 1) % PLAYLIST[pt].songs.length;
      swap(); haptic();
    });
    $("#ytBtn").on("click", () => { $("#cdStage").addClass("spin"); });
    $("#musicRow").on("click", () => {
      $("#musicFold").toggleClass("open");
      haptic();
    });
  }

});
