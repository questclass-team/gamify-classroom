using QuestClass.Core.Common.Csv;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Common.Time;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Features.Grades.Shared;

namespace QuestClass.Core.Features.Grades.ExportGrades
{
    /// <summary>The teacher downloads the gradebook as a CSV file.</summary>
    public sealed class ExportGradesHandler
    {
        private readonly CourseAccess _courseAccess;
        private readonly GradebookLoader _gradebookLoader;
        private readonly TimeProvider _timeProvider;

        public ExportGradesHandler(
            CourseAccess courseAccess,
            GradebookLoader gradebookLoader,
            TimeProvider timeProvider)
        {
            _courseAccess = courseAccess;
            _gradebookLoader = gradebookLoader;
            _timeProvider = timeProvider;
        }

        public async Task<Result<GradesExport>> HandleAsync(
            Guid groupId,
            Guid teacherId,
            CancellationToken cancellationToken = default)
        {
            var reader = await _courseAccess.ForReadingAsync(groupId, teacherId, Role.Teacher, cancellationToken);

            if (reader.IsFailure)
            {
                return Result<GradesExport>.Failure(reader.Error);
            }

            var gradebook = await _gradebookLoader.LoadAsync(reader.Value.Group, cancellationToken);

            return Result<GradesExport>.Success(new GradesExport(
                GradebookCsv.Build(gradebook),
                $"{ExportFileNames.GroupSlug(gradebook.GroupName)}-oceny-{PolishTime.Today(_timeProvider)}.csv"));
        }
    }

    public sealed record GradesExport(byte[] Content, string FileName);
}
