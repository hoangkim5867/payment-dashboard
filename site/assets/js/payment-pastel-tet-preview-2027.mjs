/* Session-only Admin preview; no persistence, Firestore, or payment data. */
export function createPaymentPastelTetPreview({isAdmin,clearNoel,restoreNoel,getTheme,stopHoney}){
 const root=document.documentElement,theme='pastel-tet-preview';
 let button=null,sheet=null,banner=null,footer=null,active=false,pending=false,epoch=0,suspended=[];
 const langSelect=()=>document.getElementById('languageSelect');
 const controls={vi:['Tết Ngọc Xuân','Thoát xem thử Tết'],zh:['玉春主题','退出新春预览'],en:['Jade Spring preview','Exit New Year preview']};
 const strings=()=>controls[langSelect()?.value]||controls[root.lang?.split('-')[0]]||controls.vi;
 function render(){if(button){button.textContent=strings()[active?1:0];button.disabled=pending;button.setAttribute('aria-pressed',String(active));}}
 function stop(restore=false){
  epoch++;const was=active;pending=false;active=false;
  if(root.dataset.theme===theme)root.dataset.theme=getTheme()||'corporate';
  sheet?.remove();sheet=null;banner?.remove();banner=null;footer?.remove();footer=null;
  for(const [el,disabled] of suspended)el.disabled=disabled;suspended=[];
  if(was&&restore)restoreNoel();if(was)window.dispatchEvent(new Event('resize'));render();
 }
 function clear(){langSelect()?.removeEventListener('change',render);stop(false);button?.remove();button=null;}
 function start(){
  if(!isAdmin()||active||pending)return;
  const header=document.querySelector('.header.modern-app-header'),total=document.getElementById('paymentLiveTotalBar');if(!header||!total)return;
  const ticket=++epoch;pending=true;render();
  const link=document.createElement('link');link.rel='stylesheet';link.id='paymentPastelTetStyle';link.href='assets/css/payment-pastel-tet-preview-2027.css?v=20261207-pastel-v1';sheet=link;
  link.onload=()=>{
   if(ticket!==epoch||!isAdmin()){link.remove();if(sheet===link)stop(false);return;}
   stopHoney();clearNoel();
   suspended=['paymentChaletStyle','paymentWinterPastelStyle'].map(id=>document.getElementById(id)).filter(Boolean).map(el=>[el,el.disabled]);for(const [el] of suspended)el.disabled=true;
   banner=document.createElement('section');banner.id='paymentPastelTetBanner';banner.lang='vi';banner.setAttribute('aria-label','Tết 2027');
   const copy=document.createElement('div');copy.className='pastel-copy';const h=document.createElement('div');h.className='pastel-heading';h.textContent='Tết 2027';const p=document.createElement('p');p.className='pastel-subtitle';p.textContent='Xuân mới an vui, khởi đầu hanh thông';copy.append(h,p);banner.append(copy);header.before(banner);
   footer=document.createElement('footer');footer.id='paymentPastelTetFooter';footer.lang='vi';const wish=document.createElement('p');wish.className='pastel-footer-copy';wish.textContent='Xuân an khang · Công việc hanh thông · Hợp tác bền vững';footer.append(wish);total.before(footer);
   active=true;pending=false;root.dataset.theme=theme;render();window.dispatchEvent(new Event('resize'));
  };
  link.onerror=()=>{if(ticket===epoch)stop(false);else link.remove();};document.head.append(link);
 }
 function sync(){if(!isAdmin()){const was=active;clear();if(was)restoreNoel();return;}if(button?.isConnected){render();return;}const target=document.getElementById('paymentHoneyPreviewBtn')||document.getElementById('themePickerWrap');if(!target)return;button=document.createElement('button');button.type='button';button.id='paymentPastelPreviewBtn';button.className='theme-picker-trigger';button.addEventListener('click',()=>{if(!isAdmin()){sync();return;}if(active)stop(true);else start();});target.after(button);langSelect()?.addEventListener('change',render);render();}
 return Object.freeze({sync,clear,stop,isActive:()=>active,activeTheme:()=>active?theme:null});
}
