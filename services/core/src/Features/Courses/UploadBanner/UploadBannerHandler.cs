using QuestClass.Core.Common.Results;
using QuestClass.Core.Common.Storage;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Courses.UploadBanner
{
    /// <summary>Sets or replaces the course banner; the old image is removed.</summary>
    public sealed class UploadBannerHandler
    {
        private readonly CourseAccess _courseAccess;
        private readonly ICourseRepository _courseRepository;
        private readonly IMediaStorage _mediaStorage;
        private readonly TimeProvider _timeProvider;

        public UploadBannerHandler(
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

        /// <remarks><see cref="UploadBannerValidator"/> has already checked the focal point.</remarks>
        public async Task<Result<CourseBannerResponse>> HandleAsync(
            Guid groupId,
            Guid teacherId,
            UploadBannerRequest request,
            CancellationToken cancellationToken = default)
        {
            var access = await _courseAccess.ForChangingAsync(groupId, teacherId, cancellationToken);

            if (access.IsFailure)
            {
                return Result<CourseBannerResponse>.Failure(access.Error);
            }

            var upload = await CourseUploads.CheckBannerAsync(request.File, cancellationToken);

            if (upload.IsFailure)
            {
                return Result<CourseBannerResponse>.Failure(upload.Error);
            }

            string key;

            await using (var content = request.File!.OpenReadStream())
            {
                key = await _mediaStorage.SaveAsync(MediaFolders.Banners, upload.Value.Extension, content, cancellationToken);
            }

            var now = _timeProvider.GetUtcNow();
            var details = await _courseRepository.GetDetailsAsync(groupId, cancellationToken)
                ?? new Course { GroupId = groupId, UpdatedAt = now };
            var previousKey = details.BannerKey;

            CourseUploads.TryReadFocus(request.FocusX, out var focusX);
            CourseUploads.TryReadFocus(request.FocusY, out var focusY);
            details.BannerKey = key;
            details.BannerFocusX = focusX;
            details.BannerFocusY = focusY;
            details.UpdatedAt = now;

            try
            {
                await _courseRepository.SaveBannerAsync(details, cancellationToken);
            }
            catch
            {
                _mediaStorage.Delete(key);
                throw;
            }

            if (previousKey is not null)
            {
                _mediaStorage.Delete(previousKey);
            }

            return Result<CourseBannerResponse>.Success(details.ToBannerResponse()!);
        }
    }
}
