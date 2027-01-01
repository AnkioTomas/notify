<?php

declare(strict_types=1);

namespace app\controller\manager;

use app\Application;
use app\database\dao\AppDao;
use nova\framework\http\Response;
use nova\plugin\login\controller\BaseViewController;
use nova\plugin\tpl\Pjax;

use function nova\framework\config;

class Main extends BaseViewController
{
    public function index(): Response
    {
        return Pjax::redirectTo($this->firstUri());
    }

    public function notifications(): Response
    {
        return $this->page('notify_read');
    }

    public function channel(): Response
    {
        return $this->page('notify_manage');
    }

    public function token(): Response
    {
        return $this->page('notify_manage');
    }

    public function wechat(): Response
    {
        return $this->page('notify_manage');
    }

    /** GET /notify/{channel}：旧地址，进收件箱并筛到这个渠道 */
    public function stream(string $channel): Response
    {
        if (!Application::allows($this->userModel, 'notify_read')) {
            return Pjax::responseError(403);
        }
        $app = AppDao::getInstance()->shortName($channel);
        if ($app === null) {
            return Pjax::responseError(404);
        }
        return Pjax::redirectTo('/notifications?app_id=' . $app->id);
    }

    private function page(string $permission): Response
    {
        return Application::allows($this->userModel, $permission) ? $this->viewResponse->asTpl() : Pjax::responseError(403);
    }

    protected function initData(): array
    {
        return ['defaultColor' => (string)(config('ui.default_color') ?? '#8a3fd1')];
    }

    /** 侧栏里的渠道列表由 js/notify.js 在客户端填充 */
    protected function getMenu(): array
    {
        return [
            [
                "title" => "收件箱",
                "icon" => "inbox",
                "url" => "/notifications",
                "pjax" => true,
                "match" => "^/notifications(?!\\?.*app_id=)($|\\?)",
            ],
            [
                "title" => "渠道",
                "icon" => "tag",
                "url" => "/channel",
                "pjax" => true,
                "match" => "^/channel($|\\?)",
            ],
            [
                "title" => "接入",
                "icon" => "code",
                "url" => "/token",
                "pjax" => true,
                "match" => "^/token($|\\?)",
            ],
            [
                "title" => "推送",
                "icon" => "smartphone",
                "url" => "/wechat",
                "pjax" => true,
                "match" => "^/wechat($|\\?)",
            ],
        ];
    }
}
