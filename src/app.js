'use strict';
const $=id=>document.getElementById(id),all=(s,node=document)=>Array.from(node.querySelectorAll(s));
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const esc=s=>String(s??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
const ico=(name,size=18)=>'<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true">'+(GLYPHS[name]||'')+'</svg>';
function icons(scene=document){all('[data-icon]',scene).forEach(el=>{el.innerHTML=ico(el.dataset.icon,el.dataset.size||18)})}
function download(file,blob){
 const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download=file;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),20000)
}
function csvsave(name,rows){
 let body=rows.map(arr=>arr.map(val=>{let v=String(val??'');if(typeof val==='string'&&/^\s*[=+@-]/.test(v))v="'"+v;return '"'+v.replaceAll('"','""')+'"'}).join(',')).join('\r\n');
 download(name,new Blob(['\ufeff'+body+'\r\n'],{type:'text/csv;charset=utf-8'}))
}
const storeRead=(key,zero)=>{try{return JSON.parse(localStorage.getItem(key))??zero}catch{return zero}};
function storeWrite(key,data){try{localStorage.setItem(key,JSON.stringify(data));return true}catch{return false}}
let hintTimer;
function hint(msg){$('toast').textContent=msg;$('toast').hidden=false;clearTimeout(hintTimer);hintTimer=setTimeout(()=>$('toast').hidden=true,3200)}
function references(){
 const src=esc(DATA.sources).replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g,'<a href="$2" rel="noopener noreferrer" target="_blank">$1 ↗</a>');
 return '<details class="refs"><summary>数据、素材与署名</summary><div class="readme">'+src+'</div></details><details class="refs"><summary>开源组件许可</summary><div class="readme">'+esc(DATA.license)+'</div></details>'
}
function dialog(title,content,classname=''){
 $('dialogTitle').textContent=title;$('sheet').className=classname;$('dialogBody').innerHTML=content;
 if(!$('sheet').open)$('sheet').showModal();$('dialogBody').scrollTop=0
}
function closeDialog(){$('sheet').close()}
$('closeDialog').onclick=closeDialog;
$('sheet').addEventListener('click',ev=>{const rect=$('sheet').getBoundingClientRect();if(ev.target===$('sheet')&&(ev.clientX<rect.left||ev.clientX>rect.right||ev.clientY<rect.top||ev.clientY>rect.bottom))closeDialog()});
icons();
const favKey='hydro.bookmarks.v1',noteKey='hydro.notes.v1', items=[...DATA.library]
let favorites=new Set(storeRead(favKey,[])),notes=storeRead(noteKey,[])
let current,buffer,samples,ws,audio,objectURL,selected=null,view=[0,1],loop=false,playing=false,busy=false
let duration=1,seq=0,renderID=0,raf=0,activeCat='全部',importTask=0,drag=null,latched=null,priorVolume=.65,normal=1
const temporal=id=>items.find(t=>t.id===id)
const time=(v,decimal=true)=>{
 const t=Math.max(0,Math.floor((v||0)*10))
 return [Math.floor(t/600),Math.floor(t%600/10)].map(z=>('0'+z).slice(-2)).join(':')+(decimal?'.'+t%10:'')
}
const freq=n=>n>=1000?+(n/1000).toFixed(1)+'k':Math.round(n)
function opts(){
 return `<option value="125">125 Hz</option><option value="250">250 Hz</option><option value="500">500 Hz</option>`+[1000,2000,4000,6000,8000,12000,16000,20000].filter(v=>v<=(current.sr||44100)/2).map(v=>`<option value="${v}">${v/1000} kHz</option>`).join('')
}
function present(){
 const f=favorites.has(current.id)
 $('fav').setAttribute('aria-pressed',f);$('fav').title=f?'取消收藏':'收藏'
 $('fav').hidden=!!current.local
 $('noteCount').textContent=notes.length
}
function library(){
 const query=$('search').value.trim().toLowerCase()
 const filtered=items.filter(t=>{
  if(activeCat==='收藏'&&!favorites.has(t.id))return false
  if(activeCat==='其他'&&['鲸豚','环境'].includes(t.category))return false
  if(['鲸豚','环境'].includes(activeCat)&&activeCat!==t.category)return false
  return [t.title,t.animal,t.category,t.site,t.latin].join(' ').toLowerCase().includes(query)
 })
 $('libCount').textContent=filtered.length+' 段录音'
 $('cats').innerHTML=['全部','鲸豚','其他','环境','收藏'].map(c=>`<button data-cat="${c}" aria-label="${c}" title="${c==='其他'?'海豹、鱼与海鸟、本地录音':c}" aria-pressed="${activeCat===c}">${c==='收藏'?ico('Heart',15):c==='其他'?'其他':c}</button>`).join('')
 $('list').innerHTML=filtered.map(t=>{
  const active=current&&t.id===current.id
  return `<button class="librow ${active?'active':''}" data-track="${esc(t.id)}" aria-pressed="${!!active}" title="${esc(t.title)}">
   ${t.art?`<img alt="" src="${DATA.images[t.art]}">`:`<span class="localArt">${ico('FileAudio')}</span>`}
   <div class="grow"><strong>${esc(t.title)}</strong><small>${esc(t.animal)}<span>·</span>${time(t.seconds,false)}${favorites.has(t.id)?ico('Heart',11):''}</small></div>${active?'<i>'+ico('AudioLines',20)+'</i>':''}</button>`
 }).join('')||`<div class="empty">${activeCat==='收藏'&&!query?'点封面上的爱心来收藏录音':'没有找到录音，换个关键词试试'}</div>`
}
function openLib(flag){
 $('library').classList.toggle('open',flag);$('scrim').hidden=!flag
 if(flag)$('search').focus()
}
$('openLib').onclick=()=>openLib(true);$('scrim').onclick=$('hideLib').onclick=()=>openLib(false)
$('cats').onclick=e=>{const el=e.target.closest('[data-cat]');if(el){activeCat=el.dataset.cat;library();$('list').scrollTop=0}}
$('search').oninput=library
$('list').onclick=e=>{const el=e.target.closest('[data-track]');if(el){openLib(false);if(el.dataset.track===current.id&&buffer){toggle();return}openTrack(temporal(el.dataset.track))}}
$('fav').onclick=()=>{
 if(!current||current.local)return
 if(favorites.has(current.id))favorites.delete(current.id);else favorites.add(current.id)
 if(!storeWrite(favKey,Array.from(favorites)))hint('当前浏览器仅本次保留收藏')
 present();library()
}
function hero(){
 for(let k of ['title','category','latin','site'])$(k).textContent=current[k]
 $('photo').style.backgroundImage=current.art?'url("'+DATA.images[current.art]+'")':'radial-gradient(circle at 60% 50%,#288899,#0c3545 66%)'
 $('credit').textContent=current.source;$('intro').textContent=current.text
 $('cueText').textContent='从 '+time(current.cue,false)+' 试听'
 $('cue').hidden=!!current.local
 $('provenance').hidden=!!current.local
 present();library()
}
function setPlay(b){
 playing=b
 $('play').innerHTML=ico(b?'Pause':'Play',21)
 $('play').setAttribute('aria-label',b?'暂停':'播放')
}
function release(){
 cancelAnimationFrame(raf);setPlay(false)
 if(ws){ws.destroy();ws=null}
 if(audio){audio.pause();audio.removeAttribute('src');audio.load();audio=null}
 if(objectURL){URL.revokeObjectURL(objectURL);objectURL=null}
}
function disable(v){
 busy=v
 for(let k of ['save','mark','loop','play','rate','band','cue'])$(k).disabled=v
 if(v)$('snapshot').disabled=$('zoom').disabled=$('full').disabled=true
}
function fromData(s){
 const [meta,bin]=s.split(','),raw=atob(bin),a=new Uint8Array(raw.length)
 for(let i=0;i<raw.length;i++)a[i]=raw.charCodeAt(i)
 return new Blob([a],{type:meta.split(':')[1].split(';')[0]})
}
function probe(blob){
 return new Promise(resolve=>{
  const a=new Audio(),url=URL.createObjectURL(blob)
  const done=()=>{clearTimeout(timer);const seconds=a.duration;a.onloadedmetadata=a.onerror=null;a.removeAttribute('src');a.load();URL.revokeObjectURL(url);resolve(seconds)}
  const timer=setTimeout(done,1900)
  a.preload='metadata';a.onloadedmetadata=a.onerror=done;a.src=url
 })
}
function wavePeaks(a){
 const step=Math.max(1,Math.ceil(a.length/12000)),out=new Float32Array(Math.ceil(a.length/step))
 for(let i=0,j=0;i<a.length;i+=step,j++){
  let best=0
  for(let k=i;k<Math.min(i+step,a.length);k++)if(Math.abs(a[k])>Math.abs(best))best=a[k]
  out[j]=best
 }
 return out
}
async function loadPCM(blob){
 if(blob.size>32*1024*1024)throw Error('录音超过 32 MB，请截短后再导入')
 if(blob instanceof File){const secs=await probe(blob);if(Number.isFinite(secs)&&secs>300.3)throw Error('录音超过 5 分钟，请截短后再导入')}
 const ctx=new OfflineAudioContext(1,1,44100)
 let v
 try{v=await ctx.decodeAudioData(await blob.arrayBuffer())}catch{throw Error('无法解码这段音频。请换用常见 WAV、MP3 或 FLAC 文件')}
 if(v.duration<.15||v.duration>300.1||v.numberOfChannels>2)throw Error('仅支持 0.15 秒到 5 分钟的单声道或立体声录音')
 return v
}
async function openTrack(t,at=null,auto=false){
 if(!t)return
 importTask++;const id=++seq
 release();current=t;buffer=null;samples=null;selected=drag=latched=null;duration=t.seconds||1;view=[0,duration];loop=false;disable(true);hero()
 $('clear').hidden=$('waveView').hidden=true;noHover();$('rate').value='1';$('loading').hidden=false;$('loading').textContent='正在读取录音…';$('now').textContent=time(0)
 $('dur').textContent=time(t.seconds);$('pinlayer').replaceChildren();$('region').hidden=true;$('head').hidden=true
 $('selText').textContent='正在计算声谱…';$('status').classList.remove('active')
 $('loop').setAttribute('aria-pressed','false')
 try{
  const blob=t.local?t.blob:fromData(t.audio)
  const pcm=t.cached||await loadPCM(blob)
  if(id!==seq)return
  delete t.cached
  buffer=pcm;samples=buffer.getChannelData(0);duration=buffer.duration;view=[0,duration]
  const data=Array.from({length:pcm.numberOfChannels},(_,k)=>pcm.getChannelData(k))
  let peak=0,rms=0
  for(let c of data)for(let i=0;i<c.length;i+=2){const a=c[i];rms+=a*a;if(Math.abs(a)>peak)peak=Math.abs(a)}
  normal=Math.min(1,.89/Math.max(peak,.0001),.085/Math.max(.0001,Math.sqrt(2*rms/(pcm.length*data.length))))
  $('band').innerHTML=opts()
  $('band').value=String(t.band||8000)
  if(!$('band').value)$('band').selectedIndex=$('band').length-1
  $('dur').textContent=time(duration)
  $('audioSpec').textContent=`${t.sr?t.sr.toLocaleString()+' Hz · ':''}${data.length===1?'单声道':'立体声 · 仅显示左声道频谱'} · ${t.local?'本地文件':'声库录音'}`
  audio=new Audio();audio.preload='auto';objectURL=URL.createObjectURL(blob);audio.src=objectURL;adjustVolume()
  ws=WaveSurfer.create({container:'#wave',media:audio,peaks:[wavePeaks(samples)],duration,height:44,barWidth:2,barGap:1,barRadius:1,normalize:true,
    waveColor:'#436887',progressColor:'#64dfd3',cursorWidth:2,cursorColor:'#c4fff6',interact:false,autoplay:false})
  ws.on('error',()=>{if(id===seq)hint('该浏览器不支持这段声音，请用最新版 Chrome 或 Edge')})
  audio.onplay=()=>{if(id===seq){setPlay(true);tick()}}
  audio.onpause=()=>{if(id===seq){setPlay(false);showNow()}}
  audio.onended=()=>{if(id===seq&&loop){seek(selected?.[0]||0);play()}}
  audio.onseeked=()=>{if(id===seq)showNow()}
  disable(false)
  if(at){
   if(at.end-at.start>.03)selected=[clamp(at.start,0,duration),clamp(at.end,0,duration)]
   seek(at.start)
  }
  syncBounds();paint();showNow();pinLayer()
  if(auto)play()
 }catch(err){
  if(id!==seq)return
  $('loading').textContent=err.message;$('selText').textContent='无法读取，试试其他录音'
  console.warn(err.message)
 }
}
function adjustVolume(){
 const v=Number($('volume').value)
 if(audio)audio.volume=clamp(normal*v,0,1)
 $('mute').innerHTML=ico(v?'Volume2':'VolumeX')
}
$('volume').oninput=adjustVolume
$('mute').onclick=()=>{const el=$('volume');if(+el.value){priorVolume=+el.value;el.value=0}else el.value=priorVolume;adjustVolume()}
function seek(sec){if(!audio)return;audio.currentTime=clamp(sec,0,duration);showNow()}
function showNow(){
 if(!audio)return
 const t=audio.currentTime
 $('now').textContent=time(t);$('head').hidden=t<view[0]||t>view[1];$('head').style.left=clamp(pct(t),0,99.8)+'%'
}
function tick(){
 cancelAnimationFrame(raf)
 if(!audio||audio.paused)return
 if(selected&&audio.currentTime>=selected[1]){
  if(loop)audio.currentTime=selected[0]
  else{audio.pause();audio.currentTime=selected[1]}
 }
 showNow();if(playing)raf=requestAnimationFrame(tick)
}
function speed(){
 if(!audio)return
 audio.playbackRate=Number($('rate').value);audio.preservesPitch=false
}
async function play(){
 if(busy||!audio)return
 if(selected&&(audio.currentTime<selected[0]||audio.currentTime>selected[1]-.02))seek(selected[0])
 else if(audio.currentTime>=duration-.04)seek(0)
 speed()
 try{await audio.play()}catch(err){if(err.name!=='AbortError')hint('浏览器暂停了播放，点播放按钮再试一次')}
}
function toggle(){if(audio&&!audio.paused)audio.pause();else play()}
function moveTrack(n){
 if(!items.length)return
 openTrack(items[(items.indexOf(current)+items.length+n)%items.length],null,playing)
 $('list').querySelector('.active')?.scrollIntoView({block:'nearest'})
}
$('play').onclick=toggle;$('prev').onclick=()=>moveTrack(-1);$('next').onclick=()=>moveTrack(1)
$('rate').onchange=speed
$('cue').onclick=()=>{reset();view=[0,duration];paint();seek(current.cue);play()}
$('loop').onclick=()=>{loop=!loop;$('loop').setAttribute('aria-pressed',loop);if(audio)audio.loop=loop&&!selected}
const graph=$('graph'),spec=$('spectrum'),palette=[[5,16,37],[14,37,78],[14,69,127],[21,146,180],[66,220,205],[254,220,111],[255,113,78]]
const colors=Array.from({length:256},(_,i)=>{let x=i/255*6,a=Math.min(5,Math.floor(x));return palette[a].map((v,j)=>Math.round(v+(palette[a+1][j]-v)*(x-a)))})
function pct(t){return (t-view[0])/(view[1]-view[0])*100}
function toTime(e,el=graph){
 const r=el.getBoundingClientRect(),x=clamp((e.clientX-r.left)/r.width,0,1)
 return el===graph?view[0]+x*(view[1]-view[0]):x*duration
}
function axes(hz){
 const y=$('yaxis'),x=$('timeaxis')
 y.replaceChildren();x.replaceChildren()
 const ticks=graph.clientWidth<460?4:8
 const n=4
 for(let k=0;k<=n;k++){
  let s=document.createElement('span');s.style.top=k*100/n+'%';s.textContent=(k===n?'0 Hz':freq(hz*(1-k/n)));y.append(s)
 }
 for(let k=0;k<=ticks;k++){
  let s=document.createElement('span');s.style.left=k*100/ticks+'%'
  let sec=view[0]+(view[1]-view[0])*k/ticks
  s.textContent=view[1]-view[0]<7?sec.toFixed(2)+'s':time(sec,false);x.append(s)
 }
}
function paint(){
 if(!samples||busy)return
 const id=++renderID,key=seq
 const hz=Number($('band').value),sr=buffer.sampleRate
 const N=hz<=250?16384:hz<=500?8192:hz<=2000?4096:2048
 const step=(view[1]-view[0])*sr
 const w=clamp(Math.floor(graph.clientWidth*1.45),300,1750),h=clamp(Math.floor(graph.clientHeight*1.55),144,480)
 const fft=new FFT(N),input=new Float32Array(N),output=fft.createComplexArray()
 const win=Float32Array.from({length:N},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/(N-1)))
 const maxBin=Math.min(N/2-1,Math.ceil(N*hz/sr))
 const matrix=new Float32Array(w*(maxBin+1))
 const histogram=new Uint32Array(161),totalPower=new Float64Array(maxBin+1)
 $('snapshot').disabled=true;$('peak').textContent=''
 let col=0
 const start=view[0]*sr
 axes(hz);syncBounds();pinLayer();showNow()
 $('loading').textContent='正在计算声谱…';$('loading').hidden=false
 function draw(){
  if(id!==renderID||key!==seq||!samples)return
  const until=performance.now()+12
  do{
   const off=Math.round(start+step*(col+.5)/w)-N/2,base=col*(maxBin+1)
   for(let i=0;i<N;i++)input[i]=(samples[off+i]||0)*win[i]
   fft.realTransform(output,input)
   for(let k=0;k<=maxBin;k++){
    const pow=output[k*2]**2+output[k*2+1]**2
    const db=10*Math.log10(1e-16+16*pow/(N*N))
    totalPower[k]+=pow
    matrix[base+k]=db;histogram[clamp(Math.round(db)+160,0,160)]++
   }
   col++
  }while(col<w&&performance.now()<until)
  if(col<w){requestAnimationFrame(draw);return}
  const quantile=q=>{
   let c=0
   for(let i=0;i<=160;i++){c+=histogram[i];if(c>=q*matrix.length)return i-160}
   return 0
  }
  const peak=quantile(.998)+3,bg=Math.min(peak-33,Math.max(peak-62,quantile(.48)-5))
  spec.width=w;spec.height=h
  const c=spec.getContext('2d',{alpha:false}),im=c.createImageData(w,h)
  for(let y=0;y<h;y++){
   const pos=(1-(y+.5)/h)*hz*N/sr
   const lo=Math.max(0,Math.floor(pos)),hi=Math.min(maxBin,lo+1)
   for(let x=0;x<w;x++){
    const b=x*(maxBin+1)
    let db=matrix[b+lo]+(pos-lo)*(matrix[b+hi]-matrix[b+lo])
    if(maxBin>h*1.25)for(let k=lo;k<Math.min(maxBin+1,lo+Math.ceil(maxBin/h));k++)db=Math.max(db,matrix[b+k])
    const rgb=colors[clamp(Math.floor(255*(db-bg)/Math.max(1,peak-bg)),0,255)],at=(y*w+x)*4
    im.data[at]=rgb[0];im.data[at+1]=rgb[1];im.data[at+2]=rgb[2];im.data[at+3]=255
   }
  }
  c.putImageData(im,0,0);c.strokeStyle='#daedf526';c.lineWidth=1
  for(let i=1;i<4;i++){c.beginPath();c.moveTo(0,i*h/4);c.lineTo(w,i*h/4);c.stroke()}
  let best=1
  for(let k=2;k<=Math.floor(N*hz/sr);k++)if(totalPower[k]>totalPower[best])best=k
  let delta=0
  if(best>1&&best<maxBin&&totalPower[best]>1e-9){
   const l=Math.log(1e-16+totalPower[best-1]),r=Math.log(1e-16+totalPower[best+1]),m=Math.log(1e-16+totalPower[best])
   if(Math.abs(l+r-2*m)>1e-8)delta=clamp(.5*(l-r)/(l+r-2*m),-.5,.5)
  }
  spec.dataset.peak=totalPower[best]>1e-9?((best+delta)*sr/N).toFixed(1):''
  $('peak').textContent=spec.dataset.peak?'视图主峰 ≈ '+spec.dataset.peak+' Hz':''
  $('peak').title='当前时间和频率范围内平均谱功率最高的非直流频点，含背景声。变速与音量不影响该数值。'
  $('snapshot').disabled=false
  $('loading').hidden=true;spec.dataset.ready=current.id;spec.dataset.fft=N
 }
 requestAnimationFrame(draw)
}
$('band').onchange=paint
let resTimer
new ResizeObserver(()=>{clearTimeout(resTimer);resTimer=setTimeout(paint,120)}).observe(graph)
function reset(){selected=null;latched=null;syncBounds()}
function syncBounds(){
 if(!audio)return
 const b=selected
 $('clear').hidden=!b&&latched===null
 $('status').classList.toggle('active',!!b||latched!==null)
 $('region').hidden=!b||b[1]<=view[0]||b[0]>=view[1]
 if(b){
  const l=clamp(pct(b[0]),0,100),r=clamp(pct(b[1]),0,100)
  $('region').style.left=l+'%';$('region').style.width=(r-l)+'%'
 }
 $('selText').textContent=b?time(b[0])+' – '+time(b[1])+'　'+(b[1]-b[0]).toFixed(2)+' 秒':latched!==null?'起点 '+time(latched)+'，按 O 设终点':'在声谱图上拖动，选择一段声音'
 $('saveText').textContent=b?'导出选段':'导出音频'
 $('zoom').disabled=!b||b[1]-b[0]<.1
 $('full').disabled=view[0]===0&&view[1]===duration
 $('waveView').hidden=$('full').disabled
 $('waveView').style.left=100*view[0]/duration+'%';$('waveView').style.width=100*(view[1]-view[0])/duration+'%'
 audio.loop=loop&&!selected
}
$('clear').onclick=reset
$('zoom').onclick=()=>{if(selected){view=selected.slice();paint()}}
$('full').onclick=()=>{view=[0,duration];paint()}
// Keep a fast touch drag in this canvas from starting a page fling and swallowing the next tap.
graph.addEventListener('touchmove',ev=>{if(ev.cancelable)ev.preventDefault()},{passive:false})
graph.onpointerdown=e=>{
 if(!audio||busy||e.button!==0)return
 drag={id:e.pointerId,time:toTime(e),x:e.clientX,was:!audio.paused}
 graph.setPointerCapture(e.pointerId);audio.pause();latched=null
}
graph.onpointermove=e=>{
 if(!audio||busy)return
 const r=graph.getBoundingClientRect(),v=toTime(e),y=clamp(e.clientY-r.top,0,r.height),x=clamp(e.clientX-r.left,0,r.width)
 if(drag&&e.pointerId===drag.id&&Math.abs(e.clientX-drag.x)>3){
  selected=[Math.min(v,drag.time),Math.max(v,drag.time)];syncBounds()
 }
 $('hover').hidden=$('hoverInfo').hidden=false;$('hover').style.left=x+'px'
 $('hoverInfo').textContent=time(v)+'  ·  '+Math.round(+$('band').value*(1-y/r.height))+' Hz'
 $('hoverInfo').style.left=clamp(x+10,0,r.width-159)+'px';$('hoverInfo').style.top=clamp(y-32,0,r.height-32)+'px'
}
function noHover(){$('hover').hidden=$('hoverInfo').hidden=true}
graph.onpointerleave=noHover
graph.onpointercancel=()=>{drag=null;noHover();if(selected&&selected[1]-selected[0]<.05)reset()}
graph.onpointerup=e=>{
 if(!drag||drag.id!==e.pointerId)return
 const v=toTime(e),d=drag;drag=null;noHover()
 if(Math.abs(e.clientX-d.x)<4||Math.abs(v-d.time)<.05){
  if(selected&&(v<selected[0]||v>selected[1]))reset()
  seek(v);if(d.was)play()
 }else{selected=[Math.min(d.time,v),Math.max(d.time,v)];syncBounds();seek(selected[0])}
}
$('wave').addEventListener('click',e=>{
 if(!audio)return
 reset();const v=toTime(e,$('wave'));seek(v)
 if(v<view[0]||v>view[1]){view=[0,duration];paint()}
})
function pinLayer(){
 $('pinlayer').innerHTML=notes.filter(n=>n.track===current.id&&n.start>=view[0]&&n.start<=view[1]).map(n=>`<b style="left:${pct(n.start)}%">${ico('Flag',14)}</b>`).join('')
}
function toWAV(buf,t0,t1){
 const sr=buf.sampleRate,nc=buf.numberOfChannels
 const start=clamp(Math.round(sr*t0),0,buf.length-1),end=clamp(Math.round(sr*t1),start+1,buf.length)
 const n=end-start,bytes=2*n*nc
 const ab=new ArrayBuffer(44+bytes),dv=new DataView(ab)
 const tag=(at,s)=>{for(let j=0;j<s.length;j++)dv.setUint8(at+j,s.charCodeAt(j))}
 tag(0,'RIFF');dv.setUint32(4,bytes+36,true);tag(8,'WAVE');tag(12,'fmt ');dv.setUint32(16,16,true);dv.setUint16(20,1,true)
 dv.setUint16(22,nc,true);dv.setUint32(24,sr,true);dv.setUint32(28,2*sr*nc,true);dv.setUint16(32,2*nc,true);dv.setUint16(34,16,true);tag(36,'data');dv.setUint32(40,bytes,true)
 for(let c=0;c<nc;c++){
  const samples=buf.getChannelData(c)
  for(let i=0;i<n;i++){
   const x=clamp(samples[start+i],-1,1)
   dv.setInt16(44+2*(i*nc+c),Math.round(x<0?x*32768:x*32767),true)
  }
 }
 return new Blob([ab],{type:'audio/wav'})
}
$('save').onclick=()=>{
 if(!buffer)return
 const [a,b]=selected||[0,duration]
 const wav=toWAV(buffer,a,b)
 download(current.title.replace(/[<>:"/\\|?*]/g,'_')+'_'+a.toFixed(2)+'-'+b.toFixed(2)+'.wav',wav)
 hint('已导出 WAV · 44.1 kHz / 16 位 · 原速，不含试听音量')
}
function syncNotes(){
 const saved=storeWrite(noteKey,notes);present();pinLayer()
 return saved
}
function editNote(existing=null){
 if(!existing&&(!audio||busy))return
 audio?.pause()
 const n=existing||{id:Date.now().toString(36),track:current.id,title:current.title,start:selected?selected[0]:Math.min(duration,audio.currentTime),end:selected?selected[1]:Math.min(duration,audio.currentTime),content:'',source:current.url||'本地文件'}
 dialog(existing?'编辑听记':'写一条听记',`<div class="stack"><h3 class="ellipsis">${esc(n.title)}</h3><span class="num">${time(n.start)}${n.end>n.start?' – '+time(n.end):''}</span><textarea id="writing" rows="4" maxlength="800" placeholder="记下你听到的变化，例如间隔、音调或背景声。">${esc(n.content)}</textarea><small>保存在本浏览器。重要听记请另存 CSV 或备份 JSON。本地音频需再次导入同一文件。</small><button class="btn primary" id="confirmNote">${ico('BookmarkPlus')}保存听记</button></div>`)
 $('writing').focus()
 $('confirmNote').onclick=()=>{
  n.content=$('writing').value.trim()||'留待复听'
  notes=[n,...notes.filter(x=>x.id!==n.id)];closeDialog()
  hint(syncNotes()?'听记已保存，点顶部「听记」可复听':'当前无法持久化，请导出 CSV 备份')
 }
}
$('mark').onclick=()=>editNote()
function backupActions(){
 const group=document.createElement('div')
 group.innerHTML=`<div class="backup row"><button class="btn" id="restore">${ico('Upload',15)}导入备份</button>
 <button class="btn" id="backup">${ico('Download',15)}备份听记和收藏</button></div>
 <input id="backupFile" type="file" accept=".json,application/json" hidden>
 <small>JSON 备份可在其他浏览器中合并恢复。含听记文字、录音文件名及时间，不含音频。导入时保留已有记录。</small>
 <p id="restoreMsg" role="status"></p>`
 $('dialogBody').append(group)
 $('backup').onclick=()=>{
  const obj={format:'whale-v1',favorites:Array.from(favorites),notes}
  download('鲸听-听记和收藏.json',new Blob([JSON.stringify(obj,null,2)],{type:'application/json;charset=utf-8'}))
 }
 $('restore').onclick=()=>$('backupFile').click()
 $('backupFile').onchange=async ev=>{
  const el=ev.target,file=el.files[0]
  if(!file)return
  el.value=''
  try{
   if(file.size>8*1024*1024)throw Error('请选择 8 MB 内的鲸听备份')
   let data
   try{data=JSON.parse(await file.text())}catch{throw Error('无法读取，请使用鲸听导出的 JSON')}
   if(!el.isConnected||!$('sheet').open)return
   const check=ok=>{if(!ok)throw Error('备份的内容或格式不完整，未修改任何听记')}
   check(data&&data.format==='whale-v1'&&Array.isArray(data.notes)&&Array.isArray(data.favorites))
   check(data.notes.length<=5000&&data.favorites.every(id=>DATA.library.some(t=>t.id===id)))
   const signature=n=>JSON.stringify([n.track,n.start,n.end,n.content])
   const existing=new Set(notes.map(signature)),add=[],batch=Date.now().toString(36)
   for(const n of data.notes){
    check(n&&typeof n.track==='string'&&n.track.length<=1024&&typeof n.content==='string'&&n.content.length<=800&&typeof n.title==='string'&&n.title.length<=512)
    const track=DATA.library.find(t=>t.id===n.track)
    check(track||n.track.startsWith('local-'))
    check(Number.isFinite(n.start)&&Number.isFinite(n.end)&&n.start>=0&&n.end>=n.start&&n.end<=(track?track.seconds+.15:300.2))
    const key=signature(n)
    if(existing.has(key))continue
    existing.add(key)
    add.push({id:batch+'-'+add.length,track:n.track,title:track?track.title:n.title,start:n.start,end:n.end,content:n.content,source:track?track.url:'本地文件'})
   }
   if(notes.length+add.length>5000)throw Error('合并后超过 5000 条听记，请分批整理。')
   const oldSize=favorites.size
   notes=[...add,...notes]
   for(const id of data.favorites)favorites.add(id)
   const durable=storeWrite(favKey,Array.from(favorites)),saved=syncNotes()
   library();noteList()
   $('restoreMsg').textContent=`已增加 ${add.length} 条听记和 ${favorites.size-oldSize} 段收藏。`+(durable&&saved?'':'浏览器存储空间不足，请重新备份。')
  }catch(err){if(el.isConnected)$('restoreMsg').textContent=err.message}
 }
}

function noteList(){
 audio?.pause()
 dialog('我的听记',`<div class="stack">${notes.length?`<div class="row"><small class="grow">共 ${notes.length} 条 · 按最近编辑排列</small><button id="exportNotes" class="btn">${ico('FileDown',16)}导出 CSV</button></div>`:'<div class="empty">拖选声谱图中的一段声音，点击「写听记」。<br>也可以在播放时按 M，记录一个时间点。</div>'}
 ${notes.map(n=>`<section class="memo" data-note="${esc(n.id)}"><div class="row"><h3 class="grow ellipsis">${esc(n.title)}</h3><button class="icon" data-action="edit" title="编辑">${ico('Pencil',15)}</button><button class="icon" data-action="remove" title="删除">${ico('Trash2',15)}</button></div>
 <p>${esc(n.content)}</p>
 <button class="btn num" data-action="listen">${ico('Play',13)}${time(n.start)}${n.end>n.start?' – '+time(n.end):''}</button>${!temporal(n.track)?'<small>　需先导入原文件</small>':''}</section>`).join('')}</div>`)
 backupActions()
 if($('exportNotes'))$('exportNotes').onclick=()=>csvsave('鲸听-听记.csv',[['录音','起始秒','结束秒','笔记','出处'],...notes.map(n=>[n.title,+n.start.toFixed(3),+n.end.toFixed(3),n.content,n.source])])
 for(const el of all('[data-note]'))el.onclick=e=>{
  const n=notes.find(n=>n.id===el.dataset.note),btn=e.target.closest('[data-action]')
  if(!n||!btn)return
  if(btn.dataset.action==='edit')editNote(n)
  if(btn.dataset.action==='remove'){
   if(btn.dataset.armed){notes=notes.filter(x=>x!==n);syncNotes();noteList()}
   else{btn.dataset.armed='1';btn.style.width='auto';btn.style.color='#ffb6a0';btn.textContent='确认删除'}
  }
  if(btn.dataset.action==='listen'){
   const item=temporal(n.track)
   if(!item){btn.textContent='请先导入原录音';return}
   closeDialog()
   if(item===current&&buffer){reset();if(n.start<view[0]||n.end>view[1]){view=[0,duration];paint()}if(n.end>n.start)selected=[n.start,n.end];seek(n.start);syncBounds();play()}
   else openTrack(item,n,true)
  }
 }
}
$('notes').onclick=noteList
$('provenance').onclick=()=>dialog('录音档案',`<h3>${esc(current.title)}</h3><p>${current.site} · ${current.source}<br>${current.sr.toLocaleString()} Hz · ${current.seconds.toFixed(2)} 秒</p><p>${current.text}</p>
 <p><a target="_blank" rel="noopener" href="${esc(current.url)}">原录音文件 ↗</a>　<a href="${current.source==='NPS'?'https://www.nps.gov/glba/learn/nature/soundclips.htm':'https://www.pmel.noaa.gov/acoustics/multimedia.html'}" target="_blank" rel="noopener">机构说明 ↗</a></p><small>封面图用于展示物种或环境，未必是录音里的个体。播放速度仅改变试听。上方外链需联网。</small>`)
const guide=`<h3>从左向右读时间，从下向上读频率</h3>
<p>亮色表示在这一小段时间里，某个频率的声音较强。色阶随当前视图自动拉伸，不能用它判断哪种动物更响。下方波形显示整段录音，点击可跳转。</p>
<h3>挑出想听的几秒</h3><p>在声谱图上横向拖动，点播放，按 L 可开启循环。放大镜只放大所选时间。「查看整段」恢复全景。频率上限只改变图像范围，耳朵仍听到原来的频带。</p>
<h3>先调低耳机音量</h3><p>不同录音的音量差异很大，首次播放会对较响的素材降低试听音量。倍速会改变音高，波形与频谱仍按原时间标注。图为 Hann 窗短时傅里叶变换，仅示相对强度，未作水听器声压标定。</p><h3>保存一张声谱图</h3><p>点频率菜单旁的相机，可将当前视图导出为 PNG。要保存一小段，请先拖选再放大。视图主峰取当前图中平均功率最大的非直流频点，在邻近频点间作估计。它也可能来自海浪、船或其他背景声，无法据此判断物种或真实声压。低频模式使用较长的时间窗。</p>`
$('what').onclick=()=>dialog('怎么看声谱图',guide)
$('help').onclick=()=>dialog('使用鲸听',guide+`<h3>本地文件与操作</h3>
<p>拖放或导入 32 MB 内、0.15 秒到 5 分钟的单声道或立体声文件。浏览器在本机解码，支持格式取决于浏览器。I 设起点，O 设终点，M 写听记，方向键跳 3 秒，Esc 清除选段。导出为原速 44.1 kHz / 16 位 WAV。</p><p>内置 ${DATA.library.length} 段录音。收藏和听记仅存在当前浏览器，移动 HTML 前请在听记面板导出 JSON 备份。导入音频只在本次页面保留。使用真实录音做听辨练习，未提供自动物种识别。</p>`+references())
async function localFile(f){
 if(!f)return
 if(!/\.(mp3|wav|ogg|m4a|flac|opus|aac|webm)$/i.test(f.name)&&!f.type.startsWith('audio/')){hint('请选择音频文件，例如 WAV 或 MP3');return}
 let pcm
 const job=++importTask
 try{pcm=await loadPCM(f)}catch(e){if(job===importTask)hint(e.message);return}
 if(job!==importTask)return
 const id='local-'+f.name+'-'+f.size+'-'+f.lastModified
 let item=temporal(id)
 if(!item){
  item={id,local:true,title:f.name,source:'本地录音',site:'仅在此设备打开',band:8000,animal:'我的录音',category:'本地',text:'横向拖动声谱图框选片段。可循环对比、添加听记，或导出所选的 WAV 音频。',latin:'Local recording',seconds:pcm.duration,blob:f}
  items.unshift(item)
 }
 item.cached=pcm
 $('search').value='';activeCat='全部';openTrack(item);$('list').scrollTop=0
}
$('upload').onclick=()=>$('file').click()
$('file').onchange=e=>{const f=e.target.files[0];e.target.value='';localFile(f)}
window.addEventListener('dragover',e=>{if(!e.dataTransfer.types.includes('Files'))return;e.preventDefault();$('dragOverlay').hidden=false})
window.addEventListener('dragleave',e=>{if(!e.relatedTarget)$('dragOverlay').hidden=true})
window.addEventListener('drop',e=>{e.preventDefault();$('dragOverlay').hidden=true;if(!$('sheet').open)localFile(e.dataTransfer.files[0])})
let qa=null
function stopQuestion(){if(qa){qa.pause();qa.removeAttribute('src');qa.load();qa=null}}
$('sheet').addEventListener('close',stopQuestion)
function shuffle(a){let b=a.slice();for(let i=b.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[b[j],b[i]]=[b[i],b[j]]}return b}
const pool=[
 ['call','座头鲸的觅食呼唤'],['clicks','虎鲸回声定位'],['seal','港海豹低吼'],['birds','海鸟鸣叫'],['rain','海面大雨'],['ferry','渡轮经过'],['fish','雀鲷发声'],['resident','虎鲸群体对话']
]
function challenge(){
 audio?.pause()
 let questions=shuffle(pool).slice(0,5),i=0,score=0,answered=false,errors=[]
 function show(){
  stopQuestion()
  if(i===questions.length){
   dialog('盲听挑战',`<div id="challenge"><div class="tiny">本轮成绩</div><h1 style="font-size:46px">${score} / 5</h1></div><p>${errors.length?'复听这几段，找找它们的声音特征。':'你听出了全部五段录音。'}</p><div class="stack">${errors.map(id=>`<button data-replay="${id}" class="btn">${ico('Headphones')}${esc(temporal(id).title)}</button>`).join('')}<button class="btn primary" id="again">${ico('RefreshCw')}再来一轮</button></div>`)
   $('again').onclick=challenge
   all('[data-replay]').forEach(b=>b.onclick=()=>{const t=temporal(b.dataset.replay);closeDialog();openTrack(t,{start:t.cue,end:t.cue},true)})
   return
  }
  answered=false
  const [id,label]=questions[i],t=temporal(id)
  let choices=shuffle([questions[i],...shuffle(pool.filter(q=>q[0]!==id)).slice(0,3)])
  dialog('盲听挑战',`<div class="row"><small class="grow">第 ${i+1} 题 / 5</small><small>答对 ${score} 题</small></div><div id="challenge"><p>这段声音来自哪里？</p><button id="hear" class="mystery" aria-label="播放题目">${ico('Play',30)}</button><div><small>点击试听 · 可反复播放</small></div></div>
  <div class="qgrid">${choices.map(([k,s])=>`<button data-choice="${k}" class="btn answer">${s}</button>`).join('')}</div><div id="verdict" aria-live="polite"></div>`)
  qa=new Audio(t.audio);qa.volume=Number($('volume').value)*.45
  const local=qa
  $('hear').onclick=async()=>{
   if(!local.paused){local.pause();return}
   local.currentTime=t.cue;try{await local.play()}catch(err){if(err.name!=='AbortError'&&qa===local)$('challenge').querySelector('small').textContent='音频未能播放，请重试'}
  }
  local.onplay=()=>{if(local===qa)$('hear').innerHTML=ico('Pause',28)}
  local.onpause=()=>{if(local===qa)$('hear').innerHTML=ico('Play',28)}
  local.ontimeupdate=()=>{if(local.currentTime>=t.cue+7)local.pause()}
  all('[data-choice]').forEach(button=>button.onclick=()=>{
   if(answered)return
   answered=true;local.pause()
   const ok=button.dataset.choice===id
   if(ok)score++;else errors.push(id)
   for(const b of all('[data-choice]')){b.disabled=true;if(b.dataset.choice===id)b.classList.add('correct');else if(b===button)b.classList.add('wrong')}
   $('verdict').innerHTML=`<h3>${ok?'答对了':'再听一次试试'} · ${label}</h3><p>${t.text}</p><button class="btn primary" id="nextQ">${i===4?'查看成绩':'下一题'} ${ico('ArrowRight',15)}</button>`
   $('nextQ').onclick=()=>{i++;show()};$('nextQ').scrollIntoView({block:'nearest'})
  })
 }
 show()
}
$('quiz').onclick=challenge
window.addEventListener('keydown',e=>{
 if($('sheet').open||e.metaKey||e.ctrlKey||e.altKey)return
 if(e.key==='Escape'){openLib(false);reset();return}
 if(e.target.matches('textarea,input,select')||!audio||busy)return
 const key=e.key.toLowerCase()
 if(key===' '){e.preventDefault();toggle()}
 if(key==='arrowright'||key==='arrowleft'){e.preventDefault();selected=null;syncBounds();seek(audio.currentTime+(key==='arrowleft'?-3:3));if(audio.currentTime<view[0]||audio.currentTime>view[1]){view=[0,duration];paint()}}
 if(key==='l')$('loop').click()
 if(key==='m')editNote()
 if(key==='i'){latched=audio.currentTime;selected=null;syncBounds()}
 if(key==='o'){
  const a=latched??selected?.[0]??0,b=audio.currentTime
  if(Math.abs(a-b)<.05)return hint('请选择更长的片段')
  selected=[Math.min(a,b),Math.max(a,b)];latched=null;audio.pause();seek(selected[0]);syncBounds()
 }
})
function openFromLink(){
 const requested=DATA.library.find(t=>t.id===location.hash.slice(1))
 if(requested){openTrack(requested);$('list').querySelector('.active')?.scrollIntoView({block:'nearest'})}
 else openTrack(items[0])
}
window.addEventListener('hashchange',openFromLink)
openFromLink()
function saveSpectrogram(){
 if(!buffer||busy||$('snapshot').disabled||spec.dataset.ready!==current.id)return
 const canvas=document.createElement('canvas'),w=1500,h=822
 canvas.width=w;canvas.height=h
 const c=canvas.getContext('2d'),left=115,top=195,width=w-left-64,height=437
 const hz=+$('band').value
 const text=(str,x,y,size,color,weight=400,align='left',limit=w-138)=>{
  c.fillStyle=color;c.font=`${weight} ${size}px "Segoe UI","Microsoft YaHei",sans-serif`
  c.textAlign=align;c.textBaseline='middle';c.fillText(str,x,y,limit)
 }
 const fileName=current.title.replace(/[<>:"/\\|?*]/g,'_').slice(0,90)
 c.fillStyle='#061622';c.fillRect(0,0,w,h)
 text('鲸听   /   水下声音实验室',64,52,24,'#69e5d1',600)
 text(current.title,64,113,42,'#f2f8fc',650,'left',984)
 text(current.site+'  ·  '+current.source,w-64,58,20,'#acc8d7',400,'right',517)
 text($('peak').textContent||'未测得明显主峰',w-64,114,25,'#d5ebed',600,'right',362)
 c.fillStyle='#0e3140';c.fillRect(64,158,w-128,1)
 c.drawImage(spec,left,top,width,height)
 for(let i=0;i<=4;i++){
  const res=hz*(4-i)/4
  text(res>=1000?freq(res):String(+res.toFixed(1)),left-18,top+i*height/4,19,'#b2cfd9',400,'right')
 }
 text('Hz',left-18,top+height+34,17,'#80aebc',400,'right')
 for(let i=0;i<=8;i++){
  const sec=view[0]+i*(view[1]-view[0])/8
  text((view[1]-view[0])<8?sec.toFixed(3)+' s':time(sec),left+i*width/8,top+height+34,18,'#bad7e1',400,i===0?'left':i===8?'right':'center')
 }
 const gradient=c.createLinearGradient(1147,0,1387,0)
 palette.forEach((rgb,i)=>gradient.addColorStop(i/(palette.length-1),`rgb(${rgb.join(',')})`))
 c.fillStyle=gradient;c.fillRect(1147,715,240,10)
 text('弱',1132,720,17,'#c5dfef',400,'right');text('强',1403,720,17,'#c5dfef')
 text('Hann 窗    /    FFT '+spec.dataset.fft+' 点    /    '+(buffer.numberOfChannels===2?'左声道':'单声道')+'    /    频率按文件原速，相对色阶随视图调整',64,720,19,'#96b6c8')
 const who=current.local?'用户导入的本地文件':current.source==='NPS'?'U.S. National Park Service  ·  Glacier Bay   /   nps.gov/glba/learn/nature/soundclips.htm':'NOAA PMEL Acoustics Program   /   pmel.noaa.gov/acoustics/multimedia.html'
 text(who,64,778,18,'#8faebb')
 const range=view.map(v=>v.toFixed(2)).join('-')
 canvas.toBlob(blob=>{if(blob)download('鲸听-'+fileName+'-'+range+'.png',blob);else hint('图片生成失败，请再试一次')},'image/png')
}
$('snapshot').onclick=saveSpectrogram
