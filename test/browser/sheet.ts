// A stand-in for the published script: the real Code.gs running over made-up tabs.
import { readFileSync } from 'node:fs'
import http from 'node:http'
import { loadBridge } from '../fakeGoogle'
const S=__dirname+'/'
const fix=(rows:any[][])=>rows.map(r=>r.map(c=>c==='TRUE'?true:c==='FALSE'?false:c))
const make=()=>{const raw=fix(JSON.parse(readFileSync(S+'kinds.json','utf8')).values);const t=JSON.parse(readFileSync(S+'tabs.json','utf8'))
 const v=(k:string)=>fix(t[k]);const tabs={Foodies:v('Foodies!B1:H400').map((r,i)=>[i?i:'No',...r]),Activities:[[''],[''],[''],...v('Activities!A4:H120')],'Date Ideas':[[''],[''],[''],...v("'Date Ideas'!A4:H100")]}
 const x=(name:string,area:string,city:string,n:number,m={})=>({name,area,city,what:'Restaurant',why:'New this month and already has a queue on weekends.',get:'The signature set',price:'RM15-25',until:'',source:`https://guide.example/post-${n}`,...m})
 const claude=()=>({code:200,body:JSON.stringify({content:[{type:'server_tool_use',id:'a',name:'web_search',input:{query:'x'}},{type:'web_search_tool_result',tool_use_id:'a',content:[1,2,3].map(n=>({type:'web_search_result',url:`https://guide.example/post-${n}`,title:`The ${n}0 newest places to eat, December 2026`,encrypted_content:'x',page_age:''}))},{type:'text',text:JSON.stringify({places:[x('Village Park Restaurant','Damansara Utama','Petaling Jaya',1),x('Homm Dessert','SS15','Subang Jaya',2,{what:'Desserts',why:'The avalanche bingsu is all over TikTok.'}),x('Kedai Yang Tiada Dalam Direktori','Seksyen 7','Shah Alam',3),x('Ampera Raya','TTDI','Kuala Lumpur',1,{until:'31 December'}),x('Tidak Diketahui','Nowhere Special','Atlantis',2)]})}],stop_reason:'end_turn'})})
 const b=loadBridge(raw,{tabs,geo:{status:'ZERO_RESULTS',results:[]},claude});if(keyed)b.mine.set('CLAUDE_KEY','sk-ant-test');return b}
let keyed=false
let b:any

const tt:Record<string,any>={}
tt['7000000000000000001']={id:'7000000000000000001',kind:'video',author:'Contoh',caption:'Kedai Contoh Baru in Subang Jaya #food',place:null,onScreen:[],handles:[],spoken:'',cover:''}
b=make()
const log:string[]=[]
http.createServer((q,r)=>{let body='';q.on('data',d=>body+=d);q.on('end',()=>{r.setHeader('access-control-allow-origin','*');r.setHeader('content-type','application/json')
 if(q.url==='/reset'){b=make();log.length=0;return r.end('{}')}
 if(q.url==='/key'){keyed=true;b=make();return r.end('{}')}
 if(q.url==='/nokey'){keyed=false;b=make();return r.end('{}')}
 if(q.url==='/reload'){r.end('{}');setTimeout(()=>process.exit(0),50);return}
 if(q.url==='/log')return r.end(JSON.stringify(log))
 const m=JSON.parse(body);log.push(m.action+' '+JSON.stringify({...m,key:undefined,action:undefined}).slice(0,400))
 if(m.action==='tiktok'){const id=String(m.url).match(/\d{12,}/)?.[0]??'';return setTimeout(()=>r.end(JSON.stringify(tt[id]?{ok:true,data:tt[id]}:{ok:true,data:{id,kind:'other',author:'',caption:'',place:null,onScreen:[],handles:[],spoken:'',cover:''}})),700)}
 if(m.action==='trending'&&!m.peek&&keyed)return setTimeout(()=>r.end(JSON.stringify(b.raw(JSON.stringify({...m,key:/^[0-9a-f]{64}$/.test(m.key||'')?m.key:b.key})))),5000)
 r.end(JSON.stringify(b.raw(JSON.stringify({...m,key:/^[0-9a-f]{64}$/.test(m.key||'')?m.key:b.key}))))})}).listen(4174,'127.0.0.1',()=>console.log('fake sheet on 4174'))
