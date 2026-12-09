using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Courses.CreateSection
{
    /// <summary>Adds a section at the end of the teacher's course.</summary>
    public sealed class CreateSectionHandler
    {
        private readonly CourseAccess _courseAccess;
        private readonly ICourseRepository _courseRepository;
        private readonly TimeProvider _timeProvider;

        public CreateSectionHandler(
            CourseAccess courseAccess,
            ICourseRepository courseRepository,
            TimeProvider timeProvider)
        {
            _courseAccess = courseAccess;
            _courseRepository = courseRepository;
            _timeProvider = timeProvider;
        }

        public async Task<Result<CourseSectionResponse>> HandleAsync(
            Guid groupId,
            Guid teacherId,
            CreateSectionRequest request,
            CancellationToken cancellationToken = default)
        {
            var access = await _courseAccess.ForChangingAsync(groupId, teacherId, cancellationToken);

            if (access.IsFailure)
            {
                return Result<CourseSectionResponse>.Failure(access.Error);
            }

            var section = new CourseSection
            {
                GroupId = groupId,
                Title = CourseText.Clean(request.Title),
                Summary = CourseText.Clean(request.Summary),
                CreatedAt = _timeProvider.GetUtcNow()
            };

            await _courseRepository.AddSectionAsync(section, cancellationToken);

            return Result<CourseSectionResponse>.Success(section.ToResponse([]));
        }
    }
}
