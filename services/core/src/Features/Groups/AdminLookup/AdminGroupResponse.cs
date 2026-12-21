namespace QuestClass.Core.Features.Groups.AdminLookup
{
    /// <summary>A group as the administrator's Kokpit names it.</summary>
    /// <param name="Id">The group's id.</param>
    /// <param name="Name">The group's name.</param>
    /// <param name="TeacherName">"First Last" of the teacher who leads it.</param>
    /// <param name="StudentCount">Students in it whose accounts are not deleted.</param>
    /// <param name="ArchivedAt">When it was archived (UTC), or null while it is active.</param>
    public sealed record AdminGroupResponse(
        Guid Id,
        string Name,
        string TeacherName,
        int StudentCount,
        DateTimeOffset? ArchivedAt);
}
