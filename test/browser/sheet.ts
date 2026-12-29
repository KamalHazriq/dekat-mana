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
// Posts for links that were shared from another app. Every place in them is made up.
const post=(n:number,m={})=>{const id='71000000000000000'+String(n).padStart(2,'0');tt[id]={id,kind:'video',author:'contoh',caption:'',place:null,onScreen:[],handles:[],spoken:'',cover:'',...m}}
post(1,{caption:'Nasi lemak sedap at Kedai Uji Satu, SS15 #food',place:{name:'Kedai Uji Satu',address:'Jalan Uji 1, SS15, Subang Jaya',type:'Restaurant'}})
post(2,{caption:'Sedap gila! @warung.cuba ke @kedai.teka? #food',handles:['warung.cuba','kedai.teka']})
post(3,{caption:'5 tempat makan wajib cuba di Klang!\n'+['Satu','Dua','Tiga','Empat','Lima'].map((n,i)=>`${i+1}. Kedai Lima ${n}, Klang`).join('\n')+'\n#klang #makan'})
// One that is on the list already.
post(4,{caption:'Sudut Rahsia lagi! #food',place:{name:'Sudut Rahsia',address:'Bandar Sunway, Petaling Jaya',type:'Restaurant'}})
post(5)
const videos:Record<string,any>={contohVid01:{id:'contohVid01',kind:'video',author:'Contoh',caption:'Kedai Tiub Uji, Shah Alam\nLokasi: Kedai Tiub Uji, Seksyen 7, Shah Alam',place:null,onScreen:[],handles:[],spoken:'',cover:''}}
const maps:Record<string,string>={ContohPeta1:'https://www.google.com/maps/place/Kedai+Peta+Uji,+Jalan+Uji+9,+41000+Klang/@3.0449,101.4456,17z/data=!3d3.0449!4d101.4456'}
/** Where the made-up places are. Anything else is not found, as before. */
const spots:Record<string,[number,number,string,string]>={'kedai uji satu':[3.0757,101.5869,'SS15','Subang Jaya'],'kedai tiub uji':[3.0733,101.4904,'Seksyen 7','Shah Alam'],'sudut rahsia':[3.0689,101.6037,'Bandar Sunway','Petaling Jaya'],'warung cuba':[3.06,101.6,'SS2','Petaling Jaya'],'kedai teka':[3.08,101.62,'SS3','Petaling Jaya'],...Object.fromEntries(['satu','dua','tiga','empat','lima'].map((n,i)=>['kedai lima '+n,[3.04+i/100,101.44,'Klang','Klang'] as [number,number,string,string]]))}
const where=(q:string)=>Object.entries(spots).filter(([n])=>q.toLowerCase().includes(n)).map(([n,[lat,lng,area,city]])=>({name:n.replace(/\b\w/g,c=>c.toUpperCase()),address:`Jalan Uji, ${area}, ${city}`,lat,lng,placeId:'uji-'+n.replace(/ /g,'-'),area,city,exact:true}))
b=make()
const log:string[]=[]
const own_=new Map<string,any>()
http.createServer((q,r)=>{let body='';q.on('data',d=>body+=d);q.on('end',()=>{r.setHeader('access-control-allow-origin','*');r.setHeader('content-type','application/json')
 // A check that wants a sheet of its own asks for /s/<name>. What a phone's share menu sends comes as a GET with a "?".
 const own=q.url!.match(/^\/s\/(\w+)(.*)$/),url=own?own[2]||'/':q.url!
 if(own&&(url==='/reset'||!own_.has(own[1]))){const fresh=make();fresh.grid.forEach((x:any[],i:number)=>x.push(i?'':'source_link'));own_.set(own[1],fresh)}
 const my=own?own_.get(own[1]):b
 if(q.method==='GET'&&url.startsWith('/exec?')){r.setHeader('content-type','text/plain;charset=utf-8');return r.end(my.get(url.slice(6)))}
 if(own&&url==='/reset')return r.end('{}')
 if(url==='/rows')return r.end(JSON.stringify(my.grid))
 if(q.url==='/reset'){b=make();log.length=0;return r.end('{}')}
 if(q.url==='/key'){keyed=true;b=make();return r.end('{}')}
 if(q.url==='/nokey'){keyed=false;b=make();return r.end('{}')}
 if(q.url==='/reload'){r.end('{}');setTimeout(()=>process.exit(0),50);return}
 if(q.url==='/log')return r.end(JSON.stringify(log))
 const m=JSON.parse(body);log.push(m.action+' '+JSON.stringify({...m,key:undefined,action:undefined}).slice(0,400))
 if(m.action==='tiktok'){const id=String(m.url).match(/\d{12,}/)?.[0]??'';return setTimeout(()=>r.end(JSON.stringify(tt[id]?{ok:true,data:tt[id]}:{ok:true,data:{id,kind:'other',author:'',caption:'',place:null,onScreen:[],handles:[],spoken:'',cover:''}})),700)}
 if(m.action==='youtube'){const v=videos[String(m.url).match(/contohVid\d+/)?.[0]??''];return setTimeout(()=>r.end(JSON.stringify(v?{ok:true,data:v}:{ok:false,error:'bad_link',message:'x'})),400)}
 if(m.action==='mapslink'){const v=maps[String(m.url).match(/ContohPeta\d+/)?.[0]??''];if(v)return r.end(JSON.stringify({ok:true,data:{url:v}}))}
 if(m.action==='lookup'&&where(String(m.query)).length)return r.end(JSON.stringify({ok:true,data:where(String(m.query))}))
 if(m.action==='trending'&&!m.peek&&keyed)return setTimeout(()=>r.end(JSON.stringify(my.raw(JSON.stringify({...m,key:/^[0-9a-f]{64}$/.test(m.key||'')?m.key:my.key})))),5000)
 r.end(JSON.stringify(my.raw(JSON.stringify({...m,key:/^[0-9a-f]{64}$/.test(m.key||'')?m.key:my.key}))))})}).listen(4174,'127.0.0.1',()=>console.log('fake sheet on 4174'))
