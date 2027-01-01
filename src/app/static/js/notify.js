/**
 * 各页面共用：渠道概览、侧栏渠道列表、渠道编辑、企业微信扫码授权。
 * 随 publicScript 全局加载，排在 layout.js 之后。
 */
const esc = $.escapeHtml;
const WECOM_KEY = 'notify.wecom.admin.key';
const WECOM_LOGIN_REQUIRED = 428;
const LEVELS = {
    error: ['错误', 'highlight_off'],
    warning: ['警告', 'warning_amber'],
    success: ['成功', 'check_circle_outline'],
    info: ['信息', 'info'],
};
const HOOKS = { dingding: '钉钉', feishu: '飞书', wechat: '企业微信', json: 'JSON', form: '表单' };

let state = null;
let inflight = null;
let fresh = 0;

/* ---------- 请求 ---------- */
/** 永远 resolve；网络失败时框架已提示，这里给 code -1 */
function request(method, url, data) {
    return new Promise(resolve => $.request[method](url, data || {},
        res => resolve(res && typeof res === 'object' ? res : { code: 0, msg: '服务器响应异常' }),
        () => resolve({ code: -1, msg: '' })));
}
const get = (url, data) => request('get', url, data);
const post = (url, data) => request('postForm', url, data);

function ok(res, fallback) {
    if (res.code === 200) return true;
    if (res.code !== -1) $.toaster.error(esc(res.msg || fallback || '操作失败'));
    return false;
}
const toast = msg => $.toaster.success(esc(msg));
function copy(text, what) {
    const fallback = () => {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.cssText = 'position:fixed;opacity:0';
        document.body.appendChild(ta);
        ta.select();
        let copied = false;
        try { copied = document.execCommand('copy'); } finally { ta.remove(); }
        return copied;
    };
    const done = copied => copied ? toast('已复制' + what) : $.toaster.error('复制失败');
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => done(true), () => done(fallback()));
        return;
    }
    done(fallback());
}
const busy = async (btn, task) => {
    if (btn.loading) return;
    btn.loading = true;
    try { await task(); } finally { btn.loading = false; }
}

/* ---------- 地址 ---------- */
function href(path, params) {
    const qs = new URLSearchParams(Object.entries(params || {}).filter(([, v]) => v !== '' && v != null)).toString();
    return qs ? path + '?' + qs : path;
}
function go(path, params) {
    const url = href(path, params);
    pjaxUtils.loadUri(url);
    sidebarManager.updateActiveState(url);
}
/** 只改查询串，不触发导航 */
function patch(params, push) {
    const url = href(location.pathname, Object.assign($.url.getAllParams(), params));
    $.url.setUri(url, !!push);
    sidebarManager.updateActiveState(url);
}
const link = (path, params) => `data-pjax-item data-href="${esc(href(path, params))}"`;
/** 菜单由服务端按权限过滤，有入口才说明能访问 */
const canRead = () => !!document.querySelector('#navigation-drawer [data-link="/notifications"]');

/* ---------- 渲染片段 ---------- */
const icon = name => `<mdui-icon name="${name}" aria-hidden="true"></mdui-icon>`;
const priorityLevel = p => (Object.prototype.hasOwnProperty.call(LEVELS, p) ? p : 'info');
// 顶层字符串里的 class 会被 NovaMinify 改成 ;class，所以这两段 HTML 放在函数体里
function tag(p, text, ic) {
    return `<span class="tag tag-${p === 'off' ? 'neutral' : p} n-tag">${ic ? icon(ic) : ''}${esc(text)}</span>`;
}
const levelTag = p => tag(priorityLevel(p), LEVELS[priorityLevel(p)][0], LEVELS[priorityLevel(p)][1]);

function logo(c, size, slot) {
    const cls = 'n-logo' + (size ? ' n-logo-' + size : '');
    const attr = slot ? ` slot="${slot}"` : '';
    if (c.logo) return `<img class="${cls}"${attr} src="${esc(c.logo)}" alt="" referrerpolicy="no-referrer">`;
    const mark = ([...c.name.trim()][0] || '#').toUpperCase();
    // 色相算法与 Main::detail 一致
    return `<span class="${cls} no-translate"${attr} style="--h:${(c.id * 137) % 360}" aria-hidden="true">${esc(mark)}</span>`;
}
function empty(ic, title, desc, action) {
    return `<div class="n-empty">${icon(ic)}<b>${esc(title)}</b>${desc ? `<p>${esc(desc)}</p>` : ''}${action || ''}</div>`;
}
const failed = () => empty('cloud_off', '加载失败', '检查网络后重试。', '<mdui-button variant="tonal" data-act="retry">重试</mdui-button>');
function loading() {
    return '<div class="n-loading"><mdui-circular-progress></mdui-circular-progress></div>';
}
const newButton = '<mdui-button icon="add" data-act="newChannel">新建渠道</mdui-button>';

function ago(t) {
    const m = Math.floor((Date.now() / 1000 - t) / 60);
    if (m < 1) return '刚刚';
    if (m < 60) return m + ' 分钟前';
    if (m < 1440) return Math.floor(m / 60) + ' 小时前';
    return Math.floor(m / 1440) + ' 天前';
}

/* ---------- 渠道概览 ---------- */
const channelById = id => state.channels.find(c => c.id === Number(id));

/** 推送状态由现有字段推导，判断条件与 WorkWechatApp::push 一致 */
function pushState(c) {
    if (!c.agent_id) return { p: 'off', step: 0, label: '仅站内' };
    if (!c.has_secret) return { p: 'warning', step: 1, label: '待填 Secret' };
    if (!state.has_user) return { p: 'warning', step: 2, label: '缺少接收人' };
    if (!state.has_corpid) return { p: 'warning', step: 2, label: '缺少企业 ID' };
    return { p: 'success', step: 3, label: '推送中' };
}

function load() {
    if (!inflight) {
        inflight = get('/notifications/channels').then(res => {
            inflight = null;
            if (!ok(res, '渠道加载失败')) return null;
            state = res.data;
            renderNav();
            return state;
        });
    }
    return inflight;
}
/** 数据变了：刷新概览并通知当前页面 */
const changed = async () => {
    if (inflight) await inflight;
    if (await load()) $.emitter.emit('notify:changed');
}

function renderNav() {
    const list = document.querySelector('#navigation-drawer mdui-list');
    list.querySelectorAll('.n-navx').forEach(el => el.remove());

    const push = list.querySelector('[data-link="/wechat"]');
    const todo = state.channels.filter(c => pushState(c).p === 'warning').length;
    if (push && todo) push.insertAdjacentHTML('beforeend', `<span slot="end-icon" class="n-navx n-cnt n-bad" title="${todo} 个渠道待完成配置">${todo}</span>`);

    if (!canRead() || (!state.channels.length && !state.manage)) return;
    const add = state.manage ? '<mdui-button-icon class="n-xs" icon="add" data-act="newChannel" title="新建渠道" aria-label="新建渠道"></mdui-button-icon>' : '';
    const items = state.channels.map(c => {
        const url = '/notifications?app_id=' + c.id;
        const match = '^/notifications\\?([^#]*&)?app_id=' + c.id + '(&|$)';
        const count = c.count ? `<span slot="end-icon" class="n-cnt">${c.count}</span>` : '';
        return `<mdui-list-item rounded class="n-navx n-navch" data-link="${url}" data-pjax="true" data-match="${match}">${logo(c, '', 'icon')}<span class="no-translate">${esc(c.name)}</span>${count}</mdui-list-item>`;
    }).join('');
    const html = `<div class="n-navx n-navh"><span>按渠道查看</span>${add}</div>${items}`;
    const group = list.querySelector(':scope > mdui-collapse');
    if (group) group.insertAdjacentHTML('beforebegin', html);
    else list.insertAdjacentHTML('beforeend', html);
    sidebarManager.updateActiveState(location.pathname + location.search);
}

/* ---------- 弹窗 ---------- */
function dialog(title, body, actions) {
    const dlg = document.createElement('mdui-dialog');
    dlg.className = 'n-ui n-dlg';
    dlg.setAttribute('headline', title);
    dlg.setAttribute('close-on-esc', '');
    dlg.setAttribute('close-on-overlay-click', '');
    dlg.innerHTML = body + '<mdui-button slot="action" variant="text" data-close>取消</mdui-button>' + (actions || '');
    $(dlg.querySelector('[data-close]')).on('click', () => { dlg.open = false; });
    // mdui-button 的 form 属性在弹窗移除时会报错，改为手动提交
    const submit = dlg.querySelector('[data-submit]');
    if (submit) $(submit).on('click', () => dlg.querySelector('form').requestSubmit());
    $(dlg).on('close', e => { if (e.target === dlg) dlg.querySelectorAll('mdui-search-input').forEach(clearError); });
    $(dlg).on('closed', e => { if (e.target === dlg) dlg.remove(); });
    document.body.appendChild(dlg);
    dlg.open = true;
    return dlg;
}
const confirmBox = (title, msg, btn, yes) => $.layer.confirm({ title: esc(title), msg, btnConfirm: btn, yes });
const field = (form, name) => form.querySelector(`[name="${name}"]`);
/** SearchInput 的校验写在内部 input 上，宿主没有 setCustomValidity */
function control(el) {
    return el.matches('mdui-search-input') ? el.querySelector('input, textarea') : el;
}
function clearError(el) {
    const input = control(el);
    if (input && input.setCustomValidity) input.setCustomValidity('');
}
function fieldError(el, msg) {
    const input = control(el);
    input.setCustomValidity(msg);
    if (msg) {
        el.focus();
        input.reportValidity();
    }
}

/* ---------- 渠道操作 ---------- */
function editChannel(c) {
    if (!customElements.get('mdui-search-input')) return $.loader('SearchInput', () => editChannel(c));
    let img = '';
    let touched = !!c;
    const draft = { id: c ? c.id : Math.max(0, ...state.channels.map(x => x.id)) + 1, name: c ? c.name : '' };
    const wecom = c && c.agent_id ? `<div class="n-grid2">
        <mdui-search-input class="n-mono" label="AgentId" value="${esc(c.agent_id)}" readonly></mdui-search-input>
        <mdui-search-input class="n-mono" label="应用 Secret" name="secret" type="password" toggle-password autocomplete="new-password" value="${esc(c.secret)}"></mdui-search-input>
    </div>` : '';
    const dlg = dialog(c ? '编辑渠道' : '新建渠道', `<form id="n-chform" class="n-form" novalidate>
        <div class="n-upl"><span data-logo></span><div>
            <mdui-button class="n-sm" variant="outlined" icon="upload" data-pick>上传图标</mdui-button>
            <input type="file" accept="image/png,image/jpeg,image/gif,image/webp" hidden>
            <span class="n-hint">可选，会同步到企业微信。建议方形，小于 2MB</span></div></div>
        <mdui-search-input label="名称" name="name" value="${esc(draft.name)}" placeholder="例如：家庭 NAS" autofocus></mdui-search-input>
        <mdui-search-input class="n-mono" label="短标识" name="short_name" prefix="${esc(location.host)}/" value="${esc(c ? c.short_name : '')}" placeholder="nas" autocomplete="off"
            helper="${c ? '修改后旧地址立即失效，已接入的客户端都要更新' : '用在发布地址里，只能包含字母、数字、下划线和短横线'}"></mdui-search-input>
        ${wecom}</form>`,
    `<mdui-button slot="action" data-submit>${c ? '保存' : '创建并去接入'}</mdui-button>`);

    const form = dlg.querySelector('form');
    const name = field(form, 'name'), slug = field(form, 'short_name'), secret = field(form, 'secret');
    const file = form.querySelector('input[type=file]');
    const paint = () => { form.querySelector('[data-logo]').innerHTML = logo({ id: draft.id, name: draft.name, logo: img || (c ? c.logo : '') }); };
    paint();
    $.emitter.on(name, 'input', () => {
        clearError(name);
        draft.name = name.value.trim();
        paint();
        if (!touched) {
            slug.value = draft.name.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-|-$/g, '');
            clearError(slug);
        }
    });
    $.emitter.on(slug, 'input', () => { touched = true; clearError(slug); });
    $(form.querySelector('[data-pick]')).on('click', () => file.click());
    $(file).on('change', () => {
        const f = file.files[0];
        if (!f) return;
        if (f.size > 2 * 1024 * 1024) { file.value = ''; $.toaster.error('图标请小于 2MB'); return; }
        const reader = new FileReader();
        reader.onload = () => { img = reader.result; paint(); };
        reader.readAsDataURL(f);
    });

    $(form).on('submit', e => {
        e.preventDefault();
        const data = { name: name.value.trim(), short_name: slug.value.trim() };
        if (!data.name) return fieldError(name, '请填写名称');
        if (!data.short_name) return fieldError(slug, '请填写短标识');
        if (c) data.id = c.id;
        if (img) data.logo = img;
        if (secret) data.secret = secret.value.trim();
        busy(dlg.querySelector('[data-submit]'), async () => {
            const res = await post('/channel/edit', data);
            if (res.field) return fieldError(field(form, res.field), res.msg);
            if (!ok(res, '保存失败')) return;
            dlg.open = false;
            if (c) { toast('已保存'); changed(); return; }
            toast(`渠道「${data.name}」已创建`);
            await changed();
            go('/token', { app_id: res.data.id });
        });
    });
}

/* ---------- 企业微信扫码 ---------- */
function wecomLogin() {
    if (!customElements.get('mdui-search-input')) {
        return new Promise(resolve => $.loader('SearchInput', () => wecomLogin().then(resolve)));
    }
    return new Promise(resolve => {
        const dlg = dialog('扫码登录企业微信', `<div class="n-qrbox">
            <mdui-circular-progress></mdui-circular-progress>
            <img class="n-qr" alt="企业微信登录二维码" hidden>
            <p data-status>正在获取二维码…</p>
            <form id="n-captcha" novalidate hidden><mdui-search-input label="短信验证码" name="captcha" autocomplete="one-time-code"></mdui-search-input></form>
        </div>`, '<mdui-button slot="action" data-submit hidden>提交验证码</mdui-button>');
        const q = s => dlg.querySelector(s);
        const img = q('img'), spin = q('mdui-circular-progress'), form = q('form'), submit = q('[data-submit]');
        let key = '', tlKey = '', done = false;
        const status = (text, mode) => {
            q('[data-status]').textContent = text;
            spin.hidden = mode !== 'wait';
            img.hidden = mode !== 'qr';
            form.hidden = submit.hidden = mode !== 'captcha';
        };
        const finish = () => {
            sessionStorage.setItem(WECOM_KEY, key);
            done = true;
            dlg.open = false;
            resolve(key);
        };
        $(dlg).on('close', e => {
            if (e.target !== dlg || done) return;
            done = true;
            if (key) post('/wechat/qr/end', { key });
            resolve('');
        });

        async function poll(prev) {
            while (!done) {
                const res = await post('/wechat/qr/poll', { key, status: prev });
                if (done) return;
                if (res.code !== 200) return status(res.msg || '登录失败，请关闭后重试');
                prev = res.data.status;
                if (prev === 'LOGGED_IN') return finish();
                if (prev === 'NEED_CAPTCHA') {
                    tlKey = res.data.tl_key || '';
                    const mobile = res.data.mobile ? `（${res.data.mobile}）` : '';
                    return status(`企业微信检测到异地登录，验证码已发到管理员手机${mobile}`, 'captcha');
                }
                if (prev === 'QRCODE_SCAN_ING') status('已扫码，请在手机上确认登录', 'qr');
                else if (prev !== 'QRCODE_SCAN_NEVER') return status('二维码已失效，请关闭后重试');
            }
        }
        $(form).on('submit', e => {
            e.preventDefault();
            const input = field(form, 'captcha');
            const captcha = input.value.trim();
            if (!captcha) return fieldError(input, '请输入验证码');
            busy(submit, async () => {
                const res = await post('/wechat/qr/captcha', { key, tl_key: tlKey, captcha });
                if (done) return;
                if (res.code === 200) finish();
                else fieldError(input, res.msg || '验证码校验失败');
            });
        });
        $.emitter.on(field(form, 'captcha'), 'input', () => clearError(field(form, 'captcha')));

        post('/wechat/qr/begin').then(res => {
            if (res.code !== 200) return status(res.msg || '获取二维码失败，请关闭后重试');
            if (done) return post('/wechat/qr/end', { key: res.data.key });
            key = res.data.key;
            img.src = res.data.qr;
            status('用企业微信管理员账号扫码并确认', 'qr');
            poll('QRCODE_SCAN_NEVER');
        });
    });
}

const blocking = async (text, task) => {
    $('body').showLoading(text);
    try { return await task; } finally { $('body').closeLoading(); }
}

/** 带管理后台会话调用接口；会话失效时重新扫码再试一次。用户取消返回 null */
const withWecom = async (url, id, text) => {
    let key = sessionStorage.getItem(WECOM_KEY) || await wecomLogin();
    for (let i = 0; key; i++) {
        const res = await blocking(text, post(url, { id, key }));
        if (res.code !== WECOM_LOGIN_REQUIRED) return res;
        sessionStorage.removeItem(WECOM_KEY);
        if (i) return res;
        key = await wecomLogin();
    }
    return null;
}

const syncChannel = async (c) => {
    const res = await withWecom('/wechat/sync', c.id, '正在同步企业微信应用…');
    if (!res) return;
    await changed();
    if (!ok(res, '同步失败')) return;
    toast(res.msg);
    go('/wechat', { app_id: c.id });
}

function delChannel(c) {
    const impact = (c.count ? `该渠道的 <b>${c.count}</b> 条通知会一并删除。` : '')
        + (c.agent_id ? `企业微信里对应的应用（AgentId ${esc(c.agent_id)}）也会被删除。` : '')
        + `发往 <span class="n-mono">/${esc(c.short_name)}</span> 的请求将返回 404。此操作不可恢复。`;
    confirmBox(`删除渠道「${c.name}」？`, impact, '删除', async () => {
        const res = c.agent_id
            ? await withWecom('/channel/del', c.id, '正在删除企业微信应用…')
            : await blocking('正在删除…', post('/channel/del', { id: c.id }));
        if (!res || !ok(res, '删除失败')) return;
        toast('渠道已删除');
        changed();
    });
}

const hookUrl = (c, type, token) => `${location.origin}/${encodeURIComponent(c.short_name)}?${new URLSearchParams({ type, authorization: token })}`;

function dropdown(label, items) {
    return `<mdui-dropdown placement="bottom-end"><mdui-button-icon slot="trigger" class="n-ib" icon="more_horiz" title="${esc(label)}" aria-label="${esc(label)}"></mdui-button-icon><mdui-menu>${items}</mdui-menu></mdui-dropdown>`;
}
const item = (act, c, ic, text, extra) => `<mdui-menu-item icon="${ic}" data-act="${act}" data-id="${c.id}"${extra || ''}>${text}</mdui-menu-item>`;
function channelMenu(c) {
    return dropdown(c.name + ' 的更多操作',
        item('editChannel', c, 'edit', '编辑')
        + item('testChannel', c, 'send', '发送测试')
        + item('syncChannel', c, 'sync', c.agent_id ? '重新同步企业微信' : '开启企业微信推送')
        + item('copyHook', c, 'content_copy', '复制 Webhook 地址')
        + '<mdui-divider></mdui-divider>'
        + item('delChannel', c, 'delete', '删除渠道', ' class="n-danger"'));
}

const shared = {
    newChannel: async () => {
        if (mdui.breakpoint().down('md')) navigationDrawerEl.open = false;
        const ready = state || await blocking('正在加载渠道…', load());
        if (ready) editChannel();
    },
    editChannel: el => editChannel(channelById(el.dataset.id)),
    delChannel: el => delChannel(channelById(el.dataset.id)),
    syncChannel: el => syncChannel(channelById(el.dataset.id)),
    testChannel: el => go('/token', { app_id: el.dataset.id }),
    copyHook: async el => {
        const c = channelById(el.dataset.id);
        if (!c) return;
        // 先取令牌，点选时同步写剪贴板，Safari 才放行
        const res = await blocking('正在获取令牌…', get('/token/get'));
        if (!ok(res, '无法获取令牌')) return;
        const dlg = dialog('复制 Webhook 地址', '<mdui-list>' + Object.entries(HOOKS).map(([k, t]) =>
            `<mdui-list-item rounded icon="link" end-icon="content_copy" data-v="${k}">${t}</mdui-list-item>`).join('') + '</mdui-list>');
        $(dlg.querySelector('mdui-list')).on('click', e => {
            const k = e.target.closest('[data-v]')?.dataset.v;
            if (!k) return;
            copy(hookUrl(c, k, res.data), HOOKS[k] + '地址');
            dlg.open = false;
        });
    },
};
$(document).on('click', e => {
    const el = e.target.closest('[data-act]');
    if (el && shared[el.dataset.act]) shared[el.dataset.act](el);
});

/**
 * 页面生命周期：委托 [data-act] 点击，订阅事件，离开时统一清理。
 * on 是 { 事件名: 处理函数 }。返回的 signal 在离开页面时 abort。
 */
function mount(actions, on, cleanup) {
    const root = document.getElementById('container');
    const ac = new AbortController();
    $(root).on('click', e => {
        const el = e.target.closest('[data-act]');
        if (el && !el.disabled && actions[el.dataset.act]) actions[el.dataset.act](el);
    });
    Object.entries(on).forEach(([name, fn]) => $.emitter.on(name, fn));
    window.pageOnUnLoad = () => {
        ac.abort();
        Object.entries(on).forEach(([name, fn]) => $.emitter.off(name, fn));
        document.querySelectorAll('mdui-dialog.n-dlg').forEach(d => { d.open = false; });
        $.layer.closeAll();
        if (cleanup) cleanup();
    };
    return { root, signal: ac.signal, $: s => root.querySelector(s) };
}

// 只有登录管理权限的用户没有业务入口，不必请求
if (canRead() || document.querySelector('#navigation-drawer [data-link="/channel"]')) load();
