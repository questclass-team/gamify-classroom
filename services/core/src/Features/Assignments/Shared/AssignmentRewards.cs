using QuestClass.Core.Common.Game;
using QuestClass.Core.Entities;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Assignments.Shared
{
    /// <summary>
    /// Sends the points of a grade to Game as a reward "Zadanie: title", so the student sees them in Kronika and in the
    /// balance. Only what is above the points already sent goes: the first grade sends them all (0 sends nothing), a
    /// raise sends the difference, a lower grade takes nothing back (Game has no deductions).
    /// </summary>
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
        /// Sends what the saved grade adds and records it in <see cref="AssignmentSubmission.RewardedPoints"/>. When Game
        /// cannot take it, the grade stays saved and the points go with the next save of a grade.
        /// </summary>
        public async Task SendAsync(
            Guid groupId,
            CourseActivity assignment,
            AssignmentSubmission submission,
            Guid teacherId,
            CancellationToken cancellationToken = default)
        {
            var points = submission.Points ?? 0;
            var delta = points - submission.RewardedPoints;

            if (delta <= 0)
            {
                return;
            }

            // The key names the total after this reward, so sending it again (a retry, a repeated save) is recorded once.
            var reward = new GameReward(
                groupId,
                submission.StudentId,
                delta,
                GameReward.ReasonFor(ReasonPrefix, assignment.Title),
                $"assignment:{assignment.Id}:{submission.StudentId}:{points}",
                teacherId.ToString());

            if (!await _gameRewards.TrySendAsync(reward, cancellationToken))
            {
                return;
            }

            submission.RewardedPoints = points;

            if (!await _assignmentRepository.TrySaveChangesAsync(cancellationToken))
            {
                // Game has the points; the next grade sends the same key again and Game records it once.
                submission.RewardedPoints = points - delta;
                _logger.LogWarning(
                    "Rewarded points not recorded after a concurrent change. SourceKey: {SourceKey}",
                    reward.SourceKey);
            }
        }
    }
}
