"""Best scores and leaderboards for custom bundle games (scoring.py says how each bundle scores).

Leaderboards show a first name and last initial only (cohorts.service.display_name), never phone numbers, and only
students who left "Show me on game leaderboards" on. A student always sees their own best and rank.
"""

from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.response import Response
from rest_framework.views import APIView

from content.models import Activity

from .models import GameScore
from .scoring import beats, scoring_of

TOP = 20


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
    return {"score": value, "best": row.best, "previous": previous, "new_best": beats(value, previous, sc["better"]), **rank_of(row, sc)}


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
