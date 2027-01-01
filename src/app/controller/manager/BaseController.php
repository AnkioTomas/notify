<?php

declare(strict_types=1);

namespace app\controller\manager;

use app\Application;
use nova\framework\http\Response;
use nova\plugin\login\controller\BaseAPIController;
use nova\plugin\tpl\Pjax;

abstract class BaseController extends BaseAPIController
{
    /** 企业微信管理后台需要重新扫码。不能用 401，前端框架会把它当成本站登录过期 */
    protected const int WECOM_LOGIN_REQUIRED = 428;

    public function init(): ?Response
    {
        $ret = parent::init();
        if ($ret !== null) {
            return $ret;
        }
        return Application::allows($this->userModel, ...$this->permissions()) ? null : Pjax::responseErrorJson(403);
    }

    /** @return list<string> 拥有其中任意一个即可访问 */
    protected function permissions(): array
    {
        return ['notify_manage'];
    }

    /** 读字符串参数；?a[]=1 这类数组按缺省处理 */
    protected function input(array $source, string $key, string $default = ''): string
    {
        $value = $source[$key] ?? $default;
        return is_string($value) ? trim($value) : $default;
    }
}
