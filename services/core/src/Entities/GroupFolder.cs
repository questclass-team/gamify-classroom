namespace QuestClass.Core.Entities
{
    /// <summary>A user's own folder of groups on "Moje grupy" (SCRUM-50); nobody else sees it.</summary>
    public sealed class GroupFolder
    {
        public const int NameMaxLength = 40;
        public const int ColorMaxLength = 16;

        /// <summary>The most folders one user has.</summary>
        public const int MaxPerUser = 20;

        public Guid Id { get; init; } = Guid.CreateVersion7();

        public required Guid OwnerId { get; init; }

        /// <summary>Unique among the owner's folders, ignoring letter case.</summary>
        public required string Name { get; set; }

        /// <summary>One of <see cref="FolderColors"/>.</summary>
        public required string Color { get; set; }

        public required DateTimeOffset CreatedAt { get; init; }
    }

    /// <summary>
    /// A group in a user's folder. The key is the pair (owner, group), so a group is in at most one folder of a user;
    /// moving it changes <see cref="FolderId"/>.
    /// </summary>
    public sealed class FolderGroup
    {
        public required Guid OwnerId { get; init; }

        public required Guid GroupId { get; init; }

        public required Guid FolderId { get; set; }

        /// <summary>Order in the folder: groups come in the order they were put in.</summary>
        public required int Position { get; set; }
    }

    public static class FolderColors
    {
        public static IReadOnlyList<string> All { get; } = ["cobalt", "iris", "azure", "lavender", "rose", "graphite"];
    }
}
