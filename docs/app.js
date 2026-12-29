const $=id=>document.getElementById(id)
const repo='wjhMAX/cinema-alert'
const endpoint='https://script.google.com/macros/s/AKfycbyvMCGj3TWubF7BxUXNaCAc9_h67NUH-kwVvAoSSVqdo1myFfkYSJ7VtcGBJP5yJWdlqg/exec'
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

const paths={
  filter:'M3 5h18l-7 8v6l-4 2v-8z',
  pin:'M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 1 1 14 0M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  refresh:'M20 10a8 8 0 1 0-1 7M20 4v6h-6',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
  plus:'M12 4v16M4 12h16',x:'M5 5l14 14M5 19L19 5',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l4 2',
  prev:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',
  edit:'M4 20l1-5L17 3l4 4L9 19zM14 6l4 4',
  trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  bell:'M5 16h14l-2-4V9a5 5 0 0 0-10 0v3zM10 20h4'
}
function icon(key){
  const ns='http://www.w3.org/2000/svg', svg=document.createElementNS(ns,'svg')
  svg.setAttribute('viewBox','0 0 24 24')
  svg.setAttribute('aria-hidden','true')
  const path=document.createElementNS(ns,'path')
  path.setAttribute('d',paths[key])
  svg.append(path)
  return svg
}
document.querySelectorAll('[data-icon]').forEach(n=>n.prepend(icon(n.dataset.icon)))
function control(key,text,fn){
  const b=button('',fn,'icon')
  b.setAttribute('aria-label',text)
  b.title=text
  b.append(icon(key))
  return b
}
const normalize=s=>s.normalize('NFKC').toUpperCase().replace(/\s/g,'')
const today=()=>new Date(Date.now()+28800000).toISOString().slice(0,10)
const filmOf=name=>films.find(f=>normalize(f.name)===normalize(name))||{name}
const release=f=>f.date?f.date.replaceAll('-','.')+' 上映':'待定档'
function poster(f,lazy=false){
  const tile=el('span','','poster')
  tile.append(el('span',Array.from(f.name||'映')[0],'fallback'))
  if(f.poster){
    const img=new Image()
    img.alt=''
    img.referrerPolicy='no-referrer'
    if(lazy)img.loading='lazy'
    img.onerror=()=>img.remove()
    img.src=f.poster
    tile.append(img)
  }
  return tile
}
function preview(f){
  const b=button('',()=>{
    $('large').replaceChildren(poster(f))
    $('zoom').showModal()
  },'enlarge')
  b.setAttribute('aria-label','放大海报 '+f.name)
  b.append(poster(f))
  return b
}
let page=0,category='soon',limit=18
function render(){
  const list=$('list'),pages=$('pages')
  page=Math.max(0,page)
  list.replaceChildren()
  pages.replaceChildren()
  $('count').textContent=rules.length
  if(!rules.length){
    list.append(button('＋  添加第一条监控',()=>openForm(),'empty'))
    return
  }
  page=Math.min(page,rules.length-1)
  const move=step=>{page=(page+step+rules.length)%rules.length;render()}
  if(rules.length>1)pages.append(control('prev','上一条',()=>move(-1)),el('span',(page+1)+' / '+rules.length),control('next','下一条',()=>move(1)))
  const r=rules[page],f=filmOf(r.movie),card=el('article','')
  const detail=el('div','','detail'),actions=el('div','','actions flex')
  if(f.poster){
    const img=new Image()
    img.className='backdrop'
    img.alt=''
    img.referrerPolicy='no-referrer'
    img.onerror=()=>img.remove()
    img.src=f.poster
    card.append(img)
  }
  const name=cinemas[r.cinema]?.[0]||'影院 '+r.cinema
  const cinema=el('p',/cinity/i.test(r.hall||'')?name.replace(/[（(]CINITY\s*LED[）)]$/i,''):name)
  cinema.title=name
  cinema.prepend(icon('pin'))
  const date=el('span',release(f),'date')
  const days=(Date.parse(f.date)-Date.parse(today()))/86400000
  if(days>0)date.append(el('b','距上映 '+days+' 天'))
  const info=el('div','','info')
  info.append(el('h2',r.movie),date,cinema,el('strong',r.hall||'全部影厅'))
  info.append(el('strong',r.date?'观影 '+r.date.replaceAll('-','.'):'不限日期'))
  const edit=button('修改',()=>openForm(r))
  edit.prepend(icon('edit'))
  actions.append(edit,control('trash','删除',()=>{
    if(confirm('删除《'+r.movie+'》的监控？'))submit('delete',{id:r.id})
  }))
  detail.append(preview(f),info,actions)
  card.append(detail)
  list.append(card)
}
async function read(url){
  const controller=new AbortController()
  const timeout=setTimeout(()=>controller.abort(),9000)
  try{
    const res=await fetch(url,{cache:'no-store',signal:controller.signal})
    if(!res.ok)throw Error(res.status)
    return await res.text()
  }finally{clearTimeout(timeout)}
}
async function cloud(task){
  const options={cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(35000)}
  if(task)Object.assign(options,{method:'POST',body:JSON.stringify(task)})
  const res=await fetch(endpoint,options)
  const data=await res.json()
  if(data.error)return data
  if(!res.ok||!Array.isArray(data.rules)||!Number.isInteger(data.revision))throw Error()
  return data
}
async function load(){
  if(saving)return
  $('list').inert=true
  $('reload').disabled=$('add').disabled=true

  $('hint').textContent='正在读取规则…'
  try{
    const stamp='?v='+Date.now()
    const [data,movies,state]=await Promise.all([
      read(raw+'docs/catalog.json'+stamp).catch(()=>read('catalog.json')),
      read(raw+'docs/movies.json'+stamp).catch(()=>read('movies.json')).catch(()=>'[]'),
      cloud()])
    cinemas=JSON.parse(data).cinemas
    films=JSON.parse(movies)
    rules=state.rules
    revision=state.revision
    $('list').inert=false
    $('hint').textContent=''
    $('add').disabled=false
    $('filter').disabled=false
    render()
    gallery()
  }catch(e){$('hint').textContent='加载失败，请检查 Google 脚本和片单网络后刷新。'}
  finally{$('reload').disabled=false}
}

const prefKey='cinema-alert.upcoming.v1'
const prefVersion=3
const thresholds=new Map([[0,'不限'],[1000,'1000+'],[5000,'5000+'],[10000,'1万+'],[20000,'2万+'],[50000,'5万+'],[100000,'10万+']])
const defaultPrefs=()=>({min:20000,dated:true,hidden:[]})
let prefs=defaultPrefs(),draft
try{
  const p=JSON.parse(localStorage.getItem(prefKey))
  if(p && thresholds.has(p.min) && typeof p.dated==='boolean' && Array.isArray(p.hidden)){
    prefs=p
    // Upgrade previously saved 1万 and legacy defaults once, preserving other filters.
    if((p.version??0)<prefVersion){
      if(p.min===10000||(!p.version&&p.min===5000))prefs.min=defaultPrefs().min
      persistPrefs(prefs)
    }
  }
}catch{}
function persistPrefs(value){
  try{localStorage.setItem(prefKey,JSON.stringify({...value,version:prefVersion}))}catch{}
}
function savePrefs(next){
  prefs=next
  persistPrefs(prefs)
  limit=18
  gallery()
}
function monitored(f){
  return rules.some(r=>normalize(r.movie)===normalize(f.name))
}
function upcoming(f,d=today()){
  return f.date?f.date>d:!f.released
}
function includeFilm(f,p){
  return monitored(f)||(!p.hidden.includes(f.id)&&(!p.dated||f.date)&&(!p.min||f.wish>=p.min))
}
function wishText(n){
  if(!Number.isInteger(n))return '想看人数未知'
  return (n>=10000?Math.floor(n/1000)/10+'万':n.toLocaleString('zh-CN'))+'人想看'
}
function updateFilter(){
  $('thresholds').replaceChildren()
  for(const [value,label] of thresholds){
    const b=button(label,()=>{draft.min=value;updateFilter()})
    b.setAttribute('aria-pressed',String(value===draft.min))
    $('thresholds').append(b)
  }
  $('dated').checked=draft.dated
  const hidden=films.filter(f=>draft.hidden.includes(f.id))
  $('hiddenList').hidden=!hidden.length
  $('hiddenTitle').textContent='已隐藏 '+hidden.length+' 部'
  $('hiddenItems').replaceChildren()
  for(const f of hidden){
    const row=el('div','','flex')
    row.append(el('span',f.name),button('恢复',()=>{
      draft.hidden=draft.hidden.filter(id=>id!==f.id)
      updateFilter()
    }))
    $('hiddenItems').append(row)
  }
  $('apply').textContent='查看 '+groups('',draft).soon.length+' 部'
}
$('filter').onclick=()=>{
  draft={...prefs,hidden:[...prefs.hidden]}
  $('hiddenList').open=false
  updateFilter()
  $('filters').showModal()
}
$('dated').onchange=()=>{draft.dated=$('dated').checked;updateFilter()}
$('reset').onclick=()=>{draft=defaultPrefs();updateFilter()}
$('cancelFilter').onclick=()=>$('filters').close()
$('apply').onclick=()=>{
  $('filters').close()
  savePrefs(draft)
}
function groups(query,p=prefs){
  const d=today(),sets={now:[],soon:[]}
  for(const f of films){
    if(!upcoming(f,d))sets.now.push({...f,rank:sets.now.length+1})
    else if(query||includeFilm(f,p))sets.soon.push(f)
  }
  sets.soon.sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999'))
  for(const k in sets)sets[k]=sets[k].filter(f=>normalize(f.name).includes(normalize(query)))
  return sets
}
function gallery(auto=false){
  const q=$('search').value.trim(),sets=groups(q)
  if(auto&&q&&!sets[category].length)category=sets.now.length?'now':'soon'
  $('filter').hidden=category!=='soon'||!!q
  $('filterLabel').textContent=prefs.min?'想看 '+thresholds.get(prefs.min):'筛选'
  for(const k of ['now','soon']){
    $(k).setAttribute('aria-pressed',String(category===k))
    $(k).replaceChildren(document.createTextNode(k==='soon'?'即将上映':'正在上映'),el('small',sets[k].length))
  }
  const grid=$('films')
  grid.replaceChildren()
  const items=sets[category]
  for(const f of items.slice(0,limit)){
    const tile=button('',()=>openForm(null,f),'tile')
    const image=poster(f,true)
    if(f.rank)image.append(el('b',String(f.rank).padStart(2,'0'),'rank'))
    const selected=monitored(f)
    const badge=el('span','',selected?'badge saved':'badge')
    badge.append(icon(selected?'bell':'plus'))
    image.append(badge)
    tile.append(image,el('strong',f.name))
    if(!f.rank)tile.append(el('span',wishText(f.wish),'wish'))
    tile.append(el('small',release(f)))
    tile.title=f.name+' · 添加监控'
    grid.append(tile)
  }
  $('more').hidden=items.length<=limit
  if(!items.length){
    if(!q&&category==='soon'&&films.length)grid.append(button('没有符合条件的影片，调整筛选',()=>$('filter').click(),'empty'))
    else grid.append(button(q?'手动添加「'+q+'」':'手动添加电影',()=>openForm(null,{name:q}),'empty'))
  }
}
for(const k of ['now','soon'])$(k).onclick=()=>{category=k;limit=18;gallery()}
$('search').oninput=()=>{limit=18;gallery(true)}
$('more').onclick=()=>{limit+=18;gallery()}
function suggest(target,items,fn){
  const box=$(target)
  box.replaceChildren()
  for(const [key,name,addr] of items){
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

let customDate=false
function dateTip(){
  const day=filmOf($('movie').value.trim()).date
  $('dateTip').textContent=$('showDate').value?'仅提醒所选日期的场次':!day?'未查到上映日，请选择观影日期':day<today()?'上映日已过，请选择观影日期':'留空默认上映日 '+day
}
$('showDate').oninput=()=>{
  customDate=!!$('showDate').value
  dateTip()
}
function showPreview(f){
  if(!customDate)$('showDate').value=f.date>=today()?f.date:''
  dateTip()
  const note=el('small',release(f))
  if(Number.isInteger(f.wish))note.append(el('span',wishText(f.wish),'wish'))
  $('preview').replaceChildren(preview(f),el('strong',f.name),note)
  const hide=$('hideFilm')
  hide.hidden=!!editing||!f.id||!upcoming(f)||monitored(f)
  const hidden=prefs.hidden.includes(f.id)
  hide.textContent=hidden?'恢复这部电影':'隐藏这部电影'
  hide.onclick=()=>{
    $('box').close()
    savePrefs({...prefs,hidden:hidden?prefs.hidden.filter(id=>id!==f.id):[...prefs.hidden,f.id]})
  }
}
function openForm(r,f){
  if(saving||$('reload').disabled)return
  customDate=!!r?.date
  $('showDate').min=today()
  $('showDate').value=r?.date||''
  editing=r
  $('title').textContent=r?'修改监控':'添加监控'
  $('choices').replaceChildren()
  $('options').replaceChildren()
  $('movie').value=r?.movie??f?.name??$('search').value.trim()
  selectCinema(String(r?.cinema||rules[0]?.cinema||40320),r?.hall)
  showPreview(filmOf($('movie').value))
  $('box').showModal()
  $('close').focus()
  $('box').scrollTop=0
  if(!$('movie').value)showOptions('')
}
function showOptions(q){
  $('choices').replaceChildren()
  const sets=groups(q)
  const options=$('options')
  options.replaceChildren()
  for(const [key,label] of [['soon','即将上映'],['now','正在上映']]){
    if(!sets[key].length)continue
    options.append(el('small',label))
    for(const f of sets[key]){
      const b=button(f.name,()=>{
        $('movie').value=f.name
        showPreview(f)
        options.replaceChildren()
      })
      b.prepend(poster(f,true))
      b.append(el('small',f.date||'待定'))
      options.append(b)
    }
  }
}
$('movie').onfocus=()=>{$('movie').select();showOptions('')}
$('movie').oninput=()=>{const q=$('movie').value.trim();showOptions(q);showPreview(filmOf(q))}
$('cin').onfocus=()=>{$('options').replaceChildren();$('cin').select();showCities('')}
function showCities(query){
  const q=normalize(query)
  let options=Object.entries(cinemas).filter(([id,[n,a]])=>normalize(id+n+a).includes(q)).map(([id,[n,a]])=>[id,n,a])
  if(/^[1-9]\d{0,7}$/.test(q)&&!cinemas[q])options.unshift([q,'使用猫眼编号 '+q])
  suggest('choices',options,key=>{
    selectCinema(key)
  })
}
$('cin').oninput=()=>{cid=null;$('addr').textContent='请从列表选择影院';showCities($('cin').value)}

$('form').addEventListener('focusin',e=>{
  if(['hall','other','showDate'].includes(e.target.id)){
    $('choices').replaceChildren()
    $('options').replaceChildren()
  }
})
$('dismiss').onclick=()=>$('zoom').close()
$('zoom').onclick=()=>$('zoom').close()
$('form').onsubmit=e=>{
  e.preventDefault()
  if(!cid)return alert('请从列表选择影院')
  const movie=$('movie').value.trim()
  const hall=($('other').hidden?$('hall'):$('other')).value.trim()
  if(!movie||(!$('other').hidden&&!hall)||/[\x00-\x1f@<>]/.test(movie+hall))return alert('请检查电影和影厅名称')
  const date=$('showDate').value||filmOf(movie).date
  if(!date||date<today()){
    $('showDate').focus()
    return alert(date?'上映日已过，请选择今天或以后的观影日期':'未查到上映日，请选择观影日期')
  }
  submit(editing?'edit':'add',{id:editing?.id||crypto.randomUUID(),cinema:Number(cid),movie,hall,date})
}
let saving=false
async function submit(action,fields){
  if(saving||$('reload').disabled)return
  saving=true
  $('close').disabled=$('form').inert=$('list').inert=$('reload').disabled=$('add').disabled=true
  $('save').textContent=$('hint').textContent='正在保存…'
  try{
    const state=await cloud({action,revision,...fields})
    if(state.error){
      $('hint').textContent=''
      alert(state.error)
      return
    }
    rules=state.rules
    revision=state.revision
    if(action!=='delete')page=rules.findIndex(r=>r.id===fields.id)
    $('box').close()
    render()
    gallery()
    $('hint').textContent=action==='delete'?'已删除':'已保存'
  }catch{
    $('hint').textContent='未能确认保存结果，请刷新核对。'
    alert($('hint').textContent)
  }finally{
    $('save').textContent='保存'
    $('close').disabled=$('form').inert=$('list').inert=$('reload').disabled=$('add').disabled=saving=false
  }
}
$('box').oncancel=e=>{if(saving)e.preventDefault()}
$('close').onclick=()=>$('box').close()
$('add').onclick=()=>openForm()
$('reload').onclick=load
window.onpageshow=e=>{if(e.persisted){$('box').close();load()}}
load()
