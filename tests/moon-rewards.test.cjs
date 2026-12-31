const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../scripts/idle-poke-moon/moon-rewards.user.js'),'utf8');

function boot(mode='dock', savedPosition, options={}) {
  const elements=[], calls=[], buttons=[], appended=[], storage=new Map([['pmi_token','mock-only']]);
  for(const [k,v] of Object.entries(options.saved||{}))storage.set(k,JSON.stringify(v));
  if(savedPosition)storage.set('mxrvit.moonRewards.position.v1',JSON.stringify(savedPosition));
  const windowEvents={},timers=new Map(),clipboard=[];let seq=0;
  class Element {
    constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.listeners={};this.style={};this.dataset={};this.hidden=false;const classes=new Set();this.classList={add:x=>classes.add(x),contains:x=>classes.has(x)};elements.push(this)}
    append(...els){for(const e of els){this.children.push(e);e.parentNode=this;appended.push(e)}}
    setAttribute(k,v){this[k]=v}
    addEventListener(k,v){this.listeners[k]=v}
    getBoundingClientRect(){return {left:parseFloat(this.style.left)||12,top:parseFloat(this.style.top)||12,width:300,height:340}}
    focus(){}
    select(){this.selected=true}
    setPointerCapture(){}
    getContext(){return new Proxy({},{get:()=>()=>{},set:()=>true})}
  }
  const body=new Element('body'),head=new Element('head');
  const document={body,head,createElement:t=>new Element(t),getElementById:id=>elements.find(e=>e.id===id)};
  const ctx={document,navigator:{clipboard:{writeText:async text=>{if(options.clipboardError)throw Error("denied");clipboard.push(text)}}},location:new URL('https://idlepokemoon.com.br/play'),URL,AbortController,Date,Intl,localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>{if(options.storageError)throw Error('quota');storage.set(k,v)}},innerWidth:900,innerHeight:700,setTimeout:(fn,ms)=>{timers.set(++seq,{fn,ms});return seq},clearTimeout(id){timers.delete(id)},addEventListener(k,v){windowEvents[k]=v},fetch:async(url,opts)=>{
    const p=new URL(url),data=opts.body?JSON.parse(opts.body):null;
    assert.equal(p.origin,'https://idlepokemoon.com.br');
    calls.push(data?.action||p.pathname);
    const override=options.responses?.[data?.action||p.pathname];
    if(override)return {ok:override.status>=200&&override.status<300,status:override.status,json:async()=>{if(override.invalidJson)throw Error('invalid JSON');return override.body}};
    if(options.fail && data?.action==='moonClaimMissions')return {ok:false,status:503};
    const body=data?.action==='moonClaimMissions'?{missoes:{mp:40}}:data?.action==='moonClaimAll'?{resgatados:[['free',1]]}:p.pathname==='/api/quests'?{lista:[{id:1,pronta:true,resgatada:false,travada:false},{id:2,pronta:true,resgatada:true,travada:false},{id:3,pronta:true,resgatada:false,travada:true}]}:{ok:true};
    if(data?.action==='questclaim')assert.equal(data.id,1);
    return {ok:true,status:200,json:async()=>body};
  }};
  ctx.window=ctx;
  // Contract observed in shared dock: register sets hidden and creates the button.
  // It does not attach the panel to the document.
  if(mode!=='absent')ctx.__kjdMoonDockV2={register(id,label,canvas,panel){
    assert.equal(canvas.width,32); assert.equal(canvas.height,32);
    panel.hidden=true;
    if(mode==='throws')throw Error('unavailable');
    buttons.push(()=>{panel.hidden=!panel.hidden});
    return {};
  }};
  vm.createContext(ctx);
  vm.runInContext(source,ctx);
  return {document,ctx,calls,buttons,storage,clipboard,windowEvents,timers,panel:document.getElementById('moon-rewards-panel'),elements,rerun:()=>vm.runInContext(source,ctx)};
}

test('dock controls a mounted, positioned panel on every click',()=>{
  const r=boot();
  assert.equal(r.buttons.length,1);
  assert.equal(r.panel.parentNode,r.document.body);
  assert.equal(r.panel.classList.contains('mr-floating'),true);
  assert.equal(r.panel.hidden,true);
  r.buttons[0]();assert.equal(r.panel.hidden,false);
  r.buttons[0]();assert.equal(r.panel.hidden,true);
  r.rerun();assert.equal(r.elements.filter(e=>e.id==='moon-rewards-panel').length,1);
  assert.equal(r.calls.length,0);
});
test('standalone panel is visible without dock',()=>{
  const r=boot('absent');
  assert.equal(r.panel.parentNode,r.document.body);
  assert.equal(r.panel.classList.contains('mr-floating'),true);
  assert.equal(r.panel.hidden,false);
});
test('fallback is visible if dock registration throws after hiding panel',()=>{
  const r=boot('throws');assert.equal(r.panel.parentNode,r.document.body);assert.equal(r.panel.hidden,false);
});
test('manual claim retains the same order and quest filters',async()=>{
  const r=boot();
  await r.document.getElementById('moon-rewards-now').listeners.click();
  assert.deepEqual(r.calls,['moonClaimMissions','moonClaimAll','/api/quests','questclaim']);
  assert.match(r.document.getElementById('moon-rewards-status').textContent,/40 MP/);
});

test('dragging the title moves the panel and persists its position',()=>{
  const r=boot();
  r.buttons[0]();
  const handle=r.document.getElementById('moon-rewards-drag');
  assert.ok(handle,'drag handle exists');
  const pointer=(clientX,clientY)=>({pointerId:1,button:0,clientX,clientY,preventDefault(){}});
  handle.listeners.pointerdown(pointer(40,40));
  handle.listeners.pointermove(pointer(140,160));
  handle.listeners.pointerup(pointer(140,160));
  assert.equal(r.panel.style.left,'112px');
  assert.equal(r.panel.style.top,'132px');
  assert.deepEqual(JSON.parse(r.storage.get('mxrvit.moonRewards.position.v1')),{x:112,y:132});
  assert.equal(r.calls.length,0);
});
test('stored position is restored and clamped to the viewport',()=>{
  const r=boot('absent',{x:1800,y:1500});
  assert.equal(r.panel.style.left,'592px'); assert.equal(r.panel.style.top,'352px');
  r.ctx.innerWidth=450;r.ctx.innerHeight=400;
  r.windowEvents.resize();
  assert.equal(r.panel.style.left,'142px');assert.equal(r.panel.style.top,'52px');
});

const PREF='mxrvit.moonRewards.settings.v2';
const OLD='mxrvit.moonRewards.settings.v1';
const byId=(r,id)=>r.document.getElementById('moon-rewards-'+id);
test('new version defaults to automatic every five minutes on each session',()=>{
  for(let i=0;i<3;i++){
    const r=boot('dock',undefined,{saved:i===0?{[OLD]:{auto:false,minutes:15,quests:false}}:{}});
    assert.equal(byId(r,'auto').checked,true);
    assert.equal(byId(r,'interval').value,'5');
    assert.equal([...r.timers.values()][0].ms,300000);
    assert.equal(JSON.parse(r.storage.get(PREF)).auto,true);
    if(i===0)assert.equal(byId(r,'quests').checked,false);
  }
});
test('explicit preferences survive script reload independently',()=>{
  const r=boot();byId(r,'interval').value='12';byId(r,'interval').listeners.change();
  byId(r,'auto').checked=false;byId(r,'auto').listeners.change();
  const next=boot('dock',undefined,{saved:{[PREF]:JSON.parse(r.storage.get(PREF))}});
  assert.equal(byId(next,'interval').value,'12');
  assert.equal(byId(next,'auto').checked,false);
  assert.equal(next.timers.size,0);
});
test('API failure pauses execution without losing automatic preference; pause survives reload',async()=>{
  const r=boot('dock',undefined,{fail:true});
  await byId(r,'now').listeners.click();
  assert.equal(byId(r,'auto').checked,true);
  assert.equal(r.timers.size,0);
  const saved=JSON.parse(r.storage.get(PREF));
  assert.equal(saved.auto,true);assert.equal(saved.paused,true);
  const next=boot('dock',undefined,{saved:{[PREF]:saved}});
  assert.equal(next.timers.size,0);
  assert.match(byId(next,'next').textContent,/pausad/i);
  await byId(next,'now').listeners.click();
  assert.equal(JSON.parse(next.storage.get(PREF)).paused,false);
  assert.equal([...next.timers.values()][0].ms,300000);
});
test('closing dock panel does not stop automatic timer and it opens again',()=>{
  const r=boot(); r.buttons[0]();
  byId(r,'close').listeners.click();
  assert.equal(r.panel.hidden,true);assert.equal(r.timers.size,1);
  r.buttons[0]();assert.equal(r.panel.hidden,false);
});
test('standalone close provides a way to reopen the panel',()=>{
  const r=boot('absent');byId(r,'close').listeners.click();
  assert.equal(r.panel.hidden,true);assert.equal(byId(r,'reopen').hidden,false);
  byId(r,'reopen').listeners.click();assert.equal(r.panel.hidden,false);
});
test('storage write failure remains visible after scheduling',()=>{
  const r=boot('dock',undefined,{storageError:true});
  assert.match(byId(r,'saved').textContent,/n[aã]o (foi|salv)|sess[aã]o/i);
});
test('HTTP 400 with explicit nothing-to-claim message is a normal empty stage',async()=>{
  const r=boot('dock',undefined,{saved:{[PREF]:{auto:true,minutes:5,quests:true,paused:true}},responses:{
    moonClaimMissions:{status:400,body:{err:'Nenhuma missão concluída para resgatar.'}},
    moonClaimAll:{status:400,body:{err:'Nada pronto para resgatar agora.'}},
    '/api/quests':{status:200,body:{lista:[]}}
  }});
  await byId(r,'now').listeners.click();
  assert.deepEqual(r.calls,['moonClaimMissions','moonClaimAll','/api/quests']);
  assert.match(byId(r,'status').textContent,/Nada pronto para resgatar agora/);
  assert.equal(JSON.parse(r.storage.get(PREF)).paused,false);
  assert.equal([...r.timers.values()][0].ms,300000);
});
test('empty missions do not prevent collecting ready track rewards',async()=>{
  const r=boot('dock',undefined,{responses:{
    moonClaimMissions:{status:400,body:{err:'Nada para resgatar'}},
    '/api/quests':{status:200,body:{lista:[]}}
  }});
  await byId(r,'now').listeners.click();
  assert.deepEqual(r.calls,['moonClaimMissions','moonClaimAll','/api/quests']);
  assert.match(byId(r,'status').textContent,/1 prêmio/);
  assert.equal(r.timers.size,1);
});
test('unknown HTTP 400, invalid JSON, auth/rate limit and server errors remain failures',async()=>{
  for(const response of [
    {status:400,body:{err:'Operação inválida'}},
    {status:400,body:{}},
    {status:400,invalidJson:true},
    ...[401,403,429,500].map(status=>({status,body:{err:'Nada para resgatar'}}))
  ]){
    const r=boot('dock',undefined,{responses:{moonClaimMissions:response}});
    await byId(r,'now').listeners.click();
    assert.deepEqual(r.calls,['moonClaimMissions']);
    assert.equal(byId(r,'status').dataset.kind,'error');
    assert.equal(JSON.parse(r.storage.get(PREF)).auto,true);
    assert.equal(JSON.parse(r.storage.get(PREF)).paused,true);
    assert.equal(r.timers.size,0);
  }
});
test('unknown HTTP 400 exposes a user-copyable sanitized diagnosis',async()=>{
  const r=boot('dock',undefined,{responses:{moonClaimMissions:{status:400,body:{err:'Sem missões elegíveis nesta etapa.'}}}});
  await byId(r,'now').listeners.click();
  assert.equal(byId(r,'copy-error').hidden,false);
  await byId(r,'copy-error').listeners.click();
  assert.equal(r.clipboard.length,1);
  assert.match(r.clipboard[0],/1\.0\.6/);
  assert.match(r.clipboard[0],/moonClaimMissions/);
  assert.match(r.clipboard[0],/HTTP 400/);
  assert.match(r.clipboard[0],/Sem missões elegíveis nesta etapa/);
  assert.equal(r.timers.size,0);
});
test('copy diagnosis never includes the session token, URL or response payload',async()=>{
  const r=boot('dock',undefined,{responses:{moonClaimMissions:{status:400,body:{
    err:'Falha na requisição mock-only https://idlepokemoon.com.br/?token=private&email=user@example.com',
    unrelated:'DO NOT COPY PAYLOAD'
  }}}});
  await byId(r,'now').listeners.click();
  await byId(r,'copy-error').listeners.click();
  const text=r.clipboard[0];
  assert.doesNotMatch(text,/mock-only|https:\/\/|private|user@example\.com|DO NOT COPY PAYLOAD/);
  assert.match(text,/HTTP 400/);
  assert.equal([...r.storage.values()].some(v=>v.includes('DO NOT COPY PAYLOAD')),false);
});
test('clipboard permission failure exposes selectable local diagnostic instead',async()=>{
  const r=boot('dock',undefined,{clipboardError:true,fail:true});
  await byId(r,'now').listeners.click();
  await byId(r,'copy-error').listeners.click();
  const fallback=byId(r,'diagnostic');
  assert.equal(fallback.hidden,false);
  assert.equal(fallback.selected,true);
  assert.match(fallback.value,/HTTP 503/);
});
test('copy button is hidden after successful cycle',async()=>{
  const responses={moonClaimMissions:{status:400,body:{err:'Falha temporária'}}};
  const r=boot('dock',undefined,{responses});
  await byId(r,'now').listeners.click();
  assert.equal(byId(r,'copy-error').hidden,false);
  delete responses.moonClaimMissions;
  await byId(r,'now').listeners.click();
  assert.equal(byId(r,'copy-error').hidden,true);
});
test('exact observed game error "Nenhuma missão pronta agora." is empty even with HTTP 400',async()=>{
  const r=boot('dock',undefined,{responses:{
    moonClaimMissions:{status:400,body:{err:'Nenhuma missão pronta agora.'}},
    moonClaimAll:{status:200,body:{resgatados:[]}},
    '/api/quests':{status:200,body:{lista:[]}}
  }});
  await byId(r,'now').listeners.click();
  assert.deepEqual(r.calls,['moonClaimMissions','moonClaimAll','/api/quests']);
  assert.equal(byId(r,'status').dataset.kind,'ok');
  assert.match(byId(r,'status').textContent,/Nada pronto para resgatar agora/);
  assert.equal([...r.timers.values()][0].ms,300000);
  assert.equal(byId(r,'copy-error').hidden,true);
});
test('upgrade clears the stale pre-fix pause once without resetting user preferences',()=>{
  const r=boot('dock',undefined,{saved:{[PREF]:{auto:true,minutes:7,quests:false,paused:true}}});
  assert.equal(byId(r,'auto').checked,true);
  assert.equal(byId(r,'interval').value,'7');
  assert.equal(byId(r,'quests').checked,false);
  assert.doesNotMatch(byId(r,'next').textContent,/pausad/i);
  assert.equal([...r.timers.values()][0].ms,420000);
  const settings=JSON.parse(r.storage.get(PREF));
  assert.equal(settings.paused,false);
  assert.equal(settings.pauseSchema,1);
  const reloaded=boot('dock',undefined,{saved:{[PREF]:{...settings,paused:true}}});
  assert.match(byId(reloaded,'next').textContent,/pausad/i);
  assert.equal(reloaded.timers.size,0);
});
test('upgrade preserves explicitly disabled automatic mode',()=>{
  const r=boot('dock',undefined,{saved:{[PREF]:{auto:false,minutes:5,quests:true,paused:true}}});
  assert.equal(byId(r,'auto').checked,false);
  assert.equal(r.timers.size,0);
});