using QuestClass.Core.Common.Results;
using QuestClass.Core.Common.Storage;
using QuestClass.Core.Entities;

namespace QuestClass.Core.Features.Assignments.Shared
{
    /// <summary>Opens a file of a hand-in for download.</summary>
    public sealed class SubmissionFiles
    {
        private readonly IMediaStorage _mediaStorage;
        private readonly ILogger<SubmissionFiles> _logger;

        public SubmissionFiles(IMediaStorage mediaStorage, ILogger<SubmissionFiles> logger)
        {
            _mediaStorage = mediaStorage;
            _logger = logger;
        }

        /// <summary>The file <paramref name="fileId"/> of the work, or 404 when the work has no such file.</summary>
        public Result<SubmissionFileContent> Open(AssignmentSubmission? submission, Guid fileId)
        {
            var file = submission?.Files.SingleOrDefault(candidate => candidate.Id == fileId);

            if (file is null)
            {
                return Result<SubmissionFileContent>.Failure(AssignmentErrors.FileNotFound());
            }

            var content = _mediaStorage.OpenRead(file.Key);

            if (content is null)
            {
                _logger.LogWarning("Submission file missing from storage. FileId: {FileId}, Key: {Key}", file.Id, file.Key);

                return Result<SubmissionFileContent>.Failure(AssignmentErrors.FileNotFound());
            }

            return Result<SubmissionFileContent>.Success(new SubmissionFileContent(content, file.ContentType, file.Name));
        }
    }
}
