import {readIcon} from './local-files.mjs'
// Only a browser on this Mac can reach this loopback bridge. Keep registry paths,
// device identifiers, app files and credentials out of its responses.
import {createHash} from 'node:crypto'
import {readFile,stat} from 'node:fs/promises'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
const publicRoot=fileURLToPath(new URL('../sites/studio-brain/public/',import.meta.url))
const types={html:'text/html',css:'text/css',js:'text/javascript',webp:'image/webp',txt:'text/plain'}
const key=id=>createHash('sha256').update(id).digest('hex').slice(0,24)
export function windpost({host,inventory,icons}){
 const local='http://'+host
 let lastScan=0,library,ids=new Map()
 function scan(force=false){
  if(library&&!force&&Date.now()-lastScan<45000)return library
  const {apps,history,errors}=inventory()
  ids=new Map(apps.map(a=>[key(a.id),a.id]))
  library={apps:apps.map(({id,name,build,version,icon,target,platform})=>({
    platform:platform||'native',
    id:key(id),name,build,version,target,icon:icon?'/windpost/icon/'+key(id):null,
    recent:history.filter(h=>h.id===id).slice(0,12).map(({time,version,build})=>({time,version,build}))
  })),missing:errors.length,asOf:Date.now()}
  lastScan=Date.now()
  return library
 }
 return async function serve(req,res,send){
  const worldPath=req.url.match(/^\/(factory|kitchen)(?:\/|$)/)?.[1]
  if(worldPath&&req.url==='/'+worldPath&&req.method==='GET'){res.writeHead(302,{Location:'/'+worldPath+'/'});return res.end()}
  if(worldPath&&req.method==='GET'){
   if(req.url==='/kitchen/release.json'){
    const files=await Promise.all(['index.html','mirage.js','style.css'].map(file=>stat(join(publicRoot,'kitchen',file))))
    return send({release:key(files.map(f=>f.mtimeMs).join('/'))})
   }
   const file=req.url.slice(2+worldPath.length).split('?')[0]||'index.html'
   const speechPart=worldPath==='kitchen'&&/^english-015-[01]\.bin$/.test(file)
   if(!speechPart&&!/^[a-z0-9-]+\.(?:webp|css|js|html|txt)$/i.test(file))return send({},undefined,404)
   try{
    const bytes=await readFile(join(publicRoot,worldPath,file))
    // Allow WebAssembly only inside Mirage's local speech worker.
    if(worldPath==='kitchen'&&file==='speech-worker.js'){
     res.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'no-store',
      'Content-Security-Policy':"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'",
      'X-Content-Type-Options':'nosniff'})
     return res.end(bytes)
    }
    const content=file==='index.html'?bytes.toString().replace('<html lang="en">','<html lang="en" data-studio>'):bytes
    return send(content,speechPart?'application/octet-stream':types[file.split('.').at(-1)])
   }catch{return send({},undefined,404)}
  }
  const origin=req.headers.origin
  if(origin!==local&&!(origin===undefined&&req.headers['sec-fetch-site']==='same-origin'&&req.method==='GET'))return send({},undefined,403)
  const from=origin||local
  if(req.headers['x-windpost']!=='1'&&req.method!=='OPTIONS'&&!req.url.startsWith('/windpost/icon/')&&!req.url.startsWith('/windpost/sky/'))return send({},undefined,403)
  try{
   if(req.method==='GET'){
    if(req.url==='/windpost/apps?mirage'&&from===local)return send(scan(true))
    if(req.url==='/windpost/phone')return send({connected:false,devices:[],count:0,asOf:Date.now()})
    const icon=req.url.match(/^\/windpost\/icon\/([0-9a-f]{24})$/)
    if(icon){
     const id=ids.get(icon[1])
     const file=id&&icons.get('/art/'+encodeURIComponent(id)+'.png')
     const image=readIcon(file)
     if(image)return send(image,'image/png')
    }
    return send({},undefined,404)
   }
   return send({},undefined,403)
  }catch{return send({error:'Could not read the Mac state. Refresh to retry.'},undefined,503)}
 }
}
