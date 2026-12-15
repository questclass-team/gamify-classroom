using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Assignments.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Assignments.DownloadMyFile
{
    /// <summary>Opens a file of a student's own hand-in.</summary>
    public sealed class DownloadMyFileHandler
    {
        private readonly AssignmentAccess _assignmentAccess;
        private readonly IAssignmentRepository _assignmentRepository;
        private readonly SubmissionFiles _submissionFiles;

        public DownloadMyFileHandler(
            AssignmentAccess assignmentAccess,
            IAssignmentRepository assignmentRepository,
            SubmissionFiles submissionFiles)
        {
            _assignmentAccess = assignmentAccess;
            _assignmentRepository = assignmentRepository;
            _submissionFiles = submissionFiles;
        }

        public async Task<Result<SubmissionFileContent>> HandleAsync(
            Guid groupId,
            Guid studentId,
            Guid activityId,
            Guid fileId,
            CancellationToken cancellationToken = default)
        {
            var target = await _assignmentAccess.ForMemberAsync(groupId, studentId, activityId, cancellationToken);

            if (target.IsFailure)
            {
                return Result<SubmissionFileContent>.Failure(target.Error);
            }

            var submission = await _assignmentRepository.GetAsync(activityId, studentId, cancellationToken);

            return _submissionFiles.Open(submission, fileId);
        }
    }
}
