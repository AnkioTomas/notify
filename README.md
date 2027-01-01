<p align="center">
  <img src="src/app/static/icons/android-chrome-512x512.png" alt="Ankio Notify" width="96" height="96">
</p>

<h1 align="center">Ankio Notify</h1>

<p align="center">自己部署的通知中心。脚本、Webhook 和 AI 助手把消息发进来，后台收件箱和短链页负责查看；需要时再推到企业微信。</p>

<p align="center">
  <a href="https://github.com/AnkioTomas/notify/releases/latest"><img alt="最新版本" src="https://img.shields.io/github/v/release/AnkioTomas/notify?display_name=tag&sort=semver&style=flat-square"></a>
  <a href="LICENSE"><img alt="MIT 许可证" src="https://img.shields.io/github/license/AnkioTomas/notify?style=flat-square"></a>
  <img alt="PHP 8.3+" src="https://img.shields.io/badge/PHP-8.3%2B-777BB4?style=flat-square">
</p>

## 它能做什么

- 每个渠道一个发布地址：`POST /{短标识}`。兼容 ntfy、JSON、表单，以及钉钉、飞书、企业微信机器人的正文格式。
- 后台看最近 7 天的通知。短链 `GET /{short}` 不用登录，适合从手机或企业微信打开。
- `/mcp` 提供 `send_notification`，让 Cursor、Claude 这类客户端在任务结束或需要你决定时通知你。
- 可选：把通知推到企业微信自建应用。渠道可以扫码同步应用、图标和可信 IP。

线上实例：<https://notify.ankio.net>。

## 环境

- PHP 8.3+，扩展：`curl`、`gd`、`mbstring`、`pdo_mysql`
- MySQL 8，事先建好空库，字符集 `utf8mb4`
- Nginx 或同类服务器 + PHP-FPM
- 网站根目录指向 `src/public`
- `src/runtime` 可写

依赖是 git 子模块，不需要 Composer。

## 安装

从源码：

```bash
git clone --recurse-submodules https://github.com/AnkioTomas/notify.git
cd notify
```

已有克隆补子模块：

```bash
git submodule update --init --recursive
```

也可以下载 [Release](https://github.com/AnkioTomas/notify/releases/latest) 里的压缩包。源码包解压后，网站根目录是包内的 `public`。

Nginx 伪静态：

```nginx
rewrite ^(.*)$ /index.php/$1 last;
```

浏览器打开 `/installer`：

1. 填写数据库。安装向导会建表，但不会替你创建数据库。
2. 设置 **发布接口 Authorization**。装完立刻保存，之后发通知都要带上。
3. 企业微信可以先空着，以后在后台补。
4. 用安装时生成的管理员账号登录。

本地只想看页面时，可以先复制配置再启动。正式部署把 `debug` 关掉，并且不要提交 `src/config.php`。

```bash
cp src/example.config.php src/config.php
```

## 后台

登录后四个页面：

| 页面 | 路径 | 做什么 |
| --- | --- | --- |
| 收件箱 | `/notifications` | 按渠道、日期、级别查看最近 7 天的通知 |
| 渠道 | `/channel` | 新建渠道，复制各接入方式的地址 |
| 接入 | `/token` | 查看或重置令牌，按渠道生成请求示例并试发 |
| 推送 | `/wechat` | 企业微信接收人，以及每个渠道的应用同步 |

![收件箱](docs/inbox.png)

![渠道](docs/channels.png)

![接入](docs/connect.png)

![推送](docs/wechat.png)

![短链详情](docs/short.png)

`GET /notify/{短标识}` 是旧地址，登录后会跳到该渠道的收件箱。

只读角色需要 `notify_read`。改渠道、令牌和企业微信需要 `notify_manage`。

## 发布通知

统一入口：`POST https://你的域名/{短标识}`。

短标识只能用字母、数字、下划线和短横线，最长 64 位。这些名字已被系统占用，不能当短标识：`mcp`、`hook`、`token`、`channel`、`notifications`、`wechat`、`login`、`notify`、`static`、`installer`、`manager`、`index`、`public`。

鉴权二选一，令牌必须和配置里的值完全一致：

- 请求头：`Authorization: <令牌>`
- 查询参数：`?authorization=<令牌>`

查询参数 `type` 选择正文格式，省略时按 `ntfy`。

| `type` | 适合 | 正文 |
| --- | --- | --- |
| `ntfy`（默认） | 脚本、ntfy 风格客户端 | 请求头 + 纯文本 |
| `json` | 通用 HTTP API | `title`、`message`、`priority`、`actions` |
| `form` | 普通表单 | 同上，表单字段 |
| `dingding` | 钉钉自定义机器人 | `msgtype` + `text.content` |
| `feishu` | 飞书机器人 | `msg_type` + `content.text` |
| `wechat` | 企业微信群机器人 | `msgtype` + `text.content` |

级别用 `info`、`success`、`warning`、`error`。`json`、`form` 和三种机器人格式在没给出可识别级别时，会按标题和正文里的词推断。

成功时，`ntfy`、`json`、`form` 返回 `{"msg":"Success","code":200,"data":{...}}`，`data.short_url` 是短链。钉钉和企业微信机器人返回 `errcode` / `errmsg`，飞书返回 `code` / `msg`。令牌错误时 HTTP 状态是 403。渠道不存在是 404。

企业微信上游失败时，接口仍可能返回 HTTP 200，以 JSON 里的错误信息为准。通知写入后只保留 7 天。

### ntfy

```bash
curl -X POST "https://你的域名/ops" \
  -H "Authorization: 你的令牌" \
  -H "X-Title: 备份完成" \
  -H "X-Priority: success" \
  -H "X-Actions: 面板,https://example.com;日志,https://example.com/logs" \
  --data-binary "数据库备份已成功，耗时 3 分钟"
```

| 请求头 | 说明 |
| --- | --- |
| `X-Title` | 标题 |
| `X-Priority` | `info`、`success`、`warning`、`error` |
| `X-Actions` | 按钮。多段用 `;` 分隔，每段是 `名称,URL`，URL 只接受 `http` 或 `https` |

### JSON 和表单

```bash
curl -X POST "https://你的域名/ops?type=json&authorization=你的令牌" \
  -H "Content-Type: application/json" \
  -d '{"title":"备份完成","message":"数据库备份已成功","priority":"success"}'

curl -X POST "https://你的域名/ops?type=form&authorization=你的令牌" \
  -d "title=备份完成&message=数据库备份已成功&priority=success"
```

`actions` 的格式与 `X-Actions` 相同。

### 钉钉、飞书、企业微信机器人

机器人通常只能改 URL，所以把 `type` 和 `authorization` 放在查询参数里。后台「渠道」和「接入」可以直接复制这条地址。

```bash
curl -X POST "https://你的域名/ops?type=dingding&authorization=你的令牌" \
  -H "Content-Type: application/json" \
  -d '{"msgtype":"text","text":{"content":"备份完成\n数据库备份已成功"}}'
```

飞书把 `type` 换成 `feishu`，正文换成 `{"msg_type":"text","content":{"text":"备份完成\n数据库备份已成功"}}`。企业微信机器人把 `type` 换成 `wechat`，正文字段与钉钉相同。

第一行是标题，其余是正文。正文里的 `http`/`https` 链接会变成详情页上的按钮。

## MCP

`POST /mcp` 是 Streamable HTTP 的 MCP 服务，工具是 `send_notification`。鉴权与发布接口共用同一个令牌。请求头可以写原始令牌，也可以加 `Bearer ` 前缀；也可以用 `?authorization=`。

```json
{
  "mcpServers": {
    "notify": {
      "url": "https://你的域名/mcp",
      "headers": { "Authorization": "你的令牌" }
    }
  }
}
```

`send_notification` 的参数：

| 参数 | 说明 |
| --- | --- |
| `channel` | 渠道短标识 |
| `title` | 标题 |
| `message` | Markdown 正文，可省略 |
| `priority` | `info`、`success`、`warning`、`error`，可省略 |
| `actions` | 按钮，名称到 URL 的对象，可省略 |

接入页可以复制填好域名和令牌的配置。

## 企业微信推送

这是把已经入库的通知再推给企业微信成员，和上面的群机器人接入不是同一件事。

1. 在企业微信记下企业 ID。
2. 后台「推送」里填写接收人。多个 UserID 用 `|` 分隔，`@all` 表示应用可见范围内的全员。所有渠道共用这份名单。
3. 需要回调时，URL 填 `https://你的域名/hook`，Token 和 EncodingAESKey 与后台一致。回调地址要能被企业微信访问。
4. 在「渠道」里为该渠道同步或填写自建应用。同步可以扫码登录企业微信管理端，并回写 AgentId、图标和可信 IP。
5. 渠道还要有应用 Secret。接收人、AgentId、Secret 都齐了，这个渠道的新通知才会推出去。

没配企业微信时，通知仍然进入收件箱。

## 开发

```bash
npm run build   # 打包
npm test        # 运行测试
npm run fix     # PHP-CS-Fixer
```

改子模块时，先在子模块仓库提交并推送，再更新本仓库的指针。

## 许可证

[MIT](LICENSE)
