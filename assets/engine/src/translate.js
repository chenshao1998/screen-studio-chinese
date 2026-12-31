'use strict';
function localize(entries,expected,templates=[]) {
  if(self!==top || self.origin!=='file://' || document.baseURI!==expected ||
     location.href!=='about:blank' || !self.opener) return false;
  if(self.__sszh) return true;
  const norm=s=>s.trim().replace(/\s+/g,' ').replace(/’/g,"'").replace(/…/g,'...').toLowerCase();
  const words=new Map(Object.entries(entries).map(([k,v])=>[norm(k),v]));
  const ranges=templates.map(([a,b])=>[...norm(a).replace(' - ',' — ').split('{n}'),b]);
  const ignore='script,style,code,pre,kbd,textarea,svg,video,audio,canvas,[contenteditable]:not([contenteditable="false"]),[role="textbox"],[translate=no],[data-project-name],[data-filename],[data-transcript],[data-caption],[data-user-content],[spellcheck=false],.sc-omzgq2-0,.sc-69p1br-0,.icon';
  function convert(s){
    if(!s||s.length>600||!/[a-z]/i.test(s))return;
    const raw=s.trim(), key=norm(raw);
    if(/[0-9]/.test(key)){
      const line=key.replace(' - ',' — ');
      for(const [a,b,value] of ranges){
        if(!line.startsWith(a)||!line.endsWith(b))continue;
        const digits=line.slice(a.length,line.length-b.length);
        if(/^[0-9]+([.:,][0-9]+)*$/.test(digits))return s.replace(raw,()=>value.replace('{n}',digits));
      }
    }
    const result=words.get(key) || (key.endsWith('...')&&words.get(key.slice(0,-3))?words.get(key.slice(0,-3))+'…':null);
    if(result && result!==raw)return s.replace(raw,()=>result);
  }
  function text(n){
    if(!/[a-z]/i.test(n.data)||!n.parentElement||n.parentElement.closest(ignore)||n.parentElement.isContentEditable)return;
    const v=convert(n.data);
    if(v)n.data=v;
  }
  const props=['title','placeholder','aria-label','data-tooltip'];
  function attrs(e){
    if(e.closest(ignore)&&!e.matches('input,textarea'))return;
    for(const k of props){
      const v=convert(e.getAttribute(k));
      if(v)e.setAttribute(k,v);
    }
  }
  function scan(root){
    if(root.nodeType===3)return text(root);
    if(root.nodeType!==1||root.closest(ignore)&&!root.matches('textarea'))return;
    attrs(root);
    for(const el of root.querySelectorAll('[title],[aria-label],[placeholder],[data-tooltip]'))attrs(el);
    const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
    while(w.nextNode())text(w.currentNode);
  }
  function start(){
    if(!document.body?.classList.contains('child-window'))return false;
    scan(document.body);
    const watch=new MutationObserver(records=>{
      for(const m of records){
        if(m.type==='attributes')attrs(m.target);
        else if(m.type==='characterData')text(m.target);
        else for(const n of m.addedNodes)scan(n);
      }
    });
    watch.observe(document.body,{subtree:true,childList:true,characterData:true,attributeFilter:props});
    self.__sszh=true;
    return true;
  }
  return start();
}
module.exports=localize;
