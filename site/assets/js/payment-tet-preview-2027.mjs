/* Single Phu Quy admin preview; the original Vietnamese title is fixed in the artwork. */
export function createPaymentTetPreview({isAdmin,clearNoel,restoreNoel,getTheme}){
 const root=document.documentElement;
 const labels={vi:['Xem thử Tết Phú Quý','Thoát xem thử Tết'],zh:['预览富贵新春','退出新春预览'],en:['Preview Fortune Tết','Exit Tết preview']};
 let button=null,stylesheet=null,language=null,active=false,pending=false,epoch=0,suspended=[];
 function render(){if(!button)return;const t=labels[language?.value]||labels.vi;button.textContent=t[active?1:0];button.disabled=pending;button.setAttribute('aria-pressed',String(active));}
 function release(restore){
  epoch++;pending=false;const was=active;active=false;
  stylesheet?.remove();stylesheet=null;delete root.dataset.tetVariant;
  if(was){root.dataset.theme=getTheme()||'corporate';for(const [sheet,disabled] of suspended)sheet.disabled=disabled;suspended=[];if(restore&&isAdmin())restoreNoel();window.dispatchEvent(new Event('resize'));}
  render();
 }
 function clear(){release(false);button?.remove();button=null;language?.removeEventListener('change',render);language=null;}
 function start(){
  if(!isAdmin()||active||pending)return;
  const ticket=++epoch;pending=true;render();
  const link=document.createElement('link');link.id='paymentTetPhuQuyStyle';link.rel='stylesheet';link.href='assets/css/payment-tet-preview-2027.css?v=20261204-phuquy-fixedvi1';stylesheet=link;
  link.onload=()=>{
   if(ticket!==epoch||!isAdmin()){link.remove();if(stylesheet===link)release(false);return;}
   clearNoel();suspended=['paymentChaletStyle','paymentWinterPastelStyle'].map(id=>document.getElementById(id)).filter(Boolean).map(sheet=>[sheet,sheet.disabled]);for(const [sheet] of suspended)sheet.disabled=true;
   active=true;pending=false;root.dataset.theme='tet2027';delete root.dataset.tetVariant;
   render();window.dispatchEvent(new Event('resize'));
  };
  link.onerror=()=>{if(ticket===epoch)release(false);else link.remove();};
  document.head.append(link);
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
