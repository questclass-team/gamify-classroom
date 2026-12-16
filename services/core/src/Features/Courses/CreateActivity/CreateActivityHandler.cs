using QuestClass.Core.Common.Persistence;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Courses.CreateActivity
{
    /// <summary>Adds a page, link, meeting, assignment or quiz at the end of a section of the teacher's course.</summary>
    public sealed class CreateActivityHandler
    {
        private readonly CourseAccess _courseAccess;
        private readonly ICourseRepository _courseRepository;
        private readonly CourseLoader _courseLoader;
        private readonly TimeProvider _timeProvider;

        public CreateActivityHandler(
            CourseAccess courseAccess,
            ICourseRepository courseRepository,
            CourseLoader courseLoader,
            TimeProvider timeProvider)
        {
            _courseAccess = courseAccess;
            _courseRepository = courseRepository;
            _courseLoader = courseLoader;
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
                Body = kind is ActivityKinds.Page or ActivityKinds.Assignment ? CourseText.Clean(request.Body) : null,
                Url = kind switch
                {
                    ActivityKinds.Link => request.Url!.Trim(),
                    ActivityKinds.Meeting => string.IsNullOrWhiteSpace(request.Url) ? null : request.Url.Trim(),
                    _ => null
                },
                StartsAt = kind == ActivityKinds.Meeting ? request.StartsAt?.ToDatabasePrecision() : null,
                EndsAt = kind == ActivityKinds.Meeting ? request.EndsAt?.ToDatabasePrecision() : null,
                Place = kind == ActivityKinds.Meeting ? CourseText.Clean(request.Place) : null,
                DueAt = kind == ActivityKinds.Assignment ? request.DueAt?.ToDatabasePrecision() : null,
                MaxPoints = kind == ActivityKinds.Assignment ? (int)request.MaxPoints!.Value : null,
                LateAllowed = kind == ActivityKinds.Assignment ? request.LateAllowed ?? false : null,
                CreatedAt = now,
                UpdatedAt = now
            };

            if (kind == ActivityKinds.Quiz)
            {
                // Empty and open until the teacher saves its questions and settings.
                activity.Quiz = new Quiz { ActivityId = activity.Id };
            }

            await _courseRepository.AddActivityAsync(activity, cancellationToken);

            return Result<CourseActivityResponse>.Success(
                await _courseLoader.LoadActivityAsync(groupId, activity, cancellationToken));
        }
    }
}
