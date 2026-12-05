/* Session-only preview: never touches payment data, user settings, or Firestore. */
export function createPaymentHoneyTetPreview({isAdmin,clearNoel,restoreNoel,getTheme}){
 const root=document.documentElement;
 let button=null,stylesheet=null,title=null,headerArt=null,footer=null,active=false,pending=false,epoch=0,suspended=[];
 const theme="honey-tet-preview";
 function render(){
  if(!button)return;
  button.textContent=active?"Thoát xem thử Tết":"Tết vàng mật ong";
  button.title=active?"Trở về giao diện trước khi xem thử":"Xem thử Tết 2027 · Chỉ Admin";
  button.disabled=pending;
  button.setAttribute("aria-pressed",String(active));
 }
 function stop(restore=false){
  epoch++;pending=false;const was=active;active=false;
  if(was&&root.dataset.theme===theme)root.dataset.theme=getTheme()||"corporate";
  stylesheet?.remove();stylesheet=null;title?.remove();title=null;headerArt?.remove();headerArt=null;footer?.remove();footer=null;
  for(const [sheet,disabled] of suspended)sheet.disabled=disabled;
  suspended=[];
  if(was&&restore)restoreNoel();
  if(was)window.dispatchEvent(new Event("resize"));
  render();
 }
 function clear(){stop(false);button?.remove();button=null;}
 function start(){
  if(!isAdmin()||active||pending)return;
  const brand=document.querySelector(".modern-app-header .brand-block");
  const totalBar=document.getElementById("paymentLiveTotalBar");if(!brand||!totalBar)return;
  const ticket=++epoch;pending=true;render();
  const link=document.createElement("link");link.id="paymentHoneyTetStyle";link.rel="stylesheet";
  link.href="assets/css/payment-honey-tet-preview-2027.css?v=20261205-honey4";
  stylesheet=link;
  link.onload=()=>{
   if(ticket!==epoch||!isAdmin()){link.remove();if(stylesheet===link)stop(false);return;}
   clearNoel();
   suspended=["paymentChaletStyle","paymentWinterPastelStyle"].map(id=>document.getElementById(id)).filter(Boolean).map(sheet=>[sheet,sheet.disabled]);
   for(const [sheet] of suspended)sheet.disabled=true;
   title=document.createElement("span");title.className="honey-tet-home";title.setAttribute("aria-hidden","true");title.textContent="⌂";brand.append(title);
   headerArt=document.createElement("span");headerArt.className="honey-header-art";headerArt.setAttribute("aria-hidden","true");brand.parentElement.append(headerArt);
   footer=document.createElement("footer");footer.id="paymentHoneyTetFooter";footer.setAttribute("aria-hidden","true");const wave=document.createElement("span");wave.className="honey-footer-wave";footer.append(wave);totalBar.before(footer);
   active=true;pending=false;root.dataset.theme=theme;
   render();window.dispatchEvent(new Event("resize"));
  };
  link.onerror=()=>{if(ticket===epoch)stop(false);else link.remove();};
  document.head.append(link);
 }
 function sync(){
  if(!isAdmin()){const was=active;clear();if(was)restoreNoel();return;}
  if(button?.isConnected)return;
  const target=document.getElementById("themePickerWrap");if(!target)return;
  button=document.createElement("button");button.type="button";button.id="paymentHoneyPreviewBtn";button.className="theme-picker-trigger";
  button.addEventListener("click",()=>{if(!isAdmin()){sync();return;}if(active)stop(true);else start();});
  target.after(button);render();
 }
 return Object.freeze({sync,clear,isActive:()=>active});
}
