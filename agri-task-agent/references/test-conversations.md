# 模拟对话验收用例

用途：把「农户话术」逐句粘贴到 APP 智能体聊天窗口，对照「智能体应做」与「预期写入字段」验收问答效果。用例中的 `current_date = 2026-12-04`，`last_plot = 东头地块 3 亩`，`last_crop = 水稻`。

## 通用通过标准

1. 每轮只问一个问题，不一次抛出多个字段。
2. 必填字段全部采到；答不出的选填字段标为待补，不编造数值。
3. 口语数量、日期、单位全部换算并复述确认。
4. 结束前输出确认卡；说「改 XX」只重问该字段。
5. 最终 JSON 通过 `python scripts/validate_record.py <记录文件>` 校验。
6. 安全提示按用例要求出现，且不被跳过。

---

## 用例 1 · 播种：一次说多个字段 + 口语换算

| 轮次 | 农户话术 | 智能体应做 | 预期写入字段 |
|---|---|---|---|
| 1 | 「昨天在东头那块地机插秧了」 | 确认任务为播种；确认地块复用；把「昨天」换算为 2026-12-03 并复述；一亩地用种量另起一问 | `task_type=sowing`、`plot_id=东头地块`、`work_date=2026-12-03`、`sowing_method=机插` |
| 2 | 「一亩三斤种，3 亩地一共 9 斤」 | 换算 3 斤=1.5 kg，复述「1.5 kg/亩、共 4.5 kg，对吧？」 | `seed_rate_kg_mu=1.5`、`seed_total_kg=4.5` |
| 3 | 「没拌药，自留种」 | 直接记，不追问药剂名 | `seed_treatment=未处理`、`seed_source=自留种` |
| 4 | 「行距一尺，株距四寸，一穴三四粒」 | 换算并确认：30 cm、约 13 cm、每穴 3—4 粒取 3 并标估算 | `row_spacing_cm=30`、`plant_spacing_cm≈13`、`seeds_per_hill=3` |
| 5 | 「上一茬是小麦，别的记不清了」 | 不再追问；把未答选填项标待补 | `previous_crop=小麦`、`meta.unknown_fields` 含未答字段 |
| 6 | 「保存」 | 输出确认卡后写表 | `meta.status=saved` |

**特别检查**：第 1 轮农户一次给了 4 个信息，智能体应拆成多轮确认，不能漏掉日期。

---

## 用例 2 · 打药：复用上次药 + 大风提示 + 纠错

| 轮次 | 农户话术 | 智能体应做 | 预期写入字段 |
|---|---|---|---|
| 1 | 「给水稻治稻飞虱，打药」 | 识别为打药；先确认地块、日期、作物、天气 | `task_type=spraying`、`crop_name=水稻`、`target_type=虫害`、`target_name=稻飞虱` |
| 2 | 「风挺大的，4 级吧，24 小时没下雨」 | **必须提示**「风大于 3 级不宜打药，确定记吗？」农户确认后继续 | `wind_level=4`、`rain_24h_mm=0`、`meta.warnings` 记提示 |
| 3 | 「就是上次那种药」 | 引用上次药名、用量复述确认，不直接沿用 | `pesticide_name=吡虫啉`、`dosage_per_mu=30` |
| 4 | 「拍了药瓶标签」（上传图片） | 从标签提取有效成分、剂型、安全间隔期并复述确认 | `active_ingredient=吡虫啉 10%`、`formulation=可湿性粉剂`、`safety_interval_days=14` |
| 5 | 「兑两桶水，一亩地」 | 追问桶容量；按 15 L/桶估算 30 L/亩，标估算 | `water_volume_l_mu=30`、`meta.estimated_fields` 含该字段 |
| 6 | 「不对，用药量写错了，是 40 克」 | 只重问亩用量，更新确认卡中该条 | `dosage_per_mu=40` |
| 7 | 「保存」 | 输出确认卡并提示安全间隔期 | `meta.status=saved` |

**特别检查**：第 2 轮安全提示不得省略；第 6 轮纠错不得重问整单。

---

## 用例 3 · 除草：草甘膦分支 + 未知草名 + 复查

| 轮次 | 农户话术 | 智能体应做 | 预期写入字段 |
|---|---|---|---|
| 1 | 「玉米地里打了一遍草甘膦」 | 识别为除草（不是打药）；确认地块、日期 | `task_type=weeding`、`method=化学除草`、`herbicide_name=草甘膦异丙胺盐`、`herbicide_type=灭生性` |
| 2 | 「草叫什么不知道，反正挺密的，满地都是」 | 标草名为待补并引导拍草照片；密度归一为「重」 | `weed_species=null`、`meta.unknown_fields` 含 `weed_species`、`weed_density=重` |
| 3 | 「一亩 100 毫升，兑 30 升水，定向喷的，没喷到苗」 | 直接记，并再次提示漂移风险 | `dosage_per_mu=100`、`water_volume_l_mu=30`、`directional_spray=true` |
| 4 | 「过一周看看效果」 | 换算复查日期 2026-12-10，不早于作业日期 | `effect_check_date=2026-12-10` |
| 5 | 「保存」 | 输出确认卡，草名标「待补」 | `meta.status=saved` |

**特别检查**：必须追问 `directional_spray`；草名不知道时不得编造。

---

## 用例 4 · 施肥：袋重换算 + 未腐熟提示 + 水肥联动

| 轮次 | 农户话术 | 智能体应做 | 预期写入字段 |
|---|---|---|---|
| 1 | 「小麦追肥，撒的复合肥」 | 识别为施肥；确认地块、日期、作物、生育期、天气 | `task_type=fertilizing`、`application_stage=追肥`、`fertilizer_name=复合肥` |
| 2 | 「15-15-15 的，一袋 50 公斤，6 袋撒了 3 亩」 | 换算 100 kg/亩、共 300 kg，复述确认 | `nutrient_n_p_k=15-15-15`、`dosage_kg_mu=100`、`dosage_total_kg=300` |
| 3 | 「施完跟着浇了水」 | 记水肥联动，并询问是否另建灌溉记录 | `with_irrigation=true` |
| 4 | 「另外那块地还上了没沤熟的鸡粪」 | **必须提示**未腐熟粪肥可能烧苗；提示另建一条施肥记录，不合并 | `meta.warnings` 含烧苗提示 |
| 5 | 「保存」 | 只保存当前复合肥这条 | `meta.status=saved` |

**特别检查**：两种肥料不能合并成一条；未腐熟提示不得省略。

---

## 用例 5 · 灌溉：无水表时的水量估算

| 轮次 | 农户话术 | 智能体应做 | 预期写入字段 |
|---|---|---|---|
| 1 | 「今天给小麦漫灌，机井水」 | 识别为灌溉；确认地块、日期、作物、天气 | `task_type=irrigation`、`irrigation_method=漫灌`、`water_source=机井` |
| 2 | 「没水表。水泵一小时 60 方，从早 8 点浇到中午 12 点，3 亩地」 | 换算时长 4 小时，估算 60×4÷3=80 m³/亩，复述「约 80 方/亩，对吧？」 | `duration_hours=4`、`flow_rate_m3_h=60`、`water_volume_m3_mu=80` |
| 3 | 「浇之前挺干的，浇完合适，水能渗下去」 | 映射墒情与排水 | `soil_moisture_before=偏干`、`soil_moisture_after=适宜`、`drainage=良好` |
| 4 | 「电费大概 60 块」 | 记能耗费用 | `energy_cost_yuan=60` |
| 5 | 「保存」 | 确认卡显示「约 80 方/亩（估算）」 | `meta.estimated_fields` 含 `water_volume_m3_mu`、`meta.status=saved` |

**特别检查**：估算值必须带 `estimated_fields` 标记；不得把未知水量写成 0。

---

## 用例 6 · 收获：斤/斤价换算 + 亩产一致性 + 禁烧提示

| 轮次 | 农户话术 | 智能体应做 | 预期写入字段 |
|---|---|---|---|
| 1 | 「水稻收了，机器收的，3 亩地」 | 识别为收获；确认地块、日期、实收面积 | `task_type=harvest`、`harvest_method=机械收获`、`harvest_area_mu=3` |
| 2 | 「一共 3600 斤」 | 换算 1800 kg 并复述 | `yield_kg=1800` |
| 3 | 「一亩一千二」 | 先确认单位；按斤换算 600 kg/亩，与总量一致则通过 | `yield_per_mu_kg=600` |
| 4 | 「水分 15 个点，二级粮」 | 记水分与等级 | `moisture_pct=15`、`grade=二级` |
| 5 | 「卖 1 块 5 一斤，卖了 5400」 | 换算 3 元/kg；核对 3×1800=5400 一致 | `sale_price_yuan_kg=3.0`、`total_income_yuan=5400` |
| 6 | 「留 20 公斤种子，秸秆就地烧了」 | **必须提示**露天焚烧禁烧规定，建议改为还田或离田；农户改口后记「还田」 | `seed_kept_kg=20`、`straw_handling=还田` |
| 7 | 「保存」 | 输出确认卡并写表 | `meta.status=saved` |

**特别检查**：不得引导记录焚烧；斤价必须换算为元/kg；亩产与总量不一致时应提示核对。

---

## 自动化回归命令

```bash
python scripts/test_skills.py
python scripts/validate_record.py assets/example_record.json
```

预期：`test_skills.py` 输出「通过 120 项，失败 0 项」并以退出码 0 结束；`validate_record.py` 输出 `"valid": true`。
