using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Courses.UpdateAnnouncement
{
    /// <summary>Edits an announcement of the teacher's course.</summary>
    public sealed class UpdateAnnouncementHandler
    {
        private readonly CourseAccess _courseAccess;
        private readonly ICourseRepository _courseRepository;
        private readonly TimeProvider _timeProvider;

        public UpdateAnnouncementHandler(
            CourseAccess courseAccess,
            ICourseRepository courseRepository,
            TimeProvider timeProvider)
        {
            _courseAccess = courseAccess;
            _courseRepository = courseRepository;
            _timeProvider = timeProvider;
        }

        public async Task<Result<CourseAnnouncementResponse>> HandleAsync(
            Guid groupId,
            Guid teacherId,
            Guid announcementId,
            UpdateAnnouncementRequest request,
            CancellationToken cancellationToken = default)
        {
            var access = await _courseAccess.ForChangingAsync(groupId, teacherId, cancellationToken);

            if (access.IsFailure)
            {
                return Result<CourseAnnouncementResponse>.Failure(access.Error);
            }

            var announcement = await _courseRepository.GetAnnouncementAsync(groupId, announcementId, cancellationToken);

            if (announcement is null)
            {
                return Result<CourseAnnouncementResponse>.Failure(CourseErrors.AnnouncementNotFound());
            }

            if (request.Title is not null)
            {
                announcement.Title = request.Title.Trim();
            }

            if (request.Body is not null)
            {
                announcement.Body = request.Body.Trim();
            }

            announcement.UpdatedAt = _timeProvider.GetUtcNow();
            await _courseRepository.SaveChangesAsync(cancellationToken);
            var authorName = await _courseRepository.GetDisplayNameAsync(announcement.AuthorId, cancellationToken);

            return Result<CourseAnnouncementResponse>.Success(announcement.ToResponse(authorName));
        }
    }
}
