import {packKey} from "./storage.mjs";
const parent="quick-imports-art";
export const imageDir=parent+"/imgs";
const legacy=/^\/?(?:Data\/)?modules\/beyond-quick-imports?\/imgs\/([^/]+)$/i;
const picker=()=>foundry.applications.apps.FilePicker.implementation;
let creating;
export function ensureImages(){
 return creating??=(async()=>{
 const api=picker();
 for(const path of [parent,imageDir]){
 try{await api.browse("data",path)}
 catch{
 try{await api.createDirectory("data",path)}
 catch{await api.browse("data",path)} // Another GM may have just created it.
 }
 }
 })().finally(()=>{creating=null});
}
if(globalThis.Hooks)Hooks.once("ready",async()=>{
 if(!game.user.isGM||game.users?.activeGM?.id&&game.users.activeGM.id!==game.user.id)return;
 try{await ensureImages()}
 catch(e){console.warn("Quick Imports | Artwork folder",e);ui.notifications.warn("Quick Imports could not prepare Data/"+imageDir+". Check file permissions.",{permanent:true})}
});
function filename(s){
 try{return decodeURIComponent(s)}catch{return s}
}
async function inventory(){
 await ensureImages();
 const {files}=await picker().browse("data",imageDir);
 const paths=new Map();
 for(const file of files){
 const path=file.replace(/^\/?(?:Data\/)?/i,"");
 if(!path.startsWith(imageDir+"/"))continue;
 const name=filename(path.slice(imageDir.length+1));
 if(!/[.](png|jpe?g|webp|avif|gif|svg)$/i.test(name)||/[\\/]/.test(name))continue;
 paths.set(name,path);
 }
 return paths;
}
export async function durablePath(path){
 const match=path.match(legacy);
 if(!match)return path;
 const restored=(await inventory()).get(filename(match[1]));
 if(!restored)throw Error("Copy "+match[1]+" into Data/"+imageDir+"/ first, or paste the picture again.");
 return restored;
}
export async function repairImages(){
 if(!game.user.isGM)throw Error("GM access required.");
 const files=await inventory(),missing=new Set(),world=[],stored=[],scenes=[];
 function patch(doc,keys){
 const changes={};
 for(const field of keys){
 const value=field.split(".").reduce((v,k)=>v?.[k],doc);
 const match=typeof value==="string"&&value.match(legacy);
 if(!match)continue;
 const name=filename(match[1]);
 if(files.has(name))changes[field]=files.get(name);
 else missing.add(name);
 }
 if(Object.keys(changes).length)return {_id:doc.id,...changes};
 }
 const actorFields=["img","prototypeToken.texture.src","prototypeToken.ring.subject.texture"];
 for(const doc of game.actors.values()){
 const change=patch(doc,actorFields);
 if(change)world.push(change);
 }
 const pack=game.packs.get(packKey(true));
 if(pack){
 const index=await pack.getIndex({fields:actorFields});
 for(const row of index.values()){
 if(!patch(row,actorFields))continue;
 const doc=await pack.getDocument(row._id);
 if(!doc)continue;
 const change=patch(doc,actorFields);
 if(change)stored.push(change);
 }
 }
 for(const scene of game.scenes.values()){
 const changes=Array.from(scene.tokens.values(),t=>patch(t,["texture.src","ring.subject.texture","delta.img"])).filter(Boolean);
 if(changes.length)scenes.push({scene,changes});
 }
 const tokens=scenes.reduce((n,s)=>n+s.changes.length,0);
 const note=(pack?"":" Monster pack unavailable.")+(missing.size?" Missing files left unchanged ("+missing.size+"): "+[...missing].slice(0,8).join(", "):"");
 if(!world.length&&!stored.length&&!tokens)return "No matching links to repair. Copy old images into Data/"+imageDir+"/ with their original filenames."+note;
 const counts=world.length+" world actors, "+stored.length+" pack entries and "+tokens+" placed tokens";
 if(!confirm("Relink artwork by filename in "+counts+" to Data/"+imageDir+"/?"+note))return "Repair cancelled.";
 if(stored.length){
 const locked=pack.locked;
 if(locked)await pack.configure({locked:false});
 try{await Actor.updateDocuments(stored,{pack:pack.collection})}
 finally{if(locked)await pack.configure({locked:true})}
 }
 if(world.length)await Actor.updateDocuments(world);
 for(const {scene,changes} of scenes)await scene.updateEmbeddedDocuments("Token",changes);
 return "Processed "+counts+"."+note;
}
