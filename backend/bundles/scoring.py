"""How a custom bundle scores, from its manifest's optional "scoring" block, so any game can have a leaderboard.

    "scoring": {"type": "points", "max": 5000, "label": "points", "better": "higher", "leaderboard": true}

- type: "percent" (the default: LMSBridge.submit({rawScore}) is 0-100) or "points" (rawScore is the game's own
  points, 0 to max).
- better: "higher" (most points wins, the default) or "lower" (fewest moves or seconds wins).
- label: the word shown after the number in the app ("points", "moves", "seconds").
- leaderboard: false for bundles where a ranking makes no sense. Staff can also switch it off per activity.
"""

MAX_POINTS = 1_000_000
DEFAULT = {"type": "percent", "max": 100, "label": "%", "better": "higher", "leaderboard": True}


def check(raw) -> tuple[dict, list[str]]:
    """The cleaned scoring block and the problems found in it (plain sentences for the upload report)."""
    if raw is None:
        return dict(DEFAULT), []
    if not isinstance(raw, dict):
        return dict(DEFAULT), ["scoring must be an object, e.g. {\"type\": \"points\", \"max\": 5000}."]
    errors = []
    kind = raw.get("type", "percent")
    if kind not in ("percent", "points"):
        errors.append("scoring.type must be \"percent\" or \"points\".")
        kind = "percent"
    better = raw.get("better", "higher")
    if better not in ("higher", "lower"):
        errors.append("scoring.better must be \"higher\" or \"lower\".")
        better = "higher"
    top = 100
    if kind == "points":
        top = raw.get("max")
        if not isinstance(top, int) or isinstance(top, bool) or not 1 <= top <= MAX_POINTS:
            errors.append(f"scoring.max must be a whole number from 1 to {MAX_POINTS:,} for a points game.")
            top = MAX_POINTS
    label = raw.get("label", "%" if kind == "percent" else "points")
    if not isinstance(label, str) or not 1 <= len(label.strip()) <= 20 or "<" in label or ">" in label:
        errors.append("scoring.label must be a short word, e.g. \"points\" (20 letters at most).")
        label = "%" if kind == "percent" else "points"
    board = raw.get("leaderboard", True)
    if not isinstance(board, bool):
        errors.append("scoring.leaderboard must be true or false.")
        board = True
    return {"type": kind, "max": top, "label": label.strip(), "better": better, "leaderboard": board}, errors


def scoring_of(bundle) -> dict:
    """Never raises: a bundle uploaded before scoring existed scores as a percent."""
    return check((bundle.manifest or {}).get("scoring"))[0]


def beats(a: int, b: int | None, better: str) -> bool:
    """Is score a better than the best so far, b?"""
    return b is None or (a < b if better == "lower" else a > b)
