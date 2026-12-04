/* P07 seasonal preview only. */
export function createPaymentTetPreview({isAdmin,clearNoel,restoreNoel,getTheme}){
 const root=document.documentElement;
 const words={vi:['Xem thử Tết 2027','Thoát xem thử Tết','Tết Đinh Mùi','2027 · MÙA XUÂN','Phú Quý','Cừu Handmade'],zh:['预览新春主题','退出新春预览','丁未迎春','2027 · 新春特辑','富贵新春','手作小羊'],en:['Preview Tết 2027','Exit Tết preview','Lucky Lamb','2027 · SPRING EDITION','Fortune','Handmade Lamb']};
 let button=null,link=null,mark=null,footer=null,month=null,monthHome=null,variant=null,active=false,pending=false,epoch=0,noelSheets=[],language=null,observer=null;
 const copy=()=>words[document.getElementById('languageSelect')?.value]||words.vi;
 function hideNoel(){
  if(!active)return;
  for(const node of document.querySelectorAll('button,[role="button"]')){
   if(/^(?:🎄\s*)?(?:Cây thông Noel|Christmas tree|圣诞树)$/i.test(node.textContent.trim())){
    node.setAttribute('data-tet27-noel-hidden','');
    const next=node.nextElementSibling;if(next?.matches('button,[role="button"]')&&next.textContent.trim()==='+')next.setAttribute('data-tet27-noel-hidden','');
   }
  }
 }
 function render(){
  if(!button)return;const t=copy();button.textContent=active?t[1]:t[0];button.setAttribute('aria-pressed',String(active));button.disabled=pending;
  if(mark){mark.dataset.lang=document.getElementById('languageSelect')?.value||'vi';mark.querySelector('strong').textContent=t[2];mark.querySelector('small').textContent=t[3];}
  if(variant){variant.options[0].textContent=t[4];variant.options[1].textContent=t[5];}
 }
 function release(restore=false){
  epoch++;pending=false;const was=active;active=false;observer?.disconnect();observer=null;
  document.querySelectorAll('[data-tet27-noel-hidden]').forEach(n=>n.removeAttribute('data-tet27-noel-hidden'));
  if(month&&monthHome){monthHome.replaceWith(month);month.classList.remove('tet27-month');}month=null;monthHome=null;
  mark?.remove();mark=null;footer?.remove();footer=null;variant?.remove();variant=null;link?.remove();link=null;delete root.dataset.tetVariant;
  if(was){root.dataset.theme=getTheme()||'corporate';noelSheets.forEach(([sheet,disabled])=>{sheet.disabled=disabled;});noelSheets=[];if(restore)restoreNoel();window.dispatchEvent(new Event('resize'));}render();
 }
 function clear(){release(false);button?.remove();button=null;language?.removeEventListener('change',render);language=null;}
 function start(){
  if(!isAdmin()||active||pending)return;const ticket=++epoch;pending=true;render();
  const stylesheet=document.createElement('link');stylesheet.rel='stylesheet';stylesheet.href='assets/css/payment-tet-preview-2027.css?v=20261204-p07';link=stylesheet;
  stylesheet.onload=()=>{
   if(ticket!==epoch||!isAdmin()){stylesheet.remove();if(link===stylesheet)release(false);return;}
   clearNoel();noelSheets=['paymentChaletStyle','paymentWinterPastelStyle'].map(id=>document.getElementById(id)).filter(Boolean).map(sheet=>[sheet,sheet.disabled]);noelSheets.forEach(([sheet])=>{sheet.disabled=true;});
   active=true;pending=false;root.dataset.theme='tet2027';root.dataset.tetVariant='fortune';
   const header=document.querySelector('.modern-app-header'),brand=header?.querySelector('.brand-block');
   if(brand){mark=document.createElement('div');mark.className='tet27-season-mark';mark.setAttribute('aria-hidden','true');const caption=document.createElement('span');caption.append(document.createElement('strong'),document.createElement('small'));mark.append(caption);brand.after(mark);}
   variant=document.createElement('select');variant.id='tet27Variant';variant.setAttribute('aria-label','Tết theme');for(const value of ['fortune','scrapbook']){const option=document.createElement('option');option.value=value;variant.append(option);}variant.addEventListener('change',()=>{if(!isAdmin()){clear();return;}root.dataset.tetVariant=variant.value;window.dispatchEvent(new Event('resize'));});button.before(variant);
   const summary=document.querySelector('.data-first-summary');const field=summary?.querySelector('.enterprise-filter-main > .month-filter-box');
   if(field){month=field;monthHome=document.createComment('tet27-month-home');field.before(monthHome);field.classList.add('tet27-month');summary.insertBefore(field,summary.querySelector('.data-first-filter-panel'));}
   const anchor=document.getElementById('paymentHorizontalScrollbar')||document.getElementById('paymentLiveTotalBar');if(anchor){footer=document.createElement('div');footer.id='tet27Footer';footer.setAttribute('aria-hidden','true');anchor.before(footer);}
   hideNoel();observer=new MutationObserver(records=>{if(records.some(record=>Array.from(record.addedNodes).some(n=>n.nodeType===1&&(n.matches?.('button,[role=button]')||n.querySelector?.('button,[role=button]')))))hideNoel();});observer.observe(document.body,{childList:true,subtree:true});render();window.dispatchEvent(new Event('resize'));
  };
  stylesheet.onerror=()=>{if(ticket===epoch)release(false);else stylesheet.remove();};document.head.append(stylesheet);
 }
 function sync(){if(!isAdmin()){clear();return;}if(button)return;const target=document.getElementById('themePickerWrap');if(!target)return;button=document.createElement('button');button.type='button';button.id='paymentTetPreviewBtn';button.className='theme-picker-trigger';button.addEventListener('click',()=>{if(!isAdmin()){clear();return;}if(active)release(true);else start();});language=document.getElementById('languageSelect');language?.addEventListener('change',render);target.after(button);render();}
 return Object.freeze({sync,clear,isActive:()=>active});
}
