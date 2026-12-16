using QuestClass.Core.Entities;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Quizzes.Shared
{
    /// <summary>
    /// Ends attempts: grades them and prepares the student's reward. An attempt the student did not submit in time is
    /// closed here with the answers saved so far, on any read of the quiz and every minute by <see cref="QuizSweep"/>.
    /// </summary>
    public sealed class QuizAttemptCloser
    {
        private readonly IQuizRepository _quizRepository;
        private readonly QuizRewards _quizRewards;
        private readonly TimeProvider _timeProvider;
        private readonly ILogger<QuizAttemptCloser> _logger;

        public QuizAttemptCloser(
            IQuizRepository quizRepository,
            QuizRewards quizRewards,
            TimeProvider timeProvider,
            ILogger<QuizAttemptCloser> logger)
        {
            _quizRepository = quizRepository;
            _quizRewards = quizRewards;
            _timeProvider = timeProvider;
            _logger = logger;
        }

        /// <summary>
        /// Closes the attempts whose deadline and <see cref="QuizRules.SubmitGrace"/> have passed. Their points go to
        /// Game with the next <see cref="QuizSweep"/>, so a read never waits for Game.
        /// </summary>
        /// <param name="activityIds">Only in these quizzes, or null for all.</param>
        /// <param name="studentId">Only this student's, or null for everyone's.</param>
        /// <param name="cancellationToken">Cancels the closing; what is already closed stays closed.</param>
        public async Task CloseOverdueAsync(
            IReadOnlyCollection<Guid>? activityIds,
            Guid? studentId,
            CancellationToken cancellationToken = default)
        {
            if (activityIds is { Count: 0 })
            {
                return;
            }

            var deadlineBefore = _timeProvider.GetUtcNow() - QuizRules.SubmitGrace;
            var overdue = await _quizRepository.FindOverdueAsync(deadlineBefore, activityIds, studentId, cancellationToken);

            foreach (var participant in overdue)
            {
                await _quizRepository.ChangeAsync(
                    participant.ActivityId,
                    activity => CloseAsync(activity, participant.StudentId, deadlineBefore, cancellationToken),
                    cancellationToken);
            }
        }

        /// <summary>
        /// Ends a running attempt with the answers it has, within <see cref="IQuizRepository.ChangeAsync"/>.
        /// </summary>
        /// <param name="activity">The quiz.</param>
        /// <param name="attempts">All the student's attempts, this one included: the score depends on them.</param>
        /// <param name="attempt">The running attempt.</param>
        /// <param name="submittedAt">When it ended.</param>
        /// <param name="timedOut">Its time ran out.</param>
        /// <param name="cancellationToken">Cancels the queries.</param>
        /// <returns>The student's reward row to send, or null when nothing was ever due.</returns>
        public async Task<QuizReward?> FinishAsync(
            CourseActivity activity,
            IReadOnlyList<QuizAttempt> attempts,
            QuizAttempt attempt,
            DateTimeOffset submittedAt,
            bool timedOut,
            CancellationToken cancellationToken = default)
        {
            var questions = await _quizRepository.GetQuestionsAsync(activity.Id, cancellationToken);

            attempt.SubmittedAt = submittedAt;
            attempt.TimedOut = timedOut;
            attempt.Points = QuizScoring.AttemptPoints(questions, attempt.Answers);

            _logger.LogInformation(
                "Quiz attempt graded. ActivityId: {ActivityId}, StudentId: {StudentId}, Number: {Number}, Points: {Points}, TimedOut: {TimedOut}",
                activity.Id,
                attempt.StudentId,
                attempt.Number,
                attempt.Points,
                timedOut);

            return await _quizRewards.PrepareAsync(activity, attempt.StudentId, attempts, cancellationToken);
        }

        private async Task<bool> CloseAsync(
            CourseActivity? activity,
            Guid studentId,
            DateTimeOffset deadlineBefore,
            CancellationToken cancellationToken)
        {
            if (activity is null)
            {
                return false;
            }

            var attempts = await _quizRepository.GetAttemptsOfStudentAsync(studentId, [activity.Id], cancellationToken);
            var overdue = attempts.SingleOrDefault(attempt => attempt.IsRunning && attempt.Deadline < deadlineBefore);

            // Submitted or closed by another request a moment earlier.
            if (overdue is null)
            {
                return false;
            }

            await FinishAsync(activity, attempts, overdue, overdue.Deadline!.Value, timedOut: true, cancellationToken);
            return true;
        }
    }
}
