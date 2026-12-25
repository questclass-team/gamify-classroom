using QuestClass.Core.Entities;

namespace QuestClass.Core.Repositories
{
    /// <summary>
    /// The work handed in for assignments and its grades. Callers check first that the caller may reach the assignment
    /// (see AssignmentAccess); these methods only scope ids.
    /// </summary>
    public interface IAssignmentRepository
    {
        /// <summary>A student's work on an assignment with its files (tracked for changes), or null.</summary>
        Task<AssignmentSubmission?> GetAsync(Guid activityId, Guid studentId, CancellationToken cancellationToken = default);

        /// <summary>All work on an assignment, by student id.</summary>
        Task<IReadOnlyDictionary<Guid, AssignmentSubmission>> GetByActivityAsync(
            Guid activityId,
            CancellationToken cancellationToken = default);

        /// <summary>A student's work on the given assignments, by assignment id.</summary>
        Task<IReadOnlyDictionary<Guid, AssignmentSubmission>> GetByStudentAsync(
            Guid studentId,
            IReadOnlyCollection<Guid> activityIds,
            CancellationToken cancellationToken = default);

        /// <summary>
        /// The state and grade of all work on the given assignments, for the gradebook: without the answers' text and
        /// files, which may be long.
        /// </summary>
        /// <param name="activityIds">The assignments.</param>
        /// <param name="studentId">Only this student's work, or null for everyone's.</param>
        /// <param name="cancellationToken">Cancels the query.</param>
        Task<IReadOnlyList<GradedWork>> GetGradedWorkAsync(
            IReadOnlyCollection<Guid> activityIds,
            Guid? studentId,
            CancellationToken cancellationToken = default);

        /// <summary>How many students the group has and, per assignment, how many of them handed in and were graded.</summary>
        Task<SubmissionTallies> GetTalliesAsync(
            Guid groupId,
            IReadOnlyCollection<Guid> activityIds,
            CancellationToken cancellationToken = default);

        /// <summary>The highest grade given on the assignment, 0 when none.</summary>
        Task<int> GetHighestPointsAsync(Guid activityId, CancellationToken cancellationToken = default);

        /// <summary>The storage keys of every file handed in for the given assignments.</summary>
        Task<IReadOnlyList<string>> GetFileKeysAsync(
            IReadOnlyCollection<Guid> activityIds,
            CancellationToken cancellationToken = default);

        /// <summary>"First Last" of the given users, also of deleted accounts, by id.</summary>
        Task<IReadOnlyDictionary<Guid, string>> GetDisplayNamesAsync(
            IReadOnlyCollection<Guid> userIds,
            CancellationToken cancellationToken = default);

        /// <summary>Starts tracking new work; <see cref="TrySaveChangesAsync"/> inserts it.</summary>
        void Add(AssignmentSubmission submission);

        /// <summary>Deletes the work with its files when changes are saved.</summary>
        void Remove(AssignmentSubmission submission);

        /// <summary>
        /// Saves the changes; false (nothing saved) when the work changed or was handed in by another request since it
        /// was read.
        /// </summary>
        Task<bool> TrySaveChangesAsync(CancellationToken cancellationToken = default);
    }

    /// <summary>A student's work on an assignment without its content; see <see cref="AssignmentSubmission"/>.</summary>
    public sealed record GradedWork(
        Guid ActivityId,
        Guid StudentId,
        DateTimeOffset? SubmittedAt,
        int? Points,
        string? Feedback,
        DateTimeOffset? GradedAt,
        Guid? GradedById);

    /// <param name="Students">The group's students now.</param>
    /// <param name="ByActivity">Per assignment id, counted over the current students; missing means none.</param>
    public sealed record SubmissionTallies(int Students, IReadOnlyDictionary<Guid, SubmissionTally> ByActivity);

    /// <param name="Submitted">Students who handed something in, graded or not.</param>
    /// <param name="Graded">Students with a grade.</param>
    public sealed record SubmissionTally(int Submitted, int Graded);
}
