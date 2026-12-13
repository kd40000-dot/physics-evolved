/* SPDX-License-Identifier: MPL-2.0 */
(() => {
    'use strict';
    const root = document.documentElement;
    root.classList.add('pe');
    let physics = false, expanded = true, wide = false;
    let lastNative = null;
    const civicPrefKey='physics-evolved.ui.civic-sections.v1';
    let civicPrefs={civics:'government',diplomacy:'military',mode:'government'};
    try{const saved=JSON.parse(localStorage.getItem(civicPrefKey)||'null');if(saved&&typeof saved==='object')civicPrefs={...civicPrefs,...saved};}catch(error){}
    let observedGovIndex=null;
    let screen = 'game', returnTab = null, returnWide = false, returnPhysics = false, returnScroll = 0, returnAnchor = null, logOrigin = 'game', filtersOpen = false;
    const openActions = new Set(), openResources = new Set(), openJobs = new Set();
    // Session-only presentation filter; never changes saved district state.
    let buildingFilter='all';
    let pendingScroll = null;
    const workspaceScreens = new Set(['options','save','about','reset']);
    const rightPane = () => document.getElementById('mainColumn');
    const setWide = next => {
        wide = next;
        root.dataset.wide = String(next);
        const b = document.querySelector('#pe-wide');
        if (b) { b.querySelector('strong').textContent = next ? 'Show split panels' : 'Full width'; b.setAttribute('aria-pressed',String(next)); }
    };
    function nativeTabs() {
        const nav = document.querySelector('#mainColumn > .content > .b-tabs > .tabs') ||
                    document.querySelector('#mainTabs > .tabs');
        return nav ? [...nav.querySelectorAll('ul > li')].map((li,index)=>({
            li, index, anchor: li.querySelector('a'), visible: getComputedStyle(li).display !== 'none' && !li.classList.contains('is-disabled') && li.getAttribute('aria-disabled')!=='true' && Boolean(li.querySelector('a')?.textContent.trim())
        })).filter(t=>t.anchor) : [];
    }
    function label(t) {
        const name = t.anchor.textContent.trim();
        return /^(research)$/i.test(name) || t.index === 3 && /research/i.test(name) ? 'Technology' : name;
    }
    function setPhysics(next) {
        physics = next;
        root.dataset.physics = String(next);
        const pane = document.querySelector('#pe-physics');
        if (pane) pane.hidden = !next;
    }
    const settingsTab = () => nativeTabs().find(t=>t.index===7);
    function scrollRight() {
        const right=document.getElementById('mainColumn');
        if(right) right.scrollTop=0;
    }
    function setScreen(next) {
        screen=next; root.dataset.peScreen=next;
        const pane=document.getElementById('pe-menu-pane');
        if(pane) pane.hidden=next!=='menu';
        const queues=document.getElementById('pe-queue-pane');if(queues)queues.hidden=next!=='queue';
        const menu=document.getElementById('pe-menu');
        if(menu) menu.textContent=next==='game'?'Menu':'Back';
        if(next==='log') filtersOpen=false;
        syncLog();
        const title=document.querySelector('#pe-title strong');
        if(title) title.textContent=({options:'Settings',save:'Save management',about:'About',reset:'Reset game',log:'Message log',queue:'Queues'})[next]||'Physics Evolved';
        scrollRight(); schedule();
    }
    function rememberGame() {
        const pane=rightPane();
        returnTab=nativeTabs().find(t=>t.li.classList.contains('is-active'))?.index ?? 0;
        returnWide=wide; returnPhysics=physics; returnScroll=pane?.scrollTop||0;
        const top=pane?.getBoundingClientRect().top||0;
        const first=[...(pane?.querySelectorAll('.action[id]')||[])].find(el=>el.getClientRects().length&&el.getBoundingClientRect().bottom>top);
        returnAnchor=first?{anchor:first.id,y:first.getBoundingClientRect().top-top}:null;
    }
    function openMenu() {
        if(screen==='game') rememberGame();
        setPhysics(false); setWide(false); setScreen('menu');
        setWideMenuLabel();
    }
    function setWideMenuLabel() {
        const b=document.querySelector('#pe-wide');
        if(b){b.querySelector('strong').textContent=returnWide?'Show split panels':'Full width';b.setAttribute('aria-pressed',String(returnWide));}
    }
    function openLog() {
        if(screen!=='game'&&screen!=='menu') return;
        logOrigin=screen;
        if(screen==='game')rememberGame();
        setPhysics(false);setWide(true);setScreen('log');
    }
    function syncLog() {
        const toggle=document.getElementById('pe-log-filters');
        if(toggle){toggle.setAttribute('aria-expanded',String(filtersOpen));toggle.textContent=filtersOpen?'Hide controls':'Filters & controls';}
        root.dataset.peLogFilters=String(filtersOpen);
    }
    function installLog(queue) {
        const log=queue?.querySelector('#msgQueue');
        if(!log||log.querySelector('#pe-log-open'))return;
        const open=document.createElement('button');open.id='pe-log-open';open.type='button';open.textContent='Message log';open.insertAdjacentHTML('beforeend',window.peIconMarkup('chevron'));
        open.addEventListener('click',openLog);
        const filters=document.createElement('button');filters.id='pe-log-filters';filters.type='button';
        filters.addEventListener('click',()=>{filtersOpen=!filtersOpen;syncLog();});
        log.prepend(open,filters);
        const messages=log.querySelector('#msgQueueLog');
        if(messages)messages.addEventListener('click',()=>{if(screen!=='log')openLog();});
        syncLog();
    }
    function openWorkspace(next) {
        const tab=settingsTab();
        if(!tab) return;
        // Mask outgoing tabs before changing native selection or width.
        setPhysics(false); setScreen(next); setWide(true); tab.anchor.click();
        if(next==='about'){const about=document.getElementById('pe-about');if(about){about.open=true;about.dataset.peOpened='true';}}
        schedule();
    }
    function back() {
        if(screen==='game') return false;
        if(screen==='queue'||(screen==='log'&&logOrigin==='game')) return restoreGame();
        if(screen!=='menu'){openMenu();return true;}
        return restoreGame();
    }
    function restoreGame(){
        const t=nativeTabs().find(t=>t.index===returnTab && t.visible) || nativeTabs().find(t=>t.visible&&t.index!==7);
        if(t&&!t.li.classList.contains('is-active')) t.anchor.click();
        setPhysics(returnPhysics && Boolean(document.querySelector('#pe-physics [data-investigation]:not([hidden])')));
        setWide(returnWide); setScreen('game'); pendingScroll={top:returnScroll,tab:t?.index,...returnAnchor,relative:true}; schedule();
        return true;
    }
    window.peHandleBack=back;
    function selectNative(t, useWide=false) {
        openActions.clear(); pendingScroll=null;
        if(screen!=='game'){setWide(false);setScreen('game');}
        setPhysics(false);
        t.anchor.click();
        if (useWide) setWide(true);
        const right = document.getElementById('mainColumn');
        if (right) right.scrollTop = 0;
        schedule();
    }
    // Virtual sections over the original native govTabs indices. Keep the
    // engine's existing loadTab/keyboard/unlock and save contracts intact.
    function civicChoices(state){
        if(!state)return [];
        const entries=[{key:'government',index:0,label:'Government',group:'civics'}];
        for(const [index,key,label] of [[1,'industry','Industry'],[2,'power','Power Grid'],[4,'mech','Mech Lab'],[5,'shipyard','Shipyard'],[6,'psychic','Psychic Powers'],[7,'supernatural','Supernatural']]){
            if(state.visible[index])entries.push({key,index,label:state.labels?.[index]||label,group:'civics'});
        }
        if(state.visible[3]||state.garrison)entries.push({key:'military',index:state.visible[3]?3:0,label:'Military',group:'diplomacy'});
        if(state.foreign)entries.push({key:'espionage',index:0,label:'Espionage',group:'diplomacy'});
        return entries;
    }
    function rememberCivic(choice){
        if(!choice)return;
        if(civicPrefs.mode===choice.key&&civicPrefs[choice.group]===choice.key)return;
        civicPrefs.mode=choice.key;civicPrefs[choice.group]=choice.key;
        try{localStorage.setItem(civicPrefKey,JSON.stringify(civicPrefs));}catch(error){}
    }
    function currentCivic(state,choices){
        if(!state)return null;
        const index=Number(state.index)||0;
        let choice=choices.find(c=>c.key===civicPrefs.mode&&c.index===index);
        // An upstream shortcut can change the native index without our UI.
        if(observedGovIndex!==null&&observedGovIndex!==index||!choice){
            choice=choices.find(c=>c.index===index&&c.key==='government')||choices.find(c=>c.index===index);
        }
        observedGovIndex=index;
        return choice||choices[0];
    }
    function chooseCivic(choice){
        const native=nativeTabs().find(t=>t.index===2&&t.visible);
        if(!native||!choice)return;
        rememberCivic(choice);observedGovIndex=choice.index;
        root.dataset.peCivicMode=choice.key;
        openActions.clear();pendingScroll=null;
        if(screen!=='game'){setWide(false);setScreen('game');}
        setPhysics(false);
        // When entering Civics, set its native subtab before loading the
        // main tab. When already there, use the native loader contract.
        window.peCivicNav?.select(choice.index);
        if(!native.li.classList.contains('is-active'))native.anchor.click();
        scrollRight();schedule();
    }
    function syncCivicNav(state,choices,active,choice){
        const host=document.getElementById('mTabCivic');
        if(!host||!choice)return;
        root.dataset.peCivicMode=choice.key;
        root.dataset.peFullMilitary=String(Boolean(state?.visible[3]));
        if(active?.index!==2||screen!=='game'||physics)return;
        rememberCivic(choice);
        let nav=host.querySelector(':scope > .pe-civic-tabs');
        if(!nav){nav=document.createElement('nav');nav.className='pe-civic-tabs';nav.setAttribute('aria-label',choice.group==='diplomacy'?'Diplomacy tabs':'Civics tabs');host.prepend(nav);}
        const entries=choices.filter(c=>c.group===choice.group);
        const signature=JSON.stringify(entries.map(c=>[c.key,c.label,c.key===choice.key]));
        if(nav.dataset.signature!==signature){
            nav.dataset.signature=signature;nav.setAttribute('aria-label',choice.group==='diplomacy'?'Diplomacy tabs':'Civics tabs');
            nav.replaceChildren(...entries.map(c=>{
                const b=document.createElement('button');b.type='button';b.dataset.civicTab=c.key;b.textContent=c.label;
                b.setAttribute('aria-pressed',String(c.key===choice.key));
                b.addEventListener('click',()=>{const next=civicChoices(window.peCivicNav?.snapshot()).find(x=>x.key===c.key);if(next)chooseCivic(next);});
                return b;
            }));
        }
    }
    function syncTabs() {
        const tabs = nativeTabs();
        const active = tabs.find(t=>t.li.classList.contains('is-active'));
        // An upstream unlock, keyboard shortcut or tab change still controls progression.
        if (active && lastNative !== null && active.index !== lastNative && physics && screen==='game') setPhysics(false);
        if (active) lastNative = active.index;
        if(screen==='game' && active?.index===7){returnTab=tabs.find(t=>t.visible&&t.index!==7)?.index??0;returnWide=wide;returnPhysics=false;setWide(true);setScreen('options');}
        const list = document.getElementById('pe-section-list');
        const toggle = document.getElementById('pe-section-toggle');
        if (!list || !toggle) return;
        const shown = tabs.filter(t=>t.visible && t.index!==7);
        const hasResearch = Boolean(document.querySelector('#pe-physics [data-investigation]:not([hidden])'));
        if (!hasResearch && physics) setPhysics(false);
        const civicState=window.peCivicNav?.snapshot(),choices=civicChoices(civicState);
        const civicChoice=currentCivic(civicState,choices);
        syncCivicNav(civicState,choices,active,civicChoice);
        const inDiplomacy=active?.index===2&&civicChoice?.group==='diplomacy';
        const items = shown.map(t=>({key:'native-'+t.index,label:label(t),active:screen==='game'&&!physics&&t===active&&!(t.index===2&&inDiplomacy),run:()=>{
            const current=nativeTabs().find(x=>x.index===t.index&&x.visible);if(!current)return;
            if(t.index===2&&choices.length){chooseCivic(choices.find(c=>c.group==='civics'&&c.key===civicPrefs.civics)||choices.find(c=>c.group==='civics'));return;}
            selectNative(current);
        }}));
        if(shown.some(t=>t.index===2)&&choices.some(c=>c.group==='diplomacy')){
            const item={key:'diplomacy',label:'Diplomacy',active:screen==='game'&&!physics&&inDiplomacy,run:()=>{
                const available=civicChoices(window.peCivicNav?.snapshot()).filter(c=>c.group==='diplomacy');
                chooseCivic(available.find(c=>c.key===civicPrefs.diplomacy)||available[0]);
            }};
            const resourceIndex=items.findIndex(i=>i.key==='native-4');
            const techIndex=items.findIndex(i=>i.key==='native-3');
            items.splice(techIndex>=0?techIndex+1:resourceIndex>=0?resourceIndex:items.findIndex(i=>i.key==='native-2')+1,0,item);
        }
        if (hasResearch) items.push({key:'physics',label:'Research',active:physics,run:()=>{if(screen!=='game'){setWide(false);setScreen('game');}setPhysics(true);schedule();}});
        const queues=window.peQueues?.snapshot().filter(q=>q.enabled)||[];
        if(queues.length)items.push({key:'queue',label:'Queue ('+queues.reduce((sum,q)=>sum+q.used,0)+')',active:screen==='queue',run:openQueue});
        const signature = JSON.stringify(items.map(({key,label,active})=>[key,label,active]));
        if (list.dataset.signature !== signature) {
            list.dataset.signature = signature;
            list.replaceChildren(...items.map(item=>{
                const b=document.createElement('button'); b.type='button'; b.dataset.section=item.key;
                b.textContent=item.label;
                if(item.active) b.setAttribute('aria-current','page');
                b.addEventListener('click',item.run); return b;
            }));
        }
        const title=(screen==='queue'?'Queue':screen!=='game'?'Menu':physics?'Research':inDiplomacy?'Diplomacy':active?label(active):'Sections');
        if(toggle.dataset.peTitle!==title||toggle.dataset.peOpen!==String(expanded)){
            toggle.dataset.peTitle=title;toggle.dataset.peOpen=String(expanded);
            toggle.textContent=title;toggle.insertAdjacentHTML('beforeend',window.peIconMarkup('chevron'));
        }
    }
    function installAbout() {
        const settings = document.querySelector('#settings');
        if (!settings) return;
        let about = settings.querySelector('#pe-about');
        if (!about) {
            about = document.createElement('details');
            about.id = 'pe-about';
            const summary = document.createElement('summary');
            summary.textContent = 'About / Open source licenses';
            const body = document.createElement('div');
            body.className = 'pe-about-body';
            const add = text => {
                const p = document.createElement('p');
                p.textContent = text; body.append(p);
            };
            const version = document.querySelector('meta[name="pe-version"]')?.content || 'Development build';
            const engine = document.querySelector('meta[name="pe-upstream-version"]')?.content || 'Unknown';
            add('Physics Evolved ' + version);
            add('Evolve Idle engine: v' + engine);
            add('Unofficial adaptation of Evolve Idle by Peter Motschmann (Demagorddon) and contributors.');
            add('Mozilla Public License 2.0');
            add('Modified source: https://github.com/kd40000-dot/physics-evolved');
            add('Upstream source: https://github.com/pmotschmann/Evolve');
            for (const [url, label] of [['licenses.html','Open source licenses'],['wiki.html','Offline Evolve wiki']]) {
                const p = document.createElement('p');
                const link = document.createElement('a');
                link.href = url; link.textContent = label; link.className = 'pe-about-link';
                p.append(link); body.append(p);
            }
            about.append(summary,body);
            settings.prepend(about);
        }
        // Preserve the original credit node, including upstream seasonal event
        // controls. The social/support links remain hidden on the mobile port.
        const promo = document.querySelector('body > .promoBar');
        if (promo) about.querySelector('.pe-about-body').append(promo);
    }
    // SVG path is geometrically centered; avoid font-dependent chevrons.
    function setChevron(button,open){
        const value=String(open);
        if(button.dataset.peExpanded===value)return;
        button.dataset.peExpanded=value;button.setAttribute('aria-expanded',value);
        button.innerHTML=window.peIconMarkup('chevron');
    }
    function reserveTime(ms){
        const seconds=Math.max(0,Math.ceil(ms/1000)),h=Math.floor(seconds/3600),m=Math.floor(seconds%3600/60),sec=seconds%60;
        return h?h+'h '+String(m).padStart(2,'0')+'m':m+'m '+String(sec).padStart(2,'0')+'s';
    }
    function refreshCatchupUI(state){
        let overlay=document.getElementById('pe-offline-catchup');
        if(!state.catchingUp&&!state.failed){
            if(overlay){if(overlay.open)overlay.close();overlay.remove();}
            return;
        }
        if(!overlay){
            overlay=document.createElement('dialog');overlay.id='pe-offline-catchup';
            overlay.setAttribute('aria-labelledby','pe-offline-title');
            overlay.innerHTML='<h2 id="pe-offline-title"></h2><p></p><progress max="1" value="0"></progress><div class="pe-offline-progress"></div><button type="button" hidden>Reload from last save</button>';
            overlay.addEventListener('cancel',e=>e.preventDefault());
            overlay.querySelector('button').addEventListener('click',()=>location.reload());
            document.body.append(overlay);overlay.showModal();
        }
        const session=state.session||{processed:0,credited:state.bank};
        const total=session.processed+state.bank;
        overlay.querySelector('h2').textContent=state.failed?'Offline simulation stopped':'Processing offline time';
        overlay.querySelector('p').textContent=state.failed?'The last saved state is preserved. Reload to resume.':'Applying normal game rules to elapsed time. Gameplay resumes at normal speed when finished.';
        overlay.querySelector('progress').value=total?Math.min(1,session.processed/total):0;
        overlay.querySelector('.pe-offline-progress').textContent=reserveTime(session.processed)+' / '+reserveTime(total);
        overlay.querySelector('button').hidden=!state.failed;
    }
    function refreshResourceDiagnostics(state,host){
        const api=window.peResourceDiagnostics;
        if(!api)return;
        if(!state.developerEnabled){if(refreshResourceDiagnostics.wasEnabled)api.stop();refreshResourceDiagnostics.wasEnabled=false;return;}
        refreshResourceDiagnostics.wasEnabled=true;
        if(!host)return;
        let panel=host.querySelector('.pe-resource-diagnostics');
        if(!panel){
            panel=document.createElement('details');panel.className='pe-resource-diagnostics';
            panel.innerHTML='<summary>Analytical simulation diagnostics</summary><p>Native comparison or guarded alternating native/replacement test. Keep the game running while sampling.</p><div class="pe-diagnostic-buttons"><button type="button" data-pe-diag="start">Sample 480 ticks</button><button type="button" data-pe-diag="stop">Stop</button></div><div class="pe-diagnostic-buttons"><button type="button" data-pe-diag="experiment">Verify experimental production (480 ticks)</button></div><div class="pe-diagnostic-buttons"><button type="button" data-pe-diag="replace">Test production replacement (480 ticks)</button></div><div class="pe-diagnostic-status" role="status"></div><pre class="pe-diagnostic-reasons"></pre><strong>Multi-tick predictions</strong><pre class="pe-diagnostic-predictions"></pre><div class="pe-diagnostic-buttons"><button type="button" data-pe-diag="copy">Copy results</button><button type="button" data-pe-diag="export">Export JSON</button></div><textarea class="pe-diagnostic-output" readonly hidden aria-label="Diagnostic JSON"></textarea><p class="pe-diagnostic-feedback" role="status"></p>';
            const output=panel.querySelector('textarea'),feedback=panel.querySelector('.pe-diagnostic-feedback');
            const json=()=>JSON.stringify({version:'16.3',...api.snapshot()},null,2);
            panel.querySelector('[data-pe-diag=start]').addEventListener('click',()=>{api.start(480);feedback.textContent='Sampling started.';output.hidden=true;refreshResourceDiagnostics(state,host);});
            panel.querySelector('[data-pe-diag=experiment]').addEventListener('click',()=>{api.startExperimental(480);feedback.textContent='Experimental verification started.';output.hidden=true;refreshResourceDiagnostics(state,host);});
            panel.querySelector('[data-pe-diag=replace]').addEventListener('click',()=>{api.startExperimental(480,true);feedback.textContent='Alternating native and replacement ticks.';output.hidden=true;refreshResourceDiagnostics(state,host);});
            panel.querySelector('[data-pe-diag=stop]').addEventListener('click',()=>{api.stop();feedback.textContent='Sampling stopped.';refreshResourceDiagnostics(state,host);});
            panel.querySelector('[data-pe-diag=copy]').addEventListener('click',async()=>{
                const value=json();
                try{await navigator.clipboard.writeText(value);feedback.textContent='Results copied.';}
                catch{output.hidden=false;output.value=value;output.focus();output.select();feedback.textContent='Select and copy the results manually.';}
            });
            panel.querySelector('[data-pe-diag=export]').addEventListener('click',()=>{
                const value=json(),name='physics-evolved-diagnostics.json';
                if(window.PhysicsEvolvedAndroid){window.PhysicsEvolvedAndroid.exportText(name,value);feedback.textContent='Choose where to save the report.';}
                else{const url=URL.createObjectURL(new Blob([value],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
            });
            host.append(panel);
        }
        const report=api.snapshot(),status=panel.querySelector('.pe-diagnostic-status');
        const text=(report.remaining?'Sampling · '+report.remaining+' remaining':report.sampled?'Sampling finished':'Ready')+'\nSampled: '+report.sampled+'\nMatched: '+report.matched+'\nMismatched: '+report.mismatched+'\nUnsupported: '+report.unsupported+'\nPartial matches (included in unsupported): '+(report.partial||0);
        if(status.textContent!==text)status.textContent=text;
        const segment=report.production;
        const predictions=(segment?'Income/crafting segment: '+segment.matched+' matched, '+segment.mismatched+' different, '+segment.unsupported+' unsupported ('+(segment.partial||0)+' partial)\n':'')+Object.values(report.predictions||{}).map(p=>`${p.ticks/4}s: ${p.matched} matched, ${p.mismatched} different, ${p.unsupported} unsupported`).join('\n');
        const predictionPanel=panel.querySelector('.pe-diagnostic-predictions');if(predictionPanel.textContent!==predictions)predictionPanel.textContent=predictions;
        const exp=report.experimental;
        if(exp&&exp.checked+exp.fallback+exp.mismatched+exp.replaced>0){const extra='\nExperimental operations: '+exp.checked+' checked, '+exp.applied+' equivalent, '+exp.replaced+' replaced, '+exp.mismatched+' mismatched, '+exp.fallback+' fallback';if(!status.textContent.endsWith(extra))status.textContent=text+extra;}
        panel.querySelector('[data-pe-diag=experiment]').disabled=report.remaining>0;
        panel.querySelector('[data-pe-diag=replace]').disabled=report.remaining>0;
        const reasons=Object.entries(report.reasons).map(([name,n])=>name+': '+n).join('\n');
        const details=panel.querySelector('.pe-diagnostic-reasons');if(details.textContent!==reasons)details.textContent=reasons;
        panel.querySelector('[data-pe-diag=start]').disabled=report.remaining>0;
        panel.querySelector('[data-pe-diag=stop]').disabled=report.remaining===0;
    }
    function refreshDeveloperSpeed(state,bar){
        const host=document.querySelector('.pe-developer-speed');
        if(host && state.developerEnabled){
            if(!host.querySelector('input')){
                const label=document.createElement('label');label.textContent='Game speed';
                const value=document.createElement('strong');value.className='pe-speed-value';
                const slider=document.createElement('input');slider.type='range';slider.min='1';slider.max='100';slider.step='1';
                slider.setAttribute('aria-label','Developer game speed');
                slider.addEventListener('input',()=>window.peTimeClock.setDeveloperSpeed(Number(slider.value)));
                const presets=document.createElement('div');presets.className='pe-speed-presets';
                for(const n of [1,5,10,50,100]){
                    const btn=document.createElement('button');btn.type='button';btn.textContent=n+'×';
                    btn.addEventListener('click',()=>window.peTimeClock.setDeveloperSpeed(n));presets.append(btn);
                }
                label.append(value);host.append(label,slider,presets);
            }
            if(!host.querySelector('.pe-experimental-offline')){
                const btn=document.createElement('button');btn.type='button';btn.className='pe-experimental-offline';
                btn.addEventListener('click',()=>window.peTimeClock.setExperimentalOffline(!window.peTimeClock.snapshot().experimentalOffline));
                const note=document.createElement('small');note.textContent='Experimental offline progression: source-derived ordinary evolution with scheduled events; guarded sampled civilization batches. Unsupported states use native replay.';
                host.append(btn,note);
            }
            if(window.peTerrestrialPreview&&!host.querySelector('.pe-terrestrial-preview')){
                const panel=document.createElement('div');panel.className='pe-terrestrial-preview';
                const btn=document.createElement('button');btn.type='button';btn.textContent='Analyze civilization (8h preview)';
                const note=document.createElement('small');note.textContent='Read-only diagnostic: predicts the next supported interval without advancing the game or spending offline time.';
                const output=document.createElement('textarea');output.readOnly=true;output.hidden=true;output.rows=12;
                output.setAttribute('aria-label','Analytical civilization preview JSON');
                output.style.width='100%';
                btn.addEventListener('click',()=>{
                    output.hidden=false;output.value=JSON.stringify(window.peTerrestrialPreview(),null,2);
                });
                panel.append(btn,note,output);host.append(panel);
            }
            const offlineBtn=host.querySelector('.pe-experimental-offline'),offlineText='Experimental offline: '+(state.experimentalOffline?'On':'Off');
            if(offlineBtn.textContent!==offlineText)offlineBtn.textContent=offlineText;
            const slider=host.querySelector('input'),value=host.querySelector('.pe-speed-value');
            if(Number(slider.value)!==state.speed)slider.value=String(state.speed);
            if(value.textContent!==state.speed+'×')value.textContent=state.speed+'×';
        }
        refreshResourceDiagnostics(state,host);
        if(bar){
            let indicator=bar.querySelector('.pe-developer-indicator');
            if(state.speed>1){
                if(!indicator){indicator=document.createElement('span');indicator.className='pe-developer-indicator';bar.insertBefore(indicator,bar.querySelector('.pe-calendar-toggle'));}
                if(indicator.textContent!==state.speed+'×')indicator.textContent=state.speed+'×';
            }else if(indicator)indicator.remove();
        }
    }
    function refreshTimeUI(bar){
        const state=window.peTimeClock?.snapshot();if(!state)return;
        refreshCatchupUI(state);
        refreshDeveloperSpeed(state,bar);
        if(!bar)return;
        const section=bar.querySelector('.pe-offline-report');if(!section||section.parentElement.hidden)return;
        const report=state.report,signature=JSON.stringify(report);
        if(section.dataset.signature===signature)return;
        section.dataset.signature=signature;section.replaceChildren();
        const title=document.createElement('strong');title.textContent='Offline progression';section.append(title);
        if(!report||!report.processed){const empty=document.createElement('div');empty.textContent='No offline progression recorded yet.';section.append(empty);return;}
        const line=(name,value,cls='',icon=null)=>{
            const row=document.createElement('div');row.className='pe-offline-line';
            const label=document.createElement('span'),amount=document.createElement('span');label.textContent=name;amount.textContent=value;
            if(icon){const glyph=resourceIcon(icon);if(glyph)label.prepend(glyph);}
            if(cls)amount.classList.add(cls);row.append(label,amount);return row;
        };
        section.append(line('Time away',reserveTime(report.away),'','time'),line('Time processed',reserveTime(report.processed),'','time'));
        if(Number.isFinite(report.processingMs))section.append(line('Processing time',(report.processingMs/1000).toFixed(2)+' s'));
        if(Number.isFinite(report.nativeCalls)&&Number.isFinite(report.analyticalTicks)){
            const total=report.nativeCalls+report.analyticalTicks;
            const fmt=n=>window.peFormatOfflineAmount?.(n)??String(n);
            const perf=document.createElement('details');perf.className='pe-offline-changes';
            const heading=document.createElement('summary');heading.textContent='Simulation breakdown';perf.append(heading);
            perf.append(line('Native calls',fmt(report.nativeCalls)),line('Skipped ticks',fmt(report.analyticalTicks)),line('Total ticks',fmt(total)));
            if(total>0)perf.append(line('Batched share',(100*report.analyticalTicks/total).toFixed(1)+'%'));
            if(report.profile){
                const p=report.profile,ms=n=>(Number(n||0)/1000).toFixed(2)+' s';
                perf.append(line('Fast-loop time',ms(p.fastMs)),line('Mid-loop time',ms(p.midMs)),line('Long-loop time',ms(p.longMs)),line('Callback time',ms(p.callbackMs)),line('Dispatcher time',ms(p.dispatchMs)),line('Quiet calls',fmt(report.quietCalls||0)));
                if(report.processingMs>0)perf.append(line('Simulation speed',(report.processed/report.processingMs).toFixed(1)+'×'));
            }
            if(report.offlineModes){const native=report.offlineModes.native||0,evo=report.offlineModes.evolution||0,civ=report.offlineModes.civilization||0;perf.append(line('Native replay',fmt(native)),line('Evolution batch',fmt(evo)),line('Civilization batch',fmt(civ)));if(civ>0)perf.append(line('Civilization mode','Experimental'));}
            if(report.offlineRejections&&Object.keys(report.offlineRejections).length){
                const reasons=document.createElement('details');reasons.className='pe-offline-changes';
                const title=document.createElement('summary');title.textContent='Native fallback reasons';reasons.append(title);
                for(const [reason,n] of Object.entries(report.offlineRejections).sort((a,b)=>b[1]-a[1]))reasons.append(line(reason.replace(/-/g,' '),fmt(n)));
                perf.append(reasons);
            }
            section.append(perf);
        }
        if(report.credited<report.away) section.append(line('Offline cap','8h'));
        const details=document.createElement('details');details.className='pe-offline-changes';
        const summary=document.createElement('summary');summary.textContent='Resource changes';details.append(summary);
        for(const item of report.changes){
            const absolute=Math.abs(item.delta);
            const value=window.peFormatOfflineAmount?.(absolute)??absolute.toLocaleString(undefined,{maximumFractionDigits:2});
            details.append(line(item.name,(item.delta>=0?'+':'−')+value,item.delta>=0?'has-text-success':'has-text-danger','amount'));
        }
        if(!report.changes.length){const empty=document.createElement('div');empty.textContent='No net resource changes.';details.append(empty);}
        section.append(details);
        const tools=document.createElement('div');tools.className='pe-diagnostic-buttons';
        const copy=document.createElement('button');copy.type='button';copy.textContent='Copy offline report';
        const output=document.createElement('textarea');output.readOnly=true;output.hidden=true;output.setAttribute('aria-label','Offline report JSON');
        const feedback=document.createElement('small');feedback.setAttribute('role','status');
        copy.addEventListener('click',async()=>{
            const value=JSON.stringify(report,null,2);
            try{await navigator.clipboard.writeText(value);output.hidden=true;feedback.textContent='Report copied.';}
            catch{output.hidden=false;output.value=value;output.focus();output.select();feedback.textContent='Select and copy the report manually.';}
        });
        tools.append(copy);section.append(tools,output,feedback);
        const note=document.createElement('small');note.textContent='Net changes after consumption and storage limits. Events and completed actions appear in the message log.';section.append(note);
    }
    function installTimeUI(bar,panel){
        if(!panel.querySelector('.pe-offline-report')){
            const section=document.createElement('div');section.className='pe-offline-report';panel.append(section);
        }
        refreshTimeUI(bar);
    }
    function refreshCalendarInfo(bar){
        const panel=bar.querySelector(':scope > .pe-calendar-info');
        if(!panel||panel.hidden)return;
        const next=document.createElement('div');
        for(const [id,entry] of bar.peInfo||[]){
            if(!entry.target.isConnected||!entry.target.getClientRects().length||(id==='infoTimer'&&!entry.target.textContent.trim()))continue;
            const section=document.createElement('div');section.className='pe-calendar-detail';
            entry.render(section);
            if(section.textContent.trim()||section.children.length)next.append(section);
        }
        const vm=bar.__vue__;
        for(const [id,method] of [['moon','moon'],['weather','weather'],['temp','temp'],['atime','atRemain']]){
            const trigger=id==='atime'?bar.querySelector('.b-tooltip .atime'):bar.querySelector('#'+id);
            if(!trigger?.getClientRects().length||typeof vm?.[method]!=='function')continue;
            const value=vm[method]();
            if(value){const section=document.createElement('div');section.className='pe-calendar-detail';section.textContent=value;next.append(section);}
        }
        let details=panel.querySelector('.pe-calendar-native');
        if(!details){details=document.createElement('div');details.className='pe-calendar-native';panel.prepend(details);}
        if(details.innerHTML!==next.innerHTML)details.replaceChildren(...next.childNodes);
        installTimeUI(bar,panel);
    }
    function installCalendar(right){
        const bar=document.getElementById('topBar');
        if(!bar)return;
        // Move the existing Vue-bound element, not a clone. Its handlers,
        // values and unlock-dependent children remain authoritative.
        if(bar.parentElement!==right)right.prepend(bar);
        if(!bar.querySelector('.pe-calendar-toggle')){
            const button=document.createElement('button');button.type='button';button.className='pe-calendar-toggle';
            button.setAttribute('aria-label','Calendar details');setChevron(button,false);
            const panel=document.createElement('div');panel.className='pe-inline-info pe-calendar-info';panel.hidden=true;
            button.addEventListener('click',()=>{
                const open=bar.classList.toggle('pe-calendar-open');
                setChevron(button,open);panel.hidden=!open;
                if(open)refreshCalendarInfo(bar);
            });
            bar.append(button,panel);
        }
        installTimeUI(bar,bar.querySelector(':scope > .pe-calendar-info'));
    }
    function install() {
        root.classList.add('pe');
        installAbout();
        const main = document.querySelector('#main');
        const right = document.querySelector('#mainColumn');
        const left = document.querySelector('.leftColumn');
        if (!main || !right || !left || !nativeTabs().length) return;
        if (!document.getElementById('pe-title')) {
            const bar = document.createElement('header'); bar.id='pe-title';
            const title = document.createElement('strong'); title.textContent='Physics Evolved';
            const menu = document.createElement('button'); menu.type='button'; menu.id='pe-menu'; menu.textContent='Menu';
            menu.addEventListener('click',()=>{if(!back())openMenu();});
            bar.append(title,menu);
            document.body.prepend(bar);
        }
        if (!document.getElementById('pe-sections')) {
            const nav=document.createElement('nav'); nav.id='pe-sections'; nav.setAttribute('aria-label','Game sections');
            const toggle=document.createElement('button'); toggle.type='button'; toggle.id='pe-section-toggle';
            toggle.setAttribute('aria-controls','pe-section-list'); toggle.setAttribute('aria-expanded',String(expanded));
            const list=document.createElement('div'); list.id='pe-section-list'; list.hidden=!expanded;
            toggle.addEventListener('click',()=>{
                expanded=!expanded; list.hidden=!expanded;
                toggle.setAttribute('aria-expanded',String(expanded)); syncTabs();
            });
            nav.append(list); left.prepend(nav); document.getElementById('pe-title').prepend(toggle);
        }
        if (!document.getElementById('pe-physics')) {
            const pane=document.createElement('section'); pane.id='pe-physics'; pane.setAttribute('aria-label','Physics research'); pane.hidden=!physics;
            right.append(pane);
        }
        installCalendar(right);
        installMenu(right);
        installQueue(right);
        const queue=document.querySelector('#sideQueue');
        if(queue && queue.parentNode!==main) main.append(queue);
        if(queue) for(const id of ['buildQueue','msgQueue']) {
            const node=document.getElementById(id);
            if(node && node.parentNode!==queue) queue.append(node);
        }
        installLog(queue);
        syncTabs();
        installResources();
        installAdvanced();
        // Restore district state before decorating its actions in this frame.
        installGroupedDetails();
        for(const action of right.querySelectorAll('.action[id]')) {
            if(!action.peAction || action.querySelector(':scope > .pe-details')) continue;
            const anchor=action.querySelector(':scope > a.button, :scope > span.oldTech');
            if(!anchor) continue;
            const b=document.createElement('button'); b.type='button'; b.className='pe-details';
            b.setAttribute('aria-label','Action details'); setChevron(b,false);
            const panel=document.createElement('div'); panel.className='pe-action-panel'; panel.hidden=true;
            const content=document.createElement('div'); content.className='pe-action-content';
            panel.append(content);
            // Keep original Vue-bound controls below description/effects,
            // outside the independently refreshed description content.
            const controls=[...action.querySelectorAll(':scope > .on,:scope > .off')];
            if(controls.length){
                const activation=document.createElement('div');activation.className='pe-activation';
                activation.append(...controls);
                panel.append(activation);
                for(const control of controls)control.addEventListener('click',()=>{
                    if(action.isConnected){refreshProgress(action);refreshPanel(action);syncBuildingFilters();}
                });
            }
            const timer=document.createElement('div');timer.className='pe-ready-time has-text-advanced';timer.hidden=true;
            panel.append(timer);
            if(!action.peAction.old) {
                const build=document.createElement('button'); build.type='button'; build.className='button is-dark pe-build';
                build.textContent=action.peAction.label;
                build.addEventListener('click',()=>executeAction(action));
                panel.append(build);
                const enqueue=document.createElement('button');enqueue.type='button';enqueue.className='pe-enqueue';enqueue.textContent='Add to queue';enqueue.hidden=true;
                enqueue.addEventListener('click',()=>{action.peAction.queue?.();schedule();});panel.append(enqueue);
                anchor.addEventListener('click',e=>{
                    e.preventDefault(); e.stopImmediatePropagation();
                    if(panel.hidden) executeAction(action);
                    else closePanel(action);
                },true);
            }
            b.addEventListener('click',()=> {
                if(!panel.hidden){closePanel(action);return;}
                openPanel(action);
            });
            const progress=document.createElement('div'); progress.className='pe-affordability'; progress.hidden=true; progress.setAttribute('aria-hidden','true');
            const fill=document.createElement('span'); progress.append(fill);
            // A dedicated operating rail is independent of affordability.
            const operatingRail=document.createElement('span');operatingRail.className='pe-operating-rail';operatingRail.setAttribute('aria-hidden','true');operatingRail.hidden=true;
            action.append(b,progress,panel,operatingRail);
            action.classList.add('pe-card-action');
            action.classList.toggle('pe-manual',Boolean(action.peAction.manual));
            action.classList.toggle('pe-has-cost',action.peAction.hasCost);
            if(openActions.has(action.id)) openPanel(action);
            refreshProgress(action);
        }
        syncBuildingFilters();
        if(pendingScroll && screen==='game' && nativeTabs().some(t=>t.li.classList.contains('is-active')&&t.index===pendingScroll.tab)){
            const saved=pendingScroll; pendingScroll=null;
            right.scrollTop=saved.top;
            if(saved.anchor){
                const replacement=document.getElementById(saved.anchor);
                if(replacement&&replacement.getClientRects().length){
                    right.scrollTop+=replacement.getBoundingClientRect().top-(saved.relative?right.getBoundingClientRect().top:0)-saved.y;
                }
            }
        }
    }
    // Each changed touch is independent; compatibility clicks are suppressed by
    // canceling the corresponding touchend, not by a global click debounce.
    const manualTouches=new Map();
    const manualTarget=target=>{
        // The engine redraws actions on unlock; its action bridge is attached
        // synchronously, before our mobile decoration runs on the next frame.
        const trigger=target?.closest?.('#mainColumn .action > a.button,#mainColumn .action .pe-build');
        const action=trigger?.closest('.action');
        if(!action?.peAction?.manual || screen!=='game')return null;
        if(trigger.matches('a.button') && openActions.has(action.id))return null;
        return {action,trigger};
    };
    document.addEventListener('touchstart',event=>{
        for(const touch of event.changedTouches){
            const hit=manualTarget(touch.target);
            if(hit)manualTouches.set(touch.identifier,{id:hit.action.id,build:hit.trigger.classList.contains('pe-build'),x:touch.clientX,y:touch.clientY,moved:false});
        }
    },{capture:true,passive:true});
    document.addEventListener('touchmove',event=>{
        for(const touch of event.changedTouches){
            const start=manualTouches.get(touch.identifier);
            if(start&&Math.hypot(touch.clientX-start.x,touch.clientY-start.y)>10)start.moved=true;
        }
    },{capture:true,passive:true});
    document.addEventListener('touchcancel',event=>{
        for(const touch of event.changedTouches)manualTouches.delete(touch.identifier);
    },{capture:true,passive:true});
    document.addEventListener('touchend',event=>{
        for(const touch of event.changedTouches){
            const start=manualTouches.get(touch.identifier);
            if(!start)continue;
            manualTouches.delete(touch.identifier);
            // Cancel the browser's synthetic click for handled or rejected taps.
            if(event.cancelable)event.preventDefault();
            if(start.moved||Math.hypot(touch.clientX-start.x,touch.clientY-start.y)>10)continue;
            const hit=manualTarget(document.elementFromPoint(touch.clientX,touch.clientY));
            if(hit?.action.id===start.id&&hit.trigger.classList.contains('pe-build')===start.build)executeAction(hit.action);
        }
    },{capture:true,passive:false});
    window.addEventListener('blur',()=>manualTouches.clear());
    document.addEventListener('visibilitychange',()=>{if(document.hidden)manualTouches.clear();});
    function executeAction(action) {
        const pane=rightPane();
        const active=nativeTabs().find(t=>t.li.classList.contains('is-active'));
        // Remember the viewport-relative action position across engine redraws.
        if(pane&&active) pendingScroll={top:pane.scrollTop,tab:active.index,anchor:action.id,y:action.getBoundingClientRect().top};
        action.peAction.run();
        if(matchMedia('(hover: none)').matches){
            for(const node of document.querySelectorAll('#main .hl-ca,#main .hl-cna')) node.classList.remove('hl-ca','hl-cna');
        }
        schedule();
    }
    function openPanel(action) {
        const panel=action.querySelector(':scope > .pe-action-panel');
        const b=action.querySelector(':scope > .pe-details');
        if(!panel||!b)return;
        openActions.add(action.id);
        panel.hidden=false; setChevron(b,true);
        action.classList.add('pe-open'); refreshPanel(action); refreshProgress(action);
    }
    function installMenu(right) {
        if(!document.getElementById('pe-menu-pane')) {
            const pane=document.createElement('section'); pane.id='pe-menu-pane'; pane.hidden=screen!=='menu';
            pane.setAttribute('aria-label','Main menu');
            for(const [key,name,detail] of [
                ['options','Settings','Appearance, game options and controls'],
                ['wide','Full width','Change gameplay panel layout'],
                ['log','Message log','View messages and filters'],
                ['save','Save management','Import, export and restore'],
                ['about','About','Version, attribution and licenses'],
                ['reset','Reset game','Reset options and warnings']]) {
                const b=document.createElement('button'); b.type='button'; b.dataset.workspace=key;
                const title=document.createElement('strong'); title.textContent=name;
                const hint=document.createElement('span'); hint.textContent=detail;
                b.append(title,hint);
                if(key==='wide'){b.id='pe-wide';b.addEventListener('click',()=>{returnWide=!returnWide;restoreGame();});}
                else if(key==='log')b.addEventListener('click',openLog);
                else b.addEventListener('click',()=>openWorkspace(key));
                pane.append(b);
            }
            right.append(pane);
        }
        const settings=document.getElementById('settings');
        if(!settings) return;
        if(screen==='about'){const about=document.getElementById('pe-about');if(about&&!about.dataset.peOpened){about.open=true;about.dataset.peOpened='true';}}
        else {const about=document.getElementById('pe-about');if(about)delete about.dataset.peOpened;}
        for(const child of settings.children) {
            const kind=child.id==='pe-about'?'about':child.classList.contains('reset')?'reset':
                child.classList.contains('importExport')&&child.querySelector('#importExport')?'save':'options';
            if(child.dataset.peWorkspace!==kind) child.dataset.peWorkspace=kind;
        }
        // Add headings without reparenting any Vue-managed controls.
        const sections=[
            ['appearance','Appearance & language',settings.querySelector('.theme')],
            ['queue','Construction queue',settings.querySelector('.queue')],
            ['game','Gameplay & interaction',settings.querySelector('.setting:not(.stringPack)')],
            ['keys','Keyboard shortcuts', [...settings.children].find(el=>el.querySelector('#x10Key'))],
            ['strings','Custom translations',settings.querySelector('.stringPack')]
        ];
        for(const [key,title,first] of sections){
            if(!first||settings.querySelector('[data-pe-category="'+key+'"]'))continue;
            const h=document.createElement('h3');h.className='pe-settings-heading';h.dataset.peCategory=key;
            h.dataset.peWorkspace='options';h.textContent=title;first.before(h);
        }
        const saves=settings.querySelector('[data-pe-workspace="save"]');
        if(saves && !saves.querySelector('#pe-import-file')) {
            const input=document.createElement('input'); input.type='file'; input.id='pe-import-file';
            input.accept='.txt,text/plain'; input.hidden=true;
            const button=document.createElement('button'); button.type='button'; button.className='button pe-file-load';
            button.textContent='Load save from file';
            const status=document.createElement('p'); status.className='pe-save-status'; status.setAttribute('role','status');
            button.addEventListener('click',()=>input.click());
            input.addEventListener('change',async()=>{
                const file=input.files?.[0]; if(!file)return;
                try {
                    if(file.size>16000000) throw new Error('Save file is too large.');
                    const text=await file.text();
                    const field=document.getElementById('importExport');
                    if(!field)throw new Error('Save field unavailable.');
                    field.value=text.trim(); field.dispatchEvent(new Event('input',{bubbles:true}));
                    status.textContent='File loaded. Select Import to apply it.';
                } catch(e){status.textContent=e.message||'Unable to read save file.';}
                finally {input.value='';}
            });
            saves.prepend(button,input,status);
            // Keep the native import function; require confirmation before it can replace the save.
            const nativeImport=saves.querySelector('#pe-native-import');
            if(nativeImport) nativeImport.addEventListener('click',e=>{
                const field=document.getElementById('importExport');
                if(!field?.value.trim()){e.preventDefault();e.stopImmediatePropagation();status.textContent='Enter or load a save first.';return;}
                if(!window.confirm('Replace your current game with this save?')){e.preventDefault();e.stopImmediatePropagation();}
            },true);
        }
    }
    function closePanel(action) {
        const panel=action.querySelector(':scope > .pe-action-panel');
        const b=action.querySelector(':scope > .pe-details');
        if(!panel||!b) return;
        openActions.delete(action.id);
        panel.hidden=true; setChevron(b,false);
        action.classList.remove('pe-open');
    }
    function refreshPanel(action) {
        if(!action.isConnected||!action.peAction) return;
        const panel=action.querySelector(':scope > .pe-action-panel');
        if(panel && !panel.hidden && action.getClientRects().length) {
            const content=panel.querySelector('.pe-action-content');
            // Render off-DOM first; avoid replacing identical live detail content.
            const next=document.createElement('div');
            action.peAction.render(next);
            const desc=next.querySelector('.pe-description');
            const title=action.querySelector('.aTitle')?.textContent.trim();
            if(desc&&title&&desc.textContent.trim()===title)desc.remove();
            // The upstream effect markup uses both block rows and aTable span
            // grids. Normalize the semantic row containers, never split words,
            // punctuation or numeric units heuristically.
            next.querySelectorAll('.pe-effect .aTable').forEach(table=>table.classList.add('pe-effect-list'));
            if(content.innerHTML!==next.innerHTML) content.replaceChildren(...next.childNodes);
        }
    }
    let dangerThemeKey=null;
    function syncDangerColor(){
        const key=root.className;
        if(dangerThemeKey===key)return;
        // Resolve the native semantic color outside the button's competing
        // affordability styles; recalculate whenever the theme changes.
        const probe=document.createElement('span');
        probe.className='has-text-danger';probe.hidden=true;
        document.body.append(probe);
        root.style.setProperty('--pe-danger-color',getComputedStyle(probe).color);
        probe.remove();
        dangerThemeKey=key;
    }
    function refreshProgress(action) {
        const meter=action.querySelector(':scope > .pe-affordability');
        if(!meter || !action.peAction || !action.getClientRects().length) return;
        const enqueue=action.querySelector('.pe-enqueue');if(enqueue)enqueue.hidden=!action.peAction.canQueue?.();
        const storage=Boolean(action.peAction.storageBlocked?.());
        const affordable=action.peAction.affordable?.() ?? true;
        action.dataset.peAffordability=affordable?'met':storage?'storage':'waiting';
        action.dataset.peOperating=String(Boolean(action.peAction.operating?.()));
        const operatingRail=action.querySelector(':scope > .pe-operating-rail');
        if(operatingRail)operatingRail.hidden=action.dataset.peOperating!=='true';
        const header=action.querySelector(':scope > a.button');
        if(header){
            if(!affordable&&storage)syncDangerColor();
            const stateLabel=[!affordable?(storage?'Insufficient storage capacity':'Insufficient resources'):'',action.dataset.peOperating==='true'?'Operating':''].filter(Boolean).join('; ');
            if(stateLabel){if(header.getAttribute('aria-description')!==stateLabel)header.setAttribute('aria-description',stateLabel);}
            else header.removeAttribute('aria-description');
        }
        const build=action.querySelector('.pe-build');
        if(build&&build.disabled===affordable)build.disabled=!affordable;
        const ratio=action.peAction.progress();
        meter.hidden=!action.peAction.hasCost;
        const width=ratio===null?'0%':(Math.round(ratio*1000)/10)+'%';
        if(meter.firstElementChild.style.width!==width) meter.firstElementChild.style.width=width;
        meter.classList.toggle('pe-meter-inactive',ratio===null || ratio>=1);
        const panel=action.querySelector(':scope > .pe-action-panel');
        const timer=panel?.querySelector(':scope > .pe-ready-time');
        if(timer){
            const value=!panel.hidden&&action.peAction.hasCost&&!affordable&&!storage?action.peAction.timer():'';
            if(timer.textContent!==value)timer.textContent=value;
            timer.hidden=!value;
        }
    }
    function openQueue(){
        if(screen==='game')rememberGame();
        setPhysics(false);setScreen('queue');schedule();
    }
    function installQueue(right){
        let pane=document.getElementById('pe-queue-pane');
        if(!pane){pane=document.createElement('section');pane.id='pe-queue-pane';pane.hidden=screen!=='queue';right.append(pane);}
        if(screen!=='queue')return;
        const data=window.peQueues?.snapshot().filter(q=>q.enabled)||[];
        const signature=JSON.stringify(data);
        if(pane.dataset.signature===signature)return;
        pane.dataset.signature=signature;
        const button=(label,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.addEventListener('click',fn);return b;};
        const sections=data.map(q=>{
            const section=document.createElement('section');section.className='pe-queue-group';
            const header=document.createElement('div');header.className='pe-queue-heading';
            const title=document.createElement('strong');title.textContent=(q.kind==='build'?'Construction':'Technology')+' ('+q.used+'/'+q.max+')';
            const change=(operation,index,id)=>{window.peQueues.change(q.kind,operation,index,id);installQueue(right);syncTabs();};
            header.append(title,button(q.paused?'Resume':'Pause',()=>change('pause')));section.append(header);
            if(!q.items.length){const empty=document.createElement('p');empty.textContent='Queue empty';section.append(empty);}
            q.items.forEach((item,index)=>{
                const row=document.createElement('div');row.className='pe-queue-row';
                const name=document.createElement('strong');name.textContent=item.label+(item.q>1?' ('+item.q+')':'');
                const time=document.createElement('span');time.textContent=item.time;time.className=item.blocked?'has-text-danger':'has-text-success';
                const controls=document.createElement('div');controls.className='pe-queue-controls';
                const up=button('↑',()=>change('up',index,item.id));up.disabled=index===0;up.setAttribute('aria-label','Move up');
                const down=button('↓',()=>change('down',index,item.id));down.disabled=index===q.items.length-1;down.setAttribute('aria-label','Move down');
                const remove=button('Remove',()=>change('remove',index,item.id));controls.append(up,down,remove);
                row.append(name,time,controls);section.append(row);
            });
            return section;
        });
        pane.replaceChildren(...sections);
    }
    function installTradeCraft(){
        for(const row of document.querySelectorAll('#market .market-item')){
            if(row.classList.contains('pe-market-row'))continue;
            row.classList.add('pe-market-row');
            const orders=[...row.querySelectorAll(':scope > .order')];
            if(orders.length===2){
                orders[0].setAttribute('aria-label','Buy at displayed price');
                orders[1].setAttribute('aria-label','Sell at displayed price');
            }
        }
        // Keep the original manual crafting links and handlers. Their labels
        // and costs come from the engine; only give them a dedicated tap row.
        for(const row of document.querySelectorAll('#resources > .resource.crafted')){
            if(row.querySelector(':scope > .craftable'))row.classList.add('pe-craft-row');
        }
    }
    function installAdvanced() {
        installTradeCraft();
        const tech=document.querySelector('#mTabResearch');
        const tabs=tech?.querySelector('.resTabs > .tabs');
        const links=tabs?[...tabs.querySelectorAll('ul > li > a')]:[];
        if(links.length===2){
            let toggle=tech.querySelector('#pe-tech-toggle');
            if(!toggle){
                toggle=document.createElement('button');toggle.type='button';toggle.id='pe-tech-toggle';
                toggle.addEventListener('click',()=>{
                    const current=[...tech.querySelectorAll('.resTabs > .tabs > ul > li')];
                    if(current.length===2)current[current[1].classList.contains('is-active')?0:1].querySelector('a')?.click();
                    schedule();
                });
                tabs.parentElement.before(toggle);
            }
            const completed=links[1].parentElement.classList.contains('is-active');
            const title=completed?'Show available technologies':'Show completed technologies';
            if(toggle.textContent!==title)toggle.textContent=title;
            toggle.setAttribute('aria-pressed',String(completed));
            tabs.classList.add('pe-tech-native-tabs');
        }
        for(const job of document.querySelectorAll('#jobs > .job[id],#servants > .job[id]')){
            const label=job.querySelector(':scope > .job_label');
            const controls=job.querySelector(':scope > .controls');
            const add=controls?.querySelector('.add'), sub=controls?.querySelector('.sub');
            if(!label||(!job.peDescribe&&(!add||!sub))||job.querySelector('.pe-job-toggle'))continue;
            const button=document.createElement('button');button.type='button';button.className='pe-job-toggle';
            button.setAttribute('aria-label','Job details');
            const panel=document.createElement('div');panel.className='pe-job-panel';panel.hidden=true;
            const allocation=document.createElement('div');allocation.className='pe-job-bulk';
            const description=document.createElement('div');description.className='pe-job-description';
            panel.append(allocation,description);
            const sync=()=>{
                const enabled=Boolean(add&&sub&&controls&&getComputedStyle(controls).display!=='none');
                const opened=openJobs.has(job.id);
                setChevron(button,opened);
                panel.hidden=!opened;
                allocation.hidden=!enabled;
                description.hidden=!job.peDescribe;
                if(opened&&job.peDescribe){
                    const next=document.createElement('div');job.peDescribe(next);
                    if(description.innerHTML!==next.innerHTML)description.replaceChildren(...next.childNodes);
                }
            };
            if(add&&sub)for(const [sign,native] of [['+',add],['−',sub]]){
                for(const n of [1,5,25,Number.MAX_SAFE_INTEGER]){
                    const b=document.createElement('button');b.type='button';b.textContent=sign+(n===Number.MAX_SAFE_INTEGER?'All':n);
                    b.addEventListener('click',()=>{
                        if(!job.isConnected||getComputedStyle(controls).display==='none')return;
                        if(job.peAllocate)job.peAllocate(sign==='+'?'add':'sub',n);
                        else if(n!==Number.MAX_SAFE_INTEGER)for(let i=0;i<n;i++)native.click();
                        sync();
                    });
                    allocation.append(b);
                }
            }
            button.addEventListener('click',()=>{if(openJobs.has(job.id))openJobs.delete(job.id);else openJobs.add(job.id);sync();});
            job.classList.add('pe-mobile-job');job.append(button,panel);job.peSync=sync;sync();
        }
        for(const job of document.querySelectorAll('.pe-mobile-job'))job.peSync?.();
    }
    function timeLabel(seconds) {
        const s=Math.ceil(seconds);
        if(s<60) return s+'s';
        if(s<3600) return Math.floor(s/60)+'m '+s%60+'s';
        return Math.floor(s/3600)+'h '+Math.floor(s%3600/60)+'m';
    }
    function resourceIcon(kind){
        const template=document.createElement('template');
        template.innerHTML=window.peIconMarkup(kind,'pe-resource-icon');
        return template.content.firstElementChild;
    }
    function renderResource(row) {
        const panel=row.querySelector(':scope > .pe-resource-panel');
        if(!panel || panel.hidden || !row.getClientRects().length) return;
        const data=row.peResource.snapshot();
        if(!data) return;
        const sig=JSON.stringify(data);
        if(panel.dataset.signature===sig&&!row.peResource.describe) return;
        panel.dataset.signature=sig;
        const line=(name,value,icon=null,semantic=false)=>{
            const item=document.createElement('div'); item.className='pe-resource-line';
            const a=document.createElement('span'), b=document.createElement('span'), label=document.createElement('span');
            a.className='pe-resource-line-label';b.className='pe-resource-line-value';
            label.textContent=name;
            if(icon)a.append(resourceIcon(icon));
            a.append(label);b.textContent=value;item.append(a,b);
            if(semantic){
                const val=String(value).trim();
                if(val.startsWith('+'))b.classList.add('has-text-success');
                else if(/^[−-]/.test(val))b.classList.add('has-text-danger');
            }
            return item;
        };
        const items=[], overview=document.createElement('div');
        overview.className='pe-resource-group pe-resource-overview';
        overview.setAttribute('role','group');overview.setAttribute('aria-label','Resource overview');
        if(data.exactAmount!==undefined)overview.append(line('Amount',data.exactAmount,'amount'));
        if(data.capacity!==null&&data.capacity!==undefined)overview.append(line('Capacity',data.exactCapacity??data.capacity,'capacity'));
        if(data.rate!==null&&data.rate!==undefined)overview.append(line('Net rate',data.rate+'/s','rate'));
        if(data.seconds!==null && Number.isFinite(data.seconds)) overview.append(line(data.direction,timeLabel(data.seconds),'time'));
        if(overview.children.length)items.push(overview);
        const groups=new Map();
        for(const type of ['Storage','Production','Crafting']) {
            const entries=data.sources.filter(x=>x.type===type);
            const allocations=type==='Storage'?(data.allocation||[]):[];
            if(!entries.length&&!allocations.length&&!(type==='Crafting'&&data.crafting?.length)) continue;
            const section=document.createElement('section');section.className='pe-resource-section';
            section.dataset.resourceSection=type.toLowerCase();section.setAttribute('aria-label',type);
            const heading=document.createElement('strong'); heading.className='pe-resource-section-heading has-text-warning';heading.textContent=type;section.append(heading);
            const group=document.createElement('div');group.className='pe-resource-group';section.append(group);
            groups.set(type,group);items.push(section);
            group.append(...entries.map(x=>{
                const v=String(x.value).trim();
                // Percent modifiers are not rates or comparable bar lengths.
                const icon=type==='Storage'?null:v.endsWith('%')?'modifier':/^[−-]/.test(v)?'loss':v.startsWith('+')?'gain':'crafting';
                return line(x.label,x.value,icon,type!=='Storage');
            }));
            for(const allocation of allocations){
                const item=document.createElement('div');item.className='pe-resource-allocation';
                const title=document.createElement('span');title.className='pe-allocation-label';title.textContent=allocation.label;
                const count=document.createElement('span');count.className='pe-allocation-count';count.textContent=String(allocation.count);
                count.setAttribute('aria-label',allocation.count+' assigned');
                const control=delta=>{
                    const button=document.createElement('button');button.type='button';
                    button.className=delta>0?'has-text-success':'has-text-danger';
                    button.dataset.storageKind=allocation.kind;button.dataset.storageDelta=String(delta);
                    button.textContent=delta>0?'+':'−';button.disabled=delta>0?!allocation.canAdd:!allocation.canRemove;
                    button.setAttribute('aria-label',(delta>0?'Assign ':'Remove ')+allocation.label);
                    return button;
                };
                item.append(title,control(-1),count,control(1));group.append(item);
                const available=line('Available',String(allocation.available));available.classList.add('pe-allocation-available');group.append(available);
            }
        }
        const batches=data.crafting||[];
        if(batches.length){
            // One matrix: batch labels across the top and each material as
            // a row. This also handles recipes with more than one ingredient.
            const table=document.createElement('table');table.className='pe-craft-preview pe-craft-table';
            const head=table.createTHead().insertRow();
            for(const label of ['Batch',...batches.map(x=>x.label)]){
                const th=document.createElement('th');th.scope='col';th.textContent=label;head.append(th);
            }
            const body=table.createTBody();
            const addRow=(name,values)=>{
                const tr=body.insertRow();const th=document.createElement('th');th.scope='row';th.textContent=name;tr.append(th);
                values.forEach(value=>{const td=tr.insertCell();td.textContent=value.text;if(value.warning)td.classList.add('has-text-warning');});
            };
            addRow(data.name,batches.map(x=>({text:x.output})));
            const names=[...new Set(batches.flatMap(x=>x.inputs.map(c=>c.name)))];
            for(const name of names)addRow(name,batches.map(x=>{const cost=x.inputs.find(c=>c.name===name);return {text:cost?.required??'—',warning:cost&&!cost.enough};}));
            if(batches.some(x=>x.actual<x.requested))addRow('Available now',batches.map(x=>({text:x.actualOutput})));
            const craftingGroup=groups.get('Crafting');
            if(craftingGroup)craftingGroup.append(table);else items.push(table);
        }
        if(row.peResource.describe){const description=document.createElement('div');row.peResource.describe(description);items.push(description);}
        const next=document.createElement('div');next.append(...items);
        if(panel.innerHTML!==next.innerHTML)panel.replaceChildren(...next.childNodes);
    }
    function installResources() {
        for(const row of document.querySelectorAll('#resources > .resource')) {
            if(!row.peResource || row.querySelector(':scope > .pe-resource-toggle')) continue;
            const b=document.createElement('button'); b.type='button'; b.className='pe-resource-toggle';
            b.setAttribute('aria-label','Resource details'); setChevron(b,false);
            const panel=document.createElement('div'); panel.className='pe-resource-panel'; panel.hidden=true;
            const toggle=()=>{
                panel.hidden=!panel.hidden;
                if(panel.hidden)openResources.delete(row.id);else openResources.add(row.id);
                setChevron(b,!panel.hidden); renderResource(row);
            };
            b.addEventListener('click',toggle);
            // Delegation survives live replacement of resource detail content.
            panel.addEventListener('click',event=>{
                const button=event.target.closest('button[data-storage-kind][data-storage-delta]');
                if(!button||button.disabled||!panel.contains(button))return;
                event.preventDefault();event.stopPropagation();
                if(row.peResource.allocate?.(button.dataset.storageKind,Number(button.dataset.storageDelta))){
                    row.peResource.sync();
                    renderResource(row);
                    // Refresh all open resources: available crates/containers
                    // are shared pools, not independent per-resource counts.
                    document.dispatchEvent(new Event('pe-action-complete'));
                }
            });
            // Capture the native name click before it toggles the storage
            // background. Preserve craft and disclosure controls.
            row.addEventListener('click',event=>{
                if(!event.target.closest('.pe-resource-panel,.pe-resource-toggle,.craftable,.interact,button,a,input,select')) {
                    event.preventDefault();event.stopPropagation();toggle();
                }
            },true);
            row.classList.add('pe-resource-row');
            row.append(b,panel);
            row.peResource.sync();
            if(openResources.has(row.id)){panel.hidden=false;setChevron(b,true);renderResource(row);}
        }
    }
    // UI preference, not part of the engine save or simulation. Stable native
    // IDs survive district rebuilds, translation, tab changes and app restarts.
    const districtStorageKey='physics-evolved.ui.collapsed-districts.v1';
    const collapsedDistricts=new Set();
    try{
        const stored=JSON.parse(localStorage.getItem(districtStorageKey)||'[]');
        if(Array.isArray(stored))for(const id of stored)if(typeof id==='string'&&id.startsWith('city-dist-'))collapsedDistricts.add(id);
    }catch(error){ /* Invalid/unavailable storage: default to expanded. */ }
    function persistDistricts(){
        try{localStorage.setItem(districtStorageKey,JSON.stringify([...collapsedDistricts]));}
        catch(error){ /* The current session remains usable if storage is unavailable. */ }
    }
    // Native action state, not current DOM visibility, drives this filter:
    // collapsed districts and filtered-out cards must still be evaluated.
    function cityActionState(action){
        const api=action.peAction;
        const present=Boolean(api&&!action.hidden&&action.style.display!=='none'&&!action.classList.contains('is-hidden'));
        return {
            present,
            available:present&&!api.old&&!api.manual&&api.hasCost&&Boolean(api.affordable?.())&&!api.storageBlocked?.(),
            operating:present&&!api.old&&Boolean(api.operating?.())
        };
    }
    function syncBuildingFilters(){
        const city=document.getElementById('city');
        if(!city||screen!=='game'||!city.getClientRects().length)return;
        let bar=city.querySelector(':scope > #pe-building-filters');
        if(!bar){
            bar=document.createElement('div');bar.id='pe-building-filters';
            bar.setAttribute('role','group');bar.setAttribute('aria-label','Building filters');
            for(const [key,label] of [['all','All'],['available','Available'],['operating','Operating']]){
                const button=document.createElement('button');button.type='button';button.dataset.filter=key;button.textContent=label;
                button.addEventListener('click',()=>{
                    buildingFilter=key;syncBuildingFilters();
                    for(const card of city.querySelectorAll('.pe-card-action')){refreshProgress(card);refreshPanel(card);}
                });
                bar.append(button);
            }
            city.prepend(bar);
        }
        for(const button of bar.children){
            const pressed=String(button.dataset.filter===buildingFilter);
            if(button.getAttribute('aria-pressed')!==pressed)button.setAttribute('aria-pressed',pressed);
        }
        let empty=city.querySelector(':scope > .pe-building-empty');
        if(!empty){
            empty=document.createElement('div');empty.className='pe-building-empty';empty.hidden=true;city.append(empty);
        }
        const matches=state=>state.present&&(buildingFilter==='all'||state[buildingFilter]);
        let total=0;
        const apply=action=>{
            const state=cityActionState(action),show=matches(state);
            // Never touch native style.display or hidden, which own unlock state.
            const filtered=String(buildingFilter!=='all'&&!show);
            if(action.dataset.peFiltered!==filtered)action.dataset.peFiltered=filtered;
            if(show)total++;
            return state;
        };
        for(const district of city.querySelectorAll(':scope > .pe-district')){
            let available=0,matching=0;
            for(const action of district.querySelectorAll(':scope > .action[id]')){
                const state=apply(action);
                if(state.available)available++;
                if(matches(state))matching++;
            }
            const filtered=String(buildingFilter!=='all'&&matching===0);
            if(district.dataset.peFiltered!==filtered)district.dataset.peFiltered=filtered;
            const count=district.querySelector(':scope > .pe-district-heading > .pe-district-count');
            if(count){
                const value=available?String(available):'';
                if(count.textContent!==value)count.textContent=value;
                count.hidden=!available;
                const label=available+' affordable building '+(available===1?'type':'types');
                if(count.getAttribute('aria-label')!==label)count.setAttribute('aria-label',label);
            }
        }
        // Native settings can disable district labels; filtering still works.
        for(const action of city.querySelectorAll(':scope > .action[id]'))apply(action);
        empty.hidden=buildingFilter==='all'||total>0;
        const message=buildingFilter==='operating'?'No operating buildings':'No affordable buildings';
        if(!empty.hidden&&empty.textContent!==message)empty.textContent=message;
    }
    const openMilitary=new Set();
    function installDistrict(district){
            const entry=district.peDistrict;if(!entry||district.querySelector(':scope > .pe-district-heading'))return;
            const heading=entry.target.parentElement;
            if(!heading)return;
            // Publish the saved state synchronously, before the next paint.
            district.dataset.peCollapsed=String(collapsedDistricts.has(district.id));
            heading.classList.add('pe-district-heading');
            const button=document.createElement('button');button.type='button';button.className='pe-district-toggle';
            button.setAttribute('aria-label',entry.target.textContent.trim()+' district');
            const panel=document.createElement('div');panel.className='pe-district-info';panel.hidden=true;
            const info=document.createElement('button');info.type='button';info.className='pe-district-info-toggle';
            info.setAttribute('aria-label',entry.target.textContent.trim()+' description');
            info.innerHTML=window.peIconMarkup('info');
            let infoOpen=false;
            const syncInfo=()=>{
                panel.hidden=!infoOpen;info.setAttribute('aria-expanded',String(infoOpen));
                if(infoOpen)entry.render(panel);
            };
            info.addEventListener('click',event=>{event.stopPropagation();infoOpen=!infoOpen;syncInfo();});
            const count=document.createElement('span');count.className='pe-district-count';count.hidden=true;
            heading.append(count,info,button);heading.after(panel);
            const sync=()=>{
                const open=!collapsedDistricts.has(district.id);
                district.dataset.peCollapsed=String(!open);
                setChevron(button,open);info.hidden=!open;
                if(!open)infoOpen=false;
                syncInfo();
            };
            const toggle=()=>{
                if(collapsedDistricts.has(district.id))collapsedDistricts.delete(district.id);
                else collapsedDistricts.add(district.id);
                persistDistricts();sync();
                // Hidden action rows were not refreshed. Restore immediately
                // when expanded; never modify native simulation visibility flags.
                if(district.dataset.peCollapsed==='false'){
                    for(const action of district.querySelectorAll('.pe-card-action')){
                        refreshPanel(action);refreshProgress(action);
                    }
                }
                schedule();
            };
            // setChevron replaces the clicked SVG; stop bubbling before sync
            // so the detached event target cannot toggle the heading a second time.
            button.addEventListener('click',event=>{event.stopPropagation();toggle();});
            heading.addEventListener('click',event=>{if(!button.contains(event.target)&&!info.contains(event.target))toggle();});
            sync();
    }
    // Called at the end of native district creation; early initial loading
    // is covered by the CSS gate and installGroupedDetails fallback.
    window.peInstallDistrict=installDistrict;
    function installGroupedDetails(){
        for(const district of document.querySelectorAll('#city > .pe-district'))installDistrict(district);
        for(const garrison of document.querySelectorAll('#garrison,#c_garrison')){
            for(const group of garrison.querySelectorAll('.header,.tactics,.launch')){
                const entries=group.peMilitaryInfo;if(!entries?.size||group.querySelector('.pe-military-toggle'))continue;
                const first=entries.values().next().value, heading=first.heading;
                if(!heading)continue;
                const key=garrison.id+':'+(group.id||group.className);
                // Keep the native label and the arrow in a shared header.
                const header=document.createElement('div');header.className='pe-military-heading';
                heading.before(header);header.append(heading);
                const button=document.createElement('button');button.type='button';button.className='pe-military-toggle';
                button.setAttribute('aria-label',(heading.textContent.trim()||'Military')+' details');header.append(button);
                const panel=document.createElement('div');panel.className='pe-military-info';panel.hidden=true;
                group.append(panel);
                const sync=()=>{
                    const open=openMilitary.has(key);setChevron(button,open);panel.hidden=!open;
                    first.cleanup(panel);
                    if(open)for(const item of entries.values())if(item.target.getClientRects().length)item.render(panel);
                };
                button.addEventListener('click',()=>{if(openMilitary.has(key))openMilitary.delete(key);else openMilitary.add(key);sync();});
                sync();
            }
        }
    }
    function syncInlineTooltips(){
        installGroupedDetails();
        for(const details of document.querySelectorAll('.pe-native-disclosure')){
            if(!details.peTarget?.isConnected){details.remove();continue;}
            details.hidden=!details.peTarget.getClientRects().length;
        }
        for(const tip of document.querySelectorAll('.b-tooltip')){
            if(tip.closest('#topBar,#resources,.pe-native-info,.pe-inline-native'))continue;
            const vm=tip.__vue__;
            const label=typeof vm?.label==='string'?vm.label:tip.getAttribute('aria-label')||tip.querySelector('.tooltip-content')?.textContent;
            if(!label||!label.trim())continue;
            const host=tip.closest('.market-item,.job,.action,.barracks,.tactics,.launch,.modal_bd')||tip.parentElement;
            if(!host||host===tip||host.matches('body,html'))continue;
            const existing=tip.peTooltip;
            if(existing&&!existing.isConnected)delete tip.peTooltip;
            if(!tip.peTooltip){
                const details=document.createElement('details');details.className='pe-tooltip-disclosure';
                const summary=document.createElement('summary');summary.textContent='Details';
                const value=document.createElement('div');value.className='pe-inline-info';
                details.append(summary,value);host.append(details);tip.peTooltip=details;
            }
            const details=tip.peTooltip;
            details.hidden=!tip.getClientRects().length;
            const value=details.lastElementChild;
            if(value.textContent!==label)value.textContent=label;
        }
        // The native tooltip component may leave its content mounted; CSS
        // suppresses only that floating content, not the underlying controls.
    }
    function refreshVisible() {
        if(window.peTimeClock?.snapshot().catchingUp){refreshTimeUI(document.getElementById('topBar'));return;}
        syncInlineTooltips();
        if(screen==='game')installAdvanced();
        const bar=document.getElementById('topBar');if(bar?.classList.contains('pe-calendar-open'))refreshCalendarInfo(bar);
        else refreshTimeUI(bar);
        const status=document.getElementById('race');
        for(const entry of status?.peInfo?.values()||[]){
            if(!entry.panel.hidden&&entry.target.getClientRects().length){
                const next=document.createElement('div');entry.render(next);
                if(entry.panel.innerHTML!==next.innerHTML)entry.panel.replaceChildren(...next.childNodes);
            }
        }
        if(screen==='queue'){installQueue(rightPane());syncTabs();}
        else if(screen==='game'&&window.peQueues)syncTabs();
        for(const wrapper of document.querySelectorAll('#evolution .evolving')){
            const progress=wrapper.querySelector('progress');
            if(!progress)continue;
            let label=wrapper.querySelector('.pe-evolution-label');
            if(!label){label=document.createElement('span');label.className='pe-evolution-label';wrapper.append(label);}
            const value='Evolving · '+Math.round(progress.value/progress.max*100)+'%';
            if(label.textContent!==value)label.textContent=value;
        }
        syncBuildingFilters();
        document.querySelectorAll('#mainColumn .action.pe-open').forEach(refreshPanel);
        document.querySelectorAll('#mainColumn .action[id]').forEach(refreshProgress);
        document.querySelectorAll('#resources > .resource').forEach(row=>{
            if(row.peResource&&row.getClientRects().length){row.peResource.sync();renderResource(row);}
        });
    }
    // A user action repaints its state immediately; background progress follows
    // the simulation without running additional simulation ticks.
    document.addEventListener('pe-action-complete',()=>{refreshVisible();schedule();});
    let wasCatchingUp=Boolean(window.peTimeClock?.snapshot().catchingUp);
    document.addEventListener('pe-time-change',()=>{
        const catchingUp=Boolean(window.peTimeClock?.snapshot().catchingUp);
        refreshTimeUI(document.getElementById('topBar'));
        if(wasCatchingUp&&!catchingUp){refreshVisible();schedule();}
        wasCatchingUp=catchingUp;
    });
    refreshTimeUI(document.getElementById('topBar'));
    setInterval(refreshVisible,500);
    document.addEventListener('pointerup',e=>{
        if(e.pointerType!=='touch')return;
        for(const node of document.querySelectorAll('#main .hl-ca,#main .hl-cna'))node.classList.remove('hl-ca','hl-cna');
        const el=e.target.closest('a.button,.pe-build,.pe-details,.pe-resource-toggle');
        if(el)requestAnimationFrame(()=>{if(document.activeElement===el)el.blur();});
    });
    document.addEventListener('visibilitychange',()=>{if(!document.hidden){refreshVisible();schedule();}});
    let pending=false;
    function schedule(){
        if(pending||window.peTimeClock?.snapshot().catchingUp) return;
        pending=true;
        requestAnimationFrame(()=>{pending=false;if(!window.peTimeClock?.snapshot().catchingUp)install();});
    }
    new MutationObserver(records=>{
        if(window.peTimeClock?.snapshot().catchingUp)return;
        if(records.some(r=>{
            const el=r.target.nodeType===1?r.target:r.target.parentElement;
            if(!el || el.closest('.pe-action-panel,.pe-affordability,.pe-resource-panel,#pe-sections,#pe-title,#msgQueue')) return false;
            if(r.type==='attributes') return Boolean(el.closest('#mainTabs > .tabs,#mainColumn > .content > .b-tabs > .tabs'));
            return [...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===1);
        })) schedule();
    }).observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['class','style']});
    schedule();
    // Upstream uses a synthetic click on a short-lived Blob URL for save export.
    // Send only that exact class of download to Android's document picker.
    if (window.PhysicsEvolvedAndroid) {
        const click = HTMLAnchorElement.prototype.click;
        HTMLAnchorElement.prototype.click = function() {
            if (this.href.startsWith('blob:') && /^evolve-[0-9-]+[.]txt$/.test(this.download)) {
                const name=this.download;
                fetch(this.href).then(r=>r.text()).then(text=>PhysicsEvolvedAndroid.exportText(name,text))
                    .catch(()=>alert('Save export failed. Use the text export instead.'));
                return;
            }
            return click.call(this);
        };
    }
})();
