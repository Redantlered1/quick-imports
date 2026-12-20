const mod="beyond-quick-import";
const busy=new Set(),done=new Set();
const source=m=>m?.flags?.[mod]?.chargeOrigin;
function tag(config,dialog,message){
 const data=message?.data;
 if(!data?.system)return;
 const id=data.system.origin?.id??data.system.origin??config.event?.target?.closest?.("[data-message-id]")?.dataset.messageId;
 const root=game.messages.get(id);
 if(!root?.flags?.[mod]?.pathTargets)return;
 if(!root.system.targets.length){ui.notifications.warn("Move through a creature before rolling damage.");return false}
 data.flags??={};data.flags[mod]={chargeOrigin:root.id};
 data.system.origin=root.id;
 data.system.targets=foundry.utils.deepClone(root.system.targets);
}
function chargeRef(m){
 return source(m)??(m?.system?.origin?.flags?.[mod]?.pathTargets?m.system.origin.id:null);
}
const inflight=new Set(),requests=new WeakMap();
const hpKey=(root,doc)=>root.id+"-hp-"+doc.id;
function guard(actor,amount,updates,opts){
 const m=opts?.originatingMessage??opts?.origin;
 const id=chargeRef(m);
 if(!id){
 const item=m?.system?.item;
 if(/^Shield Charge\b/i.test(item?.name??"")&&/fire giant dreadn[oa]ught/i.test(actor.name??"")&&m.getAssociatedActor?.()?.uuid===actor.uuid)return false;
 return;
 }
 // Native Apply calls this once per actor, including selected tokens and successful saves.
 try{
 const root=game.messages.get(id);
 if(!game.user.isGM||!root?.author?.isGM||!root.flags?.[mod]?.pathTargets||!(amount>0))return false;
 if(actor.uuid===root.flags[mod].caster)return false;
 const doc=failed(root).find(d=>d.actor.uuid===actor.uuid);
 if(!doc||root.flags[mod].hp?.[doc.id])return false;
 const key=hpKey(root,doc);
 if(done.has(key)||inflight.has(key))return false;
 if(opts.quickImportsActor===actor.uuid)return;
 if(busy.has(root.id))return false;
 inflight.add(key);
 const timer=setTimeout(()=>inflight.delete(key),30000);
 requests.set(opts,{root,doc,key,timer});
 }catch(err){
 ui.notifications.warn("Shield Charge skipped damage. "+err.message);
 return false;
 }
}
function afterDamage(actor,amount,opts){
 const request=requests.get(opts);
 if(!request)return;
 requests.delete(opts);
 const {root,doc,key,timer}=request;
 clearTimeout(timer);inflight.delete(key);
 if(actor.uuid!==doc.actor.uuid||!(amount>0))return;
 done.add(key);
 root.update({["flags."+mod+".hp."+doc.id]:true}).catch(()=>ui.notifications.warn("Damage applied. Could not save the duplicate protection flag."));
}
export function failed(root){
 const flags=root.flags?.[mod];
 if(!flags?.charger||!flags?.caster)throw Error("Start a new Shield Charge with the updated module.");
 const outcomes=new Map(root.system.outcomes??[]);
 for(const m of [...(root.getAssociatedRolls?.("save")??[])].sort((a,b)=>a.timestamp-b.timestamp)){
 const id=m.getAssociatedToken?.()?.uuid,r=m.rolls?.[0];
 if(!id||!r)continue;
 if(m.system?.forceSuccess||r.isSuccess)outcomes.set(id,"success");
 else if(r.isFailure)outcomes.set(id,"failure");
 else if(Number.isFinite(r.total))outcomes.set(id,r.total>=21?"success":"failure");
 }
 const docs=[],actors=new Set();
 for(const t of root.system.targets){
 if(outcomes.get(t.token)!=="failure"||t.token===flags.charger||t.actor===flags.caster)continue;
 const doc=canvas.scene.tokens.get(t.token.split(".").at(-1));
 if(!doc?.actor||doc.uuid!==t.token||doc.actor.uuid!==t.actor||doc.actor.uuid===flags.caster||doc.hidden||!doc.actor.isOwner)continue;
 if(actors.has(t.actor))throw Error("Two tokens share an actor and HP. Resolve those linked tokens manually.");
 actors.add(t.actor);docs.push(doc);
 }
 return docs;
}
export function destination(doc,dir,feet){
 const grid=canvas.scene.grid,token=doc.object;
 if(!token||!dir||!grid.distance||!grid.size)return null;
 const length=Math.max(Math.abs(dir.x),Math.abs(dir.y));
 if(!length)return null;
 const bounds=canvas.dimensions.sceneRect;
 let last=null;
 for(let i=1;i<=Math.floor(feet/grid.distance);i++){
 const x=doc.x+Math.round(dir.x*i/length)*grid.size,y=doc.y+Math.round(dir.y*i/length)*grid.size;
 if(!bounds.contains(x,y)||!bounds.contains(x+token.w-1,y+token.h-1))break;
 if(token.checkCollision({x:x+token.w/2,y:y+token.h/2,elevation:doc.elevation},{type:"move",mode:"any"}))break;
 if(canvas.tokens.placeables.some(t=>t.document.uuid!==doc.uuid&&t.document.elevation===doc.elevation&&x<t.document.x+t.w&&x+token.w>t.document.x&&y<t.document.y+t.h&&y+token.h>t.document.y))continue;
 last={x,y};
 }
 return last;
}
export async function resolve(root,message,action,feet=0){
 if(!game.user.isGM||!root?.author?.isGM||!root.flags?.[mod]?.pathTargets||!canvas.ready)return;
 if(busy.has(root.id))throw Error("Already resolving this charge.");
 busy.add(root.id);
 try{
 const info=root.flags[mod],dir=info.direction;
 const key=d=>root.id+"-"+action+"-"+d.id;
 const targets=failed(root).filter(d=>!done.has(key(d))&&!inflight.has(key(d))&&!info[action]?.[d.id]);
 if(!targets.length)throw Error("No new failed saves found. Roll DC 21 Strength saves on this charge first.");
 const damage=action==="hp";
 if(damage&&chargeRef(message)!==root.id)throw Error("Damage roll does not match this charge.");
 const parts=damage?message.rolls.map(r=>({type:r.options.type,value:Math.max(0,r.total),properties:new Set(r.options.properties??[])})):[];
 if(damage&&(!parts.length||parts.some(p=>!Number.isFinite(p.value)||!["bludgeoning","fire"].includes(p.type))))throw Error("Check the damage types and totals on this roll.");
 if(!damage&&(!dir||![0,5,10,15,20,25,30].includes(feet)))throw Error("No usable charge direction or distance.");
 const label=damage?"Apply "+parts.map(p=>p.value+" "+p.type).join(" + ")+" before defenses":"Knock prone and push up to "+feet+" ft";
 if(!confirm(label+"? Failed saves only ("+targets.length+"): "+targets.map(d=>d.name+" ["+d.id.slice(-4)+"]").join(", ")))return;
 if(!damage)targets.sort((a,b)=>(b.x-a.x)*dir.x+(b.y-a.y)*dir.y);
 const summary=[];
 for(const doc of targets){
 if(!failed(root).some(d=>d.uuid===doc.uuid))continue;
 if(damage){
 const hp=()=>doc.actor.system.attributes.hp.value;
 const before=hp(),temp=doc.actor.system.attributes.hp.temp??0;
 await doc.actor.applyDamage(parts.map(p=>({...p,properties:new Set(p.properties)})),{isDelta:true,originatingMessage:message,quickImportsActor:doc.actor.uuid});
 const now=doc.actor.system.attributes.hp.temp??0;
 if(before===hp()&&temp===now){summary.push(doc.name+" HP unchanged. Check defenses or cancelled damage.");continue}
 summary.push(doc.name+" HP "+before+" → "+hp()+(temp!==now?" (temp "+temp+" → "+now+")":""));
 }else{
 const dest=destination(doc,dir,feet);
 await doc.actor.toggleStatusEffect("prone",{active:true});
 const moved=dest&&await doc.move(dest);
 summary.push(doc.name+(moved?" pushed":feet?" no clear push":" prone only"));
 }
 done.add(key(doc));
 await root.update({["flags."+mod+"."+action+"."+doc.id]:true});
 }
 ui.notifications.info(summary.join(" / "),{permanent:true});
 }finally{busy.delete(root.id)}
}
function controls(message,html){
 const id=chargeRef(message);
 if(!id||message.type!=="damage")return;
 const root=game.messages.get(id);
 if(!root?.flags?.[mod]?.pathTargets)return;

 if(!game.user.isGM||!root.author?.isGM||!message.author?.isGM)return;
 const host=html.querySelector(".message-content")??html;
 if(host.querySelector(".qi-resolve"))return;
 const row=document.createElement("div");row.className="qi-resolve";
 row.innerHTML='<button type="button">Apply to failed saves</button><label>Push distance <select></select></label><button type="button">Push &amp; Prone</button>';
 const select=row.querySelector("select");
 for(const n of [30,25,20,15,10,5,0])select.add(new Option(n?n+" ft":"Prone only",String(n)));
 row.querySelectorAll("button").forEach((b,i)=>{
 b.onclick=async e=>{
 e.preventDefault();e.stopPropagation();b.disabled=true;
 try{await resolve(root,message,i?"push":"hp",Number(select.value))}
 catch(err){ui.notifications.warn(err.message,{permanent:true})}finally{b.disabled=false}
 };
 });
 host.append(row);
}
if(globalThis.Hooks){
 Hooks.on("dnd5e.preRollDamageV2",tag);
 Hooks.on("dnd5e.preApplyDamage",guard);
 Hooks.on("dnd5e.applyDamage",afterDamage);
 Hooks.on("renderChatMessageHTML",controls);
}
