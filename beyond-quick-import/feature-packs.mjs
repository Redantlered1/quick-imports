// Keep the section heading out of saved documents.
export const sections=new WeakMap();
const packsInOrder=["dnd5e.monsterfeatures24","dnd5e.monsterfeatures"];
const key=s=>s.toLowerCase().replace(/’/g,"'").replace(/\s+/g," ").trim()
 .replace(/\s*\((?:recharge\b|costs? \d+ actions?|\d+\s*\/\s*day\b)[^)]*\)$/,"").trim();
const targets=(target,value=1)=>({targets:[{type:"attribute",target,value:String(value)}]});
const limited=()=>({targets:[{type:"itemUses",target:"",value:"1"}]});

// Read only the official system packs. Cache the selected sources for one preview and save.
export async function findFeatures(items,packs){
 const found=new Map(),needed=new Set(items.map(i=>key(i.name)));
 for(const id of packsInOrder){
 if(!needed.size)break;
 const pack=packs.get(id);
 if(!pack?.visible||pack.documentName!=="Item")continue;
 try{
 const rows=new Map();
 for(const row of (await pack.getIndex()).values()){
 if(!["feat","weapon"].includes(row.type))continue;
 const k=key(row.name);
 if(needed.has(k))rows.set(k,rows.has(k)?null:row);
 }
 for(const [k,row] of rows){
 if(!row)continue;
 try{
 const doc=await pack.getDocument(row._id);
 if(!doc)continue;
 found.set(k,doc.toObject());needed.delete(k);
 }catch(e){console.warn("Quick Imports | Feature unavailable",k,e)}
 }
 }catch(e){console.warn("Quick Imports | Feature index unavailable",id,e)}
 }
 return found;
}

function apply(item,source,resources,uid){
 const k=key(item.name),system=item.system;
 const acts=Object.values(system.activities);
 const templates=Object.values(source.system.activities??{});
 if(source.img&&!item.img)item.img=source.img;
 // Preserve custom activities, damage, effects, links, templates and flags.
 if(/^(?:multiattack|parry|shield charge|(?:innate )?spellcasting)$/.test(k))return "custom";
 const group=sections.get(item);
 const text=system.description.value.replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim();
 const daily=item.name.match(/\((\d+)\s*\/\s*day\)/i)?.[1];
 const resistance=k==="legendary resistance";
 if(daily&&!resistance&&!system.uses)system.uses={max:daily,spent:0,recovery:[{period:"day",type:"recoverAll"}]};
 const consumption=()=>{
 if(resistance&&resources.legres?.max)return targets("resources.legres.value");
 if(group==="legendary"&&resources.legact?.max)return targets("resources.legact.value",item.name.match(/costs? (\d+) actions?/i)?.[1]);
 if(system.uses?.max)return limited();
 return {targets:[]};
 };
 if(acts.length){
 let matched=false;
 for(const act of acts){
 const t=templates.find(t=>t.type===act.type);
 if(!t)continue;
 if(t.img)act.img=t.img;
 if(t.duration?.units==="inst"&&!act.duration)act.duration={units:"inst"};
 if(act.activation.type!=="special"&&!act.consumption)act.consumption=consumption();
 matched=true;
 }
 return matched?"matched":"icon";
 }
 if(templates.length!==1)return "icon";
 const t=templates[0];
 if(!["utility","heal"].includes(t.type))return "icon";
 if(resistance&&!resources.legres?.max)return "icon";
 if(group==="passive"&&t.activation?.type!=="special")return "icon";
 const id=uid();
 const act={_id:id,type:t.type,name:item.name,activation:{type:group==="passive"?"special":group,value:1},
 consumption:consumption(),duration:{units:"inst"}};
 if(t.img)act.img=t.img;
 if(t.range?.units==="self")act.range={units:"self"};
 if(t.target?.affects?.type==="self")act.target={affects:{type:"self"}};
 const trigger=text.match(/\bTrigger:\s*(.*?)(?:\s*Response:|$)/i)?.[1];
 if(trigger)act.activation.condition=trigger;
 else if(resistance)act.activation.condition="fails a saving throw";
 if(t.type==="heal"){
 const amount=text.match(/\bregains?\s+(?:\d+\s*\()?(\d+d\d+(?:\s*[+-]\s*\d+)?|\d+)\)?\s+hit points?\b/i);
 if(!amount)return "icon";
 act.healing={types:["healing"],custom:{enabled:true,formula:amount[1]}};
 }else{
 if(t.roll?.formula)return "icon";
 act.roll={prompt:false,visible:false,formula:"",name:""};
 if(t.range?.units==="ft"){
 const distance=text.match(/\b(?:up to|within|range)\s+(\d+)\s*(?:feet|ft)\b/i)?.[1];
 if(distance)act.range={units:"ft",value:distance};
 }
 }
 system.activities[id]=act;
 return "native";
}

export function applyFeatures(data,sources,uid){
 const results=new Map();
 for(const item of data.items){
 if(item.type!=="feat")continue;
 const source=sources.get(key(item.name));
 if(!source)continue;
 try{results.set(item,apply(item,source,data.system.resources,uid))}
 catch(e){console.warn("Quick Imports | Keeping parsed feature",item.name,e)}
 }
 return results;
}
