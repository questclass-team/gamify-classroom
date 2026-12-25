from datetime import UTC

from django.http import HttpResponse
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import IsAdmin

from .admin_stats import WARSAW, get_admin_stats
from .exports import CSVDownloadNegotiation, build_events_csv
from .models import GameEvent


class StatsQuery(serializers.Serializer):
    days = serializers.IntegerField(min_value=7, max_value=90, default=30)


class ActivityTotals(serializers.Serializer):
    rewards = serializers.IntegerField()
    points = serializers.IntegerField()
    revoked = serializers.IntegerField()
    purchases = serializers.IntegerField()
    badges = serializers.IntegerField()


class DayActivity(ActivityTotals):
    date = serializers.DateField()


class TopGroup(serializers.Serializer):
    groupId = serializers.CharField()
    rewards = serializers.IntegerField()
    points = serializers.IntegerField()
    purchases = serializers.IntegerField()


class DateRangeSerializer(serializers.Serializer):
    def get_fields(self):
        fields = super().get_fields()
        # "from" is a Python keyword, but the client uses it on the wire.
        fields["from"] = fields.pop("from_date")
        return fields


class GameAdminStats(DateRangeSerializer):
    from_date = serializers.DateField()
    to = serializers.DateField()
    days = DayActivity(many=True)
    totals = ActivityTotals()
    topGroups = TopGroup(many=True)


class EventFilters(DateRangeSerializer):
    type = serializers.CharField(required=False, allow_blank=True)
    actor = serializers.CharField(required=False, allow_blank=True, max_length=64)
    from_date = serializers.DateTimeField(required=False, default_timezone=UTC)
    to = serializers.DateTimeField(required=False, default_timezone=UTC)

    def validate_type(self, value):
        types = {part.strip() for part in value.split(",") if part.strip()}
        if value and (not types or types.difference(GameEvent.Kind.values)):
            raise ValidationError("Expected comma-separated game event types.")
        return types

    def validate(self, attrs):
        if "from" in attrs and "to" in attrs and attrs["from"] >= attrs["to"]:
            raise ValidationError({"to": ["To must be later than From."]})
        return attrs


class EventQuery(EventFilters):
    page = serializers.IntegerField(min_value=1, max_value=2**31 - 1, default=1)
    pageSize = serializers.IntegerField(min_value=1, max_value=200, default=50)


class EventSerializer(serializers.ModelSerializer):
    actorLogin = serializers.CharField(source="actor_login", allow_null=True)
    actorName = serializers.CharField(default=None, allow_null=True)
    targetType = serializers.CharField(default="group")
    targetId = serializers.CharField(source="group_id")
    targetLabel = serializers.CharField(default=None, allow_null=True)

    class Meta:
        model = GameEvent
        fields = (
            "id",
            "at",
            "type",
            "actorLogin",
            "actorName",
            "targetType",
            "targetId",
            "targetLabel",
            "details",
        )


class EventPage(serializers.Serializer):
    items = EventSerializer(many=True)
    total = serializers.IntegerField()
    page = serializers.IntegerField()
    pageSize = serializers.IntegerField()


class AdminStatsView(APIView):
    permission_classes = (IsAuthenticated, IsAdmin)

    @extend_schema(
        parameters=[StatsQuery],
        responses=GameAdminStats,
        summary="Group activity by Warsaw calendar day",
    )
    def get(self, request: Request) -> Response:
        query = StatsQuery(data=request.query_params.dict())
        if not query.is_valid():
            raise ValidationError({"errors": query.errors})
        return Response(get_admin_stats(query.validated_data["days"]))


def _events(request: Request, query_class):
    params = request.query_params.dict()
    for key in ("from", "to"):
        if not params.get(key, "").strip():
            params.pop(key, None)
    query = query_class(data=params)
    if not query.is_valid():
        # Core uses PascalCase keys for audit filter errors.
        raise ValidationError(
            {"errors": {k[0].upper() + k[1:]: v for k, v in query.errors.items()}}
        )
    filters = query.validated_data
    events = GameEvent.objects.all()
    if filters.get("type"):
        events = events.filter(type__in=filters["type"])
    if filters.get("actor"):
        events = events.filter(actor_login__iexact=filters["actor"])
    if "from" in filters:
        events = events.filter(at__gte=filters["from"])
    if "to" in filters:
        events = events.filter(at__lt=filters["to"])
    return events, filters


class AdminEventsView(APIView):
    permission_classes = (IsAuthenticated, IsAdmin)

    @extend_schema(
        parameters=[EventQuery],
        responses=EventPage,
        summary="List game events, newest first",
    )
    def get(self, request: Request) -> Response:
        events, params = _events(request, EventQuery)
        page, size = params["page"], params["pageSize"]
        start = (page - 1) * size
        return Response(
            {
                "items": EventSerializer(events[start : start + size], many=True).data,
                "total": events.count(),
                "page": page,
                "pageSize": size,
            }
        )


class AdminEventsCSVView(APIView):
    permission_classes = (IsAuthenticated, IsAdmin)
    content_negotiation_class = CSVDownloadNegotiation

    @extend_schema(
        parameters=[EventFilters],
        responses={(200, "text/csv"): OpenApiTypes.BINARY},
        summary="Export filtered game events",
    )
    def get(self, request: Request) -> HttpResponse:
        events, _ = _events(request, EventFilters)
        date = timezone.localdate(timezone=WARSAW)
        return HttpResponse(
            build_events_csv(events.iterator()),
            content_type="text/csv; charset=utf-8",
            headers={
                "Content-Disposition": f'attachment; filename="zdarzenia-{date}.csv"'
            },
        )
