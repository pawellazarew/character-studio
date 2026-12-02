import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {assertProject,validId} from './js/core/model.js';
import {createDemo} from './js/core/demo.js';

export function createServer({root=path.dirname(fileURLToPath(import.meta.url)),library=process.env.CHARACTER_STUDIO_LIBRARY || path.join(root,'library')}={}) {
  fs.mkdirSync(library,{recursive:true});
  const demoFile=path.join(library,'miko-courier.json');
  if(!fs.existsSync(demoFile) && fs.readdirSync(library).filter(f=>f.endsWith('.json')).length===0)fs.writeFileSync(demoFile,JSON.stringify(createDemo(),null,2));
  const hash=data=>createHash('sha256').update(data).digest('hex');
  const respond=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
  const load=id=>{const raw=fs.readFileSync(path.join(library,`${id}.json`),'utf8');return {project:JSON.parse(raw),revision:hash(raw)};};
  const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.md':'text/plain; charset=utf-8','.cs':'text/plain; charset=utf-8'};
  return http.createServer(async(req,res)=>{
    try {
      const host=req.headers.host || 'localhost';
      if(!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host))return respond(res,403,{error:'Только локальные подключения.'});
      if(req.headers.origin && ![`http://${host}`,`http://localhost:${host.split(':').at(-1)}`,`http://127.0.0.1:${host.split(':').at(-1)}`].includes(req.headers.origin))return respond(res,403,{error:'Недопустимый Origin.'});
      const url=new URL(req.url,`http://${host}`),pathname=decodeURIComponent(url.pathname);
      if(pathname==='/api/info')return respond(res,200,{name:'Character Studio',version:'0.1.0',library,root});
      if(pathname==='/api/projects' && req.method==='GET') {
        const items=fs.readdirSync(library).filter(f=>f.endsWith('.json')&&validId(f.slice(0,-5))).map(file=>{
          try{const {project,revision}=load(file.slice(0,-5));return {id:file.slice(0,-5),name:project.name,revision,clips:project.animations?.length||0,stage:project.workflow?.stage||'animation',mtime:fs.statSync(path.join(library,file)).mtimeMs};}catch{return null;}
        }).filter(Boolean).sort((a,b)=>b.mtime-a.mtime);
        return respond(res,200,items);
      }
      if(pathname.startsWith('/api/projects/')) {
        const id=pathname.slice('/api/projects/'.length);
        if(!validId(id))return respond(res,400,{error:'Неверный id проекта.'});
        const file=path.join(library,`${id}.json`);
        if(req.method==='GET') {
          if(!fs.existsSync(file))return respond(res,404,{error:'Проект не найден.'});
          return respond(res,200,load(id));
        }
        if(req.method==='PUT') {
          let body='',bytes=0;
          for await(const chunk of req){bytes+=chunk.length;if(bytes>48*1024*1024){respond(res,413,{error:'Проект больше 48 MB.'});return;}body+=chunk;}
          const project=assertProject(JSON.parse(body));
          if(project.id!==id)return respond(res,400,{error:'id файла и проекта не совпадают.'});
          const exists=fs.existsSync(file),revision=exists?hash(fs.readFileSync(file)):null;
          if((exists && req.headers['if-match']!==revision)||(!exists && req.headers['if-none-match']!=='*'))return respond(res,409,{error:'Файл изменён. Откройте версию с диска или сохраните копию.',revision});
          const data=JSON.stringify(project,null,2)+'\n',temp=`${file}.${process.pid}.tmp`;
          fs.writeFileSync(temp,data);fs.renameSync(temp,file);
          return respond(res,200,{revision:hash(data),id});
        }
        return respond(res,405,{error:'Метод не поддерживается.'});
      }
      if(req.method!=='GET' && req.method!=='HEAD')return respond(res,405,{error:'Метод не поддерживается.'});
      const parts=pathname.split('/');
      if(parts.some(s=>s.startsWith('.')||s==='node_modules') || pathname.startsWith('/library/'))return respond(res,403,{error:'Недоступный путь.'});
      const file=path.resolve(root,`.${pathname==='/'?'/index.html':pathname}`);
      if(!file.startsWith(root+path.sep) || !fs.existsSync(file)||!fs.statSync(file).isFile())return respond(res,404,{error:'Файл не найден.'});
      res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
      if(req.method==='HEAD')res.end();else fs.createReadStream(file).pipe(res);
    }catch(e){respond(res,e.code==='ENOENT'?404:400,{error:e.message});}
  });
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const port=Number(process.env.CHARACTER_STUDIO_PORT || 5188);
  const server=createServer();
  server.on('error',e=>{console.error(e.code==='EADDRINUSE'?`Порт ${port} занят. Задайте CHARACTER_STUDIO_PORT.`:e.message);process.exitCode=1;});
  server.listen(port,'127.0.0.1',()=>console.log(`Character Studio → http://127.0.0.1:${port}`));
}
