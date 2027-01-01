<?php

declare(strict_types=1);

namespace app\database\model;

use nova\plugin\orm\object\Model;

class AppModel extends Model
{
    public string $name       = ""; // 渠道显示名
    public string $short_name = ""; // URL 短标识
    public string $agent_id   = ""; // 企业微信应用 AgentId（同步后回写，创建时为空）
    public string $secret     = ""; // 企业微信应用 Secret
    public string $token      = ""; // 企业微信回调 Token
    public string $logo       = ""; // 应用图标（data URL 或纯 base64），同步到企微

    /** 这些路径已被系统路由占用，用作短标识时发布请求到不了 */
    private const array RESERVED = ['mcp', 'hook', 'token', 'channel', 'notifications', 'wechat', 'login', 'notify', 'static', 'installer', 'manager', 'index', 'public'];

    /** @return string 错误说明，合法时为空串 */
    public static function slugError(string $slug): string
    {
        if ($slug === '') {
            return '请填写短标识';
        }
        if (!preg_match('/^[A-Za-z0-9_-]{1,64}$/', $slug)) {
            return '短标识只能包含字母、数字、下划线和短横线，最长 64 位';
        }
        return in_array(strtolower($slug), self::RESERVED, true) ? "「{$slug}」是系统保留路径，换一个" : '';
    }

    /** 图标可能是几 MB 的 data URL，列表里只给地址，由浏览器缓存 */
    public function logoUrl(): string
    {
        if ($this->logo === '' || preg_match('#^https?://#i', $this->logo)) {
            return $this->logo;
        }
        return '/notifications/logo?id=' . $this->id . '&v=' . substr(md5($this->logo), 0, 8);
    }

    /** @return array{0: string, 1: string}|null [MIME, 二进制]；只放行位图，SVG 可携带脚本 */
    public function logoImage(): ?array
    {
        $bin = (string)base64_decode(preg_replace('#^data:[^,]*,#', '', trim($this->logo)), true);
        $mime = match (true) {
            str_starts_with($bin, "\x89PNG") => 'image/png',
            str_starts_with($bin, "\xFF\xD8\xFF") => 'image/jpeg',
            str_starts_with($bin, 'GIF8') => 'image/gif',
            str_starts_with($bin, 'RIFF') && substr($bin, 8, 4) === 'WEBP' => 'image/webp',
            default => null,
        };
        return $mime === null ? null : [$mime, $bin];
    }

    public function getUnique(): array
    {
        return ['short_name'];
    }

    public function getSchemaVersion(): int
    {
        return 5;
    }

    public function getUpgradeSql(): array
    {
        return [
            "1_2" => [
                "ALTER TABLE {table} ADD COLUMN `secret` VARCHAR(255) NOT NULL DEFAULT ''",
            ],
            "2_3" => [
                "ALTER TABLE {table} ADD COLUMN `token` VARCHAR(128) NOT NULL DEFAULT ''",
                "ALTER TABLE {table} ADD COLUMN `aes_key` VARCHAR(64) NOT NULL DEFAULT ''",
            ],
            // 单条 ALTER 原子执行：已有重复 short_name 时整体失败，不会留下半升级的表
            "3_4" => [
                "ALTER TABLE {table} MODIFY `short_name` VARCHAR(191) NOT NULL DEFAULT '', ADD UNIQUE KEY `short_name` (`short_name`), DROP INDEX `agent_id`",
            ],
            "4_5" => [
                "ALTER TABLE {table} ADD COLUMN `logo` MEDIUMTEXT NULL",
            ],
        ];
    }
}
