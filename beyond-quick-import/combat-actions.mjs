// Match the 5e NPC utility cards. Only link attacks that exist on this NPC.
export function combatActions(items,uid){
 const attacks=new Map();
 for(const item of items){
 if(!Object.values(item.system.activities).some(a=>a.type==="attack"))continue;
 const key=item.name.toLowerCase();
 attacks.set(key,attacks.has(key)?null:item);
 }
 const names=[...attacks.keys()].filter(k=>attacks.get(k)&&/^[\w ’'-]+$/.test(k)).sort((a,b)=>b.length-a.length);
 const pattern=names.length?new RegExp("\\b("+names.join("|")+")\\b","gi"):null;
 for(const item of items){
 const multi=/^multiattack$/i.test(item.name),parry=/^parry$/i.test(item.name);
 if(!multi&&!parry)continue;
 const {description,activities}=item.system;
 const rules=description.value.replace(/<[^>]+>/g," ").replace(/\s+/g," ").trim();
 item.img=multi?"icons/skills/melee/strike-weapons-orange.webp":"icons/skills/melee/swords-parry-block-blue.webp";
 if(multi&&pattern){
 description.value=description.value.split(/(<[^>]+>|\[\[.*?\]\]|\&[a-z]+;)/gi).map((part,i)=>i%2?part:part.replace(pattern,word=>{
 const attack=attacks.get(word.toLowerCase());
 attack._id??=uid();
 return "[[/item ."+attack._id+"]]";
 })).join("");
 }
 if(Object.keys(activities).length)continue;
 const trigger=rules.match(/\bTrigger:\s*(.*?)(?:\s*Response:|$)/i)?.[1]??"";
 const condition=trigger.replace(/^.*?\bis\s+(?=hit\b)/i,"").replace(/\.$/,"");
 const bonus=parry&&rules.match(/\badds?\s+\+?(\d+)\s+to\s+(?:(?:its|their|his|her|the)\s+)?(?:AC|armor class)\b/i)?.[1];
 if(parry)description.value=description.value.replace(/\b(Trigger|Response):/gi,"<em>$1:</em>");
 const id=uid();
 activities[id]={_id:id,type:"utility",name:multi?"Expend Use":"Use",
 activation:{type:multi?"action":"reaction",value:null,condition},
 range:{units:"self"},duration:{units:"inst"},
 roll:{prompt:false,visible:false,name:bonus?"Bonus AC":"",formula:bonus||""},
 ...(multi?{img:"systems/dnd5e/icons/svg/monster.svg"}:{})};
 }
}
