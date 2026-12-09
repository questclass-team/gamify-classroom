using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Courses.CreateAnnouncement
{
    /// <summary>Posts an announcement in the teacher's course.</summary>
    public sealed class CreateAnnouncementHandler
    {
        private readonly CourseAccess _courseAccess;
        private readonly ICourseRepository _courseRepository;
        private readonly TimeProvider _timeProvider;

        public CreateAnnouncementHandler(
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
            CreateAnnouncementRequest request,
            CancellationToken cancellationToken = default)
        {
            var access = await _courseAccess.ForChangingAsync(groupId, teacherId, cancellationToken);

            if (access.IsFailure)
            {
                return Result<CourseAnnouncementResponse>.Failure(access.Error);
            }

            var now = _timeProvider.GetUtcNow();
            var announcement = new CourseAnnouncement
            {
                GroupId = groupId,
                AuthorId = teacherId,
                Title = CourseText.Clean(request.Title),
                Body = CourseText.Clean(request.Body),
                CreatedAt = now,
                UpdatedAt = now
            };

            await _courseRepository.AddAnnouncementAsync(announcement, cancellationToken);
            var authorName = await _courseRepository.GetDisplayNameAsync(teacherId, cancellationToken);

            return Result<CourseAnnouncementResponse>.Success(announcement.ToResponse(authorName));
        }
    }
}
