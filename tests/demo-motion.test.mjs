import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createDemo} from '../js/core/demo.js';
import {poseAt} from '../js/core/animation.js';

const fixtures={
  template:createDemo,
  'shipped project':()=>JSON.parse(readFileSync(new URL('../library/miko-courier.json',import.meta.url),'utf8')),
};
for(const [source,load] of Object.entries(fixtures))for(const id of ['walk','run','jump']){
  test(`${source}: right-facing courier knees bend forward throughout ${id}`,()=>{
    const project=load(),clip=project.animations.find(a=>a.id===id);
    const bent={front:0,back:0};
    for(let i=0;i<=120;i++){
      const time=clip.duration*i/120,pose=poseAt(project,id,time,{wrap:false});
      for(const side of ['front','back']){
        const hip=pose.bones[`leg-${side}`].origin;
        const knee=pose.bones[`shin-${side}`].origin;
        const ankle=pose.bones[`shin-${side}`].end;
        // In screen coordinates (+Y down), positive signed area places the knee
        // on the forward/right side of the hip-to-ankle chord.
        const area=(knee.x-hip.x)*(ankle.y-knee.y)-(knee.y-hip.y)*(ankle.x-knee.x);
        assert.ok(area>=-1e-6,`${id} ${side} t=${time.toFixed(3)}: backward knee, signed area=${area.toFixed(2)}`);
        if(area>10)bent[side]++;
      }
    }
    assert.ok(bent.front>10&&bent.back>10,'Both knees should actually flex during the movement.');
  });
}
