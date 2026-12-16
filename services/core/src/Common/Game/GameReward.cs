namespace QuestClass.Core.Common.Game
{
    /// <summary>
    /// Points Core gives a student in Game's currency of the group (for example for a graded assignment). Game shows
    /// them in the student's Kronika and balance like a reward from the teacher.
    /// </summary>
    /// <param name="GroupId">The group whose currency it is.</param>
    /// <param name="StudentId">The student.</param>
    /// <param name="Points">A whole number above 0.</param>
    /// <param name="Reason">Shown in Kronika, at most <see cref="ReasonMaxLength"/> characters.</param>
    /// <param name="SourceKey">
    /// Names what the points are for, so Game records them once however often the same reward is sent, for example
    /// <c>assignment:&lt;activityId&gt;:&lt;studentId&gt;:&lt;total&gt;</c>.
    /// </param>
    /// <param name="AwardedBy">The user who caused it (the grading teacher), or <c>core</c>.</param>
    public sealed record GameReward(
        Guid GroupId,
        Guid StudentId,
        int Points,
        string Reason,
        string SourceKey,
        string AwardedBy)
    {
        /// <summary>Game's limit for the reason of a reward.</summary>
        public const int ReasonMaxLength = 200;

        /// <summary><see cref="AwardedBy"/> when no teacher caused it: the server graded a quiz.</summary>
        public const string AwardedByCore = "core";

        /// <summary>"Zadanie: title", cut with an ellipsis to Game's limit.</summary>
        public static string ReasonFor(string prefix, string title)
        {
            var reason = $"{prefix}: {title}";

            return reason.Length <= ReasonMaxLength ? reason : $"{reason[..(ReasonMaxLength - 1)]}…";
        }
    }
}
