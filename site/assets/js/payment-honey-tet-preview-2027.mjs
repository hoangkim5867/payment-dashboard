/* Session-only preview: never touches payment data, user settings, or Firestore. */
export function createPaymentHoneyTetPreview({isAdmin,clearNoel,restoreNoel,getTheme}){
 const root=document.documentElement;
 let button=null,stylesheet=null,title=null,footer=null,active=false,pending=false,epoch=0,suspended=[],controls=null,header=null;
 const theme="honey-tet-preview";
 const messages=Object.freeze({
  vi:{lang:"vi",year:"TẾT NGUYÊN ĐÁN · 2027",heading:"Xuân Đinh Mùi",wishes:"Vạn sự như ý · Tài lộc dồi dào",label:"Lời chúc năm mới",on:"Tết vàng mật ong",off:"Thoát xem thử Tết",onTitle:"Xem thử Tết 2027 · Chỉ Admin",offTitle:"Trở về giao diện trước khi xem thử"},
  zh:{lang:"zh-Hans",year:"丁未 · 2027",heading:"羊年纳福",wishes:"万事顺遂 · 财源广进",label:"新春祝福",on:"蜜金新春",off:"退出新春预览",onTitle:"2027 新春预览 · 仅管理员",offTitle:"返回原主题"},
  en:{lang:"en",year:"LUNAR NEW YEAR · 2027",heading:"Year of the Goat",wishes:"Good fortune · Lasting prosperity",label:"New Year wishes",on:"Honey Gold New Year",off:"Exit New Year preview",onTitle:"2027 New Year preview · Admin only",offTitle:"Return to previous theme"}
 });
 const languageSelect=()=>document.getElementById("languageSelect");
 const copy=()=>messages[languageSelect()?.value]||messages[root.lang?.split("-")[0]]||messages.vi;
 function render(){
  const c=copy();
  if(controls){controls.textContent=c.lang==='vi'?'⚙ Tùy chọn':c.lang==='zh-Hans'?'⚙ 设置':'⚙ Options';}
  if(button){
   button.textContent=active?c.off:c.on;
   button.title=active?c.offTitle:c.onTitle;
   button.disabled=pending;
   button.setAttribute("aria-pressed",String(active));
  }
  if(title){
   title.lang=c.lang;
   title.querySelector("small").textContent=c.year;
   title.querySelector("strong").textContent=c.heading;
  }
  if(footer){
   footer.lang=c.lang;
   footer.setAttribute("aria-label",c.label);
   footer.querySelector(".honey-footer-content strong").textContent=c.wishes;
  }
 }
 const clickFlowers=new Set();
 function clearClickFlowers(){
  for(const flower of clickFlowers){for(const animation of flower.getAnimations())animation.cancel();flower.remove();}
  clickFlowers.clear();
 }
 function bloomOnClick(event){
  if(!active||root.dataset.theme!==theme||!isAdmin()||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const target=event.target instanceof Element?event.target.closest('.data-first-topbar .project-workspace-tab,.data-first-topbar .enterprise-actions :is(#addPaymentBtn,#pasteExcelBtn,#exportExcelBtn,#columnSettingsBtn,#hiddenRowsToggleBtn,#toolsMenuBtn,.enterprise-bulk-trigger)'):null;
  if(!target||target.matches(':disabled,[aria-disabled="true"]'))return;
  const source=footer?.querySelector('.honey-footer-flower');if(!source||typeof Element.prototype.animate!=='function')return;
  const art=getComputedStyle(source).backgroundImage,rect=target.getBoundingClientRect();if(!art||art==='none'||!rect.width||!rect.height)return;
  clearClickFlowers();
  const size=16;
  const flower=document.createElement('span');flower.className='honey-click-bloom';flower.setAttribute('aria-hidden','true');
  const left=Math.max(0,Math.min(window.innerWidth-size,rect.right-4));
  const top=Math.max(0,rect.top-size-2);
  Object.assign(flower.style,{position:'fixed',left:left+'px',top:top+'px',width:size+'px',height:size+'px',backgroundImage:art,backgroundSize:'contain',backgroundRepeat:'no-repeat',pointerEvents:'none',zIndex:'99989',transformOrigin:'center'});
  document.body.append(flower);clickFlowers.add(flower);
  const animation=flower.animate([{opacity:0,transform:'scale(.15) rotate(-25deg)'},{opacity:1,transform:'scale(1) rotate(0deg)',offset:.38},{opacity:1,transform:'scale(1)',offset:.60},{opacity:0,transform:'translateY(-4px) scale(.7)'}],{duration:560,easing:'ease-out',fill:'both'});
  const remove=()=>{flower.remove();clickFlowers.delete(flower);};animation.onfinish=remove;animation.oncancel=remove;
 }
 function stop(restore=false){
  document.removeEventListener("click",bloomOnClick,true);clearClickFlowers();
  epoch++;pending=false;const was=active;active=false;
  if(was&&root.dataset.theme===theme)root.dataset.theme=getTheme()||"corporate";
  controls?.remove();controls=null;header?.removeAttribute('data-honey-controls-open');header=null;
  stylesheet?.remove();stylesheet=null;title?.remove();title=null;footer?.remove();footer=null;
  for(const [sheet,disabled] of suspended)sheet.disabled=disabled;
  suspended=[];
  if(was&&restore)restoreNoel();
  if(was)window.dispatchEvent(new Event("resize"));
  render();
 }
 function clear(){languageSelect()?.removeEventListener("change",render);stop(false);button?.remove();button=null;}
 function start(){
  if(!isAdmin()||active||pending)return;
  const brand=document.querySelector(".modern-app-header .brand-block");
  const totalBar=document.getElementById("paymentLiveTotalBar");if(!brand||!totalBar)return;
  const ticket=++epoch;pending=true;render();
  const link=document.createElement("link");link.id="paymentHoneyTetStyle";link.rel="stylesheet";
  link.href="assets/css/payment-honey-tet-preview-2027.css?v=20261208-honey-plaque-small-bloom";
  stylesheet=link;
  link.onload=()=>{
   if(ticket!==epoch||!isAdmin()){link.remove();if(stylesheet===link)stop(false);return;}
   clearNoel();
   header=brand.closest('.modern-app-header');
   controls=document.createElement('button');controls.type='button';controls.className='honey-controls-toggle';controls.setAttribute('aria-expanded','false');
   controls.addEventListener('click',()=>{const open=!header.hasAttribute('data-honey-controls-open');header.toggleAttribute('data-honey-controls-open',open);controls.setAttribute('aria-expanded',String(open));});
   controls.addEventListener('keydown',e=>{if(e.key==='Escape'){header.removeAttribute('data-honey-controls-open');controls.setAttribute('aria-expanded','false');controls.focus();}});
   header.append(controls);
   suspended=["paymentChaletStyle","paymentWinterPastelStyle"].map(id=>document.getElementById(id)).filter(Boolean).map(sheet=>[sheet,sheet.disabled]);
   for(const [sheet] of suspended)sheet.disabled=true;
   title=document.createElement("div");title.className="honey-tet-title";
   
   const top=document.createElement("small");
   const heading=document.createElement("strong");
   title.append(top,heading);brand.append(title);
   footer=document.createElement("footer");footer.id="paymentHoneyTetFooter";
   const wave=document.createElement("div");wave.className="honey-footer-wave";wave.setAttribute("aria-hidden","true");
   const content=document.createElement("div");content.className="honey-footer-content";
   const flower=()=>{const el=document.createElement("span");el.className="honey-footer-flower";el.setAttribute("aria-hidden","true");return el;};
   
   const wishes=document.createElement("strong");
   content.append(flower(),wishes,flower());footer.append(wave,content);totalBar.before(footer);
   active=true;pending=false;root.dataset.theme=theme;
   document.addEventListener("click",bloomOnClick,true);
   render();window.dispatchEvent(new Event("resize"));
  };
  link.onerror=()=>{if(ticket===epoch)stop(false);else link.remove();};
  document.head.append(link);
 }
 function sync(){
  if(!isAdmin()){const was=active;clear();if(was)restoreNoel();return;}
  if(button?.isConnected){render();return;}
  const target=document.getElementById("themePickerWrap");if(!target)return;
  button=document.createElement("button");button.type="button";button.id="paymentHoneyPreviewBtn";button.className="theme-picker-trigger";
  button.addEventListener("click",()=>{if(!isAdmin()){sync();return;}if(active)stop(true);else start();});
  target.after(button);languageSelect()?.addEventListener("change",render);render();
 }
 return Object.freeze({sync,clear,isActive:()=>active});
}
