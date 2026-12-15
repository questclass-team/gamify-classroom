using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Assignments.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Assignments.GetMySubmission
{
    /// <summary>A student's own work on an assignment of their group.</summary>
    public sealed class GetMySubmissionHandler
    {
        private readonly AssignmentAccess _assignmentAccess;
        private readonly IAssignmentRepository _assignmentRepository;

        public GetMySubmissionHandler(AssignmentAccess assignmentAccess, IAssignmentRepository assignmentRepository)
        {
            _assignmentAccess = assignmentAccess;
            _assignmentRepository = assignmentRepository;
        }

        public async Task<Result<SubmissionResponse>> HandleAsync(
            Guid groupId,
            Guid studentId,
            Guid activityId,
            CancellationToken cancellationToken = default)
        {
            var target = await _assignmentAccess.ForMemberAsync(groupId, studentId, activityId, cancellationToken);

            if (target.IsFailure)
            {
                return Result<SubmissionResponse>.Failure(target.Error);
            }

            var submission = await _assignmentRepository.GetAsync(activityId, studentId, cancellationToken);
            var graderNames = await _assignmentRepository.GetDisplayNamesAsync(
                AssignmentMappings.GraderIds([submission]),
                cancellationToken);

            return Result<SubmissionResponse>.Success(
                submission.ToResponse(studentId, target.Value.Activity.DueAt, graderNames));
        }
    }
}
