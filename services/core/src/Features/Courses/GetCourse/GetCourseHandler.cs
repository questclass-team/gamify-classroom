using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;

namespace QuestClass.Core.Features.Courses.GetCourse
{
    /// <summary>
    /// The course of a group for its teacher or a student in it (SCRUM-42). A group whose teacher never saved the
    /// details has an empty course; nothing is written on reading.
    /// </summary>
    public sealed class GetCourseHandler
    {
        private readonly CourseAccess _courseAccess;
        private readonly CourseLoader _courseLoader;

        public GetCourseHandler(CourseAccess courseAccess, CourseLoader courseLoader)
        {
            _courseAccess = courseAccess;
            _courseLoader = courseLoader;
        }

        public async Task<Result<CourseResponse>> HandleAsync(
            Guid groupId,
            Guid callerId,
            Role callerRole,
            CancellationToken cancellationToken = default)
        {
            var access = await _courseAccess.ForReadingAsync(groupId, callerId, callerRole, cancellationToken);

            if (access.IsFailure)
            {
                return Result<CourseResponse>.Failure(access.Error);
            }

            return Result<CourseResponse>.Success(await _courseLoader.LoadAsync(access.Value, cancellationToken));
        }
    }
}
