<?php

declare(strict_types=1);

namespace app\controller\manager;

use app\database\dao\AppDao;
use app\database\model\AppModel;
use app\utils\WechatException;
use app\utils\WorkWechatAdmin;
use nova\framework\http\Response;
use nova\plugin\cookie\Session;

class Channel extends BaseController
{
    public function list(): Response
    {
        $where = [];

        $page = (int)$this->request->get("page", 1);
        $size = (int)$this->request->get("pageSize", 10);

        $result = AppDao::getInstance()->getAll([], $where, $page, $size, "id");
        $total = $result['total'];
        $rows = $result['data'] ?: [];

        return Response::asJson([
            'code'  => 200,
            'count' => $total,
            'data'  => $rows,
        ]);
    }

    public function del(): Response
    {
        $id = (int)$this->request->post("id", 0);
        $key = (string)$this->request->post("key", '');
        $dao = AppDao::getInstance();
        $app = $dao->id($id);
        if ($app === null) {
            return Response::asJson(['code' => 404, 'msg' => '渠道不存在']);
        }

        // 已绑定企业微信应用时，必须带扫码会话并先删远端，避免本地删了远端残留
        if ($app->agent_id !== '') {
            if ($key === '') {
                return Response::asJson(['code' => self::WECOM_LOGIN_REQUIRED, 'msg' => '请先扫码登录企业微信管理后台']);
            }
            // 删远端要跑 curl，先放掉 session，别跟 sync 一样在 JSON 后再写缓存
            Session::getInstance()->close();
            try {
                $remote = WorkWechatAdmin::findApp($key, $app->agent_id);
                if ($remote !== null) {
                    WorkWechatAdmin::deleteApp($key, $remote['app_id'], $remote['agent_id']);
                }
            } catch (WechatException $e) {
                $msg = $e->getMessage();
                $code = (str_contains($msg, '会话') || str_contains($msg, '扫码') || str_contains($msg, '登录')) ? self::WECOM_LOGIN_REQUIRED : 500;

                return Response::asJson(['code' => $code, 'msg' => '企业微信应用删除失败：' . $msg]);
            }
        }

        $dao->remove($id);

        return Response::asJson([
            'code' => 200,
            'msg'  => '删除成功',
        ]);
    }

    /** 新建或编辑。没提交的字段保持原值，agent_id 只允许同步回写 */
    public function edit(): Response
    {
        if (!$this->request->isPost()) {
            return Response::asJson(['code' => 400, 'msg' => '请求方式错误']);
        }
        $dao = AppDao::getInstance();
        $post = $this->request->post();
        $id = (int)$this->input($post, 'id', '0');

        $app = $id > 0 ? $dao->id($id) : new AppModel();
        if ($app === null) {
            return Response::asJson(['code' => 404, 'msg' => '渠道不存在']);
        }

        $slug = $this->input($post, 'short_name', $app->short_name);
        // 老渠道的短标识可能不符合现在的规则，只校验新填的
        if ($id <= 0 || $slug !== $app->short_name) {
            $error = AppModel::slugError($slug);
            if ($error !== '') {
                return Response::asJson(['code' => 400, 'msg' => $error, 'field' => 'short_name']);
            }
            $owner = $dao->shortName($slug);
            if ($owner !== null && $owner->id !== $app->id) {
                return Response::asJson(['code' => 400, 'msg' => "短标识 {$slug} 已被渠道「{$owner->name}」使用", 'field' => 'short_name']);
            }
        }
        $app->short_name = $slug;

        $app->name = $this->input($post, 'name', $app->name);
        if ($app->name === '' && ($id <= 0 || isset($post['name']))) {
            return Response::asJson(['code' => 400, 'msg' => '请填写名称', 'field' => 'name']);
        }
        $app->secret = $this->input($post, 'secret', $app->secret);
        $app->token = $this->input($post, 'token', $app->token);

        $logo = $this->input($post, 'logo');
        if ($logo !== '' && $logo !== $app->logo) {
            $app->logo = $logo;
            if (strlen($logo) > 3 * 1024 * 1024 || (!preg_match('#^https?://#i', $logo) && $app->logoImage() === null)) {
                return Response::asJson(['code' => 400, 'msg' => '图标需为 2MB 以内的 PNG、JPG、GIF 或 WebP 图片']);
            }
        }

        if ($id > 0) {
            $dao->updateModel($app);
        } else {
            $app->id = $dao->insertModel($app);
        }
        return Response::asJson([
            'code' => 200,
            'msg' => '操作成功',
            'data' => ['id' => $app->id],
        ]);
    }
}
