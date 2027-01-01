<?php

declare(strict_types=1);

namespace app\controller\manager;

use app\Application;
use app\database\dao\AppDao;
use app\database\dao\NotificationDao;
use app\database\model\AppModel;
use app\database\model\NotificationModel;
use app\utils\Parsedown;
use app\utils\Work_wechatConfig;
use nova\framework\http\Response;

class Notification extends BaseController
{
    protected function permissions(): array
    {
        // 侧栏和各管理页共用渠道概览，只有配置权限的用户也要能读
        $action = strtolower($this->request->getRoute()->action);
        return $action === 'list' ? ['notify_read'] : ['notify_read', 'notify_manage'];
    }

    public function list(): Response
    {
        $query = $this->request->get();
        $priority = $this->input($query, 'priority');
        if (!isset(NotificationModel::PRIORITY_EMOJI[$priority])) {
            $priority = '';
        }
        $day = $this->input($query, 'day');

        $result = NotificationDao::getInstance()->paginateLatest(
            (int)$this->input($query, 'page', '1'),
            (int)$this->input($query, 'pageSize', '10'),
            (int)$this->input($query, 'app_id', '0'),
            $priority,
            $this->input($query, 'keyword'),
            preg_match('/^\d{4}-\d{2}-\d{2}$/', $day) ? $day : ''
        );
        $apps = array_column(AppDao::getInstance()->list(), null, 'id');
        $parsedown = new Parsedown();
        $parsedown->setBreaksEnabled(true)->setSafeMode(true);

        $data = [];
        foreach ($result['data'] as $model) {
            $app = $apps[$model->app] ?? null;
            $actions = $model->safeActions();

            $messageHtml = $model->message !== ''
                ? $parsedown->text($model->message)
                : '';

            $actionsEncoded = '';
            if ($actions !== []) {
                $json = json_encode($actions, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG);
                if ($json !== false) {
                    $actionsEncoded = rawurlencode($json);
                }
            }

            $data[] = [
                'id'              => $model->id,
                'app_id'          => $model->app,
                'short_url'       => $model->short_url,
                'title'           => $parsedown->text($model->title),
                'titleText'       => $model->title,
                'message'         => $model->message,
                'messageHtml'     => $messageHtml,
                'wechat'          => $model->toWechat(),
                'priority'        => $model->priority,
                'actions'         => $actions === [] ? new \stdClass() : $actions,
                'actionsEncoded'  => $actionsEncoded,
                'channel'         => $app?->name ?? '未知频道',
                't'               => $model->t,
                'time'            => $model->t > 0 ? date('Y-m-d H:i:s', $model->t) : '',
                'detailHref'      => '/' . $model->short_url,
            ];
        }

        return Response::asJson([
            'code'  => 200,
            'count' => $result['total'],
            'data'  => $data,
            'stats' => $result['stats'],
        ]);
    }

    /** 渠道概览：只读用户也能看，Secret 和接收人只给有配置权限的用户 */
    public function channels(): Response
    {
        $manage = Application::allows($this->userModel, 'notify_manage');
        $cfg = Work_wechatConfig::getInstance();
        $stats = NotificationDao::getInstance()->statsByApp();

        $channels = array_map(fn (AppModel $app) => [
            'id'         => $app->id,
            'name'       => $app->name !== '' ? $app->name : $app->short_name,
            'short_name' => $app->short_name,
            'logo'       => $app->logoUrl(),
            'agent_id'   => $app->agent_id,
            'has_secret' => $app->secret !== '',
            'secret'     => $manage ? $app->secret : '',
        ] + ($stats[$app->id] ?? ['count' => 0, 'last' => 0, 'days' => array_fill(0, 7, 0)]), AppDao::getInstance()->list());

        return Response::asJson([
            'code' => 200,
            'data' => [
                'manage'     => $manage,
                'has_corpid' => $cfg->corpid !== '',
                'has_user'   => $cfg->to_user !== '',
                'to_user'    => $manage ? $cfg->to_user : '',
                'channels'   => $channels,
            ],
        ], 200, ['Cache-Control' => 'no-store']);
    }

    public function logo(): Response
    {
        $image = AppDao::getInstance()->id((int)$this->input($this->request->get(), 'id', '0'))?->logoImage();
        if ($image === null) {
            return Response::asText('', [], 404);
        }
        return Response::asRaw($image[1], [
            'Content-Type' => $image[0],
            'Cache-Control' => 'private, max-age=604800',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
