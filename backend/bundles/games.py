"""Best scores and leaderboards for custom bundle games (scoring.py says how each bundle scores).

Leaderboards show a first name and last initial only (cohorts.service.display_name), never phone numbers, and only
students who left "Show me on game leaderboards" on. A student always sees their own best and rank.
"""

from django.core.cache import cache
from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.response import Response
from rest_framework.views import APIView

from content.models import Activity

from .models import GameBadge, GameScore
from .scoring import beats, scoring_of

TOP = 20
# Rank badges: (key, place to reach, fewest players the badge needs). A badge needs a real field behind it, so "Top 10"
# means a top-10 place among at least 20 players; Champion needs at least 2. The app has the same list (RANK_BADGES).
BADGES = [("top20", 20, 40), ("top10", 10, 20), ("top5", 5, 10), ("podium", 3, 6), ("champion", 1, 2)]
TABLE_KEY = "games:overall"
TABLE_SECONDS = 60


def record(user, activity, value: int) -> dict:
    """Save a finished play. Returns {best, previous, new_best, rank, players} for the result screen."""
    sc = scoring_of(activity.custom.bundle)
    value = max(0, min(int(value), sc["max"]))
    with transaction.atomic():
        row = GameScore.objects.select_for_update().filter(user=user, exercise=activity).first()
        previous = row.best if row else None
        if row is None:
            row = GameScore.objects.create(user=user, exercise=activity, best=value, best_at=timezone.now())
        else:
            row.plays += 1
            fields = ["plays"]
            if beats(value, row.best, sc["better"]):
                row.best, row.best_at = value, timezone.now()
                fields += ["best", "best_at"]
            row.save(update_fields=fields)
    cache.delete(TABLE_KEY)  # the next rank looks at the new scores at once
    return {"score": value, "best": row.best, "previous": previous, "new_best": beats(value, previous, sc["better"]), **rank_of(row, sc), "overall": overall_rank(user)}


def visible(activity):
    """Scores that may appear on the board: active students who haven't hidden themselves."""
    return GameScore.objects.filter(exercise=activity, user__is_active=True, user__role="", user__on_leaderboards=True)


def rank_of(row, sc) -> dict:
    """Where this best would sit on the board (computed even when the student is hidden, for their eyes only)."""
    better = Q(best__lt=row.best) if sc["better"] == "lower" else Q(best__gt=row.best)
    ahead = visible(row.exercise).filter(better | Q(best=row.best, best_at__lt=row.best_at)).exclude(user_id=row.user_id).count()
    return {"rank": ahead + 1, "players": visible(row.exercise).count()}


def board_enabled(activity) -> bool:
    c = getattr(activity, "custom", None)
    return bool(c and c.is_game and c.leaderboard and scoring_of(c.bundle)["leaderboard"])


def best_scores(user) -> dict:
    """{activity slug: best} for the bootstrap, one query."""
    if not (user and user.is_authenticated):
        return {}
    return dict(GameScore.objects.filter(user=user).values_list("exercise__slug", "best"))


def points_of(best: int, sc: dict) -> int:
    """A best score on a 0-100 scale, so every game counts the same in the total. A "fewest wins" game has no natural
    top, so its max is the worst score: 0 on the max, 100 on nothing."""
    top = sc["max"]
    value = round(100 * (top - best) / top) if sc["better"] == "lower" else round(100 * best / top)
    return max(0, min(100, value))


def totals(rows) -> dict:
    """{user_id: total} for (user_id, exercise_id, best) rows, counting only games that have a leaderboard."""
    ids = {ex for _, ex, _ in rows}
    games = {a.pk: a for a in Activity.objects.filter(pk__in=ids, type="custom").select_related("custom__bundle")}
    scoring = {pk: scoring_of(a.custom.bundle) for pk, a in games.items() if board_enabled(a)}
    out = {}
    for user_id, ex, best in rows:
        if ex in scoring:
            out[user_id] = out.get(user_id, 0) + points_of(best, scoring[ex])
    return out


def overall_table() -> list:
    """Visible students' totals, highest first: [(user_id, total)]. Kept for a minute (and dropped when a game ends)."""
    table = cache.get(TABLE_KEY)
    if table is None:
        rows = list(GameScore.objects.filter(user__is_active=True, user__role="", user__on_leaderboards=True).values_list("user_id", "exercise_id", "best"))
        table = sorted(totals(rows).items(), key=lambda kv: (-kv[1], kv[0]))
        cache.set(TABLE_KEY, table, TABLE_SECONDS)
    return table


def overall_rank(user):
    """{rank, players, points, games}: this student's place by total across all games, against everyone who shows.
    None before they have finished a game. A hidden student still sees their own place, and isn't counted for others."""
    if not (user and user.is_authenticated):
        return None
    mine_rows = list(GameScore.objects.filter(user=user).values_list("user_id", "exercise_id", "best"))
    mine = totals(mine_rows).get(user.pk)
    if mine is None:
        return None
    table = [(u, t) for u, t in overall_table() if u != user.pk]
    ahead = sum(1 for _, t in table if t > mine)
    rank, players = ahead + 1, len(table) + (1 if user.on_leaderboards else 0)
    badges, new = award(user, rank, players)
    return {"rank": rank, "players": players, "points": mine, "games": len({ex for _, ex, _ in mine_rows}), "badges": badges, "new_badges": new}


def award(user, rank: int, players: int):
    """Give any badge this place has reached and return ([all earned, in BADGES order], [just earned])."""
    have = set(GameBadge.objects.filter(user=user).values_list("key", flat=True))
    new = [key for key, at, fewest in BADGES if key not in have and rank <= at and players >= fewest]
    if new:
        GameBadge.objects.bulk_create([GameBadge(user=user, key=k) for k in new], ignore_conflicts=True)
    earned = have | set(new)
    return [key for key, _, _ in BADGES if key in earned], new


class LeaderboardView(APIView):
    """GET /api/games/<slug>/leaderboard/ → {scoring, top: [{rank, name, score, me}], me, players}"""

    def get(self, request, slug):
        from cohorts.service import display_name

        from flags.service import flags_for

        if not flags_for(request).get("game_leaderboards"):
            return Response({"detail": "Leaderboards are switched off."}, status=404)
        activity = get_object_or_404(Activity.objects.live().filter(type="custom").select_related("custom__bundle"), slug=slug)
        if not board_enabled(activity):
            return Response({"detail": "This game has no leaderboard."}, status=404)
        sc = scoring_of(activity.custom.bundle)
        order = ("best" if sc["better"] == "lower" else "-best", "best_at", "id")
        rows = list(visible(activity).select_related("user").order_by(*order)[:TOP])
        top, rank, last = [], 0, None
        for i, r in enumerate(rows, start=1):
            if r.best != last:
                rank, last = i, r.best
            top.append({"rank": rank, "name": display_name(r.user), "score": r.best, "me": r.user_id == request.user.id})
        mine = GameScore.objects.filter(user=request.user, exercise=activity).first()
        me = None
        if mine:
            me = {"score": mine.best, "plays": mine.plays, "hidden": not request.user.on_leaderboards, **rank_of(mine, sc)}
        return Response({"game": {"id": activity.slug, "title": activity.title}, "scoring": sc, "top": top, "me": me, "players": visible(activity).count()})
