/* Ngoc Xuan V9 — Admin session only. Original artwork, no Firestore or persistence. */
const VERSION='20261207-pastel-v9-descending-left-wave';
const ASSET_DIR=new URL('../tet-pastel-2027/',import.meta.url);
const COPY={
 vi:{lang:'vi',on:'Tết Ngọc Xuân',off:'Thoát xem thử Tết',heading:'Tết 2027',subtitle:'Xuân mới an vui, khởi đầu hanh thông',footerWishes:['Xuân an khang','Vạn sự như ý','Phúc lộc đủ đầy']},
 zh:{lang:'zh-Hans',on:'玉春主题',off:'退出新春预览',heading:'丁未新春 · 2027',subtitle:'新春纳福，万事顺遂',footerWishes:['新春安康','万事如意','福禄满堂']},
 en:{lang:'en',on:'Jade Spring preview',off:'Exit New Year preview',heading:'Spring 2027',subtitle:'A joyful spring, a prosperous beginning',footerWishes:['Peace and joy','Good fortune','Abundant blessings']}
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
function cleanApprovedFooter(img){
 const W=2112,H=704,cv=document.createElement('canvas');cv.width=W;cv.height=H;
 const ctx=cv.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0,W,H);
 // Inpaint the central text by interpolating the original paper rows on
 // either side of each text zone; leave painted waves and animals untouched.
 for(const [x,y,w,h] of [[890,357,365,103],[652,461,830,46],[752,509,623,57]]){
  const id=ctx.getImageData(x,y,w,h),above=ctx.getImageData(x,y-5,w,1).data,below=ctx.getImageData(x,y+h+4,w,1).data;
  for(let yy=0;yy<h;yy++)for(let xx=0;xx<w;xx++){
   const k=(yy*w+xx)*4,q=xx*4,t=(yy+1)/(h+1);
   const a=Math.min(1,(xx+1)/6,(w-xx)/6,(yy+1)/5,(h-yy)/5);
   for(let ch=0;ch<3;ch++)id.data[k+ch]=Math.round(id.data[k+ch]*(1-a)+(above[q+ch]*(1-t)+below[q+ch]*t)*a);
  }ctx.putImageData(id,x,y);
 }
 // Locate the original gold upper contour per column. This follows the
 // artist's actual wave, rather than inventing another sinusoid.
 const id=ctx.getImageData(0,0,W,H),d=id.data,edge=[];
 for(let x=0;x<W;x++){
  let hit=-1;
  for(let y=270;y<425;y++){
   const i=(y*W+x)*4,r=d[i],g=d[i+1],b=d[i+2];
   if(r>150&&r-b>65&&g-b>20&&r-g>12){hit=y;break;}
  }
  edge.push(hit);
 }
 let last=350;for(let x=0;x<W;x++){if(edge[x]>=0)last=edge[x];else edge[x]=last;}
 const smooth=edge.map((v,x)=>{let sum=0,n=0;for(let k=-5;k<=5;k++){const z=x+k;if(z>=0&&z<W){sum+=edge[z];n++;}}return sum/n;});
 // The original painting has a second high paper crest behind the blossom.
 // Flatten only that paper crest, not the flower or the colored lower waves.
 const rightStart=1632,join=smooth[rightStart],ramp=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
 for(let x=0;x<W;x++)for(let y=0;y<H;y++){
  const k=(y*W+x)*4;
  let a=Math.max(0,Math.min(1,(y-smooth[x]+1)/3));
  if(x>=rightStart){
   const t=(x-rightStart)/(W-rightStart);
   // A gently rising, nearly level contour, tangent to the preceding band.
   const cut=join-9*ramp(t);
   const paper=ramp((y-cut+1.5)/4.5);
   if(paper<a){
    const r=d[k],g=d[k+1],b=d[k+2];
    // Preserve pink petals and the dark branch outside the paper contour,
    // excluding the old ochre outline and pale peach paper.
    const pink=ramp((r-g-16)/18)*ramp((b-g+12)/14);
    const branch=ramp((174-r)/32)*ramp((150-g)/32)*ramp((r-g-5)/10);
    const floral=ramp((x-1790)/85)*Math.max(pink,branch);
    a=Math.max(a*paper,a*floral);
   }
  }
  d[k+3]=Math.round(255*a);
 }
 // Re-shape only the thin painted rim above the goat, not the goat itself.
 // The existing illustration starts low and arches upward. Start at the
 // upper-left edge instead, then descend continuously into the original slope.
 // Carry the original gold pigment and watercolor texture along the new
 // contour by resampling the top strip; never draw a separate border.
 const original=new Uint8ClampedArray(d),leftJoin=365,topStart=289;
 const endY=Math.max(topStart+1,smooth[leftJoin]),delta=endY-topStart;
 const endSlope=Math.max(0,Math.min(2.4,((smooth[leftJoin+10]-smooth[leftJoin-10])/20)*leftJoin/delta));
 const startSlope=Math.min(.32,3-endSlope);
 const contour=smooth.slice();
 for(let x=0;x<leftJoin;x++){
  const t=x/leftJoin,t2=t*t,t3=t2*t;
  const target=topStart+delta*((-2*t3+3*t2)+(t3-2*t2+t)*startSlope+(t3-t2)*endSlope);
  const oldEdge=smooth[x],anchor=oldEdge+25;
  const cut=Math.min(target,anchor-4);
  contour[x]=cut;
  for(let y=0;y<Math.ceil(anchor);y++){
   const k=(y*W+x)*4;
   if(y<cut-3){d[k+3]=0;continue;}
   const sourceY=y<cut?oldEdge+(y-cut):oldEdge+(y-cut)*(anchor-oldEdge)/(anchor-cut);
   const q=Math.max(0,Math.min(H-1,sourceY)),y0=Math.floor(q),y1=Math.min(H-1,y0+1),f=q-y0;
   const a=(y0*W+x)*4,b=(y1*W+x)*4;
   for(let ch=0;ch<4;ch++)d[k+ch]=Math.round(original[a+ch]*(1-f)+original[b+ch]*f);
  }
 }
 ctx.putImageData(id,0,0);
 // Retain the actual cutout contour so the center can be warped once to a smooth profile.
 cv.pastelPaperEdge=contour;
 return cv;
}
// Paint the brocade behind the paper so the goat, blossoms and lettering stay in front.
function drawCloudRim(ctx,width,heightAt,scale){
 const motifs=Math.max(6,Math.round(width/(62*scale)));
 const span=width/motifs;
 ctx.save();
 ctx.globalCompositeOperation='destination-over';
 ctx.lineJoin='round';
 ctx.lineCap='round';
 for(let i=-1;i<motifs;i++){
  const start=(i+.48)*span;
  // Map every control point to the rim so the curls follow its local slope.
  const point=(u,v)=>{
   const x=start+u*span;
   const y=heightAt(Math.max(0,Math.min(width,x)));
   return [x,y+v*Math.min(scale,Math.max(0,(y-1)/11))];
  };
  const curve=(...p)=>ctx.bezierCurveTo(...point(p[0],p[1]),...point(p[2],p[3]),...point(p[4],p[5]));
  ctx.beginPath();ctx.moveTo(...point(0,.5));
  curve(.10,.5,.14,-1,.21,-4);
  curve(.25,-6,.31,-6.5,.35,-5);
  curve(.39,-11,.54,-12,.61,-7.5);
  curve(.67,-9,.75,-6.5,.76,-4);
  curve(.81,-1,.88,.5,1,.5);
  ctx.lineTo(...point(1,4));ctx.lineTo(...point(0,4));ctx.closePath();
  ctx.fillStyle='#ffebcf';ctx.strokeStyle='#d9ae7b';ctx.lineWidth=.85*scale;ctx.fill();ctx.stroke();
  ctx.beginPath();ctx.moveTo(...point(.22,-1));
  curve(.34,-1,.39,-2.5,.42,-5);
  curve(.46,-8,.55,-8,.55,-5.5);
  curve(.55,-4,.52,-3.8,.50,-4.3);
  ctx.strokeStyle='#dbb488';ctx.lineWidth=.8*scale;ctx.stroke();
 }
 ctx.restore();
}
function drawFooter(el,art){
 const canvas=el.querySelector('canvas'),r=el.getBoundingClientRect();if(!r.width||!r.height)return;
 const w=r.width,h=r.height,dpr=Math.min(window.devicePixelRatio||1,2);
 canvas.width=Math.ceil(w*dpr);canvas.height=Math.ceil(h*dpr);
 const ctx=canvas.getContext('2d');if(!ctx)return;
 ctx.setTransform(dpr,0,0,dpr,0,0);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.clearRect(0,0,w,h);
 // Keep the V9 goat exactly as before. Only the right blossom end is
 // reduced proportionally, with its base anchored to the same bottom.
 const sy=286,sh=385,sw=2112,lSrc=520,rSrc=480;
 const s=Math.min(h/sh,w/sw),leftH=sh*s,L=lSrc*s;
 const band=el.querySelector('.pastel-band-measure')?.getBoundingClientRect().height||80;
 const centerH=Math.min(h,band+16);
 const rightH=Math.min(leftH,centerH+10);
 const rightScale=rightH/sh,R=rSrc*rightScale,mid=Math.max(1,w-L-R);
 ctx.drawImage(art,0,sy,lSrc,sh,0,h-leftH,L,leftH);
 ctx.drawImage(art,sw-rSrc,sy,rSrc,sh,w-R,h-rightH,R,rightH);
 // One continuous visible contour, not a second height curve laid over the
 // source painting's already curved paper edge. Both illustrated ends remain
 // native-ratio, and only the paper between them is vertically remapped.
 const edge=art.pastelPaperEdge;
 const edgeAt=x=>{x=Math.max(0,Math.min(sw-1,x));const i=Math.floor(x),f=x-i;return edge[i]*(1-f)+edge[Math.min(i+1,sw-1)]*f;};
 const leftY=h-leftH+(edgeAt(lSrc)-sy)*s;
 const rightY=h-rightH+(edgeAt(sw-rSrc)-sy)*rightScale;
 const valley=Math.max(leftY,rightY,h-centerH*.84);
 const descend=.34,ascend=.77;
 const hermite=(a,b,t,m0,m1)=>{const t2=t*t,t3=t2*t;return (2*t3-3*t2+1)*a+(t3-2*t2+t)*m0+(-2*t3+3*t2)*b+(t3-t2)*m1;};
 const leftSlope=Math.max(0,Math.min(3*(valley-leftY),((edgeAt(lSrc)-edgeAt(lSrc-24))/24)*mid*descend));
 const target=t=>t<descend?hermite(leftY,valley,t/descend,leftSlope,0):t>ascend?hermite(valley,rightY,(t-ascend)/(1-ascend),0,0):valley;
 const count=Math.max(1,Math.ceil(mid/1.5));
 for(let i=0;i<count;i++){
  const t=i/count,t1=(i+1)/count,u=(t+t1)/2;
  const sx=lSrc+(sw-lSrc-rSrc)*t,ss=(sw-lSrc-rSrc)*(t1-t);
  const dx=L+mid*t,dw=mid*(t1-t);
  // Align the actual painted paper edge to the continuous curve while
  // anchoring the original lower waves to the bottom of the footer.
  const dh=(h-target(u))*sh/Math.max(1,sy+sh-edgeAt(sx+ss/2));
  ctx.drawImage(art,sx,sy,ss,sh,dx,h-dh,dw+.15,dh);
 }
 const rimY=x=>{
  if(x<L)return h-leftH+(edgeAt(x/s)-sy)*s;
  if(x<=w-R)return target((x-L)/mid);
  const t=(x-w+R)/R;
  const cut=edgeAt(sw-rSrc)-9*t*t*(3-2*t);
  return h-rightH+(Math.max(cut,edgeAt(sw-rSrc+t*rSrc))-sy)*rightScale;
 };
 drawCloudRim(ctx,w,rimY,Math.min(1.25,Math.max(.62,w/1440)));
 // Preserve the original V9 text alignment, independent of the smaller blossom.
 const originalR=rSrc*s;
 el.style.setProperty('--pastel-copy-left',(L+8)+'px');
 el.style.setProperty('--pastel-copy-width',Math.max(30,w-L-originalR-16)+'px');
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
  if(footer){footer.lang=c.lang;footer.setAttribute('aria-label',c.footerWishes.join(' · '));footer.querySelectorAll('.pastel-footer-wish').forEach((el,i)=>{el.textContent=c.footerWishes[i].normalize('NFC');});}
 }
 function repaint(){if(!active||!art)return;drawBand(banner,art.header);drawFooter(footer,art.footer);}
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
    const [head,foot]=await Promise.all([loadArt('header-original.webp'),loadArt('footer-approved-v9.png'),loaded]);
    // Remove only the baked lettering, retaining the original paper texture and ornament.
    art={header:removeInk(head,[[219,12,294,82],[243,92,458,34]]),footer:cleanApprovedFooter(foot)};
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
