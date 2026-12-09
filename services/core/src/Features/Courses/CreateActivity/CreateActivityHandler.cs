using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Courses.CreateActivity
{
    /// <summary>Adds a page, link or meeting at the end of a section of the teacher's course.</summary>
    public sealed class CreateActivityHandler
    {
        private readonly CourseAccess _courseAccess;
        private readonly ICourseRepository _courseRepository;
        private readonly TimeProvider _timeProvider;

        public CreateActivityHandler(
            CourseAccess courseAccess,
            ICourseRepository courseRepository,
            TimeProvider timeProvider)
        {
            _courseAccess = courseAccess;
            _courseRepository = courseRepository;
            _timeProvider = timeProvider;
        }

        /// <remarks><see cref="CreateActivityValidator"/> has already checked the fields of the kind.</remarks>
        public async Task<Result<CourseActivityResponse>> HandleAsync(
            Guid groupId,
            Guid teacherId,
            Guid sectionId,
            CreateActivityRequest request,
            CancellationToken cancellationToken = default)
        {
            var access = await _courseAccess.ForChangingAsync(groupId, teacherId, cancellationToken);

            if (access.IsFailure)
            {
                return Result<CourseActivityResponse>.Failure(access.Error);
            }

            if (await _courseRepository.GetSectionAsync(groupId, sectionId, cancellationToken) is null)
            {
                return Result<CourseActivityResponse>.Failure(CourseErrors.SectionNotFound());
            }

            var now = _timeProvider.GetUtcNow();
            var kind = request.Kind!;

            // Only the fields of the kind are stored; the others stay null.
            var activity = new CourseActivity
            {
                SectionId = sectionId,
                Kind = kind,
                Title = CourseText.Clean(request.Title),
                Summary = CourseText.Clean(request.Summary),
                Hidden = request.Hidden ?? false,
                Body = kind == ActivityKinds.Page ? CourseText.Clean(request.Body) : null,
                Url = kind switch
                {
                    ActivityKinds.Link => request.Url!.Trim(),
                    ActivityKinds.Meeting => string.IsNullOrWhiteSpace(request.Url) ? null : request.Url.Trim(),
                    _ => null
                },
                StartsAt = kind == ActivityKinds.Meeting ? request.StartsAt : null,
                EndsAt = kind == ActivityKinds.Meeting ? request.EndsAt : null,
                Place = kind == ActivityKinds.Meeting ? CourseText.Clean(request.Place) : null,
                CreatedAt = now,
                UpdatedAt = now
            };

            await _courseRepository.AddActivityAsync(activity, cancellationToken);

            return Result<CourseActivityResponse>.Success(activity.ToResponse());
        }
    }
}
