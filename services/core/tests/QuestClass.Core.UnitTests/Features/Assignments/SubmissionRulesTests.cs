using QuestClass.Core.Entities;
using QuestClass.Core.Features.Assignments.Shared;
using Shouldly;

namespace QuestClass.Core.UnitTests.Features.Assignments
{
    public sealed class SubmissionRulesTests
    {
        private static readonly DateTimeOffset _dueAt = new(2026, 12, 18, 22, 59, 0, TimeSpan.Zero);

        [Theory]
        [InlineData(false)]
        [InlineData(true)]
        public void CannotChange_BeforeTheDeadline_ShouldAllow(bool lateAllowed)
        {
            SubmissionRules.CannotChange(Assignment(lateAllowed), null, _dueAt).ShouldBeNull();
        }

        [Fact]
        public void CannotChange_AfterTheDeadline_ShouldAllowOnlyWithLateWork()
        {
            var after = _dueAt.AddSeconds(1);

            SubmissionRules.CannotChange(Assignment(lateAllowed: false), null, after)!.Code.ShouldBe("Assignments.Closed");
            SubmissionRules.CannotChange(Assignment(lateAllowed: true), null, after).ShouldBeNull();
        }

        [Fact]
        public void CannotChange_GradedWork_ShouldRefuseEvenBeforeTheDeadline()
        {
            var graded = new AssignmentSubmission { ActivityId = Guid.NewGuid(), StudentId = Guid.NewGuid(), Points = 0 };

            SubmissionRules.CannotChange(Assignment(lateAllowed: true), graded, _dueAt.AddDays(-1))!.Code
                .ShouldBe("Assignments.Graded");
        }

        private static CourseActivity Assignment(bool lateAllowed)
        {
            return new CourseActivity
            {
                SectionId = Guid.NewGuid(),
                Kind = ActivityKinds.Assignment,
                Title = "Zadanie",
                DueAt = _dueAt,
                MaxPoints = 10,
                LateAllowed = lateAllowed,
                CreatedAt = _dueAt.AddDays(-7),
                UpdatedAt = _dueAt.AddDays(-7)
            };
        }
    }
}
