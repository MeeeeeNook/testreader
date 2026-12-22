import {test} from 'node:test';
import assert from 'node:assert/strict';
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {renderToStaticMarkup} from 'react-dom/server';
import {JSDOM,CookieJar} from 'jsdom';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {mkdtempSync,rmSync,mkdirSync} from 'node:fs';
import {resolve,join} from 'node:path';

test('Vietnamese UI switch is explicit, persistent across student/admin origins and does not alter source content or test choices',async()=>{
 const cache=resolve('node_modules/.cache');mkdirSync(cache,{recursive:true});const temp=mkdtempSync(join(cache,'ui-language-'));const output=join(temp,'fixture.cjs');
 const exports=['services/i18n','components/PortalHeader','components/AdminSidebar','components/TestSetup','components/TeacherTestPicker','components/QuestionLayout','components/FolderPicker','components/TestCoverUpload','components/ListeningMediaEditor','components/HomeView'];
 await build({stdin:{contents:exports.map(x=>'export * from "./src/'+x+'";').join('\n'),resolveDir:process.cwd(),loader:'ts'},outfile:output,bundle:true,platform:'node',format:'cjs',packages:'external',plugins:[{name:'stub-auth',setup(b){b.onResolve({filter:/services\/auth$/},()=>({path:'auth',namespace:'stub'}));b.onResolve({filter:/\?worker$/},()=>({path:'worker',namespace:'stub'}));b.onLoad({filter:/.*/,namespace:'stub'},args=>({contents:args.path==='worker'?'export default class CompressionWorker {}':'export async function logout(){}'}));}}]});
 const {UiLanguageProvider,UiLanguageSwitch,PortalHeader,AdminSidebar,TestSetup,TeacherTestPicker,QuestionLayout,AnswerControl,translateUi,initialUiLanguage,FolderPicker,TestCoverUpload,ListeningMediaEditor,HomeView}=createRequire(import.meta.url)(output);
 const cookies=new CookieJar();
 const makeDom=(url:string)=>new JSDOM('<html><body><div id="root"></div></body></html>',{pretendToBeVisual:true,url,cookieJar:cookies});
 let dom=makeDom('https://ielts.vungocmanhcuong.id.vn/');
 const setup=(d:JSDOM)=>{const w=d.window;for(const [key,value] of Object.entries({window:w,document:w.document,location:w.location,localStorage:w.localStorage,Node:w.Node,HTMLElement:w.HTMLElement,MutationObserver:w.MutationObserver,DOMParser:w.DOMParser,getComputedStyle:w.getComputedStyle.bind(w),IS_REACT_ACT_ENVIRONMENT:true}))Object.defineProperty(globalThis,key,{value,configurable:true,writable:true});w.HTMLElement.prototype.scrollIntoView=()=>{};};
 setup(dom);
 const noop=()=>{},profile={id:'guest',name:'Account',target:7,fontSize:18,language:'en',theme:'light',favorites:[],status:'active'};
 const slot={id:'s0',numbers:[1],type:'select',label:'Reading',options:[{value:'A',label:'Reading'},{value:'B',label:'Listening'}]};
 const part={id:'p0',title:'Reading',passageHtml:'<p>Full tests</p>',questionHtml:'<p>Your answer</p><span data-slot="s0"></span>',slots:{s0:slot},questions:[{number:1,kind:'matching_names',answer:'A'}]};
 const test={id:'test-example',title:'Reading',skill:'reading',duration:20,parts:[part],status:'published'};
 const changes:any[]=[];
 const app=()=>React.createElement(UiLanguageProvider,null,React.createElement(React.Fragment,null,
 React.createElement(PortalHeader,{route:'home',user:null,profile,role:'student',tests:[],onNavigate:noop,onUpdateProfile:noop,onOpenProfileModal:noop}),
 React.createElement(AdminSidebar,{location:'/admin',tests:[],learners:[],onNavigate:noop}),
 React.createElement(TestSetup,{test,mode:'exam',minutes:20,section:'all',onMode:noop,onMinutes:noop,onSection:noop,onStart:noop,onClose:noop}),
 React.createElement(TeacherTestPicker,{tests:[],reading:'',listening:'',onChange:noop}),
 React.createElement('div',{className:'source-passage',dangerouslySetInnerHTML:{__html:part.passageHtml}}),
 React.createElement(QuestionLayout,{html:part.questionHtml,renderSlot:()=>React.createElement(AnswerControl,{slot,part,responses:{},showAnswers:false,disabled:false,onChange:(n:number,v:string)=>changes.push([n,v]),onMultiChange:noop})})));
 let root=createRoot(document.getElementById('root')!);
 try{
  assert.equal(translateUi('vi','constructor'),'constructor');assert.equal(translateUi('vi','__proto__'),'__proto__');
  await act(async()=>root.render(app()));
  const nav=()=>[...document.querySelectorAll('#portal-main-navigation > a')].map(a=>a.textContent!.trim());
  assert.deepEqual(nav(),['Full tests','Mini tests','Build a test','Test history','Vocabulary']);
  assert.equal(document.documentElement.lang,'en');
  const switcher=document.querySelector<HTMLButtonElement>('.ui-language-switch')!;
  await act(async()=>switcher.click());
  assert.deepEqual(nav(),['Đề đầy đủ','Đề luyện từng phần','Tạo đề thi','Lịch sử làm bài','Từ vựng']);
  assert.equal(document.documentElement.lang,'vi');assert.equal(localStorage.getItem('ielts-studio:ui-language'),'vi');
  assert.equal(document.querySelector('.intro-overview .portal-eyebrow')!.textContent,'LUYỆN IELTS · ĐỌC');
  const navText=document.querySelector('#admin-navigation')!.textContent!;
  for(const label of ['Tổng quan','Các thư mục','Người dùng và nội dung','Thiết kế website','Lưu trữ'])assert.ok(navText.includes(label),label);
  const render=(component:any,props:any)=>renderToStaticMarkup(React.createElement(UiLanguageProvider,null,React.createElement(component,props)));
  const folderMarkup=render(FolderPicker,{folders:[],value:'',onChange:noop});
  assert.match(folderMarkup,/Thư mục/);assert.match(folderMarkup,/Chưa phân thư mục/);
  const coverMarkup=render(TestCoverUpload,{test,busy:false,onUpload:async()=>{},onReset:noop,onNotify:noop});
  assert.match(coverMarkup,/Chọn ảnh/);
  const listening={...test,skill:'listening',audioFiles:Array.from({length:4},(_,i)=>({id:String(i),name:'Source audio '+i,url:'https://example.test/audio'+i+'.mp3'})),parts:[{...part,audio:'',audioStart:0,audioEnd:0}]};
  const mediaMarkup=render(ListeningMediaEditor,{test:listening,onChange:noop,onUpload:async()=>{}});
  assert.match(mediaMarkup,/4 bản ghi/);assert.doesNotMatch(mediaMarkup,/bản ghis/);
  assert.match(mediaMarkup,/aria-label="Bản ghi cho phần 1"/);
  assert.match(mediaMarkup,/Phần 1 bắt đầu tại/);
  assert.match(mediaMarkup,/aria-label="Chuyển phần 1 lên trước"/);
  assert.match(mediaMarkup,/aria-label="Chuyển phần 1 xuống sau"/);
  assert.match(mediaMarkup,/Source audio 0/);
  assert.equal(translateUi('vi','Individual part/section from a test'),'Luyện từng bài đọc hoặc phần nghe của một đề');

  assert.match(document.body.textContent!,/Thư viện đề|Quản lý thư viện/);
  assert.match(document.body.textContent!,/Chọn chế độ/);
  assert.match(document.body.textContent!,/Bắt đầu thi/);
  assert.equal(document.querySelector('.intro-overview h1')!.textContent,'Reading','stored title is not translated');
  assert.equal(document.querySelector('.source-passage')!.textContent,'Full tests','raw passage is unchanged');
  assert.match(document.querySelector('.fill-field')!.textContent!,/Reading/,'question label kept');
  assert.deepEqual([...document.querySelectorAll('.choice-chips button')].map(x=>x.textContent),['Reading','Listening'],'answer choices unchanged');
  await act(async()=>document.querySelector<HTMLButtonElement>('.choice-chips button')!.click());assert.deepEqual(changes,[[1,'A']]);
  await act(async()=>root.unmount());dom.window.close();
  dom=makeDom('https://admin.ielts.vungocmanhcuong.id.vn/');setup(dom);
  assert.equal(localStorage.getItem('ielts-studio:ui-language'),null,'other origin has its own local storage');
  assert.equal(initialUiLanguage(),'vi','only locale cookie crosses IELTS subdomains');
  root=createRoot(document.getElementById('root')!);await act(async()=>root.render(app()));assert.equal(document.documentElement.lang,'vi');assert.deepEqual(nav(),['Đề đầy đủ','Đề luyện từng phần','Tạo đề thi','Lịch sử làm bài','Từ vựng']);
  await act(async()=>document.querySelector<HTMLButtonElement>('.ui-language-switch')!.click());assert.equal(document.documentElement.lang,'en');assert.deepEqual(nav(),['Full tests','Mini tests','Build a test','Test history','Vocabulary']);
  await act(async()=>root.unmount());dom.window.close();
  dom=makeDom('https://vungocmanhcuong.id.vn/');setup(dom);assert.equal(initialUiLanguage(),'en','locale cookie cannot affect unrelated parent host');
 }finally{try{await act(async()=>root.unmount())}catch{}dom.window.close();rmSync(temp,{recursive:true,force:true});}
});
