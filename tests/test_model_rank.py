from scripts.model_rank import rank_models


def test_rank_models_and_pareto_dominance():
    models = [
        {
            "name": "A",
            "reasoning": 90,
            "json": 90,
            "speed": 90,
            "context": 90,
            "price": 90,
            "open_weights": 100,
        },
        {
            "name": "B",
            "reasoning": 70,
            "json": 70,
            "speed": 70,
            "context": 70,
            "price": 70,
            "open_weights": 0,
        },
    ]
    weights: dict[str, float] = {
        "reasoning": 3,
        "json": 3,
        "speed": 3,
        "context": 2,
        "price": 3,
        "open_weights": 1,
    }
    ranked = rank_models(models, weights)
    assert ranked[0]["name"] == "A"
    assert ranked[0]["pareto"] is True
    assert ranked[1]["pareto"] is False
