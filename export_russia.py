"""Экспорт обученного Accident AI Russia (CatBoost + OneHot + калибровка) для сайта.
Запуск в том же Python-окружении, где обучалась модель:
python export_russia.py /путь/к/accident_ai_russia.joblib
Требуется Node.js для обязательной сверки Python и JavaScript.
Загружайте joblib только из доверенного источника: pickle может исполнять код.
"""
import argparse
import json
import subprocess
import tempfile
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from catboost import CatBoostClassifier

ROOT = Path(__file__).resolve().parent
CAT = ['region', 'county', 'light', 'weather', 'road_conditions', 'nearby']
NUM = ['longitude', 'latitude', 'hour_sin', 'hour_cos', 'weekday', 'month_sin', 'month_cos']


def features(rows):
    # Точно та же обработка, что в Accident_AI_Russia.py.
    df = pd.DataFrame(rows)
    date = pd.to_datetime(df['datetime'], errors='coerce', format='ISO8601')
    x = df[CAT + ['longitude', 'latitude']].copy()
    for c in CAT:
        x[c] = x[c].fillna('Неизвестно').astype(str)
    x['hour_sin'] = np.sin(2 * np.pi * date.dt.hour / 24)
    x['hour_cos'] = np.cos(2 * np.pi * date.dt.hour / 24)
    x['weekday'] = date.dt.dayofweek
    x['month_sin'] = np.sin(2 * np.pi * (date.dt.month - 1) / 12)
    x['month_cos'] = np.cos(2 * np.pi * (date.dt.month - 1) / 12)
    return x[CAT + NUM]


def export(bundle, metrics):
    model = bundle['model']
    if not isinstance(model, CatBoostClassifier) or bundle['target'] != 'fatal':
        raise ValueError('Этот экспорт рассчитан на CatBoost и цель fatal.')
    prep = bundle['preprocessor']
    enc = prep.named_transformers_['cat']
    if enc.drop is not None or enc.handle_unknown != 'ignore':
        raise ValueError('Неожиданная конфигурация OneHotEncoder.')
    maps, options, rare_examples = {}, {}, {}
    offset = 0
    # OneHotEncoder: частые категории по порядку, редкие в общем последнем столбце.
    for name, categories, rare in zip(CAT, enc.categories_, enc.infrequent_categories_):
        rare = set() if rare is None else set(map(str, rare))
        frequent = [str(v) for v in categories if str(v) not in rare]
        mapping = {v: offset + i for i, v in enumerate(frequent)}
        mapping.update({v: offset + len(frequent) for v in rare})
        maps[name] = mapping
        options[name] = [v for v in frequent if v]
        # Одна реальная редкая категория позволяет выбрать общий редкий столбец.
        if rare:
            example = next((v for v in sorted(rare) if v), None)
            if example is not None:
                options[name].append(example)
                rare_examples[name] = example
        offset += len(frequent) + bool(rare)
    medians = prep.named_transformers_['num'].statistics_.tolist()
    width = offset + len(NUM)
    # CatBoost после joblib.load может вернуть n_features_in_ == 0.
    # Список имён признаков сохраняется в нативной модели.
    model_width = len(model.feature_names_)
    prep_width = len(prep.get_feature_names_out())
    if len(medians) != len(NUM) or width != prep_width or width != model_width:
        raise ValueError(f'Размер признаков не совпадает: экспорт={width}, '
                         f'препроцессор={prep_width}, CatBoost={model_width}.')
    with tempfile.TemporaryDirectory() as tmp:
        p = Path(tmp) / 'catboost.json'
        model.save_model(str(p), format='json')
        native = json.loads(p.read_text(encoding='utf-8'))
    # CatBoost обучен на числовых one-hot признаках и симметричных деревьях.
    idx = {f['feature_index']: f['flat_feature_index']
           for f in native['features_info']['float_features']}
    trees = []
    for tree in native['oblivious_trees']:
        splits = tree['splits'] or []
        if any(s['split_type'] != 'FloatFeature' for s in splits):
            raise ValueError('Неподдерживаемый тип разделения дерева.')
        trees.append({'splits': [[idx[s['float_feature_index']], s['border']] for s in splits],
                      'leaves': tree['leaf_values']})
    scale, bias = native['scale_and_bias']
    cal = bundle['calibrator']
    if list(cal.classes_) != [0, 1]:
        raise ValueError('Неожиданные классы калибратора.')
    return {'format': 1, 'target': 'fatal', 'winner': bundle['winner'],
            'threshold': float(bundle['threshold']), 'metrics': metrics,
            'width': width, 'numeric_start': offset, 'medians': medians,
            'categories': maps, 'options': options, 'rare_examples': rare_examples, 'trees': trees,
            'scale': scale, 'bias': bias[0],
            'calibration': [float(cal.coef_[0, 0]), float(cal.intercept_[0])]}


def verify(bundle, exported, data):
    # Проверяем совпадение браузерных вероятностей с оригинальным Python.
    rng = np.random.default_rng(42)
    rows = []
    for i in range(128):
        row = {c: list(exported['categories'][c])[rng.integers(len(exported['categories'][c]))] for c in CAT}
        if i % 7 == 0:
            row[CAT[i % len(CAT)]] = 'Новая категория для теста'
        if i % 11 == 0:
            row[CAT[i % len(CAT)]] = None
        row.update(longitude=float(rng.uniform(30, 100)), latitude=float(rng.uniform(45, 65)),
                   datetime=f'2026-{i%12+1:02d}-{i%28+1:02d}T{i%24:02d}:30')
        rows.append(row)
    if data:
        import pyarrow.parquet as pq
        batch = next(pq.ParquetFile(data).iter_batches(batch_size=512,
                     columns=CAT + ['longitude', 'latitude', 'datetime']))
        for row in batch.to_pylist():
            if row['datetime'] is not None:
                row['datetime'] = row['datetime'].isoformat()
                for c in ['longitude', 'latitude']:
                    if row[c] is not None and not np.isfinite(row[c]):
                        row[c] = None
                rows.append(row)
    x = bundle['preprocessor'].transform(features(rows)).astype(np.float32)
    raw = bundle['model'].predict_proba(x)[:, 1]
    raw = np.clip(raw, 1e-6, 1 - 1e-6)
    expected = bundle['calibrator'].predict_proba(np.log(raw/(1-raw)).reshape(-1, 1))[:, 1]
    code = "const fs=require('fs');const p=require(process.argv[1]);const d=JSON.parse(fs.readFileSync(0,'utf8'));console.log(JSON.stringify(d.rows.map(r=>p(d.model,r))));"
    proc = subprocess.run(['node', '-e', code, str(ROOT/'docs'/'russia.js')],
                          input=json.dumps({'model': exported, 'rows': rows}, ensure_ascii=False, allow_nan=False),
                          text=True, capture_output=True, check=True)
    actual = np.asarray(json.loads(proc.stdout), dtype=float)
    error = float(np.max(np.abs(actual - expected)))
    if not np.isfinite(error) or error > 1e-6:
        raise ValueError(f'Python и JavaScript не совпадают: max error = {error}. Экспорт отменён.')
    print(f'Проверено {len(rows)} прогнозов Python/JS; max error = {error:.3g}')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('model', type=Path)
    parser.add_argument('--data', type=Path, help='Дополнительная сверка на реальных строках Parquet')
    parser.add_argument('--output', type=Path, default=ROOT/'docs'/'russia-model.json')
    args = parser.parse_args()
    bundle = joblib.load(args.model)
    metrics_path = args.model.with_name('metrics.json')
    metrics = json.loads(metrics_path.read_text(encoding='utf-8')) if metrics_path.exists() else {}
    if metrics and (metrics.get('winner') != bundle['winner'] or metrics.get('target') != bundle['target'] or
                    abs(metrics.get('threshold', -1) - bundle['threshold']) > 1e-9):
        raise ValueError('metrics.json не соответствует модели.')
    exported = export(bundle, metrics)
    verify(bundle, exported, args.data)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    tmp = args.output.with_suffix('.tmp')
    tmp.write_text(json.dumps(exported, ensure_ascii=False, separators=(',', ':'), allow_nan=False), encoding='utf-8')
    tmp.replace(args.output)
    print(f'Готово: {args.output} ({args.output.stat().st_size/1024/1024:.2f} МБ)')


if __name__ == '__main__':
    main()
