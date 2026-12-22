import test from 'node:test';
import assert from 'node:assert/strict';
import React, {act} from 'react';
import {createRoot} from 'react-dom/client';
import {parseHTML} from 'linkedom';
import {useTeacherExamProgress} from '../src/services/useTeacherExamProgress';

test('live exam batches answers, retries failed writes, deduplicates events and resumes counters across stages and reloads', async () => {
  const {window} = parseHTML('<html><body><div id="app"></div></body></html>');
  const storage = new Map<string,string>();
  Object.assign(globalThis, {
    window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true,
    sessionStorage: {getItem:(k:string) => storage.get(k), setItem:(k:string,v:string) => storage.set(k,v)},
  });
  const root = createRoot(document.querySelector('#app')!);
  const calls: any[] = [];
  const originalFetch = globalThis.fetch;
  let fail = false;
  globalThis.fetch = async (url, options) => {
    assert.equal(url, '/api/teacher-exam/progress');
    assert.equal(options?.keepalive, true);
    calls.push(JSON.parse(String(options?.body)));
    return new Response('{}', {status:fail ? 503 : 200});
  };
  let api: ReturnType<typeof useTeacherExamProgress>;
  const options = {tabs: true, fullscreen: true};
  type Stage = 'listening' | 'reading' | 'results' | null;
  function Harness({stage,secret}:{stage:Stage;secret:string}) {
    api = useTeacherExamProgress({exam:'class-1',secret,options},stage);
    return null;
  }
  const render = (stage:Stage, secret='alice') => act(async () => root.render(React.createElement(Harness,{stage,secret})));
  const event = (key:string, value:any, type:string) => {
    Object.defineProperty(document, key, {value, configurable:true});
    document.dispatchEvent(new window.Event(type));
  };
  try {
    await render(null);
    assert.equal(calls.length, 0);
    await render('listening');
    api!.onAnswered(1);
    api!.onAnswered(2);
    api!.onAnswered(2);
    assert.equal(calls.length, 1);
    fail = true;
    await assert.rejects(api!.flush());
    fail = false;
    await api!.flush();
    assert.deepEqual(calls[1],calls[2]);
    await api!.flush();
    assert.equal(calls.length, 3);
    assert.equal(calls.at(-1).answered, 2);
    const earliest=Date.now();
    await act(async()=>{
      event('visibilityState','hidden','visibilitychange');
      event('visibilityState','hidden','visibilitychange');
    });
    assert.equal(api!.warning,'');
    await act(async()=>event('visibilityState','visible','visibilitychange'));
    assert.match(api!.warning,/left the test tab/);
    await act(async()=>api!.dismissWarning());
    await act(async()=>{
      event('fullscreenElement',null,'fullscreenchange');
      event('fullscreenElement',document.body,'fullscreenchange');
      event('fullscreenElement',null,'fullscreenchange');
      event('fullscreenElement',null,'webkitfullscreenchange');
    });
    assert.match(api!.warning,/exited full screen/);
    await act(async()=>api!.dismissWarning());
    await api!.flush();
    assert.equal(calls.length,5);
    assert.deepEqual([calls.at(-1).tabs,calls.at(-1).fullscreen], [1,1]);
    const history={tabEvents:calls.at(-1).tabEvents,fullscreenEvents:calls.at(-1).fullscreenEvents};
    for(const events of Object.values(history)){
      assert.equal(events.length,1);
      assert.equal(events[0].index,1);
      assert.equal(events[0].stage,'listening');
      assert.ok(events[0].at>=earliest&&events[0].at<=Date.now());
    }
    await render(null);
    await render('listening');
    assert.equal(calls.at(-1).answered,2);
    await render('reading');
    assert.deepEqual([calls.at(-1).answered,calls.at(-1).tabs,calls.at(-1).fullscreen],[0,1,1]);
    assert.deepEqual(calls.at(-1).tabEvents,history.tabEvents);
    assert.deepEqual(calls.at(-1).fullscreenEvents,history.fullscreenEvents);
    await act(async()=>{
      event('visibilityState','hidden','visibilitychange');
      event('visibilityState','visible','visibilitychange');
    });
    assert.equal(calls.at(-1).tabEvents[1].index,2);
    assert.equal(calls.at(-1).tabEvents[1].stage,'reading');
    assert.deepEqual(calls.at(-1).tabEvents[0],history.tabEvents[0]);
    api!.onAnswered(30);
    await api!.flush();
    const final = calls.at(-1);
    await render('results');
    event('visibilityState','hidden','visibilitychange');
    api!.onAnswered(4);
    await api!.flush();
    assert.equal(calls.at(-1),final);
    assert.equal(final.answered,30);
    assert.ok(calls.every((c,i) => !i || c.sequence >= calls[i-1].sequence));

    options.tabs = options.fullscreen = false;
    await render('listening','bob');
    const initial = calls.length;
    event('visibilityState','visible','visibilitychange');
    event('visibilityState','hidden','visibilitychange');
    event('fullscreenElement',document.body,'fullscreenchange');
    event('fullscreenElement',null,'fullscreenchange');
    await api!.flush();
    assert.equal(calls.length,initial);
    assert.deepEqual([calls.at(-1).answered,calls.at(-1).tabs,calls.at(-1).fullscreen],[0,0,0]);
    assert.equal('tabEvents' in calls.at(-1),false);
    assert.equal('fullscreenEvents' in calls.at(-1),false);
  } finally {
    await act(async () => root.unmount());
    globalThis.fetch = originalFetch;
  }
});
