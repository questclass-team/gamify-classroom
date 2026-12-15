using QuestClass.Core.Entities;

namespace QuestClass.Core.Features.Courses.Shared
{
    /// <summary>The rules of an assignment's own fields, shared by creating and changing it.</summary>
    public static class AssignmentRules
    {
        public const string DueAtRequired = "Set the deadline.";

        public const string LateAllowedRequired = "LateAllowed must be true or false.";

        public static readonly string MaxPointsMessage =
            $"Max points must be a whole number from 1 to {CourseActivity.AssignmentMaxPoints}.";

        /// <summary>A whole number from 1 to <see cref="CourseActivity.AssignmentMaxPoints"/>.</summary>
        public static bool IsMaxPoints(decimal? value)
        {
            return value is >= 1 and <= CourseActivity.AssignmentMaxPoints && value == decimal.Truncate(value.Value);
        }
    }
}
