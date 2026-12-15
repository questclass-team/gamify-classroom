using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Assignments.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Assignments.DownloadSubmissionFile
{
    /// <summary>Opens a file of a student's hand-in for the group's teacher.</summary>
    public sealed class DownloadSubmissionFileHandler
    {
        private readonly AssignmentAccess _assignmentAccess;
        private readonly IAssignmentRepository _assignmentRepository;
        private readonly IGroupRepository _groupRepository;
        private readonly SubmissionFiles _submissionFiles;

        public DownloadSubmissionFileHandler(
            AssignmentAccess assignmentAccess,
            IAssignmentRepository assignmentRepository,
            IGroupRepository groupRepository,
            SubmissionFiles submissionFiles)
        {
            _assignmentAccess = assignmentAccess;
            _assignmentRepository = assignmentRepository;
            _groupRepository = groupRepository;
            _submissionFiles = submissionFiles;
        }

        public async Task<Result<SubmissionFileContent>> HandleAsync(
            Guid groupId,
            Guid teacherId,
            Guid activityId,
            Guid studentId,
            Guid fileId,
            CancellationToken cancellationToken = default)
        {
            var target = await _assignmentAccess.ForOwnerAsync(groupId, teacherId, activityId, cancellationToken);

            if (target.IsFailure)
            {
                return Result<SubmissionFileContent>.Failure(target.Error);
            }

            if (await _groupRepository.GetForMemberAsync(groupId, studentId, cancellationToken) is null)
            {
                return Result<SubmissionFileContent>.Failure(AssignmentErrors.StudentNotFound());
            }

            var submission = await _assignmentRepository.GetAsync(activityId, studentId, cancellationToken);

            return _submissionFiles.Open(submission, fileId);
        }
    }
}
