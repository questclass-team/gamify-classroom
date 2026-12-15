using QuestClass.Core.Common.Results;
using QuestClass.Core.Common.Storage;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Courses.DeleteSection
{
    /// <summary>Deletes a section with its activities and their stored files (assignments' hand-ins too).</summary>
    public sealed class DeleteSectionHandler
    {
        private readonly CourseAccess _courseAccess;
        private readonly ICourseRepository _courseRepository;
        private readonly IAssignmentRepository _assignmentRepository;
        private readonly IMediaStorage _mediaStorage;
        private readonly ILogger<DeleteSectionHandler> _logger;

        public DeleteSectionHandler(
            CourseAccess courseAccess,
            ICourseRepository courseRepository,
            IAssignmentRepository assignmentRepository,
            IMediaStorage mediaStorage,
            ILogger<DeleteSectionHandler> logger)
        {
            _courseAccess = courseAccess;
            _courseRepository = courseRepository;
            _assignmentRepository = assignmentRepository;
            _mediaStorage = mediaStorage;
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

            // The rows go with the section (cascade); their files are removed once the rows are gone.
            var activities = await _courseRepository.GetSectionActivitiesAsync(section.Id, cancellationToken);
            var fileKeys = activities
                .Select(activity => activity.FileKey)
                .OfType<string>()
                .Concat(await _assignmentRepository.GetFileKeysAsync(
                    activities.Select(activity => activity.Id).ToList(),
                    cancellationToken))
                .ToList();

            await _courseRepository.DeleteSectionAsync(section, cancellationToken);

            foreach (var key in fileKeys)
            {
                _mediaStorage.Delete(key);
            }

            _logger.LogInformation("Course section deleted. GroupId: {GroupId}, SectionId: {SectionId}", groupId, sectionId);

            return Result.Success();
        }
    }
}
