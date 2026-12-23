import {assert,test} from 'orca/testing'
import './model.js'
import './directory.js'

const {Hall,GuildDirectory}=globalThis as any
// A store like the plugin's own, shared by as many windows as a test needs.
const shelf=()=>{const kept=new Map<string,string>();return {kept,fail:false,
  async read(key:string){return kept.has(key)?JSON.parse(kept.get(key)!):null},
  async write(key:string,value:any){if(this.fail)throw Error('full');kept.set(key,JSON.stringify(value))}}}
const agent=(n:number|string,more={})=>({sessionId:'session-'+n,terminalId:'term_'+n,agent:'claude',state:'working',title:'secret plan '+n,model:'Opus',...more})
const team=(book:any,id:string,rows:any[],now:number,settings:any={people:{}})=>{
  const agents=Hall.normalize(rows)
  return {id,name:'Project '+id,agents:Hall.roster({id,agents},book.recall(id,agents,settings,now),true)}
}
const ready=async(store:any)=>{const book=GuildDirectory.open(store,'live');await book.load();return book}
const face=(r:any)=>[r.alias,r.job,r.code,r.charm].join()

test('Everybody stays in the book with the same name, trade and look',async()=>{
  const store=shelf(),book=await ready(store),all=[1,2,3,4,5,6].map(n=>agent(n))
  book.observe([team(book,'A',all,1e12)],undefined,1e12)
  const before=new Map(book.rows.map((r:any)=>[r.key,face(r)]))
  for(const gone of [0,2,4]){
    const at=1e12+(gone+1)*1e5
    book.observe([team(book,'A',all.filter((_,i)=>i!==gone).reverse(),at)],undefined,at)
    assert.equal(book.rows.length,6);assert.equal(book.size,5)
    for(const r of book.rows)assert.equal(face(r),before.get(r.key))
  }
  assert.equal(book.select('','past','').length,1)
  // The project is opened for the first time: the map shows whom the book already knows.
  const settings:any={people:{}},shown=team(book,'A',all,2e12,settings)
  for(const a of shown.agents)assert.ok([...before.values()].includes([a.alias,a.job,Hall.encode(a.look),a.charm].join()))
  await book.save();const again=await ready(store)
  assert.deepEqual(again.rows,book.rows);assert.equal(again.size,0)
})

test('A session that comes later belongs to the same agent, a new session on that terminal does not',async()=>{
  const store=shelf(),book=await ready(store),early={...agent(1),sessionId:undefined}
  book.observe([team(book,'A',[early],1e12)],undefined,1e12)
  const [first]=book.rows,known=face(first)
  book.observe([team(book,'A',[agent(1)],1e12+5000)],undefined,1e12+5000)
  assert.equal(book.rows.length,1);assert.equal(face(book.rows[0]),known);assert.equal(book.rows[0].first,1e12)
  book.observe([team(book,'A',[agent(1,{sessionId:'another'})],1e12+9e5)],undefined,1e12+9e5)
  assert.equal(book.rows.length,2);assert.equal(book.size,1)
  // What was set up by hand for the terminal follows the agent to its session.
  const own=await ready(shelf()),key=Hall.hash('term_7'),settings:any={people:{[key]:{alias:'Маг'}}},one={...agent(7),sessionId:undefined}
  own.observe([team(own,'A',[one],1e12,settings)],undefined,1e12)
  assert.equal(team(own,'A',[agent(7)],1e12+4000,settings).agents[0].alias,'Маг')
  await book.save();assert.equal((await ready(store)).rows.length,2)
})

test('Projects and hosts are kept apart, agents without any id are left out',async()=>{
  const book=await ready(shelf()),ids=['repo:local:P','repo:ssh:box:P','folder']
  book.observe([...ids.map(id=>team(book,id,[agent(1)],1e12)),team(book,'Z',[{agent:'claude',state:'working'},{agent:'codex',state:'working'}],1e12)],undefined,1e12)
  assert.deepEqual(book.rows.map((r:any)=>r.project),ids)
  assert.equal(book.select(ids[1],'','').length,1)
})

test('A project without an answer is told as unknown, not as gone',async()=>{
  const book=await ready(shelf())
  book.observe([team(book,'A',[agent(1)],1e12),team(book,'B',[agent(2)],1e12)],undefined,1e12)
  book.observe([team(book,'A',[],1e12+1e5)],(id:string)=>id==='B',1e12+1e5)
  assert.deepEqual(book.rows.map(book.status),['past','unknown'])
  assert.deepEqual(['now','past','unknown'].map(p=>book.select('',p,'').length),[0,1,1])
})

test('Thousands stay, and one change writes one page',async()=>{
  const store=shelf(),book=await ready(store),many=Array.from({length:1200},(_,i)=>i)
  for(let i=0;i<many.length;i+=12){const at=1e12+i*1e6;book.observe([team(book,'P'+i%5,many.slice(i,i+12).map(n=>agent(n)),at)],undefined,at)}
  await book.save();assert.equal(book.rows.length,1200);assert.equal(store.kept.size,12)
  const pages=new Map(store.kept),at=3e12
  book.observe([team(book,'P0',[agent(0)],at)],undefined,at);await book.save()
  assert.equal([...store.kept].filter(([k,v])=>pages.get(k)!==v).length,1)
  assert.equal((await ready(store)).rows.length,1200)
})

test('Two windows write one book, and a full store loses nobody',async()=>{
  const store=shelf(),a=await ready(store),b=await ready(store)
  a.observe([team(a,'A',[agent(1),agent(2)],1e12)],undefined,1e12);b.observe([team(b,'A',[agent(3)],1e12),team(b,'B',[agent(4)],1e12)],undefined,1e12)
  await a.save();await b.save()
  const names=(r:any)=>r.project+r.key,all=await ready(store)
  assert.equal(new Set(all.rows.map(names)).size,4);assert.equal(all.rows.length,4)
  a.observe([team(a,'A',[agent(5)],2e12)],undefined,2e12);store.fail=true
  await assert.rejects(a.save());store.fail=false;await a.save()
  assert.equal((await ready(store)).rows.length,5)
})

test('Only the portrait is kept',async()=>{
  const store=shelf(),book=await ready(store)
  book.observe([team(book,'A',[agent(1,{note:'private words',handle:'term_1',paneKey:'pane-9',branch:'main'})],1e12)],undefined,1e12);await book.save()
  const text=[...store.kept.values()].join()
  for(const word of ['secret','private','session-1','term_1','pane-9'])assert.equal(text.includes(word),false,word)
  assert.deepEqual(Object.keys(book.rows[0]).sort(),['agent','alias','branch','charm','code','effort','first','job','key','last','model','name','project'])
})

test('A full page fits into one message to Orca',async()=>{
  const store=shelf(),book=await ready(store),long='Длинное имя '.repeat(40)
  book.observe([team(book,'repo:local:'+'0'.repeat(36),Array.from({length:120},(_,n)=>agent(n,{model:'m'.repeat(55),effort:'xhigh',branch:'feature/'+'b'.repeat(120),alias:long})),1e12)],undefined,1e12)
  await book.save()
  for(const text of store.kept.values())assert.ok(new TextEncoder().encode(text).length<6e4,'A page of '+text.length)
})
