<!doctype html>
<html lang="zh-CN" class="mdui-theme-auto">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="robots" content="noindex">
    <title>{$title}</title>
    {include file="publicHeader.tpl"}
    <script>
        mdui.setTheme(localStorage.getItem('theme') || 'auto');
        mdui.setColorScheme(localStorage.getItem('color') || '{$defaultColor}');
    </script>
</head>
<body class="n-ui n-short">
<header>
    <img src="/static/icons/android-chrome-192x192.png" alt="">
    <span class="n-grow n-ell">{$brand}</span>
    <mdui-button class="n-sm" variant="tonal" href="{$inbox}">进入收件箱</mdui-button>
</header>
<article class="n-dbody">
    <span class="tag tag-{$level} n-tag"><mdui-icon name="{$icon}" aria-hidden="true"></mdui-icon>{$label}</span>
    <h2>{$heading nofilter}</h2>
    <div class="n-dmeta">
        <span><span class="n-logo n-logo-xs" style="--h:{$hue}" aria-hidden="true">{$mark}</span>{$channel}</span>
        <span class="n-num">{$time}</span>
    </div>
    <div class="n-md">{if $bodyHtml != ''}{$bodyHtml nofilter}{else}<p class="n-mute">这条通知没有正文。</p>{/if}</div>
    {if !empty($actions)}
    <div class="n-acts">
        {foreach $actions as $a}
        <mdui-button variant="{$a.variant}" href="{$a.url}" target="_blank" rel="noopener noreferrer" end-icon="open_in_new" title="{$a.url}">{$a.name}</mdui-button>
        {/foreach}
    </div>
    {/if}
</article>
</body>
</html>
