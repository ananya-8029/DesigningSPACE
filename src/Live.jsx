import React,{useEffect,useRef,useState} from 'react'
import {apply,inverse,overlaps} from './changes'
import {Art} from './Art'

const colors=['#aa3377','#15739c','#6d43bf','#087e62','#c14921']
const identity=id=>({name:'Guest '+id.slice(0,4),color:colors[parseInt(id,16)%colors.length]})

export function Cursors({peers,scale}){
  return <g pointerEvents="none">
    {Object.entries(peers).map(([id,{x,y,item}])=>{
      const {color,name}=identity(id)
      return <g key={id}>
        {item&&<g opacity=".55" strokeLinecap="round" strokeLinejoin="round"><Art item={item}/></g>}
        {x!=null&&<g transform={`translate(${x} ${y}) scale(${1/scale})`}>
        <path d="M0 0L6 21L10 11L21 8Z" fill={color} stroke="white"/>
        <rect x="12" y="15" width="87" height="22" rx="6" fill={color}/>
        <text x="20" y="30" fill="#fff" fontSize="12">{name}</text>
        </g>}
      </g>
    })}
  </g>
}

export function LiveHeader({live}){
  const [copied,setCopied]=useState(false)
  async function copy(){
    try{
      await navigator.clipboard.writeText(location.href)
      setCopied(true)
      setTimeout(()=>setCopied(false),1800)
    }catch{prompt('Copy this local board address',location.href)}
  }
  return <>
    <div className="presence" role="status" title={identity(live.id).name}>
      {live.status} · {live.count} online
    </div>
    <button onClick={copy}>{copied?'Copied':'Copy link'}</button>
    <a href="./">Exit</a>
  </>
}

export function Live({room,Editor}){
  const [live,setLive]=useState(null)
  const [peers,setPeers]=useState({})
  const [status,setStatus]=useState('Connecting…')
  const transport=useRef(null)
  useEffect(()=>{
    let disposed=false,retry,heartbeat,ws,attempt=0
    let lastCursor=0,lastPreview=0,id,count,confirmed,now,past=[],future=[],pending=[]
    function publish(){
      now=pending.reduce(apply,confirmed)
      setLive({now,past,future,id,count,pending:pending.length})
    }
    function send(change,action){
      if(!change||ws.readyState!==1||!id)return
      const undo=inverse(now,change)
      if(!undo)return
      if(action==='undo'){
        past=past.slice(0,-1)
        future=[undo,...future]
      }else{
        past=[...past.slice(-49),undo]
        future=action==='redo'?future.slice(1):[]
      }
      pending.push(change)
      ws.send(JSON.stringify({type:'edit',change}))
      publish()
    }
    transport.current={
      commit(action){
        if(action==='undo')send(past.at(-1),action)
        else if(action==='redo')send(future[0],action)
        else send(action)
      },
      cursor(x,y){
        if(!id||ws.readyState!==1||performance.now()-lastCursor<40||ws.bufferedAmount>64000)return
        lastCursor=performance.now()
        ws.send(JSON.stringify({type:'cursor',x,y}))
      },
      preview(item){
        if(!id||ws.readyState!==1)return
        if(item&&(performance.now()-lastPreview<65||ws.bufferedAmount>64000))return
        lastPreview=performance.now()
        const payload=JSON.stringify({type:'preview',item})
        if(payload.length<=32768)ws.send(payload)
      }
    }
    function connect(){
      ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/api/live/'+room)
      let lastSeen=Date.now()
      heartbeat=setInterval(()=>{
        if(Date.now()-lastSeen>35000)ws.close()
        else if(ws.readyState===1)ws.send('{"type":"ping"}')
      },15000)
      ws.onmessage=event=>{
        if(disposed)return
        const msg=JSON.parse(event.data)
        lastSeen=Date.now()
        if(msg.type==='missing'){
          setStatus('Board unavailable')
          setLive(null)
          disposed=true
          clearInterval(heartbeat)
          return
        }
        if(msg.type==='welcome'){
          id=msg.you
          count=1
          attempt=0
          confirmed={name:msg.name,items:msg.items}
          past=[]
          future=[]
          const interrupted=pending.length>0
          pending=[]
          setStatus(interrupted?'Reconnected · check last edit':'Live')
          publish()
        }else if(msg.type==='members'){
          count=msg.ids.length
          setPeers(old=>Object.fromEntries(Object.entries(old).filter(([k])=>msg.ids.includes(k))))
          publish()
        }else if(msg.type==='cursor'||msg.type==='preview'){
          const change=msg.type==='cursor'?{x:msg.x,y:msg.y}:{item:msg.item}
          setPeers(old=>({...old,[msg.id]:{...old[msg.id],...change}}))
        }else if(msg.type==='edit'){
          confirmed=apply(confirmed,msg.change)
          if(msg.from===id){
            pending.shift()
            setStatus('Live')
          }else{
            // A local undo must never revert a collaborator's edit to the same field.
            past=past.filter(op=>!overlaps(op,msg.change))
            future=future.filter(op=>!overlaps(op,msg.change))
          }
          publish()
        }else if(msg.type==='rejected'){
          pending.shift()
          past=[]
          future=[]
          setStatus('Edit rejected · check board')
          publish()
        }
      }
      ws.onclose=()=>{
        clearInterval(heartbeat)
        if(disposed)return
        id=null
        setPeers({})
        setStatus('Reconnecting…')
        retry=setTimeout(connect,Math.min(8000,500*2**attempt++))
      }
    }
    connect()
    return ()=>{
      disposed=true
      clearTimeout(retry)
      clearInterval(heartbeat)
      ws.close()
    }
  },[room])
  if(!live)return <p className="joining">{status} · <a href="./">Return to draft</a></p>
  const paused=status==='Reconnecting…'
  return <>
    <Editor initial={live.now} live={{...live,...transport.current,peers,
      status:paused?status:live.pending?'Saving…':status}}/>
    {paused&&<div className="paused">Reconnecting… Editing paused</div>}
  </>
}
