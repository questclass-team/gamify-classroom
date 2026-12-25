using QuestClass.Core.Entities;

namespace QuestClass.Core.Repositories
{
    /// <summary>
    /// The questions, attempts and rewards of quizzes. Callers check first that the caller may reach the quiz (see
    /// QuizAccess); these methods only scope ids.
    /// </summary>
    public interface IQuizRepository
    {
        /// <summary>
        /// Changes a quiz, its attempts or its rewards in one transaction that holds the quiz's lock, so changes of one
        /// quiz run one after another: nobody starts an attempt while its questions change, and an answer saved late
        /// cannot overwrite a submitted attempt. What <paramref name="change"/> loads through this repository is
        /// tracked and saved once it returns. Do not call other services in it: the lock waits for them.
        /// </summary>
        /// <param name="activityId">The quiz.</param>
        /// <param name="change">Gets the activity as it is now, or null when the quiz is gone. May run again after a
        /// lost connection.</param>
        /// <param name="cancellationToken">Cancels the change.</param>
        Task<TResult> ChangeAsync<TResult>(
            Guid activityId,
            Func<CourseActivity?, Task<TResult>> change,
            CancellationToken cancellationToken = default);

        /// <summary>The questions with the answer key, in order.</summary>
        Task<IReadOnlyList<QuizQuestion>> GetQuestionsAsync(Guid activityId, CancellationToken cancellationToken = default);

        /// <summary>Deletes the quiz's questions and adds these (within <see cref="ChangeAsync"/>).</summary>
        Task ReplaceQuestionsAsync(
            Guid activityId,
            IReadOnlyCollection<QuizQuestion> questions,
            CancellationToken cancellationToken = default);

        /// <summary>The number of attempts at the quiz, running ones too.</summary>
        Task<int> CountAttemptsAsync(Guid activityId, CancellationToken cancellationToken = default);

        /// <summary>The attempt, or null when it is not one of this quiz.</summary>
        Task<QuizAttempt?> GetAttemptAsync(Guid activityId, Guid attemptId, CancellationToken cancellationToken = default);

        /// <summary>The attempts at the quiz, each student's by number.</summary>
        Task<IReadOnlyList<QuizAttempt>> GetAttemptsAsync(Guid activityId, CancellationToken cancellationToken = default);

        /// <summary>
        /// The submitted attempts at the given quizzes, for the gradebook: not tracked and without their answers.
        /// </summary>
        /// <param name="activityIds">The quizzes.</param>
        /// <param name="studentId">Only this student's attempts, or null for everyone's.</param>
        /// <param name="cancellationToken">Cancels the query.</param>
        Task<IReadOnlyList<QuizAttempt>> GetSubmittedAttemptsAsync(
            IReadOnlyCollection<Guid> activityIds,
            Guid? studentId,
            CancellationToken cancellationToken = default);

        /// <summary>A student's attempts at the given quizzes, by number.</summary>
        Task<IReadOnlyList<QuizAttempt>> GetAttemptsOfStudentAsync(
            Guid studentId,
            IReadOnlyCollection<Guid> activityIds,
            CancellationToken cancellationToken = default);

        /// <summary>Per quiz, how many of the group's current students have submitted an attempt; missing means none.</summary>
        Task<IReadOnlyDictionary<Guid, int>> CountStudentsWhoSubmittedAsync(
            Guid groupId,
            IReadOnlyCollection<Guid> activityIds,
            CancellationToken cancellationToken = default);

        /// <summary>Running attempts whose deadline was before <paramref name="deadlineBefore"/>.</summary>
        /// <param name="deadlineBefore">The latest deadline, exclusive.</param>
        /// <param name="activityIds">Only these quizzes, or null for all.</param>
        /// <param name="studentId">Only this student's, or null for everyone's.</param>
        /// <param name="cancellationToken">Cancels the query.</param>
        Task<IReadOnlyList<QuizParticipant>> FindOverdueAsync(
            DateTimeOffset deadlineBefore,
            IReadOnlyCollection<Guid>? activityIds,
            Guid? studentId,
            CancellationToken cancellationToken = default);

        /// <summary>
        /// Adds an attempt after writing what changed so far (within <see cref="ChangeAsync"/>): the database allows one
        /// running attempt per student, so the one that has just ended goes first.
        /// </summary>
        Task AddAttemptAsync(QuizAttempt attempt, CancellationToken cancellationToken = default);

        /// <summary>What Game has for the student's score, or null while nothing was due (within <see cref="ChangeAsync"/>).</summary>
        Task<QuizReward?> GetRewardAsync(Guid activityId, Guid studentId, CancellationToken cancellationToken = default);

        /// <summary>Starts tracking a new reward row (within <see cref="ChangeAsync"/>).</summary>
        void AddReward(QuizReward reward);

        /// <summary>
        /// Rewards Game has not confirmed yet, at most <paramref name="limit"/>, in random order so that one Game keeps
        /// refusing cannot hold back the others.
        /// </summary>
        Task<IReadOnlyList<WaitingQuizReward>> FindWaitingRewardsAsync(int limit, CancellationToken cancellationToken = default);
    }

    /// <summary>A student in a quiz.</summary>
    public sealed record QuizParticipant(Guid ActivityId, Guid StudentId);

    /// <param name="GroupId">The group whose currency the points are in.</param>
    /// <param name="Reward">The reward row, with a <see cref="QuizReward.PendingReward"/>.</param>
    public sealed record WaitingQuizReward(Guid GroupId, QuizReward Reward);
}
