// CMUdict supplies phones and stress, not boundaries. Prefer the longest
// ordinary English onset between vowel nuclei, keeping every phone in order.
const clusters = new Set(('P L|P R|B L|B R|T R|D R|K L|K R|K W|G L|G R|G W|F L|F R|TH R|TH W|SH R|S P|S T|S K|S F|S M|S N|S L|S W|T W|D W|'+
 'P Y|B Y|K Y|G Y|F Y|V Y|M Y|HH Y|S P R|S P L|S T R|S K R|S K W|S K L|S K Y|S P Y').split('|'))
const ipa = new Map(Object.entries(key).map(([sound,[code]])=>[code.replace(/1\/2$/,''),sound]))
function splitPhones(raw){
 if(raw.includes('.')){
   return raw.split('.').map(chunk=>{
     const syllables=splitPhones(chunk)
     if(syllables.length!==1)throw Error('Use one vowel per marked syllable.')
     return syllables[0]
   })
 }
 const codes=raw.trim().toUpperCase().split(/\s+/)
 const nuclei=[]
 const mapped=codes.map((code,i)=>{
   const base=code.replace(/[012]$/,'')
   const phone=ipa.get(code)||ipa.get(base)
   if(!phone || (code!==base && !(phone in vowels)))throw Error('Unknown phone '+code)
   if(phone in vowels)nuclei.push(i)
   return phone
 })
 if(!nuclei.length)throw Error('A syllable needs a vowel.')
 const cuts=[0]
 for(let i=1;i<nuclei.length;i++){
   const end=nuclei[i], start=nuclei[i-1]+1
   let cut=Math.max(start,end-3)
   while(cut<end){
     if(end-cut===1 ? codes[cut]!=='NG' : clusters.has(codes.slice(cut,end).join(' ')))break
     cut++
   }
   cuts.push(cut)
 }
 cuts.push(codes.length)
 return nuclei.map((n,i)=>[mapped.slice(cuts[i],n),mapped[n],mapped.slice(n+1,cuts[i+1])])
}
// Keep digit strings intact for codes and explicit ratios. Decimal input
// is converted using integers, so 0.1 is exactly one tenth.
const vulgar={'½':'1/2','⅓':'1/3','⅔':'2/3','¼':'1/4','¾':'3/4','⅕':'1/5','⅖':'2/5','⅗':'3/5','⅘':'4/5','⅙':'1/6','⅚':'5/6','⅛':'1/8','⅜':'3/8','⅝':'5/8','⅞':'7/8'}
function numeric(raw){
 const sign=/^[-−]/.test(raw)?'-':raw.startsWith('+')?'+':''
 let value=raw.replace(/^[-−+]/,'').replaceAll(',','').replace('⁄','/')
 const last=value.slice(-1)
 if(vulgar[last])value=value.slice(0,-1)+' '+vulgar[last]
 let whole=value,top='',bottom=''
 if(value.includes('/')){
   const fields=value.trim().split(/[ \t]+/)
   ;[top,bottom]=fields.pop().split('/')
   whole=fields[0]||''
   if(/^0+$/.test(bottom))return {number:raw,error:'Zero denominator'}
 }else if(value.includes('.')){
   const [left,right]=value.split('.')
   const a=BigInt(right),b=10n**BigInt(right.length)
   whole=left||'0'
   if(a){
     let x=a,y=b
     while(y)[x,y]=[y,x%y]
     top=String(a/x)
     bottom=String(b/x)
     if(whole==='0')whole=''
   }
 }
 return {number:raw,sign,whole,top,bottom}
}
// Match whole numeric expressions before falling back to punctuation.
const numericPatterns=[
  /\d+[ \t]+\d+[/⁄]\d+/.source,
  `(?:\\d+[ \\t]*)?[${Object.keys(vulgar).join('')}]`,
  /(?<![/⁄])\d+[/⁄]\d+(?![\d/⁄])/.source,
  /(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|\.\d+/.source
]
const tokens=new RegExp([
  /\.{3}|--(?!\d)|<=|>=|!=|==|\*\*/.source,
  /(?<![\p{L}\d])[-+−]?/.source+'(?:'+numericPatterns.join('|')+')',
  /[\p{L}\p{M}]+(?:['’][\p{L}\p{M}]+)*|\p{N}+|\r?\n|[^\s]/u.source
].join('|'),'gu')
const opAliases={'*':'×','/':'÷','-':'−','<=':'≤','>=':'≥','!=':'≠','==':'=','**':'^'}
function transcribe(text,choices=new Map(),verbal=false){
 let pos=0
 const items=[]
 const quotes=new Set()
 for(const m of text.matchAll(tokens)){
   let token=m[0]
   const prev=items.at(-1)
   const variable=prev?.token && /^[a-z]$/i.test(prev.token)
   const left=prev?.number||prev?.punct===')'||prev?.op==='%'||variable
   const right=/^\s*(?:[+−-]?(?:\d|\.\d|[½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞])|\()/.test(text.slice(m.index+token.length))
   if(left && /^[+−-](?:[0-9.]|[½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞])/.test(token)){
     items.push({op:token[0]==='+'?'+':'−'})
     token=token.slice(1)
   }
   const between=left&&right
   if(between && !variable && /^[xX]$/.test(token))token='×'
   const op=opAliases[token]||token
   if(Object.hasOwn(operators,op) && (!['-','/'].includes(token)||between)){
     items.push({op})
     continue
   }
   if(/[0-9]/.test(token)||vulgar[token.slice(-1)]){
     items.push(numeric(token))
     continue
   }
   if(!/[\p{L}\p{N}]/u.test(token)){
     let punct=aliases[token]||token.trim()||'\n'
     if(token==='"'||token==="'"){
       const pair=token==='"'?'“”':'‘’'
       const closing=quotes.has(token)
       punct=pair[Number(closing)]
       if(closing)quotes.delete(token)
       else quotes.add(token)
     }
     items.push({punct})
     continue
   }
   const name=token.toLowerCase().replaceAll('’',"'")
   const options=Object.hasOwn(dictionary,name)?dictionary[name]:[]
   const id=(pos++)+':'+name
   const raw=choices.get(id)??options[0]??''
   const word={token,id,options,raw}
   try{word.parts=splitPhones(raw)}catch(e){word.error=raw?e.message:'Not in CMUdict'}
   items.push(word)
 }
 if(!verbal)return items
 return items.flatMap((item,i)=>{
   const phrase=item.op?operators[item.op].words:item.sign?(item.sign==='-'?'negative':'positive'):''
   if(!phrase)return [item]
   const spoken=phrase.split(' ').map((token,j)=>{
     const id='math:'+i+':'+j+':'+token
     const options=dictionary[token],raw=choices.get(id)??options[0]
     return {token,id,options,raw,parts:splitPhones(raw)}
   })
   if(item.sign)spoken.push({...item,sign:''})
   return spoken
 })
}
function reading(parts){
 return parts.map(([a,v,b])=>[...a,v,...b].join('')).join('·')
}
const escapeXml=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
// Each stroke is a line segment in the same coordinate system as the sentence.
// Short, low pauses contrast with full-height stops and raised quotation marks.
const aliases={'...':'…','--':'—','–':'—','‑':'-','‐':'-'}
const marks={
 '.':['Full stop',12,[[0,-19,0,19]]],
 '?':['Question',30,[[-12,16,12,-16]]],
 '!':['Exclamation',21,[[-5,-19,-5,19],[5,-19,5,19]]],
 ',':['Comma',24,[[-9,10,9,10]]],
 ';':['Semicolon',29,[[-12,10,0,10],[9,-5,9,14]]],
 ':':['Colon',32,[[-13,8,-3,8],[3,-5,13,-5]]],
 '…':['Ellipsis',42,[[-18,10,-12,10],[-3,10,3,10],[12,10,18,10]]],
 '—':['Long dash',45,[[-19,0,19,0]]],
 '-':['Hyphen',18,[[-6,0,6,0]]],
 '“':['Open quote',24,[[-9,-10,-3,-24],[1,-10,7,-24]]],
 '”':['Close quote',24,[[-9,-24,-3,-10],[1,-24,7,-10]]],
 '‘':['Open single',14,[[-3,-10,3,-24]]],
 '’':['Close single',14,[[-3,-24,3,-10]]],
 '(':['Open aside',20,[[7,-20,-6,0],[-6,0,7,20]]],
 ')':['Close aside',20,[[-7,-20,6,0],[6,0,-7,20]]],
 '[':['Open bracket',18,[[6,-20,-5,-20],[-5,-20,-5,20],[-5,20,6,20]]],
 ']':['Close bracket',18,[[-6,-20,5,-20],[5,-20,5,20],[5,20,-6,20]]],
 '/':['Slash',26,[[-10,-16,10,16]]]
}
function markArt(symbol,mode){
 return strokes(marks[symbol][2],mode)
}
function strokes(segments,mode){
 return segments.map(([x,y,u,v])=>{
   if(mode==='wildleaf'){
     const len=Math.hypot(u-x,v-y),angle=Math.atan2(v-y,u-x)*180/Math.PI
     return `<g transform="translate(${x} ${y}) rotate(${angle})">`+
       brush(`M0 0 Q${len*.42} -5 ${len} 0 Q${len*.64} 3.8 0 0Z`)+'</g>'
   }
   const carved=mode==='carved'
   return `<path d="M${x} ${y}L${u} ${v}" stroke="${carved?stoneInk:ink}" stroke-width="3.3" stroke-linecap="${carved?'square':'round'}"/>`
 }).join('')
}
// Arithmetic describes movement of counters. Relations compare endpoint heights.
function balance(words,tilt,extra=[]){
 return {words,lines:[[-15,tilt,15,-tilt],...extra],points:[[-15,tilt],[15,-tilt]]}
}
const operators={
 '+':{words:'plus',lines:[[-14,-12,0,0],[-14,12,0,0],[0,0,15,0]],points:[[-14,-12],[-14,12],[15,0]]},
 '−':{words:'minus',lines:[[-15,0,0,0],[0,0,14,-12],[0,0,14,12]],points:[[-15,0],[14,-12],[14,12]]},
 '×':{words:'times',lines:[[-12,-10,12,-10],[-12,10,12,10]],points:[[-12,-10],[12,-10],[-12,10],[12,10]]},
 '÷':{words:'divided by',lines:[[0,-17,0,17]],points:[[-12,-10],[12,-10],[-12,10],[12,10]]},
 '=':balance('equals',0),
 '≠':balance('does not equal',0,[[-5,12,5,-12]]),
 '<':balance('is less than',10),
 '>':balance('is greater than',-10),
 '≤':balance('is at most',10,[[-13,20,13,20]]),
 '≥':balance('is at least',-10,[[-13,20,13,20]]),
 '^':{words:'to the power of',lines:[[-15,13,0,13],[0,13,0,-12],[0,-12,15,-12]],points:[[-15,13],[15,-12]]},
 '%':{words:'percent',lines:[[-14,0,14,0]],points:[[0,-12],[-12,12],[0,12],[12,12]]}
}
function operatorArt(op,mode){
 const {lines,points}=operators[op]
 const color=mode==='carved'?stoneInk:mode==='wildleaf'?green:ink
 return strokes(lines,mode)+points.map(([x,y])=>mode==='wildleaf'?
   `<g transform="translate(${x} ${y})">`+brush('M-4 4Q-6 -4 5 -5Q6 4 -4 4Z')+'</g>':
   dot(x,y,color,4.1)).join('')
}
// A capped bar marks one decimal place. Units grow upward and five
// hangs below the bar. All coordinates are relative to the bar center.
function digitArt(d,mode){
 const units=d%5
 const high=d>=5
 const leaf=mode==='wildleaf',cut=mode==='carved'
 const color=cut?stoneInk:leaf?green:ink
 let shape=leaf?brush('M-19 7Q-19 -2 -14 -2Q0 1 15 -2Q22 -2 18 8L15 1Q0 4 -16 1Z'):
   path('M-18 6V0H18V6')
 for(let i=0;i<units;i++){
   const x=(i-(units-1)/2)*8.5
   if(leaf)shape+=`<g transform="translate(${x} 0)">`+brush('M-2 1Q-5 -11 4 -19Q5 -6 -2 1Z')+'</g>'
   else shape+=path(cut?`M${x-2} 0l5 -17`:`M${x} 0V-16`)
 }
 if(high){
   if(leaf)shape+=brush('M-10 0Q-13 14 0 21Q13 14 10 0H6Q8 11 0 16Q-8 11 -6 0Z')
   else shape+=path(cut?'M-10 0L0 18L10 0':'M-11 0C-11 23 11 23 11 0')
 }
 return `<g fill="none" stroke="${color}" stroke-width="3.3" stroke-linecap="${cut?'square':'round'}">${shape}</g>`
}
function numberArt(n,mode){
 if(n.error)return [34,'<text fill="#a34728" x="6" y="62" font-size="34">?</text>']
 const color=mode==='carved'?stoneInk:mode==='wildleaf'?green:ink
 const stroke=d=>`<path d="${d}" stroke="${color}" fill="none" stroke-width="3" stroke-linecap="${mode==='carved'?'square':'round'}"/>`
 let art='',x=0
 if(n.sign){
   art+=stroke('M2 48H18')+dot(10,n.sign==='+'?38:58,color,4)
   x=28
 }
 function row(digits,left,y,scale){
   return [...digits].map((d,i)=>`<g transform="translate(${left+(i+.5)*47*scale} ${y}) scale(${scale})">${digitArt(Number(d),mode)}</g>`).join('')
 }
 art+=row(n.whole,x,48,1)
 x+=47*n.whole.length
 if(n.top){
   if(n.whole)x+=7
   const scale=.8,step=47*scale
   const width=Math.max(n.top.length,n.bottom.length)*step+6
   const mid=x+width/2
   art+=row(n.top,mid-n.top.length*step/2,24,scale)
   art+=stroke(`M${x} 48h${width}`)
   art+=row(n.bottom,mid-n.bottom.length*step/2,72,scale)
   x+=width
 }
 return [x,art]
}
function wordArt(word,mode){
 if(word.op)return [42,`<g transform="translate(21 48)">${operatorArt(word.op,mode)}</g>`]
 if(word.number)return numberArt(word,mode)
 if(word.punct){
   const symbol=word.punct
   const width=marks[symbol]?.[1]||32
   const art=marks[symbol]?markArt(symbol,mode):
     `<text fill="#413526" text-anchor="middle" y="12" font-size="30">${escapeXml(symbol)}</text>`
   return [width,`<g transform="translate(${width/2} 48)">${art}</g>`]
 }
 if(!word.parts)return [34,'<text fill="#a34728" x="6" y="62" font-size="34">?</text>']
 let x=0,content=''
 for(const [a,v,b] of word.parts){
   const size=Math.max(1,a.length,b.length)
   const advance=size===1?43:26+size*21
   const wide=Math.max(80,32*size+6)
   const h=mode==='wildleaf'?162:140
   const width=wide*96/h
   const box=[-wide/2,-h/2,wide,h].join(' ')
   content+=svg(glyph(a,v,b),box).replace('<svg ',`<svg x="${x+(advance-width)/2}" y="0" width="${width}" height="96" `)
   x+=advance
 }
 return [x,content]
}
// Wrap a word together with its delimiters. Hyphens bind both sides.
function inscription(items,mode){
 const old=style
 style=mode
 try{
   let x=0,y=0,widest=0,content='',run='',advance=0,bind=false
   const line=()=>{x=0;y+=109}
   function flush(){
     if(!advance)return
     if(x && x+advance>960)line()
     content+=`<g transform="translate(${x} ${y})">${run}</g>`
     x+=advance
     widest=Math.max(x,widest)
     x+=23
     advance=0
     run=''
     bind=false
   }
   for(const word of items){
     const p=word.punct
     if(p==='\n'){flush();line();continue}
     const opening=p && '“‘(['.includes(p)
     if((!p||opening)&&!bind)flush()
     const [width,art]=wordArt(word,mode)
     if(advance)advance+=p==='-'||bind?3:6
     run+=`<g transform="translate(${advance} 0)">${art}</g>`
     advance+=width
     bind=opening||p==='-'||p==='/'
   }
   flush()
   const width=Math.ceil(Math.max(60,widest)+24),height=y+115
   return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><g transform="translate(12 9)">${content}</g></svg>`
 }finally{style=old}
}
const selections=new Map()
const sentenceItems=()=>transcribe($('sentence').value,selections,$('spoken').checked)
$('spoken').onchange=displaySentence
const modes=['orbital','wildleaf','carved']
for(const mode of modes){
 const group=el('div')
 group.append(el('small',mode))
 const cells=el('div')
 cells.className='digits'
 for(let d=0;d<10;d++){
   const cell=el('div')
   cell.innerHTML=`<svg viewBox="-24 -25 48 50">${digitArt(d,mode)}</svg>`
   cell.append(el('b',d))
   cells.append(cell)
 }
 group.append(cells)
 $('numberKey').append(group)
}
function el(tag,text){
 const node=document.createElement(tag)
 if(text!=null)node.textContent=text
 return node
}
function displaySentence(){
 const items=sentenceItems()
 const words=items.filter(t=>t.token)
 const numbers=items.filter(t=>t.number)
 const ops=items.filter(t=>t.op).length
 const missing=items.filter(w=>w.error)
 const count=words.reduce((sum,w)=>sum+(w.parts?.length||0),0)
 $('summary').textContent=words.length+(words.length===1?' word · ':' words · ')+count+(count===1?' syllable':' syllables')+(numbers.length?' · '+numbers.length+(numbers.length===1?' number':' numbers'):'')+(ops?' · '+ops+(ops===1?' operator':' operators'):'')+(missing.length?' · '+missing.map(w=>(w.token||w.number)+' — '+w.error).join(', '):'')
 $('summary').classList.toggle('error',!!missing.length)
 $('mathKey').replaceChildren()
 for(const [symbol,{words:phrase}] of Object.entries(operators)){
   const card=el('div')
   card.innerHTML=`<svg viewBox="-26 -26 52 52" aria-hidden="true">${operatorArt(symbol,style)}</svg>`
   card.append(el('b',symbol+'  '+phrase))
   $('mathKey').append(card)
 }
 $('marks').replaceChildren()
 for(const [symbol,[name]] of Object.entries(marks)){
   const card=el('div')
   card.innerHTML=`<svg viewBox="-27 -29 54 58" aria-hidden="true">${markArt(symbol,style)}</svg>`
   card.append(el('b',symbol+'  '+name))
   $('marks').append(card)
 }
 $('results').replaceChildren()
 for(const mode of ($('compare').checked?modes:[style])){
   const row=el('div')
   const head=el('div')
   const save=el('button','Save SVG')
   const art=inscription(items,mode)
   save.disabled=!!missing.length||!items.some(t=>t.punct!=="\n")
   save.onclick=()=>{
     const link=el('a')
     link.download=mode+'.svg'
     link.href=URL.createObjectURL(new Blob([art],{type:'image/svg+xml'}))
     link.click()
     setTimeout(()=>URL.revokeObjectURL(link.href),2000)
   }
   head.className='rowhead'
   head.append(el('small',mode),save)
   const strip=el('div')
   strip.className='strip'
   if(items.length)strip.innerHTML=art
   row.append(head,strip)
   $('results').append(row)
 }
 $('readings').replaceChildren()
 words.forEach((w,i)=>{
   const box=el('div')
   box.className='reading'
   const title=(i+1)+' · '+w.token
   box.append(el('b',title),el('div',w.error||'/'+reading(w.parts)+'/'))
   const change=value=>{
     if(value)selections.set(w.id,value)
     else selections.delete(w.id)
     displaySentence()
   }
   if(w.options.length>1){
     const select=el('select')
     select.setAttribute('aria-label',title+' pronunciation')
     for(const raw of w.options){
       let name=raw
       try{name='/'+reading(splitPhones(raw))+'/  '+raw}catch{}
       select.add(new Option(name,raw))
     }
     select.value=w.raw
     select.onchange=()=>change(select.value)
     box.append(select)
   }
   const form=el('form')
   const input=el('input')
   input.value=w.raw
   input.placeholder='e.g. K AE1 T'
   input.setAttribute('aria-label',title+' CMUdict phones')
   const apply=el('button','Apply')
   form.append(input,apply)
   form.onsubmit=e=>{e.preventDefault();change(input.value.trim().toUpperCase())}
   box.append(form)
   $('readings').append(box)
 })
 if(missing.some(w=>w.token))$('pronunciations').open=true
}
$('sentence').oninput=()=>{
 const ids=new Set(sentenceItems().map(w=>w.id))
 for(const id of selections.keys())if(!ids.has(id))selections.delete(id)
 displaySentence()
}
$('compare').onchange=displaySentence
displaySentence()
