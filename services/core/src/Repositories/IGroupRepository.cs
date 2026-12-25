using QuestClass.Core.Entities;

namespace QuestClass.Core.Repositories
{
    public interface IGroupRepository
    {
        Task AddAsync(Group group, CancellationToken cancellationToken = default);

        /// <summary>
        /// The teacher's active groups, or with <paramref name="archived"/> only the archived ones, with their number
        /// of students, by name in Polish alphabetical order. Deleted groups and deleted student accounts are left out.
        /// </summary>
        Task<IReadOnlyList<GroupWithStudentCount>> GetByTeacherAsync(
            Guid teacherId,
            bool archived,
            CancellationToken cancellationToken = default);

        /// <summary>Number of the teacher's groups that are not archived (deleted groups do not count).</summary>
        Task<int> CountActiveByTeacherAsync(Guid teacherId, CancellationToken cancellationToken = default);

        /// <summary>
        /// Number of groups that are not archived in which the account is a member (deleted groups do not count).
        /// </summary>
        Task<int> CountActiveMembershipsAsync(Guid studentId, CancellationToken cancellationToken = default);

        /// <summary>
        /// The group, archived or not, or null when it does not exist, is deleted or belongs to another teacher:
        /// callers cannot tell these cases apart, so a foreign group looks like a missing one.
        /// </summary>
        Task<Group?> GetOwnedAsync(Guid groupId, Guid teacherId, CancellationToken cancellationToken = default);

        /// <summary>
        /// Renames the group; false when it is archived (also when it was archived a moment earlier) or no longer
        /// exists. Only the name column is written.
        /// </summary>
        Task<bool> TryRenameAsync(Guid groupId, string name, CancellationToken cancellationToken = default);

        /// <summary>
        /// Archives the group unless it already is and records <paramref name="auditEvent"/>, in one transaction: the
        /// first archive time is kept, also when two requests archive it at once. Only the archive column is written.
        /// True when this call archived it; false, with nothing recorded, when it already was archived.
        /// </summary>
        Task<bool> ArchiveAsync(
            Guid groupId,
            DateTimeOffset archivedAt,
            AuditEvent auditEvent,
            CancellationToken cancellationToken = default);

        /// <summary>
        /// Groups the student is a member of, with their teacher and when the student joined, by name in Polish
        /// alphabetical order like <see cref="GetByTeacherAsync"/>. Deleted groups are left out; archived groups stay, and
        /// so does a group whose teacher account was deleted, because the group itself still exists.
        /// </summary>
        /// <summary>
        /// The names of the caller's groups by id, archived ones too: those a teacher leads or a student is in. Empty
        /// for any other role.
        /// </summary>
        Task<IReadOnlyDictionary<Guid, string>> GetNamesOfCallerAsync(
            Guid callerId,
            Role callerRole,
            CancellationToken cancellationToken = default);

        /// <summary>How many groups are active and how many archived (deleted groups are not counted).</summary>
        Task<GroupCounts> CountGroupsAsync(CancellationToken cancellationToken = default);

        /// <summary>
        /// The groups with these ids for the administrator, any teacher's, with the teacher's name (also of a deleted
        /// account) and the number of students whose accounts are not deleted. Unknown and deleted groups are left out.
        /// </summary>
        Task<IReadOnlyList<AdminGroup>> GetForAdminAsync(
            IReadOnlyCollection<Guid> groupIds,
            CancellationToken cancellationToken = default);

        /// <summary>
        /// Every group the account leads (<see cref="AccountGroup.AsTeacher"/>) or is a member of, archived ones too,
        /// deleted ones left out; active groups first, then in Polish alphabetical order.
        /// </summary>
        Task<IReadOnlyList<AccountGroup>> GetAccountGroupsAsync(Guid userId, CancellationToken cancellationToken = default);

        Task<IReadOnlyList<StudentGroup>> GetByStudentAsync(Guid studentId, CancellationToken cancellationToken = default);

        /// <summary>
        /// The group, or null when it does not exist, is deleted or the student is not its member: callers cannot tell
        /// these cases apart.
        /// </summary>
        Task<Group?> GetForMemberAsync(Guid groupId, Guid studentId, CancellationToken cancellationToken = default);

        /// <summary>
        /// Students of the group with only their nicknames and avatars, never names or logins (NFR-03): by nickname in
        /// Polish alphabetical order, students without one last, then by id. Deleted student accounts are left out.
        /// </summary>
        Task<IReadOnlyList<RosterEntry>> GetRosterAsync(Guid groupId, CancellationToken cancellationToken = default);

        /// <summary>
        /// Students of the group with the time they joined, by name in Polish alphabetical order. Deleted student
        /// accounts are left out.
        /// </summary>
        Task<IReadOnlyList<GroupStudent>> GetStudentsAsync(Guid groupId, CancellationToken cancellationToken = default);

        /// <summary>The membership of the student in the group, or null when the student is not in it.</summary>
        Task<GroupMember?> GetMemberAsync(Guid groupId, Guid studentId, CancellationToken cancellationToken = default);

        /// <summary>
        /// Adds the membership; false when the student is already in the group (also when a concurrent request added
        /// them a moment earlier). Never creates a second membership.
        /// </summary>
        Task<bool> TryAddMemberAsync(GroupMember member, CancellationToken cancellationToken = default);

        /// <summary>Removes the student from the group; does nothing when they are not in it.</summary>
        Task RemoveMemberAsync(Guid groupId, Guid studentId, CancellationToken cancellationToken = default);
    }

    public sealed record GroupWithStudentCount(Group Group, int StudentCount);

    public sealed record GroupStudent(User Student, DateTimeOffset AddedAt);

    public sealed record StudentGroup(Group Group, User Teacher, DateTimeOffset JoinedAt);

    public sealed record GroupCounts(int Active, int Archived);

    public sealed record AccountGroup(Group Group, bool AsTeacher);

    public sealed record AdminGroup(Group Group, string TeacherName, int StudentCount);

    public sealed record RosterEntry(Guid StudentId, string? Nickname, string? Avatar);
}
