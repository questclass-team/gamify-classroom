using QuestClass.Core.Entities;
using QuestClass.Core.Features.Quizzes.Shared;
using Shouldly;

namespace QuestClass.Core.UnitTests.Features.Quizzes
{
    public sealed class QuizScoringTests
    {
        [Theory]
        [InlineData("a", 2)]
        [InlineData("b", 0)]
        [InlineData("", 0)]
        [InlineData("ab", 0)]
        public void QuestionPoints_OfASingleChoice_ShouldBeAllOrNothing(string picked, int expected)
        {
            var question = Question(QuestionTypes.Single, 2, correct: "a", wrong: "bc");

            QuizScoring.QuestionPoints(question, Pick(question, picked)).ShouldBe(expected);
        }

        [Theory]
        [InlineData("ab", 3)]
        [InlineData("a", 1.5)]
        [InlineData("abc", 1.5)]
        [InlineData("ac", 0)]
        [InlineData("acd", 0)]
        [InlineData("cd", 0)]
        [InlineData("abcd", 0)]
        [InlineData("", 0)]
        public void QuestionPoints_OfAMultipleChoice_ShouldTakeAWrongPickOffARightOneButNotBelowZero(
            string picked,
            double expected)
        {
            var question = Question(QuestionTypes.Multiple, 3, correct: "ab", wrong: "cd");

            QuizScoring.QuestionPoints(question, Pick(question, picked)).ShouldBe((decimal)expected);
        }

        [Theory]
        [InlineData("a", 0.33)]
        [InlineData("ab", 0.67)]
        [InlineData("abc", 1)]
        public void QuestionPoints_ShouldRoundToTwoDecimals(string picked, double expected)
        {
            var question = Question(QuestionTypes.Multiple, 1, correct: "abc", wrong: "d");

            QuizScoring.QuestionPoints(question, Pick(question, picked)).ShouldBe((decimal)expected);
        }

        [Fact]
        public void QuestionPoints_ShouldIgnoreRepeatedAndUnknownOptions()
        {
            var question = Question(QuestionTypes.Multiple, 2, correct: "ab", wrong: "c");
            var a = question.Options[0].Id;

            QuizScoring.QuestionPoints(question, [a, a, Guid.NewGuid()]).ShouldBe(1);
        }

        [Fact]
        public void AttemptPoints_ShouldAddUpTheQuestionsAndGiveNothingForAnUnansweredOne()
        {
            var first = Question(QuestionTypes.Single, 2, correct: "a", wrong: "b");
            var second = Question(QuestionTypes.Multiple, 1.5m, correct: "ab", wrong: "c");
            var unanswered = Question(QuestionTypes.Single, 5, correct: "a", wrong: "b");

            QuizScoring.AttemptPoints([first, second, unanswered], [Answer(first, "a"), Answer(second, "a")])
                .ShouldBe(2.75m);
        }

        [Theory]
        [InlineData(QuizGradings.Best, 8)]
        [InlineData(QuizGradings.Last, 5)]
        public void Score_ShouldTakeTheBestOrTheLastEndedAttempt(string grading, int expected)
        {
            QuizScoring.Score(grading, [Attempt(1, 3), Attempt(2, 8), Attempt(3, 5), Attempt(4, null)]).ShouldBe(expected);
        }

        [Theory]
        [InlineData(QuizGradings.Best)]
        [InlineData(QuizGradings.Last)]
        public void Score_WithoutAnEndedAttempt_ShouldBeNull(string grading)
        {
            QuizScoring.Score(grading, []).ShouldBeNull();
            QuizScoring.Score(grading, [Attempt(1, null)]).ShouldBeNull();
        }

        [Theory]
        [InlineData(null, 0)]
        [InlineData(0.49, 0)]
        [InlineData(0.5, 1)]
        [InlineData(2.5, 3)]
        [InlineData(7.49, 7)]
        public void WholePoints_ShouldRoundAHalfUp(double? score, int expected)
        {
            QuizScoring.WholePoints((decimal?)score).ShouldBe(expected);
        }

        /// <summary>A question whose options are named by letters, the correct ones first.</summary>
        private static QuizQuestion Question(string type, decimal points, string correct, string wrong)
        {
            return new QuizQuestion
            {
                ActivityId = Guid.NewGuid(),
                Position = 0,
                Type = type,
                Prompt = "Pytanie",
                Points = points,
                Options = [.. $"{correct}{wrong}".Select(letter => new QuizOption
                {
                    Text = letter.ToString(),
                    Correct = correct.Contains(letter)
                })]
            };
        }

        private static List<Guid> Pick(QuizQuestion question, string letters)
        {
            return question.Options.Where(option => letters.Contains(option.Text)).Select(option => option.Id).ToList();
        }

        private static QuizAnswer Answer(QuizQuestion question, string letters)
        {
            return new QuizAnswer { QuestionId = question.Id, OptionIds = Pick(question, letters) };
        }

        private static QuizAttempt Attempt(int number, decimal? points)
        {
            return new QuizAttempt
            {
                ActivityId = Guid.NewGuid(),
                StudentId = Guid.NewGuid(),
                Number = number,
                StartedAt = DateTimeOffset.UnixEpoch,
                Deadline = null,
                SubmittedAt = points is null ? null : DateTimeOffset.UnixEpoch.AddHours(number),
                Points = points
            };
        }
    }
}
