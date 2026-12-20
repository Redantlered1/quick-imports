import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {monster,basics} from "../beyond-quick-import/monster.mjs";
import {findFeatures,applyFeatures} from "../beyond-quick-import/feature-packs.mjs";
const block='Test Drake\nLarge Dragon, Neutral\nAC 15\nHP 100\nSpeed 30 ft.\nStr 15 Dex 12 Con 14 Int 13 Wis 12 Cha 12\nCR 6\nTraits\nRegeneration. The drake regains 27 Hit Points at the start of its turn.\nLegendary Resistance (2/Day). The drake can choose to succeed.\nActions\nBite. Melee Attack Roll: +7, reach 10 ft. Hit: 13 (2d8 + 4) Fire damage.\nTeleport (Recharge 5-6). The drake teleports up to 60 feet.\nBonus Actions\nRampage (3/Day). The drake moves.\nReactions\nParry. Trigger: The drake is hit. Response: The drake adds 4 to its AC.';
let n=0;
const uid=()=>String(++n).padStart(16,"0");
const actor=monster(block,basics(block),uid);
const samples=process.argv[2]?JSON.parse(readFileSync(process.argv[2])):["Regeneration","Legendary Resistance","Bite","Teleport","Rampage","Parry"].map((name,i)=>({
 name,type:"feat",img:"icons/test.webp",system:{activities:{id:{type:["heal","utility","attack","utility","utility","utility"][i],range:{units:i===3?"ft":"self"},activation:{type:"special"}}}}
}));
function pack(data){
 return {visible:true,documentName:"Item",getIndex:async()=>data.map((x,_id)=>({...x,_id})),getDocument:async i=>({toObject:()=>structuredClone(data[i])})};
}
const packs=new Map([["dnd5e.monsterfeatures24",pack(samples.filter(x=>x.name!=="Bite"))],["dnd5e.monsterfeatures",pack(samples)]]);
assert.equal((await findFeatures(actor.items,new Map())).size,0);
const matches=await findFeatures(actor.items,packs);
assert.equal(matches.size,6);
applyFeatures(actor,matches,uid);
const [heal,lr,bite,tp,run,parry]=actor.items.map(x=>Object.values(x.system.activities)[0]);
assert.equal(heal.healing.custom.formula,"27");
assert.equal(lr.consumption.targets[0].target,"resources.legres.value");
assert.equal(actor.system.resources.legres.max,2);
assert.equal(bite.attack.bonus,"+7");
assert.equal(bite.damage.parts[0].denomination,8);
assert.equal(tp.range.value,"60");
assert.equal(tp.activation.type,"action");
assert.equal(tp.consumption.targets[0].type,"itemUses");
assert.equal(actor.items[3].system.uses.recovery[0].formula,"5");
assert.equal(actor.items[4].system.uses.max,"3");
assert.equal(run.activation.type,"bonus");
assert.equal(parry.roll.formula,"4");
