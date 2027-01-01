window.pageLoadFiles = ['SearchInput', 'FilterSelect', 'Layer', 'URLUtils'];

window.pageOnLoad = function () {
    const esc = $.escapeHtml;
    const MASK = '••••••••••••';
    // 占位符只含字母，经过 URL 编码和引号转义后仍能原样替换
    const HOLDER = 'NOTIFYTOKENHOLDER';

    // [名称, 说明, 成功时的业务码, 是否机器人]
    const MODES = {
        json: ['JSON', '通用接口。用 JSON 正文提交标题、内容和级别。', 200],
        ntfy: ['ntfy', '默认方式，兼容 ntfy 客户端。标题和级别放在请求头，正文直接作为请求体。', 200],
        form: ['表单', '普通表单提交，适合只能发表单的工具。', 200],
        mcp: ['MCP', '把通知接进 Cursor、Claude 等 AI 客户端。', 0],
        dingding: ['钉钉', '兼容钉钉自定义机器人。首行作为标题，其余作为正文。', 0, true],
        feishu: ['飞书', '兼容飞书自定义机器人。首行作为标题，其余作为正文。', 0, true],
        wechat: ['企业微信', '兼容企业微信群机器人。首行作为标题，其余作为正文。', 0, true],
    };
    const GROUPS = [['自己写代码或用 AI', ['json', 'ntfy', 'form', 'mcp']], ['替换现有的机器人 Webhook', ['dingding', 'feishu', 'wechat']]];
    // 与 Publish::selectPriority 一致
    const GUESS = [
        ['error', /error|fail|exception|fatal|critical|错误|失败|异常|崩溃|拒绝/i],
        ['warning', /warning|warn|caution|alert|警告|注意|异常提醒|预警/i],
        ['success', /success|ok|passed|complete|done|成功|通过|完成/i],
        ['info', /info|notice|debug|msg|log|信息|通知|日志/i],
    ];

    /* ---------- 各语言只负责打印同一个请求 {url, headers, body, fields} ---------- */
    const J = JSON.stringify;
    const pairs = o => Object.entries(o);
    const shq = s => "'" + s.replace(/'/g, "'\\''") + "'";
    const phpq = s => "'" + s.replace(/[\\']/g, '\\$&') + "'";
    const obj = o => '{\n' + pairs(o).map(([k, v]) => '        ' + J(k) + ': ' + J(v) + ',').join('\n') + '\n    }';
    // fetch 和 requests 的请求头不接受非 ASCII，后端会 rawurldecode
    const ascii = h => Object.fromEntries(pairs(h).map(([k, v]) => [k, /[^\x20-\x7e]|%/.test(v) ? encodeURIComponent(v) : v]));

    const LANGS = {
        curl: ['cURL', r => ['curl -X POST ' + shq(r.url)].concat(r.fields
            ? pairs(r.fields).map(([k, v]) => '  --data-urlencode ' + shq(k + '=' + v))
            : pairs(r.headers).map(([k, v]) => '  -H ' + shq(k + ': ' + v)).concat('  --data-raw ' + shq(r.body))).join(' \\\n')],
        http: ['HTTP', r => {
            const u = new URL(r.url);
            return ['POST ' + u.pathname + u.search + ' HTTP/1.1', 'Host: ' + u.host]
                .concat(pairs(r.headers).map(([k, v]) => k + ': ' + v), 'Content-Length: ' + new TextEncoder().encode(r.body).length, '', r.body).join('\n');
        }],
        js: ['JavaScript', r => {
            let body = J(r.body);
            if (r.fields) body = 'new URLSearchParams(' + obj(r.fields) + ')';
            else if (r.headers['Content-Type'] === 'application/json') body = 'JSON.stringify(' + r.body.replace(/\n/g, '\n    ') + ')';
            return 'await fetch(' + J(r.url) + ', {\n    method: "POST",\n    headers: ' + obj(ascii(r.headers)) + ',\n    body: ' + body + ',\n});';
        }],
        py: ['Python', r => 'import requests\n\nr = requests.post(\n    ' + J(r.url) + ',\n'
            + (r.fields ? '    data=' + obj(r.fields) + ',' : '    headers=' + obj(ascii(r.headers)) + ',\n    data=' + J(r.body) + '.encode("utf-8"),')
            + '\n)\nprint(r.status_code, r.text)'],
        go: ['Go', r => 'package main\n\nimport (\n\t"fmt"\n\t"io"\n\t"net/http"\n\t"strings"\n)\n\nfunc main() {\n'
            + '\tbody := strings.NewReader(' + J(r.body) + ')\n\treq, _ := http.NewRequest("POST", ' + J(r.url) + ', body)\n'
            + pairs(r.headers).map(([k, v]) => '\treq.Header.Set(' + J(k) + ', ' + J(v) + ')\n').join('')
            + '\tresp, err := http.DefaultClient.Do(req)\n\tif err != nil {\n\t\tpanic(err)\n\t}\n\tdefer resp.Body.Close()\n'
            + '\tout, _ := io.ReadAll(resp.Body)\n\tfmt.Println(resp.Status, string(out))\n}'],
        php: ['PHP', r => '<?php\n$ctx = stream_context_create([\'http\' => [\n    \'method\' => \'POST\',\n    \'header\' => ['
            + pairs(r.headers).map(([k, v]) => phpq(k + ': ' + v)).join(', ') + '],\n    \'content\' => '
            + (r.fields ? 'http_build_query([\n' + pairs(r.fields).map(([k, v]) => '        ' + phpq(k) + ' => ' + phpq(v) + ',').join('\n') + '\n    ])' : phpq(r.body))
            + ',\n    \'ignore_errors\' => true,\n]]);\necho file_get_contents(' + phpq(r.url) + ', false, $ctx);'],
    };

    /** 在原文上切词再逐段转义，免得正则误伤 HTML 实体 */
    function highlight(code) {
        const re = /("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\])*')|\b(curl|await|import|package|func|defer|if|echo|true|nil|new)\b|( --?[a-zA-Z][\w-]*)/g;
        let out = '', at = 0;
        for (const m of code.matchAll(re)) {
            out += esc(code.slice(at, m.index)) + `<span class="n-k-${m[1] ? 's' : m[2] ? 'k' : 'f'}">${esc(m[0])}</span>`;
            at = m.index + m[0].length;
        }
        return out + esc(code.slice(at));
    }

    const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
    let token = '', shown = false, chan = null, mode = 'json', priority = 'success', seq = 0;
    let lang = has(LANGS, localStorage.getItem('notify.lang')) ? localStorage.getItem('notify.lang') : 'curl';

    const { root, signal, $: q } = mount({
        retry: () => start(),
        showToken: el => {
            shown = !shown;
            el.icon = shown ? 'visibility_off' : 'visibility';
            el.title = (shown ? '隐藏' : '显示') + '令牌';
            el.setAttribute('aria-label', el.title);
            drawCode();
        },
        copyToken: () => copy(token, '令牌'),
        resetToken: el => confirmBox('重置访问令牌？',
            `旧令牌立即失效。${state.channels.length} 个渠道下所有已接入的脚本、Webhook 和 MCP 客户端都会收到 403，直到换成新令牌。`, '重置令牌',
            () => busy(el, async () => {
                const res = await post('/token/reset');
                if (!ok(res, '重置失败')) return;
                token = res.data;
                toast('令牌已重置，记得更新已接入的客户端');
                if (!signal.aborted) drawCode();
            })),
        mode: el => { patch({ mode: el.dataset.v, app_id: chan.id }); localStorage.setItem('notify.mode', el.dataset.v); clearResp(); render(); },
        lang: el => { lang = el.dataset.v; localStorage.setItem('notify.lang', lang); drawCode(); },
        pri: el => { priority = el.dataset.v; press(q('#n-dpri'), priority); drawCode(); },
        addAct: () => {
            rows.insertAdjacentHTML('beforeend', '<div class="n-arow"><mdui-search-input hide-label label="按钮名称" placeholder="名称"></mdui-search-input>'
                + '<mdui-search-input hide-label label="按钮链接" type="url" placeholder="https://"></mdui-search-input>'
                + '<mdui-button-icon class="n-ib" icon="close" data-act="delAct" title="移除按钮" aria-label="移除按钮"></mdui-button-icon></div>');
            rows.lastElementChild.firstElementChild.focus();
        },
        delAct: el => { el.parentElement.remove(); q('#n-aerr').textContent = ''; drawCode(); },
        copyUrl: () => copy(request(token).url, '地址'),
        copyCode: () => copy(snippet(token), mode === 'mcp' ? ' MCP 配置' : '代码'),
        copyPrompt: () => copy(prompt(), '规则'),
    }, {
        'pjax:prevented': () => { if (token) { clearResp(); render(); } },
        'notify:changed': () => { if (token) render(); },
    });

    const select = q('#n-cch'), form = q('#n-compose'), rows = q('#n-arows'), resp = q('#n-resp');
    const title = field(form, 'title'), message = field(form, 'message');
    message.value = '**耗时**：3 分钟\n\n备份文件已上传到对象存储。';

    const button = (act, v, html, extra) => `<button type="button" data-act="${act}" data-v="${v}"${extra || ''}>${html}</button>`;
    const press = (box, v) => box.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v));

    q('#n-modes').innerHTML = GROUPS.map(([g, ks]) => `<div><span class="n-lbl">${g}</span><div>${ks.map(k => button('mode', k, MODES[k][0])).join('')}</div></div>`).join('');
    q('#n-dpri').innerHTML = pairs(LEVELS).map(([k, [t]]) => button('pri', k, '<i class="n-dot"></i>' + t, ` data-p="${k}"`)).join('');
    press(q('#n-dpri'), priority);
    q('#n-empty').innerHTML = empty('tag', '先创建一个渠道', '接入代码需要一个目标渠道。', newButton);

    $(select).on('change', () => {
        // 脚本赋值后内部菜单也会冒泡 change
        if (Number(select.value) === chan.id) return;
        patch({ app_id: select.value });
        clearResp();
        render();
    });
    $.emitter.on(form, 'input', () => { clearError(title); drawCode(); });
    $(form).on('submit', e => { e.preventDefault(); send(); });

    async function start() {
        q('#n-status').innerHTML = loading();
        const [state, res] = await Promise.all([load(), get('/token/get')]);
        if (signal.aborted) return;
        if (!state || !ok(res, '无法获取令牌')) { q('#n-status').innerHTML = failed(); return; }
        token = res.data || '';
        q('#n-status').innerHTML = '';
        q('#n-main').hidden = false;
        render();
    }

    /* ---------- 请求 ---------- */
    const isBot = () => !!MODES[mode][3];
    const actions = () => [...rows.children].map(r => [r.children[0].value.trim(), r.children[1].value.trim()]).filter(([k, u]) => k || u);
    const validAct = ([k, u]) => k && /^https?:\/\/\S+$/i.test(u) && !/[,;]/.test(k + u);
    const botText = () => title.value.trim() + (message.value ? '\n' + message.value : '');
    const prompt = () => `任务结束或需要我决定时，调用 notify 的 send_notification 通知我，channel 固定用 "${chan.short_name}"。`;

    function guess() {
        for (const raw of mode === 'wechat' ? [botText()] : [title.value, message.value]) {
            const hit = GUESS.find(([, re]) => re.test(raw));
            if (hit) return hit[0];
        }
        return 'info';
    }

    function request(tok) {
        const url = hookUrl(chan, mode, tok);
        const json = o => ({ url, headers: { 'Content-Type': 'application/json' }, body: J(o, null, 2) });
        const acts = actions().filter(validAct).map(a => a.join(',')).join(';');
        const fields = { title: title.value.trim(), message: message.value, priority };
        if (acts) fields.actions = acts;
        switch (mode) {
            case 'ntfy': {
                const headers = { Authorization: tok, 'X-Title': fields.title, 'X-Priority': priority };
                if (acts) headers['X-Actions'] = acts;
                headers['Content-Type'] = 'text/plain; charset=utf-8';
                return { url: location.origin + '/' + encodeURIComponent(chan.short_name), headers, body: message.value };
            }
            case 'form': return { url, headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(fields).toString(), fields };
            case 'json': return json(fields);
            case 'feishu': return json({ msg_type: 'text', content: { text: botText() } });
            default: return json({ msgtype: 'text', text: { content: botText() } });
        }
    }

    function snippet(tok) {
        if (mode === 'mcp') return J({ mcpServers: { notify: { url: location.origin + '/mcp', headers: { Authorization: tok } } } }, null, 2);
        return LANGS[lang][1](request(tok));
    }

    /* ---------- 渲染 ---------- */
    function render() {
        const f = $.url.getAllParams();
        const list = state.channels;
        chan = channelById(f.app_id) || (chan && channelById(chan.id)) || list[0];
        mode = [f.mode, localStorage.getItem('notify.mode')].find(m => has(MODES, m)) || 'json';
        select.hidden = q('#n-setup').hidden = !chan;
        q('#n-empty').hidden = !!chan;
        if (!chan) return drawCode();

        select.innerHTML = list.map(c => `<button type="button" value="${c.id}">${esc(c.name)}</button>`).join('');
        select.value = String(chan.id);

        const bot = isBot(), mcp = mode === 'mcp';
        press(q('#n-modes'), mode);
        q('#n-mdesc').textContent = MODES[mode][1];
        q('#n-work').classList.toggle('n-bot', bot);
        q('#n-mcp').hidden = !mcp;
        form.hidden = q('#n-urlwrap').hidden = mcp;
        root.querySelectorAll('[data-only]').forEach(el => { el.hidden = (el.dataset.only === 'bot') !== bot; });
        q('#n-mcpch').textContent = chan.name;
        q('#n-prompt').textContent = prompt();
        q('#n-where').textContent = pushState(chan).step === 3 ? '会同时推送到企业微信' : '只进入收件箱';
        q('#n-urllbl').textContent = bot ? '把这个地址填进原来的 Webhook 配置' : '发布地址';
        q('[data-act=copyUrl]').variant = bot ? 'filled' : 'tonal';
        q('#n-langs').innerHTML = mcp ? '<span>mcp.json</span>' : pairs(LANGS).map(([k, [t]]) => button('lang', k, t)).join('');
        drawCode();
    }

    function drawCode() {
        q('#n-tok').textContent = shown ? token : token.slice(0, 4) + MASK + token.slice(-4);
        if (!chan) return;
        const mask = s => s.split(HOLDER).join(MASK);
        const tok = shown ? token : HOLDER;
        q('#n-code').innerHTML = highlight(mask(snippet(tok)));
        q('#n-masked').hidden = shown;
        press(q('#n-langs'), lang);
        if (mode === 'mcp') return;
        q('#n-url').textContent = mask(request(tok).url);
        if (isBot()) q('#n-guess').innerHTML = levelTag(guess());
    }

    /* ---------- 测试发送：直接打真实的发布接口 ---------- */
    function clearResp() {
        seq++;
        resp.innerHTML = '';
    }

    function send() {
        if (!title.value.trim()) return fieldError(title, '请填写标题');
        const bad = !isBot() && !actions().every(validAct);
        q('#n-aerr').textContent = bad ? '按钮需要名称和 http(s) 链接，且不能包含逗号或分号' : '';
        if (bad) return;

        busy(form.querySelector('[type=submit]'), async () => {
            const my = ++seq, c = chan, okCode = MODES[mode][2];
            const r = request(token);
            let status = 0, text = '', body = null;
            try {
                const res = await fetch(r.url, { method: 'POST', headers: ascii(r.headers), body: r.body, credentials: 'omit' });
                status = res.status;
                text = await res.text();
            } catch (e) {
                text = '请求没有送达：' + e.message;
            }
            try { body = JSON.parse(text); } catch (e) { /* 网关返回的 HTML 错误页，原样展示 */ }
            const code = body ? (body.errcode !== undefined ? body.errcode : body.code) : undefined;
            const sent = status === 200 && code === okCode;
            // 发布接口先入库再推送，HTTP 200 但业务码失败说明只是企业微信没推出去
            const saved = sent || (status === 200 && code !== undefined);
            const id = sent && body.data && body.data.id ? body.data.id : '';
            if (saved) {
                fresh = id;
                load();
            }
            if (sent) toast('测试通知已发送');
            if (my !== seq || signal.aborted) return;

            const view = saved && canRead()
                ? `<button type="button" class="n-link n-small" ${link('/notifications', id ? { id } : { app_id: c.id })}>在收件箱查看</button>` : '';
            const note = sent ? `已送达「${esc(c.name)}」` : saved ? '已存入收件箱，但企业微信推送失败' : '发送失败';
            resp.innerHTML = `<div class="n-resp"><div class="n-row">${tag(sent ? 'success' : saved ? 'warning' : 'error', status || '网络错误')}
                <span class="n-grow n-small n-mute">${note}</span>${view}</div>
                <pre class="no-translate">${esc(body ? J(body, null, 2) : text.slice(0, 2000) || '（空响应）')}</pre></div>`;
            resp.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        });
    }

    start();
    return false;
};
