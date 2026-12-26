// Presentation-only row marks. No payment status, date, amount, or lookup mutations.
export const HIGHLIGHT_FIELD = "paymentHighlightColor";
export const PALETTE = Object.freeze(["#fff0ad","#ffd7bb","#d9edce","#d8e9ff","#f4d6e7","#e7dcf8","#ffcaca","#d5efea"]);
export function normalizeHighlight(value){
  return typeof value==="string" && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : "";
}
// Accept legacy single colors and ordered arrays; ignore invalid or duplicate values.
export function highlightChoices(value){
  return [...new Set((Array.isArray(value)?value:[value]).map(v=>v==="none"?"none":normalizeHighlight(v)).filter(Boolean))];
}
const highlightGroup=row=>normalizeHighlight(row[HIGHLIGHT_FIELD])||"none";
export function filterHighlight(rows,filter){
  if(filter==="marked")return rows.filter(row=>normalizeHighlight(row[HIGHLIGHT_FIELD]));
  const choices=highlightChoices(filter);
  if(!choices.length)return rows;
  const selected=new Set(choices);
  return rows.filter(row=>selected.has(highlightGroup(row)));
}
// Stable priority grouping: first selected color first, then subsequent colors,
// then all unselected rows in their original order.
export function sortHighlight(rows,preferred){
  const choices=highlightChoices(preferred);
  if(!choices.length)return rows;
  const groups=new Map(choices.map(color=>[color,[]])),rest=[];
  for(const row of rows)(groups.get(highlightGroup(row))||rest).push(row);
  return [...groups.values()].flat().concat(rest);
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
const COLOR_NAMES={
  vi:["Vàng","Cam","Xanh lá","Xanh dương","Hồng","Tím","Đỏ","Xanh ngọc"],
  en:["Yellow","Orange","Green","Blue","Pink","Purple","Red","Teal"],
  zh:["黄色","橙色","绿色","蓝色","粉色","紫色","红色","青色"]
};
export function createPaymentHighlightUI({headerMenu,filterBefore,language,canEdit,canView,scopeRows,getFilter,setFilter,getSort,setSort,save}){
  const copy=()=>COPY[language()]||COPY.vi;
  const colorName=value=>(COLOR_NAMES[language()]||COLOR_NAMES.vi)[PALETTE.indexOf(value)]||value;
  const make=(tag,txt,cls)=>{const el=document.createElement(tag);if(txt)el.textContent=txt;if(cls)el.className=cls;return el;};
  const button=(txt,fn)=>{const b=make("button",txt);b.type="button";b.addEventListener("click",fn);return b;};
  const menuCopy=()=>({
    vi:{sort:"Sắp xếp theo màu",filter:"Lọc theo màu",none:"Không màu",clear:"Bỏ lọc màu",reset:"Bỏ sắp xếp màu",apply:"Áp dụng",sortHint:"Bấm màu theo thứ tự ưu tiên (1 → 2 → 3). Bấm lại để bỏ.",filterHint:"Chọn một hoặc nhiều màu cần xem."},
    en:{sort:"Sort by color",filter:"Filter by color",none:"No fill",clear:"Clear color filter",reset:"Clear color sort",apply:"Apply",sortHint:"Select colors in priority order (1 → 2 → 3). Select again to remove.",filterHint:"Choose one or more colors to show."},
    zh:{sort:"按颜色排序",filter:"按颜色筛选",none:"无填充",clear:"清除颜色筛选",reset:"取消颜色排序",apply:"应用",sortHint:"按优先顺序选择颜色（1 → 2 → 3），再次点击取消。",filterHint:"选择一种或多种颜色。"}
  }[language()]||{sort:"Sắp xếp theo màu",filter:"Lọc theo màu",none:"Không màu",clear:"Bỏ lọc màu",reset:"Bỏ sắp xếp màu",apply:"Áp dụng",sortHint:"Bấm màu theo thứ tự ưu tiên (1 → 2 → 3). Bấm lại để bỏ.",filterHint:"Chọn một hoặc nhiều màu cần xem."});
  const filterField=make("div","","ph-color-menu");
  function makeSection(){
    const section=make("div","","ph-color-section"),label=button("",()=>{
      const open=choices.hidden;
      for(const el of filterField.querySelectorAll(".ph-color-choices"))el.hidden=true;
      for(const el of filterField.querySelectorAll(".ph-color-label"))el.setAttribute("aria-expanded","false");
      choices.hidden=!open;label.setAttribute("aria-expanded",String(open));
      const rect=headerMenu.getBoundingClientRect();
      if(rect.bottom>window.innerHeight-8)headerMenu.style.top=Math.max(8,rect.top-(rect.bottom-window.innerHeight+8))+"px";
    });
    label.className="ph-color-label";label.setAttribute("aria-expanded","false");
    const name=make("span"),state=make("span","","ph-color-state"),arrow=make("span","›","ph-color-arrow");
    label.append(name,state,arrow);
    const choices=make("div","","ph-color-choices");choices.hidden=true;
    section.append(label,choices);filterField.append(section);
    return {label,name,state,choices};
  }
  const sortSection=makeSection(),filterSection=makeSection();
  headerMenu.insertBefore(filterField,filterBefore);
  const popup=make("div","","ph-context-menu");popup.hidden=true;popup.setAttribute("role","group");
  const style=make("style");
  style.textContent=".ph-color-menu{padding:3px 10px;margin:0;border-top:1px solid var(--theme-border,#e4e7ec);border-bottom:1px solid var(--theme-border,#e4e7ec);font:inherit;color:inherit}.ph-color-menu[hidden],.ph-color-choices[hidden],.ph-context-menu[hidden]{display:none!important}.column-header-menu .ph-color-label,.column-header-menu .ph-color-choice{font-family:inherit!important;font-size:11px!important;font-weight:400!important;line-height:1.3!important;color:inherit!important;background:transparent!important;box-shadow:none!important;border:0!important;border-radius:4px!important;min-height:24px!important;padding:4px 3px!important;letter-spacing:normal!important;text-transform:none!important}.column-header-menu .ph-color-label{display:flex;align-items:center;gap:6px;width:100%;text-align:left;justify-content:flex-start;cursor:pointer}.column-header-menu .ph-color-label:hover,.column-header-menu .ph-color-choice:hover{background:var(--theme-soft,#f2f4f7)!important}.ph-color-state{margin-left:auto;display:flex;align-items:center;gap:3px}.ph-color-arrow{font-size:14px;line-height:1;margin-left:3px;opacity:.7}.ph-color-label[aria-expanded=true] .ph-color-arrow{transform:rotate(90deg)}.ph-color-choices{display:flex;align-items:center;flex-wrap:wrap;gap:3px;padding:2px 4px 5px 12px}.column-header-menu .ph-color-choice{display:inline-flex;align-items:center;gap:5px;cursor:pointer;justify-content:center}.ph-color-swatch{display:inline-block;box-sizing:border-box;width:16px;height:14px;border:1px solid #9a9690;border-radius:2px;flex-shrink:0}.ph-color-choice[aria-pressed=true] .ph-color-swatch{outline:1px solid currentColor;outline-offset:2px}.ph-no-fill{background:linear-gradient(145deg,transparent 46%,#999 47%,#999 53%,transparent 54%)}.ph-color-clear{opacity:.8}.ph-color-state .ph-color-swatch{width:12px;height:12px} .ph-context-menu{position:fixed;z-index:2147483647;box-sizing:border-box;width:min(258px,calc(100vw - 16px));max-height:calc(100vh - 16px);overflow:auto;padding:11px;border:1px solid #d6d1c7;border-radius:9px;background:#fff;color:#352c24;box-shadow:0 8px 28px #0003;font-family:inherit;font-size:11px;line-height:1.3}.ph-context-menu p{margin:0 0 9px}.ph-context-menu button{cursor:pointer;font-family:inherit;font-size:11px;color:inherit;background:#fff;border:1px solid #d6d1c7;border-radius:5px;padding:5px 8px;min-height:29px}.ph-context-menu button:disabled,.ph-context-menu input:disabled{opacity:.55;cursor:default}.ph-context-menu .ph-palette{display:grid;grid-template-columns:repeat(8,1fr);gap:4px;margin:10px 0}.ph-context-menu .ph-swatch{width:100%;height:25px;min-height:25px;padding:0}.ph-context-menu .ph-swatch[aria-pressed=true]{outline:2px solid #855627;outline-offset:1px}.ph-context-menu .ph-custom,.ph-context-menu .ph-actions{display:flex;align-items:center;gap:7px;margin-top:8px}.ph-context-menu .ph-custom input{width:35px;height:27px;padding:1px}.ph-context-menu .ph-error{margin-top:8px;color:#a42620;white-space:pre-wrap;overflow-wrap:anywhere}.ph-context-menu .ph-muted{color:#706052;font-size:12px}";
  style.textContent+=".column-header-menu .ph-color-choices{display:block;max-width:100%;padding:4px 4px 7px 9px}.ph-color-hint{font-size:10px;line-height:1.35;opacity:.8;margin:2px 0 5px}.ph-color-options{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px;max-height:180px;overflow-y:auto;overscroll-behavior:contain}.column-header-menu .ph-color-choice.ph-multi{justify-content:flex-start;min-width:0;width:100%;border:1px solid var(--theme-border,#dce1e7)!important;padding:4px 6px!important}.ph-multi-name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ph-color-rank{display:inline-flex;align-items:center;justify-content:center;margin-left:auto;min-width:17px;height:17px;border-radius:4px;background:#334e68;color:#fff;font-size:10px;font-weight:700;flex-shrink:0}.ph-color-rank[hidden]{display:none!important}.ph-color-actions{display:flex;gap:5px;margin-top:6px}.column-header-menu .ph-color-actions button{flex:1!important;min-width:0!important;width:auto!important;font-size:11px!important;padding:5px 6px!important;white-space:normal!important}.ph-color-choice.ph-multi[aria-pressed=true]{background:var(--theme-soft,#f2f4f7)!important}.ph-color-state{max-width:112px;overflow:hidden}.ph-color-state-count{font-size:10px}";
  document.head.append(style);document.body.append(popup);
  let busy=false,markRows=[];
  function swatch(value){
    const el=make("span","","ph-color-swatch");
    if(value==="none")el.classList.add("ph-no-fill");
    else if(normalizeHighlight(value))el.style.background=value;
    return el;
  }
  function sync(){
    const c=menuCopy();sortSection.name.textContent=c.sort;filterSection.name.textContent=c.filter;
    filterField.hidden=!canView();
    for(const [section,value] of [[sortSection,getSort()],[filterSection,getFilter()]]){
      section.state.replaceChildren();
      const selected=highlightChoices(value);
      for(const color of selected.slice(0,5))section.state.append(swatch(color));
      if(selected.length>5)section.state.append(make("span","+"+(selected.length-5),"ph-color-state-count"));
    }
    if(!canEdit())close();
  }
  function collapse(){
    for(const section of [sortSection,filterSection]){
      section.choices.hidden=true;section.label.setAttribute("aria-expanded","false");
    }
  }
  function refreshFilter(){
    sync();collapse();if(!canView())return;
    const c=menuCopy(),rows=scopeRows();
    const colors=[...new Set(rows.map(r=>normalizeHighlight(r[HIGHLIGHT_FIELD])).filter(Boolean))];
    colors.sort((a,b)=>(PALETTE.includes(a)?PALETTE.indexOf(a):100)-(PALETTE.includes(b)?PALETTE.indexOf(b):100)||a.localeCompare(b));
    for(const [section,active,apply,clearLabel,isSort] of [[sortSection,getSort(),setSort,c.reset,true],[filterSection,getFilter(),setFilter,c.clear,false]]){
      section.choices.replaceChildren();
      let draft=highlightChoices(active);
      const values=[...new Set([...colors,...draft.filter(v=>v!=="none")])];
      if(rows.some(r=>!normalizeHighlight(r[HIGHLIGHT_FIELD]))||draft.includes("none"))values.push("none");
      const hint=make("p",isSort?c.sortHint:c.filterHint,"ph-color-hint");
      const options=make("div","","ph-color-options"),actions=make("div","","ph-color-actions");
      const refreshDraft=()=>{
        for(const item of options.children){
          const rank=draft.indexOf(item.dataset.color);
          item.setAttribute("aria-pressed",String(rank>=0));
          const badge=item.querySelector(".ph-color-rank");
          badge.hidden=rank<0;badge.textContent=rank<0?"":isSort?String(rank+1):"✓";
        }
      };
      for(const value of values){
        const name=value==="none"?c.none:colorName(value);
        const b=button("",()=>{
          if(!canView())return;
          draft=draft.includes(value)?draft.filter(v=>v!==value):[...draft,value];
          refreshDraft();
        });
        b.className="ph-color-choice ph-multi";b.dataset.color=value;b.title=name;b.setAttribute("aria-label",name);
        const badge=make("span","","ph-color-rank");badge.hidden=true;badge.setAttribute("aria-hidden","true");
        b.append(swatch(value),make("span",name,"ph-multi-name"),badge);options.append(b);
      }
      actions.append(button(clearLabel,()=>{if(canView()){draft=[];apply("");collapse();sync();}}),
        button(c.apply,()=>{if(canView()){apply(draft.length?draft.slice():"");collapse();sync();}}));
      section.choices.append(hint,options,actions);refreshDraft();
    }
  }
  function close(){if(!busy){popup.hidden=true;markRows=[];}}
  function openMark(event,rows){
    if(busy||!canEdit()||!rows.length)return;
    event.preventDefault();event.stopPropagation();
    const c=copy();markRows=rows.slice();popup.replaceChildren();
    popup.setAttribute("aria-label",c.mark);
    popup.append(make("p",c.mark),make("p",c.selected+": "+rows.length+" "+c.count,"ph-muted"));
    const palette=make("div","","ph-palette"),custom=make("input");custom.type="color";
    const chosen=normalizeHighlight(rows[0]?.[HIGHLIGHT_FIELD])||PALETTE[0];custom.value=chosen;
    const error=make("p","","ph-error");error.hidden=true;error.setAttribute("role","status");
    async function commit(value){
      if(busy||!canEdit())return;
      busy=true;error.hidden=false;error.textContent=c.saving;
      popup.querySelectorAll("button,input").forEach(x=>x.disabled=true);
      try{await save(markRows,value);popup.hidden=true;markRows=[];}
      catch(e){error.textContent=c.failed+" "+(e?.message||"");}
      finally{busy=false;popup.querySelectorAll("button,input").forEach(x=>x.disabled=false);sync();}
    }
    for(const color of PALETTE){
      const sw=button("",()=>commit(color));sw.className="ph-swatch";sw.style.background=color;sw.title=colorName(color);
      sw.setAttribute("aria-label",colorName(color));sw.setAttribute("aria-pressed",String(rows.every(r=>normalizeHighlight(r[HIGHLIGHT_FIELD])===color)));palette.append(sw);
    }
    const label=make("label",c.custom,"ph-custom");label.append(custom,button(c.apply,()=>commit(custom.value)));
    const actions=make("div","","ph-actions");actions.append(button(c.clear,()=>commit("")),button(c.close,close));
    popup.append(palette,label,actions,error);
    popup.hidden=false;
    const anchor=event.target?.getBoundingClientRect?.();
    const x=event.clientX||anchor?.left||8,y=event.clientY||anchor?.bottom||8;
    const rect=popup.getBoundingClientRect();
    popup.style.left=Math.max(8,Math.min(x,window.innerWidth-rect.width-8))+"px";
    popup.style.top=Math.max(8,Math.min(y,window.innerHeight-rect.height-8))+"px";
  }
  document.addEventListener("pointerdown",e=>{if(!popup.contains(e.target))close();});
  document.addEventListener("keydown",e=>{if(e.key==="Escape")close();});
  window.addEventListener("resize",close);
  document.addEventListener("scroll",e=>{if(!popup.contains(e.target))close();},true);
  sync();return {sync,refreshFilter,openMark,reset(){close();collapse();sync();}};
}
