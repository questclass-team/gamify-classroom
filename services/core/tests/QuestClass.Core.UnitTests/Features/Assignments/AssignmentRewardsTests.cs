using Microsoft.Extensions.Logging.Abstractions;
using NSubstitute;
using QuestClass.Core.Common.Game;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Assignments.Shared;
using QuestClass.Core.Repositories;
using Shouldly;

namespace QuestClass.Core.UnitTests.Features.Assignments
{
    public sealed class AssignmentRewardsTests
    {
        private static readonly Guid _groupId = Guid.NewGuid();
        private static readonly Guid _teacherId = Guid.NewGuid();

        private readonly IGameRewards _game = Substitute.For<IGameRewards>();
        private readonly IAssignmentRepository _assignments = Substitute.For<IAssignmentRepository>();
        private readonly AssignmentRewards _rewards;
        private readonly CourseActivity _assignment = new()
        {
            SectionId = Guid.NewGuid(),
            Kind = ActivityKinds.Assignment,
            Title = "Raport",
            DueAt = DateTimeOffset.UnixEpoch,
            MaxPoints = 20,
            LateAllowed = false,
            CreatedAt = DateTimeOffset.UnixEpoch,
            UpdatedAt = DateTimeOffset.UnixEpoch
        };

        public AssignmentRewardsTests()
        {
            _game.TrySendAsync(Arg.Any<GameReward>(), Arg.Any<CancellationToken>()).Returns(true);
            _assignments.TrySaveChangesAsync(Arg.Any<CancellationToken>()).Returns(true);
            _rewards = new AssignmentRewards(_game, _assignments, NullLogger<AssignmentRewards>.Instance);
        }

        [Fact]
        public async Task SendAsync_ShouldSendWhatIsAboveThePointsAlreadySentAndRecordTheTotal()
        {
            var work = Graded(points: 15, rewarded: 10);

            await PrepareAndSendAsync(work);

            await _game.Received(1).TrySendAsync(Reward(work, points: 5, total: 15), Arg.Any<CancellationToken>());
            work.RewardedPoints.ShouldBe(15);
            work.PendingReward.ShouldBeNull();
            await _assignments.Received(1).TrySaveChangesAsync(Arg.Any<CancellationToken>());
        }

        [Theory]
        [InlineData(0, 0)]
        [InlineData(10, 10)]
        [InlineData(6, 10)]
        public async Task SendAsync_WithNothingAboveWhatWasSent_ShouldSendNothing(int points, int rewarded)
        {
            var work = Graded(points, rewarded);

            await PrepareAndSendAsync(work);

            await _game.DidNotReceiveWithAnyArgs().TrySendAsync(default!, default);
            work.RewardedPoints.ShouldBe(rewarded);
        }

        [Fact]
        public async Task SendAsync_WhenGameDoesNotConfirm_ShouldKeepTheRewardForLater()
        {
            _game.TrySendAsync(Arg.Any<GameReward>(), Arg.Any<CancellationToken>()).Returns(false);
            var work = Graded(points: 8, rewarded: 0);

            await PrepareAndSendAsync(work);

            work.RewardedPoints.ShouldBe(0);
            work.PendingReward.ShouldNotBeNull().Points.ShouldBe(8);
            await _assignments.DidNotReceive().TrySaveChangesAsync(Arg.Any<CancellationToken>());
        }

        [Fact]
        public async Task SendAsync_WithAnUnconfirmedReward_ShouldRepeatItUnchangedAndThenSendTheRaise()
        {
            var work = Graded(points: 8, rewarded: 0);
            AssignmentRewards.Prepare(_assignment, work, _teacherId);
            var unconfirmed = Reward(work, points: 8, total: 8);

            // Meanwhile the assignment was renamed and another teacher raised the grade.
            _assignment.Title = "Raport końcowy";
            work.Points = 10;
            var otherTeacherId = Guid.NewGuid();
            AssignmentRewards.Prepare(_assignment, work, otherTeacherId);
            await _rewards.SendAsync(_groupId, _assignment, work, otherTeacherId);

            Received.InOrder(() =>
            {
                _game.TrySendAsync(unconfirmed, Arg.Any<CancellationToken>());
                _game.TrySendAsync(
                    Reward(work, points: 2, total: 10) with
                    {
                        Reason = "Zadanie: Raport końcowy",
                        AwardedBy = otherTeacherId.ToString()
                    },
                    Arg.Any<CancellationToken>());
            });
            work.RewardedPoints.ShouldBe(10);
            work.PendingReward.ShouldBeNull();
        }

        [Fact]
        public async Task SendAsync_WhenTheRecordIsNotSaved_ShouldLeaveTheRestToTheOtherGrade()
        {
            _assignments.TrySaveChangesAsync(Arg.Any<CancellationToken>()).Returns(false);
            var work = Graded(points: 8, rewarded: 3);
            AssignmentRewards.Prepare(_assignment, work, _teacherId);
            work.Points = 10;

            await _rewards.SendAsync(_groupId, _assignment, work, _teacherId);

            await _game.ReceivedWithAnyArgs(1).TrySendAsync(default!, default);
            await _game.Received(1).TrySendAsync(Reward(work, points: 5, total: 8), Arg.Any<CancellationToken>());
        }

        private async Task PrepareAndSendAsync(AssignmentSubmission work)
        {
            AssignmentRewards.Prepare(_assignment, work, _teacherId);
            await _rewards.SendAsync(_groupId, _assignment, work, _teacherId);
        }

        private GameReward Reward(AssignmentSubmission work, int points, int total)
        {
            return new GameReward(
                _groupId,
                work.StudentId,
                points,
                "Zadanie: Raport",
                $"assignment:{_assignment.Id}:{work.StudentId}:{total}",
                _teacherId.ToString());
        }

        private static AssignmentSubmission Graded(int points, int rewarded)
        {
            return new AssignmentSubmission
            {
                ActivityId = Guid.NewGuid(),
                StudentId = Guid.NewGuid(),
                SubmittedAt = DateTimeOffset.UnixEpoch,
                Points = points,
                Feedback = string.Empty,
                GradedAt = DateTimeOffset.UnixEpoch,
                RewardedPoints = rewarded
            };
        }
    }
}
