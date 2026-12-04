/* Phu Quy-only Admin preview. No data access or persistent preference writes. */
export function createPaymentTetPreview({isAdmin,clearNoel,restoreNoel,getTheme}){
 const root=document.documentElement;
 const words={vi:['Xem thử Tết Phú Quý','Thoát xem thử Tết','Tết Đinh Mùi','2027 · MÙA XUÂN'],zh:['预览富贵新春','退出新春预览','丁未迎春','2027 · 新春特辑'],en:['Preview Fortune Tết','Exit Tết preview','Fortune Tết','2027 · SPRING EDITION']};
 let button=null,link=null,mark=null,active=false,pending=false,epoch=0,noelSheets=[],language=null;
 const copy=()=>words[document.getElementById('languageSelect')?.value]||words.vi;
 function render(){
  const t=copy();
  if(button){button.textContent=active?t[1]:t[0];button.disabled=pending;button.setAttribute('aria-pressed',String(active));}
  if(mark){mark.lang=document.getElementById('languageSelect')?.value||'vi';mark.querySelector('strong').textContent=t[2];mark.querySelector('small').textContent=t[3];}
 }
 function release(restore){
  epoch++;pending=false;const was=active;active=false;
  mark?.remove();mark=null;link?.remove();link=null;
  delete root.dataset.tetVariant;
  if(was){root.dataset.theme=getTheme()||'corporate';for(const [sheet,disabled] of noelSheets)sheet.disabled=disabled;noelSheets=[];if(restore&&isAdmin())restoreNoel();window.dispatchEvent(new Event('resize'));}
  render();
 }
 function clear(){release(false);button?.remove();button=null;language?.removeEventListener('change',render);language=null;}
 function start(){
  if(!isAdmin()||active||pending)return;
  const ticket=++epoch;pending=true;render();
  const stylesheet=document.createElement('link');stylesheet.rel='stylesheet';stylesheet.id='paymentTetPhuQuyStyle';stylesheet.href='assets/css/payment-tet-preview-2027.css?v=20261204-phuquy-clean2';link=stylesheet;
  stylesheet.onload=()=>{
   if(ticket!==epoch||!isAdmin()){stylesheet.remove();if(link===stylesheet)release(false);return;}
   clearNoel();noelSheets=['paymentChaletStyle','paymentWinterPastelStyle'].map(id=>document.getElementById(id)).filter(Boolean).map(sheet=>[sheet,sheet.disabled]);for(const [sheet] of noelSheets)sheet.disabled=true;
   active=true;pending=false;root.dataset.theme='tet2027';delete root.dataset.tetVariant;
   const brand=document.querySelector('.modern-app-header .brand-block');
   if(brand){mark=document.createElement('div');mark.className='tet27-season-mark';mark.append(document.createElement('strong'),document.createElement('small'));brand.after(mark);}
   render();window.dispatchEvent(new Event('resize'));
  };
  stylesheet.onerror=()=>{if(ticket===epoch)release(false);else stylesheet.remove();};
  document.head.append(stylesheet);
 }
 function sync(){
  if(!isAdmin()){clear();return;}
  if(button?.isConnected)return;
  button?.remove();language?.removeEventListener('change',render);
  const target=document.getElementById('themePickerWrap');if(!target)return;
  button=document.createElement('button');button.type='button';button.id='paymentTetPreviewBtn';button.className='theme-picker-trigger';
  button.addEventListener('click',()=>{if(!isAdmin()){clear();return;}if(active)release(true);else start();});
  language=document.getElementById('languageSelect');language?.addEventListener('change',render);target.after(button);render();
 }
 return Object.freeze({sync,clear,isActive:()=>active});
}
