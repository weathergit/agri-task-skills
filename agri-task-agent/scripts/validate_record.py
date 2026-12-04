#!/usr/bin/env python3
"""Validate one agri task record before writing it to the APP form.

Usage:
    python validate_record.py record.json
    cat record.json | python validate_record.py

Prints JSON: {"valid": bool, "errors": [...], "warnings": [...]}
Exit code 0 when valid, 1 otherwise.
"""

import json
import sys
from datetime import date, datetime

COMMON_REQUIRED = ["plot_id", "plot_area_mu", "work_date", "crop_name", "operator_name"]

TASK_REQUIRED = {
    "sowing": ["sowing_method", "seed_rate_kg_mu", "seed_treatment"],
    "spraying": ["target_type", "target_name", "pesticide_name", "dosage_per_mu", "dosage_unit", "water_volume_l_mu", "application_method"],
    "weeding": ["method", "weed_species", "weed_density"],
    "fertilizing": ["fertilizer_category", "fertilizer_name", "dosage_kg_mu", "application_stage", "application_method"],
    "irrigation": ["irrigation_method", "water_source", "water_volume_m3_mu"],
    "harvest": ["harvest_method", "harvest_area_mu", "yield_kg", "moisture_pct"],
}

NUMERIC_RANGES = {
    "plot_area_mu": (0.01, 100000),
    "temperature_c": (-40, 60),
    "humidity_pct": (0, 100),
    "wind_level": (0, 12),
    "rain_24h_mm": (0, 1000),
    "seed_rate_kg_mu": (0, 1000),
    "dosage_per_mu": (0, 10000),
    "water_volume_l_mu": (0, 5000),
    "dosage_kg_mu": (0, 10000),
    "water_volume_m3_mu": (0, 10000),
    "harvest_area_mu": (0.01, 100000),
    "yield_kg": (0, 50000),
    "moisture_pct": (0, 100),
    "duration_hours": (0, 24),
}


def is_blank(value):
    return value is None or (isinstance(value, str) and not value.strip())


def parse_date(text):
    if isinstance(text, date) and not isinstance(text, datetime):
        return text
    if isinstance(text, str):
        try:
            return datetime.strptime(text.strip(), "%Y-%m-%d").date()
        except ValueError:
            return None
    return None


def validate(record):
    errors = []
    warnings = []

    if not isinstance(record, dict):
        return ["记录必须是 JSON 对象"], warnings

    task_type = record.get("task_type")
    if task_type not in TASK_REQUIRED:
        errors.append("task_type 无效或缺失：%s" % task_type)
        return errors, warnings

    common = record.get("common") or {}
    task_data = record.get("task_data") or {}
    meta = record.get("meta") or {}

    if not isinstance(common, dict) or not isinstance(task_data, dict):
        errors.append("common 与 task_data 必须是 JSON 对象")
        return errors, warnings

    for key in COMMON_REQUIRED:
        if is_blank(common.get(key)):
            errors.append("公共字段缺失：%s" % key)

    for key in TASK_REQUIRED[task_type]:
        if is_blank(task_data.get(key)):
            errors.append("专项字段缺失：%s" % key)

    all_fields = dict(common)
    all_fields.update(task_data)
    for key, (low, high) in NUMERIC_RANGES.items():
        value = all_fields.get(key)
        if value is None or isinstance(value, bool):
            continue
        if not isinstance(value, (int, float)) or not (low <= value <= high):
            errors.append("数值异常：%s = %r（应在 %s—%s 之间）" % (key, value, low, high))

    work_date = parse_date(common.get("work_date"))
    if common.get("work_date") and work_date is None:
        errors.append("work_date 格式应为 YYYY-MM-DD")
    elif work_date and work_date > date.today():
        errors.append("work_date 不能晚于今天")

    recheck = parse_date(task_data.get("recheck_date"))
    effect_check = parse_date(task_data.get("effect_check_date"))
    for key, value in (("recheck_date", recheck), ("effect_check_date", effect_check)):
        if task_data.get(key) and value is None:
            errors.append("%s 格式应为 YYYY-MM-DD" % key)
        elif value and work_date and value < work_date:
            errors.append("%s 不能早于 work_date" % key)

    if task_type == "harvest":
        area = task_data.get("harvest_area_mu")
        if isinstance(area, (int, float)) and area > 0:
            expected = round(task_data.get("yield_kg", 0) / area, 2)
            given = task_data.get("yield_per_mu_kg")
            if given is not None and abs(float(given) - expected) > 1:
                warnings.append("yield_per_mu_kg 与产量/面积不一致，建议记为 %s" % expected)

    if task_type == "spraying" and isinstance(common.get("wind_level"), (int, float)):
        if common["wind_level"] > 3:
            warnings.append("风力大于 3 级，已提示农户不宜施药")
    if task_type == "spraying" and isinstance(common.get("rain_24h_mm"), (int, float)):
        if common["rain_24h_mm"] > 0:
            warnings.append("24 小时内有降雨，已提示农户注意药效")

    for key in meta.get("unknown_fields", []) or []:
        warnings.append("待补字段：%s" % key)

    if meta.get("status") not in ("draft", "saved"):
        warnings.append("meta.status 应为 draft 或 saved")

    return errors, warnings


def main():
    if len(sys.argv) > 1:
        with open(sys.argv[1], "r", encoding="utf-8") as handle:
            raw = handle.read()
    else:
        raw = sys.stdin.read()
    try:
        record = json.loads(raw)
    except json.JSONDecodeError as exc:
        print(json.dumps({"valid": False, "errors": ["JSON 解析失败：%s" % exc], "warnings": []}, ensure_ascii=False))
        sys.exit(1)

    errors, warnings = validate(record)
    print(json.dumps({"valid": not errors, "errors": errors, "warnings": warnings}, ensure_ascii=False, indent=2))
    sys.exit(1 if errors else 0)


if __name__ == "__main__":
    main()
