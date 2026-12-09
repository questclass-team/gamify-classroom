using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Courses.UpdateSection
{
    /// <summary>Renames a section or changes its summary.</summary>
    public sealed class UpdateSectionHandler
    {
        private readonly CourseAccess _courseAccess;
        private readonly CourseLoader _courseLoader;
        private readonly ICourseRepository _courseRepository;

        public UpdateSectionHandler(
            CourseAccess courseAccess,
            CourseLoader courseLoader,
            ICourseRepository courseRepository)
        {
            _courseAccess = courseAccess;
            _courseLoader = courseLoader;
            _courseRepository = courseRepository;
        }

        public async Task<Result<CourseSectionResponse>> HandleAsync(
            Guid groupId,
            Guid teacherId,
            Guid sectionId,
            UpdateSectionRequest request,
            CancellationToken cancellationToken = default)
        {
            var access = await _courseAccess.ForChangingAsync(groupId, teacherId, cancellationToken);

            if (access.IsFailure)
            {
                return Result<CourseSectionResponse>.Failure(access.Error);
            }

            var section = await _courseRepository.GetSectionAsync(groupId, sectionId, cancellationToken);

            if (section is null)
            {
                return Result<CourseSectionResponse>.Failure(CourseErrors.SectionNotFound());
            }

            if (request.Title is not null)
            {
                section.Title = request.Title.Trim();
            }

            if (request.Summary is not null)
            {
                section.Summary = request.Summary.Trim();
            }

            await _courseRepository.SaveChangesAsync(cancellationToken);

            return Result<CourseSectionResponse>.Success(await _courseLoader.LoadSectionAsync(section, cancellationToken));
        }
    }
}
