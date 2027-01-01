<title id="title">推送 - {$title}</title>
<style id="style"></style>
<div id="container" class="container n-ui n-page n-narrow">
    <div class="n-head">
        <h1 class="page-title">推送到企业微信</h1>
        <span class="n-mute n-num" id="n-psum"></span>
    </div>
    <div id="n-status"></div>
    <div id="n-main" hidden>
        <section class="n-sec">
            <div class="n-row n-wrap">
                <div class="n-grow"><h2>接收人</h2><p class="n-desc">所有渠道共用这份名单。</p></div>
                <span class="n-switch">推送给全员</span>
            </div>
            <div class="n-body">
                <p class="n-mute" id="n-allnote">应用可见范围内的所有成员都会收到通知。</p>
                <div id="n-users">
                    <div class="n-chips" id="n-chips">
                        <input id="n-newuser" placeholder="输入 UserID 后回车" aria-label="添加接收人" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done">
                    </div>
                    <span class="n-hint" id="n-uhint">修改后立即生效。</span>
                    <span class="n-err" id="n-uerr">没有接收人，所有渠道都不会推送。</span>
                </div>
            </div>
        </section>
        <section class="n-sec">
            <h2>渠道</h2>
            <p class="n-desc">每个渠道对应一个企业微信自建应用。同步时自动创建应用、配置回调和可信 IP。</p>
            <div class="n-body" id="n-plist"></div>
        </section>
        <section class="n-sec">
            <details class="n-adv" id="n-advbox">
                <summary><mdui-icon name="chevron_right" aria-hidden="true"></mdui-icon>高级配置<span>同步时自动填写，一般不用改</span></summary>
                <form class="n-body n-form" id="n-adv" novalidate autocomplete="off">
                    <div>
                        <span class="n-lbl">回调地址</span>
                        <div class="n-urlbox">
                            <span class="n-mono n-grow n-ell no-translate" id="n-hook"></span>
                            <mdui-button class="n-sm" variant="tonal" icon="content_copy" data-act="copyCallback">复制</mdui-button>
                        </div>
                    </div>
                    <mdui-search-input class="n-mono" label="企业 ID（CorpID）" name="corpid"></mdui-search-input>
                    <mdui-search-input class="n-mono" label="回调 Token" name="token"></mdui-search-input>
                    <mdui-search-input class="n-mono" label="EncodingAESKey" name="aes_key" helper="修改 Token 或 AESKey 后，已同步的应用需要重新同步。"></mdui-search-input>
                    <div class="n-sendrow"><mdui-button type="submit">保存</mdui-button></div>
                </form>
            </details>
        </section>
    </div>
</div>
<script id="script" src="/static/js/push.js?v={$__v}"></script>
