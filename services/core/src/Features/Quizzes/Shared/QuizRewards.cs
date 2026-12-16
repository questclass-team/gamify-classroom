using QuestClass.Core.Common.Game;
using QuestClass.Core.Entities;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Quizzes.Shared
{
    /// <summary>
    /// Sends a student's quiz score to Game as a reward "Test: title", so they see it in Kronika and in the balance:
    /// the whole points above those already sent whenever an attempt is graded. Nothing is taken back.
    /// </summary>
    /// <remarks>
    /// The reward is saved together with the grade before it is sent, and stays saved until Game confirms it. When Game
    /// does not answer, <see cref="QuizSweep"/> repeats the same reward, so Game cannot count its points twice.
    /// </remarks>
    public sealed class QuizRewards
    {
        public const string ReasonPrefix = "Test";

        private readonly IGameRewards _gameRewards;
        private readonly IQuizRepository _quizRepository;

        public QuizRewards(IGameRewards gameRewards, IQuizRepository quizRepository)
        {
            _gameRewards = gameRewards;
            _quizRepository = quizRepository;
        }

        /// <summary>
        /// Saves the reward for what the student's score has gained, within <see cref="IQuizRepository.ChangeAsync"/>.
        /// One that Game has not confirmed yet stays as it is: it goes first.
        /// </summary>
        /// <returns>The student's reward row, or null when nothing was ever due.</returns>
        public async Task<QuizReward?> PrepareAsync(
            CourseActivity activity,
            Guid studentId,
            IReadOnlyList<QuizAttempt> attempts,
            CancellationToken cancellationToken = default)
        {
            var points = QuizScoring.WholePoints(QuizScoring.Score(activity.Quiz!.Grading, attempts));
            var reward = await _quizRepository.GetRewardAsync(activity.Id, studentId, cancellationToken);
            var added = points - (reward?.RewardedPoints ?? 0);

            if (added <= 0 || reward?.PendingReward is not null)
            {
                return reward;
            }

            if (reward is null)
            {
                reward = new QuizReward { ActivityId = activity.Id, StudentId = studentId };
                _quizRepository.AddReward(reward);
            }

            reward.PendingReward = new PendingReward
            {
                Points = added,
                Reason = GameReward.ReasonFor(ReasonPrefix, activity.Title),
                AwardedBy = GameReward.AwardedByCore
            };

            return reward;
        }

        /// <summary>
        /// Sends the saved reward and records what Game has confirmed; false when Game did not confirm it, and it stays
        /// saved. Call it after the grade is saved, never while holding the quiz's lock.
        /// </summary>
        public async Task<bool> SendAsync(Guid groupId, QuizReward? reward, CancellationToken cancellationToken = default)
        {
            // Runs at most twice: a reward left from an earlier attempt, then what the score has gained since.
            while (reward?.PendingReward is { } pending)
            {
                // Names the total after this reward. The total only grows, so every reward has its own key.
                var total = reward.RewardedPoints + pending.Points;
                var sent = await _gameRewards.TrySendAsync(
                    new GameReward(
                        groupId,
                        reward.StudentId,
                        pending.Points,
                        pending.Reason,
                        $"quiz:{reward.ActivityId}:{reward.StudentId}:{total}",
                        pending.AwardedBy),
                    cancellationToken);

                if (!sent)
                {
                    return false;
                }

                var (activityId, studentId) = (reward.ActivityId, reward.StudentId);
                reward = await _quizRepository.ChangeAsync(
                    activityId,
                    activity => ConfirmAsync(activity, studentId, total, cancellationToken),
                    cancellationToken);
            }

            return true;
        }

        /// <summary>Moves the confirmed reward to the sent points and prepares what the score has gained meanwhile.</summary>
        private async Task<QuizReward?> ConfirmAsync(
            CourseActivity? activity,
            Guid studentId,
            int total,
            CancellationToken cancellationToken)
        {
            // The quiz was deleted meanwhile; the points stay in Game.
            if (activity is null)
            {
                return null;
            }

            var reward = await _quizRepository.GetRewardAsync(activity.Id, studentId, cancellationToken);

            // Another request sent the same reward and confirmed it first; Game counted it once.
            if (reward?.PendingReward is not { } pending || reward.RewardedPoints + pending.Points != total)
            {
                return null;
            }

            reward.RewardedPoints = total;
            reward.PendingReward = null;

            var attempts = await _quizRepository.GetAttemptsOfStudentAsync(studentId, [activity.Id], cancellationToken);
            return await PrepareAsync(activity, studentId, attempts, cancellationToken);
        }
    }
}
