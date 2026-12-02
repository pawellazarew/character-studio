import {clone,newId} from '../core/model.js';
import {createDemo} from '../core/demo.js';
import {planAtlas} from '../core/export.js';

export function createDialogs(app){
  const {state,$,esc}=app,dialog=$('#dialog');let onClose=null;
  function close(){if(onClose)onClose();onClose=null;dialog.close();}
  function show(title,kicker,body,footer=''){
    if(dialog.open)close();state.playing=false;$('#play-button').textContent='▶';$('#play-button').setAttribute('aria-label','Воспроизвести');
    $('#dialog-content').innerHTML=`<header class="dialog-header"><div><div class="eyebrow">${kicker}</div><h2>${title}</h2></div><button class="icon-button" id="close-dialog" aria-label="Закрыть">×</button></header><div class="dialog-body">${body}</div>${footer?`<footer class="dialog-footer">${footer}</footer>`:''}`;
    $('#close-dialog').onclick=close;dialog.showModal();
  }
  dialog.addEventListener('cancel',()=>{if(onClose)onClose();onClose=null;});
  const input=(label,id,value,extra='')=>`<label class="field">${label}<input id="${id}" value="${esc(value)}" ${extra}></label>`;
  async function copy(text){
    try{await navigator.clipboard.writeText(text);app.toast('Задание скопировано. Вставь его в чат агента.');}
    catch{show('Задание готово','СКОПИРУЙ ТЕКСТ',`<textarea id="copy-fallback" rows="16" style="width:100%">${esc(text)}</textarea>`);$('#copy-fallback').select();}
  }
  function promptForAgent(){
    const p=state.project,path=`${state.libraryPath}/${p.id}.json`;
    return `Создай анимированного 2D-персонажа для Character Studio.\n\nРабочая папка студии: ${state.root}\nПроект: ${path}\n\nСначала прочитай AGENTS.md студии и docs/WORKFLOW.md. Для формата проекта прочитай docs/FORMAT.md; источники и принципы — docs/SOURCES.md.\n\nМой бриф:\n${JSON.stringify(p.brief||{},null,2)}\n\nТекущий этап: ${p.workflow?.stage||'animation'}.\n\nЕсли внешность ещё не утверждена: подготовь два содержательно разных варианта, проведи независимые ревью по существующему game-asset-generator и дождись моего выбора. Если утверждена — сохрани характер и пропорции, подготовь отдельные части, суставы и названные движения.\n\nСохраняй проект атомарно в указанный JSON; студия подхватит изменения. Перед записью перечитай файл: там могут быть мои правки. Проверь node cli.mjs validate ${JSON.stringify(path)}. Покажи контактный лист ключевых поз и движение в игровом размере. Укажи, какие анимации завершены и что ещё требует моей оценки.\n\nСоздавай оригинальные изображения; книги используй как учебный источник.\n`;
  }
  function brief(){
    const p=state.project,b=p.brief||{};
    show('Дай герою характер.','ЗАДАНИЕ АГЕНТУ',`<p>Опиши образ и движения. Скопируй задание в чат агента с доступом к папке студии. Когда он сохранит проект, результат появится в редакторе.</p><div class="field-grid">${input('Роль / кто это','brief-role',b.role||'')}${input('Характер','brief-personality',b.personality||'')}${input('Стиль','brief-style',b.style||'')}${input('Ракурс','brief-view',b.view||'Сбоку')}${input('Размер персонажа в игре','brief-gameSize',b.gameSize||'96 px по высоте')}<label class="field">Текущий этап<select id="brief-stage">${Object.entries(app.stages).map(([id,name])=>`<option value="${id}" ${p.workflow?.stage===id?'selected':''}>${name}</option>`).join('')}</select></label><label class="field full">Движения и пожелания<textarea id="brief-movements" rows="4">${esc(b.movements||'idle, walk, run, jump, attack')}</textarea></label></div>`,`<button class="button" id="save-brief">Сохранить бриф</button><button class="button primary" id="copy-brief">Скопировать задание ↗</button>`);
    const saveBrief=()=>{app.begin();state.project.brief=Object.fromEntries(['role','personality','style','view','gameSize','movements'].map(k=>[k,$(`#brief-${k}`).value.trim()]));state.project.workflow={...state.project.workflow,stage:$('#brief-stage').value};app.changed(false);};
    $('#save-brief').onclick=async()=>{saveBrief();await app.save();};
    $('#copy-brief').onclick=async()=>{saveBrief();if(await app.save())await copy(promptForAgent());};
  }
  function newProject(){
    show('Новый персонаж.','НАЧАЛО ИСТОРИИ',`<div class="field-grid">${input('Название','new-name','Новый герой','maxlength="150"')}<label class="field">Основа<select id="new-template"><option value="blank">Пустой проект для агента</option><option value="courier">Курьер как учебный шаблон</option></select></label></div><p style="margin-top:18px">Следующий шаг — бриф и два варианта внешности. Пустой проект появится в библиотеке, чтобы агент мог сразу работать с ним.</p>`,`<button class="button primary" id="create-project">Создать проект →</button>`);
    $('#create-project').onclick=async()=>{
      const name=$('#new-name').value.trim();if(!name){app.toast('Введи название персонажа.');return;}
      const id=newId('character');let p;
      if($('#new-template').value==='courier')p=createDemo({id,name});
      else p={format:'character-studio',version:1,id,name,pixelArt:false,canvas:{width:320,height:320,pivotX:.5,pivotY:270/320},bones:[{id:'root',name:'Опора',parent:null,x:160,y:270,rotation:0,scaleX:1,scaleY:1,length:0}],slots:[{id:'placeholder',name:'Персонаж',bone:'root',attachment:'placeholder',z:0,opacity:1}],attachments:{placeholder:{kind:'vector',shapes:[]}},animations:[{id:'idle',name:'Ожидание',duration:1,loop:true,fps:24,bones:{},slots:{},events:[]}],brief:{role:name,personality:'',style:'',view:'Сбоку',gameSize:'96 px по высоте',movements:'idle, walk, run, jump, attack'},workflow:{stage:'brief',selectedVariant:null}};
      try{await app.openDocument(p);await app.save();close();brief();}catch(e){app.toast(e.message);}
    };
  }
  function clipSettings(id){
    const original=state.project.animations.find(a=>a.id===id);
    show(original?'Настройки движения.':'Новое движение.','АНИМАЦИЯ',`<div class="field-grid">${input('Название','clip-name',original?.name||'Новое движение','maxlength="150"')}${input('Длительность, секунды','clip-duration',original?.duration||1,'type="number" min="0.05" max="60" step="0.05"')}<label class="field">Основа<select id="clip-source"><option value="empty">Исходная поза</option><option value="copy" ${original?'selected':''}>Копия текущей анимации</option></select></label><label class="field" style="justify-content:center"><span><input type="checkbox" id="clip-loop" ${original?.loop!==false?'checked':''}> Зацикливать</span></label></div>${original?'<p style="margin-top:18px">Сохранение настроек создаст отдельную копию движения.</p>':''}`,`<button class="button primary" id="create-clip">${original?'Создать копию':'Добавить движение'}</button>`);
    $('#create-clip').onclick=()=>{
      if(state.project.animations.length>=64){app.toast('В одном проекте максимум 64 анимации.');return;}
      const name=$('#clip-name').value.trim(),duration=Number($('#clip-duration').value);if(!name||duration<.05||duration>60){app.toast('Нужны название и длительность 0.05–60 с.');return;}
      const source=original||app.clip,copy=$('#clip-source').value==='copy';const a=copy?clone(source):{bones:{},slots:{},events:[],fps:24};
      if(copy){const ratio=duration/a.duration;for(const group of ['bones','slots'])for(const tracks of Object.values(a[group]||{}))for(const keys of Object.values(tracks))for(const k of keys)k.t=Math.min(duration,k.t*ratio);for(const event of a.events||[])event.t*=ratio;}
      Object.assign(a,{id:newId('clip'),name,duration,loop:$('#clip-loop').checked});app.begin();state.project.animations.push(a);app.selectClip(a.id);app.changed();close();
    };
  }
  function addBone(){
    show('Добавить сустав.','СКЕЛЕТ',`<div class="field-grid">${input('Название','bone-name','Новый сустав','maxlength="100"')}${input('Длина, px','bone-length','32','type="number" min="0" max="2000"')}<label class="field full">Родитель<select id="bone-parent">${state.project.bones.map(b=>`<option value="${b.id}" ${app.bone.id===b.id?'selected':''}>${esc(b.name||b.id)}</option>`).join('')}</select></label></div>`,`<button class="button primary" id="create-bone">Добавить сустав</button>`);
    $('#create-bone').onclick=()=>{if(state.project.bones.length>=256){app.toast('Максимум 256 суставов.');return;}const parent=state.project.bones.find(b=>b.id===$('#bone-parent').value),length=Number($('#bone-length').value),name=$('#bone-name').value.trim();if(!name||!Number.isFinite(length)||length<0||length>2000){app.toast('Нужны название и длина 0–2000 px.');return;}const b={id:newId('bone'),name,parent:parent.id,x:parent.length,y:0,rotation:0,scaleX:1,scaleY:1,length};app.begin();state.project.bones.push(b);app.selectBone(b.id);app.changed();close();app.toast('Сустав добавлен. Перейди в режим «Скелет» для настройки.');};
  }
  function renameBone(){show('Имя сустава.','СТРУКТУРА',input('Название','rename-value',app.bone.name||app.bone.id,'maxlength="100"'),'<button class="button primary" id="rename-confirm">Сохранить</button>');$('#rename-confirm').onclick=()=>{const name=$('#rename-value').value.trim();if(name){app.begin();app.bone.name=name;app.changed();app.selectBone(app.bone.id);close();}};}
  function renameProject(){show('Название персонажа.','ПРОЕКТ',input('Название','rename-value',state.project.name,'maxlength="150"'),'<button class="button primary" id="rename-confirm">Сохранить</button>');$('#rename-confirm').onclick=()=>{const name=$('#rename-value').value.trim();if(name){app.begin();state.project.name=name;app.changed();close();}};}
  function workflow(){
    const steps=[['Бриф','Кто герой, какой у него характер, что он делает и какого размера будет в игре. Укажи нужные движения и ракурс.'],['Два образа → твой выбор','Агент готовит два разных решения и показывает их в игровом размере. Выбери внешний вид перед подготовкой частей.'],['Части и суставы','Отдельные изображения головы, корпуса и конечностей. Суставы двигают дочерние части; опора задаёт положение в игре.'],['Ключевые позы → движение','Сначала начало, подготовка, основное действие и завершение. Затем промежуточные позы, ритм, дуги и запаздывание деталей.'],['Проверка в масштабе игры','Смотри силуэт на 96 px, переключай соседние позы, проверяй опору стоп и стык цикла. Проси агента исправить конкретный момент.'],['Экспорт и игра','Скачай пакет для нужного движка. Атласы показывают тот же результат, что сцена; исходный проект остаётся редактируемым.']];
    show('Из идеи — в движение.','РАБОЧИЙ ПРОЦЕСС',steps.map(([name,text],i)=>`<div class="workflow-step"><span>${i+1}</span><div><h3>${name}</h3><p>${text}</p></div></div>`).join('')+'<div class="source-note">Агент работает в твоём обычном чате и записывает файлы в папку студии. Если у тебя есть правки, новая версия с диска появится отдельным предложением.</div>','<button class="button primary" id="workflow-brief">Составить задание →</button>');$('#workflow-brief').onclick=brief;
  }
  function sources(){
    const resources=[
      ['Tom Bancroft · Creating Characters with Personality','Форма, пропорции и различия между вариантами. Начни с главы 2; проверяй, узнаваем ли герой одним силуэтом.','КНИГА · EN','https://www.penguinrandomhouse.com/books/8114/creating-characters-with-personality-by-tom-bancroft-introduction-by-glen-keane/'],
      ['Ричард Уильямс · Аниматор: набор для выживания','Ритм и расстояния между позами — с. 45–51; ходьба — с. 112–185; бег и прыжки — с. 186–226.','КНИГА · RU','https://eksmo.ru/amp/book/bibliya-animatora-ITD909611/'],
      ['Анна Лепешкина · Основы анимации в Spine 2D','Части, суставы и ключи. Проверяй подготовку к действию в реальном игровом темпе: она не должна мешать управлению.','КНИГА · RU','https://eksmo.ru/book/osnovy-animatsii-v-spine-2d-kak-sozdavat-krutye-igry-bez-gigantskikh-byudzhetov-ITD1318003/'],
      ['Michael Azzi · Pixel Logic','Читаемость — с. 86–113; анимация — с. 213–237. Выразительная ключевая поза важнее количества промежуточных кадров.','КНИГА · EN','https://michafrar.gumroad.com/l/pixel-logic'],
      ['Alan Becker · 12 Principles of Animation','Наглядно о весе, подготовке, дугах и завершении движения. Посмотри перед первой анимацией.','БЕСПЛАТНО · ВИДЕО · EN','https://www.youtube.com/watch?v=uDqjIdI4bF4'],
      ['Animator Island · курс и упражнения','Сначала прыгающий мяч и поворот головы, затем действия с весом. Каждый этюд — отдельная проверка одного навыка.','ОСНОВНЫЕ УРОКИ БЕСПЛАТНЫ · EN','https://www.animatorisland.com/courses/2d-animation/'],
      ['Pedro Medeiros · анимированные шпаргалки','Ходьба, ожидание и атаки на маленьких персонажах. Разбирай пример по кадрам и делай собственное движение.','БЕСПЛАТНО · EN','https://saint11.art/blog/pixel-art-tutorials/'],
      ['AdamCYounis · ходьба в восьми направлениях','Для игр с видом сверху: сначала движение сбоку, затем перенос на другие направления.','БЕСПЛАТНО · ВИДЕО · EN','https://www.youtube.com/watch?v=aios4kDJZsc']
    ];
    show('Мастерская знаний.','ИСТОЧНИКИ И ПРАКТИКА','<p>Материалы связаны с этапами работы. Полные книги остаются в твоей папке Downloads; здесь — собственные рекомендации и ссылки на авторов.</p>'+resources.map(([name,text,tag,url])=>`<article class="source-card"><small>${tag}</small><div style="margin-top:5px"><a href="${url}" target="_blank" rel="noopener noreferrer">${name} ↗</a></div><p>${text}</p></article>`).join(''));
  }
  function exportDialog(){
    show('Следующая остановка — игра.','ЭКСПОРТ ПЕРСОНАЖА',`<p>Прозрачные кадры, общий атлас и исходный проект. Выбери движения и пакет для своего движка.</p><div class="field-grid"><label class="field">Для движка<select id="export-target"><option value="all">Все · Unity + Godot + JSON</option><option value="unity">Unity 2022.3 / Unity 6</option><option value="godot">Godot 4</option><option value="generic">Phaser / общий PNG + JSON</option></select></label><label class="field">Размер кадра<select id="export-scale">${[.25,.5,1,2,3,4].map(scale=>`<option value="${scale}" ${scale===1?'selected':''}>${Math.round(state.project.canvas.width*scale)} × ${Math.round(state.project.canvas.height*scale)} (${scale}×)</option>`).join('')}</select></label>${input('Кадров в секунду','export-fps',app.clip.fps||24,'type="number" min="1" max="60"')}<label class="field">Сохраняемая опора<input readonly value="${Math.round(state.project.canvas.pivotX*100)}% / ${Math.round(state.project.canvas.pivotY*100)}% · сверху слева"></label></div><div class="export-clips">${state.project.animations.map(a=>`<label><input type="checkbox" data-export-clip="${a.id}" checked> ${esc(a.name)}</label>`).join('')}</div><div class="source-note" id="export-info">Unity: кадры → AnimationClip + Animator + prefab.<br>Godot: готовые SpriteFrames и сцена AnimatedSprite2D.<br>Phaser: PNG и TexturePacker-совместимый JSON.</div><div class="progress-track"><div class="progress-fill" id="export-progress-bar"></div></div><div class="export-progress" id="export-progress" role="status"></div>`,`<span class="help">Локально · прозрачный фон · ZIP</span><button class="button primary" id="start-export">Собрать и скачать ↗</button>`);
    let busy=false,controller=null;onClose=()=>controller?.abort();
    $('#start-export').onclick=async()=>{
      if(busy)return;
      const fps=Number($('#export-fps').value),scale=Number($('#export-scale').value),target=$('#export-target').value,clipIds=[...document.querySelectorAll('[data-export-clip]:checked')].map(el=>el.dataset.exportClip);
      try{for(const a of state.project.animations.filter(a=>clipIds.includes(a.id)))planAtlas(state.project,a,{fps,scale});}catch(e){$('#export-progress').textContent=e.message;return;}
      busy=true;controller=new AbortController();$('#start-export').disabled=true;
      try{const result=await app.buildExport(clone(state.project),{target,fps,scale,clipIds,signal:controller.signal,onProgress:(fraction,name)=>{if($('#export-progress-bar')){$('#export-progress-bar').style.width=`${fraction*100}%`;$('#export-progress').textContent=`${name} · ${Math.round(fraction*100)}%`;}}});
        app.download(result.blob,`${state.project.id}-${target}.zip`);if($('#export-progress'))$('#export-progress').textContent=`Готово · ${result.files.length} файлов · ${(result.blob.size/1024/1024).toFixed(2)} MB`;
      }catch(e){if(e.name!=='AbortError'&&$('#export-progress'))$('#export-progress').textContent=e.message;}
      finally{busy=false;if($('#start-export'))$('#start-export').disabled=false;}
    };
  }
  return {brief,newProject,clipSettings,addBone,renameBone,renameProject,workflow,sources,export:exportDialog};
}
