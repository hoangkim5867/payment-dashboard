/* Visual-only seasonal entry point. Loaded before the deferred Noel scripts. */
(() => {
  'use strict';
  const START=Date.parse('2026-12-26T00:00:00+07:00');
  const END=Date.parse('2027-03-01T00:00:00+07:00');
  const NY=Date.parse('2027-01-01T00:00:00+07:00');
  const LUNAR=Date.parse('2027-02-06T00:00:00+07:00');
  const preview=new URLSearchParams(location.search).get('tet-preview')==='1';
  const now=Date.now();
  const active=preview||(now>=START&&now<END);
  window.cscecTet2027=Object.freeze({active,preview});
  if(!active)return;
  const css=document.createElement('link');
  css.rel='stylesheet';css.href='assets/css/index-tet-2027.css';
  document.head.append(css);
  document.addEventListener('DOMContentLoaded',()=>{
    const root=document.documentElement;
    const workspace=document.querySelector('.workspace');
    const heading=workspace?.querySelector('.heading');
    const grid=workspace?.querySelector('.grid');
    const langs=document.getElementById('langSwitch');
    if(!workspace||!heading||!grid||!langs)return;
    const dict={
      vi:{mode:'Tết 2027',on:'Bật giao diện Tết',off:'Tắt giao diện Tết',kicker:'TẾT ĐINH MÙI · 2027',line1:'Chạm vào',line2:'sắc xuân.',lead:'Một chút truyền thống, một chút chuyển động. Đón mùa xuân mới theo cách riêng.',explore:'Khám phá chức năng',newYear:'Đếm ngược năm mới',lunar:'Đếm ngược Tết Đinh Mùi',greeting:'Chúc mừng năm mới!',end1:'Xuân mới.',end2:'Một sắc màu khác.',back:'Trở lại các chức năng',days:'ngày'},
      zh:{mode:'新春 2027',on:'开启新春主题',off:'关闭新春主题',kicker:'丁未羊年 · 2027',line1:'春意',line2:'正浓。',lead:'东方传统之美，融入轻盈灵动的现代设计。',explore:'浏览功能',newYear:'元旦倒计时',lunar:'春节倒计时',greeting:'新春快乐！',end1:'新春新气象。',end2:'不一样的光彩。',back:'返回功能区',days:'天'},
      en:{mode:'Spring 2027',on:'Enable spring theme',off:'Disable spring theme',kicker:'YEAR OF THE GOAT · 2027',line1:'A new',line2:'spring.',lead:'A touch of heritage, a little motion. Welcome the new season.',explore:'Explore workspace',newYear:'New Year countdown',lunar:'Lunar New Year countdown',greeting:'Happy Lunar New Year!',end1:'A new spring.',end2:'A fresh perspective.',back:'Back to functions',days:'days'}
    };
    const language=()=>{const code=langs.querySelector('[data-lang].active')?.dataset.lang||'vi';return dict[code]||dict.vi};
    const btn=document.createElement('button');btn.type='button';btn.className='tet27-switch';btn.id='tet27Toggle';langs.after(btn);
    const hero=document.createElement('section');hero.className='tet27-hero';hero.id='tet27Welcome';
    hero.innerHTML='<div class="tet27-layout"><div><div class="tet27-kicker" data-tet27="kicker"></div><h2 class="tet27-title"><b data-tet27="line1"></b><span data-tet27="line2"></span></h2><p class="tet27-lead" data-tet27="lead"></p><button type="button" class="tet27-cta" data-tet27="explore"></button><p class="tet27-countdown"><span></span><strong></strong></p></div><div class="tet27-art" aria-hidden="true"><div class="tet27-layer tet27-disc"></div><div class="tet27-layer tet27-cloud-top"></div><div class="tet27-layer tet27-cloud-bottom"></div></div></div>';
    const ending=document.createElement('section');ending.className='tet27-ending';ending.innerHTML='<div class="tet27-kicker" data-tet27="kicker"></div><h2><b data-tet27="end1"></b><span data-tet27="end2"></span></h2><div class="tet27-ending-stars" aria-hidden="true">✦ ✧ ✦</div><button type="button" class="tet27-cta" data-tet27="back"></button><div class="tet27-footer">CSCEC MEP · SPRING 2027</div>';
    workspace.prepend(hero);workspace.append(ending);
    const key='cscec_index_tet_2027';
    let enabled=true;
    try{if(!preview)enabled=localStorage.getItem(key)!=='0'}catch(_){}
    let timer=0;
    const count=()=>{const t=language(),n=Date.now(),target=n<NY?NY:LUNAR;const el=hero.querySelector('.tet27-countdown');const sec=Math.max(0,Math.ceil((target-n)/1000));el.firstElementChild.textContent=n>=LUNAR?t.greeting:n<NY?t.newYear:t.lunar;el.lastElementChild.textContent=n>=LUNAR?'':Math.floor(sec/86400)+' '+t.days+' '+[Math.floor(sec/3600)%24,Math.floor(sec/60)%60,sec%60].map(v=>String(v).padStart(2,'0')).join(':')};
    function translate(){const t=language();for(const el of [hero,ending])el.querySelectorAll('[data-tet27]').forEach(node=>{node.textContent=t[node.dataset.tet27]});btn.textContent=t.mode+(enabled?' ✓':'');btn.title=enabled?t.off:t.on;btn.setAttribute('aria-label',btn.title);btn.setAttribute('aria-pressed',String(enabled));count()}
    function apply(){root.classList.toggle('tet27-on',enabled);hero.hidden=!enabled;ending.hidden=!enabled;clearInterval(timer);if(enabled)timer=setInterval(count,1000);translate()}
    const scroll=()=>heading.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});
    hero.querySelector('button').addEventListener('click',scroll);ending.querySelector('button').addEventListener('click',scroll);
    btn.addEventListener('click',()=>{enabled=!enabled;try{if(!preview)localStorage.setItem(key,enabled?'1':'0')}catch(_){}apply()});
    langs.addEventListener('click',()=>setTimeout(translate,0));
    new MutationObserver(translate).observe(langs,{subtree:true,attributes:true,attributeFilter:['class']});
    apply();
  },{once:true});
})();
