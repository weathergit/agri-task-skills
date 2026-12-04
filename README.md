# 农事任务智能问答 Skills

把 APP「选择任务」页面里的六类农事任务改造成**聊天式主动问答**：农户不用手动填表，说话或点快捷选项即可逐项补全信息，智能体输出可直接写入表单的结构化 JSON。

覆盖任务：播种（sowing）、打药（spraying）、除草（weeding）、施肥（fertilizing）、灌溉（irrigation）、收获（harvest）。

## 在线 Demo

公开演示页：**https://weathergit.github.io/agri-task-skills/**

- 点击「▶ 一键演示」自动播放一次完整打药记录；也可以点右上角任务卡片，自己像农户一样回答。
- 试试口语说法：「3亩」「昨天」「30克」「一壶水」「水泵60方一小时，浇了4小时，3亩地」「3600斤」「1块5一斤」。
- 确认卡出现后可说「保存」，或说「改用药量」「改兑水量」做定点纠错。
- 右侧同步显示表单填充进度与最终 JSON；点「复制 JSON」可带走结果。

Demo 是纯前端规则引擎，字段、分支和安全提示来自本仓库的 7 个 Skill，不调用真实大模型、不上传任何数据。源码见 `index.html` / `styles.css` / `app.js`，直接用浏览器打开 `index.html` 也能运行。

## 主要能力

- **一问一答**：每次只问一个问题，先必填后选填，语音优先、快捷按钮兜底。
- **口语归一化**：「一袋肥」「前两天」「4 级风」「60 方/小时」等说法自动换算并向农户复述确认。
- **分支追问**：人工/化学除草、矿物/有机肥料、无人机飞防、有水表/无水表灌溉等场景走不同字段链。
- **不编造**：不知道的选填字段写 `null` 并记入 `meta.unknown_fields`；估算值记入 `meta.estimated_fields`。
- **安全提示**：大风/雨天施药、草甘膦漂移、未腐熟粪肥、秸秆禁烧等内置提醒。
- **断点续填与纠错**：草稿保存在会话状态；说「改用药量」只重问该项及联动字段。
- **提交前校验**：数值范围、日期合理性、枚举值、亩产/总产一致性统一校验。

## 目录结构

```text
.
├── agri-task-agent/                 # 主控技能：识别任务、采集公共字段、调度、校验、确认、写表
│   ├── SKILL.md
│   ├── assets/
│   │   ├── task-catalog.json        # 六类任务机器可读目录（别名、必填项、快捷选项）
│   │   ├── example_record.json      # 完整示例记录
│   │   └── test_records.json        # 六类任务样例记录
│   ├── references/
│   │   ├── common-fields.md         # 公共字段字典与问法
│   │   ├── conversation-patterns.md # 话术模板、模糊回答、纠错、断点续填
│   │   ├── data-schema.md           # JSON 结构、字段字典、校验规则
│   │   └── test-conversations.md    # 6 组模拟农户对话验收用例
│   └── scripts/
│       ├── validate_record.py       # 提交前整单校验（CLI）
│       └── test_skills.py           # 技能包自动化测试（CLI）
├── agri-task-sowing/                # 播种：15 项字段
├── agri-task-spraying/              # 打药：18 项字段
├── agri-task-weeding/               # 除草：18 项字段
├── agri-task-fertilizing/           # 施肥：16 项字段
├── agri-task-irrigation/            # 灌溉：13 项字段
└── agri-task-harvest/               # 收获：19 项字段
```

每个专项技能只有一个 `SKILL.md`，包含字段清单、追问顺序、分支逻辑、口语归一化、照片引导和确认话术；主控技能通过 `task-catalog.json` 中的 `skill_path` 路由到对应文件。

## 安装

- **WorkBuddy 项目级**：把 7 个 `agri-task-*` 文件夹复制到工作区的 `.workbuddy/skills/` 下。
- **WorkBuddy 全局**：复制到 `~/.workbuddy/skills/` 下，所有项目可用。
- **其他智能体框架**：把每个 `SKILL.md` 作为对应任务的提示模块加载；用 `task-catalog.json` 做任务识别与快捷选项；提交前调用 `validate_record.py`。

无需安装依赖，Python 3 标准库即可运行脚本。

## 工作流程

1. 识别任务类型（无法归类时给出六个快捷选项，不猜测）。
2. 采集公共字段：地块 → 面积 → 日期 → 作物 → 操作人 → 天气。
3. 按任务加载专项技能，逐项追问详细字段。
4. 每答一题即时校验，提交前整单校验。
5. 输出确认卡，农户说「保存」或「改某一项」。
6. 输出结构化 JSON，由 APP 写入表单。

## 与 APP 集成

输入上下文可包含 `user_id`、`current_date`、`last_plot`、`last_crop`、`task_type`、`location`。每轮回复除文本外建议附带 `quick_replies` 数组，选项来自任务目录和专项技能。

输出 JSON 分四段，字段键即表单字段名，APP 按 `common` / `task_data` 两级映射即可：

```json
{
  "task_type": "spraying",
  "common": {
    "plot_id": "东头地块",
    "plot_area_mu": 3,
    "work_date": "2026-12-03",
    "crop_name": "水稻",
    "operator_name": "本人"
  },
  "task_data": {
    "target_name": "稻飞虱",
    "pesticide_name": "吡虫啉",
    "dosage_per_mu": 30,
    "dosage_unit": "g",
    "water_volume_l_mu": 40,
    "application_method": "背负式喷雾"
  },
  "meta": {
    "status": "saved",
    "record_id": "REC-20261203-0001",
    "unknown_fields": [],
    "estimated_fields": [],
    "warnings": []
  }
}
```

`meta.status` 为 `draft` 表示采集中，`saved` 表示已写表。完整字段字典见 `agri-task-agent/references/data-schema.md`。

## 测试

自动化测试（目录与 frontmatter、必填字段三处一致性、字段字典覆盖、六类样例正例、校验脚本负例、话术与安全提示）：

```bash
python agri-task-agent/scripts/test_skills.py
# 当前结果：通过 120 项，失败 0 项；退出码 0 表示全部通过
```

校验单条记录：

```bash
python agri-task-agent/scripts/validate_record.py agri-task-agent/assets/example_record.json
# 输出 {"valid": true, "errors": [], "warnings": [...]}；退出码 1 表示校验失败
```

人工验收：把 `agri-task-agent/references/test-conversations.md` 中的农户话术逐句粘进聊天窗口，对照每轮「应做 / 预期写入字段」检查。

## 字段维护约定

新增或修改字段时，必须同步更新四个地方，然后重跑测试脚本：

1. 对应专项技能的 `SKILL.md` 字段表格
2. `agri-task-agent/assets/task-catalog.json` 的 `required_task_keys`
3. `agri-task-agent/scripts/validate_record.py` 的 `TASK_REQUIRED`
4. `agri-task-agent/references/data-schema.md` 的字段速查

更新样例时同步修改 `assets/test_records.json`；对话话术变动时同步修改 `references/conversation-patterns.md` 与 `references/test-conversations.md`。
