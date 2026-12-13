export const ink = '#252633'
export const blank = {name:'Untitled board', items:[]}

export function point(x,y,view) {
  return [(x-view.x)/view.z,(y-view.y)/view.z]
}

export function zoom(view,x,y,scale) {
  const [a,b] = point(x,y,view)
  const z = Math.min(5,Math.max(.1,scale))
  return {x:x-a*z,y:y-b*z,z}
}

export function frame(box,w,h) {
  const z = Math.max(.1,Math.min(1,(w-120)/(box.width+60),(h-190)/(box.height+50)))
  return {x:w/2-(box.x+box.width/2)*z,y:h/2-(box.y+box.height/2)*z,z}
}

export function bounds({x,y,dx,dy}) {
  return {x:Math.min(x,x+dx),y:Math.min(y,y+dy),width:Math.abs(dx),height:Math.abs(dy)}
}

export function history(state,action) {
  const {past,now,future} = state
  if(action==='undo') return past.length ?
    {past:past.slice(0,-1),now:past.at(-1),future:[now,...future]} : state
  if(action==='redo') return future.length ?
    {past:[...past,now],now:future[0],future:future.slice(1)} : state
  return {past:[...past.slice(-49),now],now:action,future:[]}
}

const label = (x,y,text,size=19,color=ink)=>({kind:'Text',x,y,text,size,color})
const card = (x,icon,text,fill)=>({kind:'Card',x,y:-52,icon,text,fill})
const arrow = x=>({kind:'Arrow',x,y:0,dx:116,dy:0})
export const sample = {name:'URL shortener',items:[
  label(-139,-129,'URL shortener',43),
  {kind:'Sketch',x:-142,y:-115,color:'#fa673e',d:'M0 0 Q112 -10 276 -2 M22 5 Q116 -4 223 2 M290 -47 l9 -17 M300 -39 l19 -9 M302 -29 l14 2'},
  card(-354,'browser','Web client','#ffdbca'),
  card(-80,'server','Shortener API','#dfd8ff'),
  card(194,'db','PostgreSQL','#bfebd8'),
  arrow(-181),arrow(93),
  label(-162,-15,'POST /url',16),label(126,-15,'INSERT',16),
  {kind:'Sketch',x:-39,y:132,color:'#7052bf',d:'M0 0 Q-60 0 -45 -61 M-57 -48 L-45 -62 L-37 -46'},
  label(-23,141,'Generate a unique key',23,'#7052bf')
].map((item,i)=>({color:ink,width:2.6,id:String(i),...item}))}
