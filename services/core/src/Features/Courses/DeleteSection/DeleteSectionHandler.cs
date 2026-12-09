using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Courses.DeleteSection
{
    /// <summary>Deletes a section with its activities.</summary>
    public sealed class DeleteSectionHandler
    {
        private readonly CourseAccess _courseAccess;
        private readonly ICourseRepository _courseRepository;
        private readonly ILogger<DeleteSectionHandler> _logger;

        public DeleteSectionHandler(
            CourseAccess courseAccess,
            ICourseRepository courseRepository,
            ILogger<DeleteSectionHandler> logger)
        {
            _courseAccess = courseAccess;
            _courseRepository = courseRepository;
            _logger = logger;
        }

        public async Task<Result> HandleAsync(
            Guid groupId,
            Guid teacherId,
            Guid sectionId,
            CancellationToken cancellationToken = default)
        {
            var access = await _courseAccess.ForChangingAsync(groupId, teacherId, cancellationToken);

            if (access.IsFailure)
            {
                return Result.Failure(access.Error);
            }

            var section = await _courseRepository.GetSectionAsync(groupId, sectionId, cancellationToken);

            if (section is null)
            {
                return Result.Failure(CourseErrors.SectionNotFound());
            }

            await _courseRepository.DeleteSectionAsync(section, cancellationToken);

            _logger.LogInformation("Course section deleted. GroupId: {GroupId}, SectionId: {SectionId}", groupId, sectionId);

            return Result.Success();
        }
    }
}
