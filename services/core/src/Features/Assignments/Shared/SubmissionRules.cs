using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;

namespace QuestClass.Core.Features.Assignments.Shared
{
    /// <summary>When a student may hand in, replace or withdraw their work.</summary>
    public static class SubmissionRules
    {
        /// <summary>
        /// Never once graded; before the deadline always; after it only when the assignment takes late work. Null when
        /// the work may change.
        /// </summary>
        public static Error? CannotChange(CourseActivity assignment, AssignmentSubmission? submission, DateTimeOffset now)
        {
            if (submission is { IsGraded: true })
            {
                return AssignmentErrors.Graded();
            }

            var passed = assignment.DueAt is not null && now > assignment.DueAt;

            return passed && assignment.LateAllowed != true ? AssignmentErrors.Closed() : null;
        }
    }
}
