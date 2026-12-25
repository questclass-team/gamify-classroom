using System.Globalization;
using QuestClass.Core.Entities;

namespace QuestClass.Core.Features.Kokpit.Shared
{
    /// <summary>A personal note.</summary>
    /// <param name="Id">The note.</param>
    /// <param name="Text">1 to 90 characters.</param>
    /// <param name="GroupId">The course it belongs to, or null.</param>
    /// <param name="GroupName">The group's name; null without a group or once the caller has left it.</param>
    /// <param name="ActivityId">The activity it is about, or null.</param>
    /// <param name="Date">YYYY-MM-DD in the user's own calendar, or null.</param>
    /// <param name="Time">HH:MM, only with a date.</param>
    /// <param name="Color">peri, lavender, mist, rose or azure.</param>
    /// <param name="Done">Ticked off.</param>
    /// <param name="CreatedAt">When it was made (UTC).</param>
    /// <param name="UpdatedAt">When it last changed (UTC).</param>
    public sealed record NoteResponse(
        Guid Id,
        string Text,
        Guid? GroupId,
        string? GroupName,
        Guid? ActivityId,
        string? Date,
        string? Time,
        string Color,
        bool Done,
        DateTimeOffset CreatedAt,
        DateTimeOffset UpdatedAt);

    public static class NoteMappings
    {
        /// <param name="note">The note.</param>
        /// <param name="groupNames">The names of the caller's groups.</param>
        public static NoteResponse ToResponse(this Note note, IReadOnlyDictionary<Guid, string> groupNames)
        {
            return new NoteResponse(
                note.Id,
                note.Text,
                note.GroupId,
                note.GroupId is { } groupId ? groupNames.GetValueOrDefault(groupId) : null,
                note.ActivityId,
                note.Date?.ToString(NoteRules.DateFormat, CultureInfo.InvariantCulture),
                note.Time?.ToString(NoteRules.TimeFormat, CultureInfo.InvariantCulture),
                note.Color,
                note.Done,
                note.CreatedAt,
                note.UpdatedAt);
        }
    }
}
