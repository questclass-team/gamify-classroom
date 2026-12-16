namespace QuestClass.Core.Features.Courses.CreateActivity
{
    /// <summary>A new activity as JSON (a file activity is sent as multipart). Fields of other kinds are ignored.</summary>
    /// <param name="Kind">"page", "link", "meeting", "assignment" or "quiz" (it has no fields of its own here).</param>
    /// <param name="Title">1–160 characters after trimming.</param>
    /// <param name="Summary">At most 1000 characters; optional.</param>
    /// <param name="Hidden">Hidden from students; false when left out.</param>
    /// <param name="Body">page: plain text; assignment: the instructions; at most 20 000 characters.</param>
    /// <param name="Url">link: required http(s) address; meeting: optional online room.</param>
    /// <param name="StartsAt">meeting: required start (ISO 8601).</param>
    /// <param name="EndsAt">meeting: optional end, not before the start.</param>
    /// <param name="Place">meeting: at most 200 characters.</param>
    /// <param name="DueAt">assignment: required deadline (ISO 8601).</param>
    /// <param name="MaxPoints">assignment: required, a whole number from 1 to 1000.</param>
    /// <param name="LateAllowed">assignment: take work after the deadline (marked late); false when left out.</param>
    public sealed record CreateActivityRequest(
        string? Kind,
        string? Title,
        string? Summary,
        bool? Hidden,
        string? Body,
        string? Url,
        DateTimeOffset? StartsAt,
        DateTimeOffset? EndsAt,
        string? Place,
        DateTimeOffset? DueAt,
        decimal? MaxPoints,
        bool? LateAllowed);
}
