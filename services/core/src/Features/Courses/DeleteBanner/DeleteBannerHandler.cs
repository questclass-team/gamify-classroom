using QuestClass.Core.Common.Results;
using QuestClass.Core.Common.Storage;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Courses.DeleteBanner
{
    /// <summary>Removes the course banner; the group shows its generated cover again.</summary>
    public sealed class DeleteBannerHandler
    {
        private readonly CourseAccess _courseAccess;
        private readonly ICourseRepository _courseRepository;
        private readonly IMediaStorage _mediaStorage;
        private readonly TimeProvider _timeProvider;

        public DeleteBannerHandler(
            CourseAccess courseAccess,
            ICourseRepository courseRepository,
            IMediaStorage mediaStorage,
            TimeProvider timeProvider)
        {
            _courseAccess = courseAccess;
            _courseRepository = courseRepository;
            _mediaStorage = mediaStorage;
            _timeProvider = timeProvider;
        }

        /// <remarks>A course without a banner is already in the wanted state: also 204.</remarks>
        public async Task<Result> HandleAsync(Guid groupId, Guid teacherId, CancellationToken cancellationToken = default)
        {
            var access = await _courseAccess.ForChangingAsync(groupId, teacherId, cancellationToken);

            if (access.IsFailure)
            {
                return Result.Failure(access.Error);
            }

            var details = await _courseRepository.GetDetailsAsync(groupId, cancellationToken);

            if (details?.BannerKey is null)
            {
                return Result.Success();
            }

            var key = details.BannerKey;
            details.BannerKey = null;
            details.BannerFocusX = 0.5;
            details.BannerFocusY = 0.5;
            details.UpdatedAt = _timeProvider.GetUtcNow();

            await _courseRepository.SaveChangesAsync(cancellationToken);
            _mediaStorage.Delete(key);

            return Result.Success();
        }
    }
}
