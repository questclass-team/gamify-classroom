using QuestClass.Core.Common.Game;
using QuestClass.Core.Entities;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Assignments.Shared
{
    /// <summary>
    /// Sends the points of a grade to Game as a reward "Zadanie: title", so the student sees them in Kronika and in the
    /// balance. Only what is above the points already sent goes: the first grade sends them all (0 sends nothing), a
    /// raise sends the difference, a lower grade takes nothing back.
    /// </summary>
    /// <remarks>
    /// The reward is saved together with the grade (<see cref="Prepare"/>) before it is sent, and stays saved until Game
    /// confirms it. When an answer gets lost, the next grade first repeats that reward unchanged, so Game cannot count
    /// its points twice.
    /// </remarks>
    public sealed class AssignmentRewards
    {
        public const string ReasonPrefix = "Zadanie";

        private readonly IGameRewards _gameRewards;
        private readonly IAssignmentRepository _assignmentRepository;
        private readonly ILogger<AssignmentRewards> _logger;

        public AssignmentRewards(
            IGameRewards gameRewards,
            IAssignmentRepository assignmentRepository,
            ILogger<AssignmentRewards> logger)
        {
            _gameRewards = gameRewards;
            _assignmentRepository = assignmentRepository;
            _logger = logger;
        }

        /// <summary>
        /// Sets the reward for what the grade adds, to be saved with the grade. One that Game has not confirmed yet stays
        /// as it is: it goes first.
        /// </summary>
        public static void Prepare(CourseActivity assignment, AssignmentSubmission submission, Guid teacherId)
        {
            var added = (submission.Points ?? 0) - submission.RewardedPoints;

            if (submission.PendingReward is not null || added <= 0)
            {
                return;
            }

            submission.PendingReward = new PendingReward
            {
                Points = added,
                Reason = GameReward.ReasonFor(ReasonPrefix, assignment.Title),
                AwardedBy = teacherId.ToString()
            };
        }

        /// <summary>
        /// Sends the saved reward and records it in <see cref="AssignmentSubmission.RewardedPoints"/>. When Game does not
        /// confirm it, the grade stays saved and the reward goes with the next save of a grade.
        /// </summary>
        public async Task SendAsync(
            Guid groupId,
            CourseActivity assignment,
            AssignmentSubmission submission,
            Guid teacherId,
            CancellationToken cancellationToken = default)
        {
            // Runs at most twice: a reward left from an earlier grade, then what this grade adds to it.
            while (submission.PendingReward is { } pending)
            {
                // Names the total after this reward. The total only grows, so every reward has its own key.
                var total = submission.RewardedPoints + pending.Points;
                var reward = new GameReward(
                    groupId,
                    submission.StudentId,
                    pending.Points,
                    pending.Reason,
                    $"assignment:{assignment.Id}:{submission.StudentId}:{total}",
                    pending.AwardedBy);

                if (!await _gameRewards.TrySendAsync(reward, cancellationToken))
                {
                    return;
                }

                submission.RewardedPoints = total;
                submission.PendingReward = null;
                Prepare(assignment, submission, teacherId);

                if (!await _assignmentRepository.TrySaveChangesAsync(cancellationToken))
                {
                    // A grade saved meanwhile found the same reward and repeats it itself; Game counts it once.
                    _logger.LogWarning(
                        "Rewarded points not recorded after a concurrent change. SourceKey: {SourceKey}",
                        reward.SourceKey);
                    return;
                }
            }
        }
    }
}
