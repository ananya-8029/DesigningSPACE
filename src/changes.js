// The same operations drive optimistic rendering, server echoes and local undo.
export function apply(board,change){
  const {kind,id,item,fields,name}=change
  if(kind==='rename')return {...board,name}
  if(kind==='remove')return {...board,items:board.items.filter(s=>s.id!==id)}
  if(kind==='add'){
    if(board.items.some(s=>s.id===id))return board
    return {...board,items:[...board.items,item]}
  }
  return {...board,items:board.items.map(s=>s.id===id?{...s,...fields}:s)}
}

export function inverse(board,change){
  const {kind,id,fields}=change
  const item=board.items.find(s=>s.id===id)
  if(kind==='rename')return {kind,name:board.name}
  if(kind==='remove')return item?{kind:'add',id,item}:null
  if(kind==='add')return item?null:{kind:'remove',id}
  if(!item)return null
  return {kind,id,fields:Object.fromEntries(Object.keys(fields).map(k=>[k,item[k]]))}
}

export function patch(before,after){
  const fields={}
  for(const k of ['x','y','text','width','color']){
    if(before[k]!==after[k])fields[k]=after[k]
  }
  return Object.keys(fields).length?{kind:'patch',id:after.id,fields}:null
}

export function overlaps(a,b){
  if(a.id!==b.id)return false
  return a.kind!=='patch'||b.kind!=='patch'||Object.keys(a.fields).some(k=>k in b.fields)
}
