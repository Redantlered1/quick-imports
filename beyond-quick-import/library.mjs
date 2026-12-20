import {imageDir} from "./image-storage.mjs";
import {packKey,packName} from "./storage.mjs";

export function portraitPath(input){
 const path=input.trim();
 if(!path)return "";
 if(/^https:\/\//i.test(path))return path;
 if(/^(?:[a-z]+:|\/\/)/i.test(path)||/[<>\\]/.test(path)||path.split("/").some(x=>x===".."||x==="."))throw Error("Use a filename, Foundry path or direct HTTPS URL.");
 return path.includes("/")?path.replace(/^\/?Data\//i,""):imageDir+"/"+path;
}

export function libraryPanel(dialog,npc){
 const pack=game.packs.get(packKey(npc)),title=packName(npc);
 const panel=document.createElement("div");
 panel.style.cssText="border:1px solid #657286;border-radius:5px;padding:9px;line-height:1.45";
 dialog.querySelector("strong").after(panel);
 const info=document.createElement("div");info.setAttribute("role","status");panel.append(info);
 if(!pack){
 const lib=game.modules?.get("quick-imports-library");
 info.style.color="#ffcd91";
 info.textContent=!lib?"Library not installed or not detected. Check Data/modules/quick-imports-library/module.json and restart Foundry.":!lib.active?"Library disabled. Enable Quick Imports - Library in Manage Modules.":title+" is missing. Check the library module and restart Foundry.";
 return;
 }
 panel.insertAdjacentHTML("beforeend",'<details><summary style="cursor:pointer">Browse saved entries</summary><button type="button">Open pack and close importer</button><input type="search" placeholder="Filter by name" aria-label="Filter library"><div style="max-height:185px;overflow:auto"></div></details>');
 const details=panel.querySelector("details"),filter=panel.querySelector("input"),list=details.lastElementChild;
 let entries=[];
 function populate(){
 list.replaceChildren();
 const found=entries.filter(x=>x.name.toLowerCase().includes(filter.value.toLowerCase()));
 if(!found.length)list.textContent=entries.length?"No matching entry.":"No entries in this pack.";
 for(const x of found){
 const b=document.createElement("button");b.type="button";b.textContent=x.name;
 b.style.cssText="width:100%;color:white;background:#343f50;justify-content:flex-start";
 b.onclick=async()=>{
 try{
 const doc=await pack.getDocument(x._id);
 if(!doc?.sheet)throw Error("Could not open that entry.");
 await doc.sheet.render(true);dialog.close();
 }catch(e){info.textContent=e.message}
 };
 list.append(b);
 }
 }
 async function refresh(){
 info.textContent=title+" · Checking…";
 try{
 const index=await pack.getIndex();
 entries=Array.from(index.values()).sort((a,b)=>a.name.localeCompare(b.name));
 info.textContent=title+" · "+entries.length+" saved";
 if(details.open)populate();
 }catch(e){info.textContent="Pack detected. Index unavailable. "+e.message}
 }
 filter.oninput=populate;
 details.ontoggle=()=>{if(details.open)refresh()};
 panel.querySelector("button").onclick=async()=>{
 try{await pack.render(true);dialog.close()}catch(e){info.textContent="Use the list below. "+e.message}
 };
 refresh();
}
