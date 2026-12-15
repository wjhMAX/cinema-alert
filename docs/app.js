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
    const [data,txt]=await Promise.all([
      read(raw+'docs/catalog.json'+stamp).catch(()=>read('catalog.json')),
      read(raw+'rules.json'+stamp).catch(async()=>{
        const obj=JSON.parse(await read('https://api.github.com/repos/'+repo+'/contents/rules.json'))
        return new TextDecoder().decode(Uint8Array.from(atob(obj.content),x=>x.charCodeAt(0)))
      })])
    ;({cinemas,films}=JSON.parse(data))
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
  selectCinema(String(r?.cinema||rules[0]?.cinema||40320),r?.hall)
  $('box').showModal()
  $('close').focus()
}
$('cin').onfocus=()=>{$('cin').select();showCities('')}
function showCities(query){
  const q=normalize(query)
  let options=Object.entries(cinemas).filter(([id,[n,a]])=>normalize(id+n+a).includes(q)).map(([id,[n,a]])=>[id,n,a])
  if(/^[1-9]\d{0,7}$/.test(q)&&!cinemas[q])options.unshift([q,'使用猫眼编号 '+q])
  suggest('choices',options,selectCinema)
}
$('cin').oninput=()=>{cid=null;$('addr').textContent='请从列表选择影院';showCities($('cin').value)}
$('movie').oninput=$('movie').onfocus=e=>{
  $('choices').replaceChildren()
  const q=e.type==='focus'?'':normalize(e.target.value)
  if(e.type==='focus')e.target.select()
  suggest('films',films.filter(f=>normalize(f).includes(q)).map(f=>[f,f]),f=>$('movie').value=f)
}
$('form').addEventListener('focusin',e=>{
  if(!['movie','cin',''].includes(e.target.id)){
    $('choices').replaceChildren()
    $('films').replaceChildren()
  }
})
$('cin').addEventListener('focus',()=>$('films').replaceChildren())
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
