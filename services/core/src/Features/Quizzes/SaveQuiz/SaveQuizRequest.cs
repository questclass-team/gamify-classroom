using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Features.Quizzes.Shared;

namespace QuestClass.Core.Features.Quizzes.SaveQuiz
{
    /// <summary>The whole settings of a quiz and, optionally, all its questions.</summary>
    /// <param name="OpensAt">Attempts start from this time (ISO 8601); null = no waiting.</param>
    /// <param name="ClosesAt">No attempt starts from this time on, after <c>opensAt</c>; null = it stays open.</param>
    /// <param name="TimeLimitMinutes">A whole number from 1 to 300; null = no limit.</param>
    /// <param name="AttemptsAllowed">A whole number from 1 to 10.</param>
    /// <param name="Grading">"best" or "last".</param>
    /// <param name="Reveal">"immediately", "afterClose" (needs <c>closesAt</c>) or "never".</param>
    /// <param name="Questions">
    /// All the questions in order, at most 50; they get new ids. Left out, the questions stay as they are: the only
    /// way to save the settings once the quiz has an attempt.
    /// </param>
    public sealed record SaveQuizRequest(
        DateTimeOffset? OpensAt,
        DateTimeOffset? ClosesAt,
        decimal? TimeLimitMinutes,
        decimal? AttemptsAllowed,
        string? Grading,
        string? Reveal,
        IReadOnlyList<SaveQuizQuestion>? Questions);

    /// <param name="Type">"single" (exactly one correct option) or "multiple" (at least one).</param>
    /// <param name="Prompt">1–2000 characters after trimming.</param>
    /// <param name="Points">From 0.5 to 100 in steps of 0.5.</param>
    /// <param name="Options">2–10 answers to choose from, in order.</param>
    public sealed record SaveQuizQuestion(
        string? Type,
        string? Prompt,
        decimal? Points,
        IReadOnlyList<SaveQuizOption>? Options);

    /// <param name="Text">1–300 characters after trimming.</param>
    /// <param name="Correct">Whether the option is a correct answer; false when left out.</param>
    public sealed record SaveQuizOption(string? Text, bool Correct);

    /// <summary>The activity and the quiz as saved.</summary>
    public sealed record QuizSavedResponse(CourseActivityResponse Activity, QuizSetupResponse Quiz);
}
