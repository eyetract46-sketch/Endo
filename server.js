const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const {ANTHROPIC_API_KEY:KEY,APP_PASSWORD:PASS,PORT=3000,MODEL='claude-sonnet-5-6'}=process.env;
const DOMAINS=['diabetesjournals.org','diabetes.org','easd.org','endocrine.org','thyroid.org','ese-hormones.org','aace.com','kdigo.org','osteoporosis.foundation','nice.org.uk','who.int','pubmed.ncbi.nlm.nih.gov','pmc.ncbi.nlm.nih.gov','academic.oup.com','edaegypt.gov.eg'];
const SYSTEM="You assist an endocrinologist practising in Egypt. Always search before answering. Prefer the latest professional guidelines and state each one's year. Reply in the user's language with medical terms in English, concise, plain text without markdown: bottom line, assessment or differential, plan, safety cautions, missing information. Never invent doses or references; say when something is unverified or its availability in Egypt is uncertain.";
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml'};
const hash=s=>crypto.createHash('sha256').update(String(s)).digest();
let fails=0;setInterval(()=>fails=0,15*60e3).unref();
async function ask(turns){
 const messages=turns.slice(-7),text=[],src=new Map();
 for(let i=0;i<4;i++){
  const r=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'content-type':'application/json','x-api-key':KEY,'anthropic-version':'2023-06-01'},body:JSON.stringify({model:MODEL,max_tokens:8000,system:SYSTEM+' Today is '+new Date().toISOString().slice(0,10)+'.',messages,tools:[{type:'web_search_20250305',name:'web_search',max_uses:5,allowed_domains:DOMAINS}]})});
  const d=await r.json();if(!r.ok)throw new Error(d.error?.message||'API error '+r.status);
  let part='';for(const b of d.content)if(b.type==='text'){part+=b.text;for(const c of b.citations||[])src.set(c.url,c.title)}text.push(part);
  if(d.stop_reason!=='pause_turn')return{text:text.join(''),truncated:d.stop_reason==='max_tokens',sources:[...src].map(([url,title])=>({url,title}))};messages.push({role:'assistant',content:d.content});
 }
 throw new Error('البحث أخذ وقتًا أطول من اللازم');
}
http.createServer((req,res)=>{
 const send=(code,obj)=>{res.writeHead(code,{'content-type':'application/json; charset=utf-8','cache-control':'no-store'});res.end(JSON.stringify(obj))};
 if(req.method==='POST'&&req.url==='/api/ask'){
  if(!KEY||!PASS)return send(503,{error:'ميزة AI غير مفعّلة على هذا الخادم. التطبيق والحاسبات والملفات تعمل دونها.'});
  if(fails>=10)return send(429,{error:'محاولات كثيرة، انتظر 15 دقيقة'});
  if(!crypto.timingSafeEqual(hash(req.headers['x-password']||''),hash(encodeURIComponent(PASS)))){fails++;return send(401,{error:'كلمة السر غلط'})}
  let body='';req.on('data',c=>{body+=c;if(body.length>1e5)req.destroy()});req.on('end',async()=>{try{send(200,await ask(JSON.parse(body).messages))}catch(e){console.error(e.message);send(502,{error:e.message})}});return;
 }
 const name=decodeURIComponent(req.url.split('?')[0].slice(1)||'index.html');
 const allowed=['index.html','sw.js','manifest.webmanifest','icon-192.png','icon-512.png','app.js'];
 if(!allowed.includes(name))return send(404,{error:'not found'});
 const file=path.join(__dirname,'public',name);if(!fs.existsSync(file))return send(404,{error:'not found'});
 res.writeHead(200,{'content-type':TYPES[path.extname(name)]||'application/octet-stream','cache-control':name==='sw.js'?'no-cache':'public, max-age=300','x-content-type-options':'nosniff'});fs.createReadStream(file).pipe(res);
}).listen(PORT,()=>console.log('Endo Assistant listening on '+PORT));
