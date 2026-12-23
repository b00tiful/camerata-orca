import {assert, test} from 'orca/testing'
import {appendFile,mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {sessionFacts,lastProgress,agyLabel} from './sessions'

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

const words=async(agent:string,id:string)=>(await lastProgress(agent,id))?.text||''
const ago=(s:number)=>new Date(Date.now()-s*1000).toISOString()

test('Claude: the last words are found behind pictures, and new ones replace them',()=>home(async dir=>{
  const id='cccccccc-0000-4000-8000-00000000000'+Math.floor(Math.random()*10),logs=join(dir,'claude/projects/-r'),log=join(logs,id+'.jsonl')
  await mkdir(logs,{recursive:true})
  const say=(text:string,s:number,more={})=>row({type:'assistant',timestamp:ago(s),message:{model:'claude-opus-5-6',content:[{type:'text',text}]},...more})
  const tool=row({type:'assistant',timestamp:ago(200),message:{model:'claude-opus-5-6',content:[{type:'tool_use',name:'Bash',input:{command:'secret command'}}]}})
  assert.equal(await words('claude',id),'')
  await writeFile(log,say('An hour ago.',3600)+say('Running the last tests.',400)+tool+row({type:'user',message:'i'.repeat(900000)})+say('A helper speaks.',5,{isSidechain:true}))
  await sessionFacts('claude',id)
  assert.equal(await words('claude',id),'Running the last tests.')
  await appendFile(log,tool+say('The password: hidden',3))
  assert.equal(await words('claude',id),'Running the last tests.')
  await appendFile(log,say('Tests passed. Writing the docs.',1))
  assert.equal(await words('claude',id),'Tests passed. Writing the docs.')
  await appendFile(log,row({type:'user',isMeta:true,timestamp:ago(1),message:{role:'user',content:'A note from a hook'}}))
  assert.equal(await words('claude',id),'Tests passed. Writing the docs.')
  await appendFile(log,row({type:'user',timestamp:ago(0),message:{role:'user',content:'Now something else'}}))
  assert.equal(await words('claude',id),'','A new task ends the old words')
}))

test('Codex: messages of the current log format are read, drafts, prompts and old ones are not',()=>home(async dir=>{
  const at=Date.now(),hex=at.toString(16).padStart(12,'0'),id=hex.slice(0,8)+'-'+hex.slice(8)+'-7000-8000-000000000002'
  const d=new Date(at),two=(n:number)=>String(n).padStart(2,'0'),logs=join(dir,'codex/sessions',String(d.getFullYear()),two(d.getMonth()+1),two(d.getDate())),log=join(logs,'rollout-x-'+id+'.jsonl')
  await mkdir(logs,{recursive:true})
  const say=(text:string,s:number,phase?:string,role='assistant')=>row({timestamp:ago(s),type:'response_item',payload:{type:'message',role,content:[{type:role==='user'?'input_text':'output_text',text}],phase}})
  await writeFile(log,row({type:'turn_context',payload:{model:'gpt-6.3-astra',effort:'medium'}})+say('Too old to show.',700,'commentary'))
  await sessionFacts('codex',id)
  assert.equal(await words('codex',id),'')
  await appendFile(log,say('Checking both archives.',90,'commentary')+say('A private draft.',60,'analysis')+say('The user asks.',30,undefined,'user'))
  assert.equal(await words('codex',id),'Checking both archives.')
  await appendFile(log,row({timestamp:ago(5),type:'event_msg',payload:{type:'task_started'}}))
  assert.equal(await words('codex',id),'')
}))

test('Antigravity uses only the final length-delimited display label',()=>{
  const data=Buffer.from('Gemini Neon (XHigh)')
  assert.deepEqual(agyLabel(Buffer.concat([Buffer.from([170,1,data.length]),data])),{model:'Gemini Neon',effort:'xhigh'})
  assert.deepEqual(agyLabel(data),{})
  assert.deepEqual(agyLabel(Buffer.concat([Buffer.from([170,1,2]),data])),{})
})

test('Progress excludes tool calls, private records and secret-like output',async()=>{
  const {progressText,screenProgress}=await import('./progress')
  for(const s of ['• Je vérifie le mot de passe','I am checking https://example.org','password: hidden','/home/test','Bearer something','Checking AKIA0000000000000000','eyJtemp.header.signature',
    'Ключ: -----BEGIN OPENSSH PRIVATE KEY-----','glpat-abcdefghij0123456789','Бот 123456789:AAFabcdefghijklmnopqrstuvwxyz012345','Нашёл 0123456789abcdef0123456789abcdef','Токен: abc123','Clé secrète : abc','Приватный ключ: abc','Проверил статус:\n$ curl example'])
    assert.equal(progressText(s),'')
  // Ordinary words about the work stay.
  for(const s of ['Собрал архив 0.8.0: 63 файла.','Сжимаю контекст, чтобы сэкономить токены.','Проверяю фильтр секретов.','Потрачено токенов: 12k','Added a test for private key rejection.'])assert.equal(progressText(s),s)
  assert.equal(screenProgress(['$ uname','> user text','• Проверяю тесты.']),'Проверяю тесты.')
  assert.equal(screenProgress(['$ uname','> user text','• Read 42 files']),'')
  // Real screens: wrapped lines, tool lines with the same bullet, a queued prompt and the input box.
  const box=['* Thinking… (11m 15s · 48k tokens)','────','❯ Press up to edit queued messages','────']
  assert.equal(screenProgress(['❯ fix it','● Нашёл причину. Кэш хранит','  старую версию, исправляю.','  Ran 2 shell commands','  ⎿  $ secret command','❯ one more thing','  ⎿  Queued · ctrl+enter to send now',...box]),'Нашёл причину. Кэш хранит старую версию, исправляю.')
  assert.equal(screenProgress(['• Comparing both archives, then I run the tests.','    ▸ 3 tool calls · Ran node x','• Edited 3 files (+23 -2)','  └ main.js','• Working (5m 57s • esc to interrupt)','›']),'Comparing both archives, then I run the tests.')
  assert.equal(screenProgress(['● Всё готово, можно ставить.','❯ a new task','● Bash(cat notes)','  ⎿  Готово, пароль внутри',...box]),'','A new task ends the old words')
  assert.equal(screenProgress(['  • Пункт из чужого списка','• Ran cat list.','• Context compacted · 52s','›']),'')
})
