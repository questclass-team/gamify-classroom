using QuestClass.Core.Entities;

namespace QuestClass.Core.Features.Assignments.Shared
{
    /// <summary>Mappings used by more than one Assignments slice.</summary>
    public static class AssignmentMappings
    {
        /// <param name="submission">The stored work, or null before the first hand-in or grade.</param>
        /// <param name="studentId">The student.</param>
        /// <param name="dueAt">The assignment's deadline.</param>
        /// <param name="graderNames">Names of the teachers who graded, by id.</param>
        public static SubmissionResponse ToResponse(
            this AssignmentSubmission? submission,
            Guid studentId,
            DateTimeOffset? dueAt,
            IReadOnlyDictionary<Guid, string> graderNames)
        {
            return new SubmissionResponse(
                studentId,
                SubmissionStatuses.Of(submission, dueAt),
                submission?.SubmittedAt,
                SubmissionStatuses.IsLate(submission?.SubmittedAt, dueAt),
                submission?.Text ?? string.Empty,
                FilesOf(submission),
                GradeOf(submission, graderNames));
        }

        public static SubmissionRowResponse ToRowResponse(
            this AssignmentSubmission? submission,
            User student,
            DateTimeOffset? dueAt,
            IReadOnlyDictionary<Guid, string> graderNames)
        {
            return new SubmissionRowResponse(
                student.Id,
                student.DisplayName,
                student.Login,
                SubmissionStatuses.Of(submission, dueAt),
                submission?.SubmittedAt,
                SubmissionStatuses.IsLate(submission?.SubmittedAt, dueAt),
                submission?.Text ?? string.Empty,
                FilesOf(submission),
                GradeOf(submission, graderNames));
        }

        /// <summary>The teachers whose names the grades of <paramref name="submissions"/> show.</summary>
        public static IReadOnlyCollection<Guid> GraderIds(IEnumerable<AssignmentSubmission?> submissions)
        {
            return submissions
                .Select(submission => submission?.GradedById)
                .OfType<Guid>()
                .ToHashSet();
        }

        /// <summary>The files in the order they were added.</summary>
        public static IEnumerable<SubmissionFile> InOrder(this IEnumerable<SubmissionFile> files)
        {
            return files.OrderBy(file => file.AddedAt).ThenBy(file => file.Id);
        }

        private static IReadOnlyList<SubmissionFileResponse> FilesOf(AssignmentSubmission? submission)
        {
            return (submission?.Files ?? [])
                .InOrder()
                .Select(file => new SubmissionFileResponse(file.Id, file.Name, file.Size, file.ContentType))
                .ToList();
        }

        private static AssignmentGradeResponse? GradeOf(
            AssignmentSubmission? submission,
            IReadOnlyDictionary<Guid, string> graderNames)
        {
            if (submission is not { IsGraded: true })
            {
                return null;
            }

            return new AssignmentGradeResponse(
                submission.Points!.Value,
                submission.Feedback ?? string.Empty,
                submission.GradedAt!.Value,
                submission.GradedById is { } graderId ? graderNames.GetValueOrDefault(graderId, string.Empty) : string.Empty,
                submission.RewardedPoints);
        }
    }
}
