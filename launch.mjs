import {spawn} from 'node:child_process';
import {createServer} from './server.mjs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const port=Number(process.env.CHARACTER_STUDIO_PORT||5188),url=`http://127.0.0.1:${port}`,server=createServer();
function openBrowser(){const command=process.platform==='darwin'?'open':process.platform==='win32'?'cmd':'xdg-open';const args=process.platform==='win32'?['/c','start','',url]:[url];const child=spawn(command,args,{stdio:'ignore',detached:true});child.on('error',()=>console.log('Открой вручную: '+url));child.unref();}
server.on('error',async error=>{if(error.code==='EADDRINUSE'){try{const info=await(await fetch(url+'/api/info')).json();if(info.name==='Character Studio'&&info.root===path.dirname(fileURLToPath(import.meta.url))){console.log('Студия уже работает: '+url);openBrowser();return;}if(info.name==='Character Studio'){console.error('На этом порту открыта другая папка студии. Закрой её или задай CHARACTER_STUDIO_PORT.');process.exitCode=1;return;}}catch{}}console.error('Не удалось запустить студию: '+error.message);process.exitCode=1;});
server.listen(port,'127.0.0.1',()=>{console.log(`Character Studio → ${url}\nОставь это окно открытым. Остановка: Ctrl+C.`);openBrowser();});
