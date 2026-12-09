namespace QuestClass.Core.Entities
{
    /// <summary>
    /// The course details of a class group (SCRUM-42): the group is the course, so the key is the group id. A group
    /// without a row has an empty course; the row is written the first time the teacher saves the details.
    /// </summary>
    public sealed class Course
    {
        public const int AboutMaxLength = 4000;
        public const int CodeMaxLength = 40;
        public const int BreaksMax = 10;
        public const long BannerMaxBytes = 2 * 1024 * 1024;

        public required Guid GroupId { get; init; }

        /// <summary>Plain text, trimmed, at most <see cref="AboutMaxLength"/> characters.</summary>
        public string About { get; set; } = string.Empty;

        /// <summary>The course code, trimmed, at most <see cref="CodeMaxLength"/> characters.</summary>
        public string Code { get; set; } = string.Empty;

        /// <summary>First day of the term; set together with <see cref="EndsOn"/> or not at all.</summary>
        public DateOnly? StartsOn { get; set; }

        public DateOnly? EndsOn { get; set; }

        /// <summary>Breaks inside the term, sorted by their first day; stored as JSON.</summary>
        public List<CourseBreak> Breaks { get; set; } = [];

        /// <summary>Storage key of the banner image, or null while the course has none.</summary>
        public string? BannerKey { get; set; }

        /// <summary>The point of the banner kept in every crop, 0–1 from the left.</summary>
        public double BannerFocusX { get; set; } = 0.5;

        /// <summary>The point of the banner kept in every crop, 0–1 from the top.</summary>
        public double BannerFocusY { get; set; } = 0.5;

        public required DateTimeOffset UpdatedAt { get; set; }
    }

    /// <summary>A break inside the term, for example the winter holidays.</summary>
    public sealed class CourseBreak
    {
        public const int LabelMaxLength = 60;

        public required DateOnly StartsOn { get; set; }

        public required DateOnly EndsOn { get; set; }

        public string Label { get; set; } = string.Empty;
    }
}
