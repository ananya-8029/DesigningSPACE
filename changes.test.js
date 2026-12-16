import test from 'node:test'
import assert from 'node:assert/strict'
import {apply,inverse,overlaps,patch} from './src/changes.js'

const item={id:'1',text:'API',x:0,y:5}
const board={name:'Demo',items:[item]}
test('undoing my move preserves a concurrent label edit',()=>{
  const move=patch(item,{...item,x:7,y:55})
  const label=patch(item,{...item,text:'Gateway'})
  const undo=inverse(board,move)
  assert.equal(overlaps(undo,label),false)
  assert.equal(overlaps(undo,move),true)
  const merged=apply(apply(board,move),label)
  assert.deepEqual(merged,apply(apply(board,label),move))
  assert.deepEqual(apply(merged,undo),apply(board,label))
})
test('moves never recreate a deleted object',()=>{
  const empty=apply(board,{kind:'remove',id:item.id})
  const move=patch(item,{...item,x:100})
  assert.deepEqual(apply(empty,move),empty)
  assert.equal(inverse(empty,move),null)
})
