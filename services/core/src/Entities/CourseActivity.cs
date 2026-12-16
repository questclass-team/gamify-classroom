namespace QuestClass.Core.Entities
{
    /// <summary>
    /// An item of a course section. The kind decides which of the kind fields are used; the others stay null.
    /// </summary>
    public sealed class CourseActivity
    {
        public const int TitleMaxLength = 160;
        public const int SummaryMaxLength = 1000;
        public const int BodyMaxLength = 20_000;
        public const int UrlMaxLength = 2000;
        public const int PlaceMaxLength = 200;
        public const int FileNameMaxLength = 255;
        public const long FileMaxBytes = 20 * 1024 * 1024;
        public const int AssignmentMaxPoints = 1000;

        public Guid Id { get; init; } = Guid.CreateVersion7();

        public required Guid SectionId { get; set; }

        /// <summary>One of <see cref="ActivityKinds"/>; never changes after creation.</summary>
        public required string Kind { get; init; }

        public required string Title { get; set; }

        public string Summary { get; set; } = string.Empty;

        /// <summary>Hidden activities are shown only to the teacher.</summary>
        public bool Hidden { get; set; }

        /// <summary>Order in the section, from 0; equal positions fall back to the creation order.</summary>
        public int Position { get; set; }

        /// <summary>page: plain text; assignment: the instructions, plain text.</summary>
        public string? Body { get; set; }

        /// <summary>link: the target (required); meeting: an optional online room.</summary>
        public string? Url { get; set; }

        /// <summary>meeting: required start.</summary>
        public DateTimeOffset? StartsAt { get; set; }

        /// <summary>meeting: optional end, not before the start.</summary>
        public DateTimeOffset? EndsAt { get; set; }

        /// <summary>meeting: where it takes place.</summary>
        public string? Place { get; set; }

        /// <summary>file: the storage key of the uploaded file (set exactly for file activities).</summary>
        public string? FileKey { get; set; }

        /// <summary>file: the name the teacher uploaded it with, shown and used for downloads.</summary>
        public string? FileName { get; set; }

        /// <summary>file: size in bytes.</summary>
        public long? FileSize { get; set; }

        /// <summary>file: the type it is served as, decided by the server from its extension and content.</summary>
        public string? FileContentType { get; set; }

        /// <summary>assignment: the deadline (required); quiz: the closing time, null = it stays open.</summary>
        public DateTimeOffset? DueAt { get; set; }

        /// <summary>assignment: the most points, a whole number from 1 to <see cref="AssignmentMaxPoints"/>.</summary>
        public int? MaxPoints { get; set; }

        /// <summary>assignment: work is still taken after <see cref="DueAt"/>, marked late.</summary>
        public bool? LateAllowed { get; set; }

        /// <summary>quiz: its rules (set exactly for quizzes, always read with the activity).</summary>
        public Quiz? Quiz { get; set; }

        public required DateTimeOffset CreatedAt { get; init; }

        public required DateTimeOffset UpdatedAt { get; set; }
    }

    /// <summary>The kinds of course activities, as written in the API and the database.</summary>
    public static class ActivityKinds
    {
        public const string Page = "page";
        public const string Link = "link";
        public const string File = "file";
        public const string Meeting = "meeting";
        public const string Assignment = "assignment";
        public const string Quiz = "quiz";

        public static IReadOnlyList<string> All { get; } = [Page, Link, File, Meeting, Assignment, Quiz];
    }
}
