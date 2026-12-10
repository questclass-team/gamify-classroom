using QuestClass.Core.Entities;
using Shouldly;

namespace QuestClass.Core.UnitTests.Entities
{
    public sealed class SubmissionStatusesTests
    {
        private static readonly DateTimeOffset _dueAt = new(2026, 12, 18, 22, 59, 0, TimeSpan.Zero);

        [Fact]
        public void Of_NoWork_ShouldBeNone()
        {
            SubmissionStatuses.Of(null, _dueAt).ShouldBe("none");
        }

        [Fact]
        public void Of_HandedInUpToTheDeadline_ShouldBeSubmitted()
        {
            SubmissionStatuses.Of(Work(submittedAt: _dueAt), _dueAt).ShouldBe("submitted");
        }

        [Fact]
        public void Of_HandedInAfterTheDeadline_ShouldBeLate()
        {
            SubmissionStatuses.Of(Work(submittedAt: _dueAt.AddTicks(1)), _dueAt).ShouldBe("late");
        }

        [Fact]
        public void Of_Graded_ShouldBeGradedAlsoWhenLateOrNeverHandedIn()
        {
            SubmissionStatuses.Of(Work(submittedAt: _dueAt.AddDays(1), points: 3), _dueAt).ShouldBe("graded");
            SubmissionStatuses.Of(Work(submittedAt: null, points: 0), _dueAt).ShouldBe("graded");
        }

        [Fact]
        public void IsLate_WithoutAHandInOrADeadline_ShouldBeFalse()
        {
            SubmissionStatuses.IsLate(null, _dueAt).ShouldBeFalse();
            SubmissionStatuses.IsLate(_dueAt.AddDays(1), null).ShouldBeFalse();
        }

        private static AssignmentSubmission Work(DateTimeOffset? submittedAt, int? points = null)
        {
            return new AssignmentSubmission
            {
                ActivityId = Guid.NewGuid(),
                StudentId = Guid.NewGuid(),
                SubmittedAt = submittedAt,
                Points = points
            };
        }
    }
}
