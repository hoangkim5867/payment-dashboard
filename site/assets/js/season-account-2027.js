/* Account-scoped appearance preferences. No remote data or business permissions. */
(() => {
 'use strict';
 const START=Date.parse('2026-12-26T00:00:00+07:00');
 const vietnam=new Set(['lehoangoanh','huynhbuiphuongly','huynhthithuytrang','lamhailam','lenguyenxuanan','nguyencaonganthe','nguyenhoanhthu','nguyenthimylinh','nguyenthinhuquynh','phungtuephuong','tranthikimtrinh','tranthithuthao','truonggiaman','truongvoanhthu']);
 const excluded=new Set(['nguyenthanhlam']);
 const login=v=>String(v||'').trim().toLowerCase().split('@')[0];
 const active=(user,profile)=>Boolean(user?.uid&&profile&&['admin','staff'].includes(String(profile.role||'').toLowerCase())&&profile.disabled!==true&&profile.active!==false);
 const defaultTet=(user,profile)=>{
  if(!active(user,profile))return false;
  const aliases=[login(user.email),login(profile.username)].filter(Boolean);
  return !aliases.some(a=>excluded.has(a))&&aliases.some(a=>vietnam.has(a));
 };
 const key=(surface,uid)=>'cscec.season.2027.'+surface+'.'+uid;
 const memory=new Map();
 function read(surface,uid){
  if(!uid)return null;
  const k=key(surface,uid);
  try{return localStorage.getItem(k)||memory.get(k)||null;}catch{return memory.get(k)||null;}
 }
 function write(surface,uid,value){
  if(!uid)return;
  const k=key(surface,uid);memory.set(k,value);
  try{localStorage.setItem(k,value);}catch{}
 }
 function resolve(surface,user,profile,allowed,fallback,now=Date.now()){
  if(now<START||!active(user,profile))return null;
  const previous=read(surface,user.uid);
  if(allowed.includes(previous))return previous;
  const value=fallback(defaultTet(user,profile));
  write(surface,user.uid,value);
  return value;
 }
 window.CscecSeasonAccount=Object.freeze({START,active,defaultTet,read,write,resolve});
})();
