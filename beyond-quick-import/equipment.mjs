const normalize=s=>s.trim().replace(/\s+/g," ").replace(/[’‘]/g,"'").toLowerCase();
const weaponAttack=item=>Object.values(item.system.activities??{}).find(a=>a.type==="attack"&&a.attack?.type?.classification==="weapon");
const attackName=item=>normalize(item.name.replace(/\s*\((?:recharge|\d+\s*\/\s*day)[^)]*\)$/i,""));
function gearList(text){
 const line=text.match(/^Gear\b[ \t]*:?[ \t]*(?:\r?\n[ \t]*)?([^\r\n]+)/im)?.[1]??"";
 return line.split(/[,;]|\s+and\s+/i).map(s=>s.trim().replace(/\.$/,"")).filter(Boolean).map(s=>{
 const qty=s.match(/(?:^(\d+)\s+|\s*\((\d+)\)$)/);
 const name=s.replace(/^\d+\s+|\s*\(\d+\)$/g,"").trim();
 return {name,key:normalize(name),qty:Number(qty?.[1]??qty?.[2])||1};
 });
}
function aliases(k){
 const result=[k];
 if(k.endsWith("s"))result.push(k.slice(0,-1));
 if(k.endsWith("es"))result.push(k.slice(0,-2));
 return result;
}
export async function findEquipment(text,items,packs){
 const gear=gearList(text),sources=new Map();
 const needed=new Set([...items.filter(weaponAttack).map(attackName),...gear.flatMap(g=>aliases(g.key))]);
 for(const id of ["dnd5e.equipment24","dnd5e.items"]){
 if(!needed.size)break;
 const pack=packs.get(id);
 if(!pack?.visible||pack.documentName!=="Item")continue;
 try{
 const rows=new Map();
 for(const row of (await pack.getIndex()).values()){
 if(!["weapon","equipment","tool","loot","consumable"].includes(row.type))continue;
 const k=normalize(row.name);
 if(needed.has(k))rows.set(k,rows.has(k)?null:row);
 }
 for(const [k,row] of rows){
 if(!row)continue;
 try{
 const doc=await pack.getDocument(row._id);
 if(!doc)continue;
 const source=doc.toObject();
 sources.set(k,{source,uuid:doc.uuid});needed.delete(k);
 }catch(e){console.warn("Quick Imports | Equipment unavailable",k,e)}
 }
 }catch(e){console.warn("Quick Imports | Equipment index unavailable",id,e)}
 }
 return {gear,sources};
}
function physical(entry,quantity){
 const {name,type,img,system}=structuredClone(entry.source);
 system.quantity=quantity;
 system.properties=[...new Set([...(system.properties??[]),"gear"])];
 if(type==="weapon")system.equipped=true;
 // Printed AC already accounts for worn armor and shields.
 if(type==="equipment")system.equipped=false;
 return {name,type,img,system,...(entry.uuid?{_stats:{compendiumSource:entry.uuid}}:{})};
}
export function applyEquipment(data,{gear,sources}){
 const quantities=new Map(),missing=[],used=new Set(),added=[];
 for(const g of gear){
 const k=aliases(g.key).find(a=>sources.has(a));
 if(!k){missing.push(g.name);continue}
 quantities.set(k,(quantities.get(k)??0)+g.qty);
 }
 for(const item of data.items){
 if(item.type!=="feat")continue;
 const attack=weaponAttack(item);
 if(!attack?.damage?.parts?.length)continue;
 const k=attackName(item),entry=sources.get(k);
 if(entry?.source.type!=="weapon"||used.has(k))continue;
 const weapon=physical(entry,quantities.get(k)??1);
 const sys=weapon.system;
 // Keep the embedded ID for Multiattack, and keep the parsed follow-up saves.
 sys.activities=item.system.activities;
 sys.description=item.system.description;
 if(item.system.uses)sys.uses=item.system.uses;
 const text=sys.description.value;
 const reach=text.match(/\breach\s+(\d+)\s*(?:ft|feet)/i);
 const range=text.match(/\brange\s+(\d+)(?:\s*\/\s*(\d+))?\s*(?:ft|feet)/i);
 sys.range??={};
 if(reach)sys.range.reach=Number(reach[1]);
 if(range)Object.assign(sys.range,{value:Number(range[1]),long:range[2]?Number(range[2]):null,units:"ft"});
 if(reach||range)attack.range={override:false,units:"ft",value:range?.[1]??reach[1]};
 attack.damage.includeBase=false;
 Object.assign(item,weapon,{name:item.name});
 used.add(k);added.push(item);
 }
 for(const [k,qty] of quantities){
 if(used.has(k))continue;
 const entry=sources.get(k);
 if(data.items.some(i=>attackName(i)===k)){missing.push(entry.source.name);continue}
 const item=physical(entry,qty);
 data.items.push(item);added.push(item);
 }
 return {added,missing};
}
