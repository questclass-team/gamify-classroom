namespace QuestClass.Core.Entities
{
    /// <summary>
    /// A personal note of a teacher or a student on their Kokpit (SCRUM-50); nobody else sees it. It may belong to one
    /// of the owner's courses and to an activity in it.
    /// </summary>
    public sealed class Note
    {
        public const int TextMaxLength = 90;
        public const int ColorMaxLength = 16;

        /// <summary>The most notes one user has.</summary>
        public const int MaxPerUser = 100;

        public Guid Id { get; init; } = Guid.CreateVersion7();

        public required Guid OwnerId { get; init; }

        public required string Text { get; set; }

        /// <summary>The course it belongs to; kept when the owner leaves the group.</summary>
        public Guid? GroupId { get; set; }

        /// <summary>Only with <see cref="GroupId"/>; cleared by the database when the activity is deleted.</summary>
        public Guid? ActivityId { get; set; }

        /// <summary>A day in the owner's own calendar, not a moment: it has no time zone.</summary>
        public DateOnly? Date { get; set; }

        /// <summary>Only with <see cref="Date"/>; whole minutes.</summary>
        public TimeOnly? Time { get; set; }

        /// <summary>One of <see cref="NoteColors"/>.</summary>
        public required string Color { get; set; }

        public bool Done { get; set; }

        public required DateTimeOffset CreatedAt { get; init; }

        public required DateTimeOffset UpdatedAt { get; set; }
    }

    public static class NoteColors
    {
        public static IReadOnlyList<string> All { get; } = ["peri", "lavender", "mist", "rose", "azure"];
    }
}
