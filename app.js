/* 农事任务智能记录 Demo —— 规则驱动的问答引擎
 * 字段、分支与安全提示来自仓库中的 7 个 Skill，纯前端运行，不上传数据。
 */
'use strict';

function F(key, label, type, q, extra) {
  return Object.assign({ key: key, label: label, type: type, q: q, req: false }, extra || {});
}

var TASKS = [
  { id: 'sowing', name: '播种', sub: '下种、育苗、插秧', icon: '播', aliases: ['播种', '下种', '种上', '育苗', '插秧', '直播'] },
  { id: 'spraying', name: '打药', sub: '杀虫、杀菌、飞防', icon: '药', aliases: ['打药', '喷药', '用药', '施药', '防虫', '防病', '飞防'] },
  { id: 'weeding', name: '除草', sub: '人工、化学除草', icon: '草', aliases: ['除草', '薅草', '锄地', '灭草', '打除草剂'] },
  { id: 'fertilizing', name: '施肥', sub: '基肥、追肥、有机肥', icon: '肥', aliases: ['施肥', '上肥', '追肥', '基肥', '撒肥', '叶面肥'] },
  { id: 'irrigation', name: '灌溉', sub: '浇水、放水、滴灌', icon: '灌', aliases: ['灌溉', '浇水', '放水', '浇地', '滴灌', '喷灌'] },
  { id: 'harvest', name: '收获', sub: '收割、测产、卖粮', icon: '收', aliases: ['收获', '收割', '收庄稼', '采收', '测产', '卖粮'] }
];

var COMMON = [
  F('plot_id', '地块', 'text', '这次在哪块地里干的？说地块名或者编号都行。', { req: true, quick: ['东头地块', '南头地块'] }),
  F('plot_area_mu', '作业面积', 'number', '这块地有多大？按亩算。', { req: true, unit: '亩', min: 0.01, max: 100000, quick: ['3亩', '5亩', '半亩'] }),
  F('work_date', '作业日期', 'date', '哪天干的？说今天、昨天都行。', { req: true, quick: ['今天', '昨天', '前天'] }),
  F('crop_name', '作物', 'text', '地里种的是什么？', { req: true, quick: ['水稻', '小麦', '玉米', '大豆'] }),
  F('operator_name', '操作人', 'text', '这次是谁干的活？', { req: true, quick: ['本人', '我'] }),
  F('growth_stage', '生育期', 'enum', '现在庄稼长到什么阶段了？不知道可以跳过。', { opts: '苗期|苗,幼苗|分蘖|拔节|孕穗|开花|灌浆|成熟|其他' }),
  F('weather_condition', '天气', 'enum', '那天天气怎么样？', { req: true, opts: '晴|晴天|多云|阴|小雨|中雨|大雨|雪|雾', only: ['spraying', 'fertilizing', 'irrigation'], quick: ['晴', '多云', '阴', '小雨'] }),
  F('wind_level', '风力', 'number', '有风吗？几级风？没风说 0 级就行。', { req: true, unit: '级', min: 0, max: 12, only: ['spraying'], quick: ['0级', '1级', '2级', '4级'] }),
  F('rain_24h_mm', '24小时降雨', 'number', '打药前后 24 小时下过雨吗？没下就说没有。', { req: true, unit: 'mm', min: 0, max: 1000, only: ['spraying'], quick: ['没下', '10', '50'] })
];

var TASK_FIELDS = {
  sowing: [
    F('sowing_method', '播种方式', 'enum', '是怎么种下去的？', { req: true, opts: '撒播|撒的,手撒,直播|条播|点播|穴播|育苗移栽|机插|插秧,机插秧|直播', quick: ['撒播', '条播', '点播', '机插'] }),
    F('seed_rate_kg_mu', '亩用种量', 'number', '一亩地用了多少种子？斤也行。', { req: true, unit: 'kg/亩', min: 0, max: 1000, quick: ['3斤', '1.5公斤', '2斤'] }),
    F('seed_treatment', '种子处理', 'enum', '种子下地前拌过药或者包衣吗？', { req: true, opts: '未处理|没拌,没处理|拌种|包衣|浸种|催芽', quick: ['未处理', '拌种', '包衣'] }),
    F('seed_treatment_agent', '处理药剂', 'text', '拌的什么药？不知道可以跳过。', { show: function (v) { return v.seed_treatment && v.seed_treatment !== '未处理'; } }),
    F('row_spacing_cm', '行距', 'number', '行与行之间隔多宽？厘米。', { unit: 'cm', min: 0, max: 300, show: function (v) { return ['条播', '点播', '穴播', '育苗移栽', '机插'].indexOf(v.sowing_method) >= 0; } }),
    F('plant_spacing_cm', '株距', 'number', '一行里两棵之间多远？厘米。', { unit: 'cm', min: 0, max: 300, show: function (v) { return ['点播', '穴播', '育苗移栽'].indexOf(v.sowing_method) >= 0; } }),
    F('seeds_per_hill', '每穴粒数', 'number', '一穴放几粒？', { unit: '粒', min: 1, max: 50, show: function (v) { return ['点播', '穴播'].indexOf(v.sowing_method) >= 0; } }),
    F('sowing_depth_cm', '播深', 'number', '种子埋多深？厘米，不知道可跳过。', { unit: 'cm', min: 0, max: 30 }),
    F('land_prep', '整地方式', 'enum', '地是怎么整的？', { opts: '翻耕|翻地|旋耕|免耕|整畦|未整地' }),
    F('previous_crop', '前茬作物', 'text', '上一季地里种的什么？不知道可跳过。'),
    F('soil_moisture', '土壤墒情', 'enum', '下种时地是干的还是湿的？', { opts: '偏干|适宜|偏湿' }),
    F('machinery', '播种机具', 'text', '用机器还是手工？什么机器？不知道可跳过。'),
    F('seed_total_kg', '总用种量', 'number', '一共用了多少斤种子？', { unit: 'kg', min: 0, max: 100000 }),
    F('basal_fertilizer', '基肥情况', 'text', '下种时有没有同时上底肥？没有可跳过。')
  ],
  spraying: [
    F('target_type', '防治类别', 'enum', '这次治的是虫、病还是草？', { req: true, opts: '虫害|虫,防虫,杀虫|病害|病,防病,杀菌|草害|草|调节|其他', quick: ['虫害', '病害', '草害'] }),
    F('target_name', '具体对象', 'text', '具体是什么虫、什么病？不知道可以拍照或跳过。', { req: true, quick: ['稻飞虱', '稻瘟病', '稗草'] }),
    F('pesticide_name', '农药名称', 'text', '用的什么药？药瓶上的名字就行。', { req: true, quick: ['吡虫啉', '草甘膦', '敌杀死'] }),
    F('dosage_per_mu', '亩用量', 'number', '一亩地用多少？克还是毫升？比如 30 克。', { req: true, unit: 'g/mL', min: 0, max: 10000, quick: ['30克', '50毫升', '一袋药打三亩'] }),
    F('dosage_unit', '用量单位', 'enum', '是克还是毫升？', { req: true, opts: 'g|克|mL|毫升|片|袋', quick: ['g', 'mL', '片', '袋'] }),
    F('water_volume_l_mu', '亩兑水量', 'number', '一亩地兑多少水？一壶水按 15 升估。', { req: true, unit: 'L/亩', min: 0, max: 5000, quick: ['40升', '一壶水', '两桶水'] }),
    F('application_method', '施药方式', 'enum', '怎么打上去的？', { req: true, opts: '背负式喷雾|背负,喷雾|担架式喷雾|弥雾|喷粉|灌根|拌种|无人机飞防|无人机,飞防|其他', quick: ['背负式喷雾', '无人机飞防', '喷粉'] }),
    F('active_ingredient', '有效成分', 'text', '有效成分是什么？百分之几？不知道可跳过。'),
    F('formulation', '剂型', 'enum', '粉剂、水剂还是乳油？不知道可跳过。', { opts: '可湿性粉剂|粉剂|悬浮剂|乳油|水分散粒剂|水剂|颗粒剂|其他' }),
    F('dilution_ratio', '稀释倍数', 'text', '兑水稀释多少倍？不知道可跳过。'),
    F('equipment', '器械', 'text', '用什么喷雾器？不知道可跳过。'),
    F('drone_params', '飞防参数', 'text', '无人机飞多高、多快？不知道可跳过。', { show: function (v) { return v.application_method === '无人机飞防'; } }),
    F('mix_count', '混配种数', 'number', '几种药混在一起打的？', { unit: '种', min: 1, max: 10 }),
    F('mix_order', '混配顺序', 'text', '先放哪种后放哪种？', { show: function (v) { return v.mix_count > 1; } }),
    F('safety_gear', '防护措施', 'boolean', '戴手套口罩了吗？', { opts: '是|戴了,有|否|没戴,没有', quick: ['是', '否'] }),
    F('safety_interval_days', '安全间隔期', 'number', '药瓶上写的安全间隔期是多少天？不知道可跳过。', { unit: '天', min: 0, max: 90 }),
    F('directional_spray', '定向喷雾', 'boolean', '有没有避开庄稼定向喷？', { opts: '是|有,喷了|否|没有,没避', req: true, show: function (v) { return /草甘膦|百草枯/.test(v.pesticide_name || ''); }, quick: ['是', '否'] }),
    F('recheck_date', '复查日期', 'date', '打算几天后再看看效果？跳过也行。')
  ],
  weeding: [
    F('method', '除草方式', 'enum', '草是怎么除掉的？', { req: true, opts: '人工拔除|薅草,拔草,手工|中耕锄草|锄地,锄草,中耕|割草|覆盖|化学除草|打除草剂,打药,草甘膦|火焰|其他', quick: ['人工拔除', '中耕锄草', '化学除草'] }),
    F('weed_species', '主要杂草', 'text', '地里主要是哪种草？不知道可跳过。', { req: true, quick: ['稗草', '马唐', '狗尾草'] }),
    F('weed_density', '草害程度', 'enum', '草多不多？', { req: true, opts: '轻（零星）|轻,几棵,不多|中（一片片）|中|重（盖住庄稼）|重,满地,很多', quick: ['轻（零星）', '中（一片片）', '重（盖住庄稼）'] }),
    F('weed_type', '草类', 'enum', '是阔叶草还是细叶草？不知道可跳过。', { opts: '单子叶|双子叶|混合|不清楚' }),
    F('weed_life_cycle', '发生类型', 'enum', '是一年生的还是多年生的？不知道可跳过。', { opts: '一年生|多年生|混合|不清楚' }),
    F('weed_stage', '草龄', 'text', '草长到几片叶了？不知道可跳过。'),
    F('herbicide_name', '除草剂名称', 'text', '用的什么除草剂？', { req: true, show: function (v) { return v.method === '化学除草'; }, quick: ['草甘膦', '苄嘧磺隆'] }),
    F('herbicide_type', '药剂类型', 'enum', '是选择性的还是见草就杀的？', { opts: '选择性|灭生性（草甘膦等）|灭生性,草甘膦|不清楚', show: function (v) { return v.method === '化学除草'; } }),
    F('herbicide_stage', '施药时期', 'enum', '是播种前、出苗前还是出苗后打的？', { opts: '播前|苗前|苗后|不清楚', show: function (v) { return v.method === '化学除草'; } }),
    F('active_ingredient', '有效成分', 'text', '有效成分是什么？拍个标签也行，跳过也行。', { show: function (v) { return v.method === '化学除草'; } }),
    F('dosage_per_mu', '亩用量', 'number', '一亩地用多少药？', { req: true, unit: 'g/mL', min: 0, max: 10000, show: function (v) { return v.method === '化学除草'; } }),
    F('water_volume_l_mu', '亩兑水量', 'number', '一亩兑多少水？不知道可跳过。', { unit: 'L/亩', min: 0, max: 5000, show: function (v) { return v.method === '化学除草'; } }),
    F('directional_spray', '定向喷雾', 'boolean', '有没有避开庄稼定向喷？', { opts: '是|有,喷了|否|没有,没避', req: true, show: function (v) { return /草甘膦|灭生性/.test((v.herbicide_name || '') + (v.herbicide_type || '')); }, quick: ['是', '否'] }),
    F('labor_count', '人工数', 'number', '几个人干的？', { unit: '人', min: 1, max: 100, show: function (v) { return v.method !== '化学除草'; } }),
    F('labor_hours', '工时', 'number', '一共干了几个钟头？', { unit: '小时', min: 0, max: 24, show: function (v) { return v.method !== '化学除草'; } }),
    F('cost_yuan', '成本', 'number', '这次除草花了多少钱？没有可跳过。', { unit: '元', min: 0, max: 100000 }),
    F('effect_check_date', '效果复查日期', 'date', '打算过几天看看除干净没有？跳过也行。')
  ],
  fertilizing: [
    F('fertilizer_category', '肥料类别', 'enum', '上的是什么肥？矿物的还是有机肥？', { req: true, opts: '有机肥|粪,农家肥,鸡粪|无机肥（矿物肥）|无机肥,复合肥,尿素,矿物肥|生物肥|叶面肥', quick: ['有机肥', '无机肥（矿物肥）', '叶面肥'] }),
    F('fertilizer_name', '肥料名称', 'text', '具体叫什么肥？', { req: true, quick: ['尿素', '复合肥', '腐熟鸡粪'] }),
    F('nutrient_n_p_k', '养分含量', 'text', '袋子上写的氮磷钾比例是多少？不知道可跳过。', { quick: ['15-15-15'] }),
    F('organic_matter_pct', '有机质含量', 'number', '有机质百分之几？不知道可跳过。', { unit: '%', min: 0, max: 100, show: function (v) { return /有机肥|粪/.test((v.fertilizer_category || '') + (v.fertilizer_name || '')); } }),
    F('brand', '品牌/厂家', 'text', '哪个牌子的？不知道可跳过。'),
    F('dosage_kg_mu', '亩用量', 'number', '一亩地上多少公斤？比如一袋 50 公斤、6 袋、3 亩地。', { req: true, unit: 'kg/亩', min: 0, max: 10000, quick: ['40公斤', '一袋50公斤，上了6袋，3亩地'] }),
    F('dosage_total_kg', '总用量', 'number', '一共用了多少公斤？不知道可跳过。', { unit: 'kg', min: 0, max: 100000 }),
    F('organic_volume_m3_mu', '有机肥方量', 'number', '一亩地拉了几方？', { unit: 'm³/亩', min: 0, max: 1000, show: function (v) { return /有机肥|粪/.test((v.fertilizer_category || '') + (v.fertilizer_name || '')); } }),
    F('application_stage', '施肥时期', 'enum', '这是底肥还是追肥？', { req: true, opts: '基肥|底肥|追肥|种肥|叶面肥', quick: ['基肥', '追肥', '叶面肥'] }),
    F('application_method', '施肥方式', 'enum', '怎么施下去的？', { req: true, opts: '撒施|撒|条施|穴施|沟施|环施|冲施|随水冲|滴灌施肥|叶面喷施|其他', quick: ['撒施', '条施', '沟施', '冲施'] }),
    F('application_depth_cm', '施肥深度', 'number', '埋多深？厘米，不知道可跳过。', { unit: 'cm', min: 0, max: 50, show: function (v) { return !/撒施|叶面喷施/.test(v.application_method || ''); } }),
    F('distance_from_plant_cm', '距植株距离', 'number', '离庄稼根多远？厘米。', { unit: 'cm', min: 0, max: 100, show: function (v) { return /沟施|穴施|环施/.test(v.application_method || ''); } }),
    F('with_irrigation', '结合灌溉', 'boolean', '施完有没有跟着浇水？', { opts: '是|有,浇了|否|没有,没浇', quick: ['是', '否'] }),
    F('machinery', '施肥机具', 'text', '人工撒的还是机器？不知道可跳过。'),
    F('cost_yuan', '肥料成本', 'number', '这次肥料花了多少钱？没有可跳过。', { unit: '元', min: 0, max: 100000 })
  ],
  irrigation: [
    F('irrigation_method', '灌溉方式', 'enum', '怎么浇的？', { req: true, opts: '漫灌|沟灌|喷灌|滴灌|微喷|渠道引水|其他', quick: ['漫灌', '沟灌', '喷灌', '滴灌'] }),
    F('water_source', '水源', 'enum', '水从哪儿来的？', { req: true, opts: '机井|河水|水库|池塘|自来水|雨水收集|其他', quick: ['机井', '河水', '水库'] }),
    F('duration_hours', '灌溉时长', 'number', '浇了几个钟头？不知道可跳过。', { unit: '小时', min: 0, max: 24 }),
    F('flow_rate_m3_h', '流量', 'number', '水泵每小时出多少方水？不知道可跳过。', { unit: 'm³/小时', min: 0, max: 1000 }),
    F('water_volume_m3_mu', '亩灌水量', 'number', '一亩地大概浇了多少方水？没水表可用「流量×时长÷面积」估算。', { req: true, unit: 'm³/亩', min: 0, max: 10000, quick: ['80方', '没水表', '水泵60方一小时，浇了4小时，3亩地'] }),
    F('irrigation_depth_cm', '灌水深度', 'number', '水渗下去多深？厘米，不知道可跳过。', { unit: 'cm', min: 0, max: 100 }),
    F('soil_moisture_before', '灌前墒情', 'enum', '浇之前地干到什么程度？', { opts: '偏干|适宜|偏湿|干裂' }),
    F('soil_moisture_after', '灌后墒情', 'enum', '浇完以后呢？', { opts: '偏干|适宜|偏湿|积水' }),
    F('fertigation', '水肥一体化', 'boolean', '水里带肥了吗？', { opts: '是|有,带了|否|没有,没带', quick: ['是', '否'] }),
    F('fertigation_detail', '随水施肥明细', 'text', '带的什么肥？一亩多少？', { req: true, show: function (v) { return v.fertigation === true; } }),
    F('drainage', '排水情况', 'enum', '浇完水能渗下去吗，有没有积水？', { opts: '良好|一般|差（积水）|差,积水' }),
    F('energy_cost_yuan', '能耗费用', 'number', '电费或油钱大概多少？没有可跳过。', { unit: '元', min: 0, max: 100000 }),
    F('labor_hours', '人工工时', 'number', '几个人守了几个小时？不知道可跳过。', { unit: '小时', min: 0, max: 240 })
  ],
  harvest: [
    F('harvest_method', '收获方式', 'enum', '怎么收的？', { req: true, opts: '人工收获|人工|机械收获|机器,机收|分段收获|其他', quick: ['人工收获', '机械收获', '分段收获'] }),
    F('machinery_model', '农机型号', 'text', '什么机器收的？不知道可跳过。', { req: true, show: function (v) { return v.harvest_method === '机械收获'; } }),
    F('harvest_area_mu', '实收面积', 'number', '这次实际收了多少亩？', { req: true, unit: '亩', min: 0.01, max: 100000, quick: ['3亩', '5亩'] }),
    F('yield_kg', '总产量', 'number', '一共收了多少公斤？斤也行，或说「一亩打 1200 斤」。', { req: true, unit: 'kg', min: 0, max: 50000, quick: ['3600斤', '1800公斤', '一亩打1200斤'] }),
    F('yield_per_mu_kg', '亩产', 'number', '一亩大概打多少？不回答就按总产量÷面积算。', { unit: 'kg/亩', min: 0, max: 50000 }),
    F('moisture_pct', '水分', 'number', '测水分了吗？多少个点？没测说没测。', { req: true, unit: '%', min: 0, max: 100, quick: ['15个点', '没测'] }),
    F('product_part', '收获部位', 'enum', '收的是籽粒、果实还是秸秆？', { opts: '籽粒|果实|茎秆|块根|全株|其他' }),
    F('grade', '品质等级', 'enum', '品质算几等？', { opts: '一级|二级|三级|等外|未分级' }),
    F('impurity_pct', '杂质率', 'number', '杂质多不多？大概百分之几？', { unit: '%', min: 0, max: 100 }),
    F('broken_pct', '破碎率', 'number', '碎粒多吗？百分之几？', { unit: '%', min: 0, max: 100 }),
    F('pest_damage', '病虫害情况', 'enum', '有没有虫蛀或霉变？', { opts: '轻|中|重|无' }),
    F('seed_kept_kg', '留种量', 'number', '留了多少种子？没有可跳过。', { unit: 'kg', min: 0, max: 50000 }),
    F('straw_handling', '秸秆处理', 'enum', '秸秆怎么处理的？', { opts: '还田|离田|堆放|饲料|其他', quick: ['还田', '离田', '堆放'] }),
    F('sale_price_yuan_kg', '销售单价', 'number', '卖多少钱一斤？比如 1 块 5 一斤。', { unit: '元/kg', min: 0, max: 1000, quick: ['1块5一斤', '3元'] }),
    F('total_income_yuan', '销售收入', 'number', '一共卖了多少钱？没卖可跳过。', { unit: '元', min: 0, max: 10000000 }),
    F('sales_channel', '销售渠道', 'enum', '卖给谁了？', { opts: '粮站|合作社|订单收购|商贩|电商|自用|未售' }),
    F('storage_location', '仓储位置', 'text', '粮食存在哪儿？不知道可跳过。'),
    F('drying_method', '干燥方式', 'enum', '晒干了还是烘干的？', { opts: '晾晒|烘干|自然风干|未干燥' }),
    F('labor_count', '参与人数', 'number', '几个人一起收的？', { unit: '人', min: 1, max: 100 })
  ]
};

var DEMO_ANSWERS = {
  plot_id: '东头地块', plot_area_mu: '3亩', work_date: '昨天', crop_name: '水稻',
  operator_name: '本人', growth_stage: '孕穗', weather_condition: '晴', wind_level: '2级',
  rain_24h_mm: '没下',
  sowing_method: '机插', seed_rate_kg_mu: '3斤', seed_treatment: '未处理',
  seed_treatment_agent: '多菌灵', row_spacing_cm: '30厘米', plant_spacing_cm: '12厘米',
  seeds_per_hill: '3粒', sowing_depth_cm: '2厘米', land_prep: '旋耕', previous_crop: '小麦',
  soil_moisture: '适宜', machinery: '插秧机', seed_total_kg: '9斤', basal_fertilizer: '没有',
  target_type: '虫害', target_name: '稻飞虱', pesticide_name: '吡虫啉', dosage_per_mu: '30克',
  dosage_unit: 'g', water_volume_l_mu: '40升', application_method: '背负式喷雾',
  active_ingredient: '吡虫啉10%', formulation: '可湿性粉剂', dilution_ratio: '1000倍',
  equipment: '电动喷雾器', drone_params: '2米高、3米每秒', mix_count: '1种', mix_order: '先兑水后加药',
  safety_gear: '戴了', safety_interval_days: '14天', recheck_date: '7天后', directional_spray: '是',
  method: '化学除草', weed_species: '马唐、稗草', weed_density: '中（一片片）', weed_type: '单子叶',
  weed_life_cycle: '一年生', weed_stage: '2-3叶期', herbicide_name: '草甘膦',
  herbicide_type: '灭生性（草甘膦等）', herbicide_stage: '苗后', water_volume_l_mu: '30升',
  labor_count: '3个人', labor_hours: '2小时', cost_yuan: '120元', effect_check_date: '7天后',
  fertilizer_category: '无机肥（矿物肥）', fertilizer_name: '复合肥', nutrient_n_p_k: '15-15-15',
  organic_matter_pct: '45%', brand: '示例牌', dosage_kg_mu: '一袋50公斤，上了6袋，3亩地',
  dosage_total_kg: '300公斤', organic_volume_m3_mu: '两方', application_stage: '追肥',
  application_method: '条施', application_depth_cm: '8厘米', distance_from_plant_cm: '10厘米',
  with_irrigation: '是', machinery: '撒肥机',
  irrigation_method: '漫灌', water_source: '机井', duration_hours: '4小时',
  flow_rate_m3_h: '60方一小时', water_volume_m3_mu: '水泵60方一小时，浇了4小时，3亩地',
  irrigation_depth_cm: '25厘米', soil_moisture_before: '偏干', soil_moisture_after: '适宜',
  fertigation: '否', fertigation_detail: '尿素，一亩5公斤', drainage: '良好',
  energy_cost_yuan: '60元', labor_hours: '2小时',
  harvest_method: '机械收获', machinery_model: '久保田收割机', harvest_area_mu: '3亩',
  yield_kg: '3600斤', yield_per_mu_kg: '600公斤', moisture_pct: '15个点',
  product_part: '籽粒', grade: '二级', impurity_pct: '1%', broken_pct: '2%', pest_damage: '无',
  seed_kept_kg: '20公斤', straw_handling: '还田', sale_price_yuan_kg: '1块5一斤',
  total_income_yuan: '5400元', sales_channel: '粮站', storage_location: '自家仓',
  drying_method: '晾晒', labor_count: '3个人'
};

/* 同名 demo 字段按任务覆盖，避免演示时串到别的任务话术 */
var DEMO_OVERRIDE = {
  spraying: { water_volume_l_mu: '40升', application_method: '背负式喷雾', active_ingredient: '吡虫啉10%', dosage_per_mu: '30克', cost_yuan: '180元' },
  weeding: { water_volume_l_mu: '30升', dosage_per_mu: '100毫升', active_ingredient: '草甘膦异丙胺盐41%', cost_yuan: '120元' },
  fertilizing: { application_method: '条施', machinery: '撒肥机', cost_yuan: '360元' },
  sowing: { machinery: '插秧机' },
  harvest: { labor_count: '3个人' }
};

var state = {
  task: null, values: { common: {}, task_data: {} },
  unknown: [], estimated: [], warnings: [],
  pending: null, phase: 'idle', quick: [], demo: false, timer: null, recordId: null
};

var CN_NUM = { '一': 1, '二': 2, '两': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9, '十': 10, '半': 0.5 };

function $(id) { return document.getElementById(id); }

function isoDate(offsetDays) {
  var d = new Date();
  d.setDate(d.getDate() + (offsetDays || 0));
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function allValues() {
  return Object.assign({}, state.values.common, state.values.task_data);
}

function currentFields() {
  var common = COMMON.filter(function (f) { return !f.only || f.only.indexOf(state.task) >= 0; })
    .map(function (f) { return Object.assign({ section: 'common' }, f); });
  var task = (TASK_FIELDS[state.task] || []).map(function (f) { return Object.assign({ section: 'task_data' }, f); });
  return common.concat(task);
}

function visibleFields() {
  var v = allValues();
  return currentFields().filter(function (f) { return !f.show || f.show(v); });
}

function hasValue(f) {
  var v = state.values[f.section][f.key];
  return v !== undefined && v !== null && v !== '';
}

function requiredFields() {
  var v = allValues();
  return visibleFields().filter(function (f) { return f.req || (f.need && f.need(v)); });
}

function findField(key) {
  var found = null;
  currentFields().forEach(function (f) { if (f.key === key) found = f; });
  return found;
}

var EDIT_ALIASES = {
  '用药量': 'dosage_per_mu', '亩用量': 'dosage_per_mu', '药量': 'dosage_per_mu',
  '兑水量': 'water_volume_l_mu', '水量': 'water_volume_l_mu', '灌水量': 'water_volume_m3_mu',
  '产量': 'yield_kg', '总产量': 'yield_kg', '亩产': 'yield_per_mu_kg',
  '实收面积': 'harvest_area_mu', '面积': 'plot_area_mu', '水分': 'moisture_pct',
  '日期': 'work_date', '作物': 'crop_name', '地块': 'plot_id', '药名': 'pesticide_name',
  '肥料': 'fertilizer_name', '用种量': 'seed_rate_kg_mu', '种量': 'seed_rate_kg_mu'
};

function findByLabel(word) {
  if (EDIT_ALIASES[word]) {
    var aliasField = findField(EDIT_ALIASES[word]);
    if (aliasField) return aliasField;
  }
  var hit = null;
  visibleFields().forEach(function (f) {
    if (!hit && (f.label.indexOf(word) >= 0 || f.key.indexOf(word.toLowerCase()) >= 0)) hit = f;
  });
  return hit;
}

function firstNumber(text) {
  var m = text.match(/(\d+(?:\.\d+)?)/);
  if (m) return parseFloat(m[1]);
  m = text.match(/([一二两三四五六七八九十半])亩([一二两三四五六七八九十半])分/);
  if (m) return (CN_NUM[m[1]] || 0) + (CN_NUM[m[2]] || 0) / 10;
  for (var ch in CN_NUM) { if (text.indexOf(ch) >= 0) return CN_NUM[ch]; }
  return null;
}

function enumOptions(f) {
  if (!f.opts) return [];
  return f.opts.split('|').map(function (part, i) {
    var bits = part.split(',');
    return { value: bits[0], aliases: bits.slice(1), primary: i === 0 };
  });
}

function isUnknown(text) {
  return /^(不知道|不清楚|记不清|没注意|说不准|跳过|不会|待补|没测)$/.test(text);
}

function isKgField(f) {
  return /_kg$|_kg_mu$|_kg$/.test(f.key) && f.key !== 'sale_price_yuan_kg';
}

function parseAnswer(f, raw) {
  var t = raw.trim();
  var v = allValues();
  if (isUnknown(t)) return { kind: 'unknown' };

  if (f.type === 'enum' || f.type === 'boolean') {
    var opts = f.type === 'boolean' ? [
      { value: true, aliases: ['是', '有', '戴了', '喷了', '浇了', '带了', '对', '好'], primary: true },
      { value: false, aliases: ['否', '没有', '没戴', '没避', '没浇', '没带', '不', '没'], primary: false }
    ] : enumOptions(f);
    var clean = t.replace(/[（）()]/g, '');
    var pairs = [];
    opts.forEach(function (o) {
      [String(o.value)].concat(o.aliases).forEach(function (name) {
        var n = name.replace(/[（）()]/g, '');
        if (n) pairs.push({ name: n, value: o.value });
      });
    });
    pairs.sort(function (a, b) { return b.name.length - a.name.length; });
    var exact = pairs.filter(function (p) { return clean === p.name; });
    if (exact.length) return { kind: 'value', value: exact[0].value };
    var loose = pairs.filter(function (p) { return clean.length >= 2 && (clean.indexOf(p.name) >= 0 || p.name.indexOf(clean) >= 0); });
    if (loose.length) return { kind: 'value', value: loose[0].value };
    return { kind: 'reject', msg: '这个选项我没对上，请直接说：' + opts.slice(0, 5).map(function (o) { return String(o.value); }).join(' / ') };
  }

  if (f.type === 'date') {
    if (/^今天$/.test(t)) return { kind: 'value', value: isoDate(0) };
    if (/^昨天$/.test(t)) return { kind: 'value', value: isoDate(-1) };
    if (/^前天$/.test(t)) return { kind: 'value', value: isoDate(-2) };
    var m = t.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return { kind: 'value', value: m[1] + '-' + String(m[2]).padStart(2, '0') + '-' + String(m[3]).padStart(2, '0') };
    m = t.match(/(\d{1,2})月(\d{1,2})[日号]/);
    if (m) return { kind: 'value', value: isoDate(0).slice(0, 4) + '-' + String(m[1]).padStart(2, '0') + '-' + String(m[2]).padStart(2, '0') };
    var days = t.match(/(\d+)\s*天后/);
    if (days) return { kind: 'value', value: isoDate(parseInt(days[1], 10)) };
    return { kind: 'reject', msg: '请说今天、昨天，或 2026-12-03 这样的日期。' };
  }

  if (f.type === 'number') {
    var estimated = /大概|大约|约|估计|差不多|一壶|一桶|一袋|一亩打/.test(t);
    var extras = {};
    var n;

    if (f.key === 'water_volume_l_mu' && /一壶水/.test(t)) {
      n = 15;
    } else if (f.key === 'water_volume_l_mu' && /两桶水/.test(t)) {
      n = 30;
    } else if (f.key === 'rain_24h_mm' && /没下|没有下|无雨|没下雨|没雨/.test(t)) {
      n = 0;
    } else if (f.key === 'yield_kg' && /一亩打|亩产/.test(t) && v.harvest_area_mu) {
      var perMu = firstNumber(t);
      n = perMu * (/斤/.test(t) ? 0.5 : 1) * v.harvest_area_mu;
    } else if (f.key === 'dosage_kg_mu' && /一袋\s*\d+\s*公斤.*(\d+)\s*袋/.test(t) && v.plot_area_mu) {
      var bag = firstNumber(t);
      var bags = parseInt(t.match(/(\d+)\s*袋/)[1], 10);
      n = bag * bags / v.plot_area_mu;
    } else if (f.key === 'water_volume_m3_mu' && /没水表|不知道流量/.test(t) && v.duration_hours && v.flow_rate_m3_h && v.plot_area_mu) {
      n = v.duration_hours * v.flow_rate_m3_h / v.plot_area_mu;
    } else if (f.key === 'sale_price_yuan_kg' && /块.*一斤/.test(t)) {
      var price = t.match(/(\d+(?:\.\d+)?)\s*块\s*(\d)?\s*一斤/);
      n = price ? (parseFloat(price[1]) + (price[2] ? parseInt(price[2], 10) / 10 : 0)) * 2 : firstNumber(t) * 2;
    } else if (f.key === 'dosage_per_mu') {
      n = firstNumber(t);
      if (/克|g\b/i.test(t)) extras.dosage_unit = 'g';
      if (/毫升|ml\b/i.test(t)) extras.dosage_unit = 'mL';
      if (/袋/.test(t)) extras.dosage_unit = '袋';
      if (/片/.test(t)) extras.dosage_unit = '片';
    } else {
      n = firstNumber(t);
    }

    if (n === null) return { kind: 'reject', msg: '没听出数字，请再说一次，比如 30 或者 3 亩。' };
    if (isKgField(f) && /斤/.test(t)) n = n * 0.5;
    if (f.key === 'moisture_pct' && /个点/.test(t)) n = n;
    n = Math.round(n * 100) / 100;
    if (typeof f.min === 'number' && n < f.min) return { kind: 'reject', msg: '这个数太小了，按实际情况再说一下？' };
    if (typeof f.max === 'number' && n > f.max) return { kind: 'reject', msg: '这个数有点大，按' + f.unit + '再说一次？' };
    return { kind: 'value', value: n, estimated: estimated, extras: extras };
  }

  if (f.key === 'straw_handling' && /烧|焚烧/.test(t)) {
    return { kind: 'reject', msg: '露天焚烧多数地区禁止，不建议记成处理方式。可以记「还田」或「离田」，并按规定处理。', warn: true };
  }
  return { kind: 'value', value: t };
}

function displayValue(f, value) {
  if (value === true) return '是';
  if (value === false) return '否';
  if (f.type === 'date') return value;
  var unit = f.unit && f.unit.indexOf('/') < 0 ? ' ' + f.unit : '';
  return value + unit;
}

function addMsg(role, text, cls) {
  var chat = $('chat');
  var div = document.createElement('div');
  div.className = 'msg ' + role + (cls ? ' ' + cls : '');
  if (role === 'agent' || role === 'system') {
    var av = document.createElement('div');
    av.className = 'avatar';
    av.textContent = '农';
    div.appendChild(av);
  } else {
    var av2 = document.createElement('div');
    av2.className = 'avatar';
    av2.textContent = '我';
    div.appendChild(av2);
  }
  var bubble = document.createElement('div');
  bubble.className = 'bubble';
  bubble.textContent = text;
  div.appendChild(bubble);
  chat.appendChild(div);
  chat.scrollTop = chat.scrollHeight;
  return div;
}

function setQuick(list) {
  state.quick = list || [];
  var box = $('quickReplies');
  box.textContent = '';
  state.quick.forEach(function (label) {
    var b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.addEventListener('click', function () { submit(label); });
    box.appendChild(b);
  });
}

function renderTasks() {
  var grid = $('taskGrid');
  grid.textContent = '';
  TASKS.forEach(function (t) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'task-card' + (state.task === t.id ? ' active' : '');
    var strong = document.createElement('strong');
    strong.textContent = t.icon + '  ' + t.name;
    var span = document.createElement('span');
    span.textContent = t.sub;
    b.appendChild(strong);
    b.appendChild(span);
    b.addEventListener('click', function () { selectTask(t.id); });
    grid.appendChild(b);
  });
}

function renderForm() {
  var box = $('formPreview');
  box.textContent = '';
  if (!state.task) {
    var p = document.createElement('p');
    p.className = 'empty-state';
    p.textContent = '选择任务后，这里会同步显示已采集的字段。';
    box.appendChild(p);
    return;
  }
  [['公共信息', 'common'], ['专项信息 · ' + taskName(state.task), 'task_data']].forEach(function (pair) {
    var group = document.createElement('div');
    group.className = 'form-group';
    var h = document.createElement('h3');
    h.textContent = pair[0];
    group.appendChild(h);
    var grid = document.createElement('div');
    grid.className = 'field-grid';
    visibleFields().filter(function (f) { return f.section === pair[1]; }).forEach(function (f) {
      var item = document.createElement('div');
      var val = state.values[f.section][f.key];
      var cls = 'field';
      if (val === null) cls += ' unknown';
      else if (val === undefined) cls += ' pending';
      item.className = cls;
      var k = document.createElement('span');
      k.className = 'k';
      k.textContent = f.label;
      var v = document.createElement('span');
      v.className = 'v';
      v.textContent = val === null ? '待补' : (val === undefined ? '待问' : displayValue(f, val) + (state.estimated.indexOf(f.key) >= 0 ? '（约）' : ''));
      item.appendChild(k);
      item.appendChild(v);
      grid.appendChild(item);
    });
    group.appendChild(grid);
    box.appendChild(group);
  });
  var req = requiredFields();
  var done = req.filter(function (f) { return hasValue(f) || state.values[f.section][f.key] === null; }).length;
  var pct = req.length ? Math.round(done / req.length * 100) : 0;
  $('progressBar').style.width = pct + '%';
  $('progressText').textContent = '必填进度 ' + done + '/' + req.length + '（' + pct + '%）';
}

function compact(obj) {
  var out = {};
  Object.keys(obj).forEach(function (k) {
    if (obj[k] !== undefined && obj[k] !== null && obj[k] !== '') out[k] = obj[k];
  });
  return out;
}

function buildRecord() {
  if (state.task === 'harvest' && state.values.task_data.yield_kg && state.values.task_data.harvest_area_mu && state.values.task_data.yield_per_mu_kg === undefined) {
    state.values.task_data.yield_per_mu_kg = Math.round(state.values.task_data.yield_kg / state.values.task_data.harvest_area_mu * 10) / 10;
  }
  return {
    task_type: state.task,
    common: compact(state.values.common),
    task_data: compact(state.values.task_data),
    meta: {
      status: state.phase === 'saved' ? 'saved' : 'draft',
      record_id: state.recordId,
      source: 'demo_chat',
      created_at: new Date().toISOString(),
      unknown_fields: state.unknown.slice(),
      estimated_fields: state.estimated.slice(),
      warnings: state.warnings.slice()
    }
  };
}

function renderJson() {
  $('jsonOutput').textContent = JSON.stringify(buildRecord(), null, 2);
}

function renderAll() {
  renderTasks();
  renderForm();
  renderJson();
}

function taskName(id) {
  var t = TASKS.filter(function (x) { return x.id === id; })[0];
  return t ? t.name : id;
}

function detectTask(text) {
  var hit = null;
  TASKS.forEach(function (t) {
    t.aliases.forEach(function (a) { if (!hit && text.indexOf(a) >= 0) hit = t.id; });
  });
  return hit;
}

function selectTask(id) {
  stopDemo();
  state.task = id;
  state.values = { common: {}, task_data: {} };
  state.unknown = [];
  state.estimated = [];
  state.warnings = [];
  state.pending = null;
  state.phase = 'collecting';
  state.recordId = null;
  addMsg('agent', '好的，记一次【' + taskName(id) + '】。我问几个简单问题，大概 2 分钟，随时可以改。');
  askNext();
  renderAll();
}

function askNext() {
  if (!state.task) return;
  var v = allValues();
  var queue = visibleFields().filter(function (f) {
    return !hasValue(f) && state.values[f.section][f.key] === undefined;
  });
  if (!queue.length) { showConfirm(); return; }
  var f = queue[0];
  state.pending = Object.assign({ section: f.section }, f);
  state.phase = 'collecting';
  addMsg('agent', f.q);
  var quick = (f.quick || []).slice(0, 6);
  if (!f.req) quick.push('跳过');
  setQuick(quick);
  renderForm();
}

function safetyCheck() {
  var c = state.values.common;
  var t = state.values.task_data;
  var warn = function (msg) {
    if (state.warnings.indexOf(msg) < 0) {
      state.warnings.push(msg);
      addMsg('system', '⚠ ' + msg);
    }
  };
  if (state.task === 'spraying') {
    if (c.wind_level > 3) warn('今天 ' + c.wind_level + ' 级风，打药容易漂移到旁边地里，请确认是否适合施药。');
    if (c.rain_24h_mm > 0) warn('前后 24 小时有 ' + c.rain_24h_mm + ' mm 降雨，药液可能被冲掉。');
    if (t.safety_gear === false) warn('下次记得戴手套和口罩，药液别沾到皮肤。');
    if (/草甘膦/.test(t.pesticide_name || '') && t.directional_spray === false) warn('草甘膦是灭生性药剂，请务必定向喷雾，别喷到作物上。');
    if (t.safety_interval_days) warn('收获前请遵守 ' + t.safety_interval_days + ' 天安全间隔期。');
  }
  if (state.task === 'weeding' && /草甘膦/.test(t.herbicide_name || '') && t.directional_spray === false) {
    warn('草甘膦请勿喷到作物上，建议定向喷雾。');
  }
  if (state.task === 'fertilizing' && /未腐熟|生粪/.test(t.fertilizer_name || '')) {
    warn('未腐熟粪肥可能烧苗，建议先沤熟再施用。');
  }
  if (state.task === 'irrigation' && /积水/.test(t.drainage || '')) {
    warn('积水容易伤根，建议及时排水。');
  }
  if (state.task === 'harvest' && typeof t.moisture_pct === 'number' && t.moisture_pct > 30) {
    warn('水分偏高，注意烘干或通风，防止霉变。');
  }
}

function showConfirm() {
  state.pending = null;
  state.phase = 'confirm';
  var lines = ['【' + taskName(state.task) + '记录确认】'];
  var commonKeys = ['plot_id', 'plot_area_mu', 'work_date', 'crop_name', 'operator_name'];
  lines.push('公共：' + commonKeys.map(function (k) {
    var f = findField(k);
    var val = state.values.common[k];
    return f.label + ' ' + (val === null ? '待补' : displayValue(f, val));
  }).join(' ｜ '));
  var detail = [];
  visibleFields().filter(function (f) { return f.section === 'task_data' && hasValue(f); }).slice(0, 9).forEach(function (f) {
    detail.push(f.label + ' ' + displayValue(f, state.values.task_data[f.key]) + (state.estimated.indexOf(f.key) >= 0 ? '（约）' : ''));
  });
  if (detail.length) lines.push('专项：' + detail.join(' ｜ '));
  if (state.unknown.length) lines.push('待补：' + state.unknown.join('、'));
  if (state.warnings.length) lines.push('提示：' + state.warnings[state.warnings.length - 1]);
  lines.push('核对一下：以上都对就说「保存」，要改哪项直接说「改用药量」这样的就行。');
  addMsg('agent', lines.join('\n'), 'confirm');
  setQuick(['保存', '改一下']);
  renderAll();
}

function saveRecord() {
  var missing = requiredFields().filter(function (f) {
    return !hasValue(f) && state.values[f.section][f.key] === undefined;
  });
  if (missing.length) {
    addMsg('agent', '还差 ' + missing.length + ' 项必填，我先问您：' + missing[0].q);
    state.pending = Object.assign({ section: missing[0].section }, missing[0]);
    setQuick((missing[0].quick || []).slice(0, 6).concat(missing[0].req ? [] : ['跳过']));
    return;
  }
  state.phase = 'saved';
  state.recordId = 'REC-' + isoDate(0).replace(/-/g, '') + '-0001';
  safetyCheck();
  addMsg('agent', '已记好了，记录编号 ' + state.recordId + '。下次要记录直接说就行。');
  setQuick(['重新开始']);
  renderAll();
}

function submit(raw) {
  var text = String(raw || '').trim();
  if (!text) return;
  addMsg('farmer', text);
  $('chatInput').value = '';

  if (state.phase === 'saved') {
    if (/重新开始|重置/.test(text)) { reset(); return; }
    if (/保存/.test(text)) { addMsg('agent', '这条记录已经保存了，点「重置」可再记一条。'); return; }
  }

  if (state.phase === 'confirm') {
    if (/^保存|对|没问题|就这些/.test(text)) { saveRecord(); return; }
    var m = text.match(/改(.+)/);
    if (m) {
      var f = findByLabel(m[1].replace(/一下|的|吧/g, ''));
      if (f) {
        delete state.values[f.section][f.key];
        state.unknown = state.unknown.filter(function (x) { return x !== f.key; });
        state.estimated = state.estimated.filter(function (x) { return x !== f.key; });
        addMsg('agent', '好，我们改【' + f.label + '】。' + f.q);
        state.pending = Object.assign({ section: f.section }, f);
        state.phase = 'collecting';
        setQuick((f.quick || []).slice(0, 6));
        renderAll();
        return;
      }
    }
    addMsg('agent', '可以说「保存」，或者说「改用药量」这样的来修改某项。');
    return;
  }

  if (!state.task) {
    var id = detectTask(text);
    if (!id) {
      addMsg('agent', '没太听明白，您是想记这六类里的哪一种？');
      setQuick(TASKS.map(function (t) { return t.name; }));
      return;
    }
    selectTask(id);
    return;
  }

  if (!state.pending) { askNext(); return; }
  var f = state.pending;
  var parsed = parseAnswer(f, text);
  if (parsed.kind === 'reject') {
    if (parsed.warn && parsed.msg) state.warnings.push(parsed.msg);
    addMsg('agent', parsed.msg);
    return;
  }
  var section = f.section;
  if (parsed.kind === 'unknown') {
    state.values[section][f.key] = null;
    if (state.unknown.indexOf(f.key) < 0) state.unknown.push(f.key);
    addMsg('agent', '好，这项先标「待补」，不瞎填。');
  } else {
    state.values[section][f.key] = parsed.value;
    if (parsed.estimated && state.estimated.indexOf(f.key) < 0) state.estimated.push(f.key);
    if (parsed.extras) {
      Object.keys(parsed.extras).forEach(function (k) {
        state.values[section][k] = parsed.extras[k];
        var extraField = findField(k);
        if (extraField && state.estimated.indexOf(k) < 0) state.estimated.push(k);
      });
    }
    var extraNote = parsed.estimated ? '（按估算记的）' : '';
    if (extraFieldNote(f, text)) extraNote += ' ' + extraFieldNote(f, text);
    addMsg('agent', '记下了：' + f.label + ' ' + displayValue(f, parsed.value) + extraNote + '。');
  }
  state.pending = null;
  setQuick([]);
  safetyCheck();
  renderAll();
  askNext();
}

function extraFieldNote(f, text) {
  if (f.key === 'dosage_per_mu' && /(克|毫升|ml|g\b)/i.test(text)) return '单位我也记下来了。';
  return '';
}

function reset(silent) {
  stopDemo();
  state.task = null;
  state.values = { common: {}, task_data: {} };
  state.unknown = [];
  state.estimated = [];
  state.warnings = [];
  state.pending = null;
  state.phase = 'idle';
  state.recordId = null;
  if (!silent) {
    $('chat').textContent = '';
    addMsg('agent', '您好，我是农事记录助手。选一个任务，或直接告诉我您今天在地里干了什么——我问几个简单问题，大概 2 分钟，随时可以改。');
  }
  setQuick([]);
  renderAll();
}

function demoAnswer(f) {
  if (!f) return '跳过';
  var v = allValues();
  if (f.key === 'dosage_unit' && v.dosage_per_mu !== undefined) return '跳过';
  var over = DEMO_OVERRIDE[state.task] || {};
  if (over[f.key] !== undefined) return over[f.key];
  if (DEMO_ANSWERS[f.key] !== undefined) return DEMO_ANSWERS[f.key];
  var opts = enumOptions(f);
  if (f.type === 'boolean' || (f.type === 'text' && /是否|有没有/.test(f.q))) return '是';
  if (f.type === 'enum' && opts.length) return opts[0].value;
  if (f.type === 'date') return '7天后';
  if (f.type === 'number') return '10';
  return '示例' + f.label;
}

function stopDemo() {
  if (state.timer) { clearInterval(state.timer); state.timer = null; }
  if (state.demo) {
    state.demo = false;
    $('demoBtn').textContent = '▶ 一键演示';
  }
}

function startDemo() {
  if (state.demo) { stopDemo(); return; }
  if (!state.task) selectTask('spraying');
  state.demo = true;
  $('demoBtn').textContent = '■ 停止演示';
  state.timer = setInterval(function () {
    if (state.phase === 'saved') { stopDemo(); return; }
    if (state.phase === 'confirm') { submit('保存'); stopDemo(); return; }
    submit(demoAnswer(state.pending));
  }, 900);
}

function bind() {
  $('chatForm').addEventListener('submit', function (e) {
    e.preventDefault();
    stopDemo();
    submit($('chatInput').value);
  });
  $('resetBtn').addEventListener('click', function () { reset(); });
  $('demoBtn').addEventListener('click', startDemo);
  $('copyBtn').addEventListener('click', function () {
    var text = $('jsonOutput').textContent;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { $('copyBtn').textContent = '已复制'; setTimeout(function () { $('copyBtn').textContent = '复制 JSON'; }, 1500); });
    } else {
      $('copyBtn').textContent = '请手动复制';
    }
  });
}

bind();
renderAll();
