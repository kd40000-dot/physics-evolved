#!/usr/bin/env python3
# SPDX-License-Identifier: MPL-2.0
"""Apply a narrowly scoped UI bridge to the pinned MPL-2.0 Evolve source."""
from pathlib import Path
import sys
path = Path(sys.argv[1]) / 'src/actions.js'
s = path.read_text()
def replace(old, new):
    global s
    if s.count(old) != 1:
        raise RuntimeError('Expected exactly one upstream anchor: ' + old[:80])
    s = s.replace(old, new, 1)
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
            timer: () => {
                if (old || !c_action.cost || checkAffordable(c_action) || !checkAffordable(c_action,true)) return '';
                const estimate = timeCheck(c_action,false,true).t;
                return Number.isFinite(estimate) && estimate > 0 ? loc('action_ready',[timeFormat(estimate)]) : '';
            },
            progress: () => {
                if (old || !c_action.cost) return null;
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
                            row.append($('<span></span>').text(label.replace(/: $/,'')));
                            const value = $('<span></span>').text(sizeApproximation(have,1)+' / '+display_cost);
                            value.toggleClass('has-text-danger',have < res_cost);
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
path.write_text(s)

# Resource presentation uses the same formatter and source state as the Vue row.
path = Path(sys.argv[1]) / 'src/resources.js'
s = path.read_text()
replace('return value ? sizeApproximation(value,0) : value;', 'return value ? sizeApproximation(value,2) : value;')
# Only the sidebar count omits capacity; retain the authoritative max in expanded details.
replace('{{ amount | size }} / {{ max | size }}</span></div></div>', '{{ amount | size }}</span></div></div>')
replace('    breakdownPopover(`cnt${name}`,name,\'c\');', '''    const peRow = document.getElementById(`res${name}`);
    if (peRow && peRow.closest('#resources')) {
        const format = (v, precision=2) => v ? sizeApproximation(v,precision) : '0';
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
            return { name:res.name.replace('_',' '), amount:format(res.amount), capacity:capped?format(res.max):null,
                count:crafted?format(res.amount):(format(res.amount)+' / '+format(res.max)),
                rate:format(rate), seconds, direction:rate<0?'To empty':'To capacity', sources };
        };
        peRow.peResource = {
            snapshot,
            sync(){
                const res = global.resource[name];
                const count = document.getElementById(`cnt${name}`);
                if (!res || !count) return;
                const fullness = res.max > 0 ? Math.max(0,Math.min(100,res.amount/res.max*100)) : 0;
                const level = Math.round(fullness*10)/10+'%';
                if(peRow.style.getPropertyValue('--pe-storage')!==level) peRow.style.setProperty('--pe-storage',level);
                const expected = format(res.amount);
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
