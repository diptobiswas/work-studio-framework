import React,{useEffect,useState,useRef} from 'react'
import {createRoot} from 'react-dom/client'
import {Button} from '@ui-sdk/react/button'
import {enterMirage} from '../sites/studio-brain/kitchen/src/fullscreen.js'
import {Input} from '@ui-sdk/react/input'
import {Dialog,DialogBackdrop,DialogTitle,DialogDescription,DialogContent,DialogClose} from '@ui-sdk/react/dialog'
import {SegmentedControl,SegmentedControlItem} from '@ui-sdk/react/segmented-control'
import {Search,LayoutGrid,Plus,ArrowUpRight,RefreshCw,X,Copy,Orbit,Maximize,Smartphone,Folder,Globe,ArrowLeft,Terminal} from 'lucide-react'
import {Setup} from './setup.jsx'

const playtest=document.documentElement.hasAttribute('data-playtest')
const prompt = 'Use $workspace-world in this checkout. Use the project folders registered in Studio/projects.json as read-only context. Tailor the existing dashboard and Mirage to my work. Preserve the original rendering, lighting and controls. Keep local paths and private content out of Git.'

function Icon({app}){
 const [failed,fail]=useState(false)
 const Symbol=app.platform==='web'?Globe:app.platform==='folder'?Folder:Smartphone
 return app.icon&&!failed?<img alt="" src={app.icon} onError={()=>fail(true)}/>:<Symbol className="fallback" aria-hidden="true"/>
}
function details(app){
 if(app.platform==='folder')return {'Project folder':app.root}
 if(app.platform==='web')return {'Platform':'Web','Version':app.version||'Unversioned','Local files':app.build,'Project folder':app.root}
 return {'Project version':app.version,'Build number':app.build,'Deployment':app.ios?'iOS '+app.ios+'+':'iOS','Bundle ID':app.id,'Project folder':app.root}
}
function Studio(){
 const [library,set]=useState(null)
 const {apps=[],history=[],errors=[],canBrowse}=library||{}
 const [view,mode]=useState(playtest?'mirage':'grid'),[query,search]=useState(''),[modal,show]=useState(null)
 const [offline,fail]=useState(false),[busy,spin]=useState(false),[copied,copy]=useState(''),[adding,add]=useState(false)
 const revision=useRef(0)
 const title=useRef(null)
 async function load(){
  const request=++revision.current
  spin(true)
  try{
   const r=await fetch('/api')
   if(!r.ok)throw Error()
   const data=await r.json()
   if(request===revision.current){set(data);fail(false)}
  }catch{if(request===revision.current)fail(true)}
  finally{if(request===revision.current)spin(false)}
 }
 useEffect(()=>{load();const t=setInterval(load,60000);return()=>clearInterval(t)},[])
 function finish(data){
  revision.current++
  set(data);fail(false);spin(false);search('');add(false)
  requestAnimationFrame(()=>title.current?.focus())
 }
 async function copyText(text){
  try{await navigator.clipboard.writeText(text);copy('Copied')}
  catch{copy('Copy unavailable')}
 }
 const inWorld=view==='mirage'
 const setup=!playtest&&!!library&&(adding||(!apps.length&&!errors.length))
 const matches=inWorld?apps:apps.filter(a=>[a.name,a.id,a.build,a.version].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
 const rows=history.filter(h=>matches.some(a=>a.id===h.id))
 const app=apps.find(a=>a.id===modal)
 return <><header><div className="wrap bar"><strong><img className="studio-mark" width="34" height="34" alt="" src="/studio-crack.png"/>Work Studio</strong>
 <div className="tools"><small><i className={offline?'off':''}/>{offline?'Offline':playtest?'Playtest':'Local'}</small>
 {(!setup||offline)&&<Button aria-label="Refresh dashboard" onClick={load}><RefreshCw className={busy?'spin':''}/></Button>}
 {!setup&&!inWorld&&!!apps.length&&<Button className="handoff" aria-label="Customize with Codex" title="Customize with Codex" onClick={()=>{copy('');show('codex')}}><Terminal/><span>Customize with Codex</span></Button>}
 {!setup&&library&&!playtest&&<Button className="primary" onClick={()=>{mode('grid');add(true)}}><Plus/>Add projects</Button>}</div></div></header>
 <main className="wrap">
 {offline&&<p role="alert">Can’t reach the studio. Check the local server and refresh.</p>}
 {!library&&!offline&&<p role="status">Opening Studio…</p>}
 {setup&&<div hidden={inWorld}><Setup adding={adding} canBrowse={canBrowse} onExplore={()=>mode('mirage')} onFinish={finish} onCancel={()=>add(false)}/></div>}
 {library&&(!setup||inWorld)&&<>
 <div className="bar heading"><h1 ref={title} tabIndex={-1}>{inWorld?'Mirage':<>Projects <sup>{matches.length}</sup></>}</h1>
 <div className="tools">{!inWorld&&<div className="search"><Search/><Input type="search" value={query} onValueChange={search} placeholder="Search projects" aria-label="Search projects"/></div>}
 {setup?<Button className="return" onClick={()=>mode('grid')}><ArrowLeft/>Back to setup</Button>:
 <SegmentedControl aria-label="Library view" value={view} onValueChange={v=>{if(v)mode(v)}}><SegmentedControlItem value="grid"><LayoutGrid/>Grid</SegmentedControlItem><SegmentedControlItem value="mirage" title="Enter Mirage"><Orbit/>Mirage</SegmentedControlItem></SegmentedControl>}
 {inWorld&&<Button className="mirage-expand" aria-label="Enter fullscreen" title="Enter fullscreen" onClick={()=>enterMirage()}><Maximize size={18}/></Button>}</div></div>
 {errors.map(e=><p className="problem" key={e}>Couldn’t read {e}</p>)}
 {inWorld?<iframe className="mirage-view" title="Mirage 3D studio" src="/kitchen/?studio" allow="fullscreen; microphone" allowFullScreen onLoad={e=>e.currentTarget.contentWindow?.focus()}/>:<>
 <section className="grid">{matches.map(a=><article key={a.id}><Button className="card" aria-label={'Inspect '+a.name} onClick={()=>{copy('');show(a.id)}}>
 <span className="stage"><Icon app={a}/></span><span className="caption"><b>{a.name}</b><span className="version">{a.platform==='folder'?'Local folder':a.platform==='web'?<>Web <em/> {a.build}</>:<>v{a.version} <em/> Build {a.build}</>}</span></span><ArrowUpRight/></Button>
 </article>)}</section>
 {!matches.length&&query&&<p>No matching projects. <Button onClick={()=>search('')}>Clear search</Button></p>}
 {!!rows.length&&<section className="recent"><h2>Recent builds</h2>
 <table><thead><tr><th>App</th><th>Version</th><th>Build</th><th>Target</th><th>Built locally</th></tr></thead><tbody>{rows.slice(0,12).map(h=>{
 const a=apps.find(a=>a.id===h.id)
 return <tr key={a.id+h.time}><td><Button onClick={()=>{show(a.id);copy('')}}><Icon app={a}/>{a.name}</Button></td><td>{h.version}</td><td>{h.build}</td><td><Smartphone/>iPhone</td><td>{new Date(h.time).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}</td></tr>
 })}</tbody></table></section>}
 </>}
 </>}</main>
 <Dialog open={!!modal} onOpenChange={v=>{if(!v)show(null)}}><DialogBackdrop/><DialogContent>
 <DialogClose aria-label="Close"><X/></DialogClose>
 {app?<><Icon app={app}/><DialogTitle>{app.name}</DialogTitle><DialogDescription>{app.platform==='folder'?'Local folder':app.project}</DialogDescription>
 <dl>{Object.entries(details(app)).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
 <Button className="primary" onClick={()=>copyText(app.root)}><Copy/>{copied||'Copy folder path'}</Button></>:<>
 <DialogTitle>Customize with Codex</DialogTitle>
 <DialogDescription>Open this framework in Codex and paste the prompt below. Codex can then read your registered projects and adapt this dashboard and Mirage.</DialogDescription>
 <p className="prompt">{prompt}</p>
 <Button className="primary" onClick={()=>copyText(prompt)}><Copy/>{copied||'Copy prompt'}</Button></>}
 </DialogContent></Dialog></>
}
createRoot(document.getElementById('root')).render(<Studio/>)
