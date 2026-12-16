using FluentValidation;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;

namespace QuestClass.Core.Features.Quizzes.Shared
{
    /// <summary>All the answers of an attempt so far; they replace those saved before.</summary>
    /// <param name="Answers">
    /// Question id → the ids of the picked options (at most one for a "single" question). A question left out, or with
    /// an empty list, has no answer.
    /// </param>
    public sealed record QuizAnswersRequest(IReadOnlyDictionary<string, IReadOnlyList<string>?>? Answers);

    public sealed class QuizAnswersValidator : AbstractValidator<QuizAnswersRequest>
    {
        public QuizAnswersValidator()
        {
            RuleFor(request => request.Answers)
                .NotNull()
                .WithMessage("Send the answers, {} when there are none.");
        }
    }

    /// <summary>Checks answers against the questions of their quiz.</summary>
    public static class QuizAnswers
    {
        /// <summary>
        /// The answers to store: only questions of the quiz and their own options, each option once, at most one for
        /// a single choice. Anything else is an error under <c>Answers</c>.
        /// </summary>
        public static Result<List<QuizAnswer>> Read(
            IReadOnlyList<QuizQuestion> questions,
            IReadOnlyDictionary<string, IReadOnlyList<string>?> answers)
        {
            var byId = questions.ToDictionary(question => question.Id);
            var read = new Dictionary<Guid, QuizAnswer>();

            foreach (var (questionId, picked) in answers)
            {
                if (!Guid.TryParse(questionId, out var id) || !byId.TryGetValue(id, out var question))
                {
                    return Invalid($"There is no question {questionId} in this quiz.");
                }

                var optionIds = new List<Guid>();

                foreach (var optionId in picked ?? [])
                {
                    if (!Guid.TryParse(optionId, out var option) || question.Options.All(candidate => candidate.Id != option))
                    {
                        return Invalid($"Option {optionId} is not one of question {questionId}.");
                    }

                    if (!optionIds.Contains(option))
                    {
                        optionIds.Add(option);
                    }
                }

                if (question.Type == QuestionTypes.Single && optionIds.Count > 1)
                {
                    return Invalid($"Question {questionId} takes only one option.");
                }

                // The same id written in two ways is one question.
                if (!read.TryAdd(id, new QuizAnswer { QuestionId = id, OptionIds = optionIds }))
                {
                    return Invalid($"Question {questionId} is answered twice.");
                }
            }

            return Result<List<QuizAnswer>>.Success([.. read.Values]);
        }

        private static Result<List<QuizAnswer>> Invalid(string message)
        {
            return Result<List<QuizAnswer>>.Failure(Error.InvalidField("Answers", message));
        }
    }
}
