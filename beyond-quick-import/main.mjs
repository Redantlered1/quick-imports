import {findEquipment,applyEquipment} from "./equipment.mjs";
import {repairImages,imageDir} from "./image-storage.mjs";
import {findFeatures,applyFeatures} from "./feature-packs.mjs";
import {spellPlan,attachSpells} from "./spells.mjs";
import {artwork,localizer,applyPortrait} from "./artwork.mjs";
import "./ability-hooks.mjs";
import {libraryPanel,portraitPath} from "./library.mjs";
import {packKey,packName,saveImport,organize,creatureTypes,folderLabel} from "./storage.mjs";
import "./charge.mjs";
import {plainBlock,basics as parse,monster,habitatText,habitat} from "./monster.mjs";
const id="beyond-quick-import";
export function link(value){
 const m=value.trim().match(/^https:\/\/(?:www\.)?dndbeyond\.com\/(monsters|magic-items|equipment)\/(\d+)(?:-([\w-]+))?\/?(?:[?#].*)?$/i);
 if(!m) throw Error("Paste a D&D Beyond monster, magic item or equipment detail URL.");
 return {npc:m[1].toLowerCase()==="monsters",number:m[2],name:(m[3]||"").replaceAll("-"," ").replace(/\b\w/g,c=>c.toUpperCase()),url:value.trim().split(/[?#]/)[0]};
}
export function openImport(npc){
 const d=document.createElement("dialog");
 d.style.cssText="width:500px;max-height:88vh;overflow:auto;background:#202530;color:#eee;padding:22px;border:1px solid #bc995e;border-radius:10px";
 d.innerHTML='<form style="display:grid;gap:10px"><strong>Quick Imports 0.12.0 · '+(npc?'Monster':'Item')+'</strong><input required name="url" placeholder="Paste D&D Beyond URL"><button type="button" id="lookup">Find in compendiums</button><div id="msg" role="status"></div><label>Copy the stat block or item text here if no match is found</label><textarea rows="7" maxlength="50000" name="body"></textarea><button type="button" id="read">Preview pasted text</button><section hidden><label>Name<input name="title"></label><div id="stats" style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px"></div><label>Save to<select name="destination"><option value="pack">Compendium only</option><option value="world">World only</option><option value="both">Both</option></select></label><button id="saveImport" type="button">Import</button><div id="saveStatus" role="alert" style="white-space:pre-wrap;overflow-wrap:anywhere;user-select:text;line-height:1.4"></div></section><button type="button" id="cancel">Close</button></form>';
 document.body.append(d);
 const q=x=>d.querySelector(x), f=q("form"), field=k=>f.elements.namedItem(k), msg=t=>q("#msg").textContent=t;
 let source,ref;
 const localCopy=localizer();
 const picture=npc?artwork(d,field("body")):null;
 libraryPanel(d,npc);
 if(npc){
 const repair=document.createElement("button");
 repair.type="button";repair.textContent="Repair old artwork links";
 const help=document.createElement("small");
 help.textContent="Copy backed-up images to Data/"+imageDir+"/ before repairing links.";
 repair.onclick=async()=>{
 repair.disabled=true;
 try{help.textContent="Checking image paths…";help.textContent=await repairImages()}
 catch(e){help.textContent="Repair stopped. Check permissions and retry. "+e.message}
 finally{repair.disabled=false}
 };
 field("body").before(repair,help);
 }
 const destination=field("destination");
 destination.options[0].textContent=packName(npc)+" only";
 destination.options[2].textContent=packName(npc)+" + world";
 if(npc){destination.add(new Option("Quick Imports - Monster · Update art only","art"));destination.after("Matching monsters in the pack will be overwritten. World copies stay unchanged on reimport.")}
 field("url").required=false;
 if(npc){
 field("url").required=false;
 field("url").placeholder="Optional D&D Beyond monster URL";
 q("label").textContent="Paste the stat block from the monster name through the last action. Include Habitat or Environment if shown.";
 q("#read").textContent="Preview monster";
 q('#saveImport').textContent="Import monster";
 }
 const status=q("#saveStatus"),save=q("#saveImport");
 function show(text,error=false){
 status.textContent=text;status.style.color=error?"#ffb69e":"#adf5df";
 status.scrollIntoView({block:"nearest"});
 }
 const reset=()=>{status.textContent="";source=null;q("section").hidden=true;msg("")};
 const log=document.createElement("textarea"),copy=document.createElement("button");
 log.readOnly=true;log.rows=7;log.hidden=copy.hidden=true;
 log.setAttribute("aria-label","Import details");
 copy.type="button";copy.textContent="Copy details";
 q("#msg").after(log,copy);
 copy.onclick=async()=>{
 log.focus();log.select();
 try{await navigator.clipboard.writeText(log.value);copy.textContent="Copied"}
 catch{copy.textContent="Text selected — press Ctrl+C"}
 };
 const lines=new Set();
 function report(t){
 const line=clean(t);
 if(!line||lines.has(line))return;
 lines.add(line);log.value=[...lines].join("\n\n");
 log.hidden=copy.hidden=false;copy.textContent="Copy details";
 }
 let timer;
 const observer=new MutationObserver(records=>{
 for(const record of records)for(const n of record.addedNodes){
 const el=n.nodeType===1?n:n.parentElement;
 if(!el||d.contains(el))continue;
 const notice=el.closest("#notifications .notification, .notification.error, .notification.warning, #notifications > *");
 if(notice)report(notice.innerText||notice.textContent);
 }
 });
 d.addEventListener("close",()=>{clearTimeout(timer);observer.disconnect()});
 const fetchButton=document.createElement("button");
 fetchButton.type="button";fetchButton.textContent="Import link into DDB compendium";
 q("#lookup").before(fetchButton);
 if(npc){
 const extra=document.createElement("details"),summary=document.createElement("summary");
 summary.textContent="Optional link and compendium tools";extra.append(summary);
 q("#msg").before(extra);extra.append(field("url"),fetchButton,q("#lookup"));
 for(const el of extra.querySelectorAll("input,button"))el.style.marginTop="6px";
 field("body").rows=10;
 const sort=document.createElement("button");
 sort.type="button";sort.textContent="Organize unfiled monsters";
 q("#cancel").before(sort);
 sort.onclick=async()=>{
 sort.disabled=true;
 try{msg(await organize())}catch(e){msg(e.message)}
 finally{sort.disabled=false;q("#msg").scrollIntoView({block:"nearest"})}
 };
 }
 fetchButton.onclick=async()=>{
 try{
 check();
 if(!game.modules.get("ddb-importer")?.active)throw Error("Enable DDB Importer first.");
 const custom=npc&&game.settings.get("ddb-importer","custom-proxy");
 if(npc&&!custom)throw Error("Live monsters need a custom proxy. Search packs or use pasted text below.");
 if(!confirm("Import "+(npc?"monster":"item")+" "+ref.number+" into your DDB compendium?"))return;
 const controls=[...d.querySelectorAll("input,textarea,button")];
 controls.forEach(c=>c.disabled=true);
 msg("Running DDB Importer…");
 clearTimeout(timer); lines.clear();log.hidden=copy.hidden=true;log.value="";observer.observe(document.body,{childList:true,subtree:true});
 try{await live(ref,globalThis.DDBImporter??game.modules.get("ddb-importer").api,custom)}
 finally{timer=setTimeout(()=>observer.disconnect(),5000);controls.forEach(c=>c.disabled=false)}
 if(d.isConnected)await q("#lookup").onclick();
 }catch(e){msg("Import stopped. See details below.");report(e?.message||e?.error||String(e));}
 };
 field("url").oninput=field("body").oninput=reset;
 q("#cancel").onclick=()=>d.close();
 d.onclose=()=>d.remove();
 function check(){
 reset();ref=link(field("url").value);
 if(ref.npc!==npc)throw Error("Use the "+(npc?"Actors":"Items")+" tab for this link.");
 }
 function extras(uploaded=""){
 const changes={},path=uploaded||portraitPath(field("art").value),terrain=field("terrain").value.trim();
 if(terrain)changes["system.details.habitat"]=habitat(terrain);
 if(path){
 if(/^(?:[a-z]+:|\/\/)/i.test(path)&&!/^https:\/\//i.test(path))throw Error("Use a Foundry path or a direct HTTPS image URL.");
 if(path.includes("\\")||/[<>]/.test(path))throw Error("Use a Foundry image path, not a Windows file path.");
 changes.img=path;
 if(field("tokenArt").checked)changes["prototypeToken.texture.src"]=path;
 }
 return changes;
 }
 let packFeatures,packEquipment;
 function preview(doc){
 status.textContent="";source=doc;
 destination.value="pack";
 const s=npc?plainBlock(field("body").value):field("body").value.trim();
 field("title").value=doc?.name||ref.name||s.split("\n")[0];
 const stats=q("#stats");stats.replaceChildren();
 if(!doc&&npc){
 const base=parse(s);
 const sample=monster(s,base,()=>foundry.utils.randomID());
 for(const [key,v] of Object.entries(base)){
 const label=document.createElement("label");label.textContent=key.toUpperCase();
 const input=document.createElement("input");input.type="number";input.name=key;input.min=key==="walk"?0:1;input.required=key!=="walk";input.value=v??"";
 label.append(input);stats.append(label);
 }
 const summary=document.createElement("div");summary.style.cssText="grid-column:1/-1;line-height:1.6;padding:8px 0";
 const {details,attributes}=sample.system;
 const typeLabel=document.createElement("label"),selector=document.createElement("select");
 typeLabel.textContent="Creature type and compendium folder";
 selector.name="creatureType";
 selector.style.cssText="width:100%;background:#343f50;color:white";
 for(const key of ["",...creatureTypes]){
 const opt=document.createElement("option");opt.value=key;opt.textContent=folderLabel(key);selector.append(opt);
 }
 selector.value=details.type?.value??"";
 typeLabel.append(selector);summary.append(typeLabel);
 const title=document.createElement("strong");
 title.textContent="CR "+(details.cr??"unknown")+" · "+sample.items.length+" features";
 summary.append(title);
 const plan=spellPlan(s);
 if(plan.spells.length){
 const preview=document.createElement("div");
 preview.textContent="Spells to look up · "+plan.spells.map(x=>x.name+(x.level?" (level "+x.level+")":"")+" — "+(x.uses?x.uses+"/day":"at will")).join(", ");
 summary.append(preview);
 }
 const featureRows=document.createElement("div");
 featureRows.textContent="Checking Monster Features…";summary.append(featureRows);
 packFeatures=findFeatures(sample.items,game.packs);
 packEquipment=findEquipment(s,sample.items,game.packs);
 Promise.all([packFeatures,packEquipment]).then(([sources,equipment])=>{
 const matches=applyFeatures(sample,sources,()=>foundry.utils.randomID());
 const {added,missing}=applyEquipment(sample,equipment);
 featureRows.replaceChildren();
 if(added.length||missing.length){
 const line=document.createElement("div");
 line.textContent="Gear · "+added.map(i=>i.name+" ×"+i.system.quantity).join(", ")+(missing.length?" · Unmatched: "+missing.join(", "):"");
 featureRows.append(line);
 }
 for(const item of sample.items){
 if(added.includes(item)&&item.type!=="weapon")continue;
 const acts=Object.values(item.system.activities??{});
 for(const act of acts.length?acts:[null]){
 const row=document.createElement("div");
 const rolls=act?.damage?.parts?.map(p=>(p.custom?.formula||p.number+"d"+p.denomination+(p.bonus?(/^-/.test(p.bonus)?"":"+")+p.bonus:""))+" "+p.types.join("/")).join(" + ");
 const kind=act?.type==="utility"?act.activation.type+(act.roll?.formula?" · +"+act.roll.formula+" AC":""):act?.type==="save"?"DC "+act.save.dc.formula+" "+act.save.ability[0].toUpperCase()+" save":act?.type;
 row.textContent=(act?.type==="utility"?item.name:act?.name??item.name)+" — "+(act?kind+(rolls?" · "+rolls:""):"text only");
 if(item.type==="weapon")row.textContent+=" · equipment";
 const match=item.type==="weapon"?null:matches.get(item);
 if(match)row.textContent+=" · "+({native:"adapted activity",matched:"parsed activity + system match",icon:"icon only",custom:"custom"})[match];
 row.style.color=act?"#9ddfcf":"#eac488";featureRows.append(row);
 }
 const notes=item.flags?.[id]?.pattern?.notes;
 if(notes?.length){
 const hint=document.createElement("div");hint.style.cssText="color:#ded5bb;font-size:12px;padding:0 0 6px 10px";
 hint.textContent=notes.join(" • ");featureRows.append(hint);
 }
 }
 }).catch(e=>{featureRows.textContent="Feature preview unavailable. Check imported activities.";console.warn(e)});
 const art=document.createElement("div");
 art.style.cssText="grid-column:1/-1;display:grid;gap:7px";
 art.innerHTML='<label>Habitat<input name="terrain" placeholder="Mountain, Underdark"></label><label>Or enter an existing image path<input name="art" placeholder="Fire Giant.webp, Foundry path or HTTPS URL"></label><label><input type="checkbox" name="tokenArt" checked> Use portrait for prototype token too</label><button type="button" id="patch">Update art and habitat on world NPC only</button>';
 const resolved=document.createElement("small");
 resolved.style.cssText="display:block;overflow-wrap:anywhere;color:#c3d7e7";
 const portrait=art.querySelector('[name="art"]');
 portrait.after(resolved);
 portrait.oninput=()=>{if(portrait.value.trim()&&picture.ready)picture.reset();try{resolved.textContent=(/^https:/i.test(portrait.value.trim())?"Will download to Foundry before saving.":portraitPath(portrait.value))||"Default folder · Data/quick-imports-art/imgs/"}catch(e){resolved.textContent=e.message}};
 portrait.oninput();
 stats.append(art);
 for(const el of art.querySelectorAll('input:not([type=checkbox]),button'))el.style.cssText="width:100%;background:#343f50;color:white;border:1px solid #818b98;height:auto;min-height:32px;white-space:normal";
 field("terrain").value=habitatText(s);
 q("#patch").onclick=async()=>{
 const btn=q("#patch");
 try{
 btn.disabled=true;
 const name=field("title").value.trim();
 const matches=game.actors.filter(x=>x.type==="npc"&&x.name===name);
 if(matches.length!==1)throw Error("Exactly one NPC must match the preview name. Check spelling or create a new NPC.");
 let changes=extras();
 if(!picture.ready&&!changes.img&&field("tokenArt").checked&&matches[0].img)changes=extras(matches[0].img);
 if(!picture.ready&&!Object.keys(changes).length)throw Error("Enter an image path or habitat first.");
 if(picture.ready){changes.img="pending";if(field("tokenArt").checked)changes["prototypeToken.texture.src"]="pending"}
 if(!confirm("Update "+name+"? Replace "+Object.keys(changes).map(k=>k==="img"?"portrait":k.includes("habitat")?"habitat":"prototype token art").join(", ")+" only."))return;
 const prior=matches[0].img;
 const saved=await picture.save(name);
 const path=await localCopy(saved||changes.img||(field("tokenArt").checked?prior:""),name);
 changes=extras(path);
 if(changes["prototypeToken.texture.src"]){
 changes["prototypeToken.randomImg"]=false;
 if(matches[0].prototypeToken?.ring?.subject?.texture)changes["prototypeToken.ring.subject.texture"]=null;
 }
 await matches[0].update(changes);d.close();matches[0].sheet.render(true);
 }catch(e){msg(e.message);q("#msg").scrollIntoView()}finally{btn.disabled=false}
 };
 stats.append(summary);
 }else if(!doc) stats.innerHTML='<label style="grid-column:span 3">Item type<select name="kind"><option>equipment</option><option>weapon</option><option>consumable</option><option>loot</option><option>tool</option></select></label>';
 if(doc&&npc){
 const options=document.createElement("div");
 options.style.gridColumn="1/-1";
 options.innerHTML='<label><input type="checkbox" name="tokenArt" checked> Use portrait for prototype token too</label><p>Remote artwork will be copied to Foundry before saving.</p>';
 stats.append(options);
 }
 q("section").hidden=false;q("section").scrollIntoView({block:"nearest"});
 msg(doc?.pack===packKey(npc)?"Already in "+packName(npc)+". Choose World only to make a campaign copy.":doc?"Matched "+doc.name+" in "+doc.pack+". Verify before copying.":npc?"Check the numbers below. Review spells, secondary effects and text-only features on the sheet.":"Review the fields. Full text is preserved. Configure attacks, effects and other mechanics manually.");
 }
 q("#lookup").onclick=async()=>{
 const btn=q("#lookup");
 try{
 check();btn.disabled=true;const start=ref;msg("Checking local packs…");
 const matches=[];let skipped=0;
 for(const p of game.packs){
 if(p.documentName!==(npc?"Actor":"Item")||!p.visible)continue;
 try{
 const index=await p.getIndex({fields:["flags.ddbimporter.id","flags.ddbimporter.definitionId","flags."+id+".url"]});
 for(const x of index){
 const flags=x.flags?.ddbimporter;
 if(npc&&x.type!=="npc")continue;
 if(x.flags?.[id]?.url===start.url||[flags?.id,flags?.definitionId].some(n=>String(n)===start.number))matches.push([p,x]);
 }
 }catch{skipped++}
 }
 if(ref!==start||field("url").value.trim().split(/[?#]/)[0]!==start.url)return;
 if(!matches.length)return msg("No matching DDB ID. Paste the page text below."+(skipped?" Unreadable packs: "+skipped:""));
 msg("Choose the correct entry. IDs may overlap between item types.");
 for(const [p,x] of matches){
 const b=document.createElement("button");b.type="button";b.textContent=x.name+" · "+p.title;
 b.onclick=async()=>{try{const doc=await p.getDocument(x._id);if(doc&&ref===start&&b.isConnected)preview(doc)}catch(e){msg(e.message)}};
 q("#msg").append(b);
 }
 }catch(e){msg(e.message)}finally{btn.disabled=false}
 };
 q("#read").onclick=()=>{try{if(!field("url").value.trim()){reset();ref={name:"",url:""}}else check();if(!field("body").value.trim())throw Error("Paste the page text first.");preview(null)}catch(e){msg(e.message)}};
 f.noValidate=true;
 f.onsubmit=e=>{e.preventDefault();if(!save.disabled&&!q("section").hidden)save.click()};
 save.onclick=async e=>{
 e.preventDefault();e.stopPropagation();
 if(save.disabled)return;
 const bad=[...q("#stats").querySelectorAll("input[type=number]")].filter(x=>!x.validity.valid);
 for(const input of q("#stats").querySelectorAll("input[type=number]"))input.style.outline=bad.includes(input)?"2px solid #ff9868":"";
 if(bad.length){
 const text="Check "+bad.map(x=>x.name.toUpperCase()).join(", ")+". Fill the highlighted stats with whole numbers before importing.";
 show(text,true);msg(text);bad[0].focus();return;
 }
 const mode=destination.value;
 const original=save.textContent;
 save.disabled=true;save.textContent="Importing…";destination.disabled=true;
 let stage="Preparing data";
 const progress=t=>{stage=t;show(t+"…")};
 const wait=setInterval(()=>show(stage+" is still pending. Please wait before retrying."),12000);
 try{
 progress(stage);
 const name=field("title").value.trim();if(!name)throw Error("Add a name.");
 
 
 const el=document.createElement("div");el.textContent=field("body").value;
 const value="<p>"+el.innerHTML.replace(/\n/g,"<br>")+"</p>";
 const n=k=>Number(field(k).value);
 let data;
 if(source){
 data=source.toObject();

 for(const key of ["_id","folder","ownership","_stats","sort"])delete data[key];
 }else if(npc){
 const b=Object.fromEntries(Object.keys(parse("")).map(k=>[k,n(k)]));
 data=monster(field("body").value,b,()=>foundry.utils.randomID());
 if(mode!=="art"){
 progress("Matching Monster Features");
 applyFeatures(data,await packFeatures,()=>foundry.utils.randomID());
 progress("Matching equipment");
 applyEquipment(data,await packEquipment);
 }
 const plan=spellPlan(plainBlock(field("body").value));
 if(plan.spells.length&&mode!=="art"){
 progress("Finding spells in installed compendiums");
 const missing=await attachSpells(data,plan,game.packs);
 if(missing.length&&!confirm("These spells will be text only: "+missing.join(", ")+".\nContinue? Reimporting replaces the pack entry, including existing spells."))return;
 }
 const chosen=field("creatureType").value;
 if(chosen)data.system.details.type={...data.system.details.type,value:chosen};
 else delete data.system.details.type;
 const dim={tiny:0.5,lg:2,huge:3,grg:4}[data.system.traits.size]??1;
 data.prototypeToken={width:dim,height:dim,actorLink:false};
 const changes=extras();
 if(changes.img)data.img=changes.img;

 if(changes["system.details.habitat"])data.system.details.habitat=changes["system.details.habitat"];
 }else data={type:field("kind").value,system:{description:{value}}};
 if(npc){
 const mirror=field("tokenArt").checked;
 const oldToken=data.prototypeToken?.texture?.src;
 progress("Saving artwork to Foundry");
 const image=await picture.save(name)||data.img||oldToken;
 if(image)data.img=await localCopy(image,name);
 if(mirror&&data.img)applyPortrait(data,data.img);
 else if(oldToken){
 data.prototypeToken.texture.src=await localCopy(oldToken,name+"-token");
 const subject=data.prototypeToken.ring?.subject;
 if(subject?.texture)subject.texture=await localCopy(subject.texture,name+"-ring");
 }
 }
 data.name=name;data.flags??={};data.flags[id]={url:ref.url};
 const created=await saveImport(data,npc,mode,progress);
 if(!created)throw Error("No document returned.");
 d.close();
 try{await created.sheet?.render(true)}catch{ui.notifications.warn("Saved successfully. Open the entry from its directory.")}
 }catch(err){
 const text=clean(err?.message??String(err))||"Unknown error";
 show(stage+" — "+text,true);report(stage+" — "+text);
 }finally{clearInterval(wait);save.disabled=false;save.textContent=original;destination.disabled=false}
 };
 for(const el of d.querySelectorAll("input,textarea,button,select"))el.style.cssText="width:100%;color:white;background:#343f50;border:1px solid #818b98";
 d.showModal();
}
if(globalThis.Hooks){
 for(const [hook,npc] of [["renderActorDirectory",true],["renderItemDirectory",false]])Hooks.on(hook,(app,html)=>{
 if(!game.user.isGM)return;
 const root=html[0]??html,host=root.querySelector(".directory-header,header")??root;
 if(root.querySelector(".bqi"))return;
 const b=document.createElement("button");b.type="button";b.className="bqi";b.textContent="Quick Import "+(npc?"Monster":"Item");b.onclick=e=>{e.stopPropagation();try{openImport(npc)}catch(err){ui.notifications.error("Quick Imports — "+clean(err.message),{permanent:true})}};host.append(b);
 });
 Hooks.once("ready",()=>{if(game.user.isGM)game.modules.get(id).api={organize,monster:()=>openImport(true),item:()=>openImport(false)}});
}
export async function live(r,api,custom){
 const number=Number(r.number);
 if(!Number.isSafeInteger(number)||number<1)throw Error("Invalid DDB ID.");
 if(r.npc&&!custom)throw Error("Live monster imports require a configured DDB Importer custom proxy in this build. Use a local match or paste the stat block instead.");
 if(typeof api?.parse?.[r.npc?"monsters":"items"]!=="function")throw Error("Enable DDB Importer 7.6.3 and finish its setup first.");
 if(r.npc)return api.parse.monsters([number]);
 return api.parse.items({ids:[number],deleteBeforeUpdate:false,forceUpdate:false});
}
export function clean(t){
 return String(t).replace(/<[^>]*>/g," ")
 .replace(/(?:cobalt(?:session|cookie)?|cookie|authorization|bearer|token|api[-_ ]?key|patreon[-_ ]?key|password)["']?\s*[:= ]\s*.*/gi,"[private details removed]")
 .replace(/https?:\/\/[^\s]+/g,"[URL]")
 .replace(/[\w+./=-]{32,}/g,"[long value removed]").trim();
}
