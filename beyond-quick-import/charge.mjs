import "./resolution.mjs";
const mod="beyond-quick-import";
let active;
const isCharge=a=>a?.type==="save"&&/^Shield Charge\b/i.test(a.item?.name??"")&&/fire giant dreadn[oa]ught/i.test(a.actor?.name??a.item?.actor?.name??"");
const escapeText=s=>String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");

// Sweep the moving rectangle against an expanded target. Touching edges alone do not count.
export function crosses(start,end,w,h,t){
 let low=0,high=1;
 for(const [key,size,other] of [["x",w,t.w],["y",h,t.h]]){
 const delta=end[key]-start[key],left=t[key]-size-start[key],right=t[key]+other-start[key];
 if(!delta){if(left>=0||right<=0)return false;continue}
 low=Math.max(low,Math.min(left/delta,right/delta));
 high=Math.min(high,Math.max(left/delta,right/delta));
 }
 return low<high;
}
// Capture each token separately, even when several use the same actor or name.
const pending=new Map();
function syncTargets(s){
 const m=s.message;
 if(!m?.id)return;
 const targets=[...s.targets.values()];
 const task=(pending.get(m.id)??Promise.resolve()).then(async()=>{
 if(m._targetState)m._targetState.mode="targeted";
 await m.update({["flags."+mod+".charger"]:s.token,["flags."+mod+".caster"]:s.actor,["flags."+mod+".direction"]:s.dir,"system.targets":targets,["flags."+mod+".pathTargets"]:true});
 }).catch(err=>ui.notifications.error("Shield Charge could not update the card. "+err.message,{permanent:true}));
 pending.set(m.id,task);
 task.finally(()=>{if(pending.get(m.id)===task)pending.delete(m.id)});
}
function displayTargets(message,html){
 if(!message.flags?.[mod]?.pathTargets&&!message.flags?.[mod]?.movementTargets)return;
 const list=html.querySelector("recorded-targets");
 const ready=!!message.system?.targets?.length;
 if(!ready){
 if(list)list.style.display="none";
 for(const b of html.querySelectorAll('[data-action="rollDamage"],[data-action="rollSave"],[data-forward-action="rollSave"]')){
 b.disabled=true;b.title="Move the giant through a creature first.";
 }
 const hint=document.createElement("small");
 hint.textContent="No creatures crossed yet.";
 (html.querySelector(".message-content")??html).append(hint);
 }else{
 if(message._targetState)message._targetState.mode="targeted";
 if(list)requestAnimationFrame(()=>{if(list.isConnected&&list.chatMessage===message)list.targetingMode="targeted"});
 }
}
function prepareCharge(a,usage,dialog,message){
 if(!game.user.isGM||!isCharge(a)||!canvas.ready)return;
 if(message?.data){
 message.data.system??={};message.data.system.targets=[];
 message.data.flags??={};message.data.flags[mod]={pathTargets:true};
 }
 // dnd5e 6.1.1 passes the temporary usage clone to this hook.
 if(!a.target?.template?.type&&a.target?.template){
 Object.assign(a.target.template,{type:"radius",units:"ft",size:1,stationary:false});
 a.target.prompt=true;
 usage.create??={};
 usage.create.measuredTemplate=true;
 }
}
function validToken(a,doc){
 const actor=a.actor??a.item.actor;
 return !!doc&&!!actor&&(doc.actor?.uuid===actor.uuid||(!actor.isToken&&doc.actorId===actor.id&&!!actor.id));
}
function checkPlacement(a,regions){
 if(!game.user.isGM||!isCharge(a))return;
 for(const region of regions){
 const id=region.attachment?.token;
 const doc=canvas.scene.tokens.get(id?.id??id);
 if(!validToken(a,doc)){
 ui.notifications.warn("Place Shield Charge directly on the dreadnought. No template was attached.");
 return false;
 }
 region.flags??={};
 region.flags[mod]={chargeToken:doc.uuid};
 if(doc.hidden){
 const gm=CONST.REGION_VISIBILITY.GAMEMASTER??CONST.REGION_VISIBILITY.GM;
 if(gm==null){ui.notifications.warn("Hidden giant. Skipping the public template.");return false}
 region.visibility=gm;
 }
 }
}
function removeRegion(region){
 if(!region?.flags?.[mod]?.chargeToken||!region.parent?.regions?.has(region.id))return;
 Promise.resolve(region.delete()).catch(()=>ui.notifications.warn("Remove the remaining Shield Charge template in the Regions layer."));
}
function stop(){
 if(!active)return;
 clearTimeout(active.timer);
 const region=active.region;
 active=null;
 removeRegion(region);
}
function card(payload,content,users){
 return ChatMessage.create({content:"<strong>Shield Charge</strong><br>"+content,whisper:users,flags:{[mod]:{charge:payload}}});
}
function begin(a,usage,results){
 if(!game.user.isGM||!isCharge(a))return;
 const actor=a.actor??a.item.actor;
 const region=results?.templates?.find(r=>r.flags?.[mod]?.chargeToken);
 const tokens=canvas.tokens?.placeables?.filter(t=>validToken(a,t.document))??[];
 const selected=tokens.filter(t=>t.controlled);
 const token=tokens.find(t=>t.document.uuid===region?.flags?.[mod]?.chargeToken)??(selected.length===1?selected[0]:tokens.length===1?tokens[0]:null);
 stop();
 const data={kind:"damage",origin:results?.message?.id,actor:actor.uuid,item:a.item.id,activity:a.id,run:foundry.utils.randomID()};
 if(!token&&region)removeRegion(region);
 let hint="No unique token. Select the giant before using Shield Charge for movement prompts.";
 if(token){
 const doc=token.document;
 active={...data,message:results?.message,targets:new Map(),region,token:doc.uuid,seen:new Set(),remaining:30,start:{x:doc.x,y:doc.y},timer:setTimeout(stop,90000)};
 if(results?.message?.system?.targets?.length)syncTargets(active);
 hint=(region?"Template attached. ":"No attached template. Tracking the selected token. ")+"Move straight up to 30 ft. Only entered spaces trigger saves. Ends after 90 seconds or a turn change.";
 }
 card(data,hint+"<br>Roll saves first. Use Apply to failed saves and Push &amp; Prone on the damage result.",[game.user.id]);
}
function moved(doc,movement){
 const s=active;
 if(!s||doc.uuid!==s.token)return;
 const t=doc.object,from=movement.origin??s.start,to=movement.destination??doc;
 if(!t||from.elevation!==to.elevation||movement.teleport||movement.action==="teleport"){stop();return}
 const dx=to.x-from.x,dy=to.y-from.y,dist=Math.max(Math.abs(dx),Math.abs(dy));
 if(!dist)return;
 if(s.dir&&(Math.abs(dx*s.dir.y-dy*s.dir.x)>0.01||dx*s.dir.x+dy*s.dir.y<=0)){
 stop();ui.notifications.warn("Shield Charge ended at the change of direction.");return;
 }
 s.dir={x:dx,y:dy};
 const feet=dist*canvas.scene.grid.distance/canvas.grid.size;
 const ratio=Math.min(1,s.remaining/feet);
 const end={x:from.x+dx*ratio,y:from.y+dy*ratio};
 s.start=end;s.remaining-=feet;
 const before=s.targets.size;
 for(const other of canvas.tokens.placeables){
 const actor=other.actor,od=other.document;
 if(od.uuid===doc.uuid||!["npc","character"].includes(actor?.type)||s.seen.has(od.uuid)||od.elevation!==doc.elevation)continue;
 if(["huge","grg"].includes(actor.system.traits?.size))continue;
 const rect={x:od.x,y:od.y,w:other.w,h:other.h};
 if(crosses(from,from,t.w,t.h,rect)||!crosses(from,end,t.w,t.h,rect))continue;
 if(od.parent?.id&&doc.parent?.id&&od.parent.id!==doc.parent.id)continue;
 s.seen.add(od.uuid);
 if(!od.hidden)s.targets.set(od.uuid,{token:od.uuid,actor:actor.uuid,name:od.name,img:od.texture?.src,ac:actor.statuses?.has("coverTotal")?null:actor.system.attributes?.ac?.value??null});
 const owners=game.users.filter(u=>u.isGM||(!od.hidden&&actor.testUserPermission(u,"OWNER"))).map(u=>u.id);
 card({kind:"save",target:od.uuid,origin:od.hidden?null:s.origin},escapeText(od.name)+" entered the charge path. Save once. A successful save avoids the effects.",owners);
 }
 if(s.targets.size!==before)syncTargets(s);
 if(s.remaining<=0){
 const region=s.region;
 s.region=null;stop();
 if(region)setTimeout(()=>removeRegion(region),2500);
 }
}
async function damage(p,event){
 const actor=await fromUuid(p.actor);
 const item=actor?.items.get(p.item);
 let a=item?.system.activities.get(p.activity);
 if(!isCharge(a)||!actor.isOwner)throw Error("Cannot find the original Shield Charge on this actor.");
 if(!a.damage?.parts?.length){
 // Older imports may only contain damage in their prose. Never rewrite the actor.
 const parts=[{number:8,denomination:6,bonus:"8",types:["bludgeoning"]},{number:4,denomination:6,bonus:"",types:["fire"]}];
 const clone=item.clone({system:{activities:{[p.activity]:{damage:{parts}}}}},{keepId:true});
 a=clone.system.activities.get(p.activity);
 if(!a.damage.parts.length)throw Error("Could not prepare the damage roll.");
 }
 await pending.get(p.origin);
 const original=game.messages.get(p.origin);
 const targets=original?.system?.targets?.filter(t=>t.actor!==actor.uuid&&t.token!==actor.token?.uuid)??[];
 if(!targets.length)throw Error("No recorded creatures. Move through a visible creature first or use a new Shield Charge card.");
 await a.rollDamage({event},{},{data:{flags:{[mod]:{chargeOrigin:original.id}},system:{origin:original.id,targets:foundry.utils.deepClone(targets)}}});
}
function render(message,html){
 const p=message.flags?.[mod]?.charge;
 if(!p||!message.author?.isGM)return;
 const host=html.querySelector(".message-content")??html;
 if(host.querySelector(".bqi-roll"))return;
 function button(label,fn){
 const b=document.createElement("button");b.type="button";b.className="bqi-roll";b.textContent=label;
 b.onclick=async e=>{e.preventDefault();e.stopPropagation();b.disabled=true;try{await fn(e)}catch(err){ui.notifications.error(err.message)}finally{b.disabled=false}};
 host.append(b);
 }
 if(p.kind==="damage"&&game.user.isGM){
 button("Roll Damage",event=>damage(p,event));
 if(active?.run===p.run)button("End Charge",()=>{if(active?.run===p.run)stop()});
 }else if(p.kind==="save"){
 button("DC 21 Strength Save",async event=>{
 const doc=await fromUuid(p.target);
 if(!doc?.actor?.isOwner)throw Error("The affected token is unavailable or you do not own it.");
 const origin=p.origin?game.messages.get(p.origin):null;
 const activity=origin?.getAssociatedActivity?.();
 const system=origin?{...activity?.messageSources,origin:origin.id}:{};
 await doc.actor.rollSavingThrow({event,ability:"str",target:21},{},{data:{system,speaker:ChatMessage.getSpeaker({actor:doc.actor,token:doc,scene:doc.parent})}});
 });
 }
}
if(globalThis.Hooks){
 Hooks.on("dnd5e.preUseActivity",prepareCharge);
 Hooks.on("dnd5e.createMeasuredTemplate",checkPlacement);
 Hooks.on("dnd5e.postUseActivity",begin);
 Hooks.on("deleteRegion",r=>{if(active?.region===r){active.region=null;stop()}});
 Hooks.on("moveToken",moved);
 Hooks.on("renderChatMessageHTML",displayTargets);
 Hooks.on("renderChatMessageHTML",render);
 Hooks.on("canvasTearDown",stop);
 Hooks.on("updateCombat",(_,change)=>{if("turn" in change||"round" in change)stop()});
 Hooks.on("deleteToken",doc=>{if(active?.token===doc.uuid)stop()});
}
