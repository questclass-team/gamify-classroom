using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Features.Grades.Shared;

namespace QuestClass.Core.Features.Grades.GetGradebook
{
    /// <summary>The teacher reads the grades of the whole group.</summary>
    public sealed class GetGradebookHandler
    {
        private readonly CourseAccess _courseAccess;
        private readonly GradebookLoader _gradebookLoader;

        public GetGradebookHandler(CourseAccess courseAccess, GradebookLoader gradebookLoader)
        {
            _courseAccess = courseAccess;
            _gradebookLoader = gradebookLoader;
        }

        public async Task<Result<GradebookResponse>> HandleAsync(
            Guid groupId,
            Guid teacherId,
            CancellationToken cancellationToken = default)
        {
            var reader = await _courseAccess.ForReadingAsync(groupId, teacherId, Role.Teacher, cancellationToken);

            return reader.IsFailure
                ? Result<GradebookResponse>.Failure(reader.Error)
                : Result<GradebookResponse>.Success(
                    await _gradebookLoader.LoadAsync(reader.Value.Group, cancellationToken));
        }
    }
}
