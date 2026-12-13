import test from 'node:test'
import assert from 'node:assert/strict'
import {point,zoom,history,bounds,blank,sample} from './src/model.js'

test('zoom keeps the world point under the cursor fixed',()=>{
  const view={x:50,y:-10,z:2}
  assert.deepEqual(point(90,30,zoom(view,90,30,4)),point(90,30,view))
})
test('reverse drags produce positive dimensions',()=>{
  assert.deepEqual(bounds({x:4,y:8,dx:-6,dy:-6}),{x:-2,y:2,width:6,height:6})
})
test('clear can be undone and a new edit discards redo',()=>{
  const start={past:[],now:sample,future:[]}
  const cleared=history(start,blank)
  const restored=history(cleared,'undo')
  assert.deepEqual(restored.now,sample)
  assert.deepEqual(history(restored,'redo'),cleared)
  assert.deepEqual(history(restored,{...sample,name:'new'}).future,[])
})
