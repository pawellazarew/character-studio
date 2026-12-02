import {applyCourierMotion} from './courier-motion.js';
const ink='#263a3c',gold='#e5a943',ochre='#c48330',teal='#337c77',dark='#285751',skin='#efc18e';
const path=(commands,fill,stroke=ink,lineWidth=1.7)=>({type:'path',commands,fill,stroke,lineWidth});
const ellipse=(x,y,rx,ry,fill,stroke=ink,lineWidth=1.5)=>({type:'ellipse',x,y,rx,ry,fill,stroke,lineWidth});
const rect=(x,y,width,height,fill,radius=0,stroke=ink)=>({type:'rect',x,y,width,height,fill,radius,stroke,lineWidth:1.5});
const vector=(...shapes)=>({kind:'vector',shapes});

export function createDemo({id='miko-courier',name='Мико · лесной курьер'}={}) {
  const bones=[];
  const bone=(id,name,parent,x,y,rotation,length)=>bones.push({id,name,parent,x,y,rotation,length,scaleX:1,scaleY:1});
  bone('root','Опора',null,160,270,0,0);
  bone('hips','Таз','root',0,-79,0,0);
  bone('body','Корпус','hips',0,0,-90,51);
  bone('head','Голова','body',54,0,90,0);
  bone('arm-back','Плечо · дальнее','body',40,-24,175,32);
  bone('hand-back','Предплечье · дальнее','arm-back',32,0,-12,29);
  bone('arm-front','Плечо · ближнее','body',40,24,175,32);
  bone('hand-front','Предплечье · ближнее','arm-front',32,0,-12,29);
  bone('leg-back','Бедро · дальнее','hips',-10,0,90,37);
  bone('shin-back','Голень · дальняя','leg-back',37,0,0,35);
  bone('leg-front','Бедро · ближнее','hips',10,0,90,37);
  bone('shin-front','Голень · ближняя','leg-front',37,0,0,35);
  bone('foot-back','Стопа · дальняя','shin-back',35,0,-90,24);
  bone('foot-front','Стопа · ближняя','shin-front',35,0,-90,24);
  bone('weapon','Хват оружия','hand-front',29,0,47,0);
  bone('scarf','Шарф','body',49,-12,140,42);
  const head=vector(
    path([['M',-24,-8],['Q',-31,-30,-12,-42],['Q',10,-53,28,-29],['L',31,1],['Q',5,17,-24,-8],['Z']],teal),
    ellipse(2,-15,22,25,skin),
    path([['M',-24,-20],['Q',-20,-52,7,-46],['Q',31,-44,34,-24],['Q',11,-30,-12,-18],['Z']],teal),
    path([['M',-26,-18],['Q',4,-34,37,-24],['L',40,-19],['Q',7,-20,-23,-11],['Z']],dark),
    path([['M',-20,-6],['Q',-24,15,-10,13],['L',-10,-8],['Z']],dark),
    ellipse(-17,-5,5,7,skin),ellipse(11,-2,4,2,'#d79b79','none'),
    path([['M',20,3],['Q',15,8,9,4]],'none',ink,1.3)
  );
  const attachments={
    shadow:vector(ellipse(0,0,38,5,'#293d3c','none')),
    thigh:vector(path([['M',-8,-9],['Q',10,-14,36,-9],['L',39,9],['Q',13,13,-8,9],['Z']],teal)),
    'thigh-back':vector(path([['M',-8,-9],['Q',10,-14,36,-9],['L',39,9],['Q',13,13,-8,9],['Z']],dark)),
    shin:vector(path([['M',-2,-8],['L',30,-8],['Q',37,-7,36,0],['L',35,8],['L',-2,8],['Z']],'#394a46'),rect(23,-9,5,18,'#b47b4d',1)),
    'shin-back':vector(path([['M',-2,-8],['L',30,-8],['Q',37,-7,36,0],['L',35,8],['L',-2,8],['Z']],'#293c3b'),rect(23,-9,5,18,'#91673f',1)),
    boot:vector(path([['M',-9,-7],['L',7,-7],['Q',11,-2,21,0],['Q',26,1,24,7],['L',-10,7],['Z']],'#394a46'),path([['M',-10,7],['L',24,7]],'none','#152f31',1.7)),
    'boot-back':vector(path([['M',-9,-7],['L',7,-7],['Q',11,-2,21,0],['Q',26,1,24,7],['L',-10,7],['Z']],'#293c3b'),path([['M',-10,7],['L',24,7]],'none','#152f31',1.7)),
    torso:vector(path([['M',-12,-29],['L',42,-23],['Q',61,-16,56,0],['Q',61,16,42,23],['L',-12,31],['Q',-6,8,-12,-29],['Z']],gold),path([['M',-12,-29],['L',-6,-2],['L',-12,31],['L',-1,29],['L',9,0],['L',1,-28],['Z']],ochre,'none'),path([['M',-1,-18],['L',43,14]],'none','#6c5438',7),path([['M',-1,-18],['L',43,14]],'none','#946e42',4),ellipse(40,14,2.5,2.5,'#e9cc7e','none')),
    backpack:vector(rect(0,-34,44,25,'#986740',8),rect(2,-35,12,26,'#b78653',3),path([['M',17,-34],['L',20,-9]],'none','#654a36',2)),
    sleeve:vector(path([['M',-6,-12],['Q',12,-16,33,-10],['L',33,10],['Q',12,16,-6,12],['Z']],gold),rect(25,-11,8,22,ochre,2)),
    'sleeve-back':vector(path([['M',-6,-12],['Q',12,-16,33,-10],['L',33,10],['Q',12,16,-6,12],['Z']],ochre)),
    forearm:vector(rect(-2,-7,28,14,teal,6),ellipse(29,0,9,8,'#c28b51')),
    'forearm-back':vector(rect(-2,-7,28,14,dark,6),ellipse(29,0,9,8,'#a97445')),
    head,
    face:vector(ellipse(5,-14,2,3.6,ink,'none'),ellipse(20,-15,2,3.6,ink,'none')),
    blink:vector(path([['M',2,-13],['L',8,-13]],'none',ink,2),path([['M',17,-14],['L',23,-14]],'none',ink,2)),
    scarf:vector(path([['M',-4,-9],['Q',13,-12,38,-4],['L',43,3],['L',36,7],['Q',14,2,-4,9],['Z']],'#c66342'),path([['M',28,-3],['L',36,3]],'none','#e19760',1)),
    bag:vector(rect(-4,14,27,27,'#9d633d',5),path([['M',-4,16],['L',22,16],['L',17,29],['L',3,29],['Z']],'#ba8050'),rect(7,25,5,7,'#edc265',1)),
    sword:vector(path([['M',31,-1],['L',28,-59],['L',34,-70],['L',40,-59],['L',37,-1],['Z']],'#dce5dc'),path([['M',34,-67],['L',34,-3]],'none','#83aaa7',1),rect(23,-7,22,4,gold,1),rect(30,-2,8,14,'#875c3e',2))
  };
  const slots=[];
  const slot=(id,bone,attachment,z,opacity=1)=>slots.push({id,name:id,bone,attachment,z,opacity,visible:true});
  slot('shadow','root','shadow',-20,0.12);slot('pack','body','backpack',-10);
  slot('back-thigh','leg-back','thigh-back',-9);slot('back-shin','shin-back','shin-back',-8);slot('back-boot','foot-back','boot-back',-7.9);
  slot('back-sleeve','arm-back','sleeve-back',-7);slot('back-hand','hand-back','forearm-back',-6);
  slot('front-thigh','leg-front','thigh',-5);slot('front-shin','shin-front','shin',-4);slot('front-boot','foot-front','boot',-3.9);
  slot('coat','body','torso',0);slot('scarf','scarf','scarf',1);slot('head','head','head',3);slot('eyes','head','face',4);
  slot('bag','body','bag',5);slot('front-sleeve','arm-front','sleeve',6);slot('weapon','weapon','sword',7,0);slot('front-hand','hand-front','forearm',8);
  const p={format:'character-studio',version:1,id,name,description:'Любопытный курьер с большой сумкой и ещё большим маршрутом.',pixelArt:false,
    canvas:{width:320,height:320,pivotX:0.5,pivotY:270/320},bones,slots,attachments,animations:[],
    brief:{role:'Лесной курьер',personality:'Любопытный, собранный и немного торопливый',style:'Рисованный, тёплая палитра, чёткий силуэт',view:'Сбоку / три четверти',gameSize:'96 px по высоте',movements:'idle, walk, run, jump, attack'},
    workflow:{stage:'animation',selectedVariant:'demo',notes:'Авторский векторный пример для знакомства со студией.'}};
  // Center the weapon's grip on its own wrist joint.
  for(const shape of p.attachments.sword.shapes){
    if(shape.type==='path')for(const command of shape.commands)for(let i=1;i<command.length;i+=2){command[i]-=34;command[i+1]-=5;}
    else{shape.x=(shape.x||0)-34;shape.y=(shape.y||0)-5;}
  }
  return applyCourierMotion(p);
}
