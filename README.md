# 香港航班延误雷达 (HKG Delay Radar)

一个基于 **香港国际机场（HKIA）官方开放数据 API（DATA.GOV.HK）** 构建的个人免费开源项目，用于查询过去 3 个月（91 天滚动窗口）往返香港客运航班的**延误概率**与**延误频率分布**。

> 零后端服务器成本 · 零商业 API 密钥 · 支持 GitHub Actions 每日免费自动更新数据并部署到 GitHub Pages。

## 本次数据快照

- **统计区间**：`2026-10-02` 至 `2026-12-31`（共 91 个完整日）
- **总记录数**：**79,110** 架次真实客运航班（出发 39,559 / 抵达 39,551）
- **覆盖范围**：150 个国内外机场、77 家航空公司、690 条出发定期航班、719 条抵达定期航班
- **整体 ≥15 分钟延误率**：香港出发 **21.2%** ｜ 抵达香港 **19.8%**

## 核心功能

1. **航向与延误标准全局切换**
   - 支持一键切换 **往返 HKG / 香港出发 / 抵达香港**
   - 支持切换延误阈值：**≥15 分钟**（民航通行 OTP 标准）、**≥30 分钟**、**≥60 分钟**，所有 KPI、图表和榜单实时联动
2. **数据总览**
   - 核心指标卡片（延误概率、准点率、延误航班平均晚点时长、取消率）
   - **高延误率出发 Top 6 & 抵达 Top 6** 速览
   - 过去 3 个月 **每日延误频率走势图**（含峰值日标记与均值参考线）
   - **24 小时时段延误分布** & **星期延误规律** & **高延误航线 Top 8**
3. **高延误率航班排行 & 查询**
   - 按延误概率、平均延误时长、严重延误（≥60 分）、取消率、执飞班次多维排序
   - 可调**最少执飞班次门槛**（≥5 / ≥10 / ≥20 / ≥30 / ≥60 班），过滤偶发包机噪音
   - 支持搜航班号（**含共享代码**）、城市中文/英文/IATA 机场码、航空公司中文/代码、区域筛选
   - 每行内置 **近 30 天运行状态条**，并支持一键**导出 CSV**
4. **单航班 91 天详情抽屉**
   - 完整延误概率与分位指标（`≥15/30/60m`、均值、中位数、P90、最大值、取消率）
   - 延迟时长分布直方图 + **完整 91 天每日热力日历** + 最近 18 条运行记录
   - 自动关联同航司同航线的对应进/出港航班，方便观察连锁延误（如 `TG 638 ↔ TG 639`）
   - 常用登机口 / 行李转盘统计
5. **航线与航司对比**
   - 按目的地/出发地机场或按航空公司聚合排行，含出发/抵达双向对比与 Top 15 横向柱状图

## 数据来源与口径

- 官方接口：`https://www.hongkongairport.com/flightinfo-rest/rest/flights/past?date=YYYY-MM-DD&lang=en&cargo=false&arrival=true|false`
- **延误计算**：
  - 出发航班：`Dep HH:MM` − 计划起飞时间
  - 抵达航班：`At gate HH:MM` − 计划抵达时间
  - 跨日航班自动依据括号内 `(DD/MM/YYYY)` 精确计算跨午夜日期
- **去重策略**：仅以 `flight[0]` 实际执飞航班计入统计总量，共享代码仅用于搜索与详情展示。

## 本地运行与更新数据

需要 Node.js 18+（本项目已在 Node v26 下验证）。

```bash
# 1. 安装依赖
npm install

# 2. 从 HKIA 官方开放 API 抓取最新 90+ 天数据（生成 public/data/*.json）
npm run fetch-data

# 强制忽略本地缓存全部重拉：
npm run fetch-data:refresh

# 3. 本地开发预览
npm run dev

# 4. 构建纯静态产物（输出到 dist/）
npm run build
npm run preview
```

## 免费部署与每日自动更新（GitHub Pages）

由于香港机场 API 未返回 CORS 响应头，浏览器无法直接跨域请求。本项目已内置 `.github/workflows/update-data.yml`：

1. 将仓库推送到 GitHub（`main` 分支）
2. 进入仓库 **Settings → Pages → Build and deployment → Source**，选择 **GitHub Actions**
3. 工作流会在每天 **香港时间 10:30** 自动抓取最新 90+ 天航班数据、重新构建并部署到 GitHub Pages（也可以手动触发 `workflow_dispatch`）

## 目录结构

```text
├── .github/workflows/update-data.yml  # 每日自动抓数据 + 部署 Pages
├── scripts/fetch-hkia-data.mjs        # 零依赖 HKIA 数据抓取与聚合脚本
├── public/data/
│   ├── summary.json                   # 首屏聚合数据（约 837 KB，gzip 后更小）
│   └── flights-detail.json            # 单航班 91 天热力图明细（懒加载）
├── src/
│   ├── data/airports.ts               # 150 个机场中文/英文/区域映射
│   ├── data/airlines.ts               # 77 家航司中文/英文/IATA 映射
│   ├── components/                    # Header / Overview / Flights / Routes / Drawer / About
│   ├── utils/format.ts                # 延误计算、配色、CSV 导出工具
│   └── App.tsx
└── package.json
```

## 免责声明

本项目为个人非商业学习与出行参考项目，历史状态数据源自香港机场管理局公开接口，实际航班运行受天气、流量管制、机务调配等因素影响，请以航空公司与机场官方最新公告为准。
