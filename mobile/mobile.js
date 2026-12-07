/* SPDX-License-Identifier: MPL-2.0 */
(() => {
    'use strict';
    const root = document.documentElement;
    root.classList.add('pe');
    let physics = false, expanded = true, wide = false;
    let lastNative = null;
    const setWide = next => {
        wide = next;
        root.dataset.wide = String(next);
        const b = document.querySelector('#pe-wide');
        if (b) { b.textContent = next ? 'Panels' : 'Full width'; b.setAttribute('aria-pressed',String(next)); }
    };
    function nativeTabs() {
        const nav = document.querySelector('#mainColumn > .content > .b-tabs > .tabs') ||
                    document.querySelector('#mainTabs > .tabs');
        return nav ? [...nav.querySelectorAll('ul > li')].map((li,index)=>({
            li, index, anchor: li.querySelector('a'), visible: getComputedStyle(li).display !== 'none'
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
    function selectNative(t, useWide=false) {
        setPhysics(false);
        t.anchor.click();
        if (useWide) setWide(true);
        const right = document.getElementById('mainColumn');
        if (right) right.scrollTop = 0;
        schedule();
    }
    function syncTabs() {
        const tabs = nativeTabs();
        const active = tabs.find(t=>t.li.classList.contains('is-active'));
        // An upstream unlock, keyboard shortcut or tab change still controls progression.
        if (active && lastNative !== null && active.index !== lastNative && physics) setPhysics(false);
        if (active) lastNative = active.index;
        const list = document.getElementById('pe-section-list');
        const toggle = document.getElementById('pe-section-toggle');
        if (!list || !toggle) return;
        const shown = tabs.filter(t=>t.visible);
        const hasResearch = Boolean(document.querySelector('#pe-physics [data-investigation]:not([hidden])'));
        if (!hasResearch && physics) setPhysics(false);
        const items = shown.map(t=>({key:'native-'+t.index,label:label(t),active:!physics&&t===active,run:()=>selectNative(t)}));
        if (hasResearch) items.push({key:'physics',label:'Research',active:physics,run:()=>{setPhysics(true);schedule();}});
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
        const title=(physics?'Research':active?label(active):'Sections')+(expanded?' ▾':' ▸');
        if (toggle.textContent!==title) toggle.textContent=title;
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
    function install() {
        installAbout();
        const main = document.querySelector('#main');
        const right = document.querySelector('#mainColumn');
        const left = document.querySelector('.leftColumn');
        if (!main || !right || !left || !nativeTabs().length) return;
        if (!document.getElementById('pe-title')) {
            const bar = document.createElement('header'); bar.id='pe-title';
            const title = document.createElement('strong'); title.textContent='Physics Evolved';
            const full = document.createElement('button'); full.id='pe-wide'; full.type='button';
            full.textContent='Full width'; full.setAttribute('aria-pressed','false');
            full.addEventListener('click',()=>setWide(!wide));
            const menu = document.createElement('button'); menu.type='button'; menu.id='pe-menu'; menu.textContent='Menu';
            menu.addEventListener('click',()=>{
                const t=nativeTabs().find(t=>t.anchor.textContent.trim()==='Settings') || nativeTabs().find(t=>t.index===7);
                if(t) selectNative(t,true);
            });
            bar.append(title,full,menu);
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
            nav.append(toggle,list); left.prepend(nav);
        }
        if (!document.getElementById('pe-physics')) {
            const pane=document.createElement('section'); pane.id='pe-physics'; pane.setAttribute('aria-label','Physics research'); pane.hidden=!physics;
            right.append(pane);
        }
        const queue=document.querySelector('#sideQueue');
        if(queue && queue.parentNode!==main) main.append(queue);
        if(queue) for(const id of ['buildQueue','msgQueue']) {
            const node=document.getElementById(id);
            if(node && node.parentNode!==queue) queue.append(node);
        }
        syncTabs();
        installResources();
        for(const action of right.querySelectorAll('.action[id]')) {
            if(!action.peAction || action.querySelector(':scope > .pe-details')) continue;
            const anchor=action.querySelector(':scope > a.button, :scope > span.oldTech');
            if(!anchor) continue;
            const b=document.createElement('button'); b.type='button'; b.className='pe-details';
            b.setAttribute('aria-label','Action details'); b.setAttribute('aria-expanded','false'); b.textContent='›';
            const panel=document.createElement('div'); panel.className='pe-action-panel'; panel.hidden=true;
            const content=document.createElement('div'); content.className='pe-action-content';
            panel.append(content);
            if(!action.peAction.old) {
                const build=document.createElement('button'); build.type='button'; build.className='button is-dark pe-build';
                build.textContent=action.peAction.label;
                build.addEventListener('click',()=>{action.peAction.run();});
                panel.append(build);
                anchor.addEventListener('click',e=>{
                    e.preventDefault(); e.stopImmediatePropagation();
                    if(panel.hidden) action.peAction.run();
                    else closePanel(action);
                },true);
            }
            b.addEventListener('click',()=> {
                if(!panel.hidden){closePanel(action);return;}
                panel.hidden=false; b.textContent='⌄'; b.setAttribute('aria-expanded','true');
                action.classList.add('pe-open');
                refreshPanel(action);
            });
            const progress=document.createElement('div'); progress.className='pe-affordability'; progress.hidden=true; progress.setAttribute('aria-hidden','true');
            const fill=document.createElement('span'); progress.append(fill);
            action.append(b,panel,progress);
            refreshProgress(action);
        }
    }
    function closePanel(action) {
        const panel=action.querySelector(':scope > .pe-action-panel');
        const b=action.querySelector(':scope > .pe-details');
        if(!panel||!b) return;
        panel.hidden=true; b.textContent='›'; b.setAttribute('aria-expanded','false');
        action.classList.remove('pe-open');
    }
    function refreshPanel(action) {
        if(!action.isConnected||!action.peAction) return;
        const panel=action.querySelector(':scope > .pe-action-panel');
        if(panel && !panel.hidden && action.getClientRects().length) {
            action.peAction.render(panel.querySelector('.pe-action-content'));
        }
    }
    function refreshProgress(action) {
        const meter=action.querySelector(':scope > .pe-affordability');
        if(!meter || !action.peAction || !action.getClientRects().length) return;
        const ratio=action.peAction.progress();
        meter.hidden=ratio===null || ratio>=1;
        if(!meter.hidden) {
            const width=(Math.round(ratio*1000)/10)+'%';
            if(meter.firstElementChild.style.width!==width) meter.firstElementChild.style.width=width;
        }
    }
    function timeLabel(seconds) {
        const s=Math.ceil(seconds);
        if(s<60) return s+'s';
        if(s<3600) return Math.floor(s/60)+'m '+s%60+'s';
        return Math.floor(s/3600)+'h '+Math.floor(s%3600/60)+'m';
    }
    function renderResource(row) {
        const panel=row.querySelector(':scope > .pe-resource-panel');
        if(!panel || panel.hidden || !row.getClientRects().length) return;
        const data=row.peResource.snapshot();
        if(!data) return;
        const sig=JSON.stringify(data);
        if(panel.dataset.signature===sig) return;
        panel.dataset.signature=sig;
        const line=(name,value)=>{
            const item=document.createElement('div'); item.className='pe-resource-line';
            const a=document.createElement('span'), b=document.createElement('span');
            a.textContent=name; b.textContent=value; item.append(a,b); return item;
        };
        const items=[line('Stored',data.amount)];
        if(data.capacity!==null) items.push(line('Capacity',data.capacity));
        items.push(line('Net rate',data.rate+'/s'));
        if(data.seconds!==null && Number.isFinite(data.seconds)) items.push(line(data.direction,timeLabel(data.seconds)));
        for(const type of ['Storage','Production']) {
            const entries=data.sources.filter(x=>x.type===type);
            if(!entries.length) continue;
            const heading=document.createElement('strong'); heading.textContent=type; items.push(heading);
            items.push(...entries.map(x=>line(x.label,x.value)));
        }
        panel.replaceChildren(...items);
    }
    function installResources() {
        for(const row of document.querySelectorAll('#resources > .resource')) {
            if(!row.peResource || row.querySelector(':scope > .pe-resource-toggle')) continue;
            const b=document.createElement('button'); b.type='button'; b.className='pe-resource-toggle';
            b.textContent='›'; b.setAttribute('aria-label','Resource details'); b.setAttribute('aria-expanded','false');
            const panel=document.createElement('div'); panel.className='pe-resource-panel'; panel.hidden=true;
            b.addEventListener('click',()=>{
                panel.hidden=!panel.hidden; b.textContent=panel.hidden?'›':'⌄';
                b.setAttribute('aria-expanded',String(!panel.hidden)); renderResource(row);
            });
            row.append(b,panel);
        }
    }
    function refreshVisible() {
        document.querySelectorAll('#mainColumn .action.pe-open').forEach(refreshPanel);
        document.querySelectorAll('#mainColumn .action[id]').forEach(refreshProgress);
        document.querySelectorAll('#resources > .resource').forEach(renderResource);
    }
    // A user action repaints its state immediately; background progress follows
    // the simulation without running additional simulation ticks.
    document.addEventListener('pe-action-complete',()=>{refreshVisible();schedule();});
    setInterval(refreshVisible,500);
    let pending=false;
    function schedule(){
        if(pending) return;
        pending=true;
        requestAnimationFrame(()=>{pending=false;install();});
    }
    new MutationObserver(records=>{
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
