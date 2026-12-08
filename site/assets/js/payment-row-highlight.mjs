// Presentation-only row marks. No payment status, date, amount, or lookup mutations.
export const HIGHLIGHT_FIELD = "paymentHighlightColor";
export const PALETTE = Object.freeze(["#fff0ad","#ffd7bb","#d9edce","#d8e9ff","#f4d6e7","#e7dcf8","#ffcaca","#d5efea"]);
export function normalizeHighlight(value){
  return typeof value==="string" && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : "";
}
export function filterHighlight(rows,filter){
  if(filter==="none")return rows.filter(row=>!normalizeHighlight(row[HIGHLIGHT_FIELD]));
  if(filter==="marked")return rows.filter(row=>normalizeHighlight(row[HIGHLIGHT_FIELD]));
  const color=normalizeHighlight(filter);
  return color?rows.filter(row=>normalizeHighlight(row[HIGHLIGHT_FIELD])===color):rows;
}
export function summarizeHighlights(rows){
  const groups=new Map();
  for(const row of rows){
    const color=normalizeHighlight(row[HIGHLIGHT_FIELD])||"none";
    const group=groups.get(color)||{color,count:0,total:0};
    group.count++;group.total+=Number(row.amount)||0;groups.set(color,group);
  }
  return [...groups.values()].sort((a,b)=>a.color==="none"?1:b.color==="none"?-1:a.color.localeCompare(b.color));
}
export function paintHighlight(row, value){
  const color=normalizeHighlight(value);if(!color)return;
  // Pale tint for dark custom colors so existing financial text remains legible.
  const rgb=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16));
  const luminance=.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
  const mix=luminance<175?.65:0;
  const fill=mix?"rgb("+rgb.map(c=>Math.round(c*(1-mix)+255*mix)).join(",")+")":color;
  row.dataset.paymentHighlight=color;
  for(const cell of row.cells){
    cell.style.setProperty("background",fill,"important");
    cell.style.setProperty("color","#382c24","important");
  }
  for(const el of row.querySelectorAll("td > strong, td > .ipc-value, td > span.amount-value")){
    el.style.setProperty("color","#382c24","important");
  }
  row.cells[0]?.style.setProperty("box-shadow","inset 3px 0 "+color,"important");
}
const COPY={
 vi:{mark:"Tô màu đánh dấu",filter:"Lọc theo màu",all:"Tất cả màu",marked:"Có tô màu",none:"Chưa tô màu",clear:"Xóa màu",apply:"Áp dụng",close:"Đóng",custom:"Màu tùy chọn",selected:"Đã chọn",count:"khoản",total:"Tổng tiền kế hoạch",empty:"Chọn ít nhất một hồ sơ đang hiển thị.",saving:"Đang lưu…",failed:"Không thể lưu màu.",active:"Đang lọc màu",done:"Đã lưu màu"},
 en:{mark:"Highlight rows",filter:"Filter by color",all:"All colors",marked:"Highlighted",none:"Not highlighted",clear:"Clear color",apply:"Apply",close:"Close",custom:"Custom color",selected:"Selected",count:"rows",total:"Planned total",empty:"Select at least one visible payment.",saving:"Saving…",failed:"Could not save color.",active:"Color filter",done:"Color saved"},
 zh:{mark:"标记颜色",filter:"按颜色筛选",all:"全部颜色",marked:"已标色",none:"未标色",clear:"清除颜色",apply:"应用",close:"关闭",custom:"自选颜色",selected:"已选择",count:"笔",total:"计划金额合计",empty:"请至少选择一条当前显示的付款记录。",saving:"保存中…",failed:"颜色保存失败。",active:"颜色筛选",done:"颜色已保存"}
};
export function createPaymentHighlightUI({menu,trigger,language,canEdit,canView,selectedRows,scopeRows,getFilter,setFilter,save,formatMoney}){
  const copy=()=>COPY[language()]||COPY.vi;
  const make=(tag,txt,cls)=>{const el=document.createElement(tag);if(txt)el.textContent=txt;if(cls)el.className=cls;return el;};
  const button=(txt,fn)=>{const b=make("button",txt);b.type="button";if(fn)b.addEventListener("click",fn);return b;};
  const mark=button("",()=>open("mark"));mark.id="paymentHighlightMark";
  const filter=button("",()=>open("filter"));filter.id="paymentHighlightFilter";
  menu.append(mark,filter);
  const dialog=make("dialog","","payment-highlight-dialog");dialog.setAttribute("aria-labelledby","paymentHighlightTitle");
  const style=make("style");style.textContent=".payment-highlight-dialog{box-sizing:border-box;width:min(440px,calc(100vw - 28px));max-height:85vh;overflow:auto;border:1px solid #d7cbb9;border-radius:12px;padding:18px;background:#fffdf7;color:#352c24;box-shadow:0 12px 45px #0003;font:13px system-ui,sans-serif;z-index:2147483647}.payment-highlight-dialog::backdrop{background:#20190f55}.payment-highlight-dialog h3{font-size:17px;margin:0 0 12px}.payment-highlight-dialog p{margin:8px 0}.payment-highlight-dialog .ph-palette{display:flex;flex-wrap:wrap;gap:9px;margin:12px 0}.payment-highlight-dialog button{box-sizing:border-box;cursor:pointer;border:1px solid #d9c9b1;border-radius:6px;padding:7px 10px;background:#fffdf7;color:#352c24;font:inherit;min-height:30px}.payment-highlight-dialog button:disabled{opacity:.5;cursor:default}.payment-highlight-dialog .ph-swatch{width:31px;height:31px;min-height:31px;padding:0;border-radius:50%}.payment-highlight-dialog .ph-swatch[aria-pressed=true]{outline:2px solid #855627;outline-offset:2px}.payment-highlight-dialog .ph-actions{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:14px}.payment-highlight-dialog .ph-primary{background:#785125;color:#fff;border-color:#785125}.payment-highlight-dialog .ph-option{width:100%;display:flex;align-items:center;gap:8px;text-align:left;margin:5px 0}.payment-highlight-dialog .ph-option[aria-pressed=true]{border-color:#855627;box-shadow:inset 0 0 0 1px #855627}.payment-highlight-dialog .ph-dot{width:15px;height:15px;flex:0 0 15px;border:1px solid #b8a991;border-radius:4px}.payment-highlight-dialog .ph-total{margin-left:auto;font-variant-numeric:tabular-nums}.payment-highlight-dialog .ph-custom{display:flex;align-items:center;gap:8px}.payment-highlight-dialog .ph-error{color:#a42620;white-space:pre-wrap}.payment-highlight-dialog .ph-muted{color:#706052}";
  document.head.append(style);document.body.append(dialog);
  let busy=false,mode="",markRows=[],chosen=PALETTE[0];
  function sync(){
    const c=copy(),value=getFilter();
    mark.textContent="🎨 "+c.mark;mark.hidden=!canEdit();mark.style.display=canEdit()?"":"none";
    filter.textContent="◈ "+c.filter+(value?" ✓":"");filter.hidden=!canView();filter.style.display=canView()?"":"none";
    trigger.dataset.paymentHighlightFilter=value||"";
    if(!canView()&&dialog.open&&!busy)dialog.close();
  }
  function open(nextMode){
    if(busy||!canView()||(nextMode==="mark"&&!canEdit()))return;
    menu.classList.remove("show");mode=nextMode;markRows=nextMode==="mark"?selectedRows():[];
    if(nextMode==="mark"&&!markRows.length){alert(copy().empty);return;}
    if(nextMode==="mark"){chosen=normalizeHighlight(markRows[0]?.[HIGHLIGHT_FIELD])||PALETTE[0];}
    draw();if(!dialog.open)dialog.showModal();
  }
  function draw(){
    const c=copy();dialog.replaceChildren();
    const h=make("h3",mode==="mark"?c.mark:c.filter);h.id="paymentHighlightTitle";dialog.append(h);
    const error=make("p","","ph-error");error.setAttribute("role","status");
    const actions=make("div","","ph-actions");
    const close=button(c.close,()=>dialog.close());actions.append(close);
    if(mode==="mark"){
      dialog.append(make("p",c.selected+": "+markRows.length+" "+c.count,"ph-muted"));
      const palette=make("div","","ph-palette"),custom=make("input");custom.type="color";custom.value=chosen;
      const refresh=()=>{for(const b of palette.children)b.setAttribute("aria-pressed",String(b.dataset.color===chosen));custom.value=chosen;};
      for(const color of PALETTE){
        const sw=button("",()=>{chosen=color;refresh();});sw.className="ph-swatch";sw.dataset.color=color;sw.style.background=color;sw.title=color;sw.setAttribute("aria-label",color);palette.append(sw);
      }
      const label=make("label",c.custom,"ph-custom");label.append(custom);custom.addEventListener("input",()=>{chosen=normalizeHighlight(custom.value)||PALETTE[0];refresh();});
      dialog.append(palette,label);refresh();
      const commit=async(value)=>{
        if(busy||!canEdit())return;
        busy=true;error.textContent=c.saving;dialog.querySelectorAll("button,input").forEach(x=>x.disabled=true);
        try{await save(markRows,value);dialog.close();}
        catch(e){error.textContent=c.failed+" "+(e?.message||"");}
        finally{busy=false;dialog.querySelectorAll("button,input").forEach(x=>x.disabled=false);sync();}
      };
      actions.prepend(button(c.clear,()=>commit("")));const apply=button(c.apply,()=>commit(chosen));apply.className="ph-primary";actions.append(apply);
    }else{
      const rows=scopeRows(),groups=summarizeHighlights(rows),total=rs=>rs.reduce((s,r)=>s+(Number(r.amount)||0),0);
      const addOption=(value,label,count,sum)=>{
        const b=button("",()=>{setFilter(value);dialog.close();sync();});b.className="ph-option";
        b.setAttribute("aria-pressed",String(getFilter()===value));const dot=make("span","","ph-dot");dot.style.background=normalizeHighlight(value)||"#fff";
        const name=make("span",label+" ("+count+")");const amount=make("span",formatMoney(sum),"ph-total");b.append(dot,name,amount);dialog.append(b);
      };
      dialog.append(make("p",c.total,"ph-muted"));
      addOption("",c.all,rows.length,total(rows));const markedRows=filterHighlight(rows,"marked");addOption("marked",c.marked,markedRows.length,total(markedRows));
      for(const group of groups.filter(g=>g.color!=="none"))addOption(group.color,group.color,group.count,group.total);
      const none=groups.find(g=>g.color==="none");addOption("none",c.none,none?.count||0,none?.total||0);
    }
    dialog.append(error,actions);
  }
  dialog.addEventListener("cancel",e=>{if(busy)e.preventDefault();});
  sync();return {sync,reset(){if(dialog.open&&!busy)dialog.close();sync();}};
}
