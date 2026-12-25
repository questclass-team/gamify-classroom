using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Features.Grades.Shared;

namespace QuestClass.Core.Features.Grades.GetMyGrades
{
    /// <summary>A student reads their own grades in a course.</summary>
    public sealed class GetMyGradesHandler
    {
        private readonly CourseAccess _courseAccess;
        private readonly GradebookLoader _gradebookLoader;

        public GetMyGradesHandler(CourseAccess courseAccess, GradebookLoader gradebookLoader)
        {
            _courseAccess = courseAccess;
            _gradebookLoader = gradebookLoader;
        }

        public async Task<Result<MyGradesResponse>> HandleAsync(
            Guid groupId,
            Guid studentId,
            CancellationToken cancellationToken = default)
        {
            var reader = await _courseAccess.ForReadingAsync(groupId, studentId, Role.Student, cancellationToken);

            return reader.IsFailure
                ? Result<MyGradesResponse>.Failure(reader.Error)
                : Result<MyGradesResponse>.Success(
                    await _gradebookLoader.LoadForStudentAsync(groupId, studentId, cancellationToken));
        }
    }
}
