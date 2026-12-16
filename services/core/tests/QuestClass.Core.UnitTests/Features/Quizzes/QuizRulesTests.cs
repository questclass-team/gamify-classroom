using QuestClass.Core.Entities;
using QuestClass.Core.Features.Quizzes.Shared;
using Shouldly;

namespace QuestClass.Core.UnitTests.Features.Quizzes
{
    public sealed class QuizRulesTests
    {
        private static readonly DateTimeOffset _now = new(2026, 12, 16, 10, 0, 0, TimeSpan.Zero);

        [Theory]
        [InlineData(null, null, null)]
        [InlineData(0, 1, null)]
        [InlineData(1, 60, "Quiz.NotOpen")]
        [InlineData(-60, 0, "Quiz.Closed")]
        [InlineData(-60, -1, "Quiz.Closed")]
        public void CannotStart_ShouldFollowTheWindow(int? opensIn, int? closesIn, string? expected)
        {
            var activity = Activity(opensAt: In(opensIn), closesAt: In(closesIn));

            QuizRules.CannotStart(activity, attemptsUsed: 0, _now)?.Code.ShouldBe(expected);
            (QuizRules.CannotStart(activity, attemptsUsed: 0, _now) is null).ShouldBe(expected is null);
        }

        [Fact]
        public void CannotStart_WithEveryAttemptUsed_ShouldSayNoneIsLeft()
        {
            var activity = Activity(attemptsAllowed: 2);

            QuizRules.CannotStart(activity, attemptsUsed: 1, _now).ShouldBeNull();
            QuizRules.CannotStart(activity, attemptsUsed: 2, _now)!.Code.ShouldBe("Quiz.NoAttemptsLeft");
            QuizRules.CannotStart(activity, attemptsUsed: 3, _now)!.Code.ShouldBe("Quiz.NoAttemptsLeft");
        }

        [Fact]
        public void CannotStart_WithoutQuestions_ShouldSayThereAreNone()
        {
            QuizRules.CannotStart(Activity(questions: 0), attemptsUsed: 0, _now)!.Code.ShouldBe("Quiz.NoQuestions");
        }

        [Theory]
        [InlineData(null, null, null)]
        [InlineData(20, null, 20)]
        [InlineData(null, 45, 45)]
        [InlineData(20, 45, 20)]
        [InlineData(20, 5, 5)]
        public void DeadlineOf_ShouldBeTheLimitOrTheClosingTimeWhicheverIsFirst(int? limit, int? closesIn, int? expected)
        {
            QuizRules.DeadlineOf(Activity(closesAt: In(closesIn), timeLimit: limit), _now).ShouldBe(In(expected));
        }

        [Theory]
        [InlineData(QuizReveals.Immediately, 60, true, false)]
        [InlineData(QuizReveals.AfterClose, 60, false, true)]
        [InlineData(QuizReveals.AfterClose, 0, true, false)]
        [InlineData(QuizReveals.AfterClose, -60, true, false)]
        [InlineData(QuizReveals.Never, -60, false, false)]
        public void ReviewOf_ShouldFollowTheRevealSetting(string reveal, int closesIn, bool available, bool hasFrom)
        {
            var review = QuizRules.ReviewOf(Activity(closesAt: In(closesIn), reveal: reveal), _now);

            review.ShouldBe(new QuizReviewState(available, hasFrom ? In(closesIn) : null));
        }

        /// <summary>A time so many minutes from now.</summary>
        private static DateTimeOffset? In(int? minutes)
        {
            return minutes is null ? null : _now.AddMinutes(minutes.Value);
        }

        private static CourseActivity Activity(
            DateTimeOffset? opensAt = null,
            DateTimeOffset? closesAt = null,
            int? timeLimit = null,
            int attemptsAllowed = 1,
            string reveal = QuizReveals.Immediately,
            int questions = 1)
        {
            var id = Guid.NewGuid();
            var quiz = new Quiz
            {
                ActivityId = id,
                OpensAt = opensAt,
                TimeLimitMinutes = timeLimit,
                AttemptsAllowed = attemptsAllowed,
                Reveal = reveal
            };
            quiz.Summarize([.. Enumerable.Range(0, questions).Select(index => new QuizQuestion
            {
                ActivityId = id,
                Position = index,
                Type = QuestionTypes.Single,
                Prompt = "Pytanie",
                Points = 1
            })]);

            return new CourseActivity
            {
                Id = id,
                SectionId = Guid.NewGuid(),
                Kind = ActivityKinds.Quiz,
                Title = "Test",
                DueAt = closesAt,
                Quiz = quiz,
                CreatedAt = _now,
                UpdatedAt = _now
            };
        }
    }
}
