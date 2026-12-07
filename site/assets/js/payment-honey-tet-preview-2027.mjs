/* Session-only preview: never touches payment data, user settings, or Firestore. */
export function createPaymentHoneyTetPreview({isAdmin,clearNoel,restoreNoel,getTheme}){
 const root=document.documentElement;
 let button=null,artButton=null,stylesheet=null,title=null,footer=null,active=false,pending=false,epoch=0,suspended=[],variant="honey";
 const theme=()=>variant==="art"?"illustrated-tet-preview":"honey-tet-preview";
 const messages=Object.freeze({
  vi:{lang:"vi",year:"TẾT NGUYÊN ĐÁN · 2027",heading:"Xuân Đinh Mùi",wishes:"Vạn sự như ý · Tài lộc dồi dào",label:"Lời chúc năm mới",on:"Tết vàng mật ong",off:"Thoát xem thử Tết",onTitle:"Xem thử Tết 2027 · Chỉ Admin",offTitle:"Trở về giao diện trước khi xem thử"},
  zh:{lang:"zh-Hans",year:"丁未 · 2027",heading:"羊年纳福",wishes:"万事顺遂 · 财源广进",label:"新春祝福",on:"蜜金新春",off:"退出新春预览",onTitle:"2027 新春预览 · 仅管理员",offTitle:"返回原主题"},
  en:{lang:"en",year:"LUNAR NEW YEAR · 2027",heading:"Year of the Goat",wishes:"Good fortune · Lasting prosperity",label:"New Year wishes",on:"Honey Gold New Year",off:"Exit New Year preview",onTitle:"2027 New Year preview · Admin only",offTitle:"Return to previous theme"}
 });
 /* Art04: same-origin raster processing, no network except existing image loads. */
 let artImages=null,artCenter=null,artFooterWidth=0;
 const artKeys=["--art-center","--art-dark-paper","--art-footer-composite","--art-kpi-1","--art-kpi-2","--art-kpi-3","--art-kpi-4"];
 const artCopy={
  vi:{heading:"Tết 2027",year:"Đinh Mùi",wishes:"An Khang · Thịnh Vượng · Vạn Sự Như Ý"},
  zh:{heading:"新春 2027",year:"丁未羊年",wishes:"安康 · 兴旺 · 万事如意"},
  en:{heading:"New Year 2027",year:"Year of the Goat",wishes:"Peace · Prosperity · Best Wishes"}
 };
 function artCanvas(w,h){const c=document.createElement("canvas");c.width=w;c.height=h;return c;}
 const artUrl=c=>'url("'+c.toDataURL("image/png")+'")';
 function artPixels(im){const c=artCanvas(im.naturalWidth,im.naturalHeight),x=c.getContext("2d",{willReadFrequently:true});x.drawImage(im,0,0);return {c,x,d:x.getImageData(0,0,c.width,c.height)};}
 function artIcon(im){
  const {c,x,d}=artPixels(im),p=d.data,bg=[253,233,198];
  for(let i=0;i<p.length;i+=4){
   const dist=Math.max(Math.abs(p[i]-bg[0]),Math.abs(p[i+1]-bg[1]),Math.abs(p[i+2]-bg[2]));
   const a=Math.max(0,Math.min(1,(dist-13)/65));
   if(a<.025){p[i+3]=0;continue;}
   for(let k=0;k<3;k++)p[i+k]=Math.max(0,Math.min(255,(p[i+k]-bg[k]*(1-a))/a));
   p[i+3]=Math.round(a*255);
  }
  x.putImageData(d,0,0);return artUrl(c);
 }
 function artPrepare(images){
  artImages=images;
  for(let i=1;i<=4;i++)root.style.setProperty("--art-kpi-"+i,artIcon(images["kpi-"+i]));
  const {c,x,d}=artPixels(images["banner-center"]),p=d.data,w=c.width,h=c.height;
  const dark=[],gold=[];
  for(let y=0;y<h;y++)for(let xx=0;xx<w;xx++){
   const j=(y*w+xx)*4,r=p[j],g=p[j+1],b=p[j+2];
   if(p[j+3]>245&&r>48&&r<125&&g<42&&b<37)dark.push([r,g,b]);
   if(xx>115&&xx<365&&y>118&&y<184&&r>185&&g>105&&b<140)gold.push([r,g,b]);
  }
  if(!dark.length||!gold.length)throw Error("Art palette unavailable");
  const pick=(arr,i,j)=>arr[((i*73856093^j*19349663)>>>0)%arr.length];
  const tile=artCanvas(128,128),tc=tile.getContext("2d"),td=tc.createImageData(128,128);
  for(let y=0;y<128;y++)for(let xx=0;xx<128;xx++)td.data.set([...pick(dark,xx,y),255],(y*128+xx)*4);
  tc.putImageData(td,0,0);root.style.setProperty("--art-dark-paper",artUrl(tile));
  // Transparent ornaments from the original center; no translated text is baked into the background.
  const clean=artCanvas(w,h),cx=clean.getContext("2d"),out=cx.createImageData(w,h),o=out.data;
  function ornament(x0,y0,x1,y1){
   for(let y=y0;y<y1;y++)for(let xx=x0;xx<x1;xx++){
    const k=(y*w+xx)*4,rr=p[k],gg=p[k+1],bb=p[k+2];
    const alpha=Math.max(0,Math.min(1,(gg-38)/60))*p[k+3]/255;
    if(alpha<.025)continue;
    o[k]=Math.min(255,Math.max(0,(rr-80*(1-alpha))/alpha));
    o[k+1]=Math.min(255,Math.max(0,(gg-6*(1-alpha))/alpha));
    o[k+2]=Math.min(255,Math.max(0,(bb-5*(1-alpha))/alpha));
    o[k+3]=Math.round(alpha*255);
   }
  }
  ornament(15,126,108,190);ornament(385,101,465,187);ornament(23,231,445,256);
  // Fill the original brush stroke row by row, preserving its irregular outer edge, not the Vietnamese lettering.
  for(let y=113;y<190;y++){
   let left=w,right=-1;
   for(let xx=106;xx<380;xx++){const k=(y*w+xx)*4;if(p[k+3]>90&&p[k]>175&&p[k+1]>103){left=Math.min(left,xx);right=Math.max(right,xx);}}
   if(right-left<4)continue;
   for(let xx=left;xx<=right;xx++){
    const k=(y*w+xx)*4,s=pick(gold,xx,y);o[k]=s[0];o[k+1]=s[1];o[k+2]=s[2];o[k+3]=Math.round(255*Math.min(1,(xx-left+1)/2,(right-xx+1)/2));
   }
  }
  cx.putImageData(out,0,0);artCenter=artUrl(clean);
  artFooter();
 }
 function artFooter(){
  if(!artImages)return;
  const width=Math.min(2400,Math.max(320,Math.round(root.clientWidth||window.innerWidth||1600)));
  if(width===artFooterWidth)return;artFooterWidth=width;
  const height=Math.round(width<=620?34:Math.min(50,Math.max(36,width*.026))),c=artCanvas(width,height),x=c.getContext("2d");
  const l=artImages["footer-left"],r=artImages["footer-right"],full=artCanvas(l.naturalWidth+r.naturalWidth,l.naturalHeight),f=full.getContext("2d");
  f.drawImage(l,0,0);f.drawImage(r,l.naturalWidth,0);
  const scale=height/155,cuts=[0,360,1135,1672],partWidths=cuts.slice(1).map((v,i)=>Math.round((v-cuts[i])*scale));
  const natural=partWidths.reduce((a,b)=>a+b,0);
  const extra=Math.max(0,width-natural),gap1=Math.floor(extra/2),gap2=extra-gap1;
  x.fillStyle="#a51f22";x.fillRect(0,0,width,height);
  if(width<natural){x.drawImage(full,0,0,1672,155,0,0,width,height);}
  else{
   let dx=0;
   const fp=f.getImageData(0,0,full.width,full.height).data;
   function gap(at,gapW){
    if(!gapW)return;
    const im=x.createImageData(gapW,height);
    for(let yy=0;yy<height;yy++)for(let xx=0;xx<gapW;xx++){
     const t=xx/Math.max(1,gapW-1),curve=Math.sin(t*Math.PI)*1.6*Math.sin(t*Math.PI*2);
     const sy=Math.max(0,Math.min(154,Math.round((yy+curve)/scale)));
     const px=Math.max(0,Math.min(1671,at+(((xx*17+yy*11)%5)-2)));
     const k=(sy*1672+px)*4,d=(yy*gapW+xx)*4;
     for(let z=0;z<3;z++)im.data[d+z]=fp[k+z];
     im.data[d+3]=255;
    }
    x.putImageData(im,dx,0);dx+=gapW;
   }
   for(let i=0;i<3;i++){x.drawImage(full,cuts[i],0,cuts[i+1]-cuts[i],155,dx,0,partWidths[i],height);dx+=partWidths[i];if(i<2)gap(cuts[i+1],i===0?gap1:gap2);}
  }
  root.style.setProperty("--art-footer-composite",artUrl(c));
 }
 function artResize(){if(active&&variant==="art")artFooter();}
 function artClear(){window.removeEventListener("resize",artResize);for(const k of artKeys)root.style.removeProperty(k);artImages=null;artCenter=null;artFooterWidth=0;}
 const languageSelect=()=>document.getElementById("languageSelect");
 const copy=()=>messages[languageSelect()?.value]||messages[root.lang?.split("-")[0]]||messages.vi;
 function render(){
  const c=copy();
  if(button){
   button.textContent=active&&variant==="honey"?c.off:c.on;
   button.title=active&&variant==="honey"?c.offTitle:c.onTitle;
   button.disabled=pending;
   button.setAttribute("aria-pressed",String(active&&variant==="honey"));
  }
  if(artButton){
   const lang=languageSelect()?.value||"vi";
   artButton.textContent=active&&variant==="art"?c.off:({vi:"Tết Mèo Rước Lộc",zh:"新春猫咪",en:"Lucky Cats 2027"}[lang]||"Tết Mèo Rước Lộc");
   artButton.title=active&&variant==="art"?c.offTitle:c.onTitle;
   artButton.disabled=pending;
   artButton.setAttribute("aria-pressed",String(active&&variant==="art"));
  }
  if(title){
   title.lang=c.lang;
   if(variant==="art"){
    const lang=languageSelect()?.value||"vi",a=artCopy[lang]||artCopy.vi;
    title.dataset.artTranslated=String(lang==="zh"||lang==="en");
    title.querySelector("small").textContent=a.year;
    title.querySelector("strong").textContent=a.heading;
    title.querySelector(".art-banner-wish").textContent=a.wishes;
    if(lang==="zh"||lang==="en")root.style.setProperty("--art-center",artCenter);
    else root.style.removeProperty("--art-center");
   }else{
    title.querySelector("small").textContent=c.year;
    title.querySelector("strong").textContent=c.heading;
   }
  }
  if(footer){
   footer.lang=variant==="art"?"vi":c.lang;
   footer.setAttribute("aria-label",variant==="art"?"Lời chúc năm mới":c.label);
   footer.querySelector(".honey-footer-content strong").textContent=variant==="art"?"Tài lộc rộn ràng · Cả năm vui vẻ":c.wishes;
  }
 }
 function stop(restore=false){
  epoch++;pending=false;const was=active;active=false;
  if(was&&root.dataset.theme===theme())root.dataset.theme=getTheme()||"corporate";
  stylesheet?.remove();stylesheet=null;title?.remove();title=null;footer?.remove();footer=null;
  if(variant==="art")artClear();
  for(const [sheet,disabled] of suspended)sheet.disabled=disabled;
  suspended=[];
  if(was&&restore)restoreNoel();
  if(was)window.dispatchEvent(new Event("resize"));
  render();
 }
 function clear(){languageSelect()?.removeEventListener("change",render);stop(false);button?.remove();button=null;artButton?.remove();artButton=null;}
 async function start(next="honey"){
  if(!isAdmin()||pending)return;
  if(active)stop(false);
  variant=next;
  const brand=document.querySelector(".modern-app-header .brand-block");
  const totalBar=document.getElementById("paymentLiveTotalBar");if(!brand||!totalBar)return;
  const ticket=++epoch;pending=true;render();
  if(next==="art"){
   try{
    const names=["banner-left","banner-center","banner-right","footer-left","footer-right","card-frame","red-paper","cream-paper","kpi-1","kpi-2","kpi-3","kpi-4"];
    const entries=await Promise.all(names.map(name=>new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve([name,im]);im.onerror=reject;im.src=`assets/tet-illustrated-2027/${name}.webp`;})));
    if(ticket!==epoch||!isAdmin())return;
    artPrepare(Object.fromEntries(entries));
   }catch{if(ticket===epoch){stop(false);restoreNoel();}return;}
  }
  const link=document.createElement("link");link.id="paymentHoneyTetStyle";link.rel="stylesheet";
  link.href=next==="art"?"assets/css/payment-illustrated-tet-2027.css?v=20261207-art04-compact":"assets/css/payment-honey-tet-preview-2027.css?v=20261205-honey2-selected-greatvibes-zhimangxing";
  stylesheet=link;
  link.onload=()=>{
   if(ticket!==epoch||!isAdmin()){link.remove();if(stylesheet===link)stop(false);return;}
   clearNoel();
   suspended=["paymentChaletStyle","paymentWinterPastelStyle"].map(id=>document.getElementById(id)).filter(Boolean).map(sheet=>[sheet,sheet.disabled]);
   for(const [sheet] of suspended)sheet.disabled=true;
   title=document.createElement("div");title.className="honey-tet-title";
   
   const top=document.createElement("small");
   const heading=document.createElement("strong");
   title.append(top,heading);if(next==="art"){const wish=document.createElement("span");wish.className="art-banner-wish";title.append(wish);}brand.append(title);
   footer=document.createElement("footer");footer.id="paymentHoneyTetFooter";
   const wave=document.createElement("div");wave.className="honey-footer-wave";wave.setAttribute("aria-hidden","true");
   const content=document.createElement("div");content.className="honey-footer-content";
   const flower=()=>{const el=document.createElement("span");el.className="honey-footer-flower";el.setAttribute("aria-hidden","true");return el;};
   
   const wishes=document.createElement("strong");
   content.append(flower(),wishes,flower());footer.append(wave,content);totalBar.before(footer);
   active=true;pending=false;root.dataset.theme=theme();
   if(next==="art")window.addEventListener("resize",artResize);
   render();window.dispatchEvent(new Event("resize"));
  };
  link.onerror=()=>{if(ticket===epoch){stop(false);restoreNoel();}else link.remove();};
  document.head.append(link);
 }
 function sync(){
  if(!isAdmin()){const was=active;clear();if(was)restoreNoel();return;}
  if(button?.isConnected&&artButton?.isConnected){render();return;}
  const target=document.getElementById("themePickerWrap");if(!target)return;
  button=document.createElement("button");button.type="button";button.id="paymentHoneyPreviewBtn";button.className="theme-picker-trigger";
  button.addEventListener("click",()=>{if(!isAdmin()){sync();return;}if(active&&variant==="honey")stop(true);else start("honey");});
  artButton=document.createElement("button");artButton.type="button";artButton.id="paymentIllustratedPreviewBtn";artButton.className="theme-picker-trigger";
  artButton.addEventListener("click",()=>{if(!isAdmin()){sync();return;}if(active&&variant==="art")stop(true);else start("art");});
  target.after(button,artButton);languageSelect()?.addEventListener("change",render);render();
 }
 return Object.freeze({sync,clear,isActive:()=>active,activeTheme:()=>active?theme():null});
}
