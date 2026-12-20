import {sections} from "./feature-packs.mjs";
import {combatActions} from "./combat-actions.mjs";
import {enrich,partsFor} from "./patterns.mjs";
const keys="str dex con int wis cha".split(" "),long="strength dexterity constitution intelligence wisdom charisma".split(" ");
const types="acid bludgeoning cold fire force lightning necrotic piercing poison psychic radiant slashing thunder".split(" ");
const conditions="blinded charmed deafened exhaustion frightened grappled incapacitated invisible paralyzed petrified poisoned prone restrained stunned unconscious".split(" ");
const sizes={tiny:"tiny",small:"sm",medium:"med",large:"lg",huge:"huge",gargantuan:"grg"};
const groups={"traits":"passive","actions":"action","bonus actions":"bonus","reactions":"reaction","legendary actions":"legendary","lair actions":"lair","mythic actions":"special","regional effects":"passive","features":"passive"};
const html=t=>"<p>"+t.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll("\n","<br>")+"</p>";
const rx=(r,s)=>s.match(r)?.[1];
export const plainBlock=s=>s.replace(/\[([^\]\n]+)\]\(https?:\/\/[^)\n]+\)/g,"$1")
 .replace(/^#{1,6}\s+/gm,"").replace(/\*+/g,"").replace(/^\s*\|(.+)\|\s*$/gm,(_,r)=>r.replaceAll("|"," ")).trim();
const clean=s=>plainBlock(s).replace(/[–−‒‑]/g,"-").replace(/\u00a0/g," ").replace(/\r/g,"").replace(/[ \t]+/g," ").replace(/^ +| +$/gm,"").trim();
export function basics(s){
 s=clean(s);
 const n=r=>Number(rx(r,s))||null;
 const out={ac:n(/\b(?:armor class|ac)\s*:?\s*(\d+)/i),hp:n(/\b(?:hit points|hp)\s*:?\s*(\d+)/i),walk:n(/\bspeed\s*:?\s*(\d+)/i)};
 const row=rx(/STR\s+DEX\s+CON\s+INT\s+WIS\s+CHA\s+([\s\S]{1,180})/i,s);
 const nums=row?.match(/\b\d{1,2}(?=\s*\(\s*[+-])/g);
 keys.forEach((k,i)=>out[k]=Number(nums?.[i])||n(new RegExp("\\b"+k+"\\s*:?\\s*(\\d{1,2})\\b","i")));
 return out;
}
function features(s,uid){
 let group="passive",last;
 const entries=[];
 s=s.replace(/^([A-Z][A-Za-z -]* Ray):/gm,"$1.");
 s=s.replace(/(?:^|\s)(?:\d+[.)]\s*|\(\d+\)\s*)([A-Z][A-Za-z’' -]{0,42} Ray)[.:]\s*/g,"\n$1. ");
 for(const line of s.split("\n").filter(Boolean)){
 const header=line.toLowerCase().replace(/:$/,"");
 if(Object.hasOwn(groups,header)){group=groups[header];last=null;continue}
 if(/^(environments?|habitats?|treasure)\b/i.test(line)){last=null;continue}
 if(/^(description|source|comments|monster tags|related monsters)\b/i.test(line))break;
 const m=line.match(/^([A-Z][^.:]{0,75}?)\.\s*(.*)$/);
 if(m&&!/^(The |It |Each |If |On |At |When |Hit$|Failure$|Success$|Miss$|Trigger$|Response$|A |An |Until )/.test(m[1])){
 last={name:m[1],text:m[2],group};entries.push(last);
 }else if(last)last.text+="\n"+line;
 }
 return entries.map(({name,text,group})=>{
 const description={value:html(text)},activities={};
 const a=text.match(/(Melee(?: or Ranged)?|Ranged)(?: (Weapon|Spell))? Attack(?: Roll)?\s*:\s*([+-]\s*\d+)/i);
 const rules=text.replace(/\s+/g," ");
 const sv=rules.replace(/DC (\d+) (\w+) saving throw/i,"$2 Saving Throw: DC $1").match(/(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) Saving Throw:\s*DC\s*(\d+)/i);
 const recharge=rx(/Recharge\s*([2-6])/i,name);
 const uses=recharge?{max:"1",spent:0,recovery:[{period:"recharge",formula:recharge}]}:undefined;
 const hit=text.split(/\bHit:\s*/i)[1]??text;
 const failure=rules.split(/\bFailure:\s*|\bsaving throw\s+or\s+(?=take\b|suffer\b)/i);
 const segment=sv&&!a
   ? (failure[1]??rules).split(/\b(?:Success:|Failure or Success:|on a successful save|on a success\b)/i)[0]
   : / Ray$/i.test(name)?hit:hit.replace(/(\d+)\s*ft\./gi,"$1 feet").split(/(?:[.;]|\bor\b|Success:|Failure or Success:|on a failed save)/i)[0];
 const parts=partsFor(segment);
 const type=/^(?:Innate )?Spellcasting/i.test(name)?null:a?"attack":sv?"save":parts.length?"damage":null;
 if(type){
 const _id=uid(),act={_id,type,name,activation:{type:group==="passive"?"special":group,value:Number(rx(/Costs (\d+) Actions/i,name))||1},damage:{parts}};
 if(recharge)act.consumption={targets:[{type:"itemUses",value:"1"}]};
 if(a){
 act.attack={ability:"none",flat:true,bonus:a[3].replace(/\s/g,""),type:{value:/^ranged/i.test(a[1])?"ranged":"melee",classification:/spell/i.test(a[2])?"spell":"weapon"}};
 act.damage.includeBase=false;
 const r=text.match(/(?:reach|range)\s+(\d+)(?:\/(\d+))?\s*ft/i);
 if(r)act.range={value:r[1],long:r[2]?+r[2]:null,units:"ft"};
 }
 if(sv&&!a){act.save={ability:[sv[1].slice(0,3).toLowerCase()],dc:{calculation:"",formula:sv[2]}};act.damage.onSave=/half as much|half damage/i.test(text)?"half":"none"}
 activities[_id]=act;
 }
 const feature=enrich({name,type:"feat",system:{type:{value:"monster"},description,activities,...(uses?{uses}:{})}},rules,uid,sv,group);
 sections.set(feature,group);return feature;
 });
}
export function monster(raw,b,uid){
 const s=clean(raw);
 const info=s.match(/\b(Tiny|Small|Medium|Large|Huge|Gargantuan)(?: or (?:Small|Medium))?\s+(aberration|beast|celestial|construct|dragon|elemental|fey|fiend|giant|humanoid|monstrosity|ooze|plant|undead)(?:\s*\(([^)]*)\))?(?:,\s*([^\n]+))?/i);
 const cr=rx(/^(?:Challenge(?: Rating)?|CR)\s*:?\s*(\d+(?:\/\d+)?)/im,s);
 const rating=cr?Number(cr.split("/")[0])/Number(cr.split("/")[1]||1):null;
 const pb=Number(rx(/(?:Proficiency Bonus|PB)\s*:?\s*\+?(\d+)/i,s))||Math.max(2,1+Math.ceil(rating/4));
 const mod=k=>Math.floor((b[k]-10)/2);
 const details={biography:{value:html(s)},cr:rating};
 const traits={},skills={},abilities={},resources={};
 if(info){traits.size=sizes[info[1].toLowerCase()];details.type={value:info[2].toLowerCase(),subtype:info[3]||""};details.alignment=info[4]||""}
 const speeds={walk:String(b.walk??0)},ranges={};
 const line=k=>rx(new RegExp("^(?:"+k+") *:? *([^\\n]+)","im"),s)||"";
 const speed=line("Speed"),sense=line("Senses");
 for(const k of ["fly","climb","swim","burrow"]){const v=rx(new RegExp(k+" +(\\d+)","i"),speed);if(v)speeds[k]=v}
 for(const k of ["darkvision","blindsight","truesight","tremorsense"]){const v=rx(new RegExp(k+" +(\\d+)","i"),sense);if(v)ranges[k]=+v}
 const attributes={ac:{calc:"flat",flat:b.ac},hp:{value:b.hp,max:b.hp,formula:rx(/(?:HP|Hit Points)\s*:?\s*\d+\s*\(([\dd +\-]+)\)/i,s)||""},movement:{speeds,hover:/hover/i.test(speed),units:"ft"},senses:{ranges,units:"ft"}};
 const init=rx(/Initiative\s*:?\s*([+-]\d+)/i,s);
 if(init)attributes.init={roll:{bonus:String(+init-mod("dex"))}};
 for(const k of keys){
 const save=rx(new RegExp("\\b"+k+" +([+-]\\d+)","i"),line("Saving Throws"))??rx(new RegExp("\\b"+k+"\\s+\\d+\\s+[+-]\\d+\\s+([+-]\\d+)","i"),s);
 const diff=save?+save-mod(k):0;
 abilities[k]={value:b[k],proficient:diff>=pb?1:0,save:{roll:{bonus:String(diff>=pb?diff-pb:diff)}}};
 }
 const names="acrobatics|animal handling|arcana|athletics|deception|history|insight|intimidation|investigation|medicine|nature|perception|performance|persuasion|religion|sleight of hand|stealth|survival".split("|");
 const codes="acr ani arc ath dec his ins itm inv med nat prc prf per rel slt ste sur".split(" ");
 const bases="dex wis int str cha int wis cha int wis int wis cha cha int dex dex wis".split(" ");
 names.forEach((name,i)=>{
 const score=rx(new RegExp(name+" +([+-]\\d+)","i"),line("Skills"));if(!score)return;
 const diff=+score-mod(bases[i]),value=diff>=2*pb?2:diff>=pb?1:0;
 skills[codes[i]]={value,roll:{bonus:String(diff-value*pb)}};
 });
 const lang=line("Languages");if(lang)traits.languages={custom:lang};
 for(const [k,label] of Object.entries({di:"(?:Damage )?Immunities",dr:"(?:Damage )?Resistances",dv:"(?:Damage )?Vulnerabilities",ci:"Condition Immunities"})){
 const t=line(label);if(!t)continue;
 for(const piece of t.split(";")){
 const vals=piece.toLowerCase().trim().split(/,\s*| and /);
 const dest=k==="di"&&vals.every(v=>conditions.includes(v))?"ci":k;
 const obj=traits[dest]??={value:[],custom:""};
 if(vals.every(v=>(dest==="ci"?conditions:types).includes(v)))obj.value.push(...vals);
 else obj.custom+=piece.trim()+"; ";
 }
 }
 const max=rx(/Legendary Action Uses:\s*(\d+)/i,s)??rx(/can take (\d+) legendary actions/i,s);
 if(max)resources.legact={max:+max};
 const lr=rx(/Legendary Resistance \((\d+)\/Day/i,s);if(lr)resources.legres={max:+lr};
 const tail=s.replace(/^[\s\S]*?^(?:Challenge(?: Rating)?|CR)\s*:?[ \t]*\d+[^\n]*\n/im,"");
 const items=features(tail,uid);
 combatActions(items,uid);
 if(/fire giant dreadn[oa]ught/i.test(s.split("\n")[0])){
 for(const item of items){
 if(!/^Shield Charge\b/i.test(item.name))continue;
 for(const act of Object.values(item.system.activities)){
 if(act.type!=="save")continue;
 delete item.flags;
 act.range={override:true,units:"self"};
 act.target={override:true,prompt:true,template:{type:"radius",units:"ft",size:"1",stationary:false},affects:{type:"creature",choice:false}};
 }
 }
 }
 return {type:"npc",system:{abilities,attributes,details,traits,skills,resources},items};
}

const terrain="any arctic coastal desert forest grassland hill mountain planar swamp underdark underwater urban".split(" ");
export function habitatText(raw){
 const lines=clean(raw).split("\n"),out=[];
 for(let i=0;i<lines.length;i++){
 const m=lines[i].match(/^(?:habitats?|environments?)\b\s*:?\s*(.*)$/i);
 if(!m)continue;
 if(m[1])out.push(m[1].split(/\s+Treasure:/i)[0]);
 while(i+1<lines.length&&new RegExp("^(?:(?:"+terrain.join("|")+")s?[, &]*)+$","i").test(lines[i+1]))out.push(lines[++i]);
 }
 return out.join(", ");
}
export function habitat(raw){
 const value=[],extra=[];
 for(const part of raw.split(/[,;|/]+/).map(t=>t.trim()).filter(Boolean)){
 const list=part.toLowerCase().split(/\s+/).filter(x=>!["and","&"].includes(x)).map(x=>x.replace(/s$/,""));
 if(list.some(x=>!terrain.includes(x)))extra.push(part);
 else for(const type of list)if(!value.some(v=>v.type===type))value.push({type,subtype:""});
 }
 return {value,custom:extra.join("; ")};
}
