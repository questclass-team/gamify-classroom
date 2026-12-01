from django.urls import path

from gamification.views import (
    BadgeDetailView,
    BadgeListCreateView,
    BonusDetailView,
    BonusListCreateView,
    BonusPurchaseView,
    CurrencyIconView,
    GroupGameConfigView,
    GroupPurchasesView,
    GroupRankingView,
    GroupRulesView,
    MyPurchasesView,
    PurchaseRedeemView,
    StudentBadgeAwardDetailView,
    StudentBadgeAwardView,
    StudentGroupStateView,
    StudentProgressView,
    StudentRewardsView,
)

from .views import MeView, TeacherOnlyView

app_name = "game"

urlpatterns = [
    path("auth/me/", MeView.as_view(), name="auth-me"),
    path("teacher-only/", TeacherOnlyView.as_view(), name="teacher-only"),
    path(
        "groups/<uuid:group_id>/config",
        GroupGameConfigView.as_view(),
        name="group-game-config",
    ),
    path(
        "groups/<uuid:group_id>/config/currency-icon",
        CurrencyIconView.as_view(),
        name="currency-icon",
    ),
    path(
        "groups/<uuid:group_id>/students/<uuid:student_id>/progress",
        StudentProgressView.as_view(),
        name="student-progress",
    ),
    path(
        "groups/<uuid:group_id>/students/<uuid:student_id>/rewards",
        StudentRewardsView.as_view(),
        name="student-rewards",
    ),
    path(
        "groups/<uuid:group_id>/badges",
        BadgeListCreateView.as_view(),
        name="group-badge-create",
    ),
    path(
        "groups/<uuid:group_id>/badges/<int:badge_id>",
        BadgeDetailView.as_view(),
        name="group-badge-detail",
    ),
    path(
        "groups/<uuid:group_id>/bonuses",
        BonusListCreateView.as_view(),
        name="group-bonus-list",
    ),
    path(
        "groups/<uuid:group_id>/bonuses/<int:bonus_id>",
        BonusDetailView.as_view(),
        name="group-bonus-detail",
    ),
    path(
        "groups/<uuid:group_id>/bonuses/<int:bonus_id>/purchases",
        BonusPurchaseView.as_view(),
        name="bonus-purchase",
    ),
    path(
        "groups/<uuid:group_id>/purchases",
        GroupPurchasesView.as_view(),
        name="group-purchases",
    ),
    path(
        "groups/<uuid:group_id>/purchases/me",
        MyPurchasesView.as_view(),
        name="my-purchases",
    ),
    path(
        "groups/<uuid:group_id>/purchases/<int:purchase_id>/redeem",
        PurchaseRedeemView.as_view(),
        name="purchase-redeem",
    ),
    path(
        "groups/<uuid:group_id>/students/<uuid:student_id>/badges",
        StudentBadgeAwardView.as_view(),
        name="student-badge-award",
    ),
    path(
        "groups/<uuid:group_id>/students/<uuid:student_id>/badges/<int:award_id>",
        StudentBadgeAwardDetailView.as_view(),
        name="student-badge-award-detail",
    ),
    path(
        "groups/<uuid:group_id>/me",
        StudentGroupStateView.as_view(),
        name="student-group-state",
    ),
    path(
        "groups/<uuid:group_id>/ranking",
        GroupRankingView.as_view(),
        name="group-ranking",
    ),
    path(
        "groups/<uuid:group_id>/rules",
        GroupRulesView.as_view(),
        name="group-rules",
    ),
]
