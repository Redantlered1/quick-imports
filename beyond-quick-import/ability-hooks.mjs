import {key} from "./patterns.mjs";
import {crosses} from "./charge.mjs";
import {destination} from "./resolution.mjs";
const paths=new Map(),locks=new Set();
const details=a=>a?.item?.flags?.[key]?.pattern;
const escaped=s=>String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
const whisper=(text,flags,ids=[game.user.id])=>ChatMessage.create({content:text,whisper:ids,flags:{[key]:{ability:flags}}});
const gm=()=>game.user.isGM&&canvas.ready;
const sourceFor=a=>{
 const doc=a.getUsageToken?.();
 if(doc?.actor?.uuid===a.actor?.uuid)return doc;
 const all=canvas.tokens.placeables.filter(t=>t.actor?.uuid===a.actor?.uuid);
 return (all.find(t=>t.controlled)??(all.length===1?all[0]:null))?.document;
};
function finish(s){
 if(!s||paths.get(s.token)!==s)return;
 paths.delete(s.token);clearTimeout(s.timer);
 if(s.region?.parent?.regions?.has(s.region.id))s.region.delete().catch(()=>ui.notifications.warn("Remove the remaining template manually."));
}
function expire(){for(const s of [...paths.values()])finish(s)}
function used(a,config,results){
 const rule=details(a),root=results?.message;
 if(!gm()||!rule||a.type!=="save"||!root?.id)return;
 const region=results.templates?.find(r=>r.attachment?.token);
 const attached=region?.attachment?.token;
 const placed=typeof attached==="string"?canvas.scene.tokens.get(attached):attached;
 const doc=placed?.actor?.uuid===a.actor?.uuid?placed:sourceFor(a);
 const flags={root:root.id,source:doc?.uuid,name:a.item.name};
 if(rule.travel){
 if(!doc?.object){ui.notifications.warn("Select the acting token before using this ability.");return}
 finish(paths.get(doc.uuid));
 const speed=Number(a.actor.system.attributes.movement.speeds?.walk);
 const limit=rule.travel.limit||speed;
 if(!limit){ui.notifications.warn("Check movement distance manually.");return}
 const state={...flags,token:doc.uuid,remaining:limit,region:placed?.uuid===doc.uuid?region:null,seen:new Set(),targets:[],origin:root,max:rule.travel.max,queue:Promise.resolve(),ability:Array.from(a.save.ability)[0],dc:Number(a.save.dc.value??a.save.dc.formula)};
 paths.set(doc.uuid,state);state.timer=setTimeout(()=>finish(state),90000);
 flags.track=true;
 }
 if(rule.travel||rule.prone||rule.push){
 flags.push=rule.push||0;flags.prone=!!rule.prone;
 const note=rule.travel?"Move the source token. Entry saves appear once per creature.":"Target affected creatures before use and roll the linked saves.";
 whisper("<strong>"+escaped(a.item.name)+"</strong><br>"+note,flags);
 }
}
function move(doc,m){
 const s=paths.get(doc.uuid);
 if(!s||s.remaining<=0||!gm())return;
 const from=m.origin,to=m.destination,t=doc.object;
 if(!from||!to||!t||m.teleport||m.action==="teleport"||from.elevation!==to.elevation){finish(s);return}
 const dx=to.x-from.x,dy=to.y-from.y,dist=Math.max(Math.abs(dx),Math.abs(dy))*canvas.scene.grid.distance/canvas.grid.size;
 if(!dist)return;
 const ratio=Math.min(1,s.remaining/dist),end={x:from.x+dx*ratio,y:from.y+dy*ratio};
 s.remaining-=dist;
 const before=s.targets.length;
 for(const other of canvas.tokens.placeables){
 const od=other.document,actor=other.actor;
 if(od.uuid===doc.uuid||od.hidden||doc.elevation!==od.elevation||s.seen.has(od.uuid)||!["npc","character"].includes(actor?.type))continue;
 const size=["tiny","sm","med","lg","huge","grg"].indexOf(actor.system.traits?.size);
 if(size>s.max)continue;
 const rect={x:od.x,y:od.y,w:other.w,h:other.h};
 if(crosses(from,from,t.w,t.h,rect)||!crosses(from,end,t.w,t.h,rect))continue;
 s.seen.add(od.uuid);
 s.targets.push({actor:actor.uuid,token:od.uuid,name:od.name,img:od.texture?.src,ac:actor.system.attributes?.ac?.value??null});
 const users=game.users.filter(u=>u.isGM||actor.testUserPermission(u,"OWNER")).map(u=>u.id);
 whisper(escaped(s.name)+" · "+escaped(od.name),{root:s.root,target:od.uuid,dc:s.dc,ability:s.ability},users);
 }
 if(before!==s.targets.length){
 const targets=[...s.targets];
 s.queue=s.queue.then(async()=>{
 if(s.origin._targetState)s.origin._targetState.mode="targeted";
 await s.origin.update({"system.targets":targets});
 }).catch(e=>ui.notifications.warn(e.message));
 }
 if(s.remaining<=0){clearTimeout(s.timer);s.timer=setTimeout(()=>finish(s),2200)}
}
export async function effects(root,p,feet){
 if(!gm()||!root?.author?.isGM||locks.has(root.id))return;
 locks.add(root.id);
 try{
 const source=p.source?await fromUuid(p.source):null;
 if(!source?.object||source.parent!==canvas.scene)throw Error("Open the scene with the acting token.");
 const targets=[];
 for(const t of root.system.targets){
 if(root.system.outcomes?.get(t.token)!=="failure"||t.token===p.source)continue;
 const doc=canvas.scene.tokens.get(t.token.split(".").at(-1));
 if(!doc?.object||doc.uuid!==t.token||doc.actor?.uuid!==t.actor||doc.actor===source.actor||doc.hidden||root.flags?.[key]?.resolved?.[doc.id])continue;
 targets.push(doc);
 }
 if(!targets.length)throw Error("No unresolved failed saves on this card. Use the linked saves with recorded targets.");
 if(!confirm("Apply "+[p.prone?"prone":"",feet?"push up to "+feet+" ft":""].filter(Boolean).join(" and ")+" to "+targets.map(x=>x.name).join(", ")+"? Check conditional effects first."))return;
 const distance=t=>Math.hypot(t.object.center.x-source.object.center.x,t.object.center.y-source.object.center.y);
 const result=[];
 for(const doc of targets.sort((a,b)=>distance(b)-distance(a))){
 const dir={x:doc.object.center.x-source.object.center.x,y:doc.object.center.y-source.object.center.y};
 const dest=feet?destination(doc,dir,feet):null;
 if(p.prone)await doc.actor.toggleStatusEffect("prone",{active:true});
 const pushed=dest&&await doc.move(dest);
 if(p.prone||pushed)await root.update({["flags."+key+".resolved."+doc.id]:true});
 result.push(doc.name+(pushed?" pushed":feet?" push blocked":" prone"));
 }
 ui.notifications.info(result.join(" / "));
 }finally{locks.delete(root.id)}
}
function render(m,html){
 const p=m.flags?.[key]?.ability;if(!p||!m.author?.isGM)return;
 const root=game.messages.get(p.root),host=html.querySelector(".message-content")??html;
 if(!root||host.querySelector(".qi-feature"))return;
 function control(label,fn){
 const b=document.createElement("button");b.type="button";b.className="qi-feature";b.textContent=label;
 b.onclick=async e=>{e.stopPropagation();b.disabled=true;try{await fn(e)}catch(err){ui.notifications.warn(err.message)}finally{b.disabled=false}};
 host.append(b);
 }
 if(p.target){
 control("DC "+p.dc+" "+p.ability.toUpperCase()+" save",async event=>{
 const token=await fromUuid(p.target);
 if(!token?.actor?.isOwner||!Number.isFinite(p.dc))return;
 await token.actor.rollSavingThrow({event,ability:p.ability,target:p.dc},{},{data:{speaker:ChatMessage.getSpeaker({actor:token.actor,token,scene:token.parent}),system:{...root.getAssociatedActivity()?.messageSources,origin:root.id}}});
 });
 return;
 }
 if(!game.user.isGM)return;
 if(p.track)control("End movement",()=>{const s=paths.get(p.source);if(s?.root===p.root)finish(s)});
 if(p.push||p.prone){
 const select=document.createElement("select");
 if(p.push){
 for(let i=p.push;i>0;i-=5)select.add(new Option(i+" ft",String(i)));
 if(p.prone)select.add(new Option("Prone only","0"));
 host.append(select);
 }
 control("Failed saves · "+[p.push?"Push":"",p.prone?"Prone":""].filter(Boolean).join(" + "),()=>effects(root,p,Number(select.value)));
 }
}
function turns(combat,change){
 if(!gm()||combat.id!==game.combat?.id||!("turn" in change||"round" in change))return;
 expire();
 if(!combat.started||game.users.activeGM?.id!==game.user.id)return;
 const notes=[];
 for(const [phase,id] of [["end",combat.previous?.tokenId],["start",combat.current?.tokenId]]){
 const target=canvas.scene.tokens.get(id)?.object;if(!target)continue;
 for(const t of canvas.tokens.placeables){
 if(!t.actor?.items)continue;
 for(const item of t.actor.items){
 const p=item.flags?.[key]?.pattern;
 if(p?.turn!==phase)continue;
 if(!p.distance&&t!==target&&!item.system.description?.value?.match(/starts? (?:its|their) turn/i))continue;
 if(p.distance){
 const dx=Math.max(0,Math.abs(t.center.x-target.center.x)-(t.w+target.w)/2);
 const dy=Math.max(0,Math.abs(t.center.y-target.center.y)-(t.h+target.h)/2);
 if(Math.max(dx,dy)*canvas.scene.grid.distance/canvas.grid.size>Number(p.distance))continue;
 }
 notes.push(phase+" · "+target.name+" — check "+t.name+" / "+item.name);
 }
 }
 }
 if(notes.length)ui.notifications.info(escaped(notes.join(" | ")),{permanent:true});
}
if(globalThis.Hooks){
 Hooks.on("dnd5e.preUseActivity",(a,c,d,m)=>{if(gm()&&details(a)?.travel&&m?.data?.system){m.data.system.targets=[];m.data.flags??={};m.data.flags[key]={movementTargets:true}}});
 Hooks.on("dnd5e.postUseActivity",used);
 Hooks.on("moveToken",move);
 Hooks.on("renderChatMessageHTML",render);
 Hooks.on("updateCombat",turns);
 Hooks.on("canvasTearDown",expire);
 Hooks.on("deleteToken",doc=>finish(paths.get(doc.uuid)));
}
