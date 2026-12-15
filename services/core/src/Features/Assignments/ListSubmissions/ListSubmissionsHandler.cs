using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Assignments.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Assignments.ListSubmissions
{
    /// <summary>The teacher's list of the group's work on an assignment.</summary>
    public sealed class ListSubmissionsHandler
    {
        private readonly AssignmentAccess _assignmentAccess;
        private readonly IAssignmentRepository _assignmentRepository;
        private readonly IGroupRepository _groupRepository;

        public ListSubmissionsHandler(
            AssignmentAccess assignmentAccess,
            IAssignmentRepository assignmentRepository,
            IGroupRepository groupRepository)
        {
            _assignmentAccess = assignmentAccess;
            _assignmentRepository = assignmentRepository;
            _groupRepository = groupRepository;
        }

        public async Task<Result<IReadOnlyList<SubmissionRowResponse>>> HandleAsync(
            Guid groupId,
            Guid teacherId,
            Guid activityId,
            CancellationToken cancellationToken = default)
        {
            var target = await _assignmentAccess.ForOwnerAsync(groupId, teacherId, activityId, cancellationToken);

            if (target.IsFailure)
            {
                return Result<IReadOnlyList<SubmissionRowResponse>>.Failure(target.Error);
            }

            // Work of students who have left the group stays stored but is not listed.
            var students = await _groupRepository.GetStudentsAsync(groupId, cancellationToken);
            var submissions = await _assignmentRepository.GetByActivityAsync(activityId, cancellationToken);
            var graderNames = await _assignmentRepository.GetDisplayNamesAsync(
                AssignmentMappings.GraderIds(submissions.Values),
                cancellationToken);
            var dueAt = target.Value.Activity.DueAt;

            return Result<IReadOnlyList<SubmissionRowResponse>>.Success(
                students
                    .Select(item => submissions
                        .GetValueOrDefault(item.Student.Id)
                        .ToRowResponse(item.Student, dueAt, graderNames))
                    .ToList());
        }
    }
}
