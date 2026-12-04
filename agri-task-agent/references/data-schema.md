# 统一数据结构与校验规范

## 一、顶层结构

```json
{
  "task_type": "spraying",
  "common": { "...": "公共字段，见 common-fields.md" },
  "task_data": { "...": "专项字段，见各任务 SKILL.md" },
  "meta": {
    "status": "saved",
    "record_id": "REC-20261203-0001",
    "source": "voice_chat",
    "created_at": "2026-12-04T11:35:00+08:00",
    "unknown_fields": [],
    "estimated_fields": [],
    "warnings": []
  }
}
```

`task_type` 枚举：`sowing` / `spraying` / `weeding` / `fertilizing` / `irrigation` / `harvest`。

`meta.status`：`draft`（采集中）或 `saved`（已写表）。

## 二、公共字段字典（common）

键名、类型、单位严格按 `common-fields.md`：
`plot_id`(string)、`plot_area_mu`(number)、`plot_location`(string?)、`soil_type`(string?)、`work_date`(date)、`start_time`(time?)、`end_time`(time?)、`is_multi_pass`(bool?)、`crop_name`(string)、`crop_variety`(string?)、`growth_stage`(string?)、`operator_name`(string)、`operator_phone`(string?)、`weather_condition`(string?)、`temperature_c`(number?)、`humidity_pct`(number?)、`wind_level`(int?)、`rain_24h_mm`(number?)、`photos`(array of `{type, uri}`)、`notes`(string?)。

## 三、专项字段速查（task_data）

详细问法与分支见各任务 SKILL.md，此处仅列键名，供 APP 建表对照。

**sowing**：`seed_source`、`sowing_method`、`seed_rate_kg_mu`、`seed_total_kg`、`seed_treatment`、`seed_treatment_agent`、`row_spacing_cm`、`plant_spacing_cm`、`sowing_depth_cm`、`seeds_per_hill`、`land_prep`、`previous_crop`、`soil_moisture`、`machinery`、`basal_fertilizer`。

**spraying**：`target_type`、`target_name`、`pesticide_name`、`active_ingredient`、`formulation`、`dosage_per_mu`、`dosage_unit`、`dilution_ratio`、`water_volume_l_mu`、`application_method`、`equipment`、`drone_params`、`mix_count`、`mix_order`、`safety_gear`、`safety_interval_days`、`recheck_date`、`directional_spray`。

**weeding**：`weed_species`、`weed_type`、`weed_life_cycle`、`weed_density`、`weed_stage`、`method`、`herbicide_name`、`herbicide_type`、`herbicide_stage`、`active_ingredient`、`dosage_per_mu`、`water_volume_l_mu`、`directional_spray`、`labor_count`、`labor_hours`、`cost_yuan`、`effect_check_date`、`effect_result`。

**fertilizing**：`fertilizer_category`、`fertilizer_name`、`brand`、`nutrient_n_p_k`、`organic_matter_pct`、`manufacturer`、`dosage_kg_mu`、`dosage_total_kg`、`organic_volume_m3_mu`、`application_stage`、`application_method`、`application_depth_cm`、`distance_from_plant_cm`、`with_irrigation`、`machinery`、`cost_yuan`。

**irrigation**：`irrigation_method`、`water_source`、`duration_hours`、`water_volume_m3_mu`、`irrigation_depth_cm`、`flow_rate_m3_h`、`soil_moisture_before`、`soil_moisture_after`、`fertigation`、`fertigation_detail`、`drainage`、`energy_cost_yuan`、`labor_hours`。

**harvest**：`harvest_method`、`machinery_model`、`harvest_area_mu`、`yield_kg`、`yield_per_mu_kg`、`moisture_pct`、`product_part`、`grade`、`impurity_pct`、`broken_pct`、`pest_damage`、`seed_kept_kg`、`straw_handling`、`sale_price_yuan_kg`、`total_income_yuan`、`sales_channel`、`storage_location`、`drying_method`、`labor_count`。

## 四、校验规则

| 规则 | 说明 |
|---|---|
| 必填非空 | 公共必填 5 项 + 各任务专项必填，见主控技能 |
| 日期 | `work_date` 不晚于当前日期；`recheck_date` 不早于 `work_date` |
| 数值 | 亩面积 0.01—100000；亩用量 0—10000；亩产 0—50000；温度 -40—60；湿度 0—100；风力 0—12 |
| 枚举 | 所有枚举字段只能取各技能列出的值；未知值归入「其他」并保留原话到 notes |
| 单位 | 统一为字段后缀单位：亩、kg、g、mL、L、cm、℃、%、mm、m³、小时、元 |
| 联动 | `yield_per_mu_kg = yield_kg / harvest_area_mu`；`dosage_total_kg = dosage_kg_mu × plot_area_mu`（估算值加标记） |
| 空值 | 不确定的选填字段写 null 并登记到 `meta.unknown_fields`，禁止写 0 冒充 |
| 照片 | `photos[].type` 使用各技能定义的类型码；`uri` 为 APP 返回的图片地址 |

## 五、完整示例（打药）

```json
{
  "task_type": "spraying",
  "common": {
    "plot_id": "东头地块",
    "plot_area_mu": 3,
    "work_date": "2026-12-03",
    "crop_name": "水稻",
    "growth_stage": "孕穗",
    "operator_name": "本人",
    "weather_condition": "晴",
    "temperature_c": 28,
    "wind_level": 2,
    "rain_24h_mm": 0,
    "photos": [{"type": "pesticide_label", "uri": "app://img/20261203_001.jpg"}]
  },
  "task_data": {
    "target_type": "虫害",
    "target_name": "稻飞虱",
    "pesticide_name": "吡虫啉",
    "active_ingredient": "吡虫啉 10%",
    "formulation": "可湿性粉剂",
    "dosage_per_mu": 30,
    "dosage_unit": "g",
    "water_volume_l_mu": 40,
    "application_method": "背负式喷雾",
    "equipment": "背负式喷雾器",
    "mix_count": 1,
    "safety_gear": true,
    "safety_interval_days": 14
  },
  "meta": {
    "status": "saved",
    "record_id": "REC-20261203-0001",
    "source": "voice_chat",
    "created_at": "2026-12-04T11:35:00+08:00",
    "unknown_fields": ["dilution_ratio"],
    "estimated_fields": [],
    "warnings": []
  }
}
```
