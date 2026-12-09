using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Courses.DeleteActivity
{
    /// <summary>Deletes an activity of the teacher's course.</summary>
    public sealed class DeleteActivityHandler
    {
        private readonly CourseAccess _courseAccess;
        private readonly ICourseRepository _courseRepository;
        private readonly ILogger<DeleteActivityHandler> _logger;

        public DeleteActivityHandler(
            CourseAccess courseAccess,
            ICourseRepository courseRepository,
            ILogger<DeleteActivityHandler> logger)
        {
            _courseAccess = courseAccess;
            _courseRepository = courseRepository;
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

            _logger.LogInformation("Course activity deleted. GroupId: {GroupId}, ActivityId: {ActivityId}", groupId, activityId);

            return Result.Success();
        }
    }
}
