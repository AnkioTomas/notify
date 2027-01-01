<?php

declare(strict_types=1);

namespace app\controller\manager;

use nova\framework\http\Response;

use function nova\framework\config;
use function nova\framework\uuid;

class Token extends BaseController
{
    public function reset(): Response
    {
        if (!$this->request->isPost()) {
            return Response::asJson(['code' => 400, 'msg' => '重置令牌请使用 POST 请求']);
        }
        $token = md5(uuid());
        config('authorization', $token);
        return Response::asJson([
            'code' => 200,
            'msg' => '操作成功',
            'data' => $token,
        ], 200, ['Cache-Control' => 'no-store']);
    }

    public function get(): Response
    {
        return Response::asJson([
            'code' => 200,
            'data' => config('authorization'),
        ], 200, ['Cache-Control' => 'no-store']);
    }
}
