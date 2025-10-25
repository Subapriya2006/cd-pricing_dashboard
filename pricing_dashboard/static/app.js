// ========== Theme ==========
const themeBtn = document.getElementById('themeBtn');
const body = document.body;
(function initTheme(){
  const saved = localStorage.getItem('theme') || 'dark';
  body.classList.remove('dark','light');
  body.classList.add(saved);
})();
themeBtn.addEventListener('click', ()=>{
  const next = body.classList.contains('dark') ? 'light' : 'dark';
  body.classList.remove('dark','light');
  body.classList.add(next);
  localStorage.setItem('theme', next);
});

// ========== Animated BG ==========
const bg = document.getElementById('bgAnim');
const g = bg.getContext('2d');
function resize(){bg.width=innerWidth;bg.height=innerHeight}
addEventListener('resize', resize);resize();
let t=0;
function loop(){
  t+=0.005;
  const w=bg.width,h=bg.height;
  g.clearRect(0,0,w,h);
  for(let i=0;i<60;i++){
    const x = (Math.sin(t+i)*0.5+0.5)*w;
    const y = (Math.cos(t*1.2+i)*0.5+0.5)*h;
    const r = 40+20*Math.sin(t*2+i);
    const grd = g.createRadialGradient(x,y,0,x,y,r);
    grd.addColorStop(0,'rgba(126,240,199,0.08)');
    grd.addColorStop(1,'rgba(77,166,255,0.02)');
    g.fillStyle = grd;
    g.beginPath(); g.arc(x,y,r,0,Math.PI*2); g.fill();
  }
  requestAnimationFrame(loop);
}
loop();

// ========== UI refs ==========
const urlInput = document.getElementById('urlInput');
const addBtn = document.getElementById('addBtn');
const statusText = document.getElementById('statusText');
const siteBox = document.getElementById('siteBox');
const pName = document.getElementById('pName');
const pType = document.getElementById('pType');
const pActual = document.getElementById('pActual');
const pOffer = document.getElementById('pOffer');
const pMin = document.getElementById('pMin');
const pMax = document.getElementById('pMax');
const toast = document.getElementById('toast');
const ding = document.getElementById('ding');

// Share controls
const chartPicker = document.getElementById('chartPicker');
const btnShareWA = document.getElementById('btnShareWA');
const btnShareTW = document.getElementById('btnShareTW');
const btnDownload = document.getElementById('btnDownload');

// Toast
let toastTO=null;
function notify(msg){
  toast.innerText = msg;
  toast.style.display='block';
  clearTimeout(toastTO);
  toastTO = setTimeout(()=>toast.style.display='none', 3000);
}

// ========== Charts ==========
let barMonths, lineSales, lineRevenue, scatterPU;

function makeCharts(init){
  [barMonths,lineSales,lineRevenue,scatterPU].forEach(c=>c && c.destroy());

  barMonths = new Chart(document.getElementById('barMonths'), {
    type:'bar',
    data:{ labels: init.history.months.map(m=>`M${m}`),
           datasets:[{label:'Units', data:init.history.sold_per_month}] },
    options:{ responsive:true, plugins:{legend:{display:false}}}
  });

  lineSales = new Chart(document.getElementById('lineSales'), {
    type:'line',
    data:{ labels: init.history.times, datasets:[{ label:'Units Sold',
      data: init.history.sales_over_time, fill:true, tension:0.35 }]},
    options:{ responsive:true }
  });

  const rev = init.history.sales_over_time.map((s,i)=> s*(init.history.price_over_time[i]||init.offer_price));
  lineRevenue = new Chart(document.getElementById('lineRevenue'), {
    type:'line',
    data:{ labels: init.history.times, datasets:[{ label:'Revenue (₹)',
      data: rev, fill:true, tension:0.35 }]},
    options:{ responsive:true }
  });

  const pts = init.history.sales_over_time.map((s,i)=>({x:(init.history.price_over_time[i]||init.offer_price), y:s}));
  scatterPU = new Chart(document.getElementById('scatterPriceUnits'), {
    type:'scatter',
    data:{ datasets:[{label:'Points', data:pts}]},
    options:{ responsive:true, scales:{ x:{title:{display:true,text:'Price (₹)'}}, y:{title:{display:true,text:'Units'}}}}
  });
}

function updateCharts(state){
  barMonths.data.datasets[0].data = state.history.sold_per_month;
  barMonths.update('none');

  lineSales.data.labels = state.history.times;
  lineSales.data.datasets[0].data = state.history.sales_over_time;
  lineSales.update('none');

  const rev = state.history.sales_over_time.map((s,i)=> s*(state.history.price_over_time[i]||state.offer_price));
  lineRevenue.data.labels = state.history.times;
  lineRevenue.data.datasets[0].data = rev;
  lineRevenue.update('none');

  const pts = state.history.sales_over_time.map((s,i)=>({x:(state.history.price_over_time[i]||state.offer_price), y:s}));
  scatterPU.data.datasets[0].data = pts;
  scatterPU.update('none');
}

// ========== Tracking logic ==========
let currentId=null;
let lastOffer=null;
let currentMeta = { name:'', site:'', offer:0 };

async function track(url){
  statusText.innerText = "Analyzing link…";
  const res = await fetch('/api/track', {
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body: JSON.stringify({url})
  });
  const data = await res.json();
  if(data.error){ statusText.innerText = data.error; return; }

  currentId = data.id;
  lastOffer = data.offer_price;
  currentMeta = { name:data.name, site:data.site, offer:data.offer_price };

  siteBox.innerText = data.site;
  pName.innerText = data.name;
  pType.innerText = data.type;
  pActual.innerText = `₹${data.price}`;
  pOffer.innerText = `₹${data.offer_price}`;
  pMin.innerText = `₹${data.min_price}`;
  pMax.innerText = `₹${data.max_price}`;
  statusText.innerText = "Live updates started";

  makeCharts(data);
  startPolling();
}

let pollTimer=null;
function startPolling(){
  clearInterval(pollTimer);
  pollTimer = setInterval(async ()=>{
    if(!currentId) return;
    const r = await fetch(`/api/poll/${currentId}`);
    const d = await r.json();
    if(d.error) return;

    if(lastOffer !== null && d.offer_price !== lastOffer){
      const arrow = d.offer_price < lastOffer ? "↓" : "↑";
      notify(`Price ${arrow} ₹${lastOffer} → ₹${d.offer_price}`);
      try{ ding.currentTime=0; ding.play().catch(()=>{});}catch(_){}
    }
    lastOffer = d.offer_price;
    currentMeta.offer = d.offer_price;

    pActual.innerText = `₹${d.price}`;
    pOffer.innerText = `₹${d.offer_price}`;
    pMin.innerText = `₹${d.min_price}`;
    pMax.innerText = `₹${d.max_price}`;

    updateCharts(d);
  }, 3000);
}

document.getElementById('addBtn').addEventListener('click', ()=>{
  const url = urlInput.value.trim();
  if(!url){ notify("Please paste a product URL"); return; }
  track(url);
});
urlInput.addEventListener('keydown', e=>{ if(e.key==='Enter') document.getElementById('addBtn').click(); });

// ========== Social Share / Download ==========
function getCanvasById(id){
  return document.getElementById(id);
}
function getSelectedCanvas(){
  const id = chartPicker.value;
  return getCanvasById(id);
}
function chartDataURL(){
  const c = getSelectedCanvas();
  return c ? c.toDataURL('image/png') : null;
}

// WhatsApp (text only; WA on web can’t attach images via URL)
// We include product, current price, and a short dashboard link message.
btnShareWA.addEventListener('click', ()=>{
  const text = encodeURIComponent(
    `Check this product: ${currentMeta.name || '-'} (${currentMeta.site || '-'})\nCurrent Offer: ₹${currentMeta.offer || '-'}\nShared from my Dynamic Pricing Dashboard.`
  );
  const wa = `https://wa.me/?text=${text}`;
  window.open(wa, '_blank');
});

// Twitter/X share
btnShareTW.addEventListener('click', ()=>{
  const text = encodeURIComponent(
    `Live price for ${currentMeta.name || '-'} (${currentMeta.site || '-'}) — Offer: ₹${currentMeta.offer || '-'}`
  );
  const tw = `https://twitter.com/intent/tweet?text=${text}`;
  window.open(tw, '_blank');
});

// Download selected chart as PNG
btnDownload.addEventListener('click', ()=>{
  const url = chartDataURL();
  if(!url){ notify('No chart to download'); return; }
  const a = document.createElement('a');
  a.href = url;
  a.download = `${chartPicker.options[chartPicker.selectedIndex].text}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
});

// ========== Voice Assistant ==========
const voiceBtn = document.getElementById('voiceBtn');
const voiceHint = document.getElementById('voiceHint');

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognizer = null;

function revealHint(){
  voiceHint.style.display = 'block';
  clearTimeout(voiceHint._to);
  voiceHint._to = setTimeout(()=> voiceHint.style.display='none', 4000);
}

function scrollToCard(id){
  const el = document.getElementById(id);
  if(!el) return;
  el.scrollIntoView({ behavior:'smooth', block:'center' });
  el.classList.add('flash');
  setTimeout(()=> el.classList.remove('flash'), 1000);
}

function handleCommand(text){
  const q = text.toLowerCase().trim();
  if(!q) return;

  // show charts
  if (q.includes('revenue')) { scrollToCard('cardRevenue'); notify('Showing Revenue Over Time'); return; }
  if (q.includes('sales over')) { scrollToCard('cardSales'); notify('Showing Sales Over Time'); return; }
  if (q.includes('products sold') || q.includes('sold per')) { scrollToCard('cardMonths'); notify('Showing Products Sold per Month'); return; }
  if (q.includes('price vs') || q.includes('units')) { scrollToCard('cardScatter'); notify('Showing Price vs Units'); return; }

  // theme
  if (q.includes('switch theme') || q.includes('toggle theme')) {
    themeBtn.click(); notify('Theme toggled'); return;
  }

  // track URL (say: "track https://www.amazon.in/...")
  if (q.startsWith('track ')) {
    const maybeUrl = q.replace('track', '').trim();
    if(maybeUrl.startsWith('http')){
      urlInput.value = maybeUrl;
      document.getElementById('addBtn').click();
      notify('Tracking product from voice command');
      return;
    }
  }

  notify(`Heard: "${text}" (try: "show revenue chart")`);
}

function startVoice(){
  if(!SpeechRecognition){
    notify('Speech recognition not supported in this browser');
    return;
  }
  if(!recognizer){
    recognizer = new SpeechRecognition();
    recognizer.lang = 'en-US';
    recognizer.interimResults = false;
    recognizer.maxAlternatives = 1;

    recognizer.onresult = (e)=>{
      const transcript = e.results[0][0].transcript;
      handleCommand(transcript);
    };
    recognizer.onerror = ()=> notify('Voice error — try again');
    recognizer.onend = ()=> { /* idle */ };
  }
  try{
    recognizer.start();
    notify('Listening…');
    revealHint();
  }catch(e){
    notify('Already listening…');
  }
}

voiceBtn.addEventListener('click', startVoice);

// minor highlight class for scroll targets
const style = document.createElement('style');
style.textContent = `.flash{outline:2px solid var(--accent); transition:outline 0.3s}`;
document.head.appendChild(style);
