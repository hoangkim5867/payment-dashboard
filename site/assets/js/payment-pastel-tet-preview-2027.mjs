/* Ngoc Xuan V12 — Admin session only. Original artwork, no Firestore or persistence. */
const VERSION='20261207-pastel-v12';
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
// Keep all focal artwork at its original proportions. Extend the low
// painted waves with a mirrored, uniformly scaled crop of the same image.
// White margins are clipped; edges feather on the paper, never on the goat.
const SVG_NS='http://www.w3.org/2000/svg';
function drawApprovedFooter(el,art){
 const svg=el.querySelector('.pastel-footer-art'),r=el.getBoundingClientRect();
 if(!svg||!r.width||!r.height)return;
 const sw=2172,sh=724,top=221,cropH=423;
 const width=r.width/r.height*cropH,w=width<2700?sw:width;
 if(svg.dataset.layoutWidth===String(w))return;
 svg.dataset.layoutWidth=String(w);
 svg.setAttribute('viewBox','0 0 '+w+' '+cropH);
 const E=(tag,attrs={})=>{const node=document.createElementNS(SVG_NS,tag);for(const [key,value] of Object.entries(attrs))node.setAttribute(key,String(value));return node;};
 const piece=(sx,sy,pw,ph,x,y)=>{
  const clip=E('svg',{x,y,width:pw,height:ph,viewBox:sx+' '+sy+' '+pw+' '+ph,preserveAspectRatio:'xMidYMid meet',overflow:'hidden'});
  clip.append(E('image',{href:art.src,x:0,y:0,width:sw,height:sh,preserveAspectRatio:'xMidYMid meet'}));return clip;
 };
 if(w===sw){svg.replaceChildren(piece(0,top,sw,cropH,0,0));return;}
 const defs=E('defs');
 function gradient(id,vertical,stops){
  const g=E('linearGradient',{id,x1:'0%',y1:'0%',x2:vertical?'0%':'100%',y2:vertical?'100%':'0%'});
  for(const [offset,color,opacity] of stops)g.append(E('stop',{offset,'stop-color':color,'stop-opacity':opacity}));defs.append(g);
 }
 gradient('ngoc12-paper',true,[['0%','#fff',1],['10%','#fff',1],['20%','#fff7e7',1],['100%','#fff7e7',1]]);
 gradient('ngoc12-wave-fade',true,[['0%','#fff',0],['24%','#fff',1],['100%','#fff',1]]);
 gradient('ngoc12-left-fade',false,[['0%','#fff',1],['88%','#fff',1],['100%','#fff',0]]);
 gradient('ngoc12-center-fade',false,[['0%','#fff',0],['8%','#fff',1],['92%','#fff',1],['100%','#fff',0]]);
 gradient('ngoc12-right-fade',false,[['0%','#fff',0],['15%','#fff',1],['100%','#fff',1]]);
 function mask(id,g,x,y,pw,ph){
  const m=E('mask',{id,maskUnits:'userSpaceOnUse',maskContentUnits:'userSpaceOnUse',x,y,width:pw,height:ph,'mask-type':'alpha'});
  m.append(E('rect',{x,y,width:pw,height:ph,fill:'url(#'+g+')'}));defs.append(m);return 'url(#'+id+')';
 }
 const waveY=540-top,waveH=644-540,tileW=970;
 const pattern=E('pattern',{id:'ngoc12-wave',patternUnits:'userSpaceOnUse',x:0,y:waveY,width:tileW*2,height:waveH,viewBox:'0 0 '+tileW*2+' '+waveH});
 pattern.append(piece(680,540,tileW,waveH,0,0));
 const mirror=E('g',{transform:'translate('+tileW*2+' 0) scale(-1 1)'});
 mirror.append(piece(680,540,tileW,waveH,0,0));pattern.append(mirror);defs.append(pattern);
 const waveMask=mask('ngoc12-wave-mask','ngoc12-wave-fade',0,waveY,w,waveH);
 const leftX=0,centerX=(w-1080)/2,rightX=w-542;
 const focal=(sx,pw,x,id)=>{
  const group=E('g',{mask:mask('ngoc12-'+id+'-mask','ngoc12-'+id+'-fade',x,0,pw,cropH)});
  group.append(piece(sx,top,pw,cropH,x,0));return group;
 };
 const left=focal(0,690,leftX,'left'),center=focal(620,1080,centerX,'center'),right=focal(1630,542,rightX,'right');
 svg.replaceChildren(defs,E('rect',{x:0,y:0,width:w,height:cropH,fill:'url(#ngoc12-paper)'}),E('rect',{x:0,y:waveY,width:w,height:waveH,fill:'url(#ngoc12-wave)',mask:waveMask}),left,center,right);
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
  if(footer){footer.lang='vi';}
 }
 function repaint(){if(!active||!art)return;drawBand(banner,art.header);drawApprovedFooter(footer,art.footer);}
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
    const [head,foot]=await Promise.all([loadArt('header-original.webp'),loadArt('footer-approved-v11.png'),loaded]);
    // Remove only the baked lettering, retaining the original paper texture and ornament.
    art={header:removeInk(head,[[219,12,294,82],[243,92,458,34]]),footer:foot};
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
   const footerArt=document.createElementNS(SVG_NS,'svg');footerArt.setAttribute('class','pastel-footer-art');footerArt.setAttribute('preserveAspectRatio','xMidYMax meet');footerArt.setAttribute('aria-hidden','true');footer.setAttribute('aria-label','Tết 2027 · Xuân an khang · Vạn sự như ý · Phúc lộc đủ đầy');footer.append(footerArt);total.before(footer);
   active=true;pending=false;root.dataset.theme=theme;render();repaint();
   if(typeof ResizeObserver!=='undefined'){observer=new ResizeObserver(repaint);observer.observe(banner);observer.observe(footer);}else{resizeHandler=repaint;window.addEventListener('resize',resizeHandler);}
   window.dispatchEvent(new Event('resize'));
  }catch(err){if(ticket===epoch){console.warn('Ngoc Xuan preview unavailable',err);stop(true);}else link.remove();}
 }
 function sync(){if(!isAdmin()){const was=active;clear();if(was)restoreNoel();return;}if(button?.isConnected){render();return;}const target=document.getElementById('paymentHoneyPreviewBtn')||document.getElementById('themePickerWrap');if(!target)return;button=document.createElement('button');button.type='button';button.id='paymentPastelPreviewBtn';button.className='theme-picker-trigger';button.addEventListener('click',()=>{if(!isAdmin()){sync();return;}if(active)stop(true);else start();});target.after(button);langSelect()?.addEventListener('change',render);render();}
 return Object.freeze({sync,clear,stop,isActive:()=>active,activeTheme:()=>active?theme:null});
}
