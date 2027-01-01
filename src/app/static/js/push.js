window.pageLoadFiles = ['SearchInput', 'Layer', 'URLUtils'];

window.pageOnLoad = function () {
    const esc = $.escapeHtml;
    const ADV = ['corpid', 'token', 'aes_key'];
    const hook = location.origin + '/hook';

    let cfg = null, prevUsers = '', saving = Promise.resolve();

    const { root, signal, $: q } = mount({
        retry: () => start(),
        copyCallback: () => copy(hook, '回调地址'),
    }, {
        'pjax:prevented': () => focusRow(),
        'notify:changed': () => refresh(),
    });

    // 写在模板里的 mdui-switch 会在首屏 seed 被摘除时报错，挂载后再创建
    const all = document.createElement('mdui-switch');
    all.setAttribute('aria-label', '推送给全员');
    q('.n-switch').prepend(all);
    const chips = q('#n-chips'), input = q('#n-newuser'), adv = q('#n-adv'), list = q('#n-plist');
    q('#n-hook').textContent = hook;

    async function start() {
        q('#n-status').innerHTML = loading();
        const [state, res] = await Promise.all([load(), get('/wechat/config')]);
        if (signal.aborted) return;
        if (!state || !ok(res, '配置加载失败')) { q('#n-status').innerHTML = failed(); return; }
        cfg = res.data;
        q('#n-status').innerHTML = '';
        q('#n-main').hidden = false;
        q('#n-advbox').open = !cfg.corpid;
        fillAdv();
        drawUsers();
        drawList();
        focusRow();
    }

    /** 同步会回写企业 ID 和回调密钥，重新取一次 */
    async function refresh() {
        if (!cfg) return;
        drawList();
        const res = await get('/wechat/config');
        if (signal.aborted || !ok(res, '配置加载失败')) return;
        const moved = ADV.some(k => res.data[k] !== cfg[k]);
        cfg = res.data;
        if (moved) fillAdv();
        drawUsers();
    }

    /* ---------- 接收人 ---------- */
    const users = () => (cfg.to_user === '@all' ? [] : cfg.to_user.split('|').filter(Boolean));

    function drawUsers() {
        const everyone = cfg.to_user === '@all', now = users();
        all.checked = everyone;
        q('#n-allnote').hidden = !everyone;
        q('#n-users').hidden = everyone;
        q('#n-uhint').hidden = !now.length;
        q('#n-uerr').hidden = !!now.length;
        chips.querySelectorAll('mdui-chip').forEach(el => el.remove());
        input.insertAdjacentHTML('beforebegin', now.map(u => `<mdui-chip class="no-translate" deletable data-v="${esc(u)}">${esc(u)}</mdui-chip>`).join(''));
    }

    /** 先改界面再排队保存，连续添加不会互相覆盖 */
    function setUsers(value) {
        if (value === cfg.to_user) return;
        if (cfg.to_user !== '@all') prevUsers = cfg.to_user;
        cfg.to_user = value;
        drawUsers();
        saving = saving.then(async () => {
            const res = await post('/wechat/config', { to_user: value });
            if (!ok(res, '保存失败')) return refresh();
            toast('接收人已更新');
            if (await load() && !signal.aborted) drawList();
        });
    }

    function addUsers() {
        const add = input.value.split(/[|,，\s]+/).filter(Boolean);
        input.value = '';
        if (add.includes('@all')) setUsers('@all');
        else if (add.length) setUsers([...new Set(users().concat(add))].join('|'));
    }

    $(all).on('change', () => setUsers(all.checked ? '@all' : prevUsers));
    $(chips).on('click', e => { if (e.target === chips) input.focus(); });
    $(chips).on('delete', e => setUsers(users().filter(u => u !== e.target.dataset.v).join('|')));
    $(input).on('blur', addUsers);
    $(input).on('keydown', e => {
        if (e.isComposing) return;
        if (e.key === 'Enter' || e.key === ',' || e.key === '|') { e.preventDefault(); addUsers(); }
        if (e.key === 'Backspace' && !input.value && users().length) setUsers(users().slice(0, -1).join('|'));
    });

    /* ---------- 渠道 ---------- */
    function row(c) {
        const s = pushState(c);
        const act = s.step === 0
            ? `<mdui-button class="n-sm" variant="tonal" data-act="syncChannel" data-id="${c.id}">开启推送</mdui-button>`
            : tag(s.p, s.label) + dropdown(c.name + ' 的推送操作',
                item('testChannel', c, 'send', '发送测试') + item('syncChannel', c, 'sync', '重新同步') + item('editChannel', c, 'key', '修改 Secret'));
        const sub = c.agent_id ? 'AgentId ' + c.agent_id : '/' + c.short_name;
        const secret = s.step === 1
            ? `<div class="n-secret"><span class="n-small">企业微信已把 Secret 发到你的客户端，复制后粘贴到这里。</span>
                <form data-id="${c.id}" novalidate><mdui-search-input class="n-mono" hide-label label="${esc(c.name)} 的 Secret" type="password" toggle-password name="secret" placeholder="应用 Secret" autocomplete="new-password"></mdui-search-input>
                <mdui-button type="submit">保存</mdui-button></form></div>` : '';
        return `<div class="n-prow" id="n-p${c.id}"><div class="n-row">${logo(c, 'md')}
            <div class="n-grow no-translate"><b class="n-ell">${esc(c.name)}</b><div class="n-mono n-mute n-ell">${esc(sub)}</div></div>
            <div class="n-row">${act}</div></div>${secret}</div>`;
    }

    function drawList() {
        const states = state.channels.map(pushState);
        const on = states.filter(s => s.step === 3).length, todo = states.filter(s => s.p === 'warning').length;
        q('#n-psum').textContent = `${on} 个推送中` + (todo ? ` · ${todo} 个待完成` : '');
        list.innerHTML = state.channels.map(row).join('') || '<p class="n-mute">还没有渠道。<button type="button" class="n-link" data-act="newChannel">新建一个</button></p>';
    }

    function focusRow() {
        const id = Number($.url.getParam('app_id'));
        const el = id && root.querySelector('#n-p' + id);
        if (!el) return;
        el.classList.add('n-flash');
        el.scrollIntoView({ block: 'center' });
        const secret = el.querySelector('mdui-search-input');
        if (secret) secret.focus({ preventScroll: true });
    }

    $.emitter.on(list, 'input', e => clearError(e.target.closest('mdui-search-input') || e.target));
    $(list).on('submit', e => {
        e.preventDefault();
        const form = e.target, el = field(form, 'secret'), secret = el.value.trim();
        if (!secret) return fieldError(el, '请填写 Secret');
        busy(form.querySelector('[type=submit]'), async () => {
            if (!ok(await post('/channel/edit', { id: form.dataset.id, secret }), '保存失败')) return;
            toast('Secret 已保存');
            await changed();
        });
    });

    /* ---------- 高级配置 ---------- */
    function fillAdv() {
        ADV.forEach(k => { field(adv, k).value = cfg[k]; });
    }
    $.emitter.on(adv, 'input', e => clearError(e.target.closest('mdui-search-input') || e.target));
    $(adv).on('submit', e => {
        e.preventDefault();
        const data = Object.fromEntries(ADV.map(k => [k, field(adv, k).value.trim()]));
        const blank = ['corpid', 'token'].find(k => !data[k]);
        if (blank) return fieldError(field(adv, blank), '此项不能为空');
        if (data.aes_key.length !== 43) return fieldError(field(adv, 'aes_key'), `EncodingAESKey 应为 43 位，当前 ${data.aes_key.length} 位`);
        busy(adv.querySelector('[type=submit]'), async () => {
            if (!ok(await post('/wechat/config', data), '保存失败')) return;
            Object.assign(cfg, data);
            toast('已保存');
            changed();
        });
    });

    start();
    return false;
};
