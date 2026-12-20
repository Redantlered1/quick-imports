import assert from "node:assert/strict";
import {monster,basics} from "../beyond-quick-import/monster.mjs";
const block=std=> 'Guard\nMedium Humanoid, Neutral\nAC 15\nHP 30\nSpeed 30 ft.\nStr 12 Dex 14 Con 14 Int 10 Wis 12 Cha 10\nCR 3\nActions\nMultiattack. The guard makes three attacks, using Scimitar and Pistol in any combination.\nScimitar. Melee Attack Roll: +5, reach 5 ft. Hit: 6 (1d6 + 3) Slashing damage.\nPistol. Ranged Attack Roll: +5, range 30/90 ft. Hit: 8 (1d10 + 3) Piercing damage.\nReactions\nParry. Trigger: The guard is hit by a melee attack roll while holding a weapon. Response: The guard adds '+std+' to its AC against that attack.';
for(const value of [2,4]){
 let i=0;
 const s=block(value),items=monster(s,basics(s),()=>String(++i).padStart(16,'0')).items;
 const [m,a,b,p]=items;
 const activity=x=>Object.values(x.system.activities)[0];
 assert.equal(activity(p).activation.condition,"hit by a melee attack roll while holding a weapon");
 assert.equal(activity(p).roll.formula,String(value));
 assert.equal(activity(p).activation.type,"reaction");
 assert.equal(activity(m).activation.type,"action");
 assert.equal(activity(m).type,"utility");
 assert.match(m.system.description.value,/three attacks/);
 for(const attack of [a,b]){
 assert(attack._id);
 assert.equal(activity(attack).type,"attack");
 assert(m.system.description.value.includes("[[/item ."+attack._id+"]]"));
 }
}
