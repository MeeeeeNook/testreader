import test from 'node:test';
import assert from 'node:assert/strict';
import {MAX_TEACHER_EXIT_EVENTS,mergeTeacherExitEvents,parseTeacherExitEvents,type TeacherExitEvent} from '../src/services/teacherExitEvents';

test('exit timestamps are bounded, stage-aware, projected and merged without rewriting accepted history',()=>{
 const event=(index:number):TeacherExitEvent=>({index,at:1797912000000+index,stage:'listening'});
 const old=Array.from({length:MAX_TEACHER_EXIT_EVENTS},(_,i)=>event(i+1));
 assert.equal(parseTeacherExitEvents([...old,event(old.length+1)],old.length+1),null);
 assert.equal(parseTeacherExitEvents([{...event(1),at:Number.MAX_SAFE_INTEGER}],1),null);
 assert.equal(parseTeacherExitEvents([event(2)],1),null);
 assert.equal(parseTeacherExitEvents([event(1),event(1)],1),null);
 assert.deepEqual(parseTeacherExitEvents([{...event(1),url:'not retained',windowTitle:'not retained'}],1),[event(1)]);
 const merged=mergeTeacherExitEvents(old,[{...event(200),at:1},event(201)]);
 assert.equal(merged.length,MAX_TEACHER_EXIT_EVENTS);
 assert.equal(merged[0].index,2);
 assert.deepEqual(merged.at(-2),event(200));
 assert.deepEqual(merged.at(-1),event(201));
});
