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
            label: c_action.touchlabel || (action === 'tech' ? 'Unlock' :
                (action === 'evolution' && !c_action.cost ? 'Produce' : loc('construct'))),
            run: () => { if (!old) runAction(c_action,action,type); },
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
s=s[:start]+part+s[end:]
path.write_text(s)
