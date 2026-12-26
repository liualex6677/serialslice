(() => {
'use strict';
const $ = id => document.getElementById(id);
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
const icons = {
  wave:'M2 12h5l3-9 4 18 3-9h5', lock:'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3',
  book:'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5Q16 3 12 6v14',
  github:'M9 22v-3c-4 1-4-2-6-2m12 5v-4c0-1-.3-1.5-1-2 4-.4 7-2 7-7 0-1.5-.5-2.7-1.4-3.6.4-1 .4-2 0-3.4-1.2 0-2.5.5-3.7 1.5a13 13 0 0 0-7.8 0C6.9 2.5 5.6 2 4.4 2c-.4 1.4-.4 2.4 0 3.4A5 5 0 0 0 3 9c0 5 3 6.6 7 7-.7.5-1 1-1 2v2',
  upload:'M3 15v5h18v-5M12 16V3M7 8l5-5 5 5',download:'M3 15v5h18v-5M12 3v13m-5-5 5 5 5-5',
  share:'M14 4h6v6m0-6L10 14m0-9H4v15h15v-6',
  mouse:'M4 3l16 8-7 2-2 7z',select:'M8 3H3v5m13-5h5v5m0 8v5h-5m-8 0H3v-5M3 12h.1M12 3h.1M21 12h.1M12 21h.1',
  expand:'M8 4H4v4m12-4h4v4m0 8v4h-4m-8 0H4v-4',terminal:'M3 5l7 7-7 7m10-1h8',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',target:'M20 12a8 8 0 1 0-16 0 8 8 0 1 0 16 0M2 12h4m12 0h4M12 2v4m0 12v4m0-10h.1',
  bolt:'M14 2 4 14h7l-1 8 10-12h-7z',up:'m6 15 6-6 6 6',down:'m6 9 6 6 6-6',
  external:'M6 18 18 6M6 6h12v12',close:'M6 6l12 12M18 6 6 18',right:'M4 12h16m-7-7 7 7-7 7',
  copy:'M8 8h12v13H8zM4 16V3h12',alert:'M12 8v5m0 3h.1M22 12a10 10 0 1 0-20 0 10 10 0 1 0 20 0',
  warn:'M12 3 1.5 21h21zM12 10v4m0 3h.1',ok:'M22 12a10 10 0 1 0-20 0 10 10 0 1 0 20 0M7 12l3 3 7-7'
};
function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  const path = document.createElementNS(svg.namespaceURI,'path');
  for (const [attr,val] of Object.entries({width:17,height:17,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':1.8,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':true})) svg.setAttribute(attr,val);
  path.setAttribute('d',icons[name]);
  svg.append(path);
  return svg;
}
document.querySelectorAll('[data-i]').forEach(e => e.replaceWith(icon(e.dataset.i)));
const palette = ['#43e3c4','#ae93ff','#f7c466','#68bcff','#fd8fc5','#c1ed72','#df996c','#80e8ff'];
const eventStyle = type => type === 'Connected' ? ['#55deba','ok']
  : type === 'Warning' ? ['#efb963','warn'] : type ? ['#ff806d','alert'] : ['#66bfff','target'];
const log = $('log'), list = $('events'), canvas = $('chart'), ctx = canvas.getContext('2d');
let data, demo, visible, filtered, events, active, range, selecting, anchor, pointer, geo, hover;
let sampleLine = 28, eventHeight = 64;
const clamp = (n,a,b) => Math.max(a, Math.min(b,n));
const color = key => palette[data.keys.indexOf(key) % palette.length];
const number = n => String(+n.toPrecision(6));
const position = r => data.timed ? number(r.x) + ' s' : '#' + r.x;
const keyList = () => data.keys.filter(k => visible.has(k));
const plural = (n,name) => n.toLocaleString('en-US')+' '+name+(n===1?'':'s');
function notice(message) {
  const toast = $('toast');
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(notice.timer);
  notice.timer = setTimeout(()=>toast.hidden=true,3200);
}

function load(text,name,isExample=false) {
  if (!text.trim()) throw Error('Paste some serial output or choose a file first.');
  if (text.length > 8388608 || new Blob([text]).size > 8388608) throw Error('Select a smaller section of your log (8 MiB maximum).');
  if (text.includes('\0')) throw Error('Use a UTF-8 text file instead of a binary file.');
  const lineBreaks = text.matchAll(/\r\n?|\n/g);
  let count = /[\r\n]$/.test(text) ? 0 : 1;
  for (const _ of lineBreaks) if (++count > 100000) throw Error('Please split your file into sections of up to 100,000 lines.');
  const result = SliceParser.parse(text);
  if (!result.samples) throw Error('No numeric samples found. Try temp=23 rpm=1200 or a CSV with a header.');
  data = result;
  demo = isExample;
  visible = new Set(data.keys.slice(0,8));
  filtered = data.rows;
  events = data.rows.filter(r=>r.event);
  active = events.find(r=>r.event==='Timeout') || events[0] || data.rows.find(r=>Object.keys(r.values).length);
  $('search').value = '';
  $('filename').textContent = name;
  $('filename').title = name;
  $('badge').hidden = !demo;
  document.title = name + ' · SerialSlice';
  const meta = [plural(data.samples,'sample'),plural(data.keys.length,'signal'),plural(events.length,'event')];
  if(data.timed) meta.push(number(data.rows.at(-1).x)+' s');
  if(data.skipped) meta.push(data.skipped+' unrecognized');
  $('meta').replaceChildren(...meta.map(t=>el('span','',t)));
  $('eventCount').textContent = events.length;
  $('prev').disabled = $('next').disabled = !events.length;
  $('unit').textContent = data.timed ? 'Elapsed time (s)' : 'Sample number';
  range = anchor = pointer = hover = null;
  $('tooltip').hidden = true;
  setMode(false);
  legend();
  log.scrollLeft = 0;
  $('load').close();
  $('paste').value = '';
  $('error').textContent = '';
  scrollSource();
  scrollEvents();
  draw();
}
function legend() {
  $('legend').replaceChildren(...data.keys.map(key=>{
    const item = el('button');
    item.append(el('span','',key));
    item.style.setProperty('--c',color(key));
    item.title = 'Toggle '+key;
    item.setAttribute('aria-pressed',visible.has(key));
    item.onclick = () => {
      if (visible.has(key) && visible.size===1) return notice('Keep at least one signal visible.');
      if (visible.has(key)) visible.delete(key); else visible.add(key);
      item.setAttribute('aria-pressed',visible.has(key));
      draw();
    };
    return item;
  }));
}
function jump(row,fromLog=false) {
  if(!row) return;
  active = row;
  if (!fromLog && filtered!==data.rows) {
    filtered = data.rows;
    $('search').value = '';
  }
  if(fromLog) drawSource(); else scrollSource();
  if(row.event) scrollEvents(); else drawEvents();
  draw();
}
function scrollSource() {
  $('virtual').style.height = filtered.length*sampleLine+'px';
  const index = filtered===data.rows ? active.line-1 : filtered.indexOf(active);
  log.scrollTop = Math.max(0,(index-Math.floor(log.clientHeight/(sampleLine*2)))*sampleLine);
  drawSource();
}
function drawSource() {
  const start = Math.floor(log.scrollTop/sampleLine);
  const end = Math.min(filtered.length,start+Math.ceil(log.clientHeight/sampleLine)+2);
  const items = [];
  $('lines').textContent = filtered.length.toLocaleString('en-US');
  if(!filtered.length) items.push(el('div','blank','No matching lines'));
  for(let i=start;i<end;i++){
    const r=filtered[i], b=el('button','line'+(r===active?' current':'')+(r.event?' event':''));
    b.style.top = i*sampleLine+'px';
    b.style.setProperty('--t',eventStyle(r.event)[0]);
    b.append(el('span','lno',r.line));
    const stamp = r.raw.match(/^\[[^\]]{1,30}\]\s*/)?.[0] || '';
    if(stamp) b.append(el('span','stamp',stamp));
    const rest = r.raw.slice(stamp.length);
    let last=0;
    for(const m of rest.matchAll(/([\w.-]+)(\s*[:=]\s*)(-?[\d.eE+-]+)/g)){
      if(!Object.hasOwn(r.values,m[1])) continue;
      const offset = m.index+m[1].length+m[2].length;
      const v = el('em','',m[3]);
      v.style.setProperty('--c',color(m[1]));
      b.append(rest.slice(last,offset),v);
      last = offset + m[3].length;
    }
    b.append(rest.slice(last));
    b.onclick = ()=>jump(r,true);
    items.push(b);
  }
  $('virtual').replaceChildren(...items);
}
log.onscroll = drawSource;
$('search').oninput = () => {
  const term=$('search').value.toLowerCase();
  filtered = term ? data.rows.filter(r=>r.raw.toLowerCase().includes(term)) : data.rows;
  scrollSource();
};
$('go').onclick = ()=>jump(active);
function scrollEvents() {
  eventHeight = innerWidth<=600 ? 57 : 64;
  list.scrollTop = Math.max(0,(events.indexOf(active)+.5)*eventHeight-list.clientHeight/2);
  drawEvents();
}
function drawEvents() {
  if(!events.length) {
    list.replaceChildren(el('div','blank','No recognized events. Click any sample to inspect it.'));
    return;
  }
  const start = Math.max(0,Math.floor(list.scrollTop/eventHeight)-1);
  const end = Math.min(events.length,start+Math.ceil(list.clientHeight/eventHeight)+3);
  const pad = n=>{const e=el('div');e.style.height=n*eventHeight+'px';return e;};
  const items = [pad(start)];
  for (let i=start;i<end;i++) {
    const r=events[i], b=el('button','ev'), [tone,glyph]=eventStyle(r.event);
    b.style.setProperty('--t',tone);
    b.setAttribute('aria-pressed',r===active);
    const mark=el('span','evicon'), desc=el('span','evtext');
    mark.append(icon(glyph));
    desc.append(el('b','',r.event),el('small','','L'+r.line+' · '+r.raw.replace(/^\[.*?\]\s*/,'')));
    b.append(mark,desc,el('span','etime',position(r)));
    b.title=r.raw;
    b.onclick=()=>jump(r);
    items.push(b);
  }
  list.replaceChildren(...items,pad(events.length-end));
}
list.onscroll=drawEvents;
function skip(dir) {
  const row = dir>0 ? events.find(r=>r.line>active.line)||events[0] : events.findLast(r=>r.line<active.line)||events.at(-1);
  jump(row);
}
$('next').onclick=()=>skip(1);
$('prev').onclick=()=>skip(-1);

// Build a reusable backing layer. Pointer motion only repaints the cursor.
const base = document.createElement('canvas');
function draw() {
  const w=canvas.clientWidth, h=canvas.clientHeight;
  if(!data||w<80||h<65) return;
  const scale=Math.min(devicePixelRatio||1,3);
  base.width=canvas.width=Math.round(w*scale);
  base.height=canvas.height=Math.round(h*scale);
  const c=base.getContext('2d');
  c.scale(scale,scale);
  ctx.scale(scale,scale);
  const l=w<520?42:54, r=w-(w<520?14:24), t=events.length?49:20, b=h-31;
  const rows=data.rows, keys=keyList();
  let lo=Infinity,hi=-Infinity;
  for (const row of rows) for (const key of keys) {
    const v=row.values[key];
    if(Number.isFinite(v)) {lo=Math.min(lo,v);hi=Math.max(hi,v);}
  }
  const mag=Math.max(Math.abs(lo),Math.abs(hi))||1;
  const normalized= !Number.isFinite(hi-lo)||mag>1e200||mag<1e-200;
  const divisor=normalized?mag:1;
  lo/=divisor;hi/=divisor;
  const spread=hi-lo || Math.abs(lo)*.2 || 1;
  const min=lo-spread*.065, max=hi+spread*.095;
  const a=rows[0].x, z=rows.at(-1).x;
  const X = v=>a===z?(l+r)/2:l+(v-a)/(z-a)*(r-l);
  const Y = v=>b-(v/divisor-min)/(max-min)*(b-t);
  geo={l,r,t,b,w,h,X,Y,a,z};
  function stroke(x,y,x2,y2,tone,width=1) {
    c.strokeStyle=tone;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);c.stroke();
  }
  c.fillStyle='#8996aa';c.font='11px Consolas, monospace';
  c.textBaseline='middle';c.textAlign='right';
  const rough=spread/4, pow=10**Math.floor(Math.log10(rough));
  const step=([1,2,2.5,4,5,10].find(v=>v*pow>=rough)||10)*pow;
  const f=Math.ceil(min/step);
  for(let i=0;i<12;i++){
    const v=(f+i)*step;
    if(v>max)break;
    const y=b-(v-min)/(max-min)*(b-t);
    stroke(l,y,r,y,'#29303b');
    c.fillText(number(v*divisor),l-10,y,l-13);
  }
  const nx=a===z?0:Math.min(data.timed?12:z-a,Math.max(2,Math.floor((r-l)/90)));
  for(let i=0;i<=nx;i++){
    const tick=a+(z-a)*(i/(nx||1)),val=data.timed?tick:Math.round(tick),x=X(val);
    c.textAlign=i===nx&&i?'right':i===0&&nx?'left':'center';
    stroke(x,t,x,b,'#222933');
    c.fillText(number(val)+(data.timed?'s':''),x,b+17,68);
  }
  c.save();
  c.beginPath();c.rect(l-3,t-3,r-l+6,b-t+6);c.clip();
  for(const key of keys) {
    const tone=color(key),path=new Path2D();
    let start,finish,count=0;
    for(const row of rows) {
      const v=row.values[key];
      if(!Number.isFinite(v)) continue;
      const x=X(row.x), y=Y(v);
      if(!count){start=[x,y];path.moveTo(x,y);}else path.lineTo(x,y);
      finish=x; count++;
    }
    if(!count)continue;
    c.strokeStyle=tone;c.lineWidth=2.1;c.lineJoin='round';c.stroke(path);
    if (count===1) {
      c.fillStyle=tone;c.beginPath();c.arc(...start,3,0,2*Math.PI);c.fill();
    } else if(keys.length<=4) {
      path.lineTo(finish,b);path.lineTo(start[0],b);path.closePath();
      const shade=c.createLinearGradient(0,t,0,b);
      shade.addColorStop(0,tone+'22');shade.addColorStop(1,tone+'00');
      c.fillStyle=shade;c.fill(path);
    }
  }
  c.restore();
  const flags=[],occupied=[];
  const drawEvent = row=>{
    const x=X(row.x), tone=eventStyle(row.event)[0], selected=active===row;
    const span=w<520?56:112, center=clamp(x,span*.5,w-span*.5);
    if(occupied.some(left=>Math.abs(center-left)<span)) return;
    occupied.push(center);
    c.setLineDash([4,4]);
    stroke(x,34,x,b,tone+(selected?'ee':'88'),selected?1.6:1);
    c.setLineDash([]);
    const flag=el('button','flag',row.event);
    flag.prepend(icon(eventStyle(row.event)[1]));
    flag.style.left=center+'px';flag.style.setProperty('--t',tone);
    flag.setAttribute('aria-pressed',selected);
    flag.title='Line '+row.line+' · '+position(row);
    flag.onclick=()=>jump(row);
    flags.push(flag);
  };
  if(active.event)drawEvent(active);
  for(const row of events) if(row!==active)drawEvent(row);
  $('flags').replaceChildren(...flags);
  paint();
}
function paint() {
  if(!geo)return;
  const {l,r,t,b,w,h,X,Y}=geo;
  ctx.clearRect(0,0,w,h);ctx.drawImage(base,0,0,w,h);
  function cursor(x,tone,dash=[]) {
    ctx.beginPath();ctx.setLineDash(dash);ctx.moveTo(x,t);ctx.lineTo(x,b);
    ctx.lineWidth=1;ctx.strokeStyle=tone;ctx.stroke();ctx.setLineDash([]);
  }
  if(range){
    const x=X(range[0].x),end=X(range[1].x);
    ctx.fillStyle='#04071080';ctx.fillRect(l,t,x-l,b-t);ctx.fillRect(end,t,r-end,b-t);
    ctx.fillStyle='#43e3c411';ctx.fillRect(x,t,end-x,b-t);
    cursor(x,'#43e3c4');cursor(end,'#43e3c4');
  }
  const row=hover||active;
  const x=X(row.x);
  if(!row.event||hover) cursor(x,'#a6b5c9aa',[3,4]);
  for(const key of visible){
    const v=row.values[key];if(!Number.isFinite(v))continue;
    ctx.beginPath();ctx.fillStyle=color(key);ctx.arc(x,Y(v),4,0,2*Math.PI);ctx.fill();
    ctx.strokeStyle='#10141b';ctx.lineWidth=1.6;ctx.stroke();
  }
  $('clearRange').hidden=!range;
  $('hint').textContent=range?'Selected  ·  L'+range[0].line+' – L'+range[1].line+'  ·  '+position(range[0])+' – '+position(range[1]):
    selecting?'Drag across the trace to select a range':'Line '+active.line+'  ·  '+position(active)+'   ·   '+(active.event||'Pinned sample');
}
function nearest(px) {
  const {a,z,l,r}=geo, rows=data.rows;
  const value=a+(z-a)*clamp((px-l)/(r-l),0,1);
  let left=0,right=rows.length-1;
  while(left<right) {
    const mid=(left+right)>>1;
    if(rows[mid].x<value)left=mid+1;
    else right=mid;
  }
  return left>0 && value-rows[left-1].x<rows[left].x-value ? rows[left-1] : rows[left];
}
function setMode(mode) {
  selecting=mode;
  $('inspect').setAttribute('aria-pressed',!mode);
  $('select').setAttribute('aria-pressed',mode);
  canvas.classList.toggle('selecting',mode);
}
function clearSelection(){
  pointer=range=anchor=hover=null;
  $('tooltip').hidden=true;
  setMode(false);paint();
}
$('clearRange').onclick=clearSelection;
$('inspect').onclick=()=>{setMode(false);paint();};
$('select').onclick=()=>{setMode(true);paint();};
function setRange(first,last) {range=first.line<last.line?[first,last]:[last,first];}
canvas.onpointerdown=e=>{
  if(e.button!==0)return;
  canvas.setPointerCapture(e.pointerId);
  pointer={id:e.pointerId,start:nearest(e.offsetX),x:e.offsetX};
  hover=null;
  $('tooltip').hidden=true;
};
canvas.onpointermove=e=>{
  const row=nearest(e.offsetX);
  if(pointer) {
    if(pointer.id!==e.pointerId)return;
    if(Math.abs(e.offsetX-pointer.x)>3)pointer.drag=true;
    if(pointer.drag) {setRange(pointer.start,row);paint();}
    return;
  }
  if(e.pointerType==='touch')return;
  hover=row;
  const tip=$('tooltip');
  tip.hidden=false;
  tip.replaceChildren(el('div','','L'+row.line+' · '+position(row)+(row.event?' · '+row.event:'')));
  for (const key of keyList().slice(0,8)) {
    const v=row.values[key];
    if(!Number.isFinite(v))continue;
    const item=el('div','',key+'  '+number(v));item.style.color=color(key);tip.append(item);
  }
  tip.style.top=geo.t+'px';
  tip.style.left=clamp(e.offsetX+tip.offsetWidth+20<geo.w?e.offsetX+14:e.offsetX-tip.offsetWidth-14,0,geo.w-tip.offsetWidth)+'px';
  paint();
};
canvas.onpointerup=e=>{
  if(!pointer||pointer.id!==e.pointerId)return;
  const end=nearest(e.offsetX);
  if(pointer.drag){setRange(pointer.start,end);anchor=pointer.start;setMode(false);}
  else{range=anchor=null;}
  pointer=hover=null;
  const pinned = range && active.event && active.line>=range[0].line && active.line<=range[1].line;
  jump(pinned ? active : end);
};
canvas.onpointercancel=()=>{pointer=hover=null;paint();};
canvas.onpointerleave=()=>{hover=null;$('tooltip').hidden=true;paint();};
canvas.onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
  e.preventDefault();
  const row=data.rows[clamp(active.line-1+(e.key==='ArrowLeft'?-1:1),0,data.rows.length-1)];
  if(e.shiftKey){anchor ||= active;setRange(anchor,row);}else{anchor=range=null;}
  jump(row);
};
$('expand').onclick=()=>{
  const expanded=$('scope').classList.toggle('big');
  $('expand').title=expanded?'Restore chart':'Expand chart';
  $('expand').setAttribute('aria-label',$('expand').title);
  $('expand').replaceChildren(icon(expanded?'close':'expand'));
};
document.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||document.querySelector('dialog[open]'))return;
  if($('scope').classList.contains('big'))$('expand').click();
  else clearSelection();
});

function importError(err){
  $('error').textContent=err.message;
  if(!$('load').open)$('load').showModal();
}
function fromPaste() {
  try {load($('paste').value,'pasted.log');} catch(e){importError(e);}
}
async function fileOpen(file) {
  if(!file)return;
  try{
    if(file.size>8388608) throw Error('Choose a file of up to 8 MiB.');
    load(await file.text(),file.name);
  }catch(e){importError(e);}
}
$('analyze').onclick=fromPaste;
$('fileBtn').onclick=()=>$('file').click();
$('file').onchange=()=>{fileOpen($('file').files[0]);$('file').value='';};
$('import').onclick=()=>{$('error').textContent='';$('load').showModal();$('paste').focus();};
$('guide').onclick=()=>$('help').showModal();
document.querySelectorAll('.close').forEach(btn=>btn.onclick=()=>btn.closest('dialog').close());
document.addEventListener('paste',e=>{
  if(document.querySelector('dialog[open]')||e.target=== $('search'))return;
  const text=e.clipboardData.getData('text/plain');
  if(!text)return;
  e.preventDefault();$('paste').value=text;fromPaste();
});
document.addEventListener('dragover',e=>{
  e.preventDefault();
  if(e.dataTransfer.types.includes('Files')&&!document.querySelector('dialog[open]'))$('drop').hidden=false;
});
document.addEventListener('dragleave',e=>{if(!e.relatedTarget)$('drop').hidden=true;});
document.addEventListener('drop',e=>{
  e.preventDefault();$('drop').hidden=true;
  if(!$('report').open&&!$('help').open)fileOpen(e.dataTransfer.files[0]);
});
$('export').onclick=()=>{
  const keys=keyList(),rows=range?data.rows.slice(range[0].line-1,range[1].line):data.rows;
  if(!rows.some(row=>keys.some(k=>Number.isFinite(row.values[k]))))return notice('Select a range with at least one visible numeric value.');
  const input={rows,keys,colors:keys.map(color),demo,timed:data.timed,focusLine:active.line};
  $('preview').replaceChildren(SliceReport.render(input));
  $('md').value=SliceReport.markdown(input);
  $('report').querySelector('details').open=false;
  $('copy').replaceChildren(icon('copy'),'Copy Markdown');
  $('report').showModal();
};
$('copy').onclick=async()=>{
  try {
    await navigator.clipboard.writeText($('md').value);
    $('copy').replaceChildren(icon('ok'),'Copied');
  }catch{
    $('md').parentElement.open=true;
    $('md').select();
    $('copy').replaceChildren(icon('copy'),'Press Ctrl / ⌘ + C');
  }
};
$('save').onclick=()=>{
  const a=el('a');
  a.download='serialslice'+(range?'-L'+range[0].line+'-L'+range[1].line:'')+'.png';
  $('preview').firstChild.toBlob(blob=>{
    if(!blob)return;
    a.href=URL.createObjectURL(blob);a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),10000);
  },'image/png');
};
$('report').onclose=()=>{$('preview').replaceChildren();$('md').value='';};
$('restore').onclick=$('example').onclick=()=>load(EXAMPLE,'rover-heartbeat.log',true);
$('restore').click();
new ResizeObserver(()=>{draw();drawSource();scrollEvents();}).observe($('plot'));
})();
