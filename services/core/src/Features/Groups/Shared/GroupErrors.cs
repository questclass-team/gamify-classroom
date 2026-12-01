using QuestClass.Core.Common.Results;

namespace QuestClass.Core.Features.Groups.Shared
{
    public static class GroupErrors
    {
        /// <summary>
        /// Also for another teacher's group: 404, not 403, so the answer does not reveal that the group exists.
        /// The game service relies on it to check that a group is the caller's.
        /// </summary>
        public static Error NotFound()
        {
            return Error.NotFound(
                "Groups.NotFound",
                "The group does not exist or belongs to another teacher.");
        }

        /// <summary>
        /// The roster of a group the caller may not see: missing, deleted, another teacher's, or a group the student is
        /// not in. One answer for all of them, with the same code as <see cref="NotFound"/>, so nobody learns that a
        /// group exists. The game service relies on it to check membership.
        /// </summary>
        public static Error RosterNotFound()
        {
            return Error.NotFound(
                "Groups.NotFound",
                "The group does not exist, or the caller is neither its teacher nor a student in it.");
        }

        /// <summary>
        /// The token says teacher, but the account in the database no longer is one (the admin took the role away after
        /// login, FR-05).
        /// </summary>
        public static Error TeacherOnly()
        {
            return Error.Forbidden(
                "Groups.TeacherOnly",
                "Only teacher accounts can create groups.");
        }

        /// <summary>
        /// The group is archived (FR-06): it can still be read, but its name and students no longer change.
        /// </summary>
        public static Error Archived()
        {
            return Error.Conflict(
                "Groups.Archived",
                "The group is archived: its name and students can no longer be changed.");
        }

        /// <summary>Only imported student accounts can join a group: not teachers, admins or deleted accounts.</summary>
        public static Error StudentNotFound()
        {
            return Error.NotFound(
                "Groups.StudentNotFound",
                "No student account with this id exists.");
        }
    }
}
