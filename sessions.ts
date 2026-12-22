import {open,readdir} from 'node:fs/promises'
import {homedir} from 'node:os'
import {join} from 'node:path'

// Orca lists agents without their model or effort. The agents write both into their
// own session logs, so the last such record is looked up by session id. Two short
// labels leave this file: no message text, no paths, and nothing is stored.
const BLOCK=256*1024, REACH=24*1024*1024
const label=(v:unknown,n:number)=>typeof v==='string'&&/^[\w.:\-\[\] /]+$/.test(v)?v.slice(0,n):''
type Facts={model:string;effort:string}
type Kind={mark:string;read:(row:any)=>Facts|null;find:(id:string)=>Promise<string[]>}

const kinds:Record<string,Kind>={
  claude:{
    mark:'"type":"assistant"',
    // Error notices are signed "<synthetic>" and helpers have their own model.
    read:row=>row.type==='assistant'&&!row.isSidechain&&label(row.message?.model,55)
      ?{model:label(row.message.model,55),effort:label(row.effort,20)}:null,
    async find(id){
      const root=join(process.env.CLAUDE_CONFIG_DIR||join(homedir(),'.claude'),'projects')
      return (await readdir(root)).map(dir=>join(root,dir,id+'.jsonl'))
    }
  },
  codex:{
    mark:'"turn_context"',
    read:row=>row.type==='turn_context'&&label(row.payload?.model,55)
      ?{model:label(row.payload.model,55),effort:label(row.payload.effort,20)}:null,
    // The id starts with its creation time, and logs are filed by local day.
    async find(id){
      const at=parseInt(id.replace(/-/g,'').slice(0,12),16),files:string[]=[]
      if(!(at>1.6e12&&at<4e12))return files
      for(const shift of [0,-1,1]){
        const d=new Date(at+shift*864e5),two=(n:number)=>String(n).padStart(2,'0')
        const dir=join(process.env.CODEX_HOME||join(homedir(),'.codex'),'sessions',String(d.getFullYear()),two(d.getMonth()+1),two(d.getDate()))
        try{files.push(...(await readdir(dir)).filter(f=>f.endsWith(id+'.jsonl')).map(f=>join(dir,f)))}catch{}
      }
      return files
    }
  }
}

// Newest record first. Only the bytes added since the last look are read again.
async function newest(path:string,kind:Kind,floor:number){
  const file=await open(path,'r')
  try{
    const {size}=await file.stat();let at=size,rest=Buffer.alloc(0),facts:Facts|null=null,end=0
    const stop=Math.max(0,size<floor?0:floor,size-REACH)
    while(at>stop&&!facts){
      const n=Math.min(BLOCK,at-stop),block=Buffer.alloc(n);at-=n
      await file.read(block,0,n,at)
      const text=Buffer.concat([block,rest]),cut=at>stop?text.indexOf(10):-1
      // A record that is still being written is left for the next look.
      if(!end&&text.includes(10))end=at+text.lastIndexOf(10)+1
      if(at>stop&&cut<0){rest=text;continue}
      rest=text.subarray(0,cut+1)
      const rows=text.subarray(cut+1).toString('utf8').split('\n')
      for(let i=rows.length-1;i>=0&&!facts;i--)if(rows[i].includes(kind.mark))try{facts=kind.read(JSON.parse(rows[i]))}catch{}
    }
    return {size:end||stop,facts}
  }finally{await file.close()}
}

const known=new Map<string,{path:string;size:number;facts:Facts|null}>()
export async function sessionFacts(agent?:string|null,id?:string|null):Promise<Partial<Facts>>{
  const kind=kinds[String(agent||'').toLowerCase()]
  if(!kind||!id||!/^[\w-]{8,80}$/.test(id))return {}
  try{
    let seen=known.get(id)
    for(const path of seen?[seen.path]:await kind.find(id)){
      try{
        const {size,facts}=await newest(path,kind,seen?.size||0)
        seen={path,size,facts:facts||(seen&&size>=seen.size?seen.facts:null)}
        if(known.size>200)known.clear()
        known.set(id,seen);break
      }catch{if(seen)known.delete(id)}
    }
    return seen?.facts||{}
  }catch{return {}}
}
