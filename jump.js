(()=>{
 const links=[...document.querySelectorAll('.jump-links a,.tools a[href^="#"]')]
 const targets=links.map(a=>document.querySelector(a.hash))
 let active=-1
 function sync(){
   let i=targets.findLastIndex(t=>t.getBoundingClientRect().top<112)
   if(scrollY+innerHeight>=document.documentElement.scrollHeight-2&&location.hash){
     const end=links.findIndex(a=>a.hash===location.hash)
     i=end>=0?end:i
   }
   if(active===i)return
   active=i
   links.forEach((a,k)=>{
     if(i!==k)a.removeAttribute('aria-current')
     else{
       a.setAttribute('aria-current','location')
       const wrap=a.parentElement
       if(wrap.scrollWidth>wrap.clientWidth)wrap.scrollLeft+=a.getBoundingClientRect().left-wrap.getBoundingClientRect().left-26
     }
   })
 }
 addEventListener('scroll',sync,{passive:true})
 addEventListener('hashchange',sync)
 addEventListener('resize',sync)
 addEventListener('pageshow',sync)
 sync()
 const bar=document.querySelector('.jump[data-game]')
 if(!bar)return
 const {game,submit,feedback,success}=bar.dataset
 const key='archive:'+game
 const own=['ferry','glasshouse','beacon'].includes(game)
 const fields=[...document.querySelectorAll('main input,main select')]
 if(game==='ferry'){
   const slots=fields.slice()
   fields.forEach((field,i)=>{slots[field.dataset.slot??i]=field})
   fields.splice(0,fields.length,...slots)
 }
 const status=bar.querySelector('.site-state')
 let state={}
 function reflect(){status.textContent=state.done?'Solved':state.time?'Progress saved':''}
 function save(){
   state.time=Date.now()
   if(own)state.values=fields.map(f=>f.value)
   try{localStorage.setItem(key,JSON.stringify(state));reflect()}
   catch{status.textContent='Not saved'}
 }
 try{
   state=JSON.parse(localStorage.getItem(key))||{}
   if(own&&state.values?.length===fields.length){
     fields.forEach((f,i)=>f.value=state.values[i])
     if(game==='glasshouse')fields[0].dispatchEvent(new Event('input',{bubbles:true}))
   }
   reflect()
 }catch{}
 document.addEventListener('input',save)
 document.getElementById(submit).addEventListener('click',()=>{
   if(document.getElementById(feedback).textContent.startsWith(success)){
      state.done=true
      save()
   }
 })
 if(game==='mason')document.querySelector('.wall').addEventListener('click',save)
 const reset=document.getElementById('reset')
 if(reset)reset.addEventListener('click',()=>{
   if(fields.every(e=>!e.value)&&!document.querySelector('.slot svg')){
     state={}
     try{localStorage.removeItem(key)}catch{}
     reflect()
   }
 })
})()
