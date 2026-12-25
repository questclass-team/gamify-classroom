using QuestClass.Core.Entities;
using QuestClass.Core.Features.Grades.Shared;
using QuestClass.Core.Repositories;
using Shouldly;

namespace QuestClass.Core.UnitTests.Features.Grades
{
    public sealed class GradeEntriesTests
    {
        private static readonly DateTimeOffset _now = new(2026, 12, 25, 12, 0, 0, TimeSpan.Zero);
        private static readonly DateTimeOffset _yesterday = _now.AddDays(-1);
        private static readonly DateTimeOffset _tomorrow = _now.AddDays(1);

        [Theory]
        [InlineData(-1, false, true)]
        [InlineData(1, false, false)]
        [InlineData(-1, true, false)]
        public void OfAssignment_WithoutWork_ShouldBeMissingOnlyAfterTheDeadlineAndWhenVisible(
            int dueInDays,
            bool hidden,
            bool missing)
        {
            var entry = GradeEntries.OfAssignment(Assignment(_now.AddDays(dueInDays), hidden), null, null, _now);

            entry.Status.ShouldBe("none");
            entry.Missing.ShouldBe(missing);
            entry.Points.ShouldBeNull();
            entry.Feedback.ShouldBeEmpty();
        }

        [Fact]
        public void OfAssignment_HandedInOnTime_ShouldBeSubmitted()
        {
            var entry = GradeEntries.OfAssignment(Assignment(_tomorrow), Work(submittedAt: _yesterday), null, _now);

            entry.Status.ShouldBe("submitted");
            entry.Late.ShouldBeFalse();
            entry.Missing.ShouldBeFalse();
        }

        [Fact]
        public void OfAssignment_HandedInLate_ShouldStayLateOnceGraded()
        {
            var assignment = Assignment(_yesterday);

            var waiting = GradeEntries.OfAssignment(assignment, Work(submittedAt: _now), null, _now);
            var graded = GradeEntries.OfAssignment(assignment, Work(submittedAt: _now, points: 7), "Jan Kowalski", _now);

            waiting.Status.ShouldBe("late");
            waiting.Missing.ShouldBeFalse();
            graded.Status.ShouldBe("graded");
            graded.Late.ShouldBeTrue();
            graded.Points.ShouldBe(7);
            graded.GradedBy.ShouldBe("Jan Kowalski");
        }

        [Fact]
        public void OfAssignment_GradedWithoutAHandIn_ShouldBeGradedNotMissing()
        {
            var entry = GradeEntries.OfAssignment(Assignment(_yesterday), Work(points: 0), "Jan Kowalski", _now);

            entry.Status.ShouldBe("graded");
            entry.Points.ShouldBe(0);
            entry.Missing.ShouldBeFalse();
        }

        [Theory]
        [InlineData("best", 1)]
        [InlineData("last", 2)]
        public void OfQuiz_ShouldShowTheAttemptThatCounts(string grading, int counted)
        {
            var quiz = Quiz(grading, _yesterday);
            QuizAttempt[] attempts = [Attempt(3, null), Attempt(2, 1.5m), Attempt(1, 4)];

            var entry = GradeEntries.OfQuiz(quiz, attempts, _now);

            var expected = attempts.Single(attempt => attempt.Number == counted);
            entry.Status.ShouldBe("graded");
            entry.AttemptId.ShouldBe(expected.Id);
            entry.Points.ShouldBe(expected.Points);
            entry.SubmittedAt.ShouldBe(expected.SubmittedAt);
            entry.GradedAt.ShouldBe(expected.SubmittedAt);
        }

        [Fact]
        public void OfQuiz_WhenTheBestAttemptsAreEqual_ShouldCountTheEarliest()
        {
            QuizAttempt[] attempts = [Attempt(2, 4), Attempt(1, 4)];

            GradeEntries.OfQuiz(Quiz("best", null), attempts, _now).AttemptId.ShouldBe(attempts[1].Id);
        }

        [Fact]
        public void OfQuiz_WithoutASubmittedAttempt_ShouldBeMissingOnlyOnceClosed()
        {
            GradeEntries.OfQuiz(Quiz("best", _yesterday), [], _now).Missing.ShouldBeTrue();
            GradeEntries.OfQuiz(Quiz("best", _tomorrow), [Attempt(1, null)], _now).Missing.ShouldBeFalse();
            GradeEntries.OfQuiz(Quiz("best", null), [], _now).Missing.ShouldBeFalse();
        }

        private static CourseActivity Assignment(DateTimeOffset dueAt, bool hidden = false)
        {
            return Activity(ActivityKinds.Assignment, dueAt, hidden);
        }

        private static CourseActivity Quiz(string grading, DateTimeOffset? closesAt)
        {
            var activity = Activity(ActivityKinds.Quiz, closesAt);
            activity.Quiz = new Quiz { ActivityId = activity.Id, Grading = grading };

            return activity;
        }

        private static CourseActivity Activity(string kind, DateTimeOffset? dueAt, bool hidden = false)
        {
            return new CourseActivity
            {
                SectionId = Guid.CreateVersion7(),
                Kind = kind,
                Title = "Zadanie",
                DueAt = dueAt,
                Hidden = hidden,
                CreatedAt = _now,
                UpdatedAt = _now
            };
        }

        private static GradedWork Work(DateTimeOffset? submittedAt = null, int? points = null)
        {
            return new GradedWork(Guid.Empty, Guid.Empty, submittedAt, points, null, points is null ? null : _now, null);
        }

        private static QuizAttempt Attempt(int number, decimal? points)
        {
            return new QuizAttempt
            {
                ActivityId = Guid.Empty,
                StudentId = Guid.Empty,
                Number = number,
                StartedAt = _yesterday,
                SubmittedAt = points is null ? null : _yesterday.AddHours(number),
                Points = points
            };
        }
    }
}
