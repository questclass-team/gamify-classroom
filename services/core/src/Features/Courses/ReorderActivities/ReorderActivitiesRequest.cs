namespace QuestClass.Core.Features.Courses.ReorderActivities
{
    /// <param name="ActivityIds">Every activity id of the section exactly once, in the new order.</param>
    public sealed record ReorderActivitiesRequest(IReadOnlyList<Guid>? ActivityIds);
}
