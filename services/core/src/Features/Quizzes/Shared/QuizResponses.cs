namespace QuestClass.Core.Features.Quizzes.Shared
{
    /// <summary>An attempt without its answers; the shapes are those of <c>frontend/src/api/quizzes.ts</c>.</summary>
    /// <param name="Id">Attempt id.</param>
    /// <param name="Number">1-based among the student's attempts at this quiz.</param>
    /// <param name="StartedAt">When it started.</param>
    /// <param name="Deadline">When it ends by itself; null = never.</param>
    /// <param name="SubmittedAt">When it ended; null while it runs.</param>
    /// <param name="Points">Graded by the server, two decimals; null while it runs.</param>
    /// <param name="TimedOut">Its time ran out: closed by the server with the answers saved so far, or submitted late.</param>
    public sealed record QuizAttemptSummaryResponse(
        Guid Id,
        int Number,
        DateTimeOffset StartedAt,
        DateTimeOffset? Deadline,
        DateTimeOffset? SubmittedAt,
        decimal? Points,
        bool TimedOut);

    /// <summary>The settings and the questions with the answer key, for the group's teacher only.</summary>
    /// <param name="ActivityId">The quiz's activity.</param>
    /// <param name="OpensAt">Attempts start from this time; null = no waiting.</param>
    /// <param name="ClosesAt">No attempt starts from this time on; null = it stays open. The activity's <c>dueAt</c>.</param>
    /// <param name="TimeLimitMinutes">Minutes for one attempt; null = no limit.</param>
    /// <param name="AttemptsAllowed">Attempts a student has.</param>
    /// <param name="Grading">Which submitted attempt counts: "best" or "last".</param>
    /// <param name="Reveal">When a student may review their attempts: "immediately", "afterClose" or "never".</param>
    /// <param name="Questions">In order, with the answer key.</param>
    /// <param name="MaxPoints">The sum of the question points.</param>
    /// <param name="AttemptCount">Every attempt, running ones too; above 0 the questions are locked.</param>
    public sealed record QuizSetupResponse(
        Guid ActivityId,
        DateTimeOffset? OpensAt,
        DateTimeOffset? ClosesAt,
        int? TimeLimitMinutes,
        int AttemptsAllowed,
        string Grading,
        string Reveal,
        IReadOnlyList<QuizQuestionResponse> Questions,
        decimal MaxPoints,
        int AttemptCount);

    /// <summary>A question with its answer key.</summary>
    /// <param name="Id">Question id.</param>
    /// <param name="Type">"single" (one option is correct) or "multiple".</param>
    /// <param name="Prompt">The question, plain text.</param>
    /// <param name="Points">What it is worth, 0.5–100.</param>
    /// <param name="Options">The answers to choose from, in order.</param>
    public sealed record QuizQuestionResponse(
        Guid Id,
        string Type,
        string Prompt,
        decimal Points,
        IReadOnlyList<QuizOptionResponse> Options);

    public sealed record QuizOptionResponse(Guid Id, string Text, bool Correct);

    /// <summary>A student's own attempts and score.</summary>
    /// <param name="ActivityId">The quiz's activity.</param>
    /// <param name="MaxPoints">The sum of the question points.</param>
    /// <param name="Score">The points of the attempt that counts; null before the first submitted one.</param>
    /// <param name="Attempts">Oldest first, a running one last.</param>
    /// <param name="ReviewAvailable">The submitted attempts can be reviewed now.</param>
    /// <param name="ReviewFrom">When the review opens, if it waits for the quiz to close.</param>
    public sealed record MyQuizResponse(
        Guid ActivityId,
        decimal MaxPoints,
        decimal? Score,
        IReadOnlyList<QuizAttemptSummaryResponse> Attempts,
        bool ReviewAvailable,
        DateTimeOffset? ReviewFrom);

    /// <summary>An ended attempt with the answers, the key and the points of each question.</summary>
    public sealed record QuizAttemptReviewResponse(
        QuizAttemptSummaryResponse Attempt,
        string StudentName,
        decimal MaxPoints,
        IReadOnlyList<QuizReviewQuestionResponse> Questions);

    /// <summary>A question with its answer key and the student's answer.</summary>
    /// <param name="Id">Question id.</param>
    /// <param name="Type">"single" or "multiple".</param>
    /// <param name="Prompt">The question, plain text.</param>
    /// <param name="Points">What it is worth.</param>
    /// <param name="Options">The answers to choose from, in order.</param>
    /// <param name="Selected">The option ids the student picked.</param>
    /// <param name="Awarded">The points the student got for it.</param>
    public sealed record QuizReviewQuestionResponse(
        Guid Id,
        string Type,
        string Prompt,
        decimal Points,
        IReadOnlyList<QuizOptionResponse> Options,
        IReadOnlyList<Guid> Selected,
        decimal Awarded);
}
