using QuestClass.Core.Common.Api;

namespace QuestClass.Core.Features.Kokpit.UpdateNote
{
    /// <summary>Changes of a note: only the properties sent change; null clears the group, activity, date or time.</summary>
    /// <param name="Text">1–90 characters after trimming.</param>
    /// <param name="GroupId">One of the caller's groups.</param>
    /// <param name="ActivityId">An activity of that group's course the caller can see.</param>
    /// <param name="Date">YYYY-MM-DD.</param>
    /// <param name="Time">HH:MM, only with a date.</param>
    /// <param name="Color">peri, lavender, mist, rose or azure.</param>
    /// <param name="Done">Ticked off.</param>
    public sealed record UpdateNoteRequest(
        Optional<string?> Text,
        Optional<Guid?> GroupId,
        Optional<Guid?> ActivityId,
        Optional<string?> Date,
        Optional<string?> Time,
        Optional<string?> Color,
        Optional<bool?> Done);
}
