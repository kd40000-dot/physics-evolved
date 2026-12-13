#!/usr/bin/env python3
# SPDX-License-Identifier: MPL-2.0
"""Apply a narrowly scoped UI bridge to the pinned MPL-2.0 Evolve source."""
from pathlib import Path
import sys
import re
path = Path(sys.argv[1]) / 'src/actions.js'
s = path.read_text()
def replace(old, new):
    global s
    if s.count(old) != 1:
        raise RuntimeError('Expected exactly one upstream anchor: ' + old[:80])
    s = s.replace(old, new, 1)
# Native city actions are appended directly to #city even with labels enabled.
# Route them to their existing district before binding the native action.
replace("        $('#'+tab).append(parent);", """        const peDistrictParent = tab === 'city' && global.settings['cLabels']
            ? document.getElementById('city-dist-' + (c_action.category || 'utility'))
            : null;
        if (peDistrictParent) {
            $(peDistrictParent).append(parent);
        } else {
            $('#'+tab).append(parent);
        }""")
replace('    popover(id,function(){ return undefined; },{\n        in: function(obj){\n            actionDesc(obj.popper,c_action,global[action][type],old,action,type);', '''    // Physics Evolved: preserve authoritative action and description functions.
    const peNode = document.getElementById(id);
    if (peNode && peNode.closest('#mainColumn')) {
        peNode.peAction = {
            old: Boolean(old),
            manual: !old && ['evolution-rna','evolution-dna','city-food','city-lumber','city-stone','city-chrysotile','city-slaughter'].includes(id),
            label: c_action.touchlabel || (action === 'tech' ? 'Unlock' :
                action === 'evolution' ? (type === 'rna' ? 'Produce RNA' : type === 'dna' ? 'Form DNA' : 'Evolve') :
                action === 'genes' || action === 'blood' ? 'Unlock' : 'Build'),
            run: () => {
                if (old) return;
                runAction(c_action,action,type);
                // Resource amounts are committed synchronously by the engine.
                // Repaint only changed resource labels before returning to the UI.
                for (const row of document.querySelectorAll('#resources > .resource')) {
                    if (row.peResource) row.peResource.sync();
                }
                document.dispatchEvent(new Event('pe-action-complete'));
            },
            hasCost: Boolean(c_action.cost) && !old,
            operating: () => !old && Boolean(peNode.querySelector(':scope > .on, :scope > .pe-action-panel > .pe-activation > .on') && Number(global[action]?.[type]?.on)>0),
            affordable: () => !old && checkAffordable(c_action,false,['genes','blood'].includes(action)),
            storageBlocked: () => !old && peStorageBlocked(c_action,['genes','blood'].includes(action)),
            canQueue: () => !old && (action === 'tech' ? Boolean(global.tech.r_queue) && !(c_action.no_queue && c_action.no_queue()) && global.r_queue.queue.length < global.r_queue.max && !global.r_queue.queue.some(item=>item.id===id) :
                !['genes','blood'].includes(action) && !['spcdock-launch_ship'].includes(id) && Boolean(global.tech.queue) && global.queue.queue.reduce((sum,item)=>sum+Math.ceil(item.q/item.qs),0)<global.queue.max &&
                (c_action.queue_complete ? c_action.queue_complete() : Number.MAX_SAFE_INTEGER)>global.queue.queue.filter(item=>item.id===id).reduce((sum,item)=>sum+item.q,0)),
            queue: () => {
                if (!peNode.peAction.canQueue()) return;
                runAction(c_action,action,type,true);
                document.dispatchEvent(new Event('pe-action-complete'));
            },
            timer: () => {
                const raw = ['genes','blood'].includes(action);
                if (old || !c_action.cost || checkAffordable(c_action,false,raw)) return '';
                if (peStorageBlocked(c_action,raw)) return '';
                if (!checkAffordable(c_action,true,raw)) return '';
                const estimate = timeCheck(c_action,false,true).t;
                return Number.isFinite(estimate) && estimate > 0 ? loc('action_ready',[timeFormat(estimate)]) : '';
            },
            progress: () => {
                if (old || !c_action.cost || peStorageBlocked(c_action,['genes','blood'].includes(action))) return null;
                if (checkAffordable(c_action,false,['genes','blood'].includes(action))) return 1;
                const costs = ['genes','blood'].includes(action) ? c_action.cost : adjustCosts(c_action);
                let ratio = 1, any = false;
                for (const key of Object.keys(costs)){
                    const name = key === 'Species' ? global.race.species : key;
                    if (!global.resource[name]) return null;
                    const required = Number(costs[key]());
                    if (required > 0) {
                        any = true;
                        ratio = Math.min(ratio, Math.max(0,global.resource[name].amount / required));
                    }
                }
                return any && ratio < 1 ? ratio : null;
            },
            render: target => actionDesc($(target),c_action,global[action][type],old,action,type,false,true)
        };
        return;
    }
    popover(id,function(){ return undefined; },{
        in: function(obj){
            actionDesc(obj.popper,c_action,global[action][type],old,action,type);''')
replace('export function actionDesc(parent,c_action,obj,old,action,a_type,bres){','export function actionDesc(parent,c_action,obj,old,action,a_type,bres,inline=false){')
replace("    if (action && a_type && 'ontouchstart' in document.documentElement", "    if (!inline && action && a_type && 'ontouchstart' in document.documentElement")
replace('    parent.append($(`<div>${desc}</div>`));','    parent.append($(`<div${inline ? \' class="pe-description"\' : \'\'}>${desc}</div>`));')
replace('                        cost.append($(`<div class="${color} res-${res}" data-${f_res}="${res_cost}">${label}${display_cost}${aria}</div>`));', '''                        if (inline){
                            const have = global.resource[f_res].amount;
                            const row = $('<div class="pe-cost-row"></div>');
                            row.append($('<span class="pe-cost-label"></span>').text(label.replace(/: $/,'')));
                            const state = peCostState(global.resource[f_res],res_cost);
                            row.attr('data-pe-resource',f_res).attr('data-pe-required',res_cost);
                            const value=peCostValue(have,res_cost,state);
                            row.append(value);
                            cost.append(row);
                        } else {
                            cost.append($(`<div class="${color} res-${res}" data-${f_res}="${res_cost}">${label}${display_cost}${aria}</div>`));
                        }''')
replace('            parent.append($(`<div>${effect}</div>`));','            if (inline) parent.append($(\'<div class="pe-effect-heading">Effects:</div>\'));\n            parent.append($(`<div${inline ? \' class="pe-effect"\' : \'\'}>${effect}</div>`));')
# Avoid shared popTimer Vue IDs in inline panels; use fresh static estimates instead.
start=s.index('export function actionDesc(')
end=s.index('\n}',start)+2
part=s[start:end]
part=part.replace("if (obj && obj['time']){","if (obj && obj['time'] && !inline){")
part=part.replace("if (!old && c_action.id.substring(0,5) !== 'blood'", "if (!inline && !old && c_action.id.substring(0,5) !== 'blood'")
s=s[:start]+part+s[end:]
# Supply has a separate native storage structure rather than global.resource.
start = s.index('export function actionDesc(')
end = s.index('export function removeAction(',start)
part = s[start:end]
a = part.index("else if (res === 'Supply'){")
b = part.index("else if (res !== 'Morale'",a)
supply = part[a:b]
old = '                    cost.append($(`<div class="${color} res-${res}" data-${res}="${res_cost}">${label}: ${res_cost}${aria}</div>`));'
assert supply.count(old)==1
supply=supply.replace(old,'''                    if(inline){
                        const p=global.portal.purifier;
                        const state=peCostState({amount:p.supply,max:p.sup_max},res_cost);
                        const row=$('<div class="pe-cost-row"></div>').attr('data-pe-resource','Supply').attr('data-pe-required',res_cost);
                        row.append($('<span class="pe-cost-label"></span>').text(label));
                        const value=peCostValue(p.supply,res_cost,state);
                        row.append(value);cost.append(row);
                    } else {
'''+old+'''
                    }''')
s=s[:start]+part[:a]+supply+part[b:]+s[end:]
path.write_text(s)

# Resource presentation uses the same formatter and source state as the Vue row.
path = Path(sys.argv[1]) / 'src/resources.js'
s = path.read_text()
# Shared compact formatter keeps both Vue and synchronous repaint consistent.
replace("import { templeCount, actions } from './actions.js';", "import { templeCount, actions, peCompactCost } from './actions.js';")
replace('return value ? sizeApproximation(value,0) : value;', 'return peCompactCost(value,2);')
replace('                return sizeApproximation(value,2);\n            },\n            namespace(val){', '                return peCompactCost(value,2);\n            },\n            namespace(val){')
# Only the sidebar count omits capacity; retain the authoritative max in expanded details.
replace('{{ amount | size }} / {{ max | size }}</span></div></div>', '{{ amount | size }}</span></div></div>')
replace('    breakdownPopover(`cnt${name}`,name,\'c\');', '''    const peRow = document.getElementById(`res${name}`);
    if (peRow && peRow.closest('#resources')) {
        const format = (v, precision=2) => v ? sizeApproximation(v,precision) : '0';
        const peStorageAllocation = () => {
            const res=global.resource[name];
            if(!res || !stackable)return [];
            return [['crate','Crates','crates'],['container','Containers','containers']].flatMap(([kind,pool,field])=>{
                const stock=global.resource[pool];
                if(!stock?.display)return [];
                const count=Math.max(0,Number(res[field])||0);
                const available=Math.max(0,Number(stock.amount)||0);
                return [{kind,label:stock.name,count,available,canAdd:available>0,canRemove:count>0}];
            });
        };
        const snapshot = () => {
            const res = global.resource[name];
            if (!res) return null;
            const capped = res.max >= 0;
            const crafted = peRow.classList.contains('crafted');
            const rate = res.diff;
            const seconds = rate > 0 && capped ? Math.max(0,(res.max-res.amount)/rate) :
                rate < 0 ? Math.max(0,res.amount/-rate) : null;
            const sources = [];
            for (const [type,title] of [['c','Storage'],['p','Production']]) {
                const entries = breakdown[type] && breakdown[type][name];
                for (const [label,raw] of Object.entries(entries || {})) {
                    if (typeof raw !== 'string') continue;
                    const val = parseFloat(raw.slice(0,-1));
                    if (!Number.isFinite(val) || val === 0) continue;
                    sources.push({type:title,label:label.replace(/\\+.+$/,''),value:(val>0?'+':'')+format(val,3)+(raw.endsWith('%')?'%':'')});
                }
            }
            // Use the same recipe, bonus and whole-batch limit as native craft().
            const crafting = [];
            const recipe = crafted && !global.race.no_craft && peRow.querySelector('.craftable') ? craftCost(true)[name] : null;
            if(recipe && recipe.length){
                const ratio=craftingRatio(name,'manual');
                const max=Math.max(0,Math.min(...recipe.map(cost=>Math.floor(global.resource[cost.r].amount/cost.a))));
                const multiplier=ratio.multiplier;
                const bonuses=[];
                for(const [kind,entries] of [['Multiplier',ratio.multi_bd],['Tools multiplier',ratio.add_bd]]){
                    for(const [label,raw] of Object.entries(entries||{})){
                        const val=parseFloat(raw);
                        if(Number.isFinite(val)&&val!==0)bonuses.push({kind,label:label.replace(/\\+.+$/,''),value:(val>0?'+':'')+format(val,3)+(String(raw).endsWith('%')?'%':'')});
                    }
                }
                for(const n of [1,5,'A']){
                    const requested=n==='A'?max:n*keyMultiplier();
                    const actual=Math.min(requested,max);
                    crafting.push({label:'+'+n,requested,actual,output:format(requested*multiplier),actualOutput:format(actual*multiplier),inputs:recipe.map(cost=>({name:global.resource[cost.r].name,required:format(requested*cost.a),enough:global.resource[cost.r].amount>=requested*cost.a}))});
                }
                sources.push(...bonuses.map(b=>({type:'Crafting',label:b.label,value:b.value})));
                sources.push({type:'Crafting',label:'Crafted output',value:format(multiplier*100,3)+'%'});
            }
            if(crafted && !recipe && craftCost(true)[name]){
                const ratio=craftingRatio(name,'auto');
                for(const entries of [ratio.multi_bd,ratio.add_bd]){
                    for(const [label,raw] of Object.entries(entries||{})){
                        const val=parseFloat(raw);
                        if(Number.isFinite(val)&&val!==0)sources.push({type:'Crafting',label:label.replace(/\\+.+$/,''),value:(val>0?'+':'')+format(val,3)+(String(raw).endsWith('%')?'%':'')});
                    }
                }
            }
            const allocation = peStorageAllocation();

            for(const [label,val] of Object.entries(breakdown.p?.consume?.[name]||{})){
                if(Number.isFinite(Number(val))&&Number(val)!==0)sources.push({type:'Production',label:label.replace(/\\+.+$/,''),value:(Number(val)>0?'+':'')+format(Number(val),3)});
            }
            for(const [type,title] of [['c','Storage'],['p','Production']]){
                for(const [label,raw] of Object.entries(breakdown[type]?.Global||{})){
                    if(typeof raw!=='string')continue;
                    const val=parseFloat(raw);
                    if(Number.isFinite(val)&&val!==0)sources.push({type:title,label:label.replace(/\\+.+$/,''),value:(val>0?'+':'')+format(val,3)+(raw.endsWith('%')?'%':'')});
                }
            }
            return { crafting, allocation, name:res.name.replace('_',' '), amount:format(res.amount), exactAmount:String(res.amount), exactCapacity:capped?String(res.max):null, capacity:capped?format(res.max):null,
                count:crafted?format(res.amount):(format(res.amount)+' / '+format(res.max)),
                rate:format(rate), seconds, direction:rate<0?'To empty':'To capacity', sources };
        };
        peRow.peResource = {
            snapshot,
            allocate(kind,delta){
                const entry=peStorageAllocation().find(item=>item.kind===kind);
                if(!entry || (delta!==1 && delta!==-1))return false;
                if(delta>0&&!entry.canAdd || delta<0&&!entry.canRemove)return false;
                // Same native handlers as the Storage tab, including key
                // multipliers and authoritative availability/capacity limits.
                if(kind==='crate'){
                    if(delta>0)assignCrate(name);else unassignCrate(name);
                }else if(kind==='container'){
                    if(delta>0)assignContainer(name);else unassignContainer(name);
                }else return false;
                return true;
            },
            sync(){
                const res = global.resource[name];
                const count = document.getElementById(`cnt${name}`);
                if (!res || !count) return;
                const fullness = res.max > 0 ? Math.max(0,Math.min(100,res.amount/res.max*100)) : 0;
                const level = Math.round(fullness*10)/10+'%';
                if(peRow.style.getPropertyValue('--pe-storage')!==level) peRow.style.setProperty('--pe-storage',level);
                const expected = peCompactCost(name === 'Horseshoe' && !global.race['hooved'] && eventActive('fool',2023) && res.max < 0 ? 5 : res.amount,2);
                const exact = String(res.amount);
                if(count.getAttribute('aria-label')!==exact)count.setAttribute('aria-label',exact);
                if (count.textContent !== expected) {
                    // Vue's VNode retains a reference to its original text node.
                    // Replacing textContent detaches that node and freezes subsequent updates.
                    if (count.childNodes.length === 1 && count.firstChild.nodeType === 3) {
                        count.firstChild.nodeValue = expected;
                    }
                    if (peRow.__vue__) peRow.__vue__.$forceUpdate();
                }
            }
        };
    }
    breakdownPopover(`cnt${name}`,name,'c');''')
path.write_text(s)

# Theme changes must retain the mobile layout class.
path = Path(sys.argv[1]) / 'src/index.js'
s = path.read_text()
replace("                $('html').addClass(global.settings.font);", "                $('html').addClass(global.settings.font);\n                $('html').addClass('pe');")
path.write_text(s)

# Stable, locale-independent identifiers for native save actions.
s = path.read_text()
replace('class="button" @click="saveImport"', 'id="pe-native-import" class="button" @click="saveImport"')
replace('class="button" @click="saveExport"', 'id="pe-native-export" class="button" @click="saveExport"')
replace('class="button" @click="saveExportFile"', 'id="pe-native-export-file" class="button" @click="saveExportFile"')
path.write_text(s)

# Prevent the desktop tab animation from briefly showing old gameplay in a workspace.
s = path.read_text()
replace('id="mainTabs" v-model="s.civTabs" :animated="s.animated"', 'id="mainTabs" v-model="s.civTabs" :animated="false"')
path.write_text(s)

# Do not install desktop count/rate popovers or hover cross-highlights on
# sidebar resources; inline resource panels are their mobile replacement.
path = Path(sys.argv[1]) / 'src/resources.js'
s = path.read_text()
replace('function breakdownPopover(id,name,type){', '''function breakdownPopover(id,name,type){
    const target = document.getElementById(id);
    if (target && target.closest('#resources')) return;''')
replace("    $(`#res${name}`).on('mouseover',function(){", "    $(`#res${name}`).on('mouseover',function(){\n        if (document.documentElement.classList.contains('pe')) return;")
path.write_text(s)

# Force queueing through the existing engine branch, without changing user key settings.
path = Path(sys.argv[1]) / 'src/actions.js'
s = path.read_text()
start = s.index('function runAction(c_action,action,type){')
end = s.index('\nexport function postBuild', start)
part = s[start:end]
part = part.replace('function runAction(c_action,action,type){','function runAction(c_action,action,type,peForceQueue=false){')
part = part.replace('global.settings.qKey && keyMap.q','(peForceQueue || (global.settings.qKey && keyMap.q))')
part = part.replace("let keyMult = c_action['no_multi'] ? 1 : keyMultiplier();","let keyMult = peForceQueue || c_action['no_multi'] ? 1 : keyMultiplier();")
s = s[:start]+part+s[end:]
# The dedicated queue view uses the same queue arrays, capacity and removal
# semantics as native controls. No simulation or progression rules are changed.
s += '''
// Presentation-only formatter for expanded action costs. Keep native
// quantities and capacity checks unrounded, independent of display notation.
const peCostNumberFormat = new Intl.NumberFormat(undefined,{maximumFractionDigits:2,useGrouping:false});
window.peFormatOfflineAmount = value => peCompactCost(value,2);
export function peCompactCost(value,precision=1){
    const n=Number(value);
    if(!Number.isFinite(n)||Math.abs(n)<1000)return sizeApproximation(n,precision);
    const suffixes=['','K','M','B','T','Qa','Qi','Sx','Sp','Oc'];
    let tier=Math.floor(Math.log10(Math.abs(n))/3);
    if(tier>=suffixes.length)return n.toExponential(2).replace(/(\\.\\d*?[1-9])0+e|\\.0+e/,'$1e').replace('e+','e');
    let scaled=n/10**(tier*3);
    // Promote rounded 1000K to 1M rather than displaying a wider number.
    if(Math.round(Math.abs(scaled)*100)/100>=1000){
        tier++;
        if(tier>=suffixes.length)return n.toExponential(2).replace(/(\\.\\d*?[1-9])0+e|\\.0+e/,'$1e').replace('e+','e');
        scaled=n/10**(tier*3);
    }
    return peCostNumberFormat.format(scaled)+suffixes[tier];
}
function peCostValue(have,required,state){
    const exact=String(have)+' / '+String(required);
    const status=state==='storage'?'; insufficient storage capacity':state==='waiting'?'; insufficient resources':'';
    const value=$('<span class="pe-cost-value"></span>').attr('data-pe-cost-state',state).attr('aria-label',exact+status);
    if(state==='storage')value.addClass('has-text-danger');
    else if(state==='waiting')value.addClass('has-text-warning');
    value.append($('<span class="pe-cost-number"></span>').text(peCompactCost(have)));
    value.append(document.createTextNode(' / '));
    value.append($('<span class="pe-cost-number"></span>').text(peCompactCost(required)));
    return value;
}
function peCostState(resource,required){
    if (!resource || Number(resource.amount)>=Number(required)) return 'met';
    // Negative capacity values represent uncapped/special crafted resources.
    const max=Number(resource.max);
    return Number.isFinite(max)&&max>=0&&Number(required)>max?'storage':'waiting';
}
function peStorageBlocked(c_action,raw){
    if (!c_action.cost) return false;
    const costs=raw?c_action.cost:adjustCosts(c_action);
    return Object.keys(costs).some(key=>{
        if(key==='Supply'){
            const p=global.portal?.purifier;
            return p&&peCostState({amount:p.supply,max:p.sup_max},costs[key]())==='storage';
        }
        const res=global.resource[key==='Species'?global.race.species:key];
        return res&&peCostState(res,costs[key]())==='storage';
    });
}
window.peQueues = {
    snapshot(){
        return [
            {kind:'build',enabled:Boolean(global.tech.queue),max:global.queue.max,paused:global.queue.pause,
             used:global.queue.queue.reduce((sum,item)=>sum+Math.ceil(item.q/item.qs),0),
             items:global.queue.queue.map(item=>({id:item.id,label:item.label,q:item.q,time:timeFormat(item.time),blocked:item.cna}))},
            {kind:'tech',enabled:Boolean(global.tech.r_queue),max:global.r_queue.max,paused:global.r_queue.pause,
             used:global.r_queue.queue.length,
             items:global.r_queue.queue.map(item=>({id:item.id,label:item.label,q:1,time:timeFormat(item.time),blocked:item.cna}))}
        ];
    },
    change(kind,operation,index,id){
        if(!['build','tech'].includes(kind))return;
        const build=kind==='build';
        if(!(build?global.tech.queue:global.tech.r_queue))return;
        const state=build?global.queue:global.r_queue;
        if(operation==='pause')state.pause=!state.pause;
        else {
            if(!Number.isInteger(index)||state.queue[index]?.id!==id)return;
            if(operation==='remove'){
                if(build&&state.queue[index].q>state.queue[index].qs)state.queue[index].q-=state.queue[index].qs;
                else state.queue.splice(index,1);
            } else if(operation==='up'||operation==='down'){
                const next=index+(operation==='up'?-1:1);
                if(next<0||next>=state.queue.length)return;
                state.queue.splice(next,0,state.queue.splice(index,1)[0]);
            } else return;
        }
        if(build)buildQueue(); else {resQueue();drawTech();}
    }
};
'''
path.write_text(s)

# Make the existing native worker allocation methods accept an explicit
# integer count; ordinary event arguments still use the upstream multiplier.
path = Path(sys.argv[1]) / 'src/jobs.js'
s = path.read_text()
# Native loadJob overwrites the professor impact with 0.5 even when the
# native mid loop has already derived the shelving bonus. Preserve the
# same source-derived value at reload rather than lose production until
# the next mid tick. New/unresearched civilizations keep the native base.
replace("    loadJob('professor',define,0.5,6,'advanced');", "    loadJob('professor',define,global.tech['science'] >= 3 && global.city['library'] ? 0.5 + global.city.library.count * 0.01 : 0.5,6,'advanced');")
start=s.index('    var id = servant ?')
end=s.index('\nexport function loadServants',start)
part=s[start:end]
assert part.count('let keyMult = keyMultiplier();') == 4
part=part.replace('add(){','add(amount){').replace('sub(){','sub(amount){')
part=part.replace('let keyMult = keyMultiplier();','let keyMult = Number.isSafeInteger(amount) && amount > 0 ? amount : keyMultiplier();')
anchor='    popover(id, function(){'
assert part.count(anchor)==1
part=part.replace(anchor, '''    const peJob=document.getElementById(id);
    if(peJob && peJob.__vue__){
        peJob.peAllocate=(direction,amount)=>{
            if (!servant && global.civic.d_job===job) return;
            let limit=servant ? (direction==='add'?global.race.servants.max-global.race.servants.used:global.race.servants.jobs[job]) :
                (direction==='add'?Math.min(global.civic[global.civic.d_job]?.workers||0,global.civic[job].max===-1?Number.MAX_SAFE_INTEGER:global.civic[job].max-global.civic[job].workers):global.civic[job].workers);
            const count=Math.max(0,Math.floor(Math.min(limit,amount)));
            if(count>0)peJob.__vue__[direction](count);
        };
    }
    popover(id, function(){''')
s=s[:start]+part+s[end:]
path.write_text(s)

# Training is actually advanced only while workers < max in the simulation.
path = Path(sys.argv[1]) / 'src/civics.js'
s = path.read_text()
replace('<div class="training"><span>', '<div class="training" v-show="g.workers < g.max"><span>')
path.write_text(s)

# Preserve native informational content, but render selected desktop hover
# popovers inline on explicit taps in the mobile interface.
path = Path(sys.argv[1]) / 'src/functions.js'
s = path.read_text()
replace("    if (!opts.hasOwnProperty('placement')){ opts['placement'] = 'bottom'; }\n    if (opts['bind']){", '''    if (!opts.hasOwnProperty('placement')){ opts['placement'] = 'bottom'; }
    if(id==='versionLog')return; // version is already shown in About
    const peTarget=$(opts.elm)[0];
    const peResource=peTarget?.closest('#resources > .resource');
    if(peResource){
        if(peResource.peResource)return; // ordinary and crafting details already supplied by snapshot
        // Prestige descriptions have no resource snapshot. Preserve the native text.
        if(!opts.in&&!opts.out){
            peResource.peResource={
                snapshot:()=>({name:peResource.querySelector('.res')?.textContent||'',capacity:null,rate:null,seconds:null,sources:[],crafting:[]}),
                sync:()=>{},
                describe:panel=>{const box=$(panel);box.empty();if(content)box.append(typeof content==='function'?content({this:peTarget,popper:box}):content);}
            };
            return;
        }
    }
    // Simple top-bar information (including a pet restored from a save)
    // must live in the calendar panel, never beside the full-height game.
    const peCalendarInfo=peTarget?.closest('#topBar') && !opts.in && !opts.out;
    if (peCalendarInfo || ['race','morale','powerStatus','topBarPlanet','topBarUniverse','topBarSimulation','astroSign','infoTimer','playerPet'].includes(id) || /^(civ-|servant-)/.test(id)){
        const target=peTarget;
        if(target){
            const host=target.closest('.job') || target.closest('#race') || target.closest('#topBar');
            if(host){
                const render=panel=>{
                    const box=$(panel);box.empty();
                    if(content)box.append(typeof content==='function'?content({this:target,popper:box}):content);
                    if(typeof opts.in==='function')opts.in({this:target,popper:box,id:'pe-inline-info'});
                };
                if(host.matches('.job')){
                    host.peDescribe=render;
                    return;
                }
                if(host.id==='topBar'){
                    if(!host.peInfo)host.peInfo=new Map();
                    host.peInfo.set(id,{target,render});
                    return;
                }
                if(!host.peInfo)host.peInfo=new Map();
                const existing=host.peInfo.get(id);
                if(existing&&existing.target===target){existing.render=render;return;}
                if(existing){existing.button.remove();existing.panel.remove();}
                const button=document.createElement('button');
                button.type='button';button.className='pe-status-toggle';
                button.setAttribute('aria-label',id==='race'?'Species details':id==='powerStatus'?'Power details':'Morale details');
                button.setAttribute('aria-expanded','false');
                button.innerHTML=window.peIconMarkup('chevron');
                const panel=document.createElement('div');panel.className='pe-inline-info pe-status-info';
                panel.dataset.info=id;panel.hidden=true;
                const entry={target,button,panel,render};
                button.addEventListener('click',()=>{
                    panel.hidden=!panel.hidden;
                    button.setAttribute('aria-expanded',String(!panel.hidden));
                    if(!panel.hidden)entry.render(panel);
                });
                target.after(button);
                if(id==='race')button.after(panel);else (target.closest('.morale-contain,.power')||button).after(panel);
                host.peInfo.set(id,entry);
                return;
            }
        }
    }
    const district=peTarget?.closest('#city > [id^="city-dist-"]');
    if(district&&id.startsWith('dist-')){
        district.classList.add('pe-district');
        district.peDistrict={target:peTarget,render:panel=>{
            const box=$(panel);box.empty();
            if(content)box.append(typeof content==='function'?content({this:peTarget,popper:box}):content);
        }};
        // Apply the persisted preference in the native draw call, not on
        // the next 500 ms refresh. CSS masks any uninitialized district.
        window.peInstallDistrict?.(district);
        return;
    }
    const military=peTarget?.closest('#garrison,#c_garrison');
    if(military&&/^(garrison|cGarrison|garRivaldesc2)/.test(id)){
        if(peTarget.closest('.launch.pe-military-card'))return; // direct native assessment below

        // Group statistics under Garrison, campaign/battalion under their
        // existing selector labels, and assessments under the rival title.
        const group=peTarget.closest('.tactics,.launch')||military.querySelector('.header');
        if(group){
            const heading=group.querySelector('.tactics > span:first-child,.launch > div:first-child,h2')||group.firstElementChild;
            if(!group.peMilitaryInfo)group.peMilitaryInfo=new Map();
            group.peMilitaryInfo.set(id,{target:peTarget,heading,render(panel){
                const uid='pe-military-'+id;
                const box=$('<div class="pe-military-entry"></div>').attr('id',uid);
                $(panel).append(box);
                if(content)box.append(typeof content==='function'?content({this:peTarget,popper:box}):$(content).clone());
                if(typeof opts.in==='function')opts.in({this:peTarget,popper:box,id:uid});
            },cleanup(panel){clearElement($(panel));}});
            return;
        }
    }
    if (opts.bind){
        // Remaining native informational popovers: explicit inline disclosure,
        // preserve the native #popper binding contract for live Vue callbacks.
        // No positioning library or hover listener is used on mobile.
        $(opts.elm).each(function(){
            const target=this;
            if(!target.isConnected)return;
            if(!target.peNativeInfo)target.peNativeInfo=new Map();
            const previous=target.peNativeInfo.get(id);
            if(previous){previous.remove();target.peNativeInfo.delete(id);}
            const anchor=target.closest('.market-item,.job,.action,.barracks,.tactics,.launch,.modal_bd,li,tr')||target.closest('div')||target;
            const details=document.createElement('details');details.className='pe-native-disclosure';
            const summary=document.createElement('summary');
            const title=(target.getAttribute('aria-label')||target.textContent||'').trim();
            const foundryRow=anchor.matches('.job')&&anchor.parentElement?.matches('#foundry,#skilledServants');
            summary.textContent=foundryRow?'Details':title&&title.length<=55&&!/^[\\d\\s.,/%+-]+$/.test(title)?title:'Details';
            const panel=document.createElement('div');panel.className='pe-native-info';
            details.append(summary,panel);
            if(foundryRow){
                anchor.classList.add('pe-foundry-row');
                details.classList.add('pe-foundry-disclosure');
                summary.setAttribute('aria-label',(anchor.querySelector('h3')?.textContent.trim()||'Crafter')+' details');
                anchor.append(details);
            }else if(anchor.matches('tr')){
                const td=anchor.lastElementChild;if(td)td.append(details);else return;
            }else if(anchor.matches('li'))anchor.append(details);
            else if(anchor.parentElement===document.body || anchor===document.body){
                // A top-level flex sibling must never consume the game pane.
                // Keep remaining complex native disclosures in their own host.
                const host=anchor===document.body?document.getElementById('mainColumn'):anchor;
                if(!host)return;
                host.append(details);
            }else anchor.after(details);
            details.peTarget=target;target.peNativeInfo.set(id,details);
            summary.addEventListener('click',event=>{
                event.preventDefault();
                if(details.open){if(document.getElementById('popper')?.parentElement===panel)clearPopper();details.open=false;return;}
                clearPopper();
                details.open=true;
                const box=$('<div id="popper" class="pe-inline-native"></div>').attr('data-id',id);
                $(panel).append(box);
                if(content)box.append(typeof content==='function'?content({this:target,popper:box}):$(content).clone());
                if(typeof opts.in==='function')opts.in({this:target,popper:box,id:'popper'});
                // Keep native cleanup callbacks paired with the inline instance.
                box[0].peClose=()=>{if(typeof opts.out==='function')opts.out({this:target,popper:box,id:'popper'});details.open=false;};
            });
        });
        return;
    }
    if (opts['bind']){''')
# Inline disclosures use native singleton cleanup.
replace('    $(`#popper`).hide();', '''    const peInline=document.getElementById('popper');
    if(peInline?.peClose){const close=peInline.peClose;delete peInline.peClose;close();}
    $(`#popper`).hide();''')
path.write_text(s)

# Use compact date labels while preserving the original locale labels
# as accessible titles. Keep pause and weather controls inside Vue.
path=Path(sys.argv[1]) / 'src/index.js'
s=path.read_text()
replace('<span class="year">${loc(\'year\')} <span class="has-text-warning">{{ city.calendar.year }}</span></span>', '<span class="year" title="${loc(\'year\')}">Y<span class="has-text-warning">{{ city.calendar.year }}</span></span>')
replace('<span class="day">${loc(\'day\')} <span class="has-text-warning">{{ city.calendar.day }}</span></span>', '<span class="day" title="${loc(\'day\')}">D<span class="has-text-warning">{{ city.calendar.day }}</span></span>')
path.write_text(s)

# Replace the original punctuation-heavy garrison rating header with
# semantic rows, retaining each native Vue expression and locale string.
path=Path(sys.argv[1]) / 'src/civics.js'
s=path.read_text()
old='<h2 class="has-text-warning">${loc(\'civics_garrison\')}</h2> - <span class="has-text-success"><span class="defenseRating">'
new=old.replace('</h2> - ','</h2>')
assert s.count(old)==2
s=s.replace(old,new)
s=s.replace('</span> - <span class="soldierRating">','</span><span class="soldierRating">')
path.write_text(s)

# Export only the callback queue's occupancy for the guarded analytical path.
path = Path(sys.argv[1]) / 'src/actions.js'
s = path.read_text()
replace("export function doCallbacks(){", "export function peHasCallbacks(){ return callback_queue.size > 0 || callback_repeat.size > 0; }\nexport function doCallbacks(){")
path.write_text(s)

# Physics Evolved conserved offline reserve: keep the native loop dispatcher,
# replace only scheduling, legacy accelerated-time accounting and lifecycle saves.
import shutil
shutil.copyfile(Path(__file__).resolve().parents[1] / 'engine/pe-clock.js', Path(sys.argv[1]) / 'src/pe-clock.js')
shutil.copyfile(Path(__file__).resolve().parents[1] / 'engine/pe-offline.js', Path(sys.argv[1]) / 'src/pe-offline.js')
shutil.copyfile(Path(__file__).resolve().parents[1] / 'engine/pe-civilization.js', Path(sys.argv[1]) / 'src/pe-civilization.js')
shutil.copyfile(Path(__file__).resolve().parents[1] / 'engine/pe-calendar.js', Path(sys.argv[1]) / 'src/pe-calendar.js')
shutil.copyfile(Path(__file__).resolve().parents[1] / 'engine/pe-population.js', Path(sys.argv[1]) / 'src/pe-population.js')
shutil.copyfile(Path(__file__).resolve().parents[1] / 'engine/pe-industry.js', Path(sys.argv[1]) / 'src/pe-industry.js')
shutil.copyfile(Path(__file__).resolve().parents[1] / 'engine/pe-queue.js', Path(sys.argv[1]) / 'src/pe-queue.js')
shutil.copyfile(Path(__file__).resolve().parents[1] / 'engine/pe-resource-solver.js', Path(sys.argv[1]) / 'src/pe-resource-solver.js')
shutil.copyfile(Path(__file__).resolve().parents[1] / 'engine/pe-resource-trace.js', Path(sys.argv[1]) / 'src/pe-resource-trace.js')
path = Path(sys.argv[1]) / 'src/functions.js'
s = path.read_text()
s = "import { recordResourceOperation, verifyTrackedOperation } from './pe-resource-trace.js';\nimport { recordOfflineOperation } from './pe-civilization.js';\n" + s
replace("export function modRes(res,val,notrack){", "export function modRes(res,val,notrack){\n    recordResourceOperation(res,val,notrack);\n    recordOfflineOperation(res,val,notrack);\n    return verifyTrackedOperation(global, tmp_vars.resource, res, val, notrack, () => peNativeModRes(res,val,notrack));\n}\nfunction peNativeModRes(res,val,notrack){")
start = s.index('export function gameLoop(act){')
end = s.index('// Computes the relative', start)
s = s[:start] + """export function gameLoop(act){
    if(act === 'start') window.peTimeClock?.setRunning(true);
    else if(act === 'stop') window.peTimeClock?.setRunning(false);
}

""" + s[end:]
start = s.index('export function addATime(currentTimestamp){')
end = s.index('window.exportGame', start)
s = s[:start] + """export function addATime(currentTimestamp){
    // Exporting or unpausing must not independently grant offline time.
    window.peTimeClock?.checkpoint();
}
export function exceededATimeThreshold(currentTimestamp){ return false; }

""" + s[end:]
path.write_text(s)
path = Path(sys.argv[1]) / 'src/main.js'
s = path.read_text()
# Preserve the original dependency initialization order of the cyclic engine.
replace("import { actions, updateDesc,", "import { peHasCallbacks, actions, updateDesc,")
replace("function execGameLoops(periods = 1){", "let peReplayQuiet = false;\nfunction peRunClock(periods, quiet = false, linear = false){\n    peReplayQuiet = quiet;\n    try { execGameLoops(periods, linear); }\n    finally { peReplayQuiet = false; }\n}\nfunction execGameLoops(periods = 1, linear = false){")
replace("    while (webWorker.s && periods--){\n        ++loopTick;", "    const step = linear ? periods : 1;\n    while (webWorker.s && periods > 0){\n        periods -= step;\n        loopTick += step;")
replace("        fastLoop();\n        if (doMid){ midLoop(); }", "        if (step > 1){\n            const period = webWorker.mt;\n            try { webWorker.mt = period * step; fastLoop(step); }\n            finally { webWorker.mt = period; }\n        } else { fastLoop(); }\n        if (doMid){ midLoop(); }")
replace("function fastLoop(){\n    if (!global.race['no_craft']){", "function fastLoop(periods = 1){\n    if (!peReplayQuiet && !global.race['no_craft']){")
replace("    var time_multiplier = 0.25;", "    var time_multiplier = 0.25 * periods;")
# The existing guarded RNA-only batch now uses the independent solver
# for its final amount. Keep modRes's native delta/buffer bookkeeping,
# diffCalc, and all periodic dispatchers intact. No civilization skips.
s = "import { createOfflineProgression, predictOfflineRna, createAnalyticalEvolutionAdapter } from './pe-offline.js';\nimport { createCivilizationAdapter, recordOfflineFoundry, recordOfflineFuel } from './pe-civilization.js';\n" + s
replace("            modRes('RNA',global.evolution['organelles'].count * rna_multiplier * global_multiplier * time_multiplier);", "            const peRnaDelta = global.evolution['organelles'].count * rna_multiplier * global_multiplier * time_multiplier;\n            const peRnaPrediction = periods > 1 ? predictOfflineRna(global.resource.RNA, peRnaDelta / periods, periods) : null;\n            modRes('RNA', peRnaDelta);\n            if (peRnaPrediction !== null) global.resource.RNA.amount = peRnaPrediction;")

replace("    let el = $(`#res${res} .diff`);\n    if (global.race['decay']){", "    if (peReplayQuiet) return; // Numeric rates above remain authoritative.\n    let el = $(`#res${res} .diff`);\n    if (global.race['decay']){")
# These scans only update button affordability classes and displayed ETAs.
# Preserve native queue processing, resource caps, and all simulation events.
# City and space scans also write ETA fields, so leave those intact.
start_mid = s.index('function midLoop(){')
end_mid = s.index('function longLoop(){', start_mid)
mid = s[start_mid:end_mid]
for anchor in ['Object.keys(actions.evolution).forEach(function (action){','Object.keys(actions.tech).forEach(function (action){']:
    assert mid.count(anchor) == 1, anchor
    mid = mid.replace(anchor, 'if (!peReplayQuiet) ' + anchor)
s = s[:start_mid] + mid + s[end_mid:]
replace("    resourceAlt();\n\n    $(`.costList`).each(function (){", "    if (peReplayQuiet) return; // Remaining mid-loop work is presentation only.\n    resourceAlt();\n\n    $(`.costList`).each(function (){")
replace("import { enableDebug, updateDebugData } from './debug.js';", "import { enableDebug, updateDebugData } from './debug.js';\nimport { installTimeClock, planLinearEvolutionBatch } from './pe-clock.js';")
s = "import { createResourceTrace } from './pe-resource-trace.js';\n" + s
replace("let peReplayQuiet = false;", "let peReplayQuiet = false;\nconst peResourceTrace = createResourceTrace();\nwindow.peResourceDiagnostics = { start: count => peResourceTrace.start(count), startExperimental: (count, replace = false) => { if(global.settings.expose) peResourceTrace.startExperimental(count, replace); }, snapshot: () => peResourceTrace.snapshot(), stop: () => peResourceTrace.stop() };")
replace("} else { fastLoop(); }", "} else {\n            peResourceTrace.begin(global, loopTick, webWorker.midRatio, webWorker.longRatio);\n            peResourceTrace.startTiming();\n            try { fastLoop(); }\n            finally { peResourceTrace.end(global); }\n        }")

start = s.index('if (window.Worker){\n    webWorker.w = new Worker("evolve/evolve.js");')
end = s.index('resourceAlt();', start)
s = s[:start] + "installTimeClock(peRunClock, { getGlobal: () => global, save, webWorker, atrack, loopTimers, getPhase: () => loopTick, setPhase: value => { loopTick=value; }, offline: createOfflineProgression({ run: peRunClock, advanceCivilization: createCivilizationAdapter({ getGlobal: () => global, getPhase: () => loopTick, setPhase: value => { loopTick=value; }, getRatios: () => ({mid:webWorker.midRatio,long:webWorker.longRatio}), run: peRunClock, hasCallbacks: peHasCallbacks, ready: () => !firstRun && webWorker.s, diagnosticsActive: () => peResourceTrace.isSampling(), getIndustrialState: () => ({p_on,support_on,int_on,gal_on,spire_on,power_generated}) }), advanceEvolution: createAnalyticalEvolutionAdapter({ getGlobal: () => global, getPhase: () => loopTick, setPhase: value => { loopTick=value; }, getRatios: () => ({mid:webWorker.midRatio,long:webWorker.longRatio}), run: peRunClock, hasCallbacks: peHasCallbacks, ready: () => !firstRun && webWorker.s, diagnosticsActive: () => peResourceTrace.isSampling(), longSkipReady: peEvolutionLongReady, skipLongBookkeeping: n => { kplv = ((kplv-1-n)%60+60)%60+1; }, random: peOfflineRandom, runBoundary: peEvolutionBoundary }), planEvolution: limit => firstRun ? 1 : planLinearEvolutionBatch(global, loopTick, webWorker.midRatio, webWorker.longRatio, limit, peHasCallbacks()) }), onComplete: report => messageQueue('Offline progression: '+timeFormat(report.processed/1000)+' processed.', 'success', false, ['progress']) });\n\n" + s[end:]
start = s.index('    const currentTimestamp = date.valueOf();')
end = s.index("    if (global.race.species !== 'protoplasm' && (global.stats.days + global.stats.tdays)", start)
s = s[:start] + "    // The reserve clock checkpoints complete ticks at real-time intervals.\n" + s[end:]
start = s.index('    if (global.settings.pause && webWorker.s){', start)
end = s.index('\n}\n\nfunction buildGene', start)
s = s[:start] + s[end:]
replace("            if (!global.settings.pause && !webWorker.s){\n                gameLoop('start');\n            }", "            if (global.settings.pause) gameLoop('stop');\n            else gameLoop('start');")
# Certified ordinary evolution: native final tick owns the actual event
# effect and its countdown reset. Do not reroll an analytically scheduled
# event, including when it is the immediately following native tick.
replace("        if (Math.rand(0,global.event.t) === 0){", """        if (peMajorDecision === null) delete global.settings.peEvolutionMajor;
        if (peMajorDecision === null ? Math.rand(0,global.event.t) === 0 : peMajorDecision){""")
replace("let peReplayQuiet = false;", """let peReplayQuiet = false;
let peMajorDecision = null;
function peEvolutionBoundary(decision,quiet){
    peMajorDecision=decision;
    try { return peRunClock(1,quiet,false,true); }
    finally { peMajorDecision=null; }
}
function peOfflineRandom(){
    if(!window.crypto?.getRandomValues)return NaN;
    const words=new Uint32Array(2);
    window.crypto.getRandomValues(words);
    return ((words[0]>>>5)*67108864+(words[1]>>>6))/9007199254740992;
}
function peEvolutionLongReady(g){
    if(g.race.species!=='protoplasm'||g.eden?.mech_station||
        (g.stats?.achieve?.endless_hunger&&g.city?.banquet?.on))return false;
    const now=new Date();
    // Real-date holidays, unlike in-game days, remain fixed across a
    // synchronous leap. Require their native state to be initialized.
    if(now.getHours()===23&&now.getMinutes()===59)return false;
    const christmas=now.getMonth()===11&&now.getDate()>=17&&now.getDate()<=24;
    if(christmas?(g.tech.santa!==1||!g.special?.gift?.['g'+now.getFullYear()]):Object.hasOwn(g.tech,'santa'))return false;
    if(Boolean(eventActive('fool'))!==$('body').hasClass('fool'))return false;
    return Number.isSafeInteger(kplv)&&kplv>0&&kplv<=60;
}
""")
# Separate the audited independent tail from the mixed civilization body.
# Keep the original calls in their original order, at the same tick frequency.
fast_start = s.index('function fastLoop(periods = 1){')
tail_start = s.index("    if (global.civic['garrison'] && global.civic.garrison.workers < global.civic.garrison.max){", fast_start)
tail_end = s.index('    // main resource delta tracking', tail_start)
tail = s[tail_start:tail_end]
assert '// carport repair' in tail
s = s[:tail_start] + '    peFastDiscreteTail(time_multiplier);\n\n' + s[tail_end:]
fast_end = s.index('function midLoop(){', fast_start)
s = s[:fast_end] + 'function peFastDiscreteTail(time_multiplier){\n' + tail + '}\n\n' + s[fast_end:]
# Mark operation boundaries for shadow reports; the markers never change gameplay.
s = "import { tmp_vars } from './vars.js';\n" + s
fast_start = s.index('function fastLoop(periods = 1){')
fast_end = s.index('function peFastDiscreteTail(time_multiplier){', fast_start)
fast = s[fast_start:fast_end]
income_anchor = "        // Resource Income\n        let hunger = fed ? 1 : 0.5;"
unlock_anchor = "        // Detect new unlocks\n        if (!global.settings.showResearch"
assert fast.count(income_anchor) == 1, 'Expected one civilization income anchor in fastLoop'
assert fast.count(unlock_anchor) == 1, 'Expected one civilization unlock anchor in fastLoop'
assert fast.index(income_anchor) < fast.index(unlock_anchor)
fast = fast.replace(income_anchor, "        peResourceTrace.markProduction(global, () => Object.fromEntries(Object.entries(tmp_vars.resource).map(([id,r]) => [id,r.temp_max])), () => ({multiplier:global_multiplier, morale:global.city.morale.current, quarantine:q_multiplier, fed, weather:global.city.calendar.weather, temp:global.city.calendar.temp, season:global.city.calendar.season}));\n" + income_anchor, 1)
fast = fast.replace(unlock_anchor, "        peResourceTrace.markProductionEnd(global);\n" + unlock_anchor, 1)
assert fast.count('peResourceTrace.markProduction(') == 1
assert fast.count('peResourceTrace.markProductionEnd(') == 1
# Power status DOM writes are presentation only. Leave state updates,
# unlocks, random events, callbacks, and all resource operations untouched.
fast, pe_power_writes = re.subn(r"(?m)^([ \t]*)(\$\([^\n]+\)\.(?:addClass|removeClass|prop)\((?:'warn'|'title'|'low'|'neutral'|'high')[^\n]*\);?)$", r"\1if (!peReplayQuiet) \2", fast)
assert pe_power_writes == 65, pe_power_writes
# Developer snapshots clone the full game, crafting costs and breakdown.
# Keep the initial creation and final visible tick, skip repeated quiet clones.
assert fast.count('        updateDebugData();') == 1
fast = fast.replace('        updateDebugData();', '        if (!peReplayQuiet) updateDebugData();', 1)
s = s[:fast_start] + fast + s[fast_end:]
# Extract the exact pinned calendar/weather state transition. The display
# callback stays in longLoop (moon Easter eggs and incremental icon classes).
calendar_start = s.index('        if (global.city.calendar.day > 0){', s.index('function longLoop(){'))
calendar_end = s.index("\n        if (!global.race['cataclysm'] && !global.race['orbit_decayed'] && !global.race['lone_survivor'] && !global.race['vax'])", calendar_start)
calendar_block = s[calendar_start:calendar_end]
assert calendar_block.count('            setWeather();') == 1
assert calendar_block.count('global.stats.days++;') == 1
assert calendar_block.rstrip().endswith('}')
calendar_body = calendar_block.replace('            setWeather();', '            return true;').replace('global.', 'g.').replace('Math.rand(', 'random(').replace('traits.darkness.vars()[0]', 'darkness()')
assert 'global.' not in calendar_body and 'Math.rand(' not in calendar_body and 'setWeather(' not in calendar_body
calendar_path = Path(sys.argv[1]) / 'src/pe-calendar.js'
calendar_path.write_text(calendar_path.read_text() + '\n// Extracted from pinned upstream main.js, MPL-2.0.\nexport function advanceCalendarDay(g,{orbitLength,random,darkness}){\n' + calendar_body + '\n    return false;\n}\n')
s = s[:calendar_start] + "        if (advanceCalendarDay(global,{orbitLength,random:(min,max)=>Math.rand(min,max),darkness:()=>traits.darkness.vars()[0]})) setWeather();\n" + s[calendar_end:]
s = "import { advanceCalendarDay } from './pe-calendar.js';\n" + s
# Extract native citizen growth, preserving its position after food and repair.
growth_start = s.index('        // Citizen Growth', s.index('function fastLoop(periods = 1){'))
growth_end = s.index("        if (global.space['shipyard'] && global.space.shipyard['ships']){", growth_start)
growth_body = s[growth_start:growth_end]
assert growth_body.count('Math.rand(0, upperBound)') == 1
assert growth_body.count('global.civic[global.civic.d_job].workers++') == 1
growth_body = re.sub(r'\bglobal\b', 'g', growth_body).replace('Math.rand(', 'random(')
population_path = Path(sys.argv[1]) / 'src/pe-population.js'
population_path.write_text(population_path.read_text() + '\n// Extracted from pinned upstream main.js, MPL-2.0.\nexport function advanceCitizenGrowth(g,{fed,date,traits,astroSign,astroVal,jobScale,highPopAdjust,biomes,planetTraits,time_multiplier,random}){\n' + growth_body + '}\n')
s = s[:growth_start] + "        advanceCitizenGrowth(global,{fed,date,traits,astroSign,astroVal,jobScale,highPopAdjust,biomes,planetTraits,time_multiplier,random:(min,max)=>Math.rand(min,max)});\n\n" + s[growth_end:]
s = "import { advanceCitizenGrowth } from './pe-population.js';\n" + s
# Share native foundry volume and ordinary smelter fuel checks without
# changing the order of consumption, modifiers, or accounting.
craft_start = s.index('                let volume = Math.floor(global.resource[crafting_costs[craft][0].r].amount / (crafting_costs[craft][0].a * speed * craft_costs / 140));', s.index('function fastLoop(periods = 1){'))
craft_end = s.index('                for (let i=0; i<crafting_costs[craft].length; i++){', craft_start)
craft_block = s[craft_start:craft_end]
assert craft_block.count('Math.floor(') == 2 and 'volume = num;' in craft_block
s = s[:craft_start] + '                let volume = foundryVolume(global.resource,crafting_costs[craft],speed,craft_costs,num);\n                recordOfflineFoundry(crafting_costs[craft],speed,craft_costs,num,volume);\n\n' + s[craft_end:]
for fuel_res, cost in [('[fuel_config.l_type]', 'l_cost'), ('.Coal', 'c_cost'), ('.Oil', 'o_cost')]:
    replace('Math.max(0, Math.floor(global.resource' + fuel_res + '.amount / (fuel_config.' + cost + ' * time_multiplier)))', 'fuelOperable(global.resource' + fuel_res + '.amount,fuel_config.' + cost + ',time_multiplier)')
# Record actual native fuel requirements, including full smelter allocation.
for fuel_res, cost, requested in [('fuel_config.l_type', 'l_cost', 'global.city.smelter.Wood'), ("'Coal'", 'c_cost', 'global.city.smelter.Coal'), ("'Oil'", 'o_cost', 'oil_bonus')]:
    accessor = 'global.resource[' + fuel_res + '].amount' if fuel_res == 'fuel_config.l_type' else 'global.resource.' + fuel_res.strip("'") + '.amount'
    fuel_anchor = '                let max_operable = fuelOperable(' + accessor + ',fuel_config.' + cost + ',time_multiplier);'
    replace(fuel_anchor, '                recordOfflineFuel(' + fuel_res + ',' + accessor + ',fuel_config.' + cost + ',time_multiplier,' + requested + ');\n' + fuel_anchor)
s = "import { foundryVolume, fuelOperable } from './pe-industry.js';\n" + s
# Reuse the exact ordinary resource affordability predicate in native actions.
# All special costs, cap checks, and execution remain native.
queue_actions = Path(sys.argv[1]) / 'src/actions.js'
queue_source = queue_actions.read_text()
queue_anchor = 'if (testCost > Number(global.resource[f_res].amount) || (global.resource[f_res].max >= 0 && testCost > global.resource[f_res].max)){'
assert queue_source.count(queue_anchor) == 1
queue_source = queue_source.replace(queue_anchor, 'if (!ordinaryCostAffordable(global.resource[f_res],testCost)){', 1)
queue_actions.write_text("import { ordinaryCostAffordable } from './pe-queue.js';\n" + queue_source)
# Collect dispatcher timings only for offline work. Keep tick accounting
# independent of timing and preserve native callback order.
replace("let peReplayQuiet = false;", "let peReplayQuiet = false;\nlet peReplayProfile = null;")
replace("function peRunClock(periods, quiet = false, linear = false){\n    peReplayQuiet = quiet;\n    try { execGameLoops(periods, linear); }\n    finally { peReplayQuiet = false; }\n}", "function peRunClock(periods, quiet = false, linear = false, offline = false){\n    peReplayQuiet = quiet;\n    peReplayProfile = offline ? {fastMs:0,midMs:0,longMs:0,callbackMs:0,fastCalls:0,midCalls:0,longCalls:0} : null;\n    try { execGameLoops(periods, linear); return peReplayProfile; }\n    finally { peReplayQuiet = false; peReplayProfile = null; }\n}\nfunction peProfileCall(kind, fn){\n    if (!peReplayProfile) return fn();\n    const started = performance.now();\n    try { return fn(); }\n    finally { peReplayProfile[kind+'Ms'] += performance.now()-started; if (kind !== 'callback') peReplayProfile[kind+'Calls']++; }\n}")
replace("fastLoop(step);", "peProfileCall('fast', () => fastLoop(step));")
replace("            try { fastLoop(); }", "            try { peProfileCall('fast', fastLoop); }")
replace("        if (doMid){ midLoop(); }", "        if (doMid){ peProfileCall('mid', midLoop); }")
replace("        doCallbacks();\n        if (doLong){ longLoop(); }", "        peProfileCall('callback', doCallbacks);\n        if (doLong){ peProfileCall('long', longLoop); }")
path.write_text(s)
path = Path(sys.argv[1]) / 'src/index.js'
s = path.read_text()
anchor = '<b-switch class="setting" v-model="s.expose">'
start = s.index(anchor)
end = s.index('</b-switch>',start)+len('</b-switch>')
s=s[:end]+'\n        <div v-if="s.expose" class="pe-developer-speed"></div>'+s[end:]
replace("                if (!global.settings.pause && !webWorker.s){\n                    gameLoop('start');\n                }", "                if (global.settings.pause) gameLoop('stop');\n                else gameLoop('start');")
path.write_text(s)
path = Path(sys.argv[1]) / 'src/vars.js'
s = path.read_text()
replace('    global.settings.at = 0;','    global.settings.at = 0;\n    delete global.settings.peTime;')
path.write_text(s)


# Compact native Storage rows. Keep original Vue data and allocation methods.
path = Path(sys.argv[1]) / 'src/resources.js'
s = path.read_text()
start = s.index('export function containerItem(')
end = s.index('export function tradeSellPrice(', start)
part = s[start:end]
old = '    market_item.append($(' + chr(96) + '<h3 class="res has-text-${color}">{{ name }}</h3>' + chr(96) + '));'
# Use a raw anchor without depending on the resource locale.
old = old.replace('\\$', '$')
assert part.count(old) == 1
part = part.replace(old, '''    market_item.addClass('pe-storage-row');
    market_item.toggleClass('pe-storage-dual', Boolean(global.resource.Crates.display && global.resource.Containers.display));
''' + old)
part = part.replace('let crate = $(\x60<span class="trade">', 'let crate = $(\x60<span class="trade pe-storage-allocation pe-storage-crates">')
part = part.replace('let container = $(\x60<span class="trade">', 'let container = $(\x60<span class="trade pe-storage-allocation pe-storage-containers">')
assert part.count('pe-storage-allocation') == 2
part = part.replace('<span>&laquo;</span>', '<span>−</span>').replace('<span>&raquo;</span>', '<span>+</span>')
anchor = '    vBind({\n        el: mount,'
assert part.count(anchor) == 1
part = part.replace(anchor, '''    market_item.append($(\x60<button type="button" class="pe-storage-toggle" :aria-label="name + ' storage details'" aria-expanded="false" @click="toggleStorageDetails"></button><div class="pe-storage-detail" hidden><div><span>Capacity</span><span>{{ max | peStorageNumber }}</span></div><div v-if="crates !== undefined"><span>Crates assigned</span><span>{{ crates | peStorageNumber }}</span></div><div v-if="containers !== undefined"><span>Containers assigned</span><span>{{ containers | peStorageNumber }}</span></div></div>\x60));
''' + anchor)
anchor = '        methods: {\n            addCrate(res){'
assert part.count(anchor) == 1
part = part.replace(anchor, '''        methods: {
            toggleStorageDetails(event){
                const button=event.currentTarget;
                const panel=button.nextElementSibling;
                panel.hidden=!panel.hidden;
                button.setAttribute('aria-expanded',String(!panel.hidden));
            },
            addCrate(res){''')
anchor = '        filters: {\n            trick(v){'
assert part.count(anchor) == 1
part = part.replace(anchor, '''        filters: {
            peStorageNumber(v){ return sizeApproximation(v,1); },
            trick(v){''')
# Keep only unlocked allocation counts in details; the underlying resource
# still carries both fields regardless of whether the technologies exist.
part = part.replace('v-if="crates !== undefined"', 'v-if="$options.peCrates"').replace('v-if="containers !== undefined"', 'v-if="$options.peContainers"')
# vBind's options wrapper is not guaranteed to forward arbitrary Vue options.
# Interpolate unlock flags into the native template instead.
part = part.replace('v-if="$options.peCrates"', 'v-if="${global.resource.Crates.display}"').replace('v-if="$options.peContainers"', 'v-if="${global.resource.Containers.display}"')
s = s[:start] + part + s[end:]
# The desktop build buttons live in tooltip wrappers with fixed left margins.
# Replace those wrappers with compact native buttons plus inline descriptions.
start = s.index('function initStorage(){')
end = s.index('function loadMarket(){', start)
part = s[start:end]
for kind, state, desc in [('crate','cr','buildCrateDesc'),('container','cn','buildContainerDesc')]:
    a = part.index('        store.append($(' + chr(96) + '<b-tooltip :label="' + desc + '()"')
    b = part.index('\n',a)
    original = part[a:b]
    button = original[original.index('<button'):original.index('</button>')+9]
    button = button.replace(' v-show="' + state + '.display"', '')
    # Existing aria-label, localization and @click are preserved.
    replacement = '        store.append($(' + chr(96) + '<div class="pe-storage-build" v-show="' + state + '.display">' + button + '<button type="button" class="pe-storage-toggle" :aria-label="' + desc + '()" aria-expanded="false" @click="toggleStorageDetails"></button><div class="pe-storage-detail" hidden>{{ ' + desc + '() }}</div></div>' + chr(96) + '));'
    part = part[:a] + replacement + part[b:]
anchor = '            methods: {\n                crate(){'
assert part.count(anchor) == 1
part = part.replace(anchor, '''            methods: {
                toggleStorageDetails(event){
                    const button=event.currentTarget;
                    const panel=button.nextElementSibling;
                    panel.hidden=!panel.hidden;
                    button.setAttribute('aria-expanded',String(!panel.hidden));
                },
                crate(){''')
s = s[:start] + part + s[end:]
path.write_text(s)


# Presentation-only Civics/Diplomacy grouping. Native govTabs indices, guards,
# events and saved gameplay data are deliberately left unchanged.
path = Path(sys.argv[1]) / 'src/civics.js'
s = path.read_text()
replace("    $('#r_govern0').append(civ_garrison);", "    $('#civic').append(civ_garrison);")
replace("        $('#r_govern0').append(foreign);", "        $('#civic').append(foreign);")
path.write_text(s)
path = Path(sys.argv[1]) / 'src/index.js'
s = path.read_text()
replace('class="resTabs" v-model="s.govTabs" :animated="s.animated" @input="swapTab"', 'class="resTabs" v-model="s.govTabs" :animated="false" @input="swapTab"')
replace('export function initTabs(){', '''// Read native unlocks even when the Civics DOM is not loaded.
window.peCivicNav = {
    snapshot(){
        const st=global.settings;
        const garrison=Boolean(global.civic.garrison?.display && global.race.species !== 'protoplasm' && !global.race['start_cataclysm']);
        const foreign=Boolean(garrison && (!global.tech['world_control'] || global.race['truepath']) && !global.race['cataclysm'] && !global.tech['isolation']);
        return {index:st.govTabs,visible:[true,st.showIndustry,st.showPowerGrid,st.showMil,st.showMechLab,st.showShipYard,st.showPsychic,st.showWish],garrison,foreign,
            labels:['Government',tabLabel('tab_industry'),tabLabel('tab_power_grid'),'Military',tabLabel('tab_mech'),tabLabel('tab_shipyard'),tabLabel('tab_psychic'),tabLabel('tab_supernatural')]};
    },
    select(index){
        if(global.settings.govTabs===index)return;
        global.settings.govTabs=index;
        // Match upstream's keyboard-navigation behavior when tabs are lazy.
        if(global.settings.civTabs===2 && !global.settings.tabLoad)loadTab(2);
    }
};
export function initTabs(){''')
path.write_text(s)


# Remove the desktop crate modal trigger from the sidebar, not just its
# appearance. Keep its placeholder slot to preserve other native row shapes.
path = Path(sys.argv[1]) / 'src/resources.js'
s = path.read_text()
a = s.index('    if (stackable){\n        res_container.append(')
b = s.index('    else if (max !== -1', a)
assert 'showTrigger()' in s[a:b] and 'trigModal' in s[a:b]
s = s[:a] + "    if (stackable){\n        res_container.append($('<span class=\"pe-storage-placeholder\" aria-hidden=\"true\"></span>'));\n    }\n" + s[b:]
path.write_text(s)


# Espionage cards: build native Vue templates before binding, so live values,
# original visibility predicates and action handlers survive redraws.
path = Path(sys.argv[1]) / 'src/civics.js'
s = path.read_text()
start = s.index('export function foreignGov(){')
end = s.index('function spyDesc(i){', start)
part = s[start:end]
modal_start = s.index('function drawEspModal(gov){')
modal_end = s.index('function taxCap(min){', modal_start)
modal = s[modal_start:modal_end]
# Transfer the native mission implementations without copying their economics.
mstart = modal.index('            influence(g){')
mend = modal.index('\n        }\n    });', mstart)
mission_methods = modal[mstart:mend]
mission_methods = mission_methods.replace('gov${gov}', 'gov${g}')
mission_methods, n = re.subn(r"vBind\(\{el: '#espModal'\},'destroy'\);\s*\$\('\.modal-background'\)\.click\(\);\s*(?:\$\('#popGov'\)\.hide\(\);\s*)?clearPopper\(\);", 'this.peFinishMission(g);', mission_methods)
assert n == 5
# Transfer native mission tooltip descriptions and warning predicates to inline text.
dstart = modal.index("            let desc = '';")
dend = modal.index('            return $(\x60${warn}<div>${desc}</div>\x60);', dstart)
description = modal[dstart:dend]
description = description.replace('let warn = \'\';', "let warn = '';")
description += '            return {desc,warn: Boolean(warn)};'
# Remove the old modal factory and hover popovers from this screen only.
part = part.replace("""        var modal = {
            template: '<div id="modalBox" class="modalBox"></div>'
        };

""", '')
part = part.replace('let gov = $(\x60<div id="gov${i}" class="foreign"','let gov = $(\x60<div id="gov${i}" class="foreign pe-intel-card"')
assert 'pe-intel-card' in part
anchor = '            foreign.append(gov);\n'
assert part.count(anchor) == 1
part = part.replace(anchor, '''            // Preserve the native name/status expressions as a single header.
            const name=$('<span class="pe-intel-name"></span>');
            name.append(gov.children());
            const header=$(\x60<button type="button" class="pe-intel-heading" :aria-expanded="String(peOpen[${i}])" @click="peToggle(${i})"></button>\x60);
            header.append(name,$('<span class="pe-intel-chevron" aria-hidden="true"></span>'));
            gov.append(header);
            const summary=$(\x60<div class="pe-intel-summary" v-show="t.spy >= 1 && !f${i}.occ && !f${i}.anx && !f${i}.buy"><span>${window.peIconMarkup('people')}Spies: {{ f${i}.spy }}</span><span v-show="f${i}.trn > 0">Training: {{ f${i}.trn }}</span><span v-show="f${i}.sab > 0">{{ f${i}.act | sab }}: {{ f${i}.sab }}</span></div>\x60);
            gov.append(summary);
            const panel=$(\x60<div class="pe-intel-panel" v-show="peOpen[${i}]"></div>\x60);
            const intel=$('<section class="pe-intel-section"><h3 class="has-text-warning">Intelligence</h3><div class="pe-intel-group pe-intel-stats"></div></section>');
            // Do not show the intelligence heading for an occupied/annexed/
            // purchased power when all original intelligence is hidden.
            intel.attr('v-show',\x60!f${i}.occ && !f${i}.anx && !f${i}.buy\x60);
            panel.append(intel);
            gov.append(panel);
            foreign.append(gov);
''')
part = part.replace('            let actions = $(\x60<div></div>\x60);','            let actions = $(\x60<div class="pe-intel-group pe-intel-actions"></div>\x60);')
part = part.replace('@click="trigModal(${i})"','@click="peToggleMissions(${i})" :aria-expanded="String(peMissions[${i}])"')
part = part.replace("${loc('tech_spy')}: {{ f${i}.spy }}", "Train spy")
anchor = '            gov.append(actions);'
assert part.count(anchor) == 1
part = part.replace(anchor, '''            const operations=$('<section class="pe-intel-section"><h3 class="has-text-warning">Operations</h3></section>');
            operations.attr('v-show',\x60!s.showMil || (t.spy >= 1 && !f${i}.occ && !f${i}.anx && !f${i}.buy)\x60);
            actions.append($(\x60<div class="pe-intel-action-desc pe-intel-battle-desc" v-if="!s.showMil">{{ battleAssessment(${i}) }}</div><div class="pe-intel-action-desc pe-intel-spy-desc" v-show="t.spy >= 1 && !f${i}.occ && !f${i}.anx && !f${i}.buy">{{ spyDesc(${i}) }}</div><div class="pe-intel-action-desc pe-intel-esp-desc" v-show="t.spy >= 2 && f${i}.spy >= 1 && !f${i}.occ && !f${i}.anx && !f${i}.buy">{{ espDesc() }}</div>\x60));
            operations.append(actions);
            const missions=$(\x60<div class="pe-intel-missions" v-if="peMissions[${i}] && peMissionVisible(${i}, 'influence') && f${i}.sab === 0"><h3 class="has-text-warning">${loc('civics_espionage_actions')}</h3></div>\x60);
            for(const mission of ['influence','sabotage','incite','annex','purchase']){
                const card=$(\x60<div class="pe-intel-mission" v-if="peMissionVisible(${i}, '${mission}')"><button type="button" class="button" :disabled="!peMissionAllowed(${i}, '${mission}')" @click="peLaunchMission(${i}, '${mission}')">${loc(\x60civics_spy_${mission}\x60)}</button><div class="pe-intel-action-desc">{{ peMissionDescription(${i}, '${mission}').desc }}</div><div class="has-text-danger pe-intel-action-desc" v-show="peMissionDescription(${i}, '${mission}').warn">${loc('civics_spy_warning')}</div></div>\x60);
                missions.append(card);
            }
            operations.append(missions);panel.append(operations);
''')
# Route the four original intelligence rows into their group. Add locally
# drawn semantic line icons without disturbing their native Vue expressions.
part, n = re.subn(r'            gov\.append\(\$\(\x60(<div v-show="[^\n]+class="glevel"[^\n]+</div>)\x60\)\);',lambda m: '            intel.find(".pe-intel-stats").append($(' + chr(96) + m.group(1) + chr(96) + '));',part)
assert n == 4
anchor = '        }\n\n        let bindData = {'
assert part.count(anchor) == 1
part = part.replace(anchor, '''            const icons=['military','relations','economy','unrest'];
            intel.find('.pe-intel-stats > div').each(function(j){
                this.classList.add('pe-intel-stat');
                this.insertAdjacentHTML('afterbegin',window.peIconMarkup(icons[j],'pe-intel-icon'));
            });
            if(global.race['truepath'] && i===3){
                panel.append($('<div class="pe-intel-action-desc"></div>').text(loc('civics_gov_tp_rival',[govTitle(3),races[global.race.species].home])));
            }
        }

        let peSaved={};
        try{peSaved=JSON.parse(localStorage.getItem('physics-evolved.ui.foreign-cards.v1')||'{}')||{};}catch(error){}
        const peOpen={},peMissions={};
        for(let i=0;i<govEnd;i++){peOpen[i]=peSaved[i]===true;peMissions[i]=false;}
        let bindData = {
            peOpen,peMissions,s:global.settings,
''')
a = part.index('                trigModal(i){')
b = part.index('                spy_disabled(i){',a)
methods = '''                peToggle(i){
                    this.peOpen[i]=!this.peOpen[i];
                    if(!this.peOpen[i])this.peMissions[i]=false;
                    try{localStorage.setItem('physics-evolved.ui.foreign-cards.v1',JSON.stringify(this.peOpen));}catch(error){}
                },
                peToggleMissions(i){
                    if(this.peMissionVisible(i,'influence') && global.civic.foreign[\x60gov${i}\x60].sab===0)this.peMissions[i]=!this.peMissions[i];
                },
                peMissionVisible(g,kind){
                    const f=global.civic.foreign[\x60gov${g}\x60];
                    if(!f || !(global.tech.spy>=2) || f.spy<1 || f.occ || f.anx || f.buy || !this.gvis(g) || !this.vis())return false;
                    if(kind==='influence'||kind==='sabotage')return true;
                    if(kind==='incite')return g<3;
                    if(kind==='annex')return g<3 && f.hstl<=50 && f.unrest>=50;
                    if(kind==='purchase')return g<3 && f.spy>=3;
                    return false;
                },
                peMissionAllowed(g,kind){
                    if(!this.peMissionVisible(g,kind))return false;
                    const f=global.civic.foreign[\x60gov${g}\x60];
                    if(f.sab!==0)return false;
                    if(kind==='annex')return global.city.morale.current >= 200+f.hstl-f.unrest;
                    if(kind==='purchase')return govPrice(g)<=global.resource.Money.amount;
                    return true;
                },
                peLaunchMission(g,kind){
                    if(this.peMissionAllowed(g,kind))this[kind](g);
                },
                peFinishMission(g){
                    this.peMissions[g]=false;
                    document.dispatchEvent(new Event('pe-action-complete'));
                },
                peMissionDescription(gov,esp){
''' + description + '''
                },
''' + mission_methods + ''',
'''
part = part[:a] + methods + part[b:]
a = part.index('        for (let i=0; i<govEnd; i++){\n            popover(')
part = part[:a] + '    }\n}\n\n'
# Replace old modal first; earlier offsets stay unchanged.
s = s[:modal_start] + s[modal_end:]
s = s[:start] + part + s[end:]
path.write_text(s)


# Military: restructure the original native nodes before vBind, rather than
# reconstructing their values or campaign handlers.
path = Path(sys.argv[1]) / 'src/civics.js'
s = path.read_text()
a = s.index('export function buildGarrison(garrison,full){')
b = s.index('function soldierBreakdown(type){', a)
part = s[a:b]
anchor = '    let bindData = { \n        g: global.civic.garrison,'
assert part.count(anchor) == 1
part = part.replace(anchor, '''    // Separate persistent collapsible garrison, preparation and rival cards.
    const peMilitaryKey='physics-evolved.ui.military-cards.v1';
    let saved={};
    try{saved=JSON.parse(localStorage.getItem(peMilitaryKey)||'{}')||{};}catch(error){}
    const peMilitaryOpen={garrison:saved.garrison!==false,preparation:saved.preparation!==false};
    const makeCard=(key,title,icon,summary='')=>{
        const card=$('<section class="pe-military-card"></section>');
        const head=$(\x60<button type="button" class="pe-intel-heading pe-military-card-heading" :aria-expanded="String(peMilitaryOpen['${key}'])" @click="peToggleMilitary('${key}')"><span class="pe-military-title">${window.peIconMarkup(icon)}<span>${title}</span></span><span class="pe-intel-chevron" aria-hidden="true"></span></button>\x60);
        const panel=$(\x60<div class="pe-intel-panel pe-military-card-panel" v-show="peMilitaryOpen['${key}']"></div>\x60);
        card.append(head);
        if(summary)card.append($(summary));
        card.append(panel);
        return {card,panel};
    };
    const troops=makeCard('garrison',loc('civics_garrison'),'military',\x60<div class="pe-intel-summary"><span>${window.peIconMarkup('people')}${soldier_title}: {{ g.workers | hell }} / {{ g.max | s_max }}</span><span>${window.peIconMarkup('health')}${loc('civics_garrison_wounded')}: <span v-html="$options.filters.wounded(g.wounded)"></span></span></div>\x60);
    const ratings=garrison.children('.header');
    ratings.find('h2').text('Ratings');
    troops.panel.append(ratings,barracks,garrison.children('.training'));
    garrison.prepend(troops.card);
    if(wrap.children().length){
        const prep=makeCard('preparation','Campaign preparation','military','<div class="pe-intel-summary"><span>{{ g.tactic | tactics }}</span><span>Troops: {{ g.raid }}</span></div>');
        prep.panel.append(wrap);campaign.prepend(prep.card);
    }else{wrap.remove();}
    campaign.children('.launch').each(function(){
        const launch=$(this),cls=[...this.classList].find(c=>/^gov[0-4]$/.test(c));
        if(!cls)return;
        const id=Number(cls.slice(3)),key='rival-'+id;
        peMilitaryOpen[key]=saved[key]===true;
        const title=launch.children('div').first();
        const head=$(\x60<button type="button" class="pe-intel-heading pe-military-card-heading" :aria-expanded="String(peMilitaryOpen['${key}'])" @click="peToggleMilitary('${key}')"><span class="pe-military-title">${window.peIconMarkup('military')}</span><span class="pe-intel-chevron" aria-hidden="true"></span></button>\x60);
        head.find('.pe-military-title').append(title);
        const panel=$(\x60<div class="pe-intel-panel pe-military-card-panel" v-show="peMilitaryOpen['${key}']"><div class="pe-military-assessment"><strong class="has-text-warning">Assessment</strong><div>{{ peBattleAssessment(${id}) }}</div></div></div>\x60);
        if(id===3 && global.race['truepath'])panel.append($('<div class="pe-intel-action-desc"></div>').text(loc('civics_gov_tp_rival',[govTitle(3),races[global.race.species].home])));
        panel.append(launch.children('.campaign'));
        launch.addClass('pe-military-card').append(head,panel);
    });
    let bindData = {
        peMilitaryOpen,
        g: global.civic.garrison,''')
anchor = '        methods: {\n            hire(){'
assert part.count(anchor) == 1
part = part.replace(anchor, '''        methods: {
            peToggleMilitary(key){
                this.peMilitaryOpen[key]=!this.peMilitaryOpen[key];
                try{localStorage.setItem(peMilitaryKey,JSON.stringify(this.peMilitaryOpen));}catch(error){}
            },
            peBattleAssessment(id){ return battleAssessment(id); },
            hire(){''')
s = s[:a]+part+s[b:]
path.write_text(s)

# Replace the inherited message-log gear and sorting glyph artwork too.
path = Path(sys.argv[1]) / 'src/index.js'
s = path.read_text()
s, n = re.subn(r'<svg version="1[.]1" x="0px" y="0px" width="12px" height="12px"[^>]*>[\s\S]*?</svg>', "${window.peIconMarkup('settings')}", s)
assert n == 1
s = s.replace('<i class="fas fa-sort-down"></i>', "${window.peIconMarkup('chevron','pe-sort-icon')}")
path.write_text(s)

# Alpha 16.3: read-only source-derived civilization preview in the production
# bundle. No new adapter is registered with the reserve clock. The preview
# never runs a native tick, writes a save, changes RNG state, or debits time.
engine = Path(__file__).resolve().parents[1] / 'engine'
for source in engine.glob('pe-terrestrial*.js'):
    shutil.copyfile(source, Path(sys.argv[1]) / 'src' / source.name)
path = Path(sys.argv[1]) / 'src/main.js'
s = path.read_text()
s += """
import { projectOrdinarySporgar } from './pe-terrestrial-projection.js';
window.peTerrestrialPreview = function(){
    if(!global.settings.expose)return {ok:false,reason:'developer-tools-disabled'};
    const started=performance.now(),ticks=115200;
    // Private deterministic diagnostic stream; independent of native RNG.
    // Addresses keep repeated predictions and shortened prefixes stable.
    const seed=String(global.seed)+':'+String(global.stats.days);
    const randomAt=(...address)=>{
        let hash=2166136261;
        for(const c of JSON.stringify([seed,...address]))hash=Math.imul(hash^c.charCodeAt(0),16777619);
        hash^=hash>>>16;hash=Math.imul(hash,0x7feb352d);hash^=hash>>>15;
        hash=Math.imul(hash,0x846ca68b);hash^=hash>>>16;
        return (hash>>>0)/4294967296;
    };
    try{
        const before=JSON.parse(JSON.stringify(global));
        const plan=projectOrdinarySporgar(before,{
            ticks,phase:loopTick,astroSign:astrologySign(),summerEvent:Boolean(eventActive('summer')),
            frozenExternal:true,detachedRegime:{calendarDay:advanceCalendarDay,randomAt}
        });
        const result={version:'16.3',mode:'read-only-preview',ok:plan.ok,requestedTicks:ticks,
            projectedTicks:plan.processed||0,projectedSeconds:(plan.processed||0)*.25,
            phaseBefore:loopTick,phaseAfter:plan.phase??loopTick,
            computationMs:performance.now()-started,reason:plan.reason??null,
            boundaries:plan.boundaries??[],completeState:false,liveEligible:false,
            missingCoverage:plan.missingCoverage??[]};
        if(plan.ok)result.resourceChanges=Object.fromEntries(Object.entries(plan.projectedState.resource)
            .filter(([id,r])=>r.display&&r.amount!==before.resource[id]?.amount)
            .map(([id,r])=>[id,r.amount-before.resource[id].amount]));
        return result;
    }catch(error){return {version:'16.3',mode:'read-only-preview',ok:false,
        reason:String(error.message||error),completeState:false,liveEligible:false};}
};
"""
path.write_text(s)
