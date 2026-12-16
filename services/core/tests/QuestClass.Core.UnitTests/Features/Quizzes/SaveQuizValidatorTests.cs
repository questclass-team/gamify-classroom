using QuestClass.Core.Features.Quizzes.SaveQuiz;
using Shouldly;

namespace QuestClass.Core.UnitTests.Features.Quizzes
{
    public sealed class SaveQuizValidatorTests
    {
        private static readonly DateTimeOffset _opensAt = new(2026, 12, 16, 10, 0, 0, TimeSpan.Zero);

        private static readonly SaveQuizRequest _settings = new(
            OpensAt: null,
            ClosesAt: null,
            TimeLimitMinutes: null,
            AttemptsAllowed: 1,
            Grading: "best",
            Reveal: "immediately",
            Questions: null);

        private static readonly SaveQuizQuestion _question = new(
            "single",
            "Ile to 2 + 2?",
            1,
            [new SaveQuizOption("4", Correct: true), new SaveQuizOption("5", Correct: false)]);

        [Fact]
        public void Validate_SettingsAtTheirLimits_ShouldPass()
        {
            ErrorsOf(_settings).ShouldBeEmpty();
            ErrorsOf(_settings with
            {
                OpensAt = _opensAt,
                ClosesAt = _opensAt.AddMinutes(1),
                TimeLimitMinutes = 300,
                AttemptsAllowed = 10,
                Grading = "last",
                Reveal = "afterClose"
            }).ShouldBeEmpty();
            ErrorsOf(_settings with { TimeLimitMinutes = 1, Reveal = "never", Questions = [] }).ShouldBeEmpty();
        }

        [Theory]
        [InlineData(0.0)]
        [InlineData(301.0)]
        [InlineData(1.5)]
        public void Validate_InvalidTimeLimit_ShouldFail(double minutes)
        {
            ErrorsOf(_settings with { TimeLimitMinutes = (decimal)minutes }).ShouldBe(["TimeLimitMinutes"]);
        }

        [Theory]
        [InlineData(null)]
        [InlineData(0.0)]
        [InlineData(11.0)]
        [InlineData(1.5)]
        public void Validate_InvalidAttempts_ShouldFail(double? attempts)
        {
            ErrorsOf(_settings with { AttemptsAllowed = (decimal?)attempts }).ShouldBe(["AttemptsAllowed"]);
        }

        [Fact]
        public void Validate_ClosingNotAfterTheOpening_ShouldFail()
        {
            ErrorsOf(_settings with { OpensAt = _opensAt, ClosesAt = _opensAt }).ShouldBe(["ClosesAt"]);
            ErrorsOf(_settings with { OpensAt = _opensAt, ClosesAt = _opensAt.AddHours(-1) }).ShouldBe(["ClosesAt"]);
        }

        [Fact]
        public void Validate_UnknownOrMissingRules_ShouldFail()
        {
            ErrorsOf(_settings with { Grading = "average", Reveal = "tomorrow" }).ShouldBe(["Grading", "Reveal"]);
            ErrorsOf(_settings with { Grading = null, Reveal = null }).ShouldBe(["Grading", "Reveal"]);
        }

        [Fact]
        public void Validate_RevealAfterClosingWithoutAClosingTime_ShouldFail()
        {
            ErrorsOf(_settings with { Reveal = "afterClose" }).ShouldBe(["Reveal"]);
        }

        [Fact]
        public void Validate_QuestionsAtTheirLimits_ShouldPass()
        {
            var longest = new SaveQuizQuestion(
                "multiple",
                new string('x', 2000),
                100,
                [.. Enumerable.Range(0, 10).Select(_ => new SaveQuizOption($" {new string('y', 300)} ", Correct: true))]);

            ErrorsOf(WithQuestions(longest, _question with { Points = 0.5m })).ShouldBeEmpty();
            ErrorsOf(_settings with { Questions = [.. Enumerable.Repeat(_question, 50)] }).ShouldBeEmpty();
        }

        [Fact]
        public void Validate_MoreThan50Questions_ShouldFail()
        {
            ErrorsOf(_settings with { Questions = [.. Enumerable.Repeat(_question, 51)] }).ShouldBe(["Questions"]);
        }

        [Fact]
        public void Validate_ANullQuestion_ShouldFailUnderItsIndex()
        {
            ErrorsOf(_settings with { Questions = [_question, null!] }).ShouldBe(["Questions[1]"]);
        }

        [Fact]
        public void Validate_InvalidTypeOrPrompt_ShouldFailUnderTheQuestion()
        {
            ErrorsOf(WithQuestions(_question, _question with { Type = "open" })).ShouldBe(["Questions[1].Type"]);
            ErrorsOf(WithQuestions(_question with { Prompt = "  " })).ShouldBe(["Questions[0].Prompt"]);
            ErrorsOf(WithQuestions(_question with { Prompt = new string('x', 2001) })).ShouldBe(["Questions[0].Prompt"]);
        }

        [Theory]
        [InlineData(null)]
        [InlineData(0.0)]
        [InlineData(0.25)]
        [InlineData(1.2)]
        [InlineData(100.5)]
        public void Validate_InvalidPoints_ShouldFail(double? points)
        {
            ErrorsOf(WithQuestions(_question with { Points = (decimal?)points })).ShouldBe(["Questions[0].Points"]);
        }

        [Fact]
        public void Validate_InvalidOptions_ShouldFail()
        {
            var one = new SaveQuizOption("4", Correct: true);

            ErrorsOf(WithQuestions(_question with { Options = [one] })).ShouldBe(["Questions[0].Options"]);
            ErrorsOf(WithQuestions(_question with
            {
                Options = [one, .. Enumerable.Repeat(new SaveQuizOption("5", Correct: false), 10)]
            })).ShouldBe(["Questions[0].Options"]);
            ErrorsOf(WithQuestions(_question with { Options = [one, new SaveQuizOption(" ", Correct: false)] }))
                .ShouldBe(["Questions[0].Options"]);
            ErrorsOf(WithQuestions(_question with { Options = [one, null!] })).ShouldBe(["Questions[0].Options"]);
            ErrorsOf(WithQuestions(_question with
            {
                Options = [one, new SaveQuizOption(new string('x', 301), Correct: false)]
            })).ShouldBe(["Questions[0].Options"]);
        }

        [Theory]
        [InlineData("single", 0, false)]
        [InlineData("single", 1, true)]
        [InlineData("single", 2, false)]
        [InlineData("multiple", 0, false)]
        [InlineData("multiple", 1, true)]
        [InlineData("multiple", 3, true)]
        public void Validate_CorrectOptions_ShouldMatchTheType(string type, int correct, bool valid)
        {
            var options = Enumerable.Range(0, 3).Select(index => new SaveQuizOption($"{index}", index < correct)).ToList();

            ErrorsOf(WithQuestions(_question with { Type = type, Options = options }))
                .ShouldBe(valid ? [] : ["Questions[0].Correct"]);
        }

        private static SaveQuizRequest WithQuestions(params SaveQuizQuestion[] questions)
        {
            return _settings with { Questions = questions };
        }

        private static List<string> ErrorsOf(SaveQuizRequest request)
        {
            return new SaveQuizValidator().Validate(request).Errors.Select(error => error.PropertyName).ToList();
        }
    }
}
