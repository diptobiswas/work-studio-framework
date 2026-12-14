import {readMetadata,registeredRoot} from '../local-files.mjs'
import {realpathSync} from 'node:fs'
import {join} from 'node:path'
import {parse} from 'yaml'

export function nativeProject(path,art){
 const root=registeredRoot(path)
 const source=join(root,'project.yml')
 const spec=parse(readMetadata(source))
 const [target,app]=Object.entries(spec.targets).find(([,t])=>t.type==='application'&&t.platform==='iOS')
 const settings={...spec.settings?.base,...app.settings?.base}
 const id=settings.PRODUCT_BUNDLE_IDENTIFIER
 if(typeof id!=='string'||!id||typeof spec.name!=='string'||!spec.name||!settings.CURRENT_PROJECT_VERSION)throw Error()
 if(!target||[target,spec.name].some(name=>name.includes('/')||name==='..'||name==='.'))throw Error()
 const catalog=join(root,target,'Assets.xcassets','AppIcon.appiconset')
 let icon
 if(art)try{
  const contents=realpathSync(join(catalog,'Contents.json'))
  if(!contents.startsWith(root+'/'))throw Error()
  const png=JSON.parse(readMetadata(contents)).images.find(x=>x.filename&&!x.appearances).filename
  const file=realpathSync(join(catalog,png))
  if(file.startsWith(root+'/')&&file.endsWith('.png')){
   icon='/art/'+encodeURIComponent(id)+'.png'
   art.set(icon,file)
  }
 }catch{}
 return {root,id,icon,name:String(settings.INFOPLIST_KEY_CFBundleDisplayName||target),project:spec.name,target,
 version:String(settings.MARKETING_VERSION??'—'),build:String(settings.CURRENT_PROJECT_VERSION),ios:spec.options?.deploymentTarget?.iOS?String(spec.options.deploymentTarget.iOS):undefined}
}
