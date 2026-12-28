const {chromium}=require('playwright');const fs=require('fs');(async()=>{
const m=fs.readFileSync(__dirname+'/../../test/iphone/scroll.mjs','utf8');
const b=await chromium.launch();const c=await b.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'allow',geolocation:{latitude:3.0733,longitude:101.6067},permissions:['geolocation'],timezoneId:'Asia/Kuala_Lumpur'});
const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(String(e).slice(0,160)));
await p.goto('https://kamalhazriq.github.io/dekat-mana/',{waitUntil:'load'});await p.waitForTimeout(5000);
console.log('first screen:',JSON.stringify((await p.evaluate(()=>document.body.innerText)).replace(/\s+/g,' ').slice(0,260)));
for(const n of ['Settings','Plan and share']){const x=p.getByRole('button',{name:n}).first();if(await x.count()){await x.click();await p.waitForTimeout(500);console.log(n+':',JSON.stringify((await p.getByRole('dialog').first().innerText()).replace(/\s+/g,' ').slice(0,200)));await p.keyboard.press('Escape');await p.waitForTimeout(400)}else console.log(n,'not on this screen')}
for(const f of ['places/hours.txt','sw.js','manifest.webmanifest']){const r=await p.request.get('https://kamalhazriq.github.io/dekat-mana/'+f);console.log(f,r.status(),(await r.body()).length)}
console.log('page errors:',errs.length,errs.join(' | '));await b.close()})().catch(e=>{console.log('STOPPED',String(e).slice(0,400));process.exit(1)})
