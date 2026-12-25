using Microsoft.EntityFrameworkCore;
using Npgsql;
using QuestClass.Core.Common.Persistence;
using QuestClass.Core.Common.Persistence.SoftDelete;
using QuestClass.Core.Entities;

namespace QuestClass.Core.Repositories
{
    public sealed class GroupRepository : IGroupRepository
    {
        private readonly CoreDbContext _dbContext;

        public GroupRepository(CoreDbContext dbContext)
        {
            _dbContext = dbContext;
        }

        public async Task AddAsync(Group group, CancellationToken cancellationToken = default)
        {
            _dbContext.Groups.Add(group);

            await _dbContext.SaveChangesAsync(cancellationToken);
        }

        public async Task<IReadOnlyList<GroupWithStudentCount>> GetByTeacherAsync(
            Guid teacherId,
            bool archived,
            CancellationToken cancellationToken = default)
        {
            var groups = _dbContext.Groups
                .AsNoTracking()
                .Where(group => group.TeacherId == teacherId);

            groups = archived
                ? groups.Where(group => group.ArchivedAt != null)
                : groups.Where(group => group.ArchivedAt == null);

            // Users has the soft delete filter, so the join drops deleted student accounts from the count.
            return await groups
                .OrderBy(group => EF.Functions.Collate(group.Name, Collations.Polish))
                .ThenBy(group => group.CreatedAt)
                .Select(group => new GroupWithStudentCount(
                    group,
                    _dbContext.GroupMembers.Count(member =>
                        member.GroupId == group.Id &&
                        _dbContext.Users.Any(user => user.Id == member.StudentId))))
                .ToListAsync(cancellationToken);
        }

        public Task<int> CountActiveByTeacherAsync(Guid teacherId, CancellationToken cancellationToken = default)
        {
            return _dbContext.Groups
                .CountAsync(group => group.TeacherId == teacherId && group.ArchivedAt == null, cancellationToken);
        }

        public Task<int> CountActiveMembershipsAsync(Guid studentId, CancellationToken cancellationToken = default)
        {
            // Groups has the soft delete filter, so memberships in deleted groups are not counted.
            return _dbContext.GroupMembers
                .CountAsync(
                    member => member.StudentId == studentId &&
                        _dbContext.Groups.Any(group => group.Id == member.GroupId && group.ArchivedAt == null),
                    cancellationToken);
        }

        public Task<Group?> GetOwnedAsync(Guid groupId, Guid teacherId, CancellationToken cancellationToken = default)
        {
            return _dbContext.Groups
                .SingleOrDefaultAsync(
                    group => group.Id == groupId && group.TeacherId == teacherId,
                    cancellationToken);
        }

        public async Task<bool> TryRenameAsync(Guid groupId, string name, CancellationToken cancellationToken = default)
        {
            // The condition is checked by the UPDATE itself, so a group archived a moment earlier is not renamed.
            var renamed = await _dbContext.Groups
                .Where(group => group.Id == groupId && group.ArchivedAt == null)
                .ExecuteUpdateAsync(setters => setters.SetProperty(group => group.Name, name), cancellationToken);

            return renamed == 1;
        }

        public Task<bool> ArchiveAsync(
            Guid groupId,
            DateTimeOffset archivedAt,
            AuditEvent auditEvent,
            CancellationToken cancellationToken = default)
        {
            return _dbContext.InTransactionAsync(
                async token =>
                {
                    // Only a group that is not archived yet is updated, so a repeated or concurrent archive keeps the
                    // first time and is logged once.
                    var archived = await _dbContext.Groups
                        .Where(group => group.Id == groupId && group.ArchivedAt == null)
                        .ExecuteUpdateAsync(setters => setters.SetProperty(group => group.ArchivedAt, archivedAt), token);

                    if (archived == 0)
                    {
                        return false;
                    }

                    _dbContext.AuditEvents.Add(auditEvent);
                    await _dbContext.SaveChangesAsync(token);

                    return true;
                },
                cancellationToken);
        }

        public async Task<IReadOnlyDictionary<Guid, string>> GetNamesOfCallerAsync(
            Guid callerId,
            Role callerRole,
            CancellationToken cancellationToken = default)
        {
            var groups = callerRole switch
            {
                Role.Teacher => _dbContext.Groups.Where(group => group.TeacherId == callerId),
                Role.Student => _dbContext.Groups.Where(group => _dbContext.GroupMembers.Any(member =>
                    member.GroupId == group.Id && member.StudentId == callerId)),
                _ => null
            };

            return groups is null
                ? new Dictionary<Guid, string>()
                : await groups
                    .AsNoTracking()
                    .ToDictionaryAsync(group => group.Id, group => group.Name, cancellationToken);
        }

        public async Task<GroupCounts> CountGroupsAsync(CancellationToken cancellationToken = default)
        {
            var counts = await _dbContext.Groups
                .GroupBy(group => 1)
                .Select(groups => new GroupCounts(
                    groups.Count(group => group.ArchivedAt == null),
                    groups.Count(group => group.ArchivedAt != null)))
                .SingleOrDefaultAsync(cancellationToken);

            return counts ?? new GroupCounts(0, 0);
        }

        public async Task<IReadOnlyList<AdminGroup>> GetForAdminAsync(
            IReadOnlyCollection<Guid> groupIds,
            CancellationToken cancellationToken = default)
        {
            var ids = groupIds.ToArray();

            // A deleted teacher account must still name its groups, so the soft delete filter is switched off;
            // IgnoreQueryFilters applies to the whole query, so deleted groups and students are left out by hand.
            var rows = await (
                    from adminGroup in _dbContext.Groups
                    join teacher in _dbContext.Users on adminGroup.TeacherId equals teacher.Id
                    where ids.Contains(adminGroup.Id) && !adminGroup.IsDeleted
                    select new
                    {
                        Group = adminGroup,
                        teacher.FirstName,
                        teacher.LastName,
                        StudentCount = _dbContext.GroupMembers.Count(member =>
                            member.GroupId == adminGroup.Id &&
                            _dbContext.Users.Any(user => user.Id == member.StudentId && !user.IsDeleted))
                    })
                .IgnoreQueryFilters([QueryFilters.SoftDelete])
                .AsNoTracking()
                .ToListAsync(cancellationToken);

            return rows
                .Select(row => new AdminGroup(row.Group, $"{row.FirstName} {row.LastName}".Trim(), row.StudentCount))
                .ToList();
        }

        public async Task<IReadOnlyList<AccountGroup>> GetAccountGroupsAsync(
            Guid userId,
            CancellationToken cancellationToken = default)
        {
            // Groups keep the soft delete filter; the account itself may be deleted, so it is matched by id only.
            var led = await _dbContext.Groups
                .AsNoTracking()
                .Where(group => group.TeacherId == userId)
                .Select(group => new AccountGroup(group, true))
                .ToListAsync(cancellationToken);

            var attended = await (
                    from member in _dbContext.GroupMembers
                    join memberGroup in _dbContext.Groups on member.GroupId equals memberGroup.Id
                    where member.StudentId == userId
                    select new AccountGroup(memberGroup, false))
                .AsNoTracking()
                .ToListAsync(cancellationToken);

            return led
                .Concat(attended)
                .OrderBy(row => row.Group.ArchivedAt is not null)
                .ThenBy(row => row.Group.Name, Collations.PolishComparer)
                .ThenBy(row => row.Group.CreatedAt)
                .ToList();
        }

        public async Task<IReadOnlyList<StudentGroup>> GetByStudentAsync(
            Guid studentId,
            CancellationToken cancellationToken = default)
        {
            // Served by the index on group_members.student_id. A deleted teacher account must not hide an active group,
            // so the soft delete filter is switched off; IgnoreQueryFilters applies to the whole query, so deleted
            // groups are left out by hand.
            return await (
                    from member in _dbContext.GroupMembers
                    join memberGroup in _dbContext.Groups on member.GroupId equals memberGroup.Id
                    join teacher in _dbContext.Users on memberGroup.TeacherId equals teacher.Id
                    where member.StudentId == studentId && !memberGroup.IsDeleted
                    orderby EF.Functions.Collate(memberGroup.Name, Collations.Polish),
                        memberGroup.CreatedAt,
                        memberGroup.Id
                    select new StudentGroup(memberGroup, teacher, member.AddedAt))
                .IgnoreQueryFilters([QueryFilters.SoftDelete])
                .AsNoTracking()
                .ToListAsync(cancellationToken);
        }

        public Task<Group?> GetForMemberAsync(Guid groupId, Guid studentId, CancellationToken cancellationToken = default)
        {
            // Users has the soft delete filter: a deleted student account is no longer a member of anything.
            return _dbContext.Groups
                .AsNoTracking()
                .SingleOrDefaultAsync(
                    group => group.Id == groupId &&
                        _dbContext.GroupMembers.Any(member =>
                            member.GroupId == group.Id &&
                            member.StudentId == studentId &&
                            _dbContext.Users.Any(user => user.Id == member.StudentId)),
                    cancellationToken);
        }

        public async Task<IReadOnlyList<RosterEntry>> GetRosterAsync(
            Guid groupId,
            CancellationToken cancellationToken = default)
        {
            // Only id, nickname and avatar leave the database; names and logins are never read here.
            return await (
                    from member in _dbContext.GroupMembers
                    join user in _dbContext.Users on member.StudentId equals user.Id
                    where member.GroupId == groupId
                    orderby user.Nickname == null, EF.Functions.Collate(user.Nickname, Collations.Polish), user.Id
                    select new RosterEntry(user.Id, user.Nickname, user.Avatar))
                .ToListAsync(cancellationToken);
        }

        public async Task<IReadOnlyList<GroupStudent>> GetStudentsAsync(
            Guid groupId,
            CancellationToken cancellationToken = default)
        {
            return await (
                    from member in _dbContext.GroupMembers
                    join user in _dbContext.Users on member.StudentId equals user.Id
                    where member.GroupId == groupId
                    orderby EF.Functions.Collate(user.FirstName, Collations.Polish),
                        EF.Functions.Collate(user.LastName, Collations.Polish),
                        user.Login
                    select new GroupStudent(user, member.AddedAt))
                .AsNoTracking()
                .ToListAsync(cancellationToken);
        }

        public Task<GroupMember?> GetMemberAsync(Guid groupId, Guid studentId, CancellationToken cancellationToken = default)
        {
            return _dbContext.GroupMembers
                .AsNoTracking()
                .SingleOrDefaultAsync(
                    member => member.GroupId == groupId && member.StudentId == studentId,
                    cancellationToken);
        }

        public async Task<bool> TryAddMemberAsync(GroupMember member, CancellationToken cancellationToken = default)
        {
            _dbContext.GroupMembers.Add(member);

            try
            {
                await _dbContext.SaveChangesAsync(cancellationToken);
                return true;
            }
            catch (DbUpdateException exception)
                when (exception.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
            {
                // Two requests added the same student at once: the primary key let only one of them in.
                _dbContext.Entry(member).State = EntityState.Detached;
                return false;
            }
        }

        public Task RemoveMemberAsync(Guid groupId, Guid studentId, CancellationToken cancellationToken = default)
        {
            // GroupMember is not soft-deletable, so a bulk delete is fine here.
            return _dbContext.GroupMembers
                .Where(member => member.GroupId == groupId && member.StudentId == studentId)
                .ExecuteDeleteAsync(cancellationToken);
        }
    }
}
