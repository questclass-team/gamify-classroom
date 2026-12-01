using QuestClass.Core.Common.Results;

namespace QuestClass.Core.Features.Users.ChangeRole
{
    public static class UserRoleErrors
    {
        /// <summary>No account with this login, or the account was deleted.</summary>
        public static Error UserNotFound()
        {
            return Error.NotFound(
                "Users.NotFound",
                "No account with this login exists.");
        }

        /// <summary>FR-05: the administrator role is never changed through the API.</summary>
        public static Error AdminRoleLocked()
        {
            return Error.Conflict(
                "Users.AdminRoleLocked",
                "The administrator role cannot be changed.");
        }

        /// <summary>
        /// The teacher still owns groups that are not archived: taking the role away would leave them without anybody
        /// who can manage them.
        /// </summary>
        public static Error TeacherHasActiveGroups(int activeGroups)
        {
            return Error.Conflict(
                "Users.TeacherHasActiveGroups",
                $"The teacher still has {activeGroups} active group(s). Archive them before taking the teacher role away.");
        }

        /// <summary>
        /// The student is still a member of groups that are not archived: as a teacher they would stay a member of
        /// another teacher's group.
        /// </summary>
        public static Error StudentInActiveGroups(int activeGroups)
        {
            return Error.Conflict(
                "Users.StudentInActiveGroups",
                $"The student is still a member of {activeGroups} active group(s). Remove them from these groups, or " +
                "archive the groups, before granting the teacher role.");
        }
    }
}
