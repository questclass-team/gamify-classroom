using FluentValidation;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;

namespace QuestClass.Core.Features.Quizzes.SaveQuiz
{
    public sealed class SaveQuizValidator : AbstractValidator<SaveQuizRequest>
    {
        public SaveQuizValidator()
        {
            RuleFor(request => request.ClosesAt)
                .Must((request, closesAt) => closesAt is null || request.OpensAt is null || closesAt > request.OpensAt)
                .WithMessage("The quiz must close after it opens.");

            RuleFor(request => request.TimeLimitMinutes)
                .Must(minutes => minutes is null || IsWholeFrom1To(minutes, Quiz.TimeLimitMaxMinutes))
                .WithMessage($"The time limit must be a whole number of minutes from 1 to {Quiz.TimeLimitMaxMinutes}, or null.");

            RuleFor(request => request.AttemptsAllowed)
                .Must(attempts => IsWholeFrom1To(attempts, Quiz.AttemptsMax))
                .WithMessage($"The number of attempts must be a whole number from 1 to {Quiz.AttemptsMax}.");

            RuleFor(request => request.Grading)
                .Must(grading => QuizGradings.All.Contains(grading))
                .WithMessage("Grading must be best or last.");

            RuleFor(request => request.Reveal)
                .Cascade(CascadeMode.Stop)
                .Must(reveal => QuizReveals.All.Contains(reveal))
                .WithMessage("Reveal must be immediately, afterClose or never.")
                .Must((request, reveal) => reveal != QuizReveals.AfterClose || request.ClosesAt is not null)
                .WithMessage("Showing the answers after the quiz closes needs a closing time.");

            RuleFor(request => request.Questions)
                .Must(questions => questions is null || questions.Count <= Quiz.QuestionsMax)
                .WithMessage($"A quiz has at most {Quiz.QuestionsMax} questions.");

            RuleForEach(request => request.Questions)
                .NotNull()
                .WithMessage("A question cannot be null.")
                .SetValidator(new SaveQuizQuestionValidator());
        }

        private static bool IsWholeFrom1To(decimal? value, int max)
        {
            return value >= 1 && value <= max && value == decimal.Truncate(value.Value);
        }
    }

    /// <summary>A question's own rules; the keys are <c>Questions[0].Prompt</c>, <c>.Options</c>, <c>.Correct</c> …</summary>
    public sealed class SaveQuizQuestionValidator : AbstractValidator<SaveQuizQuestion>
    {
        public SaveQuizQuestionValidator()
        {
            RuleFor(question => question.Type)
                .Must(type => QuestionTypes.All.Contains(type))
                .WithMessage("Type must be single or multiple.");

            RuleFor(question => question.Prompt).RequiredText(QuizQuestion.PromptMaxLength, "The question");

            RuleFor(question => question.Points)
                .Must(points => points is >= QuizQuestion.PointsMin and <= QuizQuestion.PointsMax &&
                    points * 2 == decimal.Truncate(points.Value * 2))
                .WithMessage("Points must be from 0.5 to 100 in steps of 0.5.");

            RuleFor(question => question.Options)
                .Cascade(CascadeMode.Stop)
                .Must(options => options is { Count: >= QuizQuestion.OptionsMin and <= QuizQuestion.OptionsMax })
                .WithMessage($"A question has {QuizQuestion.OptionsMin} to {QuizQuestion.OptionsMax} options.")
                .Must(options => options!.All(option => !string.IsNullOrWhiteSpace(option?.Text)))
                .WithMessage("Every option needs a text.")
                .Must(options => options!.All(option => option.Text!.Trim().Length <= QuizOption.TextMaxLength))
                .WithMessage($"An option must not exceed {QuizOption.TextMaxLength} characters.");

            RuleFor(question => question.Options)
                .Must((question, options) => CountCorrect(options) is var correct &&
                    (question.Type == QuestionTypes.Single ? correct == 1 : correct >= 1))
                .WithMessage(question => question.Type == QuestionTypes.Single
                    ? "Mark exactly one option as correct."
                    : "Mark at least one option as correct.")
                .OverridePropertyName("Correct");
        }

        private static int CountCorrect(IReadOnlyList<SaveQuizOption>? options)
        {
            return options?.Count(option => option is { Correct: true }) ?? 0;
        }
    }
}
