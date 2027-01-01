<?php

declare(strict_types=1);

namespace app\controller\index;

use app\Application;
use app\database\dao\AppDao;
use app\database\dao\NotificationDao;
use app\database\model\NotificationModel;
use app\utils\Parsedown;
use nova\framework\http\Response;
use nova\framework\route\Controller;
use nova\plugin\tpl\ViewResponse;

use function nova\framework\config;

/**
 * 通知「查看原文」公开页。多在手机上从企业微信打开，服务端直接渲染，不走 PJAX。
 */
class Main extends Controller
{
    private const array LEVELS = [
        'info'    => ['信息', 'info'],
        'warning' => ['警告', 'warning_amber'],
        'error'   => ['错误', 'highlight_off'],
        'success' => ['成功', 'check_circle_outline'],
    ];

    protected ViewResponse $viewResponse;

    public function init(): ?Response
    {
        $ret = parent::init();
        if ($ret) {
            return $ret;
        }
        $this->viewResponse = new ViewResponse();
        $this->viewResponse->init();
        return null;
    }

    /**
     * GET /{short}
     */
    public function detail(string $short): Response
    {
        $model = NotificationDao::getInstance()->getByShortUrl($short);
        if ($model === null) {
            return Response::asRedirect('/404');
        }

        $app = AppDao::getInstance()->id($model->app);

        $parsedown = new Parsedown();
        $parsedown->setBreaksEnabled(true)->setSafeMode(true);

        $level = NotificationModel::level($model->priority);
        $actions = [];
        foreach ($model->safeActions() as $name => $url) {
            $actions[] = ['name' => (string)$name, 'url' => $url, 'variant' => $actions === [] ? 'filled' : 'outlined'];
        }
        $channel = $app?->name ?? '未知频道';

        return $this->viewResponse->asTpl('detail', [
            'brand'    => Application::SYSTEM_NAME,
            'title'    => ($model->title !== '' ? $model->title : '通知详情') . ' - ' . Application::SYSTEM_NAME,
            'heading'  => $model->title !== '' ? $parsedown->line($model->title) : '（无标题）',
            'channel'  => $channel,
            'mark'     => mb_strtoupper(mb_substr($channel, 0, 1)),
            'hue'      => ($model->app * 137) % 360,
            'level'    => $level,
            'label'    => self::LEVELS[$level][0],
            'icon'     => self::LEVELS[$level][1],
            'time'     => $model->t > 0 ? date('Y-m-d H:i', $model->t) : '',
            'bodyHtml' => $model->message !== '' ? $parsedown->text($model->message) : '',
            'actions'  => $actions,
            'defaultColor' => (string)(config('ui.default_color') ?? '#8a3fd1'),
            // 带上日期，较早的通知也能在第一页里找到
            'inbox'    => '/notifications?day=' . date('Y-m-d', $model->t) . '&id=' . $model->id,
        ]);
    }
}
