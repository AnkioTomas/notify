<?php

declare(strict_types=1);

namespace app\database\dao;

use app\database\model\NotificationModel;
use nova\plugin\orm\object\Dao;

use function nova\framework\uuid;

class NotificationDao extends Dao
{
    /**
     * 发布通知（DTO 风格）
     */
    public function post(NotificationModel $notificationModel): NotificationModel
    {
        $notificationModel->short_url = $this->ensureShortUrl();
        $notificationModel->id = $this->insertModel($notificationModel);

        $this->delete()->where(["t < ".(time() - 3600 * 24 * 7)])->commit();

        return $notificationModel;
    }

    public function getByShortUrl(string $url): ?NotificationModel
    {
        return $this->find(null, ['short_url' => $url]);
    }

    /**
     * 后台分页列表（按发布时间倒序），附带各级别、各天的计数。
     * 通知只保留 7 天，先取轻量索引在内存里筛选和计数，保证列表与计数口径一致。
     *
     * @return array{total: int, data: NotificationModel[], stats: array}
     */
    public function paginateLatest(int $page, int $pageSize, int $appId = 0, string $priority = '', string $keyword = '', string $day = ''): array
    {
        $page = max(1, $page);
        $pageSize = max(1, min(50, $pageSize));

        $where = [];
        if ($appId > 0) {
            $where['app'] = $appId;
        }
        if ($keyword !== '') {
            $where[] = "(title LIKE '%:kw1%' OR message LIKE '%:kw2%')";
            $where[':kw1'] = $keyword;
            $where[':kw2'] = $keyword;
        }
        $index = $this->select('id', 't', 'priority')->where($where)->orderBy('t')->orderBy('id')->commit(object: false);

        $byPriority = array_fill_keys(array_keys(NotificationModel::PRIORITY_EMOJI), 0);
        $byDay = array_fill_keys(self::recentDays(), ['count' => 0, 'error' => 0]);
        $ids = [];
        foreach ($index as $row) {
            $level = NotificationModel::level((string)$row['priority']);
            $date = date('Y-m-d', (int)$row['t']);
            $levelHit = $priority === '' || $priority === $level;
            $dayHit = $day === '' || $day === $date;

            // 每一组计数忽略自身的筛选条件，切换前就能看到各组有多少
            if ($dayHit) {
                $byPriority[$level]++;
            }
            if ($levelHit) {
                $byDay[$date] ??= ['count' => 0, 'error' => 0];
                $byDay[$date]['count']++;
                $byDay[$date]['error'] += $level === 'error' ? 1 : 0;
            }
            if ($levelHit && $dayHit) {
                $ids[] = (int)$row['id'];
            }
        }

        $pageIds = array_slice($ids, ($page - 1) * $pageSize, $pageSize);
        $data = $pageIds === [] ? [] : $this->select()
            ->where(['id IN (:ids)', ':ids' => $pageIds])
            ->orderBy('t')->orderBy('id')
            ->commit();

        return [
            'total' => count($ids),
            'data'  => $data,
            'stats' => ['today' => date('Y-m-d'), 'priority' => $byPriority, 'days' => $byDay],
        ];
    }

    /**
     * 各渠道的通知总数、最近时间和近 7 天每日条数。
     *
     * @return array<int, array{count: int, last: int, days: list<int>}>
     */
    public function statsByApp(): array
    {
        $empty = array_fill_keys(self::recentDays(), 0);
        $stats = [];
        foreach ($this->select('app', 't')->commit(object: false) as $row) {
            $app = (int)$row['app'];
            $t = (int)$row['t'];
            $date = date('Y-m-d', $t);
            $stats[$app] ??= ['count' => 0, 'last' => 0, 'days' => $empty];
            $stats[$app]['count']++;
            $stats[$app]['last'] = max($stats[$app]['last'], $t);
            if (isset($empty[$date])) {
                $stats[$app]['days'][$date]++;
            }
        }
        foreach ($stats as &$item) {
            $item['days'] = array_values($item['days']);
        }
        return $stats;
    }

    /** @return list<string> 近 7 天日期，从早到晚 */
    private static function recentDays(): array
    {
        return array_map(fn (int $ago) => date('Y-m-d', strtotime("-{$ago} day")), range(6, 0));
    }

    private function ensureShortUrl(): string
    {
        $shortUrl = substr(md5(uuid()), 8, 6);
        if ($this->getByShortUrl($shortUrl) !== null) {
            return $this->ensureShortUrl();
        }
        return $shortUrl;
    }

    public function removeByApp(int $app): void
    {
        $this->delete()->where(["app" => $app])->commit();
    }
}
