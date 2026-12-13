import {ScoreTrace, roster} from '../src/review.js'
import {test} from 'node:test'
import assert from 'node:assert/strict'

test('Only scores already earned are visible. A sample is independent of the live scoreboard.',()=>{
 const trace = new ScoreTrace(180), score=[1,0]
 trace.add(10.125,score)
 score[1]=1
 trace.add(15,score)
 assert.deepEqual(trace.at(10.124),[0,0,0])
 assert.deepEqual(trace.at(10.125),[10.125,1,0])
 assert.deepEqual(trace.at(180),[15,1,1])
 assert.deepEqual(trace.turningPoint,[15,1,1])
})
test('Final break from a tie and correct vertical range in a comeback',()=>{
 const trace=new ScoreTrace(180)
 for(const [i,pair] of [[0,1],[1,1],[1,2],[2,2],[3,2],[4,2]].entries())trace.add(i+1,pair)
 assert.deepEqual(trace.turningPoint,[5,3,2])
 assert.equal(trace.range,2)
 assert.deepEqual(trace.at(5.9),[5,3,2])
})
test('A scoreless game, a one-sided game and the following round',()=>{
 const zero=new ScoreTrace(180)
 assert.equal(zero.turningPoint,null)
 assert.doesNotMatch(zero.graph(),/NaN|Infinity/)
 zero.add(17,[0,1]);zero.add(22,[0,2])
 assert.deepEqual(zero.turningPoint,[17,0,1])
 assert.deepEqual(new ScoreTrace(180).at(180),[0,0,0])
})
test('Roster sorts per team without modifying players or dropping zero scores',()=>{
 const p=[2,1,3,0,4,0].map((score,id)=>({score,id,team:+(id>2)}))
 const html=roster(p,['你','A','B','C','D','E'])
 assert.equal((html.match(/class="member/g)||[]).length,6)
 assert.ok(html.indexOf('>B<')<html.indexOf('>你<') && html.indexOf('>D<')<html.indexOf('>C<'))
 assert.deepEqual(p.map(p=>p.id),[0,1,2,3,4,5])
})
