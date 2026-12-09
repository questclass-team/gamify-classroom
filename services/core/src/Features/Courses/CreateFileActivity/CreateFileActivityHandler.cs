using QuestClass.Core.Common.Results;
using QuestClass.Core.Common.Storage;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Courses.CreateFileActivity
{
    /// <summary>Stores an uploaded material and adds it as a file activity at the end of a section.</summary>
    public sealed class CreateFileActivityHandler
    {
        private readonly CourseAccess _courseAccess;
        private readonly ICourseRepository _courseRepository;
        private readonly IMediaStorage _mediaStorage;
        private readonly TimeProvider _timeProvider;

        public CreateFileActivityHandler(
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

        /// <remarks><see cref="CreateFileActivityValidator"/> has already checked the kind, title and summary.</remarks>
        public async Task<Result<CourseActivityResponse>> HandleAsync(
            Guid groupId,
            Guid teacherId,
            Guid sectionId,
            CreateFileActivityRequest request,
            CancellationToken cancellationToken = default)
        {
            var access = await _courseAccess.ForChangingAsync(groupId, teacherId, cancellationToken);

            if (access.IsFailure)
            {
                return Result<CourseActivityResponse>.Failure(access.Error);
            }

            if (await _courseRepository.GetSectionAsync(groupId, sectionId, cancellationToken) is null)
            {
                return Result<CourseActivityResponse>.Failure(CourseErrors.SectionNotFound());
            }

            var upload = await CourseUploads.CheckActivityFileAsync(request.File, cancellationToken);

            if (upload.IsFailure)
            {
                return Result<CourseActivityResponse>.Failure(upload.Error);
            }

            var file = request.File!;
            string key;

            await using (var content = file.OpenReadStream())
            {
                key = await _mediaStorage.SaveAsync(MediaFolders.Activities, upload.Value.Extension, content, cancellationToken);
            }

            var now = _timeProvider.GetUtcNow();
            var activity = new CourseActivity
            {
                SectionId = sectionId,
                Kind = ActivityKinds.File,
                Title = CourseText.Clean(request.Title),
                Summary = CourseText.Clean(request.Summary),
                Hidden = request.Hidden ?? false,
                FileKey = key,
                FileName = CourseUploads.FileName(file),
                FileSize = file.Length,
                FileContentType = upload.Value.ContentType,
                CreatedAt = now,
                UpdatedAt = now
            };

            try
            {
                await _courseRepository.AddActivityAsync(activity, cancellationToken);
            }
            catch
            {
                // No row points at the file, so nobody could ever download or delete it.
                _mediaStorage.Delete(key);
                throw;
            }

            return Result<CourseActivityResponse>.Success(activity.ToResponse());
        }
    }
}
