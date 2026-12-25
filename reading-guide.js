/* M7 reading guide: highlight the rendered line under the pointer. */
document.addEventListener('DOMContentLoaded', () => {
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const selector = '.sub,.hero-note,.card-settings > .hint,.utility p,.faq p';
  let paragraph = null, pending = 0, y = 0;
  function clear() {
    if (pending) cancelAnimationFrame(pending);
    pending = 0;
    if (paragraph) {
      paragraph.classList.remove('is-reading');
      for (const variable of ['--reading-x','--reading-y','--reading-w']) paragraph.style.removeProperty(variable);
    }
    paragraph = null;
  }
  function draw() {
    pending = 0;
    if (!paragraph || !paragraph.isConnected || !fine.matches) return clear();
    const box = paragraph.getBoundingClientRect();
    if (!box.width || !box.height || !paragraph.offsetWidth) return clear();
    const scale = box.width / paragraph.offsetWidth;
    const range = document.createRange();
    const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT);
    const fragments = [];
    while (walker.nextNode()) {
      if (!walker.currentNode.textContent.trim()) continue;
      range.selectNodeContents(walker.currentNode);
      for (const rect of range.getClientRects()) if (rect.width > 0 && rect.height > 0) fragments.push(rect);
    }
    if (!fragments.length) return clear();
    const closest = fragments.reduce((best, rect) => Math.abs((rect.top + rect.bottom)/2-y) < Math.abs((best.top + best.bottom)/2-y) ? rect : best);
    const center = (closest.top + closest.bottom)/2;
    const line = fragments.filter(rect => Math.abs((rect.top+rect.bottom)/2-center) < Math.max(4,closest.height*.35));
    const left = Math.max(box.left,Math.min(...line.map(rect=>rect.left)));
    const right = Math.min(box.right,Math.max(...line.map(rect=>rect.right)));
    const bottom = Math.min(box.bottom,Math.max(...line.map(rect=>rect.bottom))+2);
    paragraph.style.setProperty('--reading-x',((left-box.left)/scale)+'px');
    paragraph.style.setProperty('--reading-y',((bottom-box.top)/scale)+'px');
    paragraph.style.setProperty('--reading-w',((right-left)/scale)+'px');
    paragraph.classList.add('is-reading');
  }
  document.addEventListener('pointermove',event=>{
    if(!fine.matches || event.pointerType === 'touch') return clear();
    const target = event.target.closest(selector);
    if (!target) return clear();
    if (paragraph !== target) { clear(); paragraph=target; paragraph.classList.add('reading-guide'); }
    y=event.clientY;
    if(!pending) pending=requestAnimationFrame(draw);
  },{passive:true});
  document.addEventListener('pointerleave',clear);
  window.addEventListener('blur',clear);
  window.addEventListener('resize',clear);
  window.addEventListener('scroll',clear,{passive:true});
  fine.addEventListener('change',clear);
});
