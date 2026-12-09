using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Courses.UpdateBannerFocus
{
    /// <summary>Moves the focal point of the course banner without sending the image again.</summary>
    public sealed class UpdateBannerFocusHandler
    {
        private readonly CourseAccess _courseAccess;
        private readonly ICourseRepository _courseRepository;
        private readonly TimeProvider _timeProvider;

        public UpdateBannerFocusHandler(
            CourseAccess courseAccess,
            ICourseRepository courseRepository,
            TimeProvider timeProvider)
        {
            _courseAccess = courseAccess;
            _courseRepository = courseRepository;
            _timeProvider = timeProvider;
        }

        /// <remarks><see cref="UpdateBannerFocusValidator"/> has already checked the request.</remarks>
        public async Task<Result<CourseBannerResponse>> HandleAsync(
            Guid groupId,
            Guid teacherId,
            UpdateBannerFocusRequest request,
            CancellationToken cancellationToken = default)
        {
            var access = await _courseAccess.ForChangingAsync(groupId, teacherId, cancellationToken);

            if (access.IsFailure)
            {
                return Result<CourseBannerResponse>.Failure(access.Error);
            }

            var details = await _courseRepository.GetDetailsAsync(groupId, cancellationToken);

            if (details?.BannerKey is null)
            {
                return Result<CourseBannerResponse>.Failure(CourseErrors.BannerNotFound());
            }

            details.BannerFocusX = request.FocusX!.Value;
            details.BannerFocusY = request.FocusY!.Value;
            details.UpdatedAt = _timeProvider.GetUtcNow();

            await _courseRepository.SaveChangesAsync(cancellationToken);

            return Result<CourseBannerResponse>.Success(details.ToBannerResponse()!);
        }
    }
}
