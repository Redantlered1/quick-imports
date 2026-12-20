export const key="beyond-quick-import";
const unit=String.raw`[\s-]*(?:foot|feet|ft\.?)[\s-]*`;
const measure=(text,suffix)=>Number(text.match(new RegExp("(\\d+)"+unit+suffix,"i"))?.[1])||0;
export function area(text){
 const s=text.toLowerCase().replace(/[‑–—]/g,"-").replace(/\s+/g," ");
 if(/\b(?:straight line|line of sight)\b/.test(s)&&!/\b(?:wide|cone|sphere|cube|emanation|cylinder)\b/.test(s))return null;
 const m=s.match(new RegExp("(\\d+)"+unit+"(?:radius[ -]+)?(?:long[ -]+)?(emanation|cone|line|cube|cylinder|sphere|square|radius)\\b"));
 const len=measure(s,"long\\b");
 const shape=m?.[2]??(/\bline\b/.test(s)&&len?"line":/\bsphere\b/.test(s)&&measure(s,"radius")?"sphere":null);
 if(!shape)return null;
 const size=Number(m?.[1]??len)||measure(s,"radius");
 if(!size)return null;
 const type=shape==="emanation"?"radius":shape==="radius"?(/\b(?:originating from|centered on) (?:itself|the [\w-]+|you)\b/.test(s)?"radius":"sphere"):shape;
 const t={type,size:String(size),units:"ft",stationary:false};
 if(type==="line")t.width=String(measure(s,"wide\\b")||5);
 if(type==="cylinder"){
 const height=measure(s,"(?:high|tall)\\b");
 if(height)t.height=String(height);
 }
 return t;
}
export function partsFor(text){
 const parts=[];
 for(const m of text.matchAll(/(?:\d+\s*\(\s*)?(\d+d\d+(?:\s*[+-]\s*\d+)?|\d+)\s*\)?\s+(acid|bludgeoning|cold|fire|force|lightning|necrotic|piercing|poison|psychic|radiant|slashing|thunder)\s+damage/gi)){
 const formula=m[1].replace(/\s/g,""),dice=formula.match(/^(\d+)d(\d+)(.*)$/i);
 const part=dice&&[4,6,8,10,12,20,100].includes(+dice[2])?{number:+dice[1],denomination:+dice[2],bonus:dice[3].replace(/^\+/,"")}:{custom:{enabled:true,formula}};
 parts.push({...part,types:[m[2].toLowerCase()]});
 }
 return parts;
}
export function enrich(item,rules,uid,sv,group){
 const activities=item.system.activities,first=Object.values(activities)[0];
 const notes=[],meta={notes};
 const spell=/\b(?:innate )?spellcasting\b/i.test(item.name);
 const turn=rules.match(/\b(?:at the (start|end) of (?:each of )?(?:its|the [\w’'-]+|that creature['’]s|a creature['’]s) turns?|(?:starts|ends) (?:its|their) turn)\b/i);
 if(turn){
 meta.turn=/start/i.test(turn[0])?"start":"end";
 meta.distance=measure(rules,"(?:of|from|emanation|radius)")||area(rules)?.size||0;
 notes.push(meta.turn+" of turn · GM reminder");
 }
 if(spell){delete meta.turn;notes.push("Spell list · manual casting");return attach()}
 let save=first?.type==="save"?first:null;
 if(sv&&first?.type==="attack"){
 const id=uid();
 const rider=rules.slice(rules.search(/\b(?:DC\s+\d+|(?:Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) Saving Throw:)/i));
 save=activities[id]={_id:id,type:"save",name:item.name+" · follow-up",activation:{type:"special",value:1},save:{ability:[sv[1].slice(0,3).toLowerCase()],dc:{calculation:"",formula:sv[2]}},damage:{parts:partsFor(rider.split(/\bSuccess:/i)[0])}};
 const before=rules.slice(0,rules.length-rider.length).split(/\bHit:\s*/i).at(-1);
 first.damage.parts=partsFor(before.split(/\bor\b/i)[0]);
 notes.push("Use follow-up separately after a hit");
 }
 if(save){
 save.damage.onSave=/half (?:as much|the|that|damage)|half on (?:a )?success/i.test(rules)?"half":"none";
 if(save.damage.onSave==="half")notes.push("Half damage on success");
 const travel=rules.match(/\benters? (?:a |another |the |each )?(?:[\w-]+ )?(?:creature|target)['’]s space\b/i);
 if(travel&&/\b(?:move[sd]?|movement|speed|travels?)\b/i.test(rules)){
 const limit=rules.match(/moves? (?:up to )?(\d+) (?:feet|ft)/i);
 const cap=rules.match(/(Tiny|Small|Medium|Large|Huge) or smaller/i)?.[1];
 const lower=rules.match(/smaller than (Small|Medium|Large|Huge|Gargantuan)/i)?.[1];
 const sizes=["tiny","small","medium","large","huge","gargantuan"];
 meta.travel={limit:Number(limit?.[1]??0),max:cap?sizes.indexOf(cap.toLowerCase()):lower?sizes.indexOf(lower.toLowerCase())-1:5};
 notes.push("Space entry · once per token per use");
 }
 const fail=rules.split(/\bSuccess:/i)[0];
 meta.prone=/\b(?:knocked|knock|fall|falls|has the|gains the|becomes|is|be) (?:the )?prone\b/i.test(fail)&&!/\b(?:not|isn't|isn’t) knocked prone/i.test(fail);
 meta.push=Number(fail.match(/\b(?:push(?:es|ed)?)(?: (?:the )?(?:target|creature|it))? (?:up to )?(\d+) (?:feet|ft)/i)?.[1]??0);
 if(meta.push&&/direction of (?:its|the .*?) choice|toward|pulls?/i.test(fail)){meta.push=0;notes.push("Choose forced movement manually")}
 if(meta.prone||meta.push)notes.push("GM confirmation · "+[meta.prone?"prone":"",meta.push?"push up to "+meta.push+" ft":""].filter(Boolean).join(", "));
 if((rules.match(/\bDC \d+/gi)??[]).length>1)notes.push("Multiple DCs · verify secondary saves");
 }
 const template=meta.travel?{type:"radius",units:"ft",size:"1",stationary:false}:area(rules);
 if(template){
 let act=save??first;
 if(!act){
 const id=uid();act=activities[id]={_id:id,type:"utility",name:item.name,activation:{type:group==="passive"?"special":group,value:1}};
 }
 if(act.type!=="attack"){
 const dist=Number(rules.match(/\b(?:point|space|location)[^.;]{0,50}?\bwithin (\d+) (?:feet|ft)/i)?.[1]);
 act.range=dist?{override:true,units:"ft",value:String(dist)}:{override:true,units:"self"};
 act.target={override:true,prompt:true,template,affects:{type:"creature",choice:false}};
 if(!meta.travel)notes.push(template.size+" ft "+(template.type==="radius"?"emanation":template.type)+(template.width?" × "+template.width+" ft wide":"")+(template.height?" × "+template.height+" ft high":""));
 if(template.type==="line"&&!measure(rules,"wide\\b"))notes.push("Width assumed 5 ft");
 }
 }
 if(item.system.uses){
 const min=item.system.uses.recovery[0].formula;
 notes.push("Recharge "+min+(min==="6"?"":"–6"));
 }
 if(/\b(?:restrained|paralyzed|poisoned|stunned|frightened|blinded|grappled|charmed|swallowed|engulfed)\b/i.test(rules))notes.push("Other conditions · manual");
 return attach();
 function attach(){if(notes.length)item.flags={[key]:{pattern:meta}};return item}
}
