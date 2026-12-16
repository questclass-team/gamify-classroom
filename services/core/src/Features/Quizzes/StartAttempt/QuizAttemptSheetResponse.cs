using QuestClass.Core.Features.Quizzes.Shared;

namespace QuestClass.Core.Features.Quizzes.StartAttempt
{
    /// <summary>A running attempt to fill in. Its shapes have no place for the correct answers.</summary>
    /// <param name="Attempt">The running attempt.</param>
    /// <param name="Questions">The questions in order, without the answer key.</param>
    /// <param name="Answers">Saved so far: question id → picked option ids; empty for a new attempt.</param>
    public sealed record QuizAttemptSheetResponse(
        QuizAttemptSummaryResponse Attempt,
        IReadOnlyList<QuizSheetQuestionResponse> Questions,
        IReadOnlyDictionary<Guid, IReadOnlyList<Guid>> Answers);

    /// <param name="Id">Question id.</param>
    /// <param name="Type">"single" (pick one option) or "multiple".</param>
    /// <param name="Prompt">The question, plain text.</param>
    /// <param name="Points">What it is worth.</param>
    /// <param name="Options">The answers to choose from, in order.</param>
    public sealed record QuizSheetQuestionResponse(
        Guid Id,
        string Type,
        string Prompt,
        decimal Points,
        IReadOnlyList<QuizSheetOptionResponse> Options);

    public sealed record QuizSheetOptionResponse(Guid Id, string Text);
}
