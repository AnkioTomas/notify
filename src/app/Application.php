<?php

declare(strict_types=1);

/*
 * Copyright (c) 2025. Lorem ipsum dolor sit amet, consectetur adipiscing elit.
 * Morbi non lorem porttitor neque feugiat blandit. Ut vitae ipsum eget quam lacinia accumsan.
 * Etiam sed turpis ac ipsum condimentum fringilla. Maecenas magna.
 * Proin dapibus sapien vel ante. Aliquam erat volutpat. Pellentesque sagittis ligula eget metus.
 * Vestibulum commodo. Ut rhoncus gravida arcu.
 */

namespace app;

use nova\framework\App;
use nova\framework\event\EventManager;
use nova\framework\route\Route;
use nova\plugin\login\db\Model\UserModel;
use nova\plugin\login\route\Permission;

use function nova\framework\route;

class Application extends App
{
    public function onFrameworkStart(): void
    {
        $adminRoute = ['manager', 'main'];
        EventManager::trigger('admin.router', $adminRoute);
        Route::getInstance()
            // 页面
            ->get("/", route("manager", "main", "index"))
            ->get("/notify/{channel}", route("manager", "main", "stream"))

            ->get("/token", route("manager", "main", "token"))
            ->get("/token/get", route("manager", "token", "get"))
            // GET 保留路由只为返回明确的错误，action 内只接受 POST
            ->getOrPost("/token/reset", route("manager", "token", "reset"))

            ->get("/channel", route("manager", "main", "channel"))
            ->get("/channel/list", route("manager", "channel", "list"))
            ->post("/channel/edit", route("manager", "channel", "edit"))
            ->post("/channel/del", route("manager", "channel", "del"))

            ->get("/notifications/list", route("manager", "notification", "list"))
            ->get("/notifications/channels", route("manager", "notification", "channels"))
            ->get("/notifications/logo", route("manager", "notification", "logo"))
            ->get("/notifications", route("manager", "main", "notifications"))

            ->get("/wechat", route("manager", "main", "wechat"))
            ->getOrPost("/wechat/config", route("manager", "wechat", "config"))
            ->post("/wechat/qr/begin", route("manager", "wechat", "qrBegin"))
            ->post("/wechat/qr/poll", route("manager", "wechat", "qrPoll"))
            ->post("/wechat/qr/captcha", route("manager", "wechat", "qrCaptcha"))
            ->post("/wechat/qr/end", route("manager", "wechat", "qrEnd"))
            ->post("/wechat/session", route("manager", "wechat", "session"))
            ->post("/wechat/sync", route("manager", "wechat", "sync"))

            ->getOrPost("/hook", route("index", "hook", "index"))
            ->getOrPost("/mcp", route("index", "mcp", "handleMcpRequest"))

            ->post("/{channel}", route("index", "publish", "publish"))
            ->get("/{short}", route("index", "main", "detail"))
        ;

        Permission::getInstance()->registerPermissions('通知配置', "notify_manage", [
            'ANY /token*',
            'ANY /wechat',
            'ANY /wechat*',
            'ANY /channel*'
        ]);

        Permission::getInstance()->registerPermissions('只读通知', "notify_read", [
            'ANY /notify*',
            'ANY /notifications*',
        ]);

    }

    /** 路由匹配不区分大小写且会剥掉 /index.php 前缀，按路径匹配的权限规则挡不住，接口在控制器里按权限名校验 */
    public static function allows(UserModel $user, string ...$permissions): bool
    {
        return array_intersect(['all', ...$permissions], $user->role()->permissions) !== [];
    }

    public const string SYSTEM_NAME =  "AnkioのNotify";

}
