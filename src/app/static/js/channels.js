window.pageLoadFiles = ['Layer', 'URLUtils'];

window.pageOnLoad = function () {
    const esc = $.escapeHtml;

    const { signal, $: q } = mount({
        retry: () => start(),
    }, {
        'pjax:prevented': () => render(),
        'notify:changed': () => render(),
    });
    const list = q('#n-clist');

    async function start() {
        list.innerHTML = loading();
        const state = await load();
        if (signal.aborted) return;
        if (state) render();
        else list.innerHTML = failed();
    }

    function render() {
        if ($.url.getParam('keyword')) patch({ keyword: '' });
        draw();
    }

    function row(c) {
        const s = pushState(c);
        const max = Math.max(1, ...c.days);
        const bars = c.days.map(v => `<i class="${v ? 'n-on' : ''}" style="height:${v / max * 100}%"></i>`).join('');
        const name = logo(c, 'lg') + `<span class="n-grow no-translate"><b class="n-ell">${esc(c.name)}</b><span class="n-mono n-mute n-ell">/${esc(c.short_name)}</span></span>`;
        const head = canRead()
            ? `<button type="button" class="n-cname" ${link('/notifications', { app_id: c.id })} title="查看通知">${name}</button>`
            : `<div class="n-cname">${name}</div>`;
        return `<div class="n-crow">${head}
            <div class="n-row n-csp"><span class="n-spark" aria-hidden="true">${bars}</span><span class="n-num n-mute">${c.count}</span></div>
            <span class="n-clast n-mute">${c.last ? ago(c.last) : '—'}</span>
            <span class="n-cst"><button type="button" class="n-st" data-p="${s.p}" ${link('/wechat', { app_id: c.id })}><i class="n-dot"></i>${s.label}</button></span>
            <div class="n-cact"><mdui-button class="n-sm" variant="tonal" icon="code" ${link('/token', { app_id: c.id })}>接入</mdui-button>${channelMenu(c)}</div></div>`;
    }

    function draw() {
        if (!state) return;
        const all = state.channels;
        q('#n-ccount').textContent = all.length;
        if (!all.length) {
            list.innerHTML = empty('tag', '还没有渠道', '每个来源一个渠道，比如运维、CI、AI 助手。', newButton);
        } else {
            list.innerHTML = '<div class="n-clist"><div class="n-crow n-th"><span>名称</span><span>近 7 天</span><span class="n-clast">最近通知</span><span>企业微信</span><span></span></div>'
                + all.map(row).join('') + '</div>';
        }
    }

    start();
    return false;
};
