import React,{useEffect,useLayoutEffect,useReducer,useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {Art,Icon} from './Art'
import {blank,sample,ink,point,zoom,frame,history} from './model'
import './style.css'
import Boards from './Boards'
import pencil from './pencil.svg'
import {Live,LiveHeader,Cursors} from './Live'
import {patch} from './changes'

const tools={Select:'V',Pan:'H',Pen:'P',Rectangle:'R',Ellipse:'O',Arrow:'A',Text:'T',Eraser:'E'}
const colors=[ink,'#fa673e','#d63869','#7052bf','#356be1','#13866a']
const key='designingspace.v1'
function load(){
  try{return JSON.parse(localStorage.getItem(key))??sample}
  catch{return sample}
}
function Button({name,title=name,active,children,...props}){
  return <button title={title} aria-label={title} className={active?'active':''} {...props}><Icon name={name}/>{children}</button>
}
function App(){
  const [session,setSession]=useState(()=>({initial:load(),index:0}))
  const room=new URLSearchParams(location.search).get('board')
  if(room&&/^[a-f0-9]{32}$/.test(room))return <Live room={room} Editor={Editor}/>
  return <Editor key={session.index} initial={session.initial}
    open={initial=>setSession({initial,index:session.index+1})}/>
}
function Editor({initial,open,live}){
  const [source,setSource]=useState(initial.source)
  const [local,dispatch]=useReducer(history,{past:[],now:{name:initial.name,items:initial.items},future:[]})
  const {past,now,future}=live||local
  const commit=live?.commit||dispatch
  const [tool,setTool]=useState('Select')
  const [style,setStyle]=useState({color:ink,width:3})
  const [view,setView]=useState({x:0,y:0,z:1})
  const [selected,select]=useState(null)
  const [box,setBox]=useState(null)
  const [draft,preview]=useState(null)
  const [saved,setSaved]=useState(false)
  const [edit,setEdit]=useState(null)
  const art=useRef(),drag=useRef(),space=useRef(false)
  const target=now.items.find(s=>s.id===selected)
  const items=draft?now.items.filter(s=>s.id!==draft.id).concat(draft):now.items
  const fit=()=>setView(frame(art.current.getBBox(),innerWidth,innerHeight))
  const changeZoom=(factor,x=innerWidth/2,y=innerHeight/2)=>setView(v=>zoom(v,x,y,v.z*factor))
  function choose(t){
    select(null)
    setTool(t)
  }
  function saveItem(item,original){
    if(live){
      const before=original||now.items.find(s=>s.id===item.id)
      return commit(before?patch(before,item):{kind:'add',id:item.id,item})
    }
    const exists=now.items.some(s=>s.id===item.id)
    commit({...now,items:exists?now.items.map(s=>s.id===item.id?item:s):[...now.items,item]})
  }
  function remove(id){
    commit(live?{kind:'remove',id}:{...now,items:now.items.filter(s=>s.id!==id)})
    select(null)
  }
  function update(patch){
    setStyle({...style,...patch})
    if(target)saveItem({...target,...patch})
  }
  function travel(action){
    if(drag.current)return
    select(null)
    commit(action)
  }
  useLayoutEffect(()=>{
    fit()
    window.addEventListener('resize',fit)
    return ()=>window.removeEventListener('resize',fit)
  },[])
  useLayoutEffect(()=>{
    setBox(selected?art.current.querySelector('[data-id="'+selected+'"]')?.getBBox():null)
  },[selected,now,draft])
  useEffect(()=>{
    if(live)return
    try{localStorage.setItem(key,JSON.stringify({...now,source}));setSaved(true)}
    catch{setSaved(false)}
  },[now,source])
  useEffect(()=>{
    if(live){
      drag.current=null
      preview(null)
      select(null)
      setEdit(null)
      fit()
    }
  },[live?.id])
  useEffect(()=>{
    function down(e){
      if(e.target.tagName==='INPUT'||drag.current)return
      const k=e.key.toUpperCase()
      if(e.ctrlKey||e.metaKey){
        if(k==='Z'||k==='Y'){
          e.preventDefault()
          travel(k==='Y'||e.shiftKey?'redo':'undo')
        }
        return
      }
      if(k===' ')space.current=true
      if(k==='ESCAPE')choose('Select')
      if(target&&['BACKSPACE','DELETE'].includes(k))remove(selected)
      for(const t in tools)if(tools[t]===k)choose(t)
    }
    const up=e=>{if(e.key===' '||e.type==='blur')space.current=false}
    window.addEventListener('keydown',down)
    window.addEventListener('keyup',up)
    window.addEventListener('blur',up)
    return ()=>{
      window.removeEventListener('keydown',down)
      window.removeEventListener('keyup',up)
      window.removeEventListener('blur',up)
    }
  })
  function start(e){
    if(drag.current||e.button===2||edit)return
    const id=e.target.closest('[data-id]')?.dataset.id
    const hit=now.items.find(s=>s.id===id)
    const [x,y]=point(e.clientX,e.clientY,view)
    const mode=space.current||e.button===1?'Pan':tool
    select(null)
    if(mode==='Eraser')return hit&&remove(id)
    const item={...style,id:crypto.randomUUID(),kind:mode,x,y,dx:0,dy:0,d:'M0 0l.01 0'}
    if(mode==='Text')return setEdit({...item,text:'',size:24})
    if(mode==='Select'){
      if(!hit)return
      select(id)
    }
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current={x,y,mode,item:mode==='Select'?hit:item,pointer:e.pointerId,view}
  }
  function move(e){
    live?.cursor(...point(e.clientX,e.clientY,view))
    const g=drag.current
    if(!g||g.pointer!==e.pointerId)return
    const [x,y]=point(e.clientX,e.clientY,g.view)
    const dx=x-g.x,dy=y-g.y,s=g.item
    if(g.mode==='Pan'){
      setView({...g.view,x:g.view.x+dx*g.view.z,y:g.view.y+dy*g.view.z})
      return
    }
    if(!g.next&&Math.hypot(dx,dy)*view.z<2)return
    if(g.mode==='Select')g.next={...s,x:s.x+dx,y:s.y+dy}
    else if(g.mode==='Pen')g.next={...s,d:(g.next||s).d+' L'+dx.toFixed(1)+' '+dy.toFixed(1)}
    else g.next={...s,dx,dy}
    preview(g.next)
    live?.preview(g.next)
  }
  function finish(e){
    const g=drag.current
    if(!g||g.pointer!==e.pointerId)return
    if(e.type==='pointerup'){
      move(e)
      if(g.next)saveItem(g.next,g.mode==='Select'?g.item:null)
      else if(g.mode==='Pen')saveItem(g.item)
    }
    drag.current=null
    live?.preview(null)
    preview(null)
  }
  function download(){
    const b=art.current.getBBox()
    const xml=new XMLSerializer().serializeToString(art.current)
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${b.x-24} ${b.y-24} ${b.width+48} ${b.height+48}">${xml}</svg>`
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}))
    a.download=(now.name||'board')+'.svg'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),1000)
  }
  return <>
    <svg className="paper" aria-label="Whiteboard" style={{cursor:tool==='Pen'?`url("${pencil}") 2 26, crosshair`:tool==='Pan'?'grab':tool==='Select'?'default':'crosshair',backgroundPosition:view.x+'px '+view.y+'px',backgroundSize:24*view.z+'px '+24*view.z+'px'}}
      onDoubleClick={()=>{if(tool==='Select'&&target?.text)setEdit(target)}}
      onPointerDown={start} onPointerMove={move} onPointerUp={finish} onPointerCancel={finish}
      onWheel={e=>{if(!drag.current)changeZoom(Math.exp(-e.deltaY*.001),e.clientX,e.clientY)}}>
      <g transform={`translate(${view.x} ${view.y}) scale(${view.z})`}>
        <g ref={art} strokeLinecap="round" strokeLinejoin="round">
          {items.map(s=><g key={s.id} data-id={s.id} cursor={tool==='Select'?'move':undefined}><Art item={s}/></g>)}
        </g>
        {box&&<rect x={box.x-6} y={box.y-6} width={box.width+12} height={box.height+12} rx="5" fill="none" stroke="#7052bf" strokeDasharray="5 3" pointerEvents="none"/>}
        {live&&<Cursors peers={live.peers} scale={view.z}/>}
      </g>
    </svg>
    <header>
      <div className="brand"><b>✳</b><span>Designing<strong>SPACE</strong></span></div>
      <input aria-label="Board name" key={now.name} defaultValue={now.name} maxLength={50}
        onBlur={e=>{const name=e.target.value.trim()||blank.name;e.target.value=name;if(name!==now.name)commit(live?{kind:'rename',name}:{...now,name})}}
        onKeyDown={e=>{if(e.key==='Enter')e.target.blur()}}/>
      {live?<LiveHeader live={live}/>:<>
      <small role="status">{saved?'Saved locally':'Unsaved'}</small>
      <Boards board={now} source={source} onSave={setSource} onOpen={open}/>
      <Button name="New" title="Clear for a new board" onClick={()=>{
        if(confirm('Start a new draft? Save your current draft in Boards first to keep it.'))open(blank)
      }}><span>New</span></Button>
      </>}
      <Button name="Export" title="Export SVG" disabled={!now.items.length} onClick={download}><span>Export</span></Button>
    </header>
    <nav className="dock">{Object.entries(tools).map(([t,k])=>
      <Button key={t} name={t} title={t+' ('+k+')'} active={tool===t} onClick={()=>choose(t)}/>)}</nav>
    <section className="dock history">
      <Button name="Undo" disabled={!past.length} onClick={()=>travel('undo')}/>
      <Button name="Redo" disabled={!future.length} onClick={()=>travel('redo')}/>
    </section>
    <section className="dock palette">
      {colors.map(c=><button key={c} aria-label={'Ink '+c} aria-pressed={(target||style).color===c} onClick={()=>update({color:c})}><i style={{background:c}}/></button>)}
      <hr/>
      {[2,3,6].map(w=><button key={w} title={w+' px'} aria-label={w+' px'} aria-pressed={(target||style).width===w} onClick={()=>update({width:w})}><i style={{width:w+3,height:w+3,background:ink}}/></button>)}
      {target&&<Button name="Delete" onClick={()=>remove(selected)}/>}
    </section>
    <section className="dock zoom">
      <Button name="Minus" title="Zoom out" onClick={()=>changeZoom(.8)}/>
      <button title="Actual size" onClick={()=>changeZoom(1/view.z)}>{Math.round(view.z*100)}%</button>
      <Button name="New" title="Zoom in" onClick={()=>changeZoom(1.25)}/>
      <Button name="Fit" title="Fit board" onClick={fit}/>
    </section>
    {edit&&<form onSubmit={e=>{
      e.preventDefault()
      const text=e.target.elements.label.value.trim()
      if(text)saveItem({...edit,text},edit.text?edit:null)
      setEdit(null);choose('Select')
    }}>
      <input name="label" autoFocus aria-label="Label" placeholder="Enter text" defaultValue={edit.text} maxLength={100} onKeyDown={e=>{if(e.key==='Escape')setEdit(null)}}/>
      <button>Apply</button><button type="button" onClick={()=>setEdit(null)}>Cancel</button>
    </form>}
  </>
}
createRoot(document.getElementById('root')).render(<App/>)
