(() => {
'use strict';
const data=window.CscecOracleData;
if(!data)return;
const T={
vi:{title:'Góc chiêm nghiệm mỗi ngày',subtitle:'Một phút tĩnh tâm giữa ngày làm việc',tarot:'Tarot mỗi ngày',lot:'Quan Âm linh xăm',tarotDesc:'Chọn một trong ba lá bài úp để nhận thông điệp hôm nay.',lotDesc:'Tĩnh tâm rồi lắc ống xăm để nhận lời giải cho ngày hôm nay.',pick:'Chọn lá',shake:'Lắc ống xăm',again:'Xem kết quả hôm nay',done:'Đã rút hôm nay',ready:'Chưa rút hôm nay',close:'Đóng',today:'Ngày Việt Nam',upright:'Lá xuôi',reversed:'Lá ngược',meaning:'Luận giải & lời khuyên',poem:'Nguyên văn chữ Hán',lotNo:'Quẻ số',S:'Thuận lợi',M:'Cần kiên nhẫn',C:'Thận trọng',tone:'Hướng luận giải',note:'Chiêm nghiệm theo biểu tượng và truyền thống; không phải dự đoán chắc chắn hay căn cứ quyết định tài chính, sức khỏe.',storage:'Trình duyệt không cho lưu; kết quả chỉ giữ trong phiên này.',sources:'Nguồn tham khảo',art:'Xem hình lá gốc',processing:'Đang mở quẻ…',local:'Mỗi loại một lần/ngày theo tài khoản trên trình duyệt này.'},
zh:{title:'每日静心',subtitle:'工作间隙的一刻静心',tarot:'每日塔罗',lot:'观音灵签',tarotDesc:'从三张牌背中选一张，获得今日启示。',lotDesc:'静心片刻，摇签查看今日各方面的提示。',pick:'选择牌',shake:'摇签',again:'查看今日结果',done:'今日已抽取',ready:'今日未抽取',close:'关闭',today:'越南日期',upright:'正位',reversed:'逆位',meaning:'解读与建议',poem:'签诗原文',lotNo:'第',S:'顺势而为',M:'耐心等待',C:'谨慎行事',tone:'解读方向',note:'基于象征与传统的自我反思，并非确定预言或财务、健康决策依据。',storage:'浏览器禁止存储；结果仅保留于本次会话。',sources:'参考来源',art:'查看原始牌图',processing:'正在揭晓…',local:'此浏览器每个账号每日每类一次。'},
en:{title:'Daily reflection',subtitle:'A quiet moment in your workday',tarot:'Daily Tarot',lot:'Guanyin fortune sticks',tarotDesc:'Choose one of three face-down cards for today’s message.',lotDesc:'Pause and shake the sticks for your reading today.',pick:'Choose card',shake:'Shake the sticks',again:'View today’s result',done:'Drawn today',ready:'Available today',close:'Close',today:'Vietnam date',upright:'Upright',reversed:'Reversed',meaning:'Interpretation & guidance',poem:'Original Chinese verse',lotNo:'Lot',S:'Favorable direction',M:'Patience advised',C:'Caution advised',tone:'Interpretive direction',note:'Symbolic reflection grounded in tradition, not a certain prediction or a basis for financial or health decisions.',storage:'Browser storage unavailable; results last only for this session.',sources:'References',art:'View original card art',processing:'Revealing…',local:'One draw per type, per account, per Vietnam day on this browser.'}
};
function day(date=new Date()){
 const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date).map(x=>[x.type,x.value]));
 return p.year+'-'+p.month+'-'+p.day;
}
function key(uid,kind,d){return 'cscec.dailyOracle.v1:'+encodeURIComponent(uid)+':'+kind+':'+d;}
function random(n){const a=new Uint32Array(1),lim=Math.floor(4294967296/n)*n;do{crypto.getRandomValues(a)}while(a[0]>=lim);return a[0]%n;}
function valid(v,kind){return !!v&&Number.isInteger(v.id)&&(kind==='tarot'?v.id>=0&&v.id<78&&typeof v.reversed==='boolean':v.id>=1&&v.id<=100);}
const memory=new Map();let persistent=true;
function read(uid,kind,d){const k=key(uid,kind,d);try{const raw=localStorage.getItem(k);if(raw!==null){const v=JSON.parse(raw);if(valid(v,kind))return v;}}catch{persistent=false;}return memory.get(k)||null;}
function save(uid,kind,d,v){const previous=read(uid,kind,d);if(previous)return previous;const k=key(uid,kind,d);memory.set(k,v);try{localStorage.setItem(k,JSON.stringify(v));}catch{persistent=false;}return v;}
function three(){const a=[];while(a.length<3){const id=random(78);if(!a.some(x=>x.id===id))a.push({id,reversed:random(2)===1});}return a;}
const core={day,key,valid,random,three};if(typeof module!=='undefined'&&module.exports)module.exports=core;
const root=document.getElementById('dailyOracle');if(!root)return;
// Place the private dock outside seasonal layout and stacking contexts.
document.body?.append(root);
let uid=null,d=day(),lang='vi',kind=null,choices=[],timer=null,animating=false;
const symbols={major:'☉',wands:'✧',cups:'♒',swords:'✦',pentacles:'✪'};
const dailyPalette={major:['Vàng champagne','香槟金','Champagne gold','#C9A45C'],wands:['Cam ấm','暖橙色','Warm orange','#C8753D'],cups:['Xanh ngọc','青绿色','Jade green','#4F9A91'],swords:['Xanh mực','墨蓝色','Ink blue','#334E68'],pentacles:['Xanh olive','橄榄绿','Olive green','#738B4A']};
function dailySignals(c,v){const n=((c.id*7)+(v.reversed?4:1))%9+1;const p=dailyPalette[c.suit]||dailyPalette.major;return {number:n,color:p[['vi','zh','en'].indexOf(lang)],hex:p[3]};}
const $=s=>root.querySelector(s);
root.innerHTML='<div class="dor-dock"><button type="button" class="dor-handle" data-dock-toggle aria-expanded="false" aria-controls="dor-dock-panel" aria-label="Tarot & Quan Âm"><span aria-hidden="true">✦</span><span class="dor-handle-arrow" aria-hidden="true">›</span></button><div class="dor-grid" id="dor-dock-panel"><button type="button" class="dor-tile dor-tarot" data-open="tarot"><span class="dor-icon dor-mini-card" aria-hidden="true">✶</span><span><strong data-dor="tarot"></strong><small data-dor="tarotDesc"></small><span class="dor-state" data-state="tarot"></span></span><span aria-hidden="true">→</span></button><button type="button" class="dor-tile dor-lot" data-open="lot"><span class="dor-icon dor-mini-lot" aria-hidden="true">籤</span><span><strong data-dor="lot"></strong><small data-dor="lotDesc"></small><span class="dor-state" data-state="lot"></span></span><span aria-hidden="true">→</span></button></div></div><dialog class="dor-dialog" aria-labelledby="dor-dialog-title"><div class="dor-modal"><header><div><h2 id="dor-dialog-title"></h2></div><button type="button" class="dor-close" aria-label="Close">×</button></header><div class="dor-content" aria-live="polite"></div><p class="dor-note" data-dor="note"></p><p class="dor-storage" hidden data-dor="storage"></p></div></dialog>';
const dlg=$('.dor-dialog'),body=$('.dor-content'),dock=$('.dor-dock'),handle=$('.dor-handle');
let dockPinned=false,dockHover=false;
function setDock(open){dock.classList.toggle('dor-expanded',open);handle.setAttribute('aria-expanded',String(open));}
function resetDock(){dockPinned=false;dockHover=false;setDock(false);}
dock.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'||e.pointerType==='pen'){dockHover=true;setDock(true);}});
dock.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse'||e.pointerType==='pen'){dockHover=false;if(!dockPinned&&!dock.contains(document.activeElement))setDock(false);}});
dock.addEventListener('focusin',e=>{if(e.target.matches(':focus-visible'))setDock(true);});
dock.addEventListener('focusout',e=>{if(!dock.contains(e.relatedTarget)&&!dockPinned&&!dockHover)setDock(false);});
dock.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();handle.focus();resetDock();}});
document.addEventListener('pointerdown',e=>{if(!root.contains(e.target))resetDock();});
for(const l of Object.values(T)){Object.assign(l,{bigMeaning:l.bigMeaning||'Ý nghĩa tổng quát',workMeaning:l.workMeaning||'Công việc & tài chính',loveMeaning:l.loveMeaning||'Tình cảm & các mối quan hệ',poemMeaning:l.poemMeaning||'Ý nghĩa bài thơ',lifeMeaning:l.lifeMeaning||'Diễn giải thực tế',areaMeaning:l.areaMeaning||'Nếu đang hỏi về việc này',adviceMeaning:l.adviceMeaning||'Lời khuyên nên làm hôm nay',numberToday:l.numberToday||'Con số gợi ý hôm nay',colorToday:l.colorToday||'Màu sắc hỗ trợ hôm nay',externalMeaning:l.externalMeaning||'Tác động từ người khác'});}
T.zh.bigMeaning='总体含义';T.zh.workMeaning='工作与财务';T.zh.loveMeaning='感情与关系';T.zh.poemMeaning='签诗含义';T.zh.lifeMeaning='实际解读';T.zh.areaMeaning='如果你问的是这件事';T.zh.adviceMeaning='今日建议';T.en.bigMeaning='Overall meaning';T.en.workMeaning='Work & money';T.en.loveMeaning='Love & relationships';T.en.poemMeaning='Meaning of the verse';T.en.lifeMeaning='Practical interpretation';T.en.areaMeaning='If this is what you asked about';T.en.adviceMeaning='What to do today';
T.zh.numberToday='今日提示数字';T.zh.colorToday='今日辅助颜色';T.zh.externalMeaning='他人影响';T.en.numberToday='Number for today';T.en.colorToday='Supportive color';T.en.externalMeaning='Influence from others';
T.vi.note='Nội dung tham khảo và chiêm nghiệm theo biểu tượng; không phải kết luận chắc chắn.';T.zh.note='内容仅供参考与象征性自我反思，并非确定结论。';T.en.note='For reference and symbolic reflection only; not a certain conclusion.';
T.vi.poemMeaning='Quẻ này đang nói gì';T.vi.lifeMeaning='Hiểu trong thực tế';T.vi.areaMeaning='Dấu hiệu cần quan sát';T.zh.poemMeaning='这支签在说什么';T.zh.lifeMeaning='现实中的理解';T.zh.areaMeaning='需要观察的信号';T.en.poemMeaning='What this lot is saying';T.en.lifeMeaning='Practical reading';T.en.areaMeaning='Signals to watch';
T.vi.lotDirection='Thế quẻ';T.vi.lotPeople='Người tác động';T.zh.lotDirection='签势';T.zh.lotPeople='他人影响';T.en.lotDirection='Direction of the lot';T.en.lotPeople='Influence from others';
const labels={
vi:{overview:'Thông điệp tổng quan',work:'Công việc & cấp trên',money:'Tài chính & tiền bạc',relationship:'Tình cảm & người xung quanh',external:'Người tác động, trở ngại & quý nhân',avoid:'Điều nên tránh',advice:'Việc nên làm hôm nay',verse:'Diễn nghĩa bài thơ',timing:'Thế quẻ & thời vận',retry:'Không thể hiển thị kết quả. Thử lại',ask:'Bạn đang hỏi về:'},
zh:{overview:'总体运势与启示',work:'事业、上司与工作',money:'财运与收支',relationship:'感情与人际关系',external:'人际、贵人与阻碍',avoid:'应避免之事',advice:'今日建议',verse:'签诗白话译意',timing:'签势与时机',retry:'无法显示结果，请重试',ask:'你想问的是：'},
en:{overview:'Overall message',work:'Work & managers',money:'Finances & money',relationship:'Love & people around you',external:'Outside influences, obstacles & support',avoid:'What to avoid',advice:'What to do today',verse:'Meaning of the verse',timing:'Direction & timing',retry:'Could not display the result. Retry',ask:'Your question is about:'}
};

const t=k=>T[lang][k];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function sync(){lang=document.documentElement.lang.startsWith('zh')?'zh':'vi';root.lang=lang==='zh'?'zh-Hans':'vi';root.querySelectorAll('[data-dor]').forEach(el=>el.textContent=t(el.dataset.dor));$('.dor-close').setAttribute('aria-label',t('close'));handle.setAttribute('aria-label',t('tarot')+' / '+t('lot'));for(const k of ['tarot','lot']){const v=uid&&read(uid,k,d);const el=$('[data-state="'+k+'"]');el.textContent=t(v?'done':'ready');el.classList.toggle('dor-drawn',!!v);}$('.dor-storage').hidden=persistent;if(kind&&!animating)render();}
function artName(c){let n=c.name.en;if(n==='Ace of Pentacles'||n==='Ace of Swords')n=n.replace('Ace','One');if(n==='The Hanged Man')n='The Hanged Man';return n+' (Rider-Waite Smith tarot deck).png';}
function sections(d,keys,emphasis=''){if(!d)throw new Error('Reading missing');return '<div class="dor-sections">'+keys.filter(k=>d[k]).map(k=>'<section class="'+(k==='advice'?'dor-advice ': '')+(k===emphasis?'dor-selected-topic':'')+'"><h4>'+esc(labels[lang][k])+'</h4><p>'+esc(d[k])+'</p></section>').join('')+'</div>';}
function render(){if(!kind||!uid)return;$('#dor-dialog-title').textContent=t(kind);const v=read(uid,kind,d);if(v){
 if(kind==='tarot'){const c=data.cards[v.id],name=artName(c),url='https://commons.wikimedia.org/wiki/Special:FilePath/'+encodeURIComponent(name.replaceAll(' ','_'))+'?width=330';
 const dir=v.reversed?'reversed':'upright',detail=c.detail?.[dir]?.[lang],sig=dailySignals(c,v);
 body.innerHTML='<div class="dor-result dor-tarot-result"><div class="dor-art '+(v.reversed?'dor-reversed':'')+'"><div class="dor-art-fallback"><span>'+symbols[c.suit]+'</span><b>'+esc(c.name[lang])+'</b></div><img alt="'+esc(c.name[lang])+'" referrerpolicy="no-referrer" src="'+url+'"></div><div><span class="dor-tag">'+t(dir)+'</span><h3>'+esc(c.name[lang])+'</h3>'+(detail?.headline?'<p class="dor-keyline">'+esc(detail.headline)+'</p>':'')+'<div class="dor-daily-signals"><span><b>'+t('numberToday')+'</b> '+sig.number+'</span><span><b>'+t('colorToday')+'</b> <i style="background:'+sig.hex+'"></i>'+esc(sig.color)+'</span></div>'+sections(detail,['overview','work','money','relationship','external','avoid','advice'])+'</div></div>';
 const img=body.querySelector('img');if(img){img.addEventListener('error',()=>img.remove(),{once:true});if(img.complete&&!img.naturalWidth)img.remove();}
 }else{const q=data.lots[v.id-1],detail=q.detail?.[lang];
 body.innerHTML='<div class="dor-result dor-lot-result"><div class="dor-lot-number"><span>觀音靈籤</span><strong>'+String(q.id).padStart(2,'0')+'</strong></div><div><span class="dor-tag dor-tone-'+q.tone+'">'+t('tone')+' · '+t(q.tone)+'</span><h3>'+t('lotNo')+' '+q.id+(lang==='zh'?'签':'')+'</h3>'+(detail?.headline?'<p class="dor-keyline">'+esc(detail.headline)+'</p>':q.title?'<p class="dor-keyline">'+esc(q.title[lang])+'</p>':'')+'<h4>'+t('poem')+'</h4><blockquote lang="zh-Hant">'+q.poem.map(esc).join('<br>')+'</blockquote>'+(detail?.verse?'<div class="dor-oracle-voice"><h4>'+esc(labels[lang].verse)+'</h4><p>'+esc(detail.verse)+'</p></div>':'')+sections(detail,['overview','work','money','relationship','external','timing','advice'])+'</div></div>';
 }
 return;
}
 if(kind==='tarot'){if(!choices.length)choices=three();body.innerHTML='<p class="dor-intro">'+t('tarotDesc')+'</p><div class="dor-cards">'+choices.map((_,i)=>'<button type="button" class="dor-card-back" data-pick="'+i+'" aria-label="'+t('pick')+' '+(i+1)+'"><span class="dor-orbit">✦</span><span class="dor-card-star">✶</span><span class="dor-orbit">✦</span><span class="dor-card-index">'+(i+1)+'</span></button>').join('')+'</div>';}
 else{body.innerHTML='<p class="dor-intro">'+t('lotDesc')+'</p><div class="dor-shaker" aria-hidden="true"><div class="dor-sticks">'+Array.from({length:9},(_,i)=>'<i style="--i:'+i+'"></i>').join('')+'</div><div class="dor-vessel">籤</div></div><button type="button" class="dor-action" data-shake>'+t('shake')+'</button>';}
}
function cancel(){clearTimeout(timer);timer=null;animating=false;}
function close(){cancel();kind=null;choices=[];if(dlg.open)dlg.close();body.classList.remove('dor-reveal');body.replaceChildren();}
function tick(){const now=day();if(now!==d){close();d=now;sync();}}
function open(k){if(!uid)return;resetDock();tick();kind=k;choices=[];showResult();if(!dlg.open)dlg.showModal();}
function showResult(){try{sync();}catch(error){console.error('Daily Oracle rendering error',error);body.innerHTML='<button type="button" class="dor-action" data-retry>'+esc(labels[lang].retry)+'</button>';}}
function draw(v){if(!uid||!kind||animating||!valid(v,kind))return;tick();if(!kind)return;if(read(uid,kind,d)){showResult();return;}save(uid,kind,d,v);animating=true;body.querySelectorAll('button,select').forEach(b=>b.disabled=true);body.classList.add('dor-reveal');timer=setTimeout(()=>{animating=false;timer=null;body.classList.remove('dor-reveal');showResult();},matchMedia('(prefers-reduced-motion: reduce)').matches?0:600);}
 root.addEventListener('click',e=>{if(e.target.closest('[data-dock-toggle]')){dockPinned=!dockPinned;setDock(dockPinned);return;}if(e.target.closest('[data-retry]')){showResult();return;}const trigger=e.target.closest('[data-open]');if(trigger){open(trigger.dataset.open);return;}if(e.target.closest('.dor-close')){close();return;}const pick=e.target.closest('[data-pick]');if(pick&&kind==='tarot'){draw(choices[Number(pick.dataset.pick)]);return;}if(e.target.closest('[data-shake]')&&kind==='lot')draw({id:random(100)+1});});
dlg.addEventListener('cancel',e=>{e.preventDefault();close();});dlg.addEventListener('click',e=>{if(e.target===dlg)close();});
window.addEventListener('storage',e=>{if(uid&&(!e.key||e.key.startsWith('cscec.dailyOracle.v1:'+encodeURIComponent(uid)+':')))sync();});window.addEventListener('focus',tick);document.addEventListener('visibilitychange',tick);setInterval(tick,15000);
new MutationObserver(sync).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
window.CscecDailyOracle={setAccount(next){const val=typeof next==='string'&&next?next:null;if(uid!==val){close();resetDock();uid=val;d=day();body.classList.remove('dor-reveal');}root.hidden=!uid;sync();}};
sync();
})();
