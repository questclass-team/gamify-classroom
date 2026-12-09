using QuestClass.Core.Common.Results;
using QuestClass.Core.Common.Storage;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Courses.DeleteActivity
{
    /// <summary>Deletes an activity of the teacher's course.</summary>
    public sealed class DeleteActivityHandler
    {
        private readonly CourseAccess _courseAccess;
        private readonly ICourseRepository _courseRepository;
        private readonly IMediaStorage _mediaStorage;
        private readonly ILogger<DeleteActivityHandler> _logger;

        public DeleteActivityHandler(
            CourseAccess courseAccess,
            ICourseRepository courseRepository,
            IMediaStorage mediaStorage,
            ILogger<DeleteActivityHandler> logger)
        {
            _courseAccess = courseAccess;
            _courseRepository = courseRepository;
            _mediaStorage = mediaStorage;
            _logger = logger;
        }

        public async Task<Result> HandleAsync(
            Guid groupId,
            Guid teacherId,
            Guid activityId,
            CancellationToken cancellationToken = default)
        {
            var access = await _courseAccess.ForChangingAsync(groupId, teacherId, cancellationToken);

            if (access.IsFailure)
            {
                return Result.Failure(access.Error);
            }

            var activity = await _courseRepository.GetActivityAsync(groupId, activityId, cancellationToken);

            if (activity is null)
            {
                return Result.Failure(CourseErrors.ActivityNotFound());
            }

            await _courseRepository.DeleteActivityAsync(activity, cancellationToken);

            if (activity.FileKey is not null)
            {
                _mediaStorage.Delete(activity.FileKey);
            }

            _logger.LogInformation("Course activity deleted. GroupId: {GroupId}, ActivityId: {ActivityId}", groupId, activityId);

            return Result.Success();
        }
    }
}
