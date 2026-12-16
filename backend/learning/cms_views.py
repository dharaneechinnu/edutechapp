"""CMS API for connections between content (area `content`: viewers read, content admins and up write).

GET    links/?source=kind:uid | ?target=kind:uid   links from / to one item (both ends described)
POST   links/                                      {source, target, relation, note?, order?}
GET/PATCH/DELETE links/<id>/
POST   links/reorder/                              {ids: [...]}  all from one item, in the new order
GET    links/preview/<kind>/<uid>/?surface=        what a student would see there (published items, nothing done yet)
GET    search/?q=&kind=                            items to link to, across kinds
"""

from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from cms.views import Staff

from . import refs
from .models import SURFACES, ContentLink
from .recommend import next_steps
from .serializers import LinkIn, links_out, save_link


def _filter(qs, param, side):
    if not param:
        return qs
    ref = refs.parse(param)
    return qs.filter(**{f"{side}_kind": ref.kind, f"{side}_uid": ref.uid})


class LinkList(Staff, APIView):
    def get(self, request):
        source, target = request.query_params.get("source"), request.query_params.get("target")
        if not (source or target):
            raise ValidationError("Ask for ?source=kind:uid or ?target=kind:uid.")
        qs = _filter(_filter(ContentLink.objects.all(), source, "source"), target, "target")
        return Response(links_out(qs[:200]))

    def post(self, request):
        data = LinkIn(data=request.data)
        data.is_valid(raise_exception=True)
        link = save_link(data.validated_data, request.user)
        return Response(links_out([link])[0], status=201)


class LinkDetail(Staff, APIView):
    def get(self, request, pk):
        return Response(links_out([get_object_or_404(ContentLink, pk=pk)])[0])

    def patch(self, request, pk):
        link = get_object_or_404(ContentLink, pk=pk)
        merged = {
            "source": f"{link.source_kind}:{link.source_uid}",
            "target": f"{link.target_kind}:{link.target_uid}",
            "relation": link.relation,
            "note": link.note,
            "order": link.order,
            **{k: v for k, v in request.data.items() if k in ("source", "target", "relation", "note", "order")},
        }
        data = LinkIn(data=merged)
        data.is_valid(raise_exception=True)
        return Response(links_out([save_link(data.validated_data, request.user, link)])[0])

    def delete(self, request, pk):
        get_object_or_404(ContentLink, pk=pk).delete()
        return Response(status=204)


class LinkReorder(Staff, APIView):
    def post(self, request):
        ids = request.data.get("ids")
        if not isinstance(ids, list) or not ids or not all(isinstance(i, int) for i in ids) or len(ids) > 200:
            raise ValidationError("Send ids: a list of link ids in the new order.")
        links = {l.pk: l for l in ContentLink.objects.filter(pk__in=ids)}
        if len(links) != len(set(ids)):
            raise ValidationError("Some of those links no longer exist. Reload and try again.")
        if len({(l.source_kind, l.source_uid) for l in links.values()}) > 1:
            raise ValidationError("Reorder links from one item at a time.")
        with transaction.atomic():
            for order, pk in enumerate(ids):
                ContentLink.objects.filter(pk=pk).update(order=order, updated_by=request.user)
        return Response({"ok": True})


class LinkPreview(Staff, APIView):
    """Same rules as the app, for a student who has done nothing yet. Unpublished targets are left out, as for students."""

    def get(self, request, kind, uid):
        if kind not in refs.MODELS:
            raise ValidationError(f"kind must be one of: {', '.join(refs.KINDS)}.")
        ref = refs.ContentRef(kind, uid)
        surface = request.query_params.get("surface", "")
        if surface not in dict(SURFACES):
            raise ValidationError(f"surface must be one of: {', '.join(dict(SURFACES))}.")
        links = list(ContentLink.objects.filter(source_kind=ref.kind, source_uid=ref.uid))
        rows = refs.load([(l.target_kind, l.target_uid) for l in links])
        hidden = {(l.target_kind, l.target_uid) for l in links if not getattr(rows.get((l.target_kind, l.target_uid)), "is_published", False)}
        chosen = next_steps([{"target": (l.target_kind, l.target_uid), "relation": l.relation, "order": l.order, "link": l} for l in links], surface, hidden=hidden)
        return Response(links_out([c["link"] for c in chosen]))


class SearchView(Staff, APIView):
    """Pick something to link to: title contains q, across courses, activities and reels (10 each)."""

    def get(self, request):
        q = (request.query_params.get("q") or "").strip()
        kind = request.query_params.get("kind") or ""
        if kind and kind not in refs.MODELS:
            raise ValidationError(f"kind must be one of: {', '.join(refs.KINDS)}.")
        if len(q) > 80:
            raise ValidationError("Search for 80 characters or fewer.")
        out = []
        for k, model in refs.MODELS.items():
            if kind and k != kind:
                continue
            qs = model.objects.all()
            if q:
                qs = qs.filter(title__icontains=q)
            for row in qs.order_by("title")[:10]:
                out.append(refs.describe(k, row))
        return Response(out)
