const $=id=>document.getElementById(id)
const repo='wjhMAX/cinema-alert', site='https://github.com/'+repo
const raw='https://raw.githubusercontent.com/'+repo+'/main/'
let rules,revision,cinemas,films,editing,cid
function el(tag,text,cls){
  const n=document.createElement(tag)
  n.textContent=text
  if(cls)n.className=cls
  return n
}
function button(label,fn,cls){
  const b=el('button',label,cls)
  b.type='button'
  b.onclick=fn
  return b
}
function render(){
  $('list').replaceChildren()
  $('count').textContent=rules.length+' 条规则'
  if(!rules.length)$('list').append(el('article','还没有监控，添加一部想看的电影吧。'))
  for(const r of rules){
    const card=el('article',''), actions=el('div','','line'), row=el('div','','line')
    row.append(el('h3','《'+r.movie+'》'),el('span','仅提醒一次','sub'))
    const link=el('a','影院排片 ↗')
    link.href='https://www.maoyan.com/cinema/'+r.cinema
    const buttons=el('div','','line')
    buttons.append(button('修改',()=>openForm(r)),button('删除',()=>{
      if(confirm('删除《'+r.movie+'》的这条监控？在 GitHub 提交后生效。'))submit('delete',{id:r.id})
    },'warn'))
    actions.append(link,buttons)
    card.append(row,el('p',cinemas[r.cinema]?.[0]||'影院 '+r.cinema),el('b',r.hall||'全部影厅'),actions)
    $('list').append(card)
  }
}
async function read(url){
  const res=await fetch(url,{cache:'no-store'})
  if(!res.ok)throw Error(res.status)
  return res.text()
}
async function load(){
  $('reload').disabled=$('add').disabled=true
  $('list').replaceChildren()
  $('hint').textContent='正在读取规则…'
  try{
    const stamp='?v='+Date.now()
    const [data,movies,txt]=await Promise.all([
      read(raw+'docs/catalog.json'+stamp).catch(()=>read('catalog.json')),
      read(raw+'docs/movies.json'+stamp).catch(()=>read('movies.json')).catch(()=>'[]'),
      read(raw+'rules.json'+stamp).catch(async()=>{
        const obj=JSON.parse(await read('https://api.github.com/repos/'+repo+'/contents/rules.json'))
        return new TextDecoder().decode(Uint8Array.from(atob(obj.content),x=>x.charCodeAt(0)))
      })])
    cinemas=JSON.parse(data).cinemas
    films=JSON.parse(movies)
    rules=JSON.parse(txt)
    const enc=new TextEncoder(),bytes=enc.encode(txt)
    const hash=await crypto.subtle.digest('SHA-1',enc.encode('blob '+bytes.length+'\0'+txt))
    revision=Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('')
    $('hint').textContent=''
    $('add').disabled=false
    render()
  }catch(e){$('hint').textContent='未能读取 GitHub 数据，请检查网络后刷新。'}
  finally{$('reload').disabled=false}
}
const normalize=s=>s.toUpperCase().replace(/\s/g,'')
function suggest(target,items,fn){
  const box=$(target)
  box.replaceChildren()
  for(const [key,name,addr] of items.slice(0,60)){
    const b=button(name,()=>{fn(key);box.replaceChildren()})
    if(addr)b.append(el('small',addr))
    box.append(b)
  }
}
function selectCinema(key,selected=''){
  cid=key
  const [name,addr,halls]=cinemas[key]||['猫眼影院 '+key,'请核对影院编号',[]]
  $('cin').value=name
  $('addr').textContent=addr
  const h=$('hall')
  h.replaceChildren(new Option('全部影厅',''))
  for(const label of new Set([...halls,selected].filter(Boolean)))h.add(new Option(label,label))
  h.add(new Option('自填影厅关键词…','*'))
  h.value=selected
  $('other').value=''
  h.onchange()
}
$('hall').onchange=()=>{
  const custom=$('hall').value==='*'
  $('other').hidden=!custom
  $('other').required=custom
}
function openForm(r){
  editing=r
  $('title').textContent=r?'修改监控':'添加监控'
  $('choices').replaceChildren()
  $('films').replaceChildren()
  $('movie').value=r?.movie||''
  category='soon'
  query=''
  showFilms()
  $('picker').hidden=!!r
  selectCinema(String(r?.cinema||rules[0]?.cinema||40320),r?.hall)
  $('box').showModal()
  $('close').focus()
}
$('cin').onfocus=()=>{$('cin').select();showCities('')}
function showCities(query){
  const q=normalize(query)
  let options=Object.entries(cinemas).filter(([id,[n,a]])=>normalize(id+n+a).includes(q)).map(([id,[n,a]])=>[id,n,a])
  if(/^[1-9]\d{0,7}$/.test(q)&&!cinemas[q])options.unshift([q,'使用猫眼编号 '+q])
  suggest('choices',options,key=>{
    selectCinema(key)
    if(!$('movie').value)showFilms()
  })
}
$('cin').oninput=()=>{cid=null;$('addr').textContent='请从列表选择影院';showCities($('cin').value)}
let category='soon',query=''
function showFilms(auto=false){
  $('picker').hidden=false
  const today=new Date(Date.now()+8*3600000).toISOString().slice(0,10)
  const sets={soon:[],now:[]}
  for(const f of films){
    const out=f.date?f.date<=today:f.released
    sets[out?'now':'soon'].push(f)
  }
  sets.soon.sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999'))
  sets.now=sets.now.map((f,i)=>({...f,rank:i+1}))
  for(const k of ['now','soon'])sets[k]=sets[k].filter(f=>normalize(f.name).includes(query))
  if(auto&&!sets[category].length&&query)category=sets.soon.length?'soon':sets.now.length?'now':category
  for(const k of ['now','soon']){
    $(k).setAttribute('aria-pressed',String(category===k))
    $(k).textContent=(k==='now'?'正在上映':'即将上映')+' '+sets[k].length
  }
  const soon=category==='soon'
  $('sort').textContent=soon?'按上映日期从近到远 · 未定档排在最后':'按猫眼热映榜顺序 · 热门优先'
  const box=$('films')
  box.replaceChildren()
  box.scrollTop=0
  sets[category].forEach(f=>{
    const row=button('',()=>{
      $('movie').value=f.name
      $('picker').hidden=true
      $('movie').blur()
    })
    const fallback=el('span',f.name[0],'poster')
    if(f.poster){
      const img=document.createElement('img')
      img.alt=''
      img.loading='lazy'
      img.referrerPolicy='no-referrer'
      img.onerror=()=>img.replaceWith(fallback)
      img.src=f.poster
      row.append(img)
    }else row.append(fallback)
    const info=el('span',f.name)
    const days=(Date.parse(f.date)-Date.parse(today))/86400000
    info.append(el('small',f.date?f.date.replaceAll('-','.')+' 上映':'上映日期待定'))
    row.append(info,el('em',soon?(f.date?(days===1?'明天':days+' 天后'):'待定'):'No. '+f.rank))
    box.append(row)
  })
  if(!box.children.length)box.append(el('p','没有匹配的影片，可直接输入完整片名。'))
}
for(const k of ['now','soon'])$(k).onclick=()=>{category=k;showFilms()}
$('movie').oninput=$('movie').onfocus=e=>{
  $('choices').replaceChildren()
  query=e.type==='focus'?'':normalize(e.target.value)
  if(e.type==='focus')e.target.select()
  showFilms(true)
}
$('form').addEventListener('focusin',e=>{
  if(['hall','other'].includes(e.target.id)){
    $('choices').replaceChildren()
    $('picker').hidden=true
  }
})
$('cin').addEventListener('focus',()=>$('picker').hidden=true)
$('form').onsubmit=e=>{
  e.preventDefault()
  if(!cid)return alert('请从列表选择影院')
  const movie=$('movie').value.trim()
  const hall=($('other').hidden?$('hall'):$('other')).value.trim()
  if(!movie||(!$('other').hidden&&!hall)||/[\x00-\x1f@<>]/.test(movie+hall))return alert('请检查电影和影厅名称')
  submit(editing?'edit':'add',{id:editing?.id||crypto.randomUUID(),cinema:Number(cid),movie,hall})
}
function submit(action,fields){
  const task={action,revision,...fields}
  const name={add:'添加',edit:'修改',delete:'删除'}[action]
  const url=new URL(site+'/issues/new')
  url.searchParams.set('title','[影院管理] '+name+'监控')
  url.searchParams.set('body','请确认'+name+'这条公开监控。提交后会自动处理，无需修改下方内容。\n\n~~~json\n'+JSON.stringify(task)+'\n~~~')
  location.assign(url.href)
}
$('close').onclick=()=>$('box').close()
$('add').onclick=()=>openForm()
$('reload').onclick=load
window.onpageshow=e=>{if(e.persisted){$('box').close();load()}}
load()
