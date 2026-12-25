namespace QuestClass.Core.Features.Kokpit.GetAgenda
{
    /// <summary>One dated item of a course activity.</summary>
    /// <param name="Id">"&lt;kind&gt;:&lt;activityId&gt;", unique in the agenda.</param>
    /// <param name="Kind">meeting, assignment or quiz.</param>
    /// <param name="GroupId">The group.</param>
    /// <param name="GroupName">Its name.</param>
    /// <param name="ActivityId">The activity.</param>
    /// <param name="Title">Its title.</param>
    /// <param name="At">meeting: the start; assignment: the deadline; quiz: the closing time.</param>
    /// <param name="EndsAt">meeting: the end or null; null for the other kinds.</param>
    /// <param name="Place">meeting: the room or null.</param>
    /// <param name="Url">meeting: the online room or null.</param>
    /// <param name="Hidden">Students do not see the activity (only its teacher gets it).</param>
    /// <param name="MyStatus">assignment, quiz, for a student: none, submitted, late or graded; otherwise null.</param>
    public sealed record AgendaItemResponse(
        string Id,
        string Kind,
        Guid GroupId,
        string GroupName,
        Guid ActivityId,
        string Title,
        DateTimeOffset At,
        DateTimeOffset? EndsAt,
        string? Place,
        string? Url,
        bool Hidden,
        string? MyStatus);
}
