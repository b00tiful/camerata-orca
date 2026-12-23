import {progressText} from './progress'
import {open,readdir} from 'node:fs/promises'
import {homedir} from 'node:os'
import {join} from 'node:path'

// Orca lists agents without their model or effort. The agents write both into their
// own session logs, so the last such record is looked up by session id. Progress is handled separately.
const BLOCK=256*1024, REACH=24*1024*1024
const label=(v:unknown,n:number)=>typeof v==='string'&&/^[\w.:\-\[\] /]+$/.test(v)?v.slice(0,n):''
type Facts={model:string;effort:string}
type Search<T>={mark:RegExp;read:(row:any)=>T|null}
type Kind=Search<Facts>&{find:(id:string)=>Promise<string[]>}

const kinds:Record<string,Kind>={
  claude:{
    mark:/"type":"assistant"/,
    // Error notices are signed "<synthetic>" and helpers have their own model.
    read:row=>row.type==='assistant'&&!row.isSidechain&&label(row.message?.model,55)
      ?{model:label(row.message.model,55),effort:label(row.effort,20)}:null,
    async find(id){
      const root=join(process.env.CLAUDE_CONFIG_DIR||join(homedir(),'.claude'),'projects')
      return (await readdir(root)).map(dir=>join(root,dir,id+'.jsonl'))
    }
  },
  codex:{
    mark:/"turn_context"/,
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
async function newest<T>(path:string,kind:Search<T>,floor:number){
  const file=await open(path,'r')
  try{
    const {size}=await file.stat();let at=size,rest=Buffer.alloc(0),facts:T|null=null,end=0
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
      for(let i=rows.length-1;i>=0&&!facts;i--)if(kind.mark.test(rows[i]))try{facts=kind.read(JSON.parse(rows[i]))}catch{}
    }
    return {size:end||stop,facts}
  }finally{await file.close()}
}

const known=new Map<string,{path:string;size:number;facts:Facts|null}>()
export async function sessionFacts(agent?:string|null,id?:string|null):Promise<Partial<Facts>>{
  if(id&&/^(antigravity(?:-cli)?|agy)$/i.test(agent||''))return antigravity(id)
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

// Antigravity CLI writes the selected display name at the end of gen_metadata,
// protobuf field 21. Other fields contain unrelated models, including a catalog.
export function agyLabel(bytes:Uint8Array):Partial<Facts>{
  const b=Buffer.from(bytes),i=b.lastIndexOf(Buffer.from([0xaa,1]))
  if(i<0||b[i+2]!==b.length-i-3)return {}
  const match=/^((?:Gemini|Claude|GPT)[ -][\w .-]{1,47}?)(?: \((minimal|low|medium|high|xhigh|max|ultra)\))?$/i.exec(b.subarray(i+3).toString())
  return match?{model:match[1],effort:match[2]?.toLowerCase()||''}:{}
}

async function antigravity(id:string):Promise<Partial<Facts>>{
  if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id))return {}
  try{
    const {DatabaseSync}=await import('node:sqlite')
    const db=new DatabaseSync(join(homedir(),'.gemini','antigravity-cli','conversations',id+'.db'),{readOnly:true})
    try{
      const row=db.prepare('SELECT substr(data,-96) AS label FROM gen_metadata ORDER BY idx DESC LIMIT 1').get()
      return row?.label instanceof Uint8Array?agyLabel(row.label):{}
    }finally{db.close()}
  }catch{return {}}
}

// The last thing an agent said aloud, for its bubble. Agents often work for minutes
// between two messages, and one picture in a log is longer than a hundred of them.
export const FRESH=10*60000
export type Line={text:string;at:number}
// A message the filter refuses is passed over. One that is too old ends the search, and so
// does a new task: what was said before it is no longer what the agent is doing.
const fresh=(row:any)=>({text:'',at:Date.parse(row.timestamp)||0})
function line(row:any,part:string):Line|null{
  const at=Date.parse(row.timestamp),body=row.message?.content||row.payload?.content
  if(!Number.isFinite(at)||!Array.isArray(body))return null
  if(Date.now()-at>FRESH)return fresh(row)
  const text=progressText(body.find((p:any)=>p?.type===part)?.text)
  return text?{text,at}:null
}
const speech:Record<string,Search<Line>>={
  claude:{mark:/"type":"assistant"|"role":"user","content":"/,read:row=>row.isSidechain?null:row.type==='assistant'?line(row,'text')
    :row.type==='user'&&!row.isMeta&&!row.isCompactSummary?fresh(row):null},
  // Drafts and other phases stay private.
  codex:{mark:/"role":"assistant"|"task_started"/,read:row=>row.type==='event_msg'&&row.payload?.type==='task_started'?fresh(row):row.type==='response_item'&&row.payload?.type==='message'&&row.payload.role==='assistant'
    &&['commentary','final_answer',undefined,null].includes(row.payload.phase)?line(row,'output_text'):null}
}
const said=new Map<string,{path:string;size:number;line:Line|null}>()
export async function lastProgress(agent:string,id:string):Promise<Line|null>{
  const kind=speech[String(agent||'').toLowerCase()],path=known.get(id)?.path
  if(!path||!kind)return null
  const old=said.get(id),seen=old?.path===path?old:null
  const {size,facts}=await newest(path,kind,seen?.size||0)
  const last=facts||(seen&&size>=seen.size?seen.line:null)
  if(said.size>200)said.clear()
  said.set(id,{path,size,line:last})
  return last?.text&&Date.now()-last.at<=FRESH?last:null
}
