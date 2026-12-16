namespace QuestClass.Core.Entities
{
    /// <summary>
    /// A student's work on an assignment and its grade (SCRUM-44). The key is the pair (assignment, student): a student
    /// has one current hand-in per assignment, and handing in again replaces it. The row exists once the student has
    /// handed something in or the teacher has graded them (also without a hand-in, for example 0 for missing work).
    /// </summary>
    public sealed class AssignmentSubmission
    {
        public const int TextMaxLength = 20_000;
        public const int FilesMax = 5;
        public const int FeedbackMaxLength = 2000;

        public required Guid ActivityId { get; init; }

        public required Guid StudentId { get; init; }

        /// <summary>The last hand-in; null when the teacher graded without one.</summary>
        public DateTimeOffset? SubmittedAt { get; set; }

        /// <summary>The answer typed in, "" when none.</summary>
        public string Text { get; set; } = string.Empty;

        /// <summary>The files of the hand-in, in the order they were added.</summary>
        public List<SubmissionFile> Files { get; init; } = [];

        /// <summary>Whole points from 0 to the assignment's maximum; null until graded.</summary>
        public int? Points { get; set; }

        /// <summary>The teacher's comment, "" when none; null until graded.</summary>
        public string? Feedback { get; set; }

        public DateTimeOffset? GradedAt { get; set; }

        /// <summary>The teacher who saved the grade last.</summary>
        public Guid? GradedById { get; set; }

        /// <summary>
        /// Points already sent to Game for this work. A grade sends only what is above it, so saving the same grade again
        /// sends nothing, and lowering a grade takes nothing back.
        /// </summary>
        public int RewardedPoints { get; set; }

        /// <summary>
        /// The reward saved with the grade until Game confirms it; null when nothing waits. It is repeated unchanged,
        /// because Game may have recorded it already.
        /// </summary>
        public PendingReward? PendingReward { get; set; }

        /// <summary>
        /// PostgreSQL's row version (<c>xmin</c>): a save fails when the row changed since it was read, so a grade and a
        /// hand-in at the same moment cannot overwrite each other.
        /// </summary>
        public uint Version { get; private set; }

        public bool IsGraded => Points is not null;
    }

    /// <summary>A reward for Game that it has not confirmed yet.</summary>
    public sealed class PendingReward
    {
        public const int AwardedByMaxLength = 36;

        /// <summary>The points above those Game has already confirmed, more than 0.</summary>
        public required int Points { get; init; }

        /// <summary>The reason as first sent: the assignment or quiz may be renamed meanwhile.</summary>
        public required string Reason { get; init; }

        /// <summary>The id of the teacher who gave the grade, or "core" for a quiz, which the server grades.</summary>
        public required string AwardedBy { get; init; }
    }

    /// <summary>A file of a hand-in, stored under a key the storage made up.</summary>
    public sealed class SubmissionFile
    {
        public Guid Id { get; init; } = Guid.CreateVersion7();

        public required Guid ActivityId { get; init; }

        public required Guid StudentId { get; init; }

        public required string Key { get; init; }

        /// <summary>The name the student uploaded it with.</summary>
        public required string Name { get; init; }

        /// <summary>Bytes.</summary>
        public required long Size { get; init; }

        /// <summary>The type it is served as, decided by the server.</summary>
        public required string ContentType { get; init; }

        public required DateTimeOffset AddedAt { get; init; }
    }

    /// <summary>Where a student's work stands, as written in the API.</summary>
    public static class SubmissionStatuses
    {
        public const string None = "none";
        public const string Submitted = "submitted";
        public const string Late = "late";
        public const string Graded = "graded";

        /// <summary>
        /// A grade wins (also without a hand-in); otherwise the hand-in against the deadline, computed on every read so
        /// a moved deadline moves it too.
        /// </summary>
        public static string Of(AssignmentSubmission? submission, DateTimeOffset? dueAt)
        {
            if (submission is null)
            {
                return None;
            }

            if (submission.IsGraded)
            {
                return Graded;
            }

            if (submission.SubmittedAt is null)
            {
                return None;
            }

            return IsLate(submission.SubmittedAt, dueAt) ? Late : Submitted;
        }

        /// <summary>Handed in after the deadline.</summary>
        public static bool IsLate(DateTimeOffset? submittedAt, DateTimeOffset? dueAt)
        {
            return submittedAt is not null && dueAt is not null && submittedAt > dueAt;
        }
    }
}
