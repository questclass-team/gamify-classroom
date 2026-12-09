using QuestClass.Core.Common.Results;
using QuestClass.Core.Common.Storage;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Courses.DownloadActivityFile
{
    /// <summary>The stored file and how to send it.</summary>
    public sealed record ActivityFileContent(Stream Content, string ContentType, string FileName);

    /// <summary>
    /// Opens the material of a file activity for its teacher or a student in the group; a hidden activity is not
    /// found for a student, like in the course.
    /// </summary>
    public sealed class DownloadActivityFileHandler
    {
        private readonly CourseAccess _courseAccess;
        private readonly ICourseRepository _courseRepository;
        private readonly IMediaStorage _mediaStorage;
        private readonly ILogger<DownloadActivityFileHandler> _logger;

        public DownloadActivityFileHandler(
            CourseAccess courseAccess,
            ICourseRepository courseRepository,
            IMediaStorage mediaStorage,
            ILogger<DownloadActivityFileHandler> logger)
        {
            _courseAccess = courseAccess;
            _courseRepository = courseRepository;
            _mediaStorage = mediaStorage;
            _logger = logger;
        }

        public async Task<Result<ActivityFileContent>> HandleAsync(
            Guid groupId,
            Guid callerId,
            Role callerRole,
            Guid activityId,
            CancellationToken cancellationToken = default)
        {
            var reader = await _courseAccess.ForReadingAsync(groupId, callerId, callerRole, cancellationToken);

            if (reader.IsFailure)
            {
                return Result<ActivityFileContent>.Failure(reader.Error);
            }

            var activity = await _courseRepository.GetActivityAsync(groupId, activityId, cancellationToken);

            if (activity is null
                || activity.Kind != ActivityKinds.File
                || activity.FileKey is null
                || (activity.Hidden && !reader.Value.IsOwner))
            {
                return Result<ActivityFileContent>.Failure(CourseErrors.ActivityNotFound());
            }

            var content = _mediaStorage.OpenRead(activity.FileKey);

            if (content is null)
            {
                _logger.LogWarning(
                    "Course file missing from storage. ActivityId: {ActivityId}, Key: {Key}",
                    activity.Id,
                    activity.FileKey);

                return Result<ActivityFileContent>.Failure(CourseErrors.ActivityNotFound());
            }

            return Result<ActivityFileContent>.Success(
                new ActivityFileContent(content, activity.FileContentType!, activity.FileName!));
        }
    }
}
