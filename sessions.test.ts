import {assert, test} from 'orca/testing'
import {appendFile,mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {sessionFacts} from './sessions'

const row=(value:unknown)=>JSON.stringify(value)+'\n'
const reply=(model:string,effort?:string,more={})=>row({type:'assistant',effort,message:{model,content:[{type:'text',text:'SECRET'}]},...more})
async function home(run:(dir:string)=>Promise<void>){
  const dir=await mkdtemp(join(tmpdir(),'hearth-')),{CLAUDE_CONFIG_DIR,CODEX_HOME}=process.env
  process.env.CLAUDE_CONFIG_DIR=join(dir,'claude');process.env.CODEX_HOME=join(dir,'codex')
  try{await run(dir)}finally{
    for(const [k,v] of Object.entries({CLAUDE_CONFIG_DIR,CODEX_HOME}))if(v===undefined)delete process.env[k];else process.env[k]=v
    await rm(dir,{recursive:true,force:true})
  }
}

test('Claude: the newest reply gives model and effort, and later changes are seen',()=>home(async dir=>{
  const id='aaaaaaaa-0000-4000-8000-00000000000'+Math.floor(Math.random()*10),logs=join(dir,'claude/projects/-r')
  await mkdir(logs,{recursive:true})
  const log=join(logs,id+'.jsonl')
  await writeFile(log,reply('claude-opus-5-6','high')+row({type:'user',message:'x'.repeat(300000)})+reply('claude-haiku-5-5','low',{isSidechain:true})+reply('<synthetic>'))
  assert.deepEqual(await sessionFacts('claude',id),{model:'claude-opus-5-6',effort:'high'})
  const next=reply('claude-sonnet-5-6','medium')
  await appendFile(log,next.slice(0,60))
  assert.deepEqual(await sessionFacts('claude',id),{model:'claude-opus-5-6',effort:'high'},'A half-written line waits')
  await appendFile(log,next.slice(60))
  assert.deepEqual(await sessionFacts('claude',id),{model:'claude-sonnet-5-6',effort:'medium'})
  assert.ok(!JSON.stringify(await sessionFacts('claude',id)).includes('SECRET'))
}))

test('Codex: the log is found by the time inside the session id',()=>home(async dir=>{
  const at=Date.UTC(2026,11,20,12),hex=at.toString(16).padStart(12,'0'),id=hex.slice(0,8)+'-'+hex.slice(8)+'-7000-8000-000000000001'
  const d=new Date(at),two=(n:number)=>String(n).padStart(2,'0'),logs=join(dir,'codex/sessions',String(d.getFullYear()),two(d.getMonth()+1),two(d.getDate()))
  await mkdir(logs,{recursive:true})
  await writeFile(join(logs,'rollout-x-'+id+'.jsonl'),row({type:'turn_context',payload:{model:'gpt-6.3-astra',effort:'xhigh'}})+row({type:'event_msg',payload:{}}))
  assert.deepEqual(await sessionFacts('codex',id),{model:'gpt-6.3-astra',effort:'xhigh'})
}))

test('Unknown agents, foreign ids and missing logs give nothing',()=>home(async()=>{
  for(const [agent,id] of [['claude','../../etc/passwd'],['claude','bbbbbbbb-0000'],['codex','short'],['gemini','bbbbbbbb-0000'],[null,null]] as any)
    assert.deepEqual(await sessionFacts(agent,id),{})
}))
