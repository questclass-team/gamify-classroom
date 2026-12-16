using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Quizzes.Shared;
using Shouldly;

namespace QuestClass.Core.UnitTests.Features.Quizzes
{
    public sealed class QuizAnswersTests
    {
        private readonly QuizQuestion _single = Question(QuestionTypes.Single);
        private readonly QuizQuestion _multiple = Question(QuestionTypes.Multiple);

        [Fact]
        public void Read_ShouldTakeTheAnswersOfTheQuizsQuestions()
        {
            var result = Read((_single.Id.ToString(), [Option(_single, 1)]), (_multiple.Id.ToString(), [Option(_multiple, 0), Option(_multiple, 2)]));

            result.Value.Select(answer => (answer.QuestionId, answer.OptionIds.Count))
                .ShouldBe([(_single.Id, 1), (_multiple.Id, 2)]);
        }

        [Fact]
        public void Read_ShouldTakeNoAnswersAndUnansweredQuestions()
        {
            Read().Value.ShouldBeEmpty();
            Read((_single.Id.ToString(), []), (_multiple.Id.ToString(), null)).Value
                .ShouldAllBe(answer => answer.OptionIds.Count == 0);
        }

        [Fact]
        public void Read_ShouldKeepARepeatedOptionOnce()
        {
            var option = Option(_single, 0);

            Read((_single.Id.ToString(), [option, option])).Value.ShouldHaveSingleItem()
                .OptionIds.ShouldBe([Guid.Parse(option)]);
        }

        [Fact]
        public void Read_ShouldRefuseWhatIsNotInTheQuiz()
        {
            ShouldFail(Read(("pytanie", [])));
            ShouldFail(Read((Guid.NewGuid().ToString(), [])));
            ShouldFail(Read((_single.Id.ToString(), ["opcja"])));
            ShouldFail(Read((_single.Id.ToString(), [Guid.NewGuid().ToString()])));
            ShouldFail(Read((_single.Id.ToString(), [Option(_multiple, 0)])));
        }

        [Fact]
        public void Read_ShouldRefuseTwoOptionsOfASingleChoiceAndTheSameQuestionTwice()
        {
            ShouldFail(Read((_single.Id.ToString(), [Option(_single, 0), Option(_single, 1)])));
            ShouldFail(Read((_single.Id.ToString(), []), (_single.Id.ToString("N"), [])));
        }

        private Result<List<QuizAnswer>> Read(params (string Question, string[]? Options)[] answers)
        {
            return QuizAnswers.Read(
                [_single, _multiple],
                answers.ToDictionary(answer => answer.Question, answer => (IReadOnlyList<string>?)answer.Options));
        }

        private static void ShouldFail(Result<List<QuizAnswer>> result)
        {
            result.IsFailure.ShouldBeTrue();
            result.Error.Field.ShouldBe("Answers");
        }

        private static string Option(QuizQuestion question, int index)
        {
            return question.Options[index].Id.ToString();
        }

        private static QuizQuestion Question(string type)
        {
            return new QuizQuestion
            {
                ActivityId = Guid.NewGuid(),
                Position = 0,
                Type = type,
                Prompt = "Pytanie",
                Points = 1,
                Options = [.. Enumerable.Range(0, 3).Select(index => new QuizOption { Text = $"{index}", Correct = index == 0 })]
            };
        }
    }
}
