/* Ngoc Xuan V5 — Admin session only. Original artwork, no Firestore or persistence. */
const VERSION='20261207-pastel-v5';
const ASSET_DIR=new URL('../tet-pastel-2027/',import.meta.url);
const COPY={
 vi:{lang:'vi',on:'Tết Ngọc Xuân',off:'Thoát xem thử Tết',heading:'Tết 2027',subtitle:'Xuân mới an vui, khởi đầu hanh thông',footerTitle:'Tết 2027',footerWishes:['Xuân an khang','Vạn sự như ý','Phúc lộc đủ đầy']},
 zh:{lang:'zh-Hans',on:'玉春主题',off:'退出新春预览',heading:'丁未新春 · 2027',subtitle:'新春纳福，万事顺遂',footerTitle:'丁未新春',footerWishes:['新春安康','万事如意','福禄满堂']},
 en:{lang:'en',on:'Jade Spring preview',off:'Exit New Year preview',heading:'Spring 2027',subtitle:'A joyful spring, a prosperous beginning',footerTitle:'Spring 2027',footerWishes:['Peace and joy','Good fortune','Abundant blessings']}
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
function cleanFooterArt(img){
 const cv=removeInk(img,[[423,47,672,37]]);
 const ctx=cv.getContext('2d'),x=630,y=86,w=248,h=29,patch=ctx.getImageData(x,12,w,h),target=ctx.getImageData(x,y,w,h);
 // Replace every pixel of the old divider/flower with matching original paper,
 // including pale gold pixels missed by thresholding; feather only outside its extent.
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const alpha=Math.min(1,i/5,(w-1-i)/5,j/4,(h-1-j)/4),k=(j*w+i)*4;
  for(let ch=0;ch<3;ch++)target.data[k+ch]=Math.round(patch.data[k+ch]*alpha+target.data[k+ch]*(1-alpha));
 }
 ctx.putImageData(target,x,y);return cv;
}
function drawBand(el,art,leftSrc,rightSrc,kind){
 const canvas=el.querySelector('canvas'),r=el.getBoundingClientRect();if(!r.width||!r.height)return;
 const w=r.width,h=r.height,sw=art.width,sh=art.height,dpr=Math.min(window.devicePixelRatio||1,2);
 canvas.width=Math.ceil(w*dpr);canvas.height=Math.ceil(h*dpr);
 const ctx=canvas.getContext('2d');if(!ctx)return;
 const scale=Math.min(h/sh,w/sw),left=leftSrc*scale,right=rightSrc*scale,mid=w-left-right;
 ctx.setTransform(dpr,0,0,dpr,0,0);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
 // Preserve the animals and blossoms at native aspect ratio. Stretch only the continuous middle clouds.
 // All three slices share the exact same source edge pixels: no hard colour panels or separate illustrations.
 const drawnH=sh*scale,dy=(h-drawnH)/2;
 ctx.fillStyle='#fcf6eb';ctx.fillRect(0,0,w,h);
 ctx.drawImage(art,0,0,leftSrc,sh,0,dy,left,drawnH);
 ctx.drawImage(art,leftSrc,0,sw-leftSrc-rightSrc,sh,left,dy,mid,drawnH);
 ctx.drawImage(art,sw-rightSrc,0,rightSrc,sh,left+mid,dy,right,drawnH);
 const inset=kind==='header'?Math.min(20,w*.012):Math.min(15,w*.01);
 el.style.setProperty('--pastel-copy-left',(left+inset)+'px');
 el.style.setProperty('--pastel-copy-width',Math.max(40,mid-inset*2)+'px');
}
// A single graceful curve follows the artwork instead of clipping the animal.
// The rise, goat size, and transition width are solved together.
function footerGeometry(w,h,band,sw,sh){
 const rise=h-band,sourceLeft=Math.min(450,Math.round(sw*.312));
 const scale=Math.min((h-6)/sh,w*.245/sourceLeft);
 const goatW=sourceLeft*scale,goatH=sh*scale,goatY=h-goatH;
 const end=Math.min(w*.38,goatW*1.35);
 const right=Math.min(w*.23,330*band/sh);
 return {w,h,band,rise,sourceLeft,goatW,goatH,goatY,end,right};
}
function footerEdge(ctx,g){
 const {w,rise,goatW,goatY,end}=g;
 const high=Math.max(0,goatY-5),shoulder=Math.min(goatW*.89,end*.73);
 ctx.beginPath();ctx.moveTo(0,high+2);
 // Hold the edge above the entire head and horns; descend in the empty wave area.
 ctx.bezierCurveTo(goatW*.20,high,goatW*.48,high,shoulder,high+3);
 ctx.bezierCurveTo(goatW*.98,high+5,end*.85,rise-3,end,rise);
 ctx.bezierCurveTo(end+(w-end)*.13,rise+4,w*.68,rise+2,w*.79,rise);
 ctx.bezierCurveTo(w*.87,rise-4,w*.94,rise-10,w,rise-6);
}
function drawFooter(el,art){
 const canvas=el.querySelector('canvas'),r=el.getBoundingClientRect();if(!r.width||!r.height)return;
 const w=r.width,h=r.height,sw=art.width,sh=art.height,dpr=Math.min(window.devicePixelRatio||1,2);
 const band=Math.min(h,el.querySelector('.pastel-band-measure').getBoundingClientRect().height||90),g=footerGeometry(w,h,band,sw,sh);
 const {sourceLeft,goatW,goatH,goatY,end,right}=g;
 canvas.width=Math.ceil(w*dpr);canvas.height=Math.ceil(h*dpr);
 const ctx=canvas.getContext('2d');if(!ctx)return;
 ctx.setTransform(dpr,0,0,dpr,0,0);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.clearRect(0,0,w,h);
 ctx.save();footerEdge(ctx,g);ctx.lineTo(w,h);ctx.lineTo(0,h);ctx.closePath();ctx.clip();
 ctx.fillStyle='#fcf6eb';ctx.fillRect(0,0,w,h);
 // Original footer: retain both illustrated ends in their native proportions.
 // Enlarge only the low-detail paper/wave centre.
 const fadeW=Math.min(goatW*.10,28),left=Math.max(1,goatW-fadeW),mid=w-left-right;
 ctx.drawImage(art,sourceLeft-12,0,sw-sourceLeft+12-330,sh,left,h-band,mid,band);
 ctx.drawImage(art,sw-330,0,330,sh,w-right,h-band,right,band);
 // Full original left crop. No second goat, no top fade over the horns.
 const corner=document.createElement('canvas');corner.width=Math.ceil(goatW*dpr);corner.height=Math.ceil(goatH*dpr);
 const cc=corner.getContext('2d');
 if(cc){
  cc.setTransform(dpr,0,0,dpr,0,0);cc.imageSmoothingEnabled=true;cc.imageSmoothingQuality='high';
  cc.drawImage(art,0,0,sourceLeft,sh,0,0,goatW,goatH);
  cc.globalCompositeOperation='destination-in';
  const fade=cc.createLinearGradient(goatW-fadeW,0,goatW,0);fade.addColorStop(0,'#000');fade.addColorStop(1,'transparent');
  cc.fillStyle=fade;cc.fillRect(0,0,goatW,goatH);
  cc.globalCompositeOperation='source-over';
  ctx.drawImage(corner,0,0,corner.width,corner.height,0,goatY,goatW,goatH);
 }
 ctx.restore();
 // Fine warm edge, deliberately very low contrast.
 footerEdge(ctx,g);ctx.strokeStyle='rgba(198,154,106,.28)';ctx.lineWidth=.65;ctx.stroke();
 const pad=Math.max(9,w*.009),safeLeft=Math.max(end*.90,goatW)+pad,safeRight=right+pad;
 el.style.setProperty('--pastel-copy-left',safeLeft+'px');
 el.style.setProperty('--pastel-copy-width',Math.max(45,w-safeLeft-safeRight)+'px');
}
function makeFooterOrnament(){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
 svg.setAttribute('viewBox','0 0 240 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('class','pastel-footer-ornament');
 const add=(tag,attrs)=>{const el=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);svg.append(el);};
 add('path',{d:'M2 12H108 M132 12H238',fill:'none',stroke:'#d7ab77','stroke-width':'.85','stroke-linecap':'round'});
 add('path',{d:'M120 10 C115 7 116 2 120 2 C124 2 125 7 120 10 M122 12 C125 7 130 8 130 12 C130 16 125 17 122 12 M120 14 C125 17 124 22 120 22 C116 22 115 17 120 14 M118 12 C115 17 110 16 110 12 C110 8 115 7 118 12',fill:'none',stroke:'#c99458','stroke-width':'1.05','stroke-linecap':'round','stroke-linejoin':'round'});
 add('circle',{cx:'120',cy:'12',r:'1.7',fill:'#c99458'});
 return svg;
}
export function createPaymentPastelTetPreview({isAdmin,clearNoel,restoreNoel,getTheme,stopHoney}){
 const root=document.documentElement,theme='pastel-tet-preview';
 let button=null,sheet=null,banner=null,footer=null,active=false,pending=false,epoch=0,suspended=[],observer=null,resizeHandler=null,art=null,originalHeader=null,controlsToggle=null;
 const langSelect=()=>document.getElementById('languageSelect');
 const strings=()=>COPY[langSelect()?.value]||COPY[root.lang?.split('-')[0]]||COPY.vi;
 function render(){
  const c=strings();
  if(button){button.textContent=active?c.off:c.on;button.disabled=pending;button.setAttribute('aria-pressed',String(active));}
  if(controlsToggle){const name=c.lang==='vi'?'Tùy chọn':c.lang==='zh-Hans'?'设置':'Options';controlsToggle.setAttribute('aria-label',name);controlsToggle.title=name;controlsToggle.querySelector('.pastel-controls-label').textContent=name;}
  if(banner){banner.lang=c.lang;banner.setAttribute('aria-label',c.heading);banner.querySelector('.pastel-heading').textContent=c.heading.normalize('NFC');banner.querySelector('.pastel-subtitle').textContent=c.subtitle.normalize('NFC');}
  if(footer){footer.lang=c.lang;footer.setAttribute('aria-label',[c.footerTitle,...c.footerWishes].join(' · '));footer.querySelector('.pastel-footer-title').textContent=c.footerTitle.normalize('NFC');footer.querySelectorAll('.pastel-footer-wish').forEach((el,i)=>{el.textContent=c.footerWishes[i].normalize('NFC');});}
 }
 function repaint(){if(!active||!art)return;drawBand(banner,art.header,215,610,'header');drawFooter(footer,art.footer);}
 function stop(restore=false){
  epoch++;const was=active;pending=false;active=false;observer?.disconnect();observer=null;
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
  if(!isAdmin()||active||pending)return;
  const header=document.querySelector('.header.modern-app-header'),total=document.getElementById('paymentLiveTotalBar');if(!header||!total)return;
  const ticket=++epoch;pending=true;render();
  const link=document.createElement('link');link.rel='stylesheet';link.id='paymentPastelTetStyle';link.href='assets/css/payment-pastel-tet-preview-2027.css?v='+VERSION;sheet=link;
  try{
   const loaded=new Promise((resolve,reject)=>{link.onload=resolve;link.onerror=()=>reject(Error('Tet stylesheet unavailable'));});
   document.head.append(link);
   if(!art){
    const [head,foot]=await Promise.all([loadArt('header-original.webp'),loadArt('footer-original.webp'),loaded]);
    // Remove only the baked lettering, retaining the original paper texture and ornament.
    art={header:removeInk(head,[[219,12,294,82],[243,92,458,34]]),footer:cleanFooterArt(foot)};
   }
   await loaded;
   if(ticket!==epoch||!isAdmin()){link.remove();if(sheet===link)stop(false);return;}
   stopHoney();clearNoel();
   suspended=['paymentChaletStyle','paymentWinterPastelStyle'].map(id=>document.getElementById(id)).filter(Boolean).map(el=>[el,el.disabled]);for(const [el] of suspended)el.disabled=true;
   banner=document.createElement('section');banner.id='paymentPastelTetBanner';
   const copy=document.createElement('div');copy.className='pastel-copy';const h=document.createElement('div');h.className='pastel-heading';const p=document.createElement('p');p.className='pastel-subtitle';copy.append(h,p);banner.append(makeCanvas(),copy);header.before(banner);
   // Move the existing header, not a clone, retaining every control/listener.
   originalHeader=header;banner.append(header);
   controlsToggle=document.createElement('button');controlsToggle.type='button';controlsToggle.className='pastel-controls-toggle';controlsToggle.setAttribute('aria-expanded','false');
   const mark=document.createElement('span');mark.className='pastel-controls-symbol';mark.textContent='⚙';mark.setAttribute('aria-hidden','true');
   const label=document.createElement('span');label.className='pastel-controls-label';controlsToggle.append(mark,label);header.prepend(controlsToggle);
   const setControls=open=>{header.toggleAttribute('data-pastel-controls-open',open);controlsToggle.setAttribute('aria-expanded',String(open));};
   controlsToggle.addEventListener('click',()=>setControls(!header.hasAttribute('data-pastel-controls-open')));
   controlsToggle.addEventListener('keydown',e=>{if(e.key==='Escape'){setControls(false);controlsToggle.focus();}});

   footer=document.createElement('footer');footer.id='paymentPastelTetFooter';
   const footerCopy=document.createElement('div');footerCopy.className='pastel-footer-copy';
   const line=document.createElement('div');line.className='pastel-footer-line';
   const title=document.createElement('span');title.className='pastel-footer-title';line.append(title);
   const divider=document.createElement('span');divider.className='pastel-footer-divider';divider.setAttribute('aria-hidden','true');line.append(divider);
   for(let i=0;i<3;i++){if(i){const dot=document.createElement('span');dot.className='pastel-footer-dot';dot.textContent='·';dot.setAttribute('aria-hidden','true');line.append(dot);}const wish=document.createElement('span');wish.className='pastel-footer-wish';line.append(wish);}
   footerCopy.append(line,makeFooterOrnament());const measure=document.createElement('span');measure.className='pastel-band-measure';measure.setAttribute('aria-hidden','true');footer.append(makeCanvas(),measure,footerCopy);total.before(footer);
   active=true;pending=false;root.dataset.theme=theme;render();repaint();
   if(typeof ResizeObserver!=='undefined'){observer=new ResizeObserver(repaint);observer.observe(banner);observer.observe(footer);}else{resizeHandler=repaint;window.addEventListener('resize',resizeHandler);}
   window.dispatchEvent(new Event('resize'));
  }catch(err){if(ticket===epoch){console.warn('Ngoc Xuan preview unavailable',err);stop(true);}else link.remove();}
 }
 function sync(){if(!isAdmin()){const was=active;clear();if(was)restoreNoel();return;}if(button?.isConnected){render();return;}const target=document.getElementById('paymentHoneyPreviewBtn')||document.getElementById('themePickerWrap');if(!target)return;button=document.createElement('button');button.type='button';button.id='paymentPastelPreviewBtn';button.className='theme-picker-trigger';button.addEventListener('click',()=>{if(!isAdmin()){sync();return;}if(active)stop(true);else start();});target.after(button);langSelect()?.addEventListener('change',render);render();}
 return Object.freeze({sync,clear,stop,isActive:()=>active,activeTheme:()=>active?theme:null});
}
