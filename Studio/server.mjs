import {githubSources} from './github.mjs'
import {readIcon} from './local-files.mjs'
import {randomUUID} from 'node:crypto'
import {canBrowse,chooseFolder,discover,discoverRepositories,folderProject,register} from './workspace.mjs'
import {webProject} from './apps/web-project.mjs'
import {orders} from './orders.mjs'
import {createServer} from 'node:http'
import {readFileSync as read, writeFileSync as write, readdirSync, existsSync, statSync, lstatSync, renameSync} from 'node:fs'
import {join,resolve,dirname} from 'node:path'
import {homedir} from 'node:os'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {nativeProject} from './apps/native-project.mjs'
import {windpost} from './windpost.mjs'
process.chdir(dirname(fileURLToPath(import.meta.url)))
const port=Number(process.env.PORT||4310), host='127.0.0.1:'+port
const registry=process.env.STUDIO_DATA||'projects.json'
const js=read("app.js")
const dirs=p=>existsSync(p)?readdirSync(p):[]
const icons=new Map()
function registryExists(){
 const file=lstatSync(registry,{throwIfNoEntry:false})
 if(file&&!file.isFile())throw Error('Expected a regular Studio registry')
 return !!file
}
const data=()=>registryExists()?JSON.parse(read(registry,'utf8')):{paths:[],history:[]}
function save(d){
 registryExists()
 const tmp=registry+'.'+randomUUID()+'.tmp'
 write(tmp,JSON.stringify(d,null,2),{mode:0o600,flag:'wx'})
 renameSync(tmp,registry)
}
const project=(path,art=icons)=>nativeProject(path,art)
function inventory(d,scanBuilds=true){
 const apps=[],errors=[]
 for(const p of new Set(d.paths.map(p=>resolve(p)))){
  try{const a=project(p);if(!apps.some(x=>x.id===a.id))apps.push(a)}catch{errors.push(p)}
 }
 for(const path of d.web||[]){
  try{
   const app=webProject(path,icons)
   if(app.root!==path)throw Error()
   apps.push(app)
  }catch{errors.push(path)}
 }
 for(const path of d.folders||[]){
  try{apps.push(folderProject(path))}catch{errors.push(path)}
 }
 if(!scanBuilds)return {apps,errors,history:[]}
 const derived=join(homedir(),'Library/Developer/Xcode/DerivedData')
 let dirty=false
 for(const a of apps){
  if(a.platform)continue
  for(const folder of dirs(derived).filter(x=>x===a.project+'-Local'||(x.startsWith(a.project+'-')&&/^[a-z]{28}$/.test(x.slice(a.project.length+1))))){
  const base=join(derived,folder,'Build/Products')
  for(const config of dirs(base).filter(x=>x.endsWith('-iphoneos'))){
   const file=join(base,config,a.target+'.app','Info.plist')
   if(!existsSync(file))continue
   try{
    const time=statSync(file).mtimeMs
    if(d.history.some(x=>x.id===a.id&&x.time===time))continue
    const info=JSON.parse(execFileSync('plutil',['-convert','json','-o','-',file]))
    if(info.CFBundleIdentifier!==a.id)continue
    d.history.push({id:a.id,time,build:String(info.CFBundleVersion),version:info.CFBundleShortVersionString,config})
    dirty=true
   }catch{}
  }
 }
 }
 if(dirty)save(d)
 return {apps,errors,canBrowse,history:d.history.sort((a,b)=>b.time-a.time)}
}
const files={'/':'index.html','/style.css':'style.css',...Object.fromEntries(dirs('public/icons').map(x=>['/icons/'+x,'public/icons/'+x]))}
// Resolve only explicitly registered app roots, both for display and again at submission.
function mirageInventory(){
 const d=data()
 return inventory({paths:d.paths,web:d.web,history:[]},false)
}
const requests=orders({
 host,projects:()=>mirageInventory().apps,
 dir:process.env.STUDIO_DATA?join(dirname(resolve(registry)),'.studio'):undefined,
})
const world=windpost({host,inventory:mirageInventory,icons})
createServer(async(req,res)=>{
 const send=(body,type='application/json',code=200)=>{
  // Permit the dashboard to host its own game. Keep the rest of the service unframeable.
  const embedded=['/kitchen/?studio'].includes(req.url)&&type==='text/html'
  res.writeHead(code,{'Content-Type':type,'Cache-Control':'no-store',
   'Cross-Origin-Resource-Policy':'same-origin','Referrer-Policy':'no-referrer',
   'Permissions-Policy':'camera=(), geolocation=(), microphone=(self)',
   'X-Frame-Options':embedded?'SAMEORIGIN':'DENY','Content-Security-Policy':"default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors "+(embedded?"'self'":"'none'")+"; base-uri 'none'; object-src 'none'",'X-Content-Type-Options':'nosniff'})
  res.end(type==='application/json'?JSON.stringify(body):body)
 }
 if(req.headers.host!==host)return send({},undefined,403)
 const site=req.headers['sec-fetch-site']
 if(site&&site!=='same-origin'&&site!=='none'&&
    (req.url.startsWith('/api')||req.url.startsWith('/art/')))return send({},undefined,403)
 try{
  if(req.url==='/windpost/steer'||req.url==='/windpost/orders'||req.url==='/windpost/dictate')return requests?await requests(req,send):send({},undefined,403)
  if(req.url.startsWith('/kitchen/')||req.url==='/kitchen'||req.url==='/factory/microphone.js'||req.url.startsWith('/windpost/'))return await world(req,res,send)
  if(req.method==='GET'){
   if(req.url==='/api'){icons.clear();return send(inventory(data()))}
   if(icons.has(req.url)){
    const bytes=readIcon(icons.get(req.url))
    return bytes?send(bytes,'image/png'):send({},undefined,404)
   }
   if(req.url==='/blueprint.png'||req.url==='/favicon.ico')return send(read('public/blueprint.png'),'image/png')
   if(req.url==='/mirage-lounge.jpg')return send(read('public/mirage-lounge.jpg'),'image/jpeg')
   if(req.url==='/app.js')return send(js,'text/javascript')
   if(Object.hasOwn(files,req.url))return send(read(files[req.url]),req.url==='/'?'text/html':req.url.endsWith('.css')?'text/css':'image/webp')
  }
  if(req.method==='POST'&&['/api','/api/preview','/api/github','/api/browse'].includes(req.url)&&req.headers.origin==='http://'+host&&req.headers['content-type']==='application/json'){
   if(req.url==='/api/browse'&&canBrowse)return send(await chooseFolder())
   const chunks=[]
   let length=0
   for await(const chunk of req){
    length+=chunk.length
    if(length>65536)return send({error:'Choose a smaller folder.'},undefined,413)
    chunks.push(chunk)
   }
   const {path,selected,repositories}=JSON.parse(Buffer.concat(chunks))
   const sources=req.url==='/api/github'?await githubSources(repositories,process.env.STUDIO_DATA?join(dirname(resolve(registry)),'sources'):undefined):null
   if(sources?.error)return send(sources,undefined,400)
   const d=data()
   const roots=sources?.paths??path
   const preview=Array.isArray(roots)?discoverRepositories(roots,d,project):discover(roots,d,project)
   if(preview.error)return send(preview,undefined,400)
   if(req.url!=='/api')return send(preview)
   const error=register(d,preview,selected)
   if(error)return send({error},undefined,409)
   try{save(d)}catch{return send({error:'Couldn’t save your selection. Check write access to the Studio registry.'},undefined,500)}
   return send(inventory(d))
  }
  send({},undefined,404)
 }catch{send({error:'Couldn’t read that folder. Check the path and folder permissions.'},undefined,400)}
}).listen(port,'127.0.0.1',()=>console.log('Work Studio at http://'+host))
