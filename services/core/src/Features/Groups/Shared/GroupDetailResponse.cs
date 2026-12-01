namespace QuestClass.Core.Features.Groups.Shared
{
    /// <summary>The <c>GroupDetail</c> shape the frontend expects: a group with its students.</summary>
    /// <param name="Id">Group id.</param>
    /// <param name="Name">Group name.</param>
    /// <param name="CreatedAt">When the group was created.</param>
    /// <param name="ArchivedAt">When the group was archived; null while it is active.</param>
    /// <param name="Students">Students of the group in Polish alphabetical order.</param>
    public sealed record GroupDetailResponse(
        Guid Id,
        string Name,
        DateTimeOffset CreatedAt,
        DateTimeOffset? ArchivedAt,
        IReadOnlyList<GroupStudentResponse> Students);
}
