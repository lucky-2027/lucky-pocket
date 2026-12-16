/* LUCKY POCKET · 기능 (뽑기, 워리스톤, 편지, 이미지 저장) */
/* 문구·이름·날짜는 messages.js 에서 고치세요 */
if (typeof MESSAGES === "undefined" || typeof CONFIG === "undefined"){
  document.body.innerHTML = `<div style="max-width:360px;margin:80px auto;padding:24px;font-family:sans-serif;text-align:center;color:#1F3328;line-height:1.7">
    <b style="font-size:18px">messages.js를 불러오지 못했어요</b><br><br>
    ① <b>js 폴더</b> 안에 있는지<br>
    ② 파일 이름이 정확히 <b>messages.js</b>인지<br>
    ③ messages.js 안의 따옴표·쉼표가 빠지지 않았는지<br>확인해 주세요.</div>`;
  throw new Error("messages.js not loaded");
}

/* 행운 등급 (w = 가중치) */
const TIERS = [
  { key:"legend",  name:"황금 네잎클로버", icon:"✨", w:1  },
  { key:"daegil",  name:"네잎클로버",     icon:"🍀", w:10 },
  { key:"junggil", name:"세잎클로버",     icon:"☘️", w:32 },
  { key:"sogil",   name:"새싹",           icon:"🌱", w:57 },
];




/* =========================================================
   유틸
   ========================================================= */
const $ = s => document.querySelector(s);
const store = {
  get(k,d){ try{ const v=localStorage.getItem("lp_"+k); return v==null?d:JSON.parse(v); }catch(e){ return d; } },
  set(k,v){ try{ localStorage.setItem("lp_"+k, JSON.stringify(v)); }catch(e){} },
};
const fill = (s, extra={}) => {
  let o = s.replaceAll("{name}",CONFIG.to).replaceAll("{from}",CONFIG.from);
  for (const [k,v] of Object.entries(extra)) o = o.replaceAll("{"+k+"}", v);
  return o;
};
const pad = n => String(n).padStart(2,"0");
const dateKey = (d=new Date()) => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const rand = a => a[Math.floor(Math.random()*a.length)];
/* 바로 직전에 나온 것과 겹치지 않게 고르기 */
const lastShown = {};
function pickNew(key, arr, getText = x => x){
  const prev = lastShown[key];
  const cand = arr.length > 1 ? arr.filter(x => getText(x) !== prev) : arr;
  const pick = rand(cand.length ? cand : arr);
  lastShown[key] = getText(pick);
  return pick;
}
/* 진동: 안드로이드는 vibrate, 아이폰(iOS 18+ Safari)은 숨은 스위치 토글로 햅틱
   ※ 아이폰 햅틱은 '터치하는 그 순간'에만 울려요 (setTimeout 안에서는 무시됨) */
const canVibrate = typeof navigator.vibrate === "function";
const haptic = () => { try{ if (canVibrate) navigator.vibrate(15); else document.getElementById("hapticLabel").click(); }catch(e){} };
const buzz = p => { try{ if (canVibrate) navigator.vibrate(p); }catch(e){} };
function toast(m){ const t=$("#toast"); t.textContent=m; t.classList.add("show"); clearTimeout(t._t); t._t=setTimeout(()=>t.classList.remove("show"),2200); }
const POOL = Object.entries(MESSAGES).flatMap(([tier,arr]) => arr.map((text,i)=>({ id:tier+"-"+i, tier, text })));
const tierOf = k => TIERS.find(t=>t.key===k);
const today = new Date();
$("#date").textContent = dateKey(today);

/* =========================================================
   NFC 태그 감지 : 태그 URL 끝에 ?tap 을 붙여 두세요
   ========================================================= */
const params = new URLSearchParams(location.search);
const fromTag = params.has("tap");
let taps = store.get("taps", 0);
if (fromTag){
  taps += 1; store.set("taps", taps);
  history.replaceState(null, "", location.pathname);
}

/* =========================================================
   특별한 날
   ========================================================= */
const event = (() => {
  const k = dateKey(), md = k.slice(5);
  if (md === CONFIG.birthday) return { label:"🎂 생일 한정 행운", tier:"legend", text:CONFIG.birthdayMsg };
  if (k === CONFIG.seollal)   return { label:"🧧 설날 한정 행운", tier:"legend", text:CONFIG.seollalMsg };
  if (md === "01-01")         return { label:"🌅 새해 첫 행운",   tier:"daegil", text:CONFIG.newYearMsg };
  return null;
})();
if (event){ $("#event").textContent = event.label; $("#event").classList.add("show"); }

/* =========================================================
   메인 카드
   ========================================================= */
/* 카드 테마 (라벨 · 이미지 저장 색) */
const THEMES = {
  luck:   { label:"TODAY'S LUCK",     bg:"#F5F8F0", line:"#DCE5D3", accent:"#3F7656" },
  stage:  { label:"BEFORE THE STAGE", bg:"#F8F2ED", line:"#EADDD2", accent:"#9A6650" },
  tired:  { label:"TAKE A BREATH",    bg:"#F0F4F3", line:"#D9E3E1", accent:"#4C7175" },
  praise: { label:"COMPLIMENT",       bg:"#F7F5EA", line:"#E6E1C8", accent:"#7F7642" },
};
let current = null;   // { badge, text, tier, foot }
function draw(){
  if (event && store.get("eventShown") !== dateKey()){
    store.set("eventShown", dateKey()); return { id:"event", tier:event.tier, text:event.text };
  }
  const total = TIERS.reduce((s,t)=>s+t.w,0);
  let r = Math.random()*total, tier = TIERS[TIERS.length-1];
  for (const t of TIERS){ if ((r -= t.w) < 0){ tier = t; break; } }
  const seen = new Set(store.get("seen", []));
  const all = POOL.filter(p=>p.tier===tier.key), fresh = all.filter(p=>!seen.has(p.id));
  const pick = pickNew("luck", fresh.length ? fresh : all, p => p.text);
  seen.add(pick.id); store.set("seen", [...seen]);
  return pick;
}
function showCard(c){
  current = c;
  const card=$("#luck");
  card.classList.remove("flip"); void card.offsetWidth; card.classList.add("flip");
  $("#clover").classList.remove("spin"); void $("#clover").offsetWidth; $("#clover").classList.add("spin");
  setTimeout(()=>{
    card.dataset.tier = c.tier || ""; card.dataset.theme = c.theme || "luck";
    $("#label").textContent = c.label;
    const m=$("#msg"); m.textContent = fill(c.text); m.classList.toggle("small", c.text.length > 30);
    $("#foot").textContent = c.foot;
  }, 300);
  if (c.tier==="legend") setTimeout(()=>buzz([60,40,60,40,120]), 900);
}
function drawLuck(){
  const p = draw(), t = tierOf(p.tier);
  showCard({ label:"TODAY'S LUCK", theme:"luck", badge:`${t.icon} ${t.name}`, text:p.text, tier:p.tier, foot:"2027년에도 모든 행운은 네 편." });
  $("#drawBtn").textContent = "행운 한 번 더 🍀";
}
$("#drawBtn").onclick = () => { haptic(); drawLuck(); };
document.querySelectorAll("[data-mood]").forEach(b => b.onclick = () => {
  const m = MOODS[b.dataset.mood]; haptic();
  showCard({ label:THEMES[b.dataset.mood].label, theme:b.dataset.mood, badge:m.title, text:pickNew(b.dataset.mood, m.list), tier:"", foot:m.foot });
});
if (fromTag) setTimeout(drawLuck, 700);

/* 이미지로 간직하기 */
function wrapLines(ctx, text, maxW){
  const lines=[]; let line="";
  for (const w of text.split(" ")){ const t = line ? line+" "+w : w;
    if (ctx.measureText(t).width > maxW && line){ lines.push(line); line=w; } else line=t; }
  if (line) lines.push(line); return lines;
}
function rr(x,X,Y,W,H,R){ x.beginPath(); x.roundRect ? x.roundRect(X,Y,W,H,R) : x.rect(X,Y,W,H); }
$("#saveBtn").onclick = async () => {
  haptic();
  if (!current){ toast("먼저 행운을 뽑아 주세요 🍀"); return; }
  try{ await document.fonts.ready; }catch(e){}
  const W=1080,H=1920,c=document.createElement("canvas"); c.width=W; c.height=H; const x=c.getContext("2d");
  x.fillStyle="#F4F5EC"; x.fillRect(0,0,W,H);
  x.textAlign="center"; const F="Pretendard, 'Apple SD Gothic Neo', sans-serif";
  x.fillStyle="#7C8578"; x.font=`700 30px ${F}`; x.fillText("2027",W/2,300);
  x.font="120px serif"; x.fillText("🍀",W/2,470);
  const cx=110,cy=700,cw=860,ch=760;
  x.shadowColor="rgba(43,86,64,.12)"; x.shadowBlur=60; x.shadowOffsetY=20;
  const TH = THEMES[current.theme||"luck"]; x.fillStyle=TH.bg; rr(x,cx,cy,cw,ch,56); x.fill(); x.shadowColor="transparent";
  x.lineWidth = current.tier==="legend" ? 8 : 3; x.strokeStyle = current.tier==="legend" ? "#D9B54F" : TH.line; rr(x,cx,cy,cw,ch,56); x.stroke();
  x.textAlign="left"; x.fillStyle=TH.accent; x.font=`700 26px ${F}`; x.fillText(current.label,cx+60,cy+90); x.fillStyle="#7C8578";
  x.textAlign="right"; x.fillText(dateKey(),cx+cw-60,cy+90); x.textAlign="center";
  x.fillStyle="#1F3328"; x.font=`700 58px ${F}`;
  const lines = wrapLines(x, fill(current.text), 680), lh=88; let y = cy+400-(lines.length-1)*lh/2;
  for (const l of lines){ x.fillText(l,W/2,y); y+=lh; }
  x.fillStyle=TH.accent; x.font=`500 30px ${F}`; x.fillText(current.foot,W/2,cy+ch-70);
  x.fillStyle="#7C8578"; x.font=`500 30px ${F}`; x.fillText(`${CONFIG.to}의 행운`,W/2,1600);
  c.toBlob(async blob => {
    const file = new File([blob],"my-luck-2027.png",{type:"image/png"});
    if (navigator.canShare && navigator.canShare({files:[file]})){
      try{ await navigator.share({files:[file], title:"LUCKY POCKET"}); return; }catch(e){ if (e.name==="AbortError") return; }
    }
    const a=document.createElement("a"); a.href=URL.createObjectURL(blob); a.download=file.name; a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),3000); toast("이미지를 저장했어요");
  },"image/png");
};

/* =========================================================
   편지
   ========================================================= */
(function(){
  // 손글씨 이미지가 있으면 이미지로, 없으면 글자로 보여줘요
  if (CONFIG.letterImage){
    const img = new Image();
    img.className = "letter-img"; img.src = CONFIG.letterImage; img.alt = fill(CONFIG.letter);
    img.decoding = "async";
    img.onerror = () => { $("#letterBody").innerHTML = "<p></p>"; $("#letterBody p").textContent = fill(CONFIG.letter); };
    $("#letterBody").appendChild(img);
  } else {
    $("#letterBody").innerHTML = "<p></p>";
    $("#letterBody p").textContent = fill(CONFIG.letter);
  }
  $("#letterRow").onclick = () => { const el=$("#letter"); el.classList.toggle("open"); haptic();
  };
})();

/* =========================================================
   워리스톤 (문지를수록 표정이 풀려요)
   ========================================================= */
(function(){
  const el=$("#stone"), meter=$("#stoneMeter"), msg=$("#stoneMsg"), wrap=el.parentElement;
  let rub=0, last=null, done=false, justDone=false; const TARGET=2400;
  const setFace = f => { if (el.dataset.face!==f) el.dataset.face=f; };
  function hearts(n){
    for (let i=0;i<n;i++){
      const h=document.createElement("span"); h.className="heart"; h.textContent=rand(["💚","🍀","✨","💛"]);
      h.style.left=(wrap.clientWidth/2 - 70 + Math.random()*140)+"px"; h.style.top=(el.offsetTop+20+Math.random()*40)+"px";
      h.style.animationDelay=(i*.08)+"s"; wrap.appendChild(h); setTimeout(()=>h.remove(),1800);
    }
  }
  el.addEventListener("pointerdown", e=>{
    e.preventDefault();
    if (done){ rub=0; done=false; el.classList.remove("done"); el.style.setProperty("--w",0); meter.style.width="0%"; setFace("worry"); msg.classList.remove("said"); msg.textContent="또 걱정이 생겼구나. 다시 문질러 줘."; }
    last={x:e.clientX,y:e.clientY}; el.setPointerCapture(e.pointerId); el.classList.add("rub");
  });
  el.addEventListener("pointermove", e=>{
    if(!last||done) return;
    rub += Math.hypot(e.clientX-last.x, e.clientY-last.y); last={x:e.clientX,y:e.clientY};
    const w=Math.min(1,rub/TARGET); el.style.setProperty("--w",w.toFixed(3)); meter.style.width=(w*100)+"%";
    if (w>=1){
      done=true; justDone=true; last=null; el.classList.remove("rub"); el.classList.add("done");
      setFace("done"); msg.textContent=fill(pickNew("stone", STONE_DONE)); msg.classList.remove("said"); void msg.offsetWidth; msg.classList.add("said"); hearts(7); buzz([30,60,30]);
    } else if (w<.3){ setFace("worry"); msg.textContent="천천히, 걱정을 하나씩 떠올리면서…"; }
    else if (w<.7){ setFace("calm");  msg.textContent="돌멩이 표정이 조금 풀렸어요."; }
    else          { setFace("happy"); msg.textContent="기분 좋아하고 있어요. 조금만 더!"; }
  });
  const up=()=>{ last=null; el.classList.remove("rub"); if (justDone){ justDone=false; haptic(); } };
  el.addEventListener("pointerup",up); el.addEventListener("pointercancel",up);
  $("#stoneRow").onclick = () => { $("#stoneFold").classList.toggle("open"); haptic(); };
})();

/* =========================================================
   태그 횟수 + 100번째 태그
   ========================================================= */
$("#tapCount").textContent = taps ? `지금까지 ${taps}번 태그했어요` : "";
if (fromTag && taps === CONFIG.milestone){
  setTimeout(()=>{ showCard({ label:"SECRET", theme:"luck", badge:`🎉 ${taps}번째 태그`, text:CONFIG.milestoneMsg.replaceAll("{n}",taps), tier:"legend", foot:"앞으로도 계속 따라갈게." }); }, 2600);
}
