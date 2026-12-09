using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Courses.DeleteAnnouncement
{
    /// <summary>Deletes an announcement of the teacher's course.</summary>
    public sealed class DeleteAnnouncementHandler
    {
        private readonly CourseAccess _courseAccess;
        private readonly ICourseRepository _courseRepository;

        public DeleteAnnouncementHandler(CourseAccess courseAccess, ICourseRepository courseRepository)
        {
            _courseAccess = courseAccess;
            _courseRepository = courseRepository;
        }

        public async Task<Result> HandleAsync(
            Guid groupId,
            Guid teacherId,
            Guid announcementId,
            CancellationToken cancellationToken = default)
        {
            var access = await _courseAccess.ForChangingAsync(groupId, teacherId, cancellationToken);

            if (access.IsFailure)
            {
                return Result.Failure(access.Error);
            }

            var announcement = await _courseRepository.GetAnnouncementAsync(groupId, announcementId, cancellationToken);

            if (announcement is null)
            {
                return Result.Failure(CourseErrors.AnnouncementNotFound());
            }

            await _courseRepository.DeleteAnnouncementAsync(announcement, cancellationToken);

            return Result.Success();
        }
    }
}
