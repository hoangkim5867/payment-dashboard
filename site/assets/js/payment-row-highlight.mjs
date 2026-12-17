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
// Stable view-only grouping: selected fill first, preserving the current order within each group.
export function sortHighlight(rows,preferred){
  if(preferred!=="none"&&!normalizeHighlight(preferred))return rows;
  const match=row=>preferred==="none"?!normalizeHighlight(row[HIGHLIGHT_FIELD]):normalizeHighlight(row[HIGHLIGHT_FIELD])===preferred;
  return [...rows.filter(match),...rows.filter(row=>!match(row))];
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
    vi:{sort:"Sắp xếp theo màu",filter:"Lọc theo màu",none:"Không màu",clear:"Bỏ lọc màu",reset:"Bỏ sắp xếp màu"},
    en:{sort:"Sort by color",filter:"Filter by color",none:"No fill",clear:"Clear color filter",reset:"Clear color sort"},
    zh:{sort:"按颜色排序",filter:"按颜色筛选",none:"无填充",clear:"清除颜色筛选",reset:"取消颜色排序"}
  }[language()]||{sort:"Sắp xếp theo màu",filter:"Lọc theo màu",none:"Không màu",clear:"Bỏ lọc màu",reset:"Bỏ sắp xếp màu"});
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
      if(value)section.state.append(swatch(value));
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
    for(const [section,active,apply,clearLabel] of [[sortSection,getSort(),setSort,c.reset],[filterSection,getFilter(),setFilter,c.clear]]){
      section.choices.replaceChildren();
      const values=colors.slice();if(normalizeHighlight(active)&&!values.includes(active))values.push(active);
      if(rows.some(r=>!normalizeHighlight(r[HIGHLIGHT_FIELD]))||active==="none")values.push("none");
      for(const value of values){
        const name=value==="none"?c.none:colorName(value);
        const b=button("",()=>{if(canView()){apply(value);collapse();sync();}});
        b.className="ph-color-choice";b.title=name;b.setAttribute("aria-label",name);b.setAttribute("aria-pressed",String(active===value));b.append(swatch(value));section.choices.append(b);
      }
      if(active){
        const b=button("×",()=>{if(canView()){apply("");collapse();sync();}});
        b.className="ph-color-choice ph-color-clear";b.title=clearLabel;b.setAttribute("aria-label",clearLabel);section.choices.append(b);
      }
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
