namespace QuestClass.Core.Entities
{
    /// <summary>
    /// The message an administrator shows to every signed-in user until it expires (a planned break, a known
    /// problem). There is at most one: publishing a new one replaces it, so the table has a single row.
    /// </summary>
    public sealed class SystemMessage
    {
        /// <summary>The id of the only row; a check constraint keeps any other id out.</summary>
        public const int SingletonId = 1;

        public const int TextMaxLength = 300;
        public const int LevelMaxLength = 16;

        /// <summary>The furthest ahead a message may expire, counted from when it is published.</summary>
        public static readonly TimeSpan MaxLifetime = TimeSpan.FromDays(30);

        public int Id { get; init; } = SingletonId;

        /// <summary>Plain text, trimmed, 1 to <see cref="TextMaxLength"/> characters.</summary>
        public required string Text { get; set; }

        /// <summary>One of <see cref="SystemMessageLevels"/>.</summary>
        public required string Level { get; set; }

        public required DateTimeOffset ExpiresAt { get; set; }

        public required DateTimeOffset UpdatedAt { get; set; }

        /// <summary>The administrator who published it.</summary>
        public required Guid UpdatedById { get; set; }
    }

    /// <summary>How the message is shown: <c>info</c> is neutral, <c>warning</c> stands out.</summary>
    public static class SystemMessageLevels
    {
        public const string Info = "info";
        public const string Warning = "warning";

        public static readonly IReadOnlyList<string> All = [Info, Warning];
    }
}
