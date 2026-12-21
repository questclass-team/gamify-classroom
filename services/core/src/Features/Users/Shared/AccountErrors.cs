using QuestClass.Core.Common.Results;

namespace QuestClass.Core.Features.Users.Shared
{
    public static class AccountErrors
    {
        /// <summary>No account, not even a deleted one, has this login.</summary>
        public static Error NotFound()
        {
            return Error.NotFound("Users.NotFound", "No account with this login exists.");
        }

        /// <summary>Administrator accounts, the caller's own too, are never deleted.</summary>
        public static Error AdminCannotBeDeleted()
        {
            return Error.Conflict("Users.AdminRoleLocked", "Administrator accounts cannot be deleted.");
        }

        /// <summary>The teacher still leads groups that are not archived: nobody else could manage them.</summary>
        public static Error TeacherHasActiveGroups(int activeGroups)
        {
            return Error.Conflict(
                "Users.TeacherHasActiveGroups",
                $"The teacher still has {activeGroups} active group(s). Archive them before deleting the account.");
        }
    }
}
