/* SPDX-License-Identifier: MPL-2.0 */
(() => {
    'use strict';
    const root = document.documentElement;
    root.classList.add('pe');
    let view = 'game', collapsed = false;
    function select(next) {
        view = next;
        root.dataset.view = next;
        document.querySelectorAll('#pe-nav button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === next)));
        window.scrollTo(0,0);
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
        const resources = document.querySelector('#resources');
        if (!resources || !document.querySelector('#mainColumn')) return;
        if (!document.getElementById('pe-stock-header')) {
            const header = document.createElement('div');
            header.id = 'pe-stock-header';
            const label = document.createElement('strong'); label.textContent = 'Stockpile';
            const button = document.createElement('button'); button.type = 'button';
            button.setAttribute('aria-controls','resources');
            function update() {
                root.dataset.stockCollapsed = String(collapsed);
                button.setAttribute('aria-expanded',String(!collapsed));
                button.textContent = collapsed ? 'Show ▾' : 'Hide ▴';
            }
            button.addEventListener('click',()=> { collapsed = !collapsed; update(); });
            header.append(label,button); resources.before(header); update();
        }
        if (!document.getElementById('pe-resource-columns')) {
            const columns = document.createElement('div');
            columns.id = 'pe-resource-columns';
            columns.setAttribute('aria-hidden','true');
            for (const text of ['Resource','Stored / capacity','','Rate / craft']) {
                const span = document.createElement('span');
                span.textContent = text; columns.append(span);
            }
            resources.before(columns);
        }
        if (!document.getElementById('pe-nav')) {
            const nav = document.createElement('nav'); nav.id='pe-nav'; nav.setAttribute('aria-label','Mobile navigation');
            for (const [key,label] of [['game','Game'],['stock','Stockpile'],['log','Log / Queue']]) {
                const b=document.createElement('button'); b.type='button'; b.dataset.view=key; b.textContent=label;
                b.setAttribute('aria-pressed',String(key===view)); b.addEventListener('click',()=>select(key)); nav.append(b);
            }
            document.body.append(nav); root.dataset.view=view;
        }
    }
    new MutationObserver(install).observe(document.documentElement,{childList:true,subtree:true});
    install();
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
