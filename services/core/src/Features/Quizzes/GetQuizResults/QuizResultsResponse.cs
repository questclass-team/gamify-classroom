using QuestClass.Core.Features.Quizzes.Shared;

namespace QuestClass.Core.Features.Quizzes.GetQuizResults
{
    /// <summary>The group's results in a quiz.</summary>
    /// <param name="MaxPoints">The sum of the question points.</param>
    /// <param name="Grading">Which submitted attempt counts: "best" or "last".</param>
    /// <param name="Students">Every student now in the group, by name, with or without attempts.</param>
    public sealed record QuizResultsResponse(
        decimal MaxPoints,
        string Grading,
        IReadOnlyList<QuizStudentResultResponse> Students);

    /// <param name="StudentId">The student.</param>
    /// <param name="DisplayName">"First Last".</param>
    /// <param name="Score">The points of the attempt that counts; null without a submitted one.</param>
    /// <param name="Attempts">Oldest first, a running one last.</param>
    public sealed record QuizStudentResultResponse(
        Guid StudentId,
        string DisplayName,
        decimal? Score,
        IReadOnlyList<QuizAttemptSummaryResponse> Attempts);
}
