<title id="title">接入 - {$title}</title>
<style id="style"></style>
<div id="container" class="container n-ui n-page">
    <div class="n-head">
        <h1 class="page-title n-grow">接入</h1>
        <mdui-filter-select class="n-cch" id="n-cch" placeholder="渠道" aria-label="渠道" hidden></mdui-filter-select>
    </div>
    <div id="n-status"></div>
    <div id="n-main" hidden>
        <div class="n-tokbar">
            <mdui-icon name="key" aria-hidden="true"></mdui-icon>
            <b>访问令牌</b>
            <span class="n-tokv">
                <span class="n-mono n-ell no-translate" id="n-tok"></span>
                <mdui-button-icon class="n-ib" icon="visibility" data-act="showToken" title="显示令牌" aria-label="显示令牌"></mdui-button-icon>
            </span>
            <span class="n-grow"></span>
            <mdui-button class="n-sm" variant="tonal" icon="content_copy" data-act="copyToken">复制</mdui-button>
            <mdui-button class="n-sm" variant="text" icon="lock_reset" data-act="resetToken">重置</mdui-button>
        </div>
        <div id="n-empty" hidden></div>
        <div id="n-setup">
            <div class="n-modes" id="n-modes" role="group" aria-label="接入方式"></div>
            <div class="n-work" id="n-work">
                <div>
                    <p class="n-mdesc" id="n-mdesc"></p>
                    <div id="n-mcp">
                        <ol class="n-steps">
                            <li>复制配置，合并进客户端的 <code>mcp.json</code>（Cursor 在 <code>~/.cursor/mcp.json</code>）。</li>
                            <li>重启客户端，确认出现 <code>send_notification</code> 工具。</li>
                            <li>把下面这句加进你的全局规则，让 AI 固定发到「<span id="n-mcpch"></span>」。</li>
                        </ol>
                        <div class="n-resp n-body">
                            <div class="n-row"><span class="n-grow n-small n-mute">规则片段</span><mdui-button class="n-sm" variant="tonal" icon="content_copy" data-act="copyPrompt">复制</mdui-button></div>
                            <p id="n-prompt"></p>
                        </div>
                        <span class="n-hint">服务在连接时会告诉 AI 何时通知、怎么写。支持 Streamable HTTP，鉴权与发布接口共用同一个令牌。</span>
                    </div>
                    <form class="n-form" id="n-compose" novalidate autocomplete="off">
                        <mdui-search-input label="标题" name="title" value="数据库备份完成"></mdui-search-input>
                        <mdui-search-input label="正文" name="message" rows="5" helper="支持 Markdown"></mdui-search-input>
                        <div data-only="bot">
                            <span class="n-lbl">级别</span>
                            <div class="n-row"><span id="n-guess"></span><span class="n-mute n-small">根据内容里的关键词自动判断</span></div>
                            <span class="n-hint">正文里的链接会自动变成按钮。</span>
                        </div>
                        <div data-only="api">
                            <span class="n-lbl">级别</span>
                            <div class="n-seg" id="n-dpri" role="group" aria-label="级别"></div>
                        </div>
                        <div data-only="api">
                            <span class="n-lbl">操作按钮</span>
                            <div id="n-arows"></div>
                            <span class="n-err" id="n-aerr" role="alert"></span>
                            <mdui-button class="n-sm" variant="text" icon="add" data-act="addAct">添加按钮</mdui-button>
                        </div>
                        <div class="n-sendrow">
                            <mdui-button type="submit" icon="send">发送测试</mdui-button>
                            <span class="n-small n-mute" id="n-where"></span>
                        </div>
                    </form>
                </div>
                <div class="n-sticky">
                    <div id="n-urlwrap">
                        <span class="n-lbl" id="n-urllbl"></span>
                        <div class="n-urlbox">
                            <b>POST</b>
                            <span class="n-mono n-grow n-ell no-translate" id="n-url"></span>
                            <mdui-button class="n-sm" variant="tonal" icon="content_copy" data-act="copyUrl">复制</mdui-button>
                        </div>
                    </div>
                    <div class="n-codebox no-translate">
                        <div class="n-codebar">
                            <div class="n-langs" id="n-langs"></div>
                            <button type="button" data-act="copyCode"><mdui-icon name="content_copy" aria-hidden="true"></mdui-icon>复制</button>
                        </div>
                        <pre id="n-code" tabindex="0"></pre>
                    </div>
                    <p class="n-small n-mute" id="n-masked">令牌已隐藏，复制时会带上真实令牌。</p>
                    <div id="n-resp" aria-live="polite"></div>
                </div>
            </div>
        </div>
    </div>
</div>
<script id="script" src="/static/js/connect.js?v={$__v}"></script>
