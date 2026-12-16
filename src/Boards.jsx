import React,{useEffect,useRef,useState} from 'react'

async function request(id='',method='GET',body){
  const response=await fetch('/api/boards'+(id?'/'+id:''),{
    method,
    headers:body?{'Content-Type':'application/json'}:{},
    body:JSON.stringify(body)
  })
  if(!response.headers.get('content-type')?.includes('application/json')){
    throw new Error('Start the board API with npm run api and use the Vite address.')
  }
  const data=await response.json()
  if(!response.ok)throw new Error(data.error)
  return data
}

export default function Boards({board,source,onSave,onOpen}){
  const dialog=useRef()
  const [list,setList]=useState([])
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  async function run(task){
    setBusy(true)
    setMessage('')
    try{await task()}
    catch(error){setMessage(error instanceof TypeError?'Cannot reach the board API. Run npm run api.':error.message)}
    finally{setBusy(false)}
  }
  function show(){
    dialog.current.showModal()
    run(async()=>setList(await request()))
  }
  function save(current){
    run(async()=>{
      const entry=await request(current?.id,current?'PUT':'POST',{...board,version:current?.version})
      onSave(entry)
      setList(rows=>[entry,...rows.filter(row=>row.id!==entry.id)])
      setMessage('Saved to database · version '+entry.version)
    })
  }
  function open(row){
    if(!confirm('Replace the current draft with this saved board? Unsaved edits will be lost.'))return
    run(async()=>{
      const {items,...entry}=await request(row.id)
      dialog.current.close()
      onOpen({name:entry.name,items,source:entry})
    })
  }
  function remove(row){
    if(!confirm('Permanently delete “'+row.name+'” from the database?'))return
    run(async()=>{
      await request(row.id,'DELETE',{version:row.version})
      if(row.id===source?.id)onSave(null)
      setList(rows=>rows.filter(item=>item.id!==row.id))
    })
  }
  return <>
    <button onClick={show}>Boards</button>
    <dialog ref={dialog} aria-label="Saved boards" onCancel={e=>{if(busy)e.preventDefault()}}
      onKeyDown={e=>e.stopPropagation()} onKeyUp={e=>e.stopPropagation()}>
      <div className="boardRow"><strong>Saved boards</strong>
        <button disabled={busy} onClick={()=>dialog.current.close()}>Close</button>
      </div>
      <p>Local draft · {board.name}</p>
      <fieldset disabled={busy}>
        <button className="saveBoard" onClick={()=>save(source)}>Save to database</button>
        {source&&<button onClick={()=>save(null)}>Save a copy</button>}
        <p role="status">{busy?'Connecting…':message}</p>
        {list.map(row=><div className="boardRow" key={row.id}>
          <div>{row.name} · v{row.version}{row.id===source?.id?' (current)':''}</div>
          <a href={'?board='+row.id} target="_blank" rel="noopener">Join live</a>
          <button onClick={()=>open(row)}>Open</button>
          <button onClick={()=>remove(row)}>Delete</button>
        </div>)}
      </fieldset>
    </dialog>
  </>
}
