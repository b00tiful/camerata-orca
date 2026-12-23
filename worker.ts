import type { OrcaWorkerApi } from 'orca/worker'
import {progressText,screenProgress} from './progress'
import {FRESH,sessionFacts,lastProgress,type Line} from './sessions'

// Reads names, statuses, visible progress and, on request, a terminal of the
// focused repository. It never writes to a terminal, never runs a command and
// never logs or stores what it read. The page names an agent; the worker looks
// that agent up again before every read, so a stale or foreign id reads nothing.
// Model and effort come from the agents' own logs on this computer, see sessions.ts.
const LINES=60, WIDTH=1400
const short=(branch?:string|null)=>(branch||'').replace(/^refs\/heads\//,'')
const flat=(path?:string|null)=>(path||'').replace(/[\\/]+$/,'')
const fail=(code:string,message:string)=>Object.assign(new Error(message),{code})

export default function activate(orca:OrcaWorkerApi){
  const call=orca.host.call.bind(orca.host)

  // workspace.readContext and workspace.list may name one workspace differently.
  // Terminal ids are common to both, so they decide when the ids do not match.
  async function locate(rows:any[],ctx:any){
    const exact=rows.find(w=>w.id===ctx.workspaceId)
    if(exact)return exact
    const mine=new Set((ctx.terminals||[]).map((t:any)=>t.id))
    const near=rows.filter(w=>ctx.branch&&short(w.branch)===short(ctx.branch)||w.name===ctx.displayName)
    if(mine.size)for(const w of near.slice(0,12)){
      const {terminals}=await call('terminal.list',{workspaceId:w.id})
      if(terminals.some(t=>mine.has(t.id)))return w
    }
    if(!mine.size&&near.length===1)return near[0]
    throw fail('conflict','The focused workspace is not in workspace.list')
  }

  async function repository(withStatus=false){
    const ctx=await call('workspace.readContext',{})
    if(!ctx)return null
    const {workspaces,truncated,statusTruncated}=await call('workspace.list',withStatus?{includeStatus:true}:{})
    const home=await locate(workspaces,ctx)
    const grouped=home.kind==='worktree'&&!!home.projectId
    const rows=grouped
      ?workspaces.filter(w=>w.kind==='worktree'&&w.projectId===home.projectId&&(w.hostId||'local')===(home.hostId||'local'))
      :[home]
    return {ctx,home,rows,grouped,truncated,statusTruncated}
  }

  // The checkout at the project's own path is the main one, whatever its branch is called.
  async function main(rows:any[],home:any){
    if(rows.length<2)return home
    try{
      const {projects}=await call('project.list',{})
      const own=projects.find(p=>p.id===home.projectId&&(p.hostId||'local')===(home.hostId||'local'))
      const root=own&&rows.find(w=>flat(w.path)===flat(own.path))
      if(root)return root
    }catch(e:any){orca.log('project.list: '+(e?.code||'error'))}
    return rows.find(w=>/^(main|master)$/.test(short(w.branch)))||[...rows].sort((a,b)=>a.id<b.id?-1:1)[0]
  }

  let cursor=0,lastRead=0
  const heard=new Map<string,Line>(),gist=(s='')=>s.replace(/[^\p{L}\d]/gu,'').slice(0,40)
  orca.panels.handle('hearth.team',async(input:any,{signal})=>{
    // Before host API 1.10 agents.list ignores workspaceId and would repeat one team for each branch.
    if(orca.api.major===1&&orca.api.minor<10)throw fail('unavailable','Host API 1.10 is required')
    const found=await repository(true)
    if(!found)return null
    const {ctx,home,rows,grouped}=found
    const root=await main(rows,home)
    const agents:any[]=[],seen=new Set<string>(),codes=new Set<string>()
    let missing=0
    const active=rows.filter(w=>found.statusTruncated||!w.status||w.status.terminalCount>0)
    for(let i=0;i<active.length&&!signal.aborted;i+=5){
      const batch=await Promise.all(active.slice(i,i+5).map(async w=>{
        try{
          const data=await call('agents.list',{workspaceId:w.id})
          const order=new Map<string,number>()
          if(w.id===home.id)ctx.terminals?.forEach((term:any,i:number)=>order.set(term.id,i))
          return data.agents.map(a=>({...a,seatOrder:a.terminalId?order.get(a.terminalId):undefined,workspace:w.id,branch:short(w.branch)||(grouped?w.name:'')}))
        }catch(e:any){missing++;codes.add(String(e?.code||'error'));return []}
      }))
      for(const a of batch.flat()){
        const key=a.terminalId||a.sessionId
        if(key&&seen.has(key))continue
        if(key)seen.add(key)
        agents.push(a)
      }
    }
    if(missing)orca.log('agents.list failed for '+missing+' workspaces: '+[...codes].join(', '))
    if(missing&&missing===active.length)throw fail([...codes][0],'No workspace answered')
    // Bound concurrent local log reads even with several pages of agents.
    async function each(batch:any[],fn:(agent:any)=>Promise<unknown>){
      for(let i=0;i<batch.length&&!signal.aborted;i+=4)await Promise.all(batch.slice(i,i+4).map(fn))
    }
    if((home.hostId||'local')==='local')
      await each(agents,async a=>Object.assign(a,await sessionFacts(a.agent,a.sessionId)))
    const show=input?.progress===true&&!signal.aborted
    const local=(home.hostId||'local')==='local'
    const busy=show&&local?agents.filter(a=>a.state==='working'):[],logged=new Map<any,Line|null>()
    await each(busy,async a=>logged.set(a,await lastProgress(a.agent,a.sessionId).catch(()=>null)))
    // One screen at a time, in turn. A remark counts from the moment it was first seen there.
    const near=busy.filter(a=>a.terminalId)
    if(near.length&&Date.now()-lastRead>=5000){
      const a=near[cursor++%near.length],id=a.terminalId
      lastRead=Date.now()
      try{
        const {lines}=await call('terminal.read',{terminalId:id,maxLines:60}),text=screenProgress(lines)
        if(!text||gist(text)===gist(logged.get(a)?.text))heard.delete(id)
        else if(heard.get(id)?.text!==text)heard.set(id,{text,at:Date.now()})
      }catch{/* A closed terminal must not interrupt the team snapshot. */}
    }
    for(const id of heard.keys())if(!near.some(a=>a.terminalId===id))heard.delete(id)
    for(const a of agents){
      const log=logged.get(a),seen=heard.get(a.terminalId),last=seen&&Date.now()-seen.at<FRESH&&!(log&&log.at>seen.at)?seen:log
      a.note=show?(last?.text||progressText(a.programStatus?.message)||progressText(a.lastAssistantMessage)):''
      delete a.lastAssistantMessage
      delete a.programStatus
    }
    // Part of a team must never pass for the whole team.
    if(signal.aborted)throw fail('aborted','Request aborted')
    const members=[...new Set([ctx.workspaceId,...rows.map(w=>w.id)].filter(Boolean))]
    return {
      id:grouped?'repo:'+(home.hostId||'local')+':'+home.projectId:home.id,
      name:grouped?root.project||root.name:home.name,
      members,agents,missing,truncated:!!found.truncated
    }
  })

  orca.panels.handle('hearth.tail',async(input:any,{signal})=>{
    if(typeof input?.terminalId!=='string'||typeof input.workspace!=='string')throw fail('invalid_params','Expected an agent')
    const project=await repository()
    if(!project?.rows.some(w=>w.id===input.workspace))return {reason:'moved'}
    const {agents}=await call('agents.list',{workspaceId:input.workspace})
    const agent=agents.find(a=>a.terminalId===input.terminalId&&(!input.sessionId||a.sessionId===input.sessionId))
    if(!agent?.terminalId||signal.aborted)return {reason:'gone'}
    const {lines}=await call('terminal.read',{terminalId:agent.terminalId,maxLines:LINES})
    return {lines:lines.slice(-LINES).map(s=>s.slice(-WIDTH))}
  })
}
