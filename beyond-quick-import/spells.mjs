// Preserve the Spellcasting feature and add independent, native spell items.
const key=s=>s.trim().replace(/[’‘]/g,"'").replace(/\s+/g," ").toLowerCase();
export function spellPlan(text){
 const ability=text.match(/(?:using\s+|spellcasting ability is\s+)(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma)\b/i)?.[1]?.slice(0,3).toLowerCase();
 const dc=text.match(/spell save DC\s*(\d+)/i)?.[1];
 const spells=new Map();
 let active=false,group=null;
 for(const line of text.split("\n").map(s=>s.trim()).filter(Boolean)){
 if(/^(?:Innate )?Spellcasting\b/i.test(line))active=true;
 if(!active)continue;
 const m=line.match(/^(at will|(\d+)\s*\/\s*day(\s+each)?)\s*:\s*(.*)$/i);
 if(m)group={uses:Number(m[2]||0),each:!!m[3]};
 else if(/^(?:bonus actions|actions|reactions|legendary actions|habitat|environment|treasure)\b|^[^:]{1,80}[.:]/i.test(line))group=null;
 if(!group)continue;
 const list=(m?m[4]:line).replace(/\([^)]*\)/g,v=>v.replaceAll(",",";")).split(",");
 for(const entry of list){
 const name=entry.replace(/\([^)]*\)/g,"").replace(/^[\s•*-]+|[.*;\s]+$/g,"").trim();
 if(!name||name.length>80)continue;
 const level=Number(entry.match(/\blevel\s+([1-9])\b/i)?.[1]||0);
 spells.set(key(name),{name,level,uses:group.uses,shared:group.uses>0&&!group.each&&list.length>1});
 }
 }
 return {ability,dc,spells:[...spells.values()]};
}
function prepare(doc,spec,plan){
 const {name,type,img,system,effects,flags={}}=doc.toObject();
 const acts=Object.values(system.activities??{});
 if(type!=="spell"||!acts.length)return;
 const casts=acts.filter(a=>a.consumption?.spellSlot!==false);
 if(!casts.length)casts.push(acts[0]);
 const daily=spec.uses>0;
 system.method=daily?"innate":"atwill";
 system.prepared=2;
 if(plan.ability)system.ability=plan.ability;
 system.uses={spent:0,max:daily?String(spec.uses):"",recovery:daily?[{period:"day",type:"recoverAll"}]:[]};
 for(const a of casts){
 a.consumption??={};
 a.consumption.spellSlot=false;
 a.consumption.targets=[...(a.consumption.targets??[]).filter(t=>!["itemUses","spellSlots"].includes(t.type)),
 ...(daily?[{type:"itemUses",target:"",value:"1"}]:[])];
 if(plan.dc&&a.save?.dc) a.save.dc={calculation:"",formula:plan.dc};
 }
 if(spec.level>system.level){
 flags.dnd5e??={};
 flags.dnd5e.spellLevel={base:system.level,value:spec.level};
 }
 return {name,type,img,system,effects,flags};
}
export async function attachSpells(data,plan,packs){
 const pending=new Map(plan.spells.map(s=>[key(s.name),s]));
 if(!pending.size)return [];
 if(plan.ability)data.system.attributes.spellcasting=plan.ability;
 const order=p=>p.collection==="dnd5e.spells24"?0:p.collection==="dnd5e.spells"?1:2;
 for(const pack of [...packs.values()].filter(p=>p.visible&&p.documentName==="Item").sort((a,b)=>order(a)-order(b))){
 if(!pending.size)break;
 try{
 const index=await pack.getIndex();
 for(const row of index.values()){
 if(row.type!=="spell")continue;
 const id=key(row.name),spec=pending.get(id);
 if(!spec||spec.shared)continue;
 try{
 const item=prepare(await pack.getDocument(row._id),spec,plan);
 if(item){data.items.push(item);pending.delete(id)}
 }catch(e){console.warn("Quick Imports | Spell unavailable",row.name,e)}
 }
 }catch(e){console.warn("Quick Imports | Unreadable spell source",pack.collection,e)}
 }
 return [...pending.values()].map(s=>s.name+(s.shared?" (shared limit)":""));
}
