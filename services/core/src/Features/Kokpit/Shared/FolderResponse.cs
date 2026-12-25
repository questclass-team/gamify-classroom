using QuestClass.Core.Entities;

namespace QuestClass.Core.Features.Kokpit.Shared
{
    /// <summary>A user's folder of groups.</summary>
    /// <param name="Id">The folder.</param>
    /// <param name="Name">1 to 40 characters.</param>
    /// <param name="Color">cobalt, iris, azure, lavender, rose or graphite.</param>
    /// <param name="GroupIds">The caller's groups inside, in the order they were put in.</param>
    /// <param name="CreatedAt">When it was made (UTC).</param>
    public sealed record FolderResponse(
        Guid Id,
        string Name,
        string Color,
        IReadOnlyList<Guid> GroupIds,
        DateTimeOffset CreatedAt);

    public static class FolderMappings
    {
        /// <param name="folder">The folder.</param>
        /// <param name="groups">Which groups are in the caller's folders.</param>
        /// <param name="groupNames">The caller's groups: one they have left is not shown.</param>
        public static FolderResponse ToResponse(
            this GroupFolder folder,
            IEnumerable<FolderGroup> groups,
            IReadOnlyDictionary<Guid, string> groupNames)
        {
            return new FolderResponse(
                folder.Id,
                folder.Name,
                folder.Color,
                groups
                    .Where(item => item.FolderId == folder.Id && groupNames.ContainsKey(item.GroupId))
                    .OrderBy(item => item.Position)
                    .Select(item => item.GroupId)
                    .ToList(),
                folder.CreatedAt);
        }
    }
}
