using QuestClass.Core.Common.Results;
using QuestClass.Core.Common.Storage;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Courses.ReplaceActivityFile
{
    /// <summary>Replaces the material of a file activity; the old file is removed.</summary>
    public sealed class ReplaceActivityFileHandler
    {
        private readonly CourseAccess _courseAccess;
        private readonly ICourseRepository _courseRepository;
        private readonly IMediaStorage _mediaStorage;
        private readonly TimeProvider _timeProvider;

        public ReplaceActivityFileHandler(
            CourseAccess courseAccess,
            ICourseRepository courseRepository,
            IMediaStorage mediaStorage,
            TimeProvider timeProvider)
        {
            _courseAccess = courseAccess;
            _courseRepository = courseRepository;
            _mediaStorage = mediaStorage;
            _timeProvider = timeProvider;
        }

        public async Task<Result<CourseActivityResponse>> HandleAsync(
            Guid groupId,
            Guid teacherId,
            Guid activityId,
            ReplaceActivityFileRequest request,
            CancellationToken cancellationToken = default)
        {
            var access = await _courseAccess.ForChangingAsync(groupId, teacherId, cancellationToken);

            if (access.IsFailure)
            {
                return Result<CourseActivityResponse>.Failure(access.Error);
            }

            var activity = await _courseRepository.GetActivityAsync(groupId, activityId, cancellationToken);

            if (activity is null)
            {
                return Result<CourseActivityResponse>.Failure(CourseErrors.ActivityNotFound());
            }

            if (activity.Kind != ActivityKinds.File)
            {
                return Result<CourseActivityResponse>.Failure(
                    Error.InvalidField(CourseUploads.FileField, "Only a file activity has a file."));
            }

            var upload = await CourseUploads.CheckActivityFileAsync(request.File, cancellationToken);

            if (upload.IsFailure)
            {
                return Result<CourseActivityResponse>.Failure(upload.Error);
            }

            var file = request.File!;
            var previousKey = activity.FileKey;
            string key;

            await using (var content = file.OpenReadStream())
            {
                key = await _mediaStorage.SaveAsync(MediaFolders.Activities, upload.Value.Extension, content, cancellationToken);
            }

            activity.FileKey = key;
            activity.FileName = CourseUploads.FileName(file);
            activity.FileSize = file.Length;
            activity.FileContentType = upload.Value.ContentType;
            activity.UpdatedAt = _timeProvider.GetUtcNow();

            try
            {
                await _courseRepository.SaveChangesAsync(cancellationToken);
            }
            catch
            {
                _mediaStorage.Delete(key);
                throw;
            }

            if (previousKey is not null)
            {
                _mediaStorage.Delete(previousKey);
            }

            return Result<CourseActivityResponse>.Success(activity.ToResponse());
        }
    }
}
