"""Создание локального справочника подсказок Smart Route из таблицы ДТП."""
from argparse import ArgumentParser
from collections import Counter
import json
from pathlib import Path
import re


def clean(value):
    return re.sub(r"\s+", " ", str(value or "")).strip(" ,;\t")


def find_table(path):
    if path and path.is_file():
        return path
    roots = [path] if path else [
        Path.home() / "Downloads" / "Accident-AI-Russia",
        Path("data"),
    ]
    tables = sorted({f.resolve() for root in roots if root.is_dir()
                     for f in root.rglob("*accidents*.parquet")})
    if len(tables) != 1:
        raise SystemExit("Укажи путь к таблице *_accidents_*.parquet через --data.")
    return tables[0]


def build_index(table, limit):
    import pyarrow.parquet as pq

    counts = Counter()
    parquet = pq.ParquetFile(table)
    for batch in parquet.iter_batches(columns=["region", "county", "address"], batch_size=50000):
        for row in batch.to_pylist():
            address = clean(row["address"])
            if not address or address.casefold() in {"нет", "не указано", "неизвестно", "none", "-"}:
                continue
            parts = []
            for part in (clean(row["region"]), clean(row["county"]), address):
                if part and part.casefold() not in {p.casefold() for p in parts}:
                    parts.append(part)
            label = ", ".join(parts)
            if 3 <= len(label) <= 250:
                counts[label] += 1
    return [label for label, _ in counts.most_common(limit or None)]


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=Path, help="Parquet-файл ДТП или папка с ним")
    parser.add_argument("--limit", type=int, default=150000, help="Число подсказок; 0 — все")
    args = parser.parse_args()
    if args.limit < 0:
        parser.error("--limit должен быть неотрицательным.")
    table = find_table(args.data)
    labels = build_index(table, args.limit)
    output = Path(__file__).resolve().parent / "docs" / "route-addresses.json"
    temp = output.with_suffix(".tmp")
    temp.write_text(json.dumps(labels, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    temp.replace(output)
    print(f"Готово: {len(labels):,} адресов → {output}")


if __name__ == "__main__":
    main()
