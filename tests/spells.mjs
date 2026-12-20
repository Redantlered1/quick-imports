import assert from "node:assert/strict";
import {spellPlan,attachSpells} from "../beyond-quick-import/spells.mjs";
const plan=spellPlan(`Spellcasting. Using Intelligence as the spellcasting ability (spell save DC 14):
At Will: Flicker
1/Day Each: Bind (level 4 version), Shell (included in AC)`);
const data={system:{attributes:{}},items:[]};
const index=["Flicker","Bind","Shell"].map(name=>({_id:name,name,type:"spell"}));
const pack={documentName:"Item",visible:true,getIndex:async()=>index,
 getDocument:async name=>({toObject:()=>({name,type:"spell",system:{level:2,activities:{
 cast:{save:{dc:{calculation:"spellcasting"}}},study:{consumption:{spellSlot:false,targets:[]}}
 }}})})};
assert.deepEqual(await attachSpells(data,plan,[pack]),[]);
assert.equal(data.system.attributes.spellcasting,"int");
assert.equal(data.items.length,3);
assert.equal(data.items[0].system.method,"atwill");
assert.deepEqual(data.items[1].flags.dnd5e.spellLevel,{base:2,value:4});
for(const item of data.items.slice(1)){
 assert.equal(item.system.method,"innate");
 assert.equal(item.system.activities.cast.save.dc.formula,"14");
 assert.equal(item.system.activities.cast.consumption.targets[0].type,"itemUses");
 assert.equal(item.system.activities.study.consumption.targets.length,0);
 assert.equal(item.system.uses.recovery[0].period,"day");
}
assert.deepEqual(await attachSpells({system:{attributes:{}}},plan,[]),index.map(i=>i.name));
