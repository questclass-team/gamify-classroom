namespace QuestClass.Core.Features.Assignments.Shared
{
    /// <summary>A file of a hand-in, streamed by the file endpoints.</summary>
    /// <param name="Id">File id.</param>
    /// <param name="Name">The name it was uploaded with.</param>
    /// <param name="Size">Bytes.</param>
    /// <param name="ContentType">The type it is served as.</param>
    public sealed record SubmissionFileResponse(Guid Id, string Name, long Size, string ContentType);

    /// <param name="Points">Whole points, 0 to the assignment's maximum.</param>
    /// <param name="Feedback">The teacher's comment, "" when none.</param>
    /// <param name="GradedAt">When the grade was last saved.</param>
    /// <param name="GradedBy">The teacher's name.</param>
    /// <param name="RewardedPoints">Points sent to Game for this work so far.</param>
    public sealed record AssignmentGradeResponse(
        int Points,
        string Feedback,
        DateTimeOffset GradedAt,
        string GradedBy,
        int RewardedPoints);

    /// <summary>The <c>Submission</c> shape of <c>frontend/src/api/assignments.ts</c>: one student's work.</summary>
    /// <param name="StudentId">The student.</param>
    /// <param name="Status">"none", "submitted", "late" or "graded" (a grade wins, also without a hand-in).</param>
    /// <param name="SubmittedAt">The last hand-in, null when nothing is handed in.</param>
    /// <param name="Late">Handed in after the deadline (follows a moved deadline).</param>
    /// <param name="Text">The answer typed in, "" when none.</param>
    /// <param name="Files">The files of the hand-in.</param>
    /// <param name="Grade">The grade, null until graded.</param>
    public sealed record SubmissionResponse(
        Guid StudentId,
        string Status,
        DateTimeOffset? SubmittedAt,
        bool Late,
        string Text,
        IReadOnlyList<SubmissionFileResponse> Files,
        AssignmentGradeResponse? Grade);

    /// <summary>The <c>SubmissionRow</c> shape: a student's work with who they are, for the teacher's list.</summary>
    /// <param name="StudentId">The student.</param>
    /// <param name="StudentName">"First Last".</param>
    /// <param name="StudentLogin">The student's login.</param>
    /// <param name="Status">"none", "submitted", "late" or "graded".</param>
    /// <param name="SubmittedAt">The last hand-in, null when nothing is handed in.</param>
    /// <param name="Late">Handed in after the deadline.</param>
    /// <param name="Text">The answer typed in, "" when none.</param>
    /// <param name="Files">The files of the hand-in.</param>
    /// <param name="Grade">The grade, null until graded.</param>
    public sealed record SubmissionRowResponse(
        Guid StudentId,
        string StudentName,
        string StudentLogin,
        string Status,
        DateTimeOffset? SubmittedAt,
        bool Late,
        string Text,
        IReadOnlyList<SubmissionFileResponse> Files,
        AssignmentGradeResponse? Grade);

    /// <summary>A stored file and how to send it.</summary>
    public sealed record SubmissionFileContent(Stream Content, string ContentType, string FileName);
}
