const {chromium}=require('playwright-core'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url')
const work=__dirname
let b,errors=[],requests=[],p
const open=async(name,w=1440,h=900,other={})=>{
 const f=process.env.HTML_PATH||path.resolve(__dirname,'..',name+'.html')
 b=b||await chromium.launch({channel:process.env.CHANNEL||'chrome',headless:true,args:['--mute-audio']})
 const page=await b.newPage({viewport:{width:w,height:h},acceptDownloads:true,locale:'zh-CN',...other})
 page.on('pageerror',e=>{console.log('error',e.message.slice(0,175),String(e.stack).slice(0,305));errors.push(e.message.slice(0,180))})
 page.on('console',m=>{if(['error','warning'].includes(m.type()))console.log(m.type(),m.text().slice(0,170))})
 page.on('request',req=>{if(/^https?:/.test(req.url()))requests.push(req.url().slice(0,95))})
 await page.context().setOffline(true);page.setDefaultTimeout(9500)
 await page.goto(pathToFileURL(f).href)
 return page
}
async function snap(fname,fullPage=true){await p.screenshot({path:path.resolve(work,fname+'.png'),fullPage,animations:'disabled'})}
const wait=async f=>await p.waitForFunction(f,null,{timeout:7500})
const size=async()=>await p.evaluate(()=>[innerWidth,innerHeight,document.documentElement.scrollWidth,document.documentElement.scrollHeight])
const download=async selector=>{const [file]=await Promise.all([p.waitForEvent('download'),p.click(selector)]);console.log('download',file.suggestedFilename().slice(0,76));return fs.readFileSync(await file.path())}
const test=fn=>fn().then(()=>{assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);console.log('PASS, no JS exceptions or online requests')}).catch(e=>{console.error(String(e.stack).slice(0,1600));process.exitCode=1}).finally(async()=>{await b?.close()})
function tone(sec=3,rate=44100){
 const n=Math.round(sec*rate),ab=Buffer.alloc(n*4+44)
 ab.write('RIFF');ab.writeUInt32LE(n*4+36,4);ab.write('WAVEfmt ',8);ab.writeUInt32LE(16,16)
 ab.writeUInt16LE(1,20);ab.writeUInt16LE(2,22);ab.writeUInt32LE(rate,24);ab.writeUInt32LE(rate*4,28)
 ab.writeUInt16LE(4,32);ab.writeUInt16LE(16,34);ab.write('data',36);ab.writeUInt32LE(n*4,40)
 for(let i=0;i<n;i++)for(let c=0;c<2;c++)ab.writeInt16LE(Math.round(12000*Math.sin(2*Math.PI*(c+1)*440*i/rate)),44+i*4+2*c)
 return ab
}
const ready=async id=>await p.waitForFunction(id=>!busy&&spec.dataset.ready===id&&$('loading').hidden&&audio.readyState>=2&&$('wave').firstElementChild?.shadowRoot?.querySelectorAll('canvas').length>=1,id)
test(async()=>{
 p=await open('鲸听')
 await ready('call')
 const ids=await p.evaluate(()=>items.map(t=>t.id))
 assert.equal(ids.length,16)
 for(const id of ids){
  if(id!==ids[0])await p.click(`[data-track="${id}"]`)
  await ready(id)
  await p.click('#cue');await wait(()=>!audio.paused&&audio.currentTime>=current.cue+.07)
  await p.click('#play');await wait(()=>audio.paused)
  const r=await p.evaluate(()=>[current.id,duration,audio.duration,current.seconds,document.querySelector('#spectrum').dataset.fft,audio.error?.message, audio.currentTime])
  assert.equal(id,r[0]);assert.ok(Math.abs(r[1]-r[3])<.12&&Math.abs(r[1]-r[2])<.15);assert.ok(!r[5])
  console.log(id,r[1].toFixed(2)+'s',r[4],r[6].toFixed(2))
 }
 await p.fill('#search','蓝鲸');assert.equal(await p.locator('.librow').count(),1);await p.click('[data-track="blue"]');await ready('blue')
 await p.click('#fav');await p.fill('#search','');await p.click('[data-cat="收藏"]');assert.equal(await p.locator('.librow').count(),1)
 await p.click('[data-cat="全部"]')
 await p.selectOption('#band','500');await wait(()=>$('loading').hidden&&spec.dataset.fft==='8192')
 await p.selectOption('#rate','2')
 await p.click('#play');await wait(()=>playing&&audio.currentTime>.09&&audio.playbackRate===2)
 await p.click('#mute');await wait(()=>audio.volume===0);await p.click('#mute');await p.click('#play')
 const g=await p.locator('#graph').boundingBox()
 const drag=async(a,c)=>{await p.mouse.move(g.x+g.width*a,g.y+32);await p.mouse.down();await p.mouse.move(g.x+g.width*c,g.y+40,{steps:8});await p.mouse.up()}
 await drag(.18,.31)
 const sel=await p.evaluate(()=>selected)
 assert.ok(Math.abs(sel[1]-sel[0]-.13*13.185)<.05)
 await p.click('#zoom');await wait(()=>$('loading').hidden&&view[0]>0)
 await p.click('#loop');await p.click('#play');await p.waitForTimeout(1070)
 assert.ok(await p.evaluate(()=>playing&&audio.currentTime>selected[0]&&audio.currentTime<selected[1]))
 await p.click('#play');await p.click('#mark')
 const content='=1+2, 听起来像口哨\n<鱼> "ABC"'
 await p.fill('#writing',content);await p.click('#confirmNote');await p.click('#notes')
 const csv=(await download('#exportNotes')).toString('utf8');assert.ok(csv.includes(`"'=1+2,`)&&csv.includes('蓝鲸')&&csv.includes('""ABC""'))
 await p.click('#closeDialog');await p.reload();await ready('call')
 await p.click('#notes');assert.equal(await p.textContent('.memo p'),content)
 await p.click('[data-action="listen"]');await ready('blue')
 await wait(()=>playing);await p.click('#play')
 assert.deepEqual(await p.evaluate(()=>selected),sel)
 assert.ok(await p.evaluate(()=>favorites.has('blue')))
 assert.equal(await p.locator('#full').isDisabled(),true)
 const wav=await download('#save')
 assert.equal(wav.toString('ascii',0,4),'RIFF');assert.equal(wav.readUInt32LE(24),44100);assert.equal(wav.readUInt32LE(40),wav.length-44)
 assert.ok(Math.abs((wav.length-44)/wav.readUInt32LE(28)-(sel[1]-sel[0]))<.00003)
 await p.click('#notes');await p.click('[data-action="edit"]');await p.fill('#writing','回听');await p.click('#confirmNote');await p.click('#notes');assert.equal(await p.textContent('.memo p'),'回听')
 const backup=await download('#backup')
 assert.equal(JSON.parse(backup).notes.length,1)
 await p.click('[data-action="remove"]');await p.click('[data-action="remove"]');assert.equal(await p.textContent('#noteCount'),'0')
 const restore=async buffer=>p.setInputFiles('#backupFile',{name:'back.json',mimeType:'application/json',buffer})
 await restore(Buffer.from('{"format":"bad"}'));await wait(()=>$('restoreMsg').textContent.includes('未修改'))
 assert.equal(await p.textContent('#noteCount'),'0')
 await restore(backup);await wait(()=>$('restoreMsg').textContent.includes('增加 1 条'))
 await restore(backup);await wait(()=>$('restoreMsg').textContent.includes('增加 0 条'))
 assert.equal(await p.textContent('#noteCount'),'1');assert.equal(await p.textContent('.memo p'),'回听')
 await p.click('#closeDialog')
 await p.click('#quiz')
 for(let i=0;i<5;i++){
  await p.click('#hear');await wait(()=>qa&&!qa.paused&&qa.currentTime>.05)
  await p.locator('[data-choice]').first().click();assert.equal(await p.locator('.correct').count(),1);await p.click('#nextQ')
 }
 assert.match(await p.textContent('#challenge'),/[0-5] \/ 5/);await p.click('#closeDialog')
 const original=tone()
 await p.setInputFiles('#file',{name:'音测试.wav',mimeType:'audio/wav',buffer:original})
 await wait(()=>current.local&&!busy&&spec.dataset.ready===current.id)
 await p.selectOption('#band','1000');await wait(()=>$('loading').hidden)
 const measured=await p.evaluate(()=>{
   const ctx=spec.getContext('2d'),col=ctx.getImageData(Math.floor(spec.width*.43),0,1,spec.height).data
   let max=-1,out=0
   for(let i=0;i<spec.height;i++){
    const power=col[i*4]*3+col[i*4+1]
    if(power>max){max=power;out=i}
   }
   return 1000*(1-(out+.5)/spec.height)
 })
 console.log('440 Hz located at',measured,'Hz');assert.ok(Math.abs(measured-440)<22)
 const peak=Number(await p.getAttribute('#spectrum','data-peak'))
 console.log('Estimated peak',peak);assert.ok(Math.abs(peak-440)<1)
 const img=await download('#snapshot')
 assert.equal(img.toString('ascii',1,4),'PNG');assert.equal(img.readUInt32BE(16),1500);assert.equal(img.readUInt32BE(20),822)
 const raw=await download('#save')
 assert.equal(raw.length,original.length);assert.equal(raw.readUInt16LE(22),2)
 for(let i=44;i<raw.length;i+=2)assert.ok(Math.abs(raw.readInt16LE(i)-original.readInt16LE(i))<=1)
 await p.setInputFiles('#file',{name:'坏文件.wav',mimeType:'audio/wav',buffer:Buffer.from('broken')})
 await wait(()=>!$('toast').hidden&&$('toast').textContent.includes('无法'))
 assert.ok(await p.evaluate(()=>current.local&&current.title==='音测试.wav'))
 await p.setViewportSize({width:390,height:844});await p.click('#openLib');await p.click('[data-track="seal"]');await ready('seal')
 await p.click('#play');await wait(()=>playing);await p.click('#play')
 assert.equal((await size())[2],390)
 await p.click('#help');assert.equal(await p.locator('.refs').count(),2);await p.click('#closeDialog')
 console.log('16 tracks, notes, clip, quiz, tone roundtrip, mobile & offline checked')
})
