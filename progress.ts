// Only assistant prose is eligible. No shell output, tool calls, prompts or
// scratchpad messages. These excerpts live only in the active panel.
export function progressText(value:unknown):string{
  if(typeof value!=='string'||value.length>6000)return ''
  const text=value.trim()
  if(!text||/https?:|www\.|password|secret|token|парол|ключ доступа|bearer|api[_-]?key|(?:AKIA|ASIA)[A-Z0-9]{16}|eyJ[\w-]+\.[\w-]+\.[\w-]+|sk-|mot de passe|(?:токен|секрет|приватный ключ|clé (?:secrète|api|privée))\s*:|BEGIN [A-Z ]*PRIVATE KEY|glpat-|\b\d{8,10}:[\w-]{30,}|\b[0-9a-f]{32}\b|[\w/+-]{36,}|[\w.+-]+@\S+|[=<>\x00-\x08\x0e-\x1f\u202a-\u202e\u2066-\u2069]|\x60\x60\x60|(?:^|\s)(?:~?\/|[A-Z]:\\)|^[#$>]/im.test(text))return ''
  return text.replace(/\s+/g,' ').slice(0,900)
}

// The screen shows short remarks that some session logs leave out. Only the agent's own
// paragraphs count: a bullet in the first column and its wrapped lines. Tools print the same
// bullet, so a line in Latin letters must also read like a sentence.
const TOOL=/^(?:\w+ ?\(|Ran |Explored\b|Context compacted|\w+(?:d|ing) (?:for )?(?:\d|\S*[/\\]))/i
const prose=(s:string)=>!TOOL.test(s)&&(/^[«"]?[А-ЯЁ]/.test(s)?/\s/.test(s):s.split(/\s+/).length>3&&/[.!?:]$/.test(s))
export function screenProgress(lines:string[]):string{
  const rows=lines.slice(-60)
  let prompts=0
  for(let i=rows.length-1;i>=0;i--){
    // The lowest prompt is the input box. Above it a prompt starts a new task, unless it is still queued.
    if(/^[›❯>](?:\s|$)/.test(rows[i])){
      if(prompts++&&!/^\s+⎿\s+Queued/.test(rows[i+1]||''))return ''
      continue
    }
    const said=/^[•●]\s+(\S.*)$/.exec(rows[i])
    if(!said)continue
    let text=said[1].trim()
    for(let j=i+1;j<rows.length&&/^ {2}[^\s⎿│└├▸+…]/.test(rows[j])&&!TOOL.test(rows[j].trim());j++)text+=' '+rows[j].trim()
    const clean=prose(text)?progressText(text):''
    if(clean)return clean
  }
  return ''
}
