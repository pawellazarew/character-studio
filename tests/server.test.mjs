import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createServer} from '../server.mjs';
import {createDemo} from '../js/core/demo.js';
let server,url,library;
before(async()=>{library=fs.mkdtempSync(path.join(os.tmpdir(),'character-studio-test-'));server=createServer({library});await new Promise(r=>server.listen(0,'127.0.0.1',r));url=`http://127.0.0.1:${server.address().port}`;});
after(async()=>{await new Promise(r=>server.close(r));fs.rmSync(library,{recursive:true,force:true});});
test('GET lists seeded project with revision and reloads external edits',async()=>{
  const list=await (await fetch(url+'/api/projects')).json();assert.equal(list.length,1);assert.equal(list[0].id,'miko-courier');assert.ok(list[0].revision);
  const file=path.join(library,'miko-courier.json'),p=JSON.parse(fs.readFileSync(file));p.name='Агент изменил название';fs.writeFileSync(file,JSON.stringify(p));
  const changed=await (await fetch(url+'/api/projects')).json();assert.notEqual(changed[0].revision,list[0].revision);assert.equal(changed[0].name,p.name);
});
test('writes require a matching revision and preserve newer external data',async()=>{
  const read=await (await fetch(url+'/api/projects/miko-courier')).json();
  const file=path.join(library,'miko-courier.json');fs.writeFileSync(file,JSON.stringify({...read.project,name:'Новая версия агента'}));
  const stale=await fetch(url+'/api/projects/miko-courier',{method:'PUT',headers:{'If-Match':read.revision},body:JSON.stringify({...read.project,name:'Старая версия UI'})});
  assert.equal(stale.status,409);assert.equal(JSON.parse(fs.readFileSync(file)).name,'Новая версия агента');
  const fresh=await (await fetch(url+'/api/projects/miko-courier')).json();
  const saved=await fetch(url+'/api/projects/miko-courier',{method:'PUT',headers:{'If-Match':fresh.revision},body:JSON.stringify({...fresh.project,name:'Правка UI'})});assert.equal(saved.status,200);assert.ok((await saved.json()).revision);
});
test('new project creates once and does not silently overwrite an existing id',async()=>{
  const p=createDemo({id:'new-hero',name:'Новый герой'}),opts={method:'PUT',headers:{'If-None-Match':'*'},body:JSON.stringify(p)};
  assert.equal((await fetch(url+'/api/projects/new-hero',opts)).status,200);assert.equal((await fetch(url+'/api/projects/new-hero',opts)).status,409);
});
test('invalid documents, foreign origins and directory traversal are rejected',async()=>{
  assert.equal((await fetch(url+'/api/projects/invalid',{method:'PUT',headers:{'If-None-Match':'*'},body:'{}'})).status,400);
  assert.equal((await fetch(url+'/api/projects',{headers:{Origin:'https://example.com'}})).status,403);
  assert.equal((await fetch(url+'/.git/config')).status,403);assert.equal((await fetch(url+'/library/miko-courier.json')).status,403);
});
