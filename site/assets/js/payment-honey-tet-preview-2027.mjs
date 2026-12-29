/* Session-only preview: never touches payment data, user settings, or Firestore. */
// Fail closed when the table reaches the greeting or geometry is unavailable.
export function hasHoneyGreetingSpace(tableRect,footerRect,viewportHeight){
 return !!(tableRect&&footerRect&&tableRect.width>0&&tableRect.height>0&&footerRect.height>0&&footerRect.top>=0&&footerRect.bottom<=viewportHeight+1&&tableRect.bottom+12<=footerRect.top);
}
export function createPaymentHoneyTetPreview({isAdmin,canUseTheme=isAdmin,clearNoel,restoreNoel,getTheme}){
 const root=document.documentElement;
 let button=null,stylesheet=null,title=null,footer=null,active=false,pending=false,epoch=0,suspended=[],controls=null,header=null;
 const theme="honey-tet-preview";
 let stopGreetingWatch=null,stopOptions=null;
 function watchGreeting(totalBar){
  const table=document.getElementById("paymentTable"),body=document.getElementById("paymentBody");
  if(!footer||!table||!body)return;
  const currentFooter=footer;
  // Theme-only display tint. Preserve the exact saved highlight and restore
  // the original inline paint on exit; no changes to the payment model.
  const markedPaint=new WeakMap();
  const mixSupported=typeof CSS!=="undefined"&&CSS.supports("background","color-mix(in srgb,#fff 67%,transparent)");
  function softenMarked(){
   if(!mixSupported)return;
   for(const cell of body.querySelectorAll("tr[data-payment-highlight] > td")){
    const original=cell.style.getPropertyValue("background"),priority=cell.style.getPropertyPriority("background");
    const previous=markedPaint.get(cell);
    if(previous&&original===previous.applied)continue;
    if(!original||!CSS.supports("color",original)||priority!=="important")continue;
    cell.style.setProperty("background", "color-mix(in srgb,"+original+" var(--honey-mark-opacity,100%),transparent)",priority);
    markedPaint.set(cell,{original,priority,applied:cell.style.getPropertyValue("background")});
   }
  }
  function restoreMarked(){
   for(const cell of body.querySelectorAll("tr[data-payment-highlight] > td")){
    const saved=markedPaint.get(cell);
    if(saved&&cell.style.getPropertyValue("background")===saved.applied)cell.style.setProperty("background",saved.original,saved.priority);
   }
   table.removeAttribute("data-honey-scrolled");
  }
  let frame=0,disposed=false;
  const check=()=>{
   frame=0;if(disposed||!active||footer!==currentFooter)return;
   table.toggleAttribute("data-honey-scrolled",Math.abs(table.closest(".table-wrap")?.scrollLeft||0)>1);
   const show=hasHoneyGreetingSpace(table.getBoundingClientRect(),currentFooter.getBoundingClientRect(),window.innerHeight);
   currentFooter.style.visibility=show?"visible":"hidden";
  };
  const schedule=()=>{if(!disposed&&!frame)frame=window.requestAnimationFrame(check);};
  const resize=typeof ResizeObserver==="function"?new ResizeObserver(schedule):null;
  for(const el of [table,body,table.closest(".table-wrap"),totalBar,currentFooter,header].filter(Boolean))resize?.observe(el);
  const mutation=typeof MutationObserver==="function"?new MutationObserver(()=>{softenMarked();schedule();}):null;
  mutation?.observe(body,{childList:true,subtree:true});
  window.addEventListener("resize",schedule);document.addEventListener("scroll",schedule,{capture:true,passive:true});
  softenMarked();schedule();
  stopGreetingWatch=()=>{disposed=true;restoreMarked();if(frame)window.cancelAnimationFrame(frame);resize?.disconnect();mutation?.disconnect();window.removeEventListener("resize",schedule);document.removeEventListener("scroll",schedule,true);};
 }
 const messages=Object.freeze({
  vi:{lang:"vi",year:"TẾT NGUYÊN ĐÁN · 2027",heading:"Xuân Đinh Mùi",wishes:"Vạn sự như ý · Tài lộc dồi dào",label:"Lời chúc năm mới",on:"Tết vàng mật ong",off:"Về giao diện cơ bản",onTitle:"Chọn giao diện Tết 2027",offTitle:"Trở về giao diện trước khi xem thử"},
  zh:{lang:"zh-Hans",year:"丁未 · 2027",heading:"羊年纳福",wishes:"万事顺遂 · 财源广进",label:"新春祝福",on:"蜜金新春",off:"返回基本主题",onTitle:"选择2027新春主题",offTitle:"返回原主题"},
  en:{lang:"en",year:"LUNAR NEW YEAR · 2027",heading:"Year of the Goat",wishes:"Good fortune · Lasting prosperity",label:"New Year wishes",on:"Honey Gold New Year",off:"Return to basic theme",onTitle:"Choose 2027 New Year theme",offTitle:"Return to previous theme"}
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
 function stop(restore=false){
  epoch++;pending=false;const was=active;active=false;
  stopGreetingWatch?.();stopGreetingWatch=null;stopOptions?.();stopOptions=null;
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
  if(!canUseTheme()||active||pending)return;
  const brand=document.querySelector(".modern-app-header .brand-block");
  const totalBar=document.getElementById("paymentLiveTotalBar");if(!brand||!totalBar)return;
  const ticket=++epoch;pending=true;render();
  const link=document.createElement("link");link.id="paymentHoneyTetStyle";link.rel="stylesheet";
  link.href="assets/css/payment-honey-tet-preview-2027.css?v=20261214-honey-header-glass";
  stylesheet=link;
  link.onload=()=>{
   if(ticket!==epoch||!canUseTheme()){link.remove();if(stylesheet===link)stop(false);return;}
   clearNoel();
   header=brand.closest('.modern-app-header');
   controls=document.createElement('button');controls.type='button';controls.className='honey-controls-toggle';controls.setAttribute('aria-expanded','false');
   const optionsAbort=new AbortController();stopOptions=()=>optionsAbort.abort();const panel=header.querySelector('.modern-header-right');const setOptionsOpen=open=>{header.toggleAttribute('data-honey-controls-open',open);controls.setAttribute('aria-expanded',String(open));if(!open)panel?.querySelector('#headerUserMenu')?.classList.remove('show');};controls.addEventListener('click',()=>setOptionsOpen(!header.hasAttribute('data-honey-controls-open')),{signal:optionsAbort.signal});document.addEventListener('pointerdown',e=>{if(header.hasAttribute('data-honey-controls-open')&&!controls.contains(e.target)&&!panel?.contains(e.target))setOptionsOpen(false);},{signal:optionsAbort.signal});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&header.hasAttribute('data-honey-controls-open')){setOptionsOpen(false);controls.focus();}},{signal:optionsAbort.signal});
   header.append(controls);
   suspended=["paymentChaletStyle","paymentWinterPastelStyle"].map(id=>document.getElementById(id)).filter(Boolean).map(sheet=>[sheet,sheet.disabled]);
   for(const [sheet] of suspended)sheet.disabled=true;
   title=document.createElement("div");title.className="honey-tet-title";
   
   const top=document.createElement("small");
   const heading=document.createElement("strong");
   title.append(top,heading);brand.append(title);
   footer=document.createElement("footer");footer.id="paymentHoneyTetFooter";footer.style.visibility="hidden";
   const content=document.createElement("div");content.className="honey-footer-content";
   
   const wishes=document.createElement("strong");
   content.append(wishes);footer.append(content);totalBar.before(footer);
   active=true;pending=false;root.dataset.theme=theme;
   render();watchGreeting(totalBar);window.dispatchEvent(new Event("resize"));
  };
  link.onerror=()=>{if(ticket===epoch)stop(false);else link.remove();};
  document.head.append(link);
 }
 function sync(){
  if(!canUseTheme()){const was=active;clear();if(was)restoreNoel();return;}
  if(button?.isConnected){render();return;}
  const target=document.getElementById("themePickerWrap");if(!target)return;
  button=document.createElement("button");button.type="button";button.id="paymentHoneyPreviewBtn";button.className="theme-picker-trigger";
  button.addEventListener("click",()=>{if(!canUseTheme()){sync();return;}if(active)stop(true);else start();});
  target.after(button);languageSelect()?.addEventListener("change",render);render();
 }
 return Object.freeze({sync,clear,isActive:()=>active});
}
