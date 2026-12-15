using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Courses.UpdateCourse
{
    /// <summary>Saves the description, code, term and breaks of the teacher's course (SCRUM-42).</summary>
    public sealed class UpdateCourseHandler
    {
        private readonly CourseAccess _courseAccess;
        private readonly CourseLoader _courseLoader;
        private readonly ICourseRepository _courseRepository;
        private readonly TimeProvider _timeProvider;

        public UpdateCourseHandler(
            CourseAccess courseAccess,
            CourseLoader courseLoader,
            ICourseRepository courseRepository,
            TimeProvider timeProvider)
        {
            _courseAccess = courseAccess;
            _courseLoader = courseLoader;
            _courseRepository = courseRepository;
            _timeProvider = timeProvider;
        }

        /// <remarks><see cref="UpdateCourseValidator"/> has already checked the request.</remarks>
        public async Task<Result<CourseResponse>> HandleAsync(
            Guid groupId,
            Guid teacherId,
            UpdateCourseRequest request,
            CancellationToken cancellationToken = default)
        {
            var access = await _courseAccess.ForChangingAsync(groupId, teacherId, cancellationToken);

            if (access.IsFailure)
            {
                return Result<CourseResponse>.Failure(access.Error);
            }

            var details = await _courseRepository.GetDetailsAsync(groupId, cancellationToken)
                ?? new Course { GroupId = groupId, UpdatedAt = _timeProvider.GetUtcNow() };

            details.About = request.About!.Trim();
            details.Code = request.Code!.Trim();
            details.StartsOn = request.StartsOn;
            details.EndsOn = request.EndsOn;
            details.Breaks = request.Breaks!
                .Select(item => new CourseBreak
                {
                    StartsOn = item.StartsOn!.Value,
                    EndsOn = item.EndsOn!.Value,
                    Label = (item.Label ?? string.Empty).Trim()
                })
                .OrderBy(item => item.StartsOn)
                .ToList();
            details.UpdatedAt = _timeProvider.GetUtcNow();

            await _courseRepository.SaveDetailsAsync(details, cancellationToken);

            return Result<CourseResponse>.Success(
                await _courseLoader.LoadAsync(new CourseReader(access.Value, teacherId, IsOwner: true), cancellationToken));
        }
    }
}
