#!/usr/bin/env python3
"""农事任务技能包自动化测试。

运行：python scripts/test_skills.py
覆盖：
  1. 技能目录与 frontmatter
  2. 任务目录与专项技能路径
  3. 必填字段三处一致性（技能表格 / 任务目录 / 校验脚本）
  4. 字段字典与技能表格覆盖
  5. 六类任务样例记录与示例记录正例校验
  6. 校验脚本对缺字段、坏日期、越界数值的拦截能力
  7. 关键话术章节与安全提示存在性

退出码：0 全部通过，1 存在失败项。
"""

import copy
import importlib.util
import json
import re
import sys
from pathlib import Path

AGENT_DIR = Path(__file__).resolve().parents[1]
SKILLS_DIR = AGENT_DIR.parent
TASK_IDS = ["sowing", "spraying", "weeding", "fertilizing", "irrigation", "harvest"]
ALL_SKILLS = ["agri-task-agent"] + ["agri-task-" + task_id for task_id in TASK_IDS]

passed = 0
failed = 0


def check(name, condition, detail=""):
    global passed, failed
    ok = bool(condition)
    if ok:
        passed += 1
    else:
        failed += 1
    suffix = ("  -> " + detail) if detail and not ok else ""
    print("[%s] %s%s" % ("PASS" if ok else "FAIL", name, suffix))
    return ok


def read(path):
    return Path(path).read_text(encoding="utf-8")


def frontmatter(path):
    text = read(path)
    match = re.match(r"^---\n(.*?)\n---", text, re.DOTALL)
    if not match:
        return {}
    result = {}
    for line in match.group(1).splitlines():
        if ":" in line:
            key, value = line.split(":", 1)
            result[key.strip()] = value.strip()
    return result


TABLE_ROW = re.compile(
    r"^\|\s*\d+\s*\|\s*`([a-z0-9_]+)`\s*\|[^|]*\|[^|]*\|\s*(是|否|条件必填)\s*\|"
)


def table_fields(text):
    fields = {}
    for line in text.splitlines():
        match = TABLE_ROW.match(line)
        if match:
            fields[match.group(1)] = match.group(2)
    return fields


def backticked(text):
    return set(re.findall(r"`([a-z0-9_]+)`", text))


spec = importlib.util.spec_from_file_location(
    "validate_record", AGENT_DIR / "scripts" / "validate_record.py"
)
validator = importlib.util.module_from_spec(spec)
spec.loader.exec_module(validator)

print("== 1. 技能结构与 frontmatter ==")
skill_dirs = sorted(path for path in SKILLS_DIR.iterdir() if path.is_dir() and path.name.startswith("agri-task-"))
check("技能目录共 7 个", len(skill_dirs) == 7, str([path.name for path in skill_dirs]))
for name in ALL_SKILLS:
    path = SKILLS_DIR / name / "SKILL.md"
    if not check("%s/SKILL.md 存在" % name, path.exists()):
        continue
    meta = frontmatter(path)
    check("%s name 与目录一致" % name, meta.get("name") == name, repr(meta.get("name")))
    description = meta.get("description", "")
    check(
        "%s description 完整" % name,
        len(description) > 20 and "TODO" not in description and "<" not in description and ">" not in description,
        description[:40],
    )
    check("%s agent_created 标记" % name, meta.get("agent_created") == "true", repr(meta.get("agent_created")))

print("\n== 2. 任务目录一致性 ==")
catalog = json.loads(read(AGENT_DIR / "assets" / "task-catalog.json"))
tasks = {task["id"]: task for task in catalog["tasks"]}
check("任务目录含 6 类任务", set(tasks) == set(TASK_IDS), str(sorted(tasks)))
for task_id in TASK_IDS:
    task = tasks.get(task_id, {})
    check("%s 别名非空" % task_id, bool(task.get("aliases")))
    check("%s 快捷选项非空" % task_id, bool(task.get("quick_replies")))
    check("%s 必填项非空" % task_id, bool(task.get("required_task_keys")))
    skill_path = AGENT_DIR / task.get("skill_path", "")
    check("%s 专项技能路径有效" % task_id, skill_path.exists(), str(skill_path))

print("\n== 3. 必填字段一致性 ==")
for task_id in TASK_IDS:
    text = read(SKILLS_DIR / ("agri-task-" + task_id) / "SKILL.md")
    skill_required = {key for key, flag in table_fields(text).items() if flag == "是"}
    catalog_required = set(tasks[task_id]["required_task_keys"])
    validator_required = set(validator.TASK_REQUIRED[task_id])
    check(
        "%s 技能表格 = 任务目录必填" % task_id,
        skill_required == catalog_required,
        "技能=%s 目录=%s" % (sorted(skill_required), sorted(catalog_required)),
    )
    check(
        "%s 任务目录 = 校验脚本必填" % task_id,
        catalog_required == validator_required,
        "目录=%s 脚本=%s" % (sorted(catalog_required), sorted(validator_required)),
    )

print("\n== 4. 字段字典覆盖 ==")
schema_text = read(AGENT_DIR / "references" / "data-schema.md")
for task_id in TASK_IDS:
    match = re.search(r"^\*\*%s\*\*：(.*)$" % task_id, schema_text, re.MULTILINE)
    schema_keys = backticked(match.group(1)) if match else set()
    table_keys = set(table_fields(read(SKILLS_DIR / ("agri-task-" + task_id) / "SKILL.md")))
    check(
        "%s 字段字典与技能表格一致" % task_id,
        schema_keys == table_keys,
        "仅字典=%s 仅表格=%s" % (sorted(schema_keys - table_keys), sorted(table_keys - schema_keys)),
    )

common_table = set(table_fields(read(AGENT_DIR / "references" / "common-fields.md")))
common_match = re.search(r"^`plot_id`.*$", schema_text, re.MULTILINE)
schema_common = backticked(common_match.group(0)) if common_match else set()
check(
    "公共字段字典与表格一致",
    common_table == schema_common,
    "仅字典=%s 仅表格=%s" % (sorted(schema_common - common_table), sorted(common_table - schema_common)),
)

print("\n== 5. 样例记录校验（正例）==")
records = json.loads(read(AGENT_DIR / "assets" / "test_records.json"))
check("样例记录共 6 条", len(records) == 6, str(len(records)))
for record in records:
    errors, _ = validator.validate(record)
    check("%s 样例通过校验" % record.get("task_type"), not errors, "; ".join(errors))
    check(
        "%s 样例顶层结构完整" % record.get("task_type"),
        set(record) == {"task_type", "common", "task_data", "meta"},
        str(sorted(record)),
    )
example = json.loads(read(AGENT_DIR / "assets" / "example_record.json"))
errors, _ = validator.validate(example)
check("example_record.json 通过校验", not errors, "; ".join(errors))

print("\n== 6. 校验脚本拦截能力（负例）==")
base = copy.deepcopy(records[0])

bad = copy.deepcopy(base)
bad["common"].pop("plot_id")
errors, _ = validator.validate(bad)
check("拦截公共必填缺失", any("公共字段缺失：plot_id" in error for error in errors), str(errors))

bad = copy.deepcopy(base)
bad["task_data"].pop("sowing_method")
errors, _ = validator.validate(bad)
check("拦截专项必填缺失", any("专项字段缺失：sowing_method" in error for error in errors), str(errors))

bad = copy.deepcopy(base)
bad["common"]["work_date"] = "2026-13-99"
errors, _ = validator.validate(bad)
check("拦截非法日期格式", any("YYYY-MM-DD" in error for error in errors), str(errors))

bad = copy.deepcopy(base)
bad["common"]["work_date"] = "2099-01-01"
errors, _ = validator.validate(bad)
check("拦截未来日期", any("不能晚于今天" in error for error in errors), str(errors))

bad = copy.deepcopy(base)
bad["common"]["plot_area_mu"] = -1
errors, _ = validator.validate(bad)
check("拦截越界数值", any("plot_area_mu" in error for error in errors), str(errors))

harvest = copy.deepcopy(records[5])
harvest["task_data"]["yield_per_mu_kg"] = 999
errors, warnings = validator.validate(harvest)
check(
    "识别亩产不一致警告",
    not errors and any("yield_per_mu_kg" in warning for warning in warnings),
    str(warnings),
)

print("\n== 7. 话术与安全提示 ==")
for task_id in TASK_IDS:
    text = read(SKILLS_DIR / ("agri-task-" + task_id) / "SKILL.md")
    for section in ["字段清单", "问答流程", "口语归一化", "输出与映射"]:
        check("%s 含「%s」章节" % (task_id, section), section in text)

check(
    "打药技能含安全间隔期提示",
    "安全间隔期" in read(SKILLS_DIR / "agri-task-spraying" / "SKILL.md"),
)
check(
    "除草技能含定向喷雾提示",
    "定向喷雾" in read(SKILLS_DIR / "agri-task-weeding" / "SKILL.md"),
)
check(
    "收获技能含秸秆禁烧提示",
    "焚烧" in read(SKILLS_DIR / "agri-task-harvest" / "SKILL.md"),
)

print("\n== 汇总 ==")
print("通过 %d 项，失败 %d 项" % (passed, failed))
sys.exit(1 if failed else 0)
