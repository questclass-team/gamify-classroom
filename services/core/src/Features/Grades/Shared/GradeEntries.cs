using QuestClass.Core.Entities;
using QuestClass.Core.Features.Quizzes.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Grades.Shared
{
    /// <summary>What the gradebook grades, and where a student stands with it.</summary>
    public static class GradeEntries
    {
        /// <summary>The most points of an activity; null for a kind that is not graded.</summary>
        public static decimal? MaxPointsOf(CourseActivity activity)
        {
            return activity.Kind switch
            {
                ActivityKinds.Assignment => activity.MaxPoints,
                ActivityKinds.Quiz => activity.Quiz?.MaxPoints,
                _ => null
            };
        }

        public static GradeEntryResponse OfAssignment(
            CourseActivity activity,
            GradedWork? work,
            string? gradedBy,
            DateTimeOffset now)
        {
            var late = SubmissionStatuses.IsLate(work?.SubmittedAt, activity.DueAt);
            var status = work switch
            {
                { Points: not null } => SubmissionStatuses.Graded,
                { SubmittedAt: not null } => late ? SubmissionStatuses.Late : SubmissionStatuses.Submitted,
                _ => SubmissionStatuses.None
            };

            return new GradeEntryResponse(
                activity.Id,
                status,
                work?.Points,
                Missing: status == SubmissionStatuses.None && IsOverdue(activity, now),
                late,
                work?.SubmittedAt,
                work?.GradedAt,
                gradedBy,
                work?.Feedback ?? string.Empty,
                AttemptId: null);
        }

        public static GradeEntryResponse OfQuiz(
            CourseActivity activity,
            IEnumerable<QuizAttempt> attempts,
            DateTimeOffset now)
        {
            var counted = QuizScoring.CountedAttempt(activity.Quiz!.Grading, attempts);

            return new GradeEntryResponse(
                activity.Id,
                counted is null ? SubmissionStatuses.None : SubmissionStatuses.Graded,
                counted?.Points,
                Missing: counted is null && IsOverdue(activity, now),
                Late: false,
                counted?.SubmittedAt,
                counted?.SubmittedAt,
                GradedBy: null,
                Feedback: string.Empty,
                counted?.Id);
        }

        /// <summary>Nobody can miss what they cannot see.</summary>
        private static bool IsOverdue(CourseActivity activity, DateTimeOffset now)
        {
            return !activity.Hidden && activity.DueAt < now;
        }
    }
}
