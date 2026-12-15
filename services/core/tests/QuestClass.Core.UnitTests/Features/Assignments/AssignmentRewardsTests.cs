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

            await _rewards.SendAsync(_groupId, _assignment, work, _teacherId);

            await _game.Received(1).TrySendAsync(
                new GameReward(
                    _groupId,
                    work.StudentId,
                    5,
                    "Zadanie: Raport",
                    $"assignment:{_assignment.Id}:{work.StudentId}:15",
                    _teacherId.ToString()),
                Arg.Any<CancellationToken>());
            work.RewardedPoints.ShouldBe(15);
            await _assignments.Received(1).TrySaveChangesAsync(Arg.Any<CancellationToken>());
        }

        [Theory]
        [InlineData(0, 0)]
        [InlineData(10, 10)]
        [InlineData(6, 10)]
        public async Task SendAsync_WithNothingAboveWhatWasSent_ShouldSendNothing(int points, int rewarded)
        {
            var work = Graded(points, rewarded);

            await _rewards.SendAsync(_groupId, _assignment, work, _teacherId);

            await _game.DidNotReceiveWithAnyArgs().TrySendAsync(default!, default);
            work.RewardedPoints.ShouldBe(rewarded);
        }

        [Fact]
        public async Task SendAsync_WhenGameDoesNotTakeIt_ShouldRecordNothing()
        {
            _game.TrySendAsync(Arg.Any<GameReward>(), Arg.Any<CancellationToken>()).Returns(false);
            var work = Graded(points: 8, rewarded: 0);

            await _rewards.SendAsync(_groupId, _assignment, work, _teacherId);

            work.RewardedPoints.ShouldBe(0);
            await _assignments.DidNotReceive().TrySaveChangesAsync(Arg.Any<CancellationToken>());
        }

        [Fact]
        public async Task SendAsync_WhenTheRecordIsNotSaved_ShouldKeepThePreviousTotal()
        {
            _assignments.TrySaveChangesAsync(Arg.Any<CancellationToken>()).Returns(false);
            var work = Graded(points: 8, rewarded: 3);

            await _rewards.SendAsync(_groupId, _assignment, work, _teacherId);

            work.RewardedPoints.ShouldBe(3);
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
