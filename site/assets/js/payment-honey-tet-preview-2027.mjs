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
 const artCopy=Object.freeze({
  vi:{heading:"Tết 2027",year:"Đinh Mùi",wishes:"An Khang · Thịnh Vượng · Vạn Sự Như Ý"},
  zh:{heading:"新春 2027",year:"丁未羊年",wishes:"安康 · 兴旺 · 万事如意"},
  en:{heading:"New Year 2027",year:"Year of the Goat",wishes:"Peace · Prosperity · Best Wishes"}
 });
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
    title.querySelector("small").textContent=a.year;
    title.querySelector("strong").textContent=a.heading;
    title.querySelector(".art-banner-wish").textContent=a.wishes;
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
    const names=["header.avif","footer.avif","red.webp","paper.webp","lantern.webp","ingot.webp","blossom.webp","sheep.webp"];
    await Promise.all(names.map(name=>new Promise((resolve,reject)=>{const im=new Image();im.onload=resolve;im.onerror=reject;im.src=`assets/tet-art05-2027/${name}`;})));
    if(ticket!==epoch||!isAdmin()){if(ticket===epoch)stop(false);return;}
   }catch{if(ticket===epoch){stop(false);restoreNoel();}return;}
  }
  const link=document.createElement("link");link.id="paymentHoneyTetStyle";link.rel="stylesheet";
  link.href=next==="art"?"assets/css/payment-illustrated-tet-2027.css?v=20261207-art05-static":"assets/css/payment-honey-tet-preview-2027.css?v=20261205-honey2-selected-greatvibes-zhimangxing";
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
