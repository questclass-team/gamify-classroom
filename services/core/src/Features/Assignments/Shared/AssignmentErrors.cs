using QuestClass.Core.Common.Results;

namespace QuestClass.Core.Features.Assignments.Shared
{
    /// <summary>
    /// Errors of handing in and grading. An assignment the caller cannot see (another kind of activity, hidden from a
    /// student, another group's) is <c>Courses.ActivityNotFound</c>, like in the course.
    /// </summary>
    public static class AssignmentErrors
    {
        public static Error SubmissionNotFound()
        {
            return Error.NotFound("Assignments.SubmissionNotFound", "Nothing is handed in for this assignment.");
        }

        public static Error FileNotFound()
        {
            return Error.NotFound("Assignments.FileNotFound", "The file is not part of this work.");
        }

        public static Error StudentNotFound()
        {
            return Error.NotFound("Assignments.StudentNotFound", "The student is not in this group.");
        }

        public static Error Graded()
        {
            return Error.Conflict("Assignments.Graded", "Graded work cannot change.");
        }

        public static Error Closed()
        {
            return Error.Conflict(
                "Assignments.Closed",
                "The deadline has passed and this assignment does not take late work.");
        }

        public static Error ChangedMeanwhile()
        {
            return Error.Conflict(
                "Assignments.ChangedMeanwhile",
                "The work changed in the meantime. Load it again and repeat the change.");
        }
    }
}
