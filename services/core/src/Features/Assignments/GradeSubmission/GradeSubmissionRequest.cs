namespace QuestClass.Core.Features.Assignments.GradeSubmission
{
    /// <summary>A grade for a student's work.</summary>
    /// <param name="Points">A whole number from 0 to the assignment's maximum.</param>
    /// <param name="Feedback">A comment for the student, at most 2000 characters; optional.</param>
    public sealed record GradeSubmissionRequest(decimal? Points, string? Feedback);
}
