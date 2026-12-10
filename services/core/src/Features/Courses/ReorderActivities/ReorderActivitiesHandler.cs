using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Courses.ReorderActivities
{
    /// <summary>Saves the new order of all the activities of a section.</summary>
    public sealed class ReorderActivitiesHandler
    {
        private readonly CourseAccess _courseAccess;
        private readonly ICourseRepository _courseRepository;
        private readonly CourseLoader _courseLoader;

        public ReorderActivitiesHandler(
            CourseAccess courseAccess,
            ICourseRepository courseRepository,
            CourseLoader courseLoader)
        {
            _courseAccess = courseAccess;
            _courseRepository = courseRepository;
            _courseLoader = courseLoader;
        }

        public async Task<Result<IReadOnlyList<CourseActivityResponse>>> HandleAsync(
            Guid groupId,
            Guid teacherId,
            Guid sectionId,
            ReorderActivitiesRequest request,
            CancellationToken cancellationToken = default)
        {
            var access = await _courseAccess.ForChangingAsync(groupId, teacherId, cancellationToken);

            if (access.IsFailure)
            {
                return Result<IReadOnlyList<CourseActivityResponse>>.Failure(access.Error);
            }

            if (await _courseRepository.GetSectionAsync(groupId, sectionId, cancellationToken) is null)
            {
                return Result<IReadOnlyList<CourseActivityResponse>>.Failure(CourseErrors.SectionNotFound());
            }

            if (!await _courseRepository.TryReorderActivitiesAsync(sectionId, request.ActivityIds!, cancellationToken))
            {
                return Result<IReadOnlyList<CourseActivityResponse>>.Failure(
                    Error.InvalidField("ActivityIds", ReorderActivitiesValidator.SendEveryId));
            }

            var activities = await _courseRepository.GetSectionActivitiesAsync(sectionId, cancellationToken);

            return Result<IReadOnlyList<CourseActivityResponse>>.Success(
                await _courseLoader.MapForOwnerAsync(groupId, activities, cancellationToken));
        }
    }
}
