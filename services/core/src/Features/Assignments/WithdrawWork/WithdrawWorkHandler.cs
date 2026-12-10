using QuestClass.Core.Common.Results;
using QuestClass.Core.Common.Storage;
using QuestClass.Core.Features.Assignments.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Assignments.WithdrawWork
{
    /// <summary>Withdraws a student's hand-in and deletes its files.</summary>
    public sealed class WithdrawWorkHandler
    {
        private readonly AssignmentAccess _assignmentAccess;
        private readonly IAssignmentRepository _assignmentRepository;
        private readonly IMediaStorage _mediaStorage;
        private readonly TimeProvider _timeProvider;
        private readonly ILogger<WithdrawWorkHandler> _logger;

        public WithdrawWorkHandler(
            AssignmentAccess assignmentAccess,
            IAssignmentRepository assignmentRepository,
            IMediaStorage mediaStorage,
            TimeProvider timeProvider,
            ILogger<WithdrawWorkHandler> logger)
        {
            _assignmentAccess = assignmentAccess;
            _assignmentRepository = assignmentRepository;
            _mediaStorage = mediaStorage;
            _timeProvider = timeProvider;
            _logger = logger;
        }

        public async Task<Result> HandleAsync(
            Guid groupId,
            Guid studentId,
            Guid activityId,
            CancellationToken cancellationToken = default)
        {
            var target = await _assignmentAccess.ForHandingInAsync(groupId, studentId, activityId, cancellationToken);

            if (target.IsFailure)
            {
                return Result.Failure(target.Error);
            }

            var submission = await _assignmentRepository.GetAsync(activityId, studentId, cancellationToken);

            if (submission?.SubmittedAt is null)
            {
                return Result.Failure(AssignmentErrors.SubmissionNotFound());
            }

            if (SubmissionRules.CannotChange(target.Value.Activity, submission, _timeProvider.GetUtcNow()) is { } closed)
            {
                return Result.Failure(closed);
            }

            var keys = submission.Files.Select(file => file.Key).ToList();
            _assignmentRepository.Remove(submission);

            if (!await _assignmentRepository.TrySaveChangesAsync(cancellationToken))
            {
                return Result.Failure(AssignmentErrors.ChangedMeanwhile());
            }

            foreach (var key in keys)
            {
                _mediaStorage.Delete(key);
            }

            _logger.LogInformation(
                "Assignment work withdrawn. ActivityId: {ActivityId}, StudentId: {StudentId}",
                activityId,
                studentId);

            return Result.Success();
        }
    }
}
