const moduleId="beyond-quick-import";
export const packKey=npc=>"quick-imports-library."+(npc?"monster":"items");
export const packName=npc=>"Quick Imports - "+(npc?"Monster":"Items");
const normalized=x=>String(x??"").trim().toLowerCase();
const monsterId=x=>x.flags?.[moduleId]?.url?.match(/\/monsters\/(\d+)(?=[-/?#]|$)/i)?.[1];
async function existingMonster(pack,index,data){
 const id=monsterId(data);
 const rows=Array.from(index.values()).filter(x=>x.type==="npc"&&
 (normalized(x.name)===normalized(data.name)||(id&&monsterId(x)===id)));
 if(!rows.length)return null;
 if(rows.length!==1)throw Error("Multiple monsters match the name or link. Resolve the duplicate entries in Quick Imports - Monster first.");
 if(id&&monsterId(rows[0])&&id!==monsterId(rows[0]))throw Error("That name belongs to a different D&D Beyond monster. Give this version a distinct name.");
 const doc=await pack.getDocument(rows[0]._id);
 if(doc?.type!=="npc")throw Error("Could not load the matching monster. Refresh the pack and retry.");
 return doc;
}
function replacement(doc,copy,artOnly){
 const old=doc.toObject();
 if(artOnly){
 const patch={img:copy.img};
 if(copy.prototypeToken?.texture?.src===copy.img){
 patch["prototypeToken.texture.src"]=copy.img;
 patch["prototypeToken.randomImg"]=false;
 if(old.prototypeToken?.ring?.subject?.texture)patch["prototypeToken.ring.subject.texture"]=null;
 }
 return patch;
 }
 copy.flags={...old.flags,...copy.flags};
 if(!copy.flags[moduleId]?.url&&old.flags?.[moduleId])copy.flags[moduleId]=old.flags[moduleId];
 if(!copy.img)copy.img=old.img;
 const prior=old.prototypeToken??{},next=copy.prototypeToken??{};
 copy.prototypeToken={...prior,...next,texture:{...prior.texture,...next.texture}};
 if(next.texture?.src&&!next.ring&&prior.ring?.subject?.texture){
 copy.prototypeToken.ring.subject.texture=null;
 }
 copy.items??=[];
 copy.effects??=[];
 for(const embedded of [...copy.items,...copy.effects])embedded._id??=foundry.utils.randomID();
 return copy;
}
export async function saveImport(data,npc,mode,progress=()=>{}){
 const artOnly=npc&&mode==="art";
 if(artOnly){if(!data.img)throw Error("Provide artwork first.");mode="pack"}
 if(!game.user.isGM||!["pack","world","both"].includes(mode))throw Error("Select a valid destination as GM.");
 const url=data.flags?.[moduleId]?.url;
 const duplicate=x=>normalized(x.name)===normalized(data.name)||(url&&url===x.flags?.[moduleId]?.url);
 const Doc=npc?Actor:Item,label=packName(npc);
 const results=[],failures=[],skipped=[];
 let stage="",world,stored;
 function step(text){stage=text;progress(text)}
 const failed=e=>(e?.duplicate?skipped:failures).push(stage+" — "+(e?.message??String(e)));
 if(mode!=="pack"){
 try{
 step("Checking world");
 if(Array.from((npc?game.actors:game.items).values()).some(duplicate))throw Object.assign(Error("Already in this world. No changes made."),{duplicate:true});
 step("Saving world copy");
 world=await Doc.create(foundry.utils.deepClone(data),{renderSheet:false,keepEmbeddedIds:true});
 if(!world)throw Error("Foundry cancelled creation. Check the document data.");
 results.push("world");
 }catch(e){failed(e)}
 }
 if(mode!=="world"){
 try{
 step("Checking "+label);
 const pack=game.packs.get(packKey(npc));
 if(!pack||pack.documentName!==(npc?"Actor":"Item"))throw Error("Enable Quick Imports - Library in Manage Modules or select World only.");
 const index=await pack.getIndex({fields:["type","flags."+moduleId+".url"]});
 const existing=npc?await existingMonster(pack,index,data):null;
 if(artOnly&&!existing)throw Error("No matching monster in the pack. Select Compendium only to create it first.");
 if(!npc&&Array.from(index.values()).some(duplicate))throw Object.assign(Error("Already in "+label+". Check Browse saved entries."),{duplicate:true});
 const locked=pack.locked;
 if(locked){step("Unlocking "+label);await pack.configure({locked:false})}
 try{
 const copy=foundry.utils.deepClone(data);
 if(existing){
 step("Updating "+existing.name);
 if(!artOnly&&folderLabel(existing.system?.details?.type)!==folderLabel(copy.system?.details?.type)&&folderLabel(copy.system?.details?.type)!=="Unclassified")copy.folder=await typeFolder(pack,copy);
 stored=await existing.update(replacement(existing,copy,artOnly),{pack:pack.collection,renderSheet:false,...(artOnly?{}:{diff:false,recursive:false})});
 if(!stored)throw Error("Foundry cancelled the update.");
 results.push(label+(artOnly?" (art updated)":" (updated)"));
 }else{
 if(npc){step("Preparing "+folderLabel(copy.system?.details?.type)+" folder");copy.folder=await typeFolder(pack,copy)}
 step("Saving to "+label);
 stored=await Doc.create(copy,{pack:pack.collection,renderSheet:false,keepEmbeddedIds:true});
 if(!stored)throw Error("Foundry cancelled creation. Check the pack permissions.");
 results.push(label);
 }
 }finally{
 if(locked)try{await pack.configure({locked:true})}catch{ui.notifications.warn("Please re-lock "+label+" in Compendium Packs.",{permanent:true})}
 }
 }catch(e){failed(e)}
 }
 if(!results.length||failures.length){
 progress(results.length?"Saved to "+results.join(" and "):"Import stopped");
 throw Error([...failures,...skipped].join("\n"));
 }
 ui.notifications.info(data.name+" saved to "+results.join(" and ")+"."+ (skipped.length?" "+skipped.join(" "):""));
 return world??stored;
}

export const creatureTypes="aberration beast celestial construct dragon elemental fey fiend giant humanoid monstrosity ooze plant undead".split(" ");
export function folderLabel(type){
 const key=normalized(type?.value??type);
 return creatureTypes.includes(key)?key[0].toUpperCase()+key.slice(1):"Unclassified";
}
async function typeFolder(pack,doc,cache=new Map()){
 const name=folderLabel(doc.system?.details?.type);
 if(cache.has(name))return cache.get(name);
 const existing=Array.from(pack.folders.values()).find(f=>!f.folder&&normalized(f.name)===normalized(name));
 const folder=existing??await Folder.create({name,type:"Actor",sorting:"a"},{pack:pack.collection,renderSheet:false});
 if(!folder?.id)throw Error("Could not create the "+name+" folder.");
 cache.set(name,folder.id);
 return folder.id;
}
export async function organize(){
 if(!game.user.isGM)throw Error("GM access required.");
 const pack=game.packs.get(packKey(true));
 if(!pack||pack.documentName!=="Actor")throw Error("Enable Quick Imports - Library first.");
 const index=await pack.getIndex({fields:["folder","type","system.details.type.value"]});
 const rows=Array.from(index.values()).filter(x=>x.type==="npc"&&!x.folder);
 if(!rows.length)return "No unfiled monsters in "+packName(true)+".";
 if(!confirm("Sort "+rows.length+" unfiled NPCs in "+packName(true)+" by creature type? Existing folders and world actors stay unchanged."))return "Sorting cancelled.";
 const locked=pack.locked,cache=new Map(),updates=[];
 if(locked)await pack.configure({locked:false});
 try{
 for(const row of rows){
 const doc=await pack.getDocument(row._id);
 if(!doc||doc.folder||doc.type!=="npc")continue;
 updates.push({_id:doc.id,folder:await typeFolder(pack,doc,cache)});
 }
 if(updates.length)await Actor.updateDocuments(updates,{pack:pack.collection});
 return "Sorted "+updates.length+" monsters into "+cache.size+" type folders.";
 }finally{
 if(locked)try{await pack.configure({locked:true})}catch{ui.notifications.warn("Please re-lock "+packName(true)+".",{permanent:true})}
 }
}
