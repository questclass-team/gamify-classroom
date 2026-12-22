from uuid import UUID

from django.conf import settings
from django.http import HttpResponse
from django.utils.crypto import constant_time_compare
from django.utils.http import content_disposition_header
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.exceptions import (
    APIException,
    AuthenticationFailed,
    NotFound,
    ValidationError,
)
from rest_framework.parsers import JSONParser, MultiPartParser
from rest_framework.permissions import BasePermission, IsAuthenticated
from rest_framework.renderers import JSONRenderer
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from common.core_client import (
    CoreClient,
    CoreGroupNotFound,
    CoreUnavailable,
    GroupDetails,
    RosterMember,
)
from common.permissions import IsStudent, IsTeacher, IsTeacherOrStudent

from .exports import (
    CSVDownloadNegotiation,
    build_grading_csv,
    build_history_csv,
    build_students_csv,
    export_filename,
)
from .models import MAX_ACTIVITIES, GroupGameConfiguration
from .serializers import (
    ActivityRequestSerializer,
    AwardActivitySerializer,
    AwardBadgeSerializer,
    AwardCoursePointsSerializer,
    AwardPointsSerializer,
    BadgeAwardSerializer,
    BadgeSerializer,
    BonusSerializer,
    CreateBadgeSerializer,
    CreateBonusSerializer,
    CurrencyIconRequestSerializer,
    CurrencyIconResponseSerializer,
    GroupActivitySerializer,
    GroupGameConfigSerializer,
    GroupPurchaseSerializer,
    GroupRankingSerializer,
    GroupRulesSerializer,
    PurchaseConflictSerializer,
    PurchaseSerializer,
    RankingQuerySerializer,
    RevokeRewardConflictSerializer,
    RevokeRewardSerializer,
    RewardHistoryItemSerializer,
    StudentGroupStateSerializer,
    StudentProgressSerializer,
    UpdateGameConfigSerializer,
)
from .services import (
    ActivityLimitReachedError,
    ActivityNameExistsError,
    ActivityNotFoundError,
    BadgeAlreadyAwardedError,
    BadgeAwardNotFoundError,
    BadgeNotFoundError,
    BalanceLimitError,
    BonusNotFoundError,
    CurrencyIconError,
    InsufficientBalanceError,
    PurchaseLimitReachedError,
    PurchaseNotFoundError,
    PurchaseNotRevocableError,
    RewardAlreadyRevokedError,
    RewardNotFoundError,
    RewardSourceConflictError,
    archive_bonus,
    award_activity,
    award_badge,
    award_course_points,
    award_points,
    create_activity,
    create_badge,
    create_bonus,
    delete_activity,
    delete_currency_icon,
    get_group_game_config,
    get_group_ranking,
    get_group_rules,
    get_reward_history,
    get_student_group_state,
    get_student_progress,
    list_group_activities,
    list_group_badges,
    list_group_bonuses,
    list_group_purchases,
    list_student_badges,
    list_student_purchases,
    purchase_bonus,
    redeem_purchase,
    revoke_badge,
    revoke_reward,
    update_activity,
    update_badge,
    update_bonus,
    update_group_game_config,
    upload_currency_icon,
)


class CoreServiceUnavailable(APIException):
    status_code = 503
    default_detail = "Core service is unavailable."
    default_code = "core_unavailable"


class BadgeAlreadyAwarded(APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = "This student already has this badge."
    default_code = "badge_already_awarded"


class RewardSourceConflict(APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = "This source key already belongs to a different award."
    default_code = "reward_source_conflict"


def ensure_group_access(request: Request, group_id: UUID) -> None:
    authorization = request.headers.get("Authorization", "")
    try:
        CoreClient().ensure_group_access(group_id, authorization)
    except CoreGroupNotFound as exc:
        raise NotFound("Group not found.") from exc
    except CoreUnavailable as exc:
        raise CoreServiceUnavailable from exc


def ensure_student_in_group(
    request: Request,
    group_id: UUID,
    student_id: UUID,
) -> None:
    authorization = request.headers.get("Authorization", "")

    try:
        CoreClient().ensure_student_in_group(
            group_id=group_id,
            student_id=student_id,
            authorization=authorization,
        )
    except CoreGroupNotFound as exc:
        raise NotFound("Group or student not found.") from exc
    except CoreUnavailable as exc:
        raise CoreServiceUnavailable from exc


def get_group_roster(request: Request, group_id: UUID) -> list[RosterMember]:
    authorization = request.headers.get("Authorization", "")
    try:
        return CoreClient().get_group_roster(group_id, authorization)
    except CoreGroupNotFound as exc:
        raise NotFound("Group not found.") from exc
    except CoreUnavailable as exc:
        raise CoreServiceUnavailable from exc


def find_calling_student(request: Request, roster: list[RosterMember]) -> RosterMember:
    """Return the caller's roster entry; the student ID always comes from the token."""
    try:
        student_id = str(UUID(str(request.auth["sub"])))
    except ValueError as exc:
        raise NotFound("Group not found.") from exc

    member = next(
        (member for member in roster if member.student_id == student_id),
        None,
    )
    if member is None:
        raise NotFound("Group not found.")
    return member


def config_response(configuration: GroupGameConfiguration) -> Response:
    serializer = GroupGameConfigSerializer(configuration)
    return Response(serializer.data)


def get_group_details(request: Request, group_id: UUID) -> GroupDetails:
    authorization = request.headers.get("Authorization", "")
    try:
        return CoreClient().get_group_details(group_id, authorization)
    except CoreGroupNotFound as exc:
        raise NotFound("Group not found.") from exc
    except CoreUnavailable as exc:
        raise CoreServiceUnavailable from exc


class GroupGameConfigView(APIView):
    permission_classes = (IsAuthenticated, IsTeacher)
    parser_classes = (JSONParser,)

    @extend_schema(
        responses=GroupGameConfigSerializer,
        summary="Get a group's game configuration",
    )
    def get(self, request: Request, group_id: UUID) -> Response:
        ensure_group_access(request, group_id)
        configuration = get_group_game_config(group_id=group_id)
        return config_response(configuration)

    @extend_schema(
        request=UpdateGameConfigSerializer,
        responses=GroupGameConfigSerializer,
        summary="Update a group's game configuration",
    )
    def put(self, request: Request, group_id: UUID) -> Response:
        ensure_group_access(request, group_id)
        serializer = UpdateGameConfigSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        configuration = update_group_game_config(
            actor_login=request.auth.get("login"),
            group_id=group_id,
            **serializer.validated_data,
        )
        return config_response(configuration)


class CurrencyIconView(APIView):
    permission_classes = (IsAuthenticated, IsTeacher)
    parser_classes = (MultiPartParser,)

    @extend_schema(
        responses=CurrencyIconResponseSerializer,
        request=CurrencyIconRequestSerializer,
        summary="Upload a group's currency icon",
    )
    def put(self, request: Request, group_id: UUID) -> Response:
        ensure_group_access(request, group_id)
        uploaded_file = request.FILES.get("file")
        if uploaded_file is None:
            raise ValidationError({"file": "An icon file is required."})
        try:
            icon_url = upload_currency_icon(
                actor_login=request.auth.get("login"),
                group_id=group_id,
                uploaded_file=uploaded_file,
            )
        except CurrencyIconError as exc:
            raise ValidationError({"file": str(exc)}) from exc

        return Response(
            CurrencyIconResponseSerializer({"currencyIconUrl": icon_url}).data,
        )

    @extend_schema(
        responses={204: None},
        summary="Delete a group's currency icon",
    )
    def delete(self, request: Request, group_id: UUID) -> Response:
        ensure_group_access(request, group_id)
        delete_currency_icon(group_id=group_id, actor_login=request.auth.get("login"))
        return Response(status=status.HTTP_204_NO_CONTENT)


class StudentProgressView(APIView):
    permission_classes = (IsAuthenticated, IsTeacher)

    @extend_schema(
        responses=StudentProgressSerializer,
        summary="Get student's progress",
    )
    def get(
        self,
        request: Request,
        group_id: UUID,
        student_id: UUID,
    ) -> Response:
        ensure_student_in_group(request, group_id, student_id)

        progress = get_student_progress(
            group_id=group_id,
            student_id=student_id,
        )

        serializer = StudentProgressSerializer(progress)

        return Response(serializer.data)


class StudentRewardsView(APIView):
    permission_classes = (IsAuthenticated, IsTeacher)
    parser_classes = (JSONParser,)

    @extend_schema(
        responses=RewardHistoryItemSerializer(many=True),
        summary="Get student's reward history",
    )
    def get(
        self,
        request: Request,
        group_id: UUID,
        student_id: UUID,
    ) -> Response:
        ensure_student_in_group(request, group_id, student_id)

        rewards = get_reward_history(
            group_id=group_id,
            student_id=student_id,
        )

        serializer = RewardHistoryItemSerializer(rewards, many=True)

        return Response(serializer.data)

    @extend_schema(
        request=AwardPointsSerializer,
        responses={201: RewardHistoryItemSerializer},
        summary="Award points to a student",
    )
    def post(
        self,
        request: Request,
        group_id: UUID,
        student_id: UUID,
    ) -> Response:
        ensure_student_in_group(request, group_id, student_id)

        serializer = AwardPointsSerializer(
            data=request.data,
        )
        serializer.is_valid(raise_exception=True)

        try:
            reward = award_points(
                actor_login=request.auth.get("login"),
                group_id=group_id,
                student_id=student_id,
                points=serializer.validated_data["points"],
                reason=serializer.validated_data["reason"],
                awarded_by=str(request.auth["sub"]),
            )
        except BalanceLimitError as exc:
            raise ValidationError(
                {"points": "Award would exceed the balance limit."},
            ) from exc

        response_serializer = RewardHistoryItemSerializer(reward)

        return Response(
            response_serializer.data,
            status=status.HTTP_201_CREATED,
        )


class RevokeRewardView(APIView):
    permission_classes = (IsAuthenticated, IsTeacher)
    parser_classes = (JSONParser,)

    @extend_schema(
        request=RevokeRewardSerializer,
        responses={
            200: RewardHistoryItemSerializer,
            409: RevokeRewardConflictSerializer,
        },
        summary="Revoke a student's point reward",
    )
    def post(
        self, request: Request, group_id: UUID, student_id: UUID, reward_id: int
    ) -> Response:
        ensure_student_in_group(request, group_id, student_id)
        serializer = RevokeRewardSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            reward = revoke_reward(
                actor_login=request.auth.get("login"),
                group_id=group_id,
                student_id=student_id,
                reward_id=reward_id,
                reason=serializer.validated_data["reason"],
            )
        except RewardNotFoundError as exc:
            raise NotFound("Reward not found.") from exc
        except RewardAlreadyRevokedError:
            return Response(
                {"detail": "Reward already revoked.", "code": "already_revoked"},
                status=status.HTTP_409_CONFLICT,
            )
        except PurchaseNotRevocableError:
            return Response(
                {"detail": "A purchase cannot be revoked.", "code": "purchase"},
                status=status.HTTP_409_CONFLICT,
            )
        except InsufficientBalanceError:
            return Response(
                {
                    "detail": "Revoking this reward would make the balance negative.",
                    "code": "insufficient_balance",
                },
                status=status.HTTP_409_CONFLICT,
            )
        return Response(RewardHistoryItemSerializer(reward).data)


@extend_schema(exclude=True)
class InternalStudentRewardsView(APIView):
    authentication_classes = ()
    permission_classes = ()
    parser_classes = (JSONParser,)

    def get_authenticate_header(self, _request: Request) -> str:
        return "ServiceToken"

    def perform_authentication(self, request: Request) -> None:
        token = settings.GAME_SERVICE_TOKEN
        if not token or not constant_time_compare(
            request.headers.get("X-Service-Token", ""), token
        ):
            raise AuthenticationFailed("Missing or invalid service token.")

    def post(
        self,
        request: Request,
        group_id: UUID,
        student_id: UUID,
    ) -> Response:
        serializer = AwardCoursePointsSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            reward, created = award_course_points(
                group_id=group_id,
                student_id=student_id,
                **serializer.validated_data,
            )
        except BalanceLimitError as exc:
            raise ValidationError(
                {"points": "Award would exceed the balance limit."},
            ) from exc
        except RewardSourceConflictError as exc:
            raise RewardSourceConflict from exc

        return Response(
            RewardHistoryItemSerializer(reward).data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class BadgeListCreateView(APIView):
    permission_classes = (IsAuthenticated, IsTeacher)
    parser_classes = (JSONParser,)

    @extend_schema(
        responses={200: BadgeSerializer(many=True)},
        summary="List badges in a group",
    )
    def get(self, request: Request, group_id: UUID) -> Response:
        ensure_group_access(request=request, group_id=group_id)
        badges = list_group_badges(group_id=group_id)
        return Response(BadgeSerializer(badges, many=True).data)

    @extend_schema(
        request=CreateBadgeSerializer,
        responses={201: BadgeSerializer},
        summary="Create a badge in a group",
    )
    def post(
        self,
        request: Request,
        group_id: UUID,
    ) -> Response:
        ensure_group_access(request=request, group_id=group_id)

        serializer = CreateBadgeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        badge = create_badge(
            actor_login=request.auth.get("login"),
            group_id=group_id,
            **serializer.validated_data,
        )

        return Response(
            BadgeSerializer(badge).data,
            status=status.HTTP_201_CREATED,
        )


class BadgeDetailView(APIView):
    permission_classes = (IsAuthenticated, IsTeacher)
    parser_classes = (JSONParser,)

    @extend_schema(
        request=CreateBadgeSerializer,
        responses={200: BadgeSerializer},
        summary="Update a badge in a group",
    )
    def patch(self, request: Request, group_id: UUID, badge_id: int) -> Response:
        ensure_group_access(request, group_id)
        serializer = CreateBadgeSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)

        try:
            badge = update_badge(
                actor_login=request.auth.get("login"),
                group_id=group_id,
                badge_id=badge_id,
                **serializer.validated_data,
            )
        except BadgeNotFoundError as exc:
            raise NotFound("Badge not found.") from exc
        return Response(BadgeSerializer(badge).data)


class StudentBadgeAwardView(APIView):
    permission_classes = (IsAuthenticated, IsTeacher)
    parser_classes = (JSONParser,)

    @extend_schema(
        responses={200: BadgeAwardSerializer(many=True)},
        summary="List a student's active badges",
    )
    def get(self, request: Request, group_id: UUID, student_id: UUID) -> Response:
        ensure_student_in_group(request, group_id, student_id)
        awards = list_student_badges(group_id=group_id, student_id=student_id)
        return Response(BadgeAwardSerializer(awards, many=True).data)

    @extend_schema(
        request=AwardBadgeSerializer,
        responses={201: BadgeAwardSerializer},
        summary="Award a badge to a student",
    )
    def post(
        self,
        request: Request,
        group_id: UUID,
        student_id: UUID,
    ) -> Response:
        ensure_student_in_group(
            request=request,
            group_id=group_id,
            student_id=student_id,
        )

        serializer = AwardBadgeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            award = award_badge(
                actor_login=request.auth.get("login"),
                group_id=group_id,
                badge_id=serializer.validated_data["badgeId"],
                student_id=student_id,
                awarded_by=str(request.auth["sub"]),
            )
        except BadgeNotFoundError as exc:
            raise NotFound("Badge not found.") from exc
        except BadgeAlreadyAwardedError as exc:
            raise BadgeAlreadyAwarded from exc

        return Response(
            BadgeAwardSerializer(award).data,
            status=status.HTTP_201_CREATED,
        )


class StudentBadgeAwardDetailView(APIView):
    permission_classes = (IsAuthenticated, IsTeacher)

    @extend_schema(
        responses={204: None},
        summary="Revoke a badge award",
    )
    def delete(
        self, request: Request, group_id: UUID, student_id: UUID, award_id: int
    ) -> Response:
        ensure_student_in_group(request, group_id, student_id)
        try:
            revoke_badge(
                group_id=group_id,
                student_id=student_id,
                award_id=award_id,
                actor_login=request.auth.get("login"),
            )
        except BadgeAwardNotFoundError as exc:
            raise NotFound("Badge award not found.") from exc
        return Response(status=status.HTTP_204_NO_CONTENT)


class StudentGroupStateView(APIView):
    permission_classes = (IsAuthenticated, IsStudent)

    @extend_schema(
        responses=StudentGroupStateSerializer,
        summary="Get the calling student's state in a group",
        description=(
            "Balance, rank, next rank, active badges and point rewards of the "
            "calling student. Only members of the group can read it."
        ),
    )
    def get(self, request: Request, group_id: UUID) -> Response:
        roster = get_group_roster(request, group_id)
        member = find_calling_student(request, roster)
        state = get_student_group_state(
            group_id=group_id,
            student_id=UUID(member.student_id),
            nickname=member.nickname,
            avatar=member.avatar,
        )
        return Response(StudentGroupStateSerializer(state).data)


class GroupRankingView(APIView):
    permission_classes = (IsAuthenticated, IsTeacherOrStudent)

    @extend_schema(
        parameters=[RankingQuerySerializer],
        responses=GroupRankingSerializer,
        summary="Get a group's ranking by nickname",
        description=(
            "Every current member ranked by points or by active badges. Entries "
            "show only nicknames, never names, logins or student IDs."
        ),
    )
    def get(self, request: Request, group_id: UUID) -> Response:
        roster = get_group_roster(request, group_id)
        viewer_id = None
        if request.auth.get("role") == "student":
            viewer_id = find_calling_student(request, roster).student_id

        # A plain dict, so an empty `?by=` is rejected instead of meaning "default".
        query = RankingQuerySerializer(data=request.query_params.dict())
        query.is_valid(raise_exception=True)

        ranking = get_group_ranking(
            group_id=group_id,
            roster=roster,
            by=query.validated_data["by"],
            viewer_id=viewer_id,
        )
        return Response(GroupRankingSerializer(ranking).data)


class GroupRulesView(APIView):
    permission_classes = (IsAuthenticated, IsTeacherOrStudent)

    @extend_schema(
        responses={200: GroupRulesSerializer},
        summary="Get a group's gamification rules",
    )
    def get(self, request: Request, group_id: UUID) -> Response:
        roster = get_group_roster(request, group_id)
        if request.auth.get("role") == "student":
            find_calling_student(request, roster)
        rules = get_group_rules(group_id=group_id)
        return Response(GroupRulesSerializer(rules).data)


class ActivityListCreateView(APIView):
    permission_classes = (IsAuthenticated, IsTeacher)
    parser_classes = (JSONParser,)

    @extend_schema(
        responses=GroupActivitySerializer(many=True),
        summary="List a group's activity templates",
    )
    def get(self, request: Request, group_id: UUID) -> Response:
        ensure_group_access(request, group_id)
        activities = list_group_activities(group_id=group_id)
        return Response(GroupActivitySerializer(activities, many=True).data)

    @extend_schema(
        request=ActivityRequestSerializer,
        responses={201: GroupActivitySerializer},
        summary="Create an activity template",
    )
    def post(self, request: Request, group_id: UUID) -> Response:
        ensure_group_access(request, group_id)
        serializer = ActivityRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            activity = create_activity(
                group_id=group_id,
                actor_login=request.auth.get("login"),
                **serializer.validated_data,
            )
        except ActivityNameExistsError as exc:
            raise ValidationError(
                {"name": "This activity name is already in use."}
            ) from exc
        except ActivityLimitReachedError as exc:
            raise ValidationError(
                {"detail": f"A group can have at most {MAX_ACTIVITIES} activities."}
            ) from exc
        return Response(
            GroupActivitySerializer(activity).data, status=status.HTTP_201_CREATED
        )


class ActivityDetailView(APIView):
    permission_classes = (IsAuthenticated, IsTeacher)
    parser_classes = (JSONParser,)

    @extend_schema(
        request=ActivityRequestSerializer,
        responses={200: GroupActivitySerializer},
        summary="Replace an activity template",
    )
    def put(self, request: Request, group_id: UUID, activity_id: int) -> Response:
        ensure_group_access(request, group_id)
        serializer = ActivityRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            activity = update_activity(
                actor_login=request.auth.get("login"),
                group_id=group_id,
                activity_id=activity_id,
                **serializer.validated_data,
            )
        except ActivityNotFoundError as exc:
            raise NotFound("Activity not found.") from exc
        except ActivityNameExistsError as exc:
            raise ValidationError(
                {"name": "This activity name is already in use."}
            ) from exc
        return Response(GroupActivitySerializer(activity).data)

    @extend_schema(responses={204: None}, summary="Delete an activity template")
    def delete(self, request: Request, group_id: UUID, activity_id: int) -> Response:
        ensure_group_access(request, group_id)
        try:
            delete_activity(
                group_id=group_id,
                activity_id=activity_id,
                actor_login=request.auth.get("login"),
            )
        except ActivityNotFoundError as exc:
            raise NotFound("Activity not found.") from exc
        return Response(status=status.HTTP_204_NO_CONTENT)


class ActivityAwardView(APIView):
    permission_classes = (IsAuthenticated, IsTeacher)
    parser_classes = (JSONParser,)

    @extend_schema(
        request=AwardActivitySerializer,
        responses={201: RewardHistoryItemSerializer(many=True)},
        summary="Award an activity's points to a group of students",
    )
    def post(self, request: Request, group_id: UUID, activity_id: int) -> Response:
        roster = get_group_roster(request, group_id)
        serializer = AwardActivitySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        student_ids = serializer.validated_data["student_ids"]
        roster_ids = {member.student_id for member in roster}
        if not {str(student_id) for student_id in student_ids}.issubset(roster_ids):
            raise NotFound("A selected student is not in this group.")

        try:
            rewards = award_activity(
                actor_login=request.auth.get("login"),
                group_id=group_id,
                activity_id=activity_id,
                student_ids=student_ids,
                awarded_by=str(request.auth["sub"]),
            )
        except ActivityNotFoundError as exc:
            raise NotFound("Activity not found.") from exc
        except BalanceLimitError as exc:
            raise ValidationError(
                {
                    "points": "Award would exceed the balance limit for a selected student."
                }
            ) from exc
        return Response(
            RewardHistoryItemSerializer(rewards, many=True).data,
            status=status.HTTP_201_CREATED,
        )


class BonusListCreateView(APIView):
    permission_classes = (IsAuthenticated, IsTeacher)
    parser_classes = (JSONParser,)

    def get_permissions(self) -> list[BasePermission]:
        if self.request.method in {"GET", "HEAD", "OPTIONS"}:
            return [IsAuthenticated(), IsTeacherOrStudent()]
        return super().get_permissions()

    @extend_schema(
        responses={200: BonusSerializer(many=True)},
        summary="List active bonuses in a group",
    )
    def get(self, request: Request, group_id: UUID) -> Response:
        if request.auth.get("role") == "student":
            roster = get_group_roster(request, group_id)
            find_calling_student(request, roster)
        else:
            ensure_group_access(request, group_id)
        bonuses = list_group_bonuses(group_id=group_id)
        return Response(BonusSerializer(bonuses, many=True).data)

    @extend_schema(
        request=CreateBonusSerializer,
        responses={201: BonusSerializer},
        summary="Create a bonus in a group",
    )
    def post(
        self,
        request: Request,
        group_id: UUID,
    ) -> Response:
        ensure_group_access(request=request, group_id=group_id)

        serializer = CreateBonusSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        bonus = create_bonus(
            actor_login=request.auth.get("login"),
            group_id=group_id,
            **serializer.validated_data,
        )

        return Response(
            BonusSerializer(bonus).data,
            status=status.HTTP_201_CREATED,
        )


class BonusDetailView(APIView):
    permission_classes = (IsAuthenticated, IsTeacher)
    parser_classes = (JSONParser,)

    @extend_schema(
        request=CreateBonusSerializer,
        responses={200: BonusSerializer},
        summary="Update a bonus in a group",
    )
    def patch(self, request: Request, group_id: UUID, bonus_id: int) -> Response:
        ensure_group_access(request, group_id)
        serializer = CreateBonusSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)

        try:
            bonus = update_bonus(
                actor_login=request.auth.get("login"),
                group_id=group_id,
                bonus_id=bonus_id,
                **serializer.validated_data,
            )
        except BonusNotFoundError as exc:
            raise NotFound("Bonus not found.") from exc
        return Response(BonusSerializer(bonus).data)

    @extend_schema(
        responses={204: None},
        summary="Archive a bonus in a group",
    )
    def delete(self, request: Request, group_id: UUID, bonus_id: int) -> Response:
        ensure_group_access(request, group_id)
        try:
            archive_bonus(
                group_id=group_id,
                bonus_id=bonus_id,
                actor_login=request.auth.get("login"),
            )
        except BonusNotFoundError as exc:
            raise NotFound("Bonus not found.") from exc
        return Response(status=status.HTTP_204_NO_CONTENT)


def calling_student_in_group(request: Request, group_id: UUID) -> RosterMember:
    """The calling student, who must be a current member of the group (404 otherwise)."""
    roster = get_group_roster(request, group_id)
    return find_calling_student(request, roster)


class BonusPurchaseView(APIView):
    """FR-25: a student buys a bonus; the student always comes from the token."""

    permission_classes = (IsAuthenticated, IsStudent)

    @extend_schema(
        request=None,
        responses={201: PurchaseSerializer, 409: PurchaseConflictSerializer},
        summary="Buy a bonus",
    )
    def post(self, request: Request, group_id: UUID, bonus_id: int) -> Response:
        student = calling_student_in_group(request, group_id)
        try:
            purchase = purchase_bonus(
                actor_login=request.auth.get("login"),
                group_id=group_id,
                student_id=UUID(student.student_id),
                bonus_id=bonus_id,
            )
        except BonusNotFoundError as exc:
            raise NotFound("Bonus not found.") from exc
        except PurchaseLimitReachedError:
            return Response(
                {
                    "detail": "The purchase limit for this bonus has been reached.",
                    "code": "limit_reached",
                },
                status=status.HTTP_409_CONFLICT,
            )
        except InsufficientBalanceError:
            return Response(
                {
                    "detail": "The balance is too low to buy this bonus.",
                    "code": "insufficient_balance",
                },
                status=status.HTTP_409_CONFLICT,
            )
        return Response(
            PurchaseSerializer(purchase).data, status=status.HTTP_201_CREATED
        )


class MyPurchasesView(APIView):
    permission_classes = (IsAuthenticated, IsStudent)

    @extend_schema(
        responses={200: PurchaseSerializer(many=True)},
        summary="List the calling student's purchases in a group",
    )
    def get(self, request: Request, group_id: UUID) -> Response:
        student = calling_student_in_group(request, group_id)
        purchases = list_student_purchases(
            group_id=group_id, student_id=UUID(student.student_id)
        )
        return Response(PurchaseSerializer(purchases, many=True).data)


class GroupPurchasesView(APIView):
    permission_classes = (IsAuthenticated, IsTeacher)

    @extend_schema(
        responses={200: GroupPurchaseSerializer(many=True)},
        summary="List every purchase in a group",
    )
    def get(self, request: Request, group_id: UUID) -> Response:
        ensure_group_access(request, group_id)
        purchases = list_group_purchases(group_id=group_id)
        return Response(GroupPurchaseSerializer(purchases, many=True).data)


class PurchaseRedeemView(APIView):
    """FR-26: the teacher marks a purchased bonus as done in class."""

    permission_classes = (IsAuthenticated, IsTeacher)

    @extend_schema(
        request=None,
        responses={200: GroupPurchaseSerializer},
        summary="Redeem a purchase",
    )
    def post(self, request: Request, group_id: UUID, purchase_id: int) -> Response:
        ensure_group_access(request, group_id)
        try:
            purchase = redeem_purchase(
                group_id=group_id,
                purchase_id=purchase_id,
                redeemed_by=str(request.auth["sub"]),
                actor_login=request.auth.get("login"),
            )
        except PurchaseNotFoundError as exc:
            raise NotFound("Purchase not found.") from exc
        return Response(GroupPurchaseSerializer(purchase).data)


def csv_download(request: Request, content: bytes, filename: str) -> HttpResponse:
    # Swagger reads text responses through Response.text(), which discards the BOM.
    binary_type = "application/octet-stream"
    media_type = request.get_preferred_type((binary_type, "text/csv")) or binary_type
    return HttpResponse(
        content,
        content_type="text/csv; charset=utf-8"
        if media_type == "text/csv"
        else media_type,
        headers={"Content-Disposition": content_disposition_header(True, filename)},
    )


class GroupStudentsExportView(APIView):
    permission_classes = (IsAuthenticated, IsTeacher)
    renderer_classes = (JSONRenderer,)
    content_negotiation_class = CSVDownloadNegotiation

    @extend_schema(
        summary="Export group students as CSV",
        description=(
            "Downloads the students of an owned group in points-ranking order. "
            "Available to the owning teacher for both active and archived groups."
        ),
        responses={
            (200, "application/octet-stream"): OpenApiTypes.BINARY,
            (200, "text/csv"): OpenApiTypes.BINARY,
            401: None,
            403: None,
            404: None,
            503: None,
        },
    )
    def get(self, request: Request, group_id: UUID) -> HttpResponse:
        group = get_group_details(request, group_id)
        roster = get_group_roster(request, group_id) if group.students else []
        content = build_students_csv(group_id=group_id, group=group, roster=roster)
        filename = export_filename(group.name, "studenci")
        return csv_download(request, content, filename)


class GroupGradingExportView(APIView):
    permission_classes = (IsAuthenticated, IsTeacher)
    renderer_classes = (JSONRenderer,)
    content_negotiation_class = CSVDownloadNegotiation

    @extend_schema(
        summary="Export group grading benefits as CSV",
        responses={
            (200, "application/octet-stream"): OpenApiTypes.BINARY,
            (200, "text/csv"): OpenApiTypes.BINARY,
            401: None,
            403: None,
            404: None,
            503: None,
        },
    )
    def get(self, request: Request, group_id: UUID) -> HttpResponse:
        group = get_group_details(request, group_id)
        content = build_grading_csv(group_id=group_id, group=group)
        return csv_download(request, content, export_filename(group.name, "zaliczenie"))


class GroupHistoryExportView(APIView):
    permission_classes = (IsAuthenticated, IsTeacher)
    renderer_classes = (JSONRenderer,)
    content_negotiation_class = CSVDownloadNegotiation

    @extend_schema(
        summary="Export group reward and purchase history as CSV",
        description=(
            "Downloads every point reward, bonus purchase and badge award of an owned "
            "group, oldest first. Revoked badges stay in the file with their "
            "revocation date."
        ),
        responses={
            (200, "application/octet-stream"): OpenApiTypes.BINARY,
            (200, "text/csv"): OpenApiTypes.BINARY,
            401: None,
            403: None,
            404: None,
            503: None,
        },
    )
    def get(self, request: Request, group_id: UUID) -> HttpResponse:
        group = get_group_details(request, group_id)
        content = build_history_csv(
            group_id=group_id,
            group=group,
            teacher_id=str(request.auth["sub"]),
            teacher_name=str(
                request.auth.get("name") or request.auth.get("login") or ""
            ),
        )
        return csv_download(request, content, export_filename(group.name, "historia"))
