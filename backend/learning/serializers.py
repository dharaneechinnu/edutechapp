from django.db import IntegrityError, transaction
from rest_framework import serializers

from i18n.lang import DEFAULT

from . import refs
from .models import ContentLink


class LinkIn(serializers.Serializer):
    """CMS input. source and target are written kind:uid (see refs.py)."""

    source = serializers.CharField()
    target = serializers.CharField()
    relation = serializers.ChoiceField(choices=[r for r, _ in ContentLink.RELATIONS])
    note = serializers.CharField(max_length=120, required=False, allow_blank=True, trim_whitespace=True)
    order = serializers.IntegerField(min_value=0, max_value=10000, required=False)

    def validate_note(self, value):
        # Plain text only: shown as text everywhere, but keep markup characters out so nobody expects them to work.
        if "<" in value or ">" in value:
            raise serializers.ValidationError("Use plain text, without < or >.")
        return value

    def validate(self, data):
        source, target = refs.parse(data["source"]), refs.parse(data["target"])
        if source == target:
            raise serializers.ValidationError({"target": "An item can't link to itself."})
        refs.resolve(source)
        refs.resolve(target)
        data["source"], data["target"] = source, target
        return data


def save_link(data, user, link: ContentLink | None = None) -> ContentLink:
    link = link or ContentLink(created_by=user)
    link.source_kind, link.source_uid = data["source"].kind, data["source"].uid
    link.target_kind, link.target_uid = data["target"].kind, data["target"].uid
    link.relation = data["relation"]
    if "note" in data:
        link.note = data["note"]
    if "order" in data:
        link.order = data["order"]
    elif link.pk is None:
        last = ContentLink.objects.filter(source_kind=link.source_kind, source_uid=link.source_uid).order_by("-order").values_list("order", flat=True).first()
        link.order = (last + 1) if last is not None else 0
    link.updated_by = user
    try:
        with transaction.atomic():
            link.save()
    except IntegrityError:
        raise serializers.ValidationError({"target": "These two items are already linked that way."}) from None
    return link


def link_out(link: ContentLink, rows: dict) -> dict:
    """CMS shape: both ends described, so the editor never needs another request to show titles."""

    def end(kind, uid):
        row = rows.get((kind, uid))
        return refs.describe(kind, row) if row else {"kind": kind, "uid": str(uid), "missing": True}

    return {
        "id": link.pk,
        "uid": str(link.uid),
        "source": end(link.source_kind, link.source_uid),
        "target": end(link.target_kind, link.target_uid),
        "relation": link.relation,
        "order": link.order,
        "note": link.note,
        "origin": link.origin,
    }


def links_out(links) -> list:
    links = list(links)
    rows = refs.load([(l.source_kind, l.source_uid) for l in links] + [(l.target_kind, l.target_uid) for l in links])
    return [link_out(l, rows) for l in links]


def note_in(link: ContentLink, lang: str) -> str:
    if lang != DEFAULT:
        t = next((t for t in link.translations.all() if t.language.code == lang), None)
        if t and t.note:
            return t.note
    return link.note
