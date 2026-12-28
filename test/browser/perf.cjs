// perf.cjs [port] : drags the curve on Insights with the processor slowed four times, with 150 and with 500 made-up places. Needs a real build, because a dev server is much slower.
const {chromium}=require('playwright');const fs=require('fs');const R=__dirname+'/';const port=process.argv[2]??4173;require('child_process').execFileSync('node',[R+'many.cjs']);
const v=JSON.parse(fs.readFileSync(R+'out/many.json'));const [head,...rows]=v.values;const at=n=>head.indexOf(n);
const big=[...rows];for(let k=1;big.length<500;k++)for(const r of rows){if(big.length>=500)break;const c=[...r];c[at('id')]=r[at('id')]+'x'+k;c[at('name')]=r[at('name')]+' '+(k+1);if(typeof c[at('lat')]==='number'){c[at('lat')]+=(Math.sin(big.length*7)*0.02);c[at('lng')]+=(Math.cos(big.length*5)*0.02)}if(at('place_id')>=0&&c[at('place_id')])c[at('place_id')]+='x'+k;big.push(c)}
fs.writeFileSync(R+'out/500.json',JSON.stringify({...v,values:[head,...big]}));
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
for(const [list,label] of [[R+'out/many.json','150'],[R+'out/500.json','500']])for(const [w,h] of [[390,844],[1440,860]]){
 const c=await b.newContext({viewport:{width:w,height:h},isMobile:w<700,hasTouch:w<700,timezoneId:'Asia/Kuala_Lumpur',permissions:['geolocation'],geolocation:{latitude:3.0733,longitude:101.6067,accuracy:18},serviceWorkers:'block'});
 await require(R+'roads.cjs')(c);const p=await c.newPage();p.on('pageerror',e=>console.log('ERR',String(e).slice(0,200)));
 await p.addInitScript(()=>{window.__long=[];new PerformanceObserver(l=>l.getEntries().forEach(e=>window.__long.push([Math.round(e.startTime),Math.round(e.duration)]))).observe({type:'longtask',buffered:true})});
 await p.goto(`http://localhost:${port}/`);await p.locator('input[aria-label="List file"]').first().setInputFiles(list);await p.waitForTimeout(3000);
 const cdp=await c.newCDPSession(p);await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});await p.waitForTimeout(500);
 await p.evaluate(()=>{window.__long=[]});await p.getByRole('button',{name:'Insights',exact:true}).click();await p.waitForTimeout(3500);
 const open=await p.evaluate(()=>window.__long);
 const q=await p.locator('[data-slides]').boundingBox();const y=q.y+q.height/2;
 await p.evaluate(()=>{window.__long=[];window.__frames=[];let last=performance.now();const f=t=>{window.__frames.push(t-last);last=t;window.__raf=requestAnimationFrame(f)};requestAnimationFrame(f)});
 const touch=w<700;const go=async(type,x)=>touch?cdp.send('Input.dispatchTouchEvent',{type:{down:'touchStart',move:'touchMove',up:'touchEnd'}[type],touchPoints:type==='up'?[]:[{x,y}]}):type==='down'?(await p.mouse.move(x,y),p.mouse.down()):type==='move'?p.mouse.move(x,y):p.mouse.up();
 await go('down',q.x+q.width*.55);for(let i=0;i<120;i++){await go('move',q.x+q.width*(.55+.42*Math.abs(Math.sin(i/19))));await p.waitForTimeout(12)}await go('up',0);await p.waitForTimeout(1500);
 const r=await p.evaluate(()=>{cancelAnimationFrame(window.__raf);const f=window.__frames.slice(2).sort((a,b)=>a-b);return {long:window.__long.map(x=>x[1]),p50:f[f.length>>1].toFixed(0),p95:f[Math.floor(f.length*.95)].toFixed(0),max:f.at(-1).toFixed(0)}});
 console.log(label,w+'x'+h,'opening:',open.map(x=>x[1]).join(' ')||'none','| dragging, over 50 ms:',r.long.length,'worst',Math.max(0,...r.long),'| frames p50',r.p50,'p95',r.p95,'max',r.max);await c.close()}
await b.close()})().catch(e=>{console.log('STOPPED',String(e).slice(0,400));process.exit(1)})
