/* Optional navigation only: never changes timers, schedules or card controls. */
const WORDS = {
 en:{title:'Timer navigator',show:'Show timer orbit',hide:'Hide timer orbit',pause:'Pause orbit',play:'Play orbit',speed:'Orbit speed',open:'Open selected timer',openSection:'Open selected section',grid:'Grid timer and section selector',orbit:'Orbital timer and section selector',home:'Return M7 to center',brand:'M7 AI.G on Instagram'},
 ar:{title:'مستكشف العدادات',show:'عرض مدار العدادات',hide:'إخفاء مدار العدادات',pause:'إيقاف حركة المدار',play:'تشغيل حركة المدار',speed:'سرعة المدار',open:'فتح العداد المحدد',openSection:'فتح القسم المحدد',grid:'شبكة العدادات والأقسام',orbit:'مدار العدادات والأقسام',home:'إعادة M7 إلى المركز',brand:'M7 AI.G على إنستغرام'}
};

export function createTimerNavigator(host) {
 const narrow = matchMedia('(max-width: 700px), (prefers-reduced-motion: reduce), (pointer: coarse)');
 let choice=null;try{const saved=localStorage.getItem('arc:orbitVisible');if(saved==='true'||saved==='false')choice=saved==='true';}catch{}
 let timers=[], selected='', lang='en', expanded=choice??!narrow.matches, paused=false, hovering=false, focused=false, speed=1, angle=0, last=0, frame=0, swapTimer=0;
 const button=(cls,text)=>{const el=document.createElement('button');el.type='button';el.className=cls;el.textContent=text;return el;};
 const toolbar=document.createElement('div');toolbar.className='timer-orbit-tools';
 const toggle=button('orbit-tool orbit-toggle','◎');
 const panel=document.createElement('div');panel.id='timer-orbit-panel';panel.hidden=true;
 const controls=document.createElement('div');controls.className='orbit-controls';
 const motion=button('orbit-tool orbit-motion','Ⅱ');
 const home=button('orbit-tool orbit-home','↶');
 const rate=button('orbit-tool orbit-rate','1×');
 const stage=document.createElement('div');stage.className='timer-orbit-stage';stage.setAttribute('role','group');
 const brand=document.createElement('a');brand.className='orbit-brand';brand.href='https://www.instagram.com/m7.ai.g/';brand.target='_blank';brand.rel='noopener noreferrer';
 const logo=document.createElement('img');logo.src='m7-liquid-glass.png';logo.alt='M7 AI.G';logo.width=104;logo.height=104;brand.append(logo);
 const ring=document.createElement('div');ring.className='timer-orbit-ring';ring.setAttribute('aria-hidden','true');
 const selectedName=document.createElement('span');selectedName.className='orbit-selected-name';selectedName.setAttribute('aria-live','polite');
 const open=button('btn orbit-open','');
 const destination=document.createElement('div');destination.className='orbit-destination';destination.append(selectedName,open);
 toolbar.append(toggle,home);controls.append(motion,rate);panel.append(controls,stage,destination);host.append(toolbar,panel);
 host.hidden=false;
 const label=(el,text)=>{el.title=text;el.setAttribute('aria-label',text);};
 const isGrid=()=>narrow.matches||timers.length>12;
 const active=()=>expanded&&!paused&&!focused&&!isGrid()&&!document.hidden;
 const draw=()=>{
  const grid=isGrid();stage.classList.toggle('orbit-grid',grid);
  const nodes=[...stage.querySelectorAll('.orbit-planet,.orbit-brand')], rest=nodes.filter(n=>(n===brand?'':n.dataset.navId)!==selected);
  nodes.forEach(n=>{
   const center=(n===brand?'':n.dataset.navId)===selected;
   n.classList.toggle('orbit-center',center);if(n!==brand)n.setAttribute('aria-pressed',String(center));
   if(grid){n.style.removeProperty('left');n.style.removeProperty('top');return;}
   const i=rest.indexOf(n), a=angle+i*2*Math.PI/Math.max(rest.length,1);
   n.style.left=(center?50:50+39*Math.cos(a))+'%';n.style.top=(center?50:50+38*Math.sin(a))+'%';
  });
 };
 const tick=now=>{
   frame=0;
   if(!active()){last=0;return;}
   if(last) angle=(angle+Math.min(70,now-last)*0.00016*speed*(hovering?0.18:1))%(2*Math.PI);
   last=now;draw();frame=requestAnimationFrame(tick);
 };
 const syncAnimation=()=>{
   if(active()&&!frame){last=0;frame=requestAnimationFrame(tick);}
   else if(!active()&&frame){cancelAnimationFrame(frame);frame=0;last=0;}
 };
 const refresh=()=>{
   const w=WORDS[lang]; label(toggle,expanded?w.hide:w.show);toggle.textContent=expanded?'▦':'◎';
   toggle.setAttribute('aria-expanded',String(expanded));toggle.setAttribute('aria-controls',panel.id);
   panel.hidden=!expanded;label(motion,paused?w.play:w.pause);motion.textContent=paused?'▶':'Ⅱ';motion.setAttribute('aria-pressed',String(paused));
   label(rate,w.speed+' '+speed+'×');rate.textContent=speed+'×';
   controls.hidden=isGrid();stage.setAttribute('aria-label',isGrid()?w.grid:w.orbit);
   const current=timers.find(x=>x.id===selected);selectedName.textContent=current?.name||'';open.textContent=current?.section?(w.openSection||WORDS.en.openSection):w.open;open.hidden=!selected;destination.hidden=!selected;home.hidden=!expanded||!selected;label(home,w.home);label(brand,w.brand);
   draw();syncAnimation();
 };
 const render=()=>{
   stage.replaceChildren(ring,brand);
   timers.forEach(x=>{
    const node=button('orbit-planet','');node.dataset.navId=x.id;if(x.section)node.dataset.section=x.id;else node.dataset.timer=x.id;node.style.setProperty('--planet','var('+x.color+')');
    const icon=document.createElement('span');icon.className='orbit-glyph';icon.textContent=x.glyph;icon.setAttribute('aria-hidden','true');
    const name=document.createElement('span');name.className='orbit-label';name.textContent=x.name;
    node.append(icon,name);label(node,x.name);node.addEventListener('click',()=>{if(selected===x.id){openSelected();return;}stage.classList.add('orbit-swapping');clearTimeout(swapTimer);swapTimer=setTimeout(()=>stage.classList.remove('orbit-swapping'),440);selected=x.id;refresh();});
    stage.append(node);
   });
   refresh();
 };
 toggle.addEventListener('click',()=>{expanded=!expanded;choice=expanded;try{localStorage.setItem('arc:orbitVisible',String(choice));}catch{}refresh();});
 home.addEventListener('click',()=>{selected='';refresh();brand.focus({preventScroll:true});});
 motion.addEventListener('click',()=>{paused=!paused;refresh();});
 rate.addEventListener('click',()=>{speed=speed===1?2:speed===2?3:1;refresh();});
 panel.addEventListener('pointerenter',()=>{hovering=true;syncAnimation();});
 panel.addEventListener('pointerleave',()=>{hovering=false;syncAnimation();});
 panel.addEventListener('focusin',e=>{focused=e.target.matches(':focus-visible');syncAnimation();});
 panel.addEventListener('focusout',e=>{focused=!!e.relatedTarget && panel.contains(e.relatedTarget) && e.relatedTarget.matches(':focus-visible');syncAnimation();});
 document.addEventListener('visibilitychange',syncAnimation);
 narrow.addEventListener('change',()=>{if(choice===null)expanded=!narrow.matches;refresh();});
 open.addEventListener('click',openSelected);
 function openSelected(){
   const item=timers.find(x=>x.id===selected);
   if(item?.section){const section=document.getElementById(item.id);if(!section)return;section.open=true;section.scrollIntoView({block:'center',behavior:'auto'});section.querySelector('summary')?.focus({preventScroll:true});return;}
   const card=document.getElementById('big-'+selected)?.closest('.card');
   if(!card)return;
   const details=card.querySelector('.card-settings');
   if(details)details.open=true;
   card.scrollIntoView({block:'center',behavior:'auto'});
   const target=details?.querySelector('summary')||card.querySelector('.x');
   target?.focus({preventScroll:true});
 }
 return {update(data,locale){timers=data;lang=WORDS[locale]?locale:'en';if(!timers.some(x=>x.id===selected))selected='';render();}};
}
