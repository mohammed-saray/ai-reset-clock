import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, realpath, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, dirname, basename } from 'node:path';
import { pathToFileURL } from 'node:url';
import {createServer} from 'node:http';
const chrome = process.env.CHROME_EXE || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const profile = await mkdtemp(join(tmpdir(), 'pic18-test-'));
const child = spawn(chrome, ['--headless=new','--remote-debugging-port=0','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-component-update','--disable-sync','--disable-default-apps','--window-size=1400,950','about:blank'], {stdio:'ignore',windowsHide:true});
const wait = ms => new Promise(r=>setTimeout(r,ms));
let socket, seq = 0;
const pending = new Map(), errors=[];
let passed=0;
async function rpc(method,params={}) {
 const id=++seq;
 return new Promise((resolve,reject)=>{
  pending.set(id,{resolve,reject});
  socket.send(JSON.stringify({id,method,params}));
 });
}
async function evaluate(expression) {
 const reply=await rpc('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
 if(reply.exceptionDetails) throw new Error(JSON.stringify(reply.exceptionDetails));
 return reply.result.value;
}
function check(name,value,expected){assert.deepEqual(value,expected,name);console.log('PASS',name);passed++;}
const server=createServer(async(req,res)=>{
 try{const file=req.url==='/'?'index.html':req.url.slice(1);if(!/^[a-z0-9.-]+$/i.test(file))throw Error('invalid');const data=await readFile(resolve(file));res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.png')?'image/png':'text/html');res.end(data);}catch{res.writeHead(404);res.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const page='http://127.0.0.1:'+server.address().port+'/';try {
 let port;
 for(let n=0;n<80;n++){try{port=Number((await readFile(join(profile,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0]);if(port)break;}catch{}await wait(150);}
 assert(port,'Chrome debug port ready');
 const targets=await fetch('http://127.0.0.1:'+port+'/json/list').then(r=>r.json());
 const target=targets.find(x=>x.type==='page');
 socket=new WebSocket(target.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true});});
 socket.addEventListener('message',e=>{
  const msg=JSON.parse(e.data);
  if(msg.id){const p=pending.get(msg.id);if(!p)return;pending.delete(msg.id);msg.error?p.reject(Error(JSON.stringify(msg.error))):p.resolve(msg.result);}
  else if(msg.method==='Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.text);
 });
 await rpc('Runtime.enable');
 await rpc('Page.enable');
 await rpc('Emulation.setDeviceMetricsOverride',{width:1400,height:950,deviceScaleFactor:1,mobile:false});
 await rpc('Page.navigate',{url:page});
 for(let n=0;n<40;n++){if(await evaluate("document.readyState==='complete' && !!document.querySelector('#big-gemini')"))break;await wait(100);}
 check('desktop first entry enables orbit but preserves dashboard',await evaluate("!document.querySelector('#timer-orbit-panel').hidden && document.querySelector('#grid').children.length===5"),true);
 await evaluate("document.querySelector('.orbit-toggle').click()");check('icon-only toggle closes orbit',await evaluate("document.querySelector('#timer-orbit-panel').hidden && document.querySelector('.orbit-toggle').textContent==='◎'"),true);
 check('logo loaded',await evaluate("document.querySelector('.signature img').naturalWidth>0"),true);
 await evaluate("document.querySelector('.orbit-toggle').click()");await rpc('Input.dispatchMouseEvent',{type:'mouseMoved',x:2,y:2});
 check('five timers in orbit',await evaluate("document.querySelectorAll('.orbit-planet[data-timer]').length"),5);
 check('actual M7 logo centered, not a timer',await evaluate("document.querySelector('.orbit-center').matches('a.orbit-brand') && document.querySelector('.orbit-brand img').naturalWidth>0 && !document.querySelector('.orbit-brand').hasAttribute('data-timer')"),true);
 check('logo direct Instagram link with safe new tab',await evaluate("[document.querySelector('.orbit-brand').href,document.querySelector('.orbit-brand').target,document.querySelector('.orbit-brand').rel]"),['https://www.instagram.com/m7.ai.g/','_blank','noopener noreferrer']);
 const position=()=>evaluate("(()=>{const n=document.querySelector('[data-timer=claude5]');return Math.atan2((parseFloat(n.style.top)-50)/38,(parseFloat(n.style.left)-50)/39);})()");
 await wait(300);let a=await position(); await wait(1100);const normal=Math.abs(await position()-a);check('orbital motion',normal>0.02,true);
 const hover=await evaluate("(()=>{const r=document.querySelector('.orbit-center').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()");
 await rpc('Input.dispatchMouseEvent',{type:'mouseMoved',...hover});await wait(150);a=await position();await wait(1100);const slow=Math.abs(await position()-a);console.log('motion sample',normal,slow,hover);check('real pointer significantly slows without stopping',slow>0.001 && slow<normal*0.7,true);
 await evaluate("document.querySelector('[data-timer=claude5]').click()"); await wait(450);
 check('selection moves to center',await evaluate("document.querySelector('.orbit-center').dataset.timer"),'claude5');
 check('selection alone does not alter timer',await evaluate("document.querySelector('#big-claude5').textContent.length<=2"),true);
 await evaluate("document.querySelector('.orbit-open').click()");
 check('selected existing configuration opens',await evaluate("document.querySelector('#big-claude5').closest('.card').querySelector('details').open"),true);
 await evaluate("document.querySelector('.orbit-home').click();document.activeElement.blur()");check('return restores M7 center',await evaluate("document.querySelector('.orbit-center').matches('a.orbit-brand') && document.querySelector('.orbit-open').hidden"),true);
 await evaluate("document.querySelector('.orbit-motion').click()");
 check('three real utility sections in same orbit',await evaluate("document.querySelectorAll('.orbit-planet[data-section]').length"),3);
 for(const id of ['utility-add','utility-tokens','utility-faq']){
   await evaluate("document.querySelector('[data-section="+id+"]').click()");
   check(id+' moves to center',await evaluate("document.querySelector('.orbit-center').dataset.section"),id);
   await evaluate("document.querySelector('.orbit-open').click()");
   check(id+' opens actual panel and focuses summary',await evaluate("document.getElementById('"+id+"').open && document.activeElement===document.getElementById('"+id+"').querySelector('summary')"),true);
   await evaluate("document.getElementById('"+id+"').open=false;document.querySelector('.orbit-home').click();document.activeElement.blur()");
 }
 await evaluate("document.querySelector('[data-section=utility-tokens]').click();document.querySelector('[data-section=utility-tokens]').click()");
 check('selected section icon directly opens existing content',await evaluate("document.getElementById('utility-tokens').open && document.activeElement===document.querySelector('#utility-tokens summary')"),true);
 await evaluate("document.getElementById('utility-tokens').open=false;document.querySelector('.orbit-home').click();document.activeElement.blur()");
 check('pause glyph/accessibility',await evaluate("document.querySelector('.orbit-motion').getAttribute('aria-pressed')"),'true');a=await position();await wait(300);check('explicit pause freezes orbit',await position(),a);
 await evaluate("document.querySelector('.orbit-rate').click()");
 check('speed to 2',await evaluate("document.querySelector('.orbit-rate').textContent"),'2×');
 await evaluate("document.querySelector('.orbit-rate').click()");
 check('speed to 3',await evaluate("document.querySelector('.orbit-rate').textContent"),'3×');
 await evaluate("document.querySelector('.orbit-motion').click();document.activeElement.blur();window.scrollTo(0,0)");
 await rpc('Input.dispatchMouseEvent',{type:'mouseMoved',x:3,y:3});
 const p=()=>evaluate("document.querySelector('[data-timer=gemini]').style.left");a=await p();await wait(500);check('resume motion',a!==await p(),true);
 await evaluate("document.querySelector('#cName').value='Orbit custom';document.querySelector('#cIn').value='2m';document.querySelector('#cAdd').click()");
 check('custom timer added',await evaluate("document.querySelectorAll('.orbit-planet[data-timer]').length"),6);
 check('nearest custom',await evaluate("document.querySelector('#next-name').textContent"),'Orbit custom');
 await evaluate("[...document.querySelectorAll('.orbit-planet[data-timer]')].at(-1).click();document.querySelector('.orbit-open').click()");
 check('custom selected card focus',await evaluate("document.activeElement.dataset.act"),'del');
 await evaluate("document.activeElement.click()");
 check('removed custom reflected',await evaluate("document.querySelectorAll('.orbit-planet[data-timer]').length"),5);
 await evaluate("document.querySelector('[data-timer=claudeW]').click();document.querySelector('.orbit-open').click();document.querySelector('[data-wd=claudeW]').value=2;document.querySelector('[data-wt=claudeW]').value='12:15';document.querySelector('[data-act=weekly][data-id=claudeW]').click()");
 check('weekly form values preserved',await evaluate("[document.querySelector('[data-wd=claudeW]').value,document.querySelector('[data-wt=claudeW]').value]"),['2','12:15']);
 await evaluate("document.querySelector('#lang').click()");
 check('RTL Arabic',await evaluate("[document.documentElement.lang,document.documentElement.dir]"),['ar','rtl']);
 check('weekly language rebuild',await evaluate("[document.querySelector('[data-wd=claudeW]').value,document.querySelector('[data-wt=claudeW]').value]"),['2','12:15']);
 await evaluate("window.scrollTo(0,0)");await wait(300);
 const coords=await evaluate("(()=>{const r=document.querySelector('.hero-note').getBoundingClientRect();return {x:r.right-30,y:r.top+8};})()");
 console.log("guide target",coords,await evaluate("({fine:matchMedia('(hover: hover) and (pointer: fine)').matches,at:document.elementFromPoint("+coords.x+","+coords.y+")?.className})"));await rpc('Input.dispatchMouseEvent',{type:'mouseMoved',...coords});await wait(200);
 check('reading underline real pointer',await evaluate("document.querySelector('.hero-note').classList.contains('is-reading')"),true);
 await rpc('Emulation.setDeviceMetricsOverride',{width:320,height:812,deviceScaleFactor:1,mobile:true});await rpc('Emulation.setTouchEmulationEnabled',{enabled:true});await wait(250);
 check('mobile grid fallback',await evaluate("document.querySelector('.timer-orbit-stage').classList.contains('orbit-grid')"),true);
 await evaluate("document.querySelector('[data-section=utility-faq]').click();document.querySelector('.orbit-open').click()");
 check('mobile section opens real FAQ',await evaluate("document.getElementById('utility-faq').open && document.activeElement===document.querySelector('#utility-faq summary')"),true);
 await evaluate("document.getElementById('utility-faq').open=false;document.querySelector('.orbit-home').click();document.activeElement.blur()");
 check('mobile no overflow',await evaluate("document.documentElement.scrollWidth<=document.documentElement.clientWidth+1"),true);
 await rpc('Emulation.setDeviceMetricsOverride',{width:1400,height:950,deviceScaleFactor:1,mobile:false});await rpc('Emulation.setTouchEmulationEnabled',{enabled:false});
 await rpc('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});await wait(100);
 check('reduced motion grid fallback',await evaluate("document.querySelector('.timer-orbit-stage').classList.contains('orbit-grid')"),true);
 await evaluate("document.querySelector('.orbit-toggle').click()");await rpc('Input.dispatchMouseEvent',{type:'mouseMoved',x:2,y:2});
 check('dashboard restored',await evaluate("document.querySelector('#timer-orbit-panel').hidden && document.querySelector('#grid').children.length===5"),true);
 await evaluate("localStorage.removeItem('arc:orbitVisible')");await rpc('Page.reload');await wait(400);
 check('first reduced-motion visit defaults to stable dashboard',await evaluate("document.querySelector('#timer-orbit-panel').hidden && document.querySelector('.timer-orbit-stage').classList.contains('orbit-grid')"),true);
 await rpc('Emulation.setEmulatedMedia',{features:[]});await rpc('Emulation.setDeviceMetricsOverride',{width:320,height:812,deviceScaleFactor:1,mobile:true});await rpc('Emulation.setTouchEmulationEnabled',{enabled:true});await wait(300);
 check('first mobile visit defaults to stable dashboard',await evaluate("document.querySelector('#timer-orbit-panel').hidden && document.querySelector('.timer-orbit-stage').classList.contains('orbit-grid')"),true);
 check('logo link retained in static selector',await evaluate("document.querySelector('.orbit-brand').href"),'https://www.instagram.com/m7.ai.g/');
 await rpc('Emulation.setDeviceMetricsOverride',{width:1400,height:950,deviceScaleFactor:1,mobile:false});await rpc('Emulation.setTouchEmulationEnabled',{enabled:false});await wait(300);
 check('fresh desktop mode auto-opens orbit',await evaluate("!document.querySelector('#timer-orbit-panel').hidden"),true);
 await evaluate("document.querySelector('.orbit-toggle').click()");await rpc('Page.reload');await wait(400);
 check('explicit closed preference preserved after reload',await evaluate("document.querySelector('#timer-orbit-panel').hidden"),true);
 check('no JS exceptions',errors,[]);
 console.log('All passed:',passed);
}finally{server.close();socket?.close();child.kill();await wait(250);try{await rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:100});}catch{}}