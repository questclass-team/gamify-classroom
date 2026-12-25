namespace QuestClass.Core.Features.Kokpit.CreateNote
{
    /// <param name="Text">1–90 characters after trimming.</param>
    /// <param name="GroupId">One of the caller's groups, or null.</param>
    /// <param name="ActivityId">An activity of that group's course the caller can see, or null.</param>
    /// <param name="Date">YYYY-MM-DD, or null.</param>
    /// <param name="Time">HH:MM, only with a date, or null.</param>
    /// <param name="Color">peri, lavender, mist, rose or azure.</param>
    public sealed record CreateNoteRequest(
        string? Text,
        Guid? GroupId,
        Guid? ActivityId,
        string? Date,
        string? Time,
        string? Color);
}
