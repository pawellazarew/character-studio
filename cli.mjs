import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createDemo} from './js/core/demo.js';
import {assertProject,validId} from './js/core/model.js';
const root=path.dirname(fileURLToPath(import.meta.url));
const [command,arg,...rest]=process.argv.slice(2);
try{
  if(command==='validate'){
    const files=arg?[path.resolve(arg)]:fs.readdirSync(path.join(root,'library')).filter(f=>f.endsWith('.json')).map(f=>path.join(root,'library',f));
    if(!files.length)throw new Error('Нет проектов для проверки.');
    for(const file of files){const p=assertProject(JSON.parse(fs.readFileSync(file,'utf8')));console.log(`OK ${file} · ${p.bones.length} bones · ${p.animations.length} animations`);}
  }else if(command==='create' || command==='demo'){
    const id=arg || 'miko-courier';if(!validId(id))throw new Error('Неверный id. Используйте латинские буквы, цифры и дефисы.');
    const project=createDemo({id,name:rest.join(' ') || (command==='demo'?'Мико · лесной курьер':id)});
    const file=path.join(root,'library',`${id}.json`);fs.mkdirSync(path.dirname(file),{recursive:true});
    fs.writeFileSync(file,JSON.stringify(assertProject(project),null,2)+'\n',{flag:'wx'});console.log(file);
  }else console.log('node cli.mjs create <id> <название>\nnode cli.mjs validate [проект.json]\nnode cli.mjs demo\n\ncreate создаёт редактируемый шаблон. Измените части и ключи по docs/FORMAT.md; это не генерация изображения по тексту.');
}catch(e){console.error(e.message);process.exitCode=1;}
