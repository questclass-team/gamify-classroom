using QuestClass.Core.Common.Api;

namespace QuestClass.Core.Features.Courses.UpdateActivity
{
    /// <summary>
    /// Changes of an activity: only the properties sent change, and fields of other kinds are ignored. For a meeting,
    /// <c>"url": null</c> removes the room and <c>"endsAt": null</c> the end.
    /// </summary>
    /// <param name="Title">1–160 characters after trimming.</param>
    /// <param name="Summary">At most 1000 characters; null or "" clears it.</param>
    /// <param name="Hidden">Hidden from students.</param>
    /// <param name="Body">page: the text; assignment: the instructions; at most 20 000 characters; null or "" clears it.</param>
    /// <param name="Url">link: the address (cannot be removed); meeting: the room, null removes it.</param>
    /// <param name="StartsAt">meeting: the start (cannot be removed).</param>
    /// <param name="EndsAt">meeting: the end, null removes it.</param>
    /// <param name="Place">meeting: at most 200 characters; null or "" clears it.</param>
    /// <param name="DueAt">assignment: the deadline (cannot be removed); moving it changes which work is late.</param>
    /// <param name="MaxPoints">assignment: a whole number from 1 to 1000, not below a grade already given.</param>
    /// <param name="LateAllowed">assignment: take work after the deadline.</param>
    /// <param name="SectionId">Moves the activity to the end of this section of the same course.</param>
    public sealed record UpdateActivityRequest(
        Optional<string?> Title,
        Optional<string?> Summary,
        Optional<bool?> Hidden,
        Optional<string?> Body,
        Optional<string?> Url,
        Optional<DateTimeOffset?> StartsAt,
        Optional<DateTimeOffset?> EndsAt,
        Optional<string?> Place,
        Optional<DateTimeOffset?> DueAt,
        Optional<decimal?> MaxPoints,
        Optional<bool?> LateAllowed,
        Optional<Guid?> SectionId);
}
