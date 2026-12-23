import argparse
from collections.abc import Mapping, Sequence
import csv
import json
from pathlib import Path
from typing import Any

CRITERIA = ("reasoning", "json", "speed", "context", "price", "open_weights")


def is_pareto_optimal(
    candidate: dict[str, Any],
    all_models: Sequence[dict[str, Any]],
) -> bool:
    for other in all_models:
        if other["name"] == candidate["name"]:
            continue
        if all(other[k] >= candidate[k] for k in CRITERIA) and any(
            other[k] > candidate[k] for k in CRITERIA
        ):
            return False
    return True


def rank_models(
    models: Sequence[dict[str, Any]],
    weights: dict[str, float],
) -> list[dict[str, Any]]:
    """Compute weighted scores and Pareto optimality across candidate models."""
    total_w = sum(max(0.0, float(weights.get(k, 0.0))) for k in CRITERIA) or 1.0
    ranked: list[dict[str, Any]] = []

    for model in models:
        score = sum(
            float(model[k]) * (max(0.0, float(weights.get(k, 0.0))) / total_w)
            for k in CRITERIA
        )
        ranked.append(
            {
                "name": str(model["name"]),
                "score": round(score, 2),
                "pareto": is_pareto_optimal(model, models),
            }
        )

    return sorted(ranked, key=lambda item: item["score"], reverse=True)


def load_models_csv(path: Path) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    with path.open(encoding="utf-8", newline="") as fh:
        for row in csv.DictReader(fh):
            item: dict[str, Any] = {"name": (row.get("name") or "Unnamed").strip()}
            for k in CRITERIA:
                item[k] = float(row.get(k) or 0.0)
            rows.append(item)
    return rows


def main(argv: Sequence[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description="Rank candidate LLMs from a CSV.")
    parser.add_argument("input", type=Path, help="Path to models.csv")
    parser.add_argument(
        "--weights",
        type=str,
        default="3,3,3,2,3,1",
        help="Comma-separated weights: reasoning,json,speed,context,price,open_weights",
    )
    args = parser.parse_args(argv)

    parsed_w = [float(x.strip()) for x in args.weights.split(",")]
    if len(parsed_w) != len(CRITERIA):
        raise ValueError(f"Expected {len(CRITERIA)} comma-separated weights.")
    weights: dict[str, float] = dict(zip(CRITERIA, parsed_w))
    ranked = rank_models(load_models_csv(args.input), weights)
    print(json.dumps(ranked, indent=2))


if __name__ == "__main__":
    main()
