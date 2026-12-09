namespace QuestClass.Core.Entities
{
    /// <summary>A section of a group's course: a titled list of activities in the teacher's order.</summary>
    public sealed class CourseSection
    {
        public const int TitleMaxLength = 120;
        public const int SummaryMaxLength = 1000;

        public Guid Id { get; init; } = Guid.CreateVersion7();

        public required Guid GroupId { get; init; }

        public required string Title { get; set; }

        public string Summary { get; set; } = string.Empty;

        /// <summary>Order in the course, from 0; equal positions fall back to the creation order.</summary>
        public int Position { get; set; }

        public required DateTimeOffset CreatedAt { get; init; }
    }
}
