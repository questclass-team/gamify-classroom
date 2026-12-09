namespace QuestClass.Core.Entities
{
    /// <summary>An announcement the teacher posts in the group's course.</summary>
    public sealed class CourseAnnouncement
    {
        public const int TitleMaxLength = 160;
        public const int BodyMaxLength = 5000;

        public Guid Id { get; init; } = Guid.CreateVersion7();

        public required Guid GroupId { get; init; }

        /// <summary>The teacher who wrote it.</summary>
        public required Guid AuthorId { get; init; }

        public required string Title { get; set; }

        public required string Body { get; set; }

        public required DateTimeOffset CreatedAt { get; init; }

        public required DateTimeOffset UpdatedAt { get; set; }
    }
}
