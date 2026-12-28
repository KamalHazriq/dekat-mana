// One picture of one page. Serve the app first, run many.cjs once for the made-up list, then:
// NODE_PATH=$(npm root -g) node shot.cjs <port> <out.png> <w> <h> <tab: Nearby|Discover|Insights|Been> <light|dark> <colour> [at ISO] [scrollTop] [list json]
const {chromium}=require('playwright');const R=__dirname+'/';
const [,,port,out,w,h,tab='Nearby',scheme='light',colour='red',at='2026-12-29T17:40:00+08:00',top='',list=R+'out/many.json']=process.argv;
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const c=await b.newContext({viewport:{width:+w,height:+h},isMobile:+w<700,hasTouch:+w<700,colorScheme:scheme,timezoneId:'Asia/Kuala_Lumpur',permissions:['geolocation'],geolocation:{latitude:3.0733,longitude:101.6067,accuracy:18},serviceWorkers:'block'});c.setDefaultTimeout(8000);
await require(R+'roads.cjs')(c);const p=await c.newPage();p.on('pageerror',e=>console.log('ERR',String(e).slice(0,300)));await p.clock.install({time:new Date(at)});
await p.addInitScript(c=>localStorage.setItem('dekat.colour',JSON.stringify(c)),colour);
await p.goto(`http://localhost:${port}/`);await p.locator('input[aria-label="List file"]').first().setInputFiles(list);await p.waitForTimeout(2500);
if(tab!=='Nearby')await p.getByRole('button',{name:tab,exact:true}).click();await p.waitForTimeout(1800);
if(top)await p.evaluate(t=>{const s=document.querySelector('.stage')??[...document.querySelectorAll('.sheet-scroll')].findLast(e=>!e.inert);s.scrollTo({top:t,behavior:'instant'})},+top),await p.waitForTimeout(500);
const o=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);if(o>0)console.log('wider than the screen by',o);
await p.screenshot({path:out});await b.close()})().catch(e=>{console.log('STOPPED',String(e).slice(0,300));process.exit(1)})
