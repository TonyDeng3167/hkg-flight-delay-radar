import { Database, RefreshCw, ShieldCheck, Github, Calculator, ExternalLink } from 'lucide-react';
import type { SummaryData } from '../types';

export function AboutTab({ meta }: { meta: SummaryData['meta'] }) {
  const genDate = new Date(meta.generatedAt).toLocaleString('zh-CN', {
    timeZone: 'Asia/Hong_Kong',
    hour12: false,
  });

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="rounded-2xl bg-white p-6 sm:p-8 border border-slate-200/80 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center">
            <Database className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900">数据来源与项目说明</h2>
            <p className="text-sm text-slate-500">100% 免费、开源友好、无须商业 API 密钥的个人项目</p>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-4">
            <div className="text-xs font-medium text-slate-500">官方开放数据源</div>
            <div className="mt-1 font-semibold text-slate-900">
              香港国际机场（HKIA）历史航班 REST API
            </div>
            <a
              href="https://data.gov.hk/en-data/dataset/aahk-team1-flight-info"
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-sky-700 hover:underline"
            >
              前往 DATA.GOV.HK 数据集页面
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-4">
            <div className="text-xs font-medium text-slate-500">本次快照统计</div>
            <div className="mt-1 font-semibold text-slate-900 tabular-nums">
              {meta.dateStart} 至 {meta.dateEnd}（{meta.daysCount} 天）
            </div>
            <div className="mt-1 text-xs text-slate-600 tabular-nums">
              共 {meta.totalRecords.toLocaleString()} 条客运航班记录 · 更新于 {genDate} (HKT)
            </div>
            <div className="mt-2 text-[11px] text-slate-500">
              机场坐标/海拔/ICAO 档案来源：OurAirports（Public Domain）
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-2xl bg-white p-6 sm:p-8 border border-slate-200/80 shadow-xs space-y-5">
        <div className="flex items-center gap-2.5">
          <Calculator className="h-5 w-5 text-sky-700" />
          <h3 className="text-base font-bold text-slate-900">统计口径与延误计算方法</h3>
        </div>

        <ul className="space-y-3 text-sm text-slate-700 leading-relaxed list-disc pl-5">
          <li>
            <strong>延误时间定义：</strong>
            出发航班以 HKIA 公布的 <code className="px-1.5 py-0.5 rounded bg-slate-100 font-mono text-xs">Dep HH:MM</code> 减去计划起飞时间；
            抵达航班以 <code className="px-1.5 py-0.5 rounded bg-slate-100 font-mono text-xs">At gate HH:MM</code> 减去计划抵达时间。跨午夜日期自动依据括号内 <code className="px-1.5 py-0.5 rounded bg-slate-100 font-mono text-xs">(DD/MM/YYYY)</code> 精确换算。
          </li>
          <li>
            <strong>延误概率：</strong>
            以民航通行 OTP（On-Time Performance）标准默认按 <strong>延误 ≥ 15 分钟</strong> 计算，页面顶部也可一键切换为 <strong>≥ 30 分钟</strong> 或 <strong>≥ 60 分钟</strong>。分母为已执飞（含延误与提前）的有效班次，取消班次单独统计。
          </li>
          <li>
            <strong>代码共享去重：</strong>
            每班次仅以实际执飞航班（API 中 <code className="px-1.5 py-0.5 rounded bg-slate-100 font-mono text-xs">flight[0]</code>）计入航线与总量，避免重复计算；在“高延误航班”搜索框中输入共享代码航班号同样可检索到对应的实际执飞航班。
          </li>
          <li>
            <strong>小样本过滤：</strong>
            榜单默认仅展示区间内执飞 ≥ 20 班的定期航班，避免包机或临时航班因单次延误出现“100% 延误率”的误导；你也可以手动调整为 ≥5 / ≥10 / ≥30 / ≥60 班。
          </li>
          <li>
            <strong>仅含客运航班：</strong>
            抓取时指定 <code className="px-1.5 py-0.5 rounded bg-slate-100 font-mono text-xs">cargo=false</code>，不包含纯货运航班。
          </li>
        </ul>
      </div>

      <div className="rounded-2xl bg-white p-6 sm:p-8 border border-slate-200/80 shadow-xs space-y-4">
        <div className="flex items-center gap-2.5">
          <RefreshCw className="h-5 w-5 text-emerald-700" />
          <h3 className="text-base font-bold text-slate-900">如何免费自动每日更新？</h3>
        </div>
        <p className="text-sm text-slate-700 leading-relaxed">
          由于香港机场 API 未开启浏览器 CORS，本项目采用<strong>零服务器成本的静态预聚合架构</strong>：
        </p>
        <div className="rounded-xl bg-slate-900 text-slate-100 p-4 font-mono text-xs overflow-x-auto leading-relaxed">
          <div className="text-slate-400"># 1. 本地一键更新最新 90 天开放数据</div>
          <div>npm run fetch-data</div>
          <div className="mt-2 text-slate-400"># 2. 构建纯静态站点（可免费部署至 GitHub Pages / Cloudflare Pages / Vercel）</div>
          <div>npm run build</div>
        </div>
        <div className="flex items-start gap-2.5 rounded-xl bg-emerald-50 border border-emerald-200/70 p-4 text-xs text-emerald-900">
          <Github className="h-4 w-4 shrink-0 mt-0.5" />
          <span>
            仓库内已附带 <code className="font-mono font-semibold">.github/workflows/update-data.yml</code>：推送至 GitHub 并开启 Pages 后，每天香港时间 10:30 自动抓取最新数据并重新部署，完全免费、免维护。
          </span>
        </div>
      </div>

      <div className="flex items-start gap-2.5 text-xs text-slate-500 px-1">
        <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-slate-400" />
        <p>
          免责声明：本项目为个人非商业学习与出行参考工具，所有历史航班状态均源自香港机场管理局公开接口，实际起降与延误受天气、空域管制等实时因素影响，出行前请以航司与机场官方通知为准。
        </p>
      </div>
    </div>
  );
}
