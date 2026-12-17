/* Ngoc Xuan V9 — Season-gated session theme. Original artwork, no Firestore or persistence. */
const VERSION='20261209-compact-options';
const ASSET_DIR=new URL('../tet-pastel-2027/',import.meta.url);
const COPY={
 vi:{lang:'vi',on:'Tết Ngọc Xuân',off:'Về giao diện cơ bản',heading:'Xuân Như Ý',subtitle:'Lộc biếc mai vàng xuân hạnh phúc\nĐào hồng mận đỏ Tết bình an'},
 zh:{lang:'zh-Hans',on:'玉春主题',off:'返回基本主题',heading:'新春如意',subtitle:'春风送暖，福满人间\n岁岁常欢愉，年年皆胜意'},
 en:{lang:'en',on:'Jade Spring',off:'Return to basic theme',heading:'Spring 2027',subtitle:'A joyful spring, a prosperous beginning'}
};
function loadArt(name){return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error('Missing Tet artwork '+name));img.src=new URL(name,ASSET_DIR).href;});}
function removeInk(img,rects){
 const cv=document.createElement('canvas');cv.width=img.naturalWidth;cv.height=img.naturalHeight;
 const ctx=cv.getContext('2d',{willReadFrequently:true});if(!ctx)throw Error('Canvas unavailable');
 ctx.drawImage(img,0,0);
 for(const [x,y,w,h] of rects){
  const id=ctx.getImageData(x,y,w,h),src=new Uint8ClampedArray(id.data),mask=new Uint8Array(w*h);
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){const k=(j*w+i)*4;if(src[k]<231||src[k+1]<232||src[k+2]<220)mask[j*w+i]=1;}
  const dil=new Uint8Array(mask);
  for(let j=0;j<h;j++)for(let i=0;i<w;i++)if(mask[j*w+i])for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){const a=i+dx,b=j+dy;if(a>=0&&a<w&&b>=0&&b<h)dil[b*w+a]=1;}
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
   const n=j*w+i;if(!dil[n])continue;let rr=0,gg=0,bb=0,weight=0;
   for(const rad of [4,8,13,20]){
    for(const [dx,dy] of [[-rad,0],[rad,0],[0,-rad],[0,rad],[-rad,-rad],[-rad,rad],[rad,-rad],[rad,rad]]){
     const a=i+dx,b=j+dy;if(a<0||a>=w||b<0||b>=h||dil[b*w+a])continue;const k=(b*w+a)*4;const wt=1/rad;rr+=src[k]*wt;gg+=src[k+1]*wt;bb+=src[k+2]*wt;weight+=wt;
    }if(weight>.5)break;
   }
   const k=n*4;id.data[k]=weight?rr/weight:253;id.data[k+1]=weight?gg/weight:247;id.data[k+2]=weight?bb/weight:240;
  }ctx.putImageData(id,x,y);
 }
 return cv;
}
function waveMask(ctx,w,h,dpr,top,edge,feather){
 const mask=document.createElement('canvas');mask.width=Math.ceil(w*dpr);mask.height=Math.ceil(h*dpr);
 const mc=mask.getContext('2d');if(!mc)return;
 mc.setTransform(dpr,0,0,dpr,0,0);
 for(let x=0;x<w;x+=1){
  const y=edge((x+.5)/w),lo=y-feather,hi=y+feather;
  const gr=mc.createLinearGradient(0,lo,0,hi);
  gr.addColorStop(0,top?'transparent':'#000');gr.addColorStop(1,top?'#000':'transparent');
  mc.fillStyle=gr;mc.fillRect(x,0,Math.min(1,w-x),h);
 }
 ctx.globalCompositeOperation='destination-in';
 ctx.drawImage(mask,0,0,mask.width,mask.height,0,0,w,h);
 ctx.globalCompositeOperation='source-over';
}
function drawBand(el,art){
 const canvas=el.querySelector('canvas'),r=el.getBoundingClientRect();if(!r.width||!r.height)return;
 const w=r.width,h=r.height,sw=art.width,sh=art.height,dpr=Math.min(window.devicePixelRatio||1,2);
 canvas.width=Math.ceil(w*dpr);canvas.height=Math.ceil(h*dpr);
 const ctx=canvas.getContext('2d');if(!ctx)return;
 // Keep the complete blossom branch and goat at their native aspect ratio.
 const ls=390,rs=610,s=Math.min(h/sh,w/sw),l=ls*s,rr=rs*s,m=w-l-rr,dh=sh*s,y=(h-dh)/2;
 ctx.setTransform(dpr,0,0,dpr,0,0);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
 ctx.fillStyle='#fcf6eb';ctx.fillRect(0,0,w,h);
 ctx.drawImage(art,0,0,ls,sh,0,y,l,dh);
 ctx.drawImage(art,ls,0,sw-ls-rs,sh,l,y,m,dh);
 ctx.drawImage(art,sw-rs,0,rs,sh,w-rr,y,rr,dh);
 waveMask(ctx,w,h,dpr,false,t=>h-1-Math.min(13,h*.08)*Math.sin(Math.PI*t)**2,2);
 el.style.setProperty('--pastel-copy-left',Math.max(12,215*s)+'px');
 el.style.setProperty('--pastel-copy-width',Math.max(40,w-215*s-rr-12)+'px');
}
// Use the approved painting's actual contour. Remove its baked lettering once,
// then retain the original proportions of the illustrated ends.
function drawFooter(el,art){
 const canvas=el.querySelector('canvas'),r=el.getBoundingClientRect();
 if(!r.width||!r.height)return;
 const dpr=Math.min(window.devicePixelRatio||1,2);
 canvas.width=Math.ceil(r.width*dpr);canvas.height=Math.ceil(r.height*dpr);
 const ctx=canvas.getContext('2d');if(!ctx)return;
 ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,r.width,r.height);
 // Crop only the empty sky. Keep the illustrated ends at their native ratio.
 const top=250,sourceHeight=art.naturalHeight-top;
 const scale=r.height/sourceHeight;
 const leftSource=620,rightSource=510;
 const left=Math.min(r.width*.32,leftSource*scale);
 const right=Math.min(r.width*.27,rightSource*scale);
 ctx.drawImage(art,0,top,leftSource,sourceHeight,0,0,left,r.height);
 ctx.drawImage(art,leftSource,top,art.naturalWidth-leftSource-rightSource,sourceHeight,left,0,r.width-left-right,r.height);
 ctx.drawImage(art,art.naturalWidth-rightSource,top,rightSource,sourceHeight,r.width-right,0,right,r.height);
}
export function createPaymentPastelTetPreview({isAdmin,canUseTheme=isAdmin,clearNoel,restoreNoel,getTheme,stopHoney}){
 const root=document.documentElement,theme='pastel-tet-preview';
 let button=null,sheet=null,banner=null,footer=null,active=false,pending=false,epoch=0,suspended=[],observer=null,resizeHandler=null,art=null,originalHeader=null,controlsToggle=null;
 let stopOptions=null;
 const langSelect=()=>document.getElementById('languageSelect');
 const strings=()=>COPY[langSelect()?.value]||COPY[root.lang?.split('-')[0]]||COPY.vi;
 function render(){
  const c=strings();
  if(button){button.textContent=active?c.off:c.on;button.disabled=pending;button.setAttribute('aria-pressed',String(active));}
  if(controlsToggle){const name=c.lang==='vi'?'Tùy chọn':c.lang==='zh-Hans'?'设置':'Options';controlsToggle.setAttribute('aria-label',name);controlsToggle.title=name;controlsToggle.querySelector('.pastel-controls-label').textContent=name;}
  if(banner){banner.lang=c.lang;banner.setAttribute('aria-label',c.heading);banner.querySelector('.pastel-heading').textContent=c.heading.normalize('NFC');banner.querySelector('.pastel-subtitle').textContent=c.subtitle.normalize('NFC');banner.querySelector('.pastel-subtitle').style.whiteSpace='pre-line';if(active)repaint();}

 }
 function repaint(){if(!active||!art)return;drawBand(banner,art.header);drawFooter(footer,art.footer);const heading=banner.querySelector('.pastel-heading'),subtitle=banner.querySelector('.pastel-subtitle');const range=document.createRange();range.selectNodeContents(heading);const text=range.getBoundingClientRect();subtitle.style.left=(text.width+42)+'px';subtitle.style.top=(heading.getBoundingClientRect().height*.32)+'px';}
 function stop(restore=false){
  epoch++;const was=active;pending=false;active=false;stopOptions?.();stopOptions=null;observer?.disconnect();observer=null;
  if(resizeHandler)window.removeEventListener('resize',resizeHandler);resizeHandler=null;
  if(root.dataset.theme===theme)root.dataset.theme=getTheme()||'corporate';
  if(originalHeader&&banner?.contains(originalHeader)){banner.before(originalHeader);originalHeader.removeAttribute('data-pastel-controls-open');}controlsToggle?.remove();controlsToggle=null;originalHeader=null;
  sheet?.remove();sheet=null;banner?.remove();banner=null;footer?.remove();footer=null;
  for(const [el,disabled] of suspended)el.disabled=disabled;suspended=[];
  if(was&&restore)restoreNoel();if(was)window.dispatchEvent(new Event('resize'));render();
 }
 function clear(){langSelect()?.removeEventListener('change',render);stop(false);button?.remove();button=null;}
 const makeCanvas=()=>{const canvas=document.createElement('canvas');canvas.className='pastel-art-canvas';canvas.setAttribute('aria-hidden','true');return canvas;};
 async function start(){
  if(!canUseTheme()||active||pending)return;
  const header=document.querySelector('.header.modern-app-header'),total=document.getElementById('paymentLiveTotalBar');if(!header||!total)return;
  const ticket=++epoch;pending=true;render();
  const link=document.createElement('link');link.rel='stylesheet';link.id='paymentPastelTetStyle';link.href='assets/css/payment-pastel-tet-preview-2027.css?v='+VERSION;sheet=link;
  try{
   const loaded=new Promise((resolve,reject)=>{link.onload=resolve;link.onerror=()=>reject(Error('Tet stylesheet unavailable'));});
   document.head.append(link);
   if(!art){
    const [head,foot]=await Promise.all([loadArt('header-original.webp'),loadArt('footer-watercolor-approved.webp'),loaded]);
    // Remove only the baked lettering, retaining the original paper texture and ornament.
    art={header:removeInk(head,[[219,12,294,82],[243,92,458,34]]),footer:foot};
   }
   await loaded;
   if(ticket!==epoch||!canUseTheme()){link.remove();if(sheet===link)stop(false);return;}
   stopHoney();clearNoel();
   suspended=['paymentChaletStyle','paymentWinterPastelStyle'].map(id=>document.getElementById(id)).filter(Boolean).map(el=>[el,el.disabled]);for(const [el] of suspended)el.disabled=true;
   banner=document.createElement('section');banner.id='paymentPastelTetBanner';
   const copy=document.createElement('div');copy.className='pastel-copy';const h=document.createElement('div');h.className='pastel-heading';const p=document.createElement('p');p.className='pastel-subtitle';copy.append(h,p);banner.append(makeCanvas(),copy);header.before(banner);
   // Move the existing header, not a clone, retaining every control/listener.
   originalHeader=header;banner.append(header);
   controlsToggle=document.createElement('button');controlsToggle.type='button';controlsToggle.className='pastel-controls-toggle';controlsToggle.setAttribute('aria-expanded','false');
   const mark=document.createElement('span');mark.className='pastel-controls-symbol';mark.textContent='⚙';mark.setAttribute('aria-hidden','true');
   const label=document.createElement('span');label.className='pastel-controls-label';controlsToggle.append(mark,label);header.prepend(controlsToggle);
   const optionsAbort=new AbortController();stopOptions=()=>optionsAbort.abort();const panel=header.querySelector('.modern-header-right');const setOptionsOpen=open=>{header.toggleAttribute('data-pastel-controls-open',open);controlsToggle.setAttribute('aria-expanded',String(open));if(!open)panel?.querySelector('#headerUserMenu')?.classList.remove('show');};controlsToggle.addEventListener('click',()=>setOptionsOpen(!header.hasAttribute('data-pastel-controls-open')),{signal:optionsAbort.signal});document.addEventListener('pointerdown',e=>{if(header.hasAttribute('data-pastel-controls-open')&&!controlsToggle.contains(e.target)&&!panel?.contains(e.target))setOptionsOpen(false);},{signal:optionsAbort.signal});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&header.hasAttribute('data-pastel-controls-open')){setOptionsOpen(false);controlsToggle.focus();}},{signal:optionsAbort.signal});

   footer=document.createElement('footer');footer.id='paymentPastelTetFooter';
   footer.setAttribute('aria-hidden','true');
   const measure=document.createElement('span');measure.className='pastel-band-measure';
   footer.append(makeCanvas(),measure);total.before(footer);
   active=true;pending=false;root.dataset.theme=theme;render();repaint();document.fonts?.ready.then(()=>{if(active)repaint();});
   if(typeof ResizeObserver!=='undefined'){observer=new ResizeObserver(repaint);observer.observe(banner);observer.observe(footer);}else{resizeHandler=repaint;window.addEventListener('resize',resizeHandler);}
   window.dispatchEvent(new Event('resize'));
  }catch(err){if(ticket===epoch){console.warn('Ngoc Xuan preview unavailable',err);stop(true);}else link.remove();}
 }
 function sync(){if(!canUseTheme()){const was=active;clear();if(was)restoreNoel();return;}if(button?.isConnected){render();return;}const target=document.getElementById('paymentHoneyPreviewBtn')||document.getElementById('themePickerWrap');if(!target)return;button=document.createElement('button');button.type='button';button.id='paymentPastelPreviewBtn';button.className='theme-picker-trigger';button.addEventListener('click',()=>{if(!canUseTheme()){sync();return;}if(active)stop(true);else start();});target.after(button);langSelect()?.addEventListener('change',render);render();}
 return Object.freeze({sync,clear,stop,isActive:()=>active,activeTheme:()=>active?theme:null});
}
