window.pageLoadFiles = ['Layer', 'URLUtils'];

window.pageOnLoad = function () {
    const esc = $.escapeHtml;
    const SIZE = 50;
    const WEEK = '日一二三四五六';
    const FILTERS = ['app_id', 'priority', 'day'];

    let notes = [], groups = [], total = 0, page = 0, stats = null, seq = 0, loadingMore = false;
    let wxView = false;

    const query = () => $.url.getAllParams();
    const wide = () => innerWidth >= 1080;
    const dayOf = n => n.time.slice(0, 10);
    const hm = n => n.time.slice(11, 16);
    const chanOf = n => channelById(n.app_id) || { id: n.app_id, name: n.channel || '未知频道' };

    const observer = new IntersectionObserver(entries => { if (entries[0].isIntersecting) more(); });

    const { root, signal, $: q } = mount({
        retry: () => start(),
        refresh: el => busy(el, async () => {
            await Promise.all([load(), fetchPage(1)]);
            if (!signal.aborted) renderHead();
        }),
        more: () => more(),
        day: el => refilter({ day: query().day === el.dataset.v ? '' : el.dataset.v }),
        pri: el => refilter({ priority: el.dataset.v }),
        only: el => go('/notifications', { app_id: el.dataset.v }),
        clear: () => refilter({ priority: '', day: '' }),
        open: el => select(el.dataset.v),
        back: () => {
            if (history.state && history.state.nPushed) return history.back();
            patch({ id: '' });
            root.classList.remove('n-open');
        },
        step: el => step(Number(el.dataset.v)),
        view: el => { wxView = !!el.dataset.v; renderDetail(current()); },
        copyLink: () => copy(location.origin + current()[0].detailHref, '短链'),
        copyBody: () => { const n = current()[0]; copy((n.titleText + '\n\n' + n.message).trim(), '内容'); },
    }, {
        'pjax:prevented': () => reload(),
        'notify:changed': () => reload(),
    }, () => observer.disconnect());

    const list = q('#n-list'), detail = q('#n-detail');

    // 正文里的链接在新窗口打开，避免把后台整个带走
    $(detail).on('click', e => {
        const a = e.target.closest('.n-md a, h2 a');
        if (a) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
    });

    /* ---------- 数据 ---------- */
    async function start() {
        list.innerHTML = loading();
        if (!await load()) { if (!signal.aborted) list.innerHTML = failed(); return; }
        if (signal.aborted) return;
        await reload();
        if (history.state && history.state.scrollPos) scrollTo(0, history.state.scrollPos[1]);
    }

    function reload() {
        const f = query();
        if (f.app_id && !channelById(f.app_id)) patch({ app_id: '' });
        if (f.priority && !LEVELS[f.priority]) patch({ priority: '' });
        if (f.keyword) patch({ keyword: '' });
        renderHead();
        return fetchPage(1);
    }

    function refilter(params) {
        patch(Object.assign({ id: '' }, params));
        fetchPage(1);
    }

    async function more() {
        if (loadingMore || notes.length >= total) return;
        loadingMore = true;
        await fetchPage(page + 1);
        loadingMore = false;
    }

    async function fetchPage(p) {
        const my = ++seq;
        const f = query();
        const params = { page: p, pageSize: SIZE };
        FILTERS.forEach(k => { if (f[k]) params[k] = f[k]; });
        if (p === 1 && !list.querySelector('.n-loading')) $(list).showLoading('正在加载通知');
        else if (p > 1) {
            const btn = list.querySelector('[data-act=more]');
            if (btn) { btn.disabled = true; btn.textContent = '正在加载…'; }
        }
        const res = await get('/notifications/list', params);
        if (my !== seq || signal.aborted) return;
        if (!ok(res, '通知加载失败')) {
            $(list).closeLoading();
            if (p === 1) { notes = []; groups = []; list.innerHTML = failed(); detail.innerHTML = ''; root.classList.remove('n-open'); }
            else {
                const btn = list.querySelector('[data-act=more]');
                if (btn) { btn.disabled = false; btn.textContent = `加载更多（还有 ${total - notes.length} 条）`; }
            }
            return;
        }
        page = p;
        total = res.count;
        stats = res.stats;
        const seen = new Set(p === 1 ? [] : notes.map(n => n.id));
        notes = (p === 1 ? [] : notes).concat(res.data.filter(n => !seen.has(n.id)));
        if (!res.data.length) total = notes.length;

        // 指定的通知还在后面的页里，继续取
        const want = Number(f.id);
        if (want && notes.length < total && notes[notes.length - 1].id > want && !notes.some(n => n.id === want)) return fetchPage(p + 1);

        $(list).closeLoading();
        const top = list.scrollTop;
        render(p > 1 && !want);
        if (p > 1) list.scrollTop = top;
        else {
            list.scrollTop = 0;
            const cur = list.querySelector('[aria-current=true]');
            if (want && cur && wide()) cur.scrollIntoView({ block: 'nearest' });
        }
    }

    /** 同一天内连续的相同通知折叠成一组 */
    function group() {
        const out = [];
        notes.forEach(n => {
            const g = out[out.length - 1], h = g && g[0];
            if (h && h.app_id === n.app_id && h.priority === n.priority && h.titleText === n.titleText && h.message === n.message && dayOf(h) === dayOf(n)) g.push(n);
            else out.push([n]);
        });
        return out;
    }
    const find = id => groups.find(g => g.some(n => n.id === Number(id)));
    const current = () => find(query().id) || groups[0];

    /* ---------- 渲染 ---------- */
    function renderHead() {
        const c = channelById(query().app_id);
        const manage = state.manage;
        const title = c ? logo(c) + `<span class="n-ell">${esc(c.name)}</span>` : '收件箱';
        let acts = '<mdui-button-icon class="n-ib" icon="refresh" data-act="refresh" title="刷新" aria-label="刷新"></mdui-button-icon>';
        if (manage && c) acts += `<mdui-button-icon class="n-ib" icon="code" ${link('/token', { app_id: c.id })} title="接入此渠道" aria-label="接入此渠道"></mdui-button-icon>` + channelMenu(c);
        if (manage) acts += `<mdui-button class="n-sm" icon="send" ${link('/token', { app_id: c && c.id })}>发一条</mdui-button>`;
        q('#n-ihead').innerHTML = `<h1 class="page-title n-grow">${title}</h1>${acts}`;

        const chips = q('#n-chchips');
        chips.innerHTML = state.channels.length
            ? `<button type="button" data-act="only" data-v="" aria-pressed="${!c}">全部</button>`
                + state.channels.map(x => `<button type="button" data-act="only" data-v="${x.id}" aria-pressed="${x === c}">${logo(x, 'xs')}${esc(x.name)}</button>`).join('')
            : '';
        const on = chips.querySelector('[aria-pressed=true]');
        if (on) chips.scrollLeft = on.offsetLeft - chips.clientWidth / 2;
    }

    // 日期按服务端时区算，和后端的分组口径一致
    const utc = d => new Date(d + 'T00:00:00Z');
    function dayName(d) {
        const diff = Math.round((utc(stats.today) - utc(d)) / 864e5);
        if (diff === 0) return '今天';
        if (diff === 1) return '昨天';
        const t = utc(d);
        return `${t.getUTCMonth() + 1}月${t.getUTCDate()}日 周${WEEK[t.getUTCDay()]}`;
    }

    function renderFilters(f) {
        const days = Object.entries(stats.days).slice(0, 7);
        const max = Math.max(1, ...days.map(([, d]) => d.count));
        q('#n-pulse').innerHTML = days.map(([day, d]) => {
            const tip = `${dayName(day)}：${d.count} 条` + (d.error ? `，${d.error} 条错误` : '');
            const err = d.error ? `<b style="height:${d.error / d.count * 100}%"></b>` : '';
            const label = day === stats.today ? '今天' : '周' + WEEK[utc(day).getUTCDay()];
            return `<button type="button" data-act="day" data-v="${day}" aria-pressed="${f.day === day}" title="${tip}" aria-label="${tip}"><span class="n-bar"><i style="height:${d.count / max * 100}%">${err}</i></span>${label}</button>`;
        }).join('');
        const all = Object.values(stats.priority).reduce((a, b) => a + b, 0);
        q('#n-pri').innerHTML = `<button type="button" data-act="pri" data-v="" aria-pressed="${!f.priority}">全部<em>${all}</em></button>`
            + Object.entries(LEVELS).map(([k, [t]]) => `<button type="button" data-act="pri" data-v="${k}" data-p="${k}" aria-pressed="${f.priority === k}"><i class="n-dot"></i>${t}<em>${stats.priority[k]}</em></button>`).join('');
    }

    function summary(html) {
        const tpl = document.createElement('template');
        tpl.innerHTML = html.slice(0, 2000).replace(/</g, ' <');
        return tpl.content.textContent.replace(/\s+/g, ' ').trim().slice(0, 120);
    }

    function render(keepDetail) {
        const f = query();
        renderFilters(f);
        groups = group();
        observer.disconnect();
        const picked = find(f.id);
        root.classList.toggle('n-open', !!picked);

        if (!notes.length) {
            if (f.priority || f.day) {
                list.innerHTML = empty('search_off', '没有符合条件的通知', '放宽筛选后再看。', '<mdui-button variant="tonal" data-act="clear">清除筛选</mdui-button>');
            } else if (!state.manage) {
                list.innerHTML = empty('inbox', '近 7 天没有通知', '');
            } else if (state.channels.length) {
                list.innerHTML = empty('inbox', '近 7 天没有通知', '接入一个脚本或 AI 助手，第一条通知会出现在这里。', `<mdui-button ${link('/token', { app_id: f.app_id })}>去接入</mdui-button>`);
            } else {
                list.innerHTML = empty('inbox', '近 7 天没有通知', '先创建一个渠道，再往里发通知。', newButton);
            }
            detail.innerHTML = `<div class="n-empty">${icon('inbox')}<p>选择一条通知查看</p></div>`;
            return;
        }

        const sel = picked || groups[0];
        let html = '', last = '';
        groups.forEach(g => {
            const n = g[0], d = dayOf(n), lv = priorityLevel(n.priority), c = chanOf(n);
            if (d !== last) {
                html += `<div class="n-day"><span>${dayName(d)}</span><span class="n-num">${stats.days[d] ? stats.days[d].count : ''}</span></div>`;
                last = d;
            }
            const rep = g.length > 1 ? `<span class="n-rep" title="连续 ${g.length} 条相同通知">×${g.length}</span>` : '';
            const ch = f.app_id ? '' : `<span class="n-ch">${logo(c, 'xs')}<span class="n-ell">${esc(c.name)}</span></span>`;
            const flash = g.some(x => x.id === fresh) ? ' n-flash' : '';
            html += `<button type="button" class="n-item${flash}" data-act="open" data-v="${n.id}" aria-current="${g === sel}">
                <span class="n-pi" data-p="${lv}" title="${LEVELS[lv][0]}">${icon(LEVELS[lv][1])}</span>
                <span class="n-t"><span class="n-ell">${esc(n.titleText || '（无标题）')}</span>${rep}</span>
                <time>${hm(n)}</time>
                <span class="n-s">${ch}<span class="n-ell">${esc(summary(n.messageHtml)) || '无正文'}</span></span></button>`;
        });
        fresh = 0;
        list.innerHTML = html + (notes.length < total
            ? `<div class="n-endnote"><mdui-button class="n-sm" variant="text" data-act="more">加载更多（还有 ${total - notes.length} 条）</mdui-button></div>`
            : '<div class="n-endnote">通知只保留最近 7 天</div>');
        const next = list.querySelector('[data-act=more]');
        if (next) observer.observe(next);
        if (!keepDetail) renderDetail(sel);
    }

    /** toWechat 的输出是纯文本夹 <a>，整体转义后只把链接标出来 */
    function wechatHtml(text) {
        return text.split(/(<a href='[^']*'>[\s\S]*?<\/a>)/).map((part, i) => i % 2
            ? '<u>' + esc(part.replace(/^<a href='[^']*'>|<\/a>$/g, '')) + '</u>'
            : esc(part)).join('');
    }

    function pushInfo(c) {
        const s = pushState(c);
        const to = state.to_user;
        const who = to === '@all' ? '全员' : to.split('|').join('、');
        const text = s.step === 3 ? '企业微信' + (who ? ' · ' + who : '') : s.label;
        const fix = s.step < 3 && state.manage ? `<button type="button" class="n-link" ${link('/wechat', { app_id: c.id })}>去设置</button>` : '';
        return `<dt>推送</dt><dd><span class="n-st" data-p="${s.p}"><i class="n-dot"></i>${esc(text)}</span>${fix}</dd>`;
    }

    function renderDetail(g) {
        const n = g[0], i = groups.indexOf(g), c = chanOf(n), known = !!channelById(n.app_id);
        const acts = Object.entries(n.actions).map(([name, url], k) =>
            `<mdui-button variant="${k ? 'outlined' : 'filled'}" href="${esc(url)}" target="_blank" rel="noopener noreferrer" end-icon="open_in_new" title="${esc(url)}">${esc(name)}</mdui-button>`).join('');
        const who = logo(c, 'xs') + esc(c.name);
        const body = wxView
            ? `<div class="n-wx">${logo(c, 'md')}<pre>${wechatHtml(n.wechat)}</pre></div>`
            : `<div class="n-md">${n.messageHtml || '<p class="n-mute">这条通知没有正文。</p>'}</div>`;
        detail.innerHTML = `<div class="n-dbar">
            <mdui-button-icon class="n-ib n-back" icon="arrow_back" data-act="back" aria-label="返回列表"></mdui-button-icon>
            <span class="n-keys n-row" style="gap:2px">
                <mdui-button-icon class="n-ib" icon="expand_less" data-act="step" data-v="-1" aria-label="上一条" ${i ? '' : 'disabled'}></mdui-button-icon>
                <mdui-button-icon class="n-ib" icon="expand_more" data-act="step" data-v="1" aria-label="下一条" ${i < groups.length - 1 ? '' : 'disabled'}></mdui-button-icon></span>
            <span class="n-grow"></span>
            <div class="n-seg" role="group" aria-label="预览方式">
                <button type="button" data-act="view" data-v="" aria-pressed="${!wxView}">原文</button>
                <button type="button" data-act="view" data-v="1" aria-pressed="${wxView}">企微效果</button></div>
            <mdui-button-icon class="n-ib" icon="content_copy" data-act="copyBody" title="复制内容" aria-label="复制内容"></mdui-button-icon></div>
        <article class="n-dbody">${levelTag(n.priority)}
            <h2>${n.titleText ? esc(n.titleText) : '（无标题）'}</h2>
            <div class="n-dmeta">${known ? `<button type="button" data-act="only" data-v="${c.id}" title="只看这个渠道">${who}</button>` : `<span>${who}</span>`}
                <span class="n-num">${n.time.slice(0, 16)} · ${ago(n.t)}</span></div>
            ${body}
            ${acts ? `<div class="n-acts">${acts}</div>` : ''}
            <dl class="n-dfoot">
                <dt>短链</dt><dd><span class="n-mono">${esc(location.host + n.detailHref)}</span>
                    <mdui-button-icon class="n-xs" icon="content_copy" data-act="copyLink" title="复制短链" aria-label="复制短链"></mdui-button-icon>
                    <a class="n-link" href="${esc(n.detailHref)}" target="_blank" rel="noopener">打开</a></dd>
                ${known ? pushInfo(c) : ''}
                ${g.length > 1 ? `<dt>重复 ${g.length} 次</dt><dd class="n-num">${g.map(hm).join('、')}</dd>` : ''}
            </dl></article>`;
        detail.scrollTop = 0;
    }

    function select(id) {
        const push = !wide() && !root.classList.contains('n-open');
        // 窄屏压一条历史，系统返回手势回到列表；返回时 PJAX 会重载本页，滚动位置记在历史里
        if (push) history.replaceState(Object.assign({}, history.state, { scrollPos: [0, scrollY] }), '');
        patch({ id }, push);
        if (push) history.replaceState(Object.assign({}, history.state, { nPushed: true, scrollPos: [0, 0] }), '');
        root.classList.add('n-open');
        list.querySelectorAll('.n-item').forEach(el => el.setAttribute('aria-current', el.dataset.v === String(id)));
        renderDetail(find(id));
        if (wide()) list.querySelector('[aria-current=true]').scrollIntoView({ block: 'nearest' });
        else scrollTo(0, 0);
    }

    function step(v) {
        const g = groups[groups.indexOf(current()) + v];
        if (g) select(g[0].id);
    }

    start();
    return false;
};
