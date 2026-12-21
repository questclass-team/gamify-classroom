using QuestClass.Core.Common.AuditLog;
using QuestClass.Core.Common.Persistence;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Groups.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Groups.Archive
{
    /// <summary>
    /// Archives one of the calling teacher's groups after the course ends (FR-06). The group leaves the list of active
    /// groups but stays readable for the teacher, its students and the game service; its name and students no longer
    /// change. Archiving an archived group again changes nothing and keeps the first archive time.
    /// </summary>
    public sealed class ArchiveGroupHandler
    {
        private readonly IGroupRepository _groupRepository;
        private readonly TimeProvider _timeProvider;
        private readonly ILogger<ArchiveGroupHandler> _logger;

        public ArchiveGroupHandler(
            IGroupRepository groupRepository,
            TimeProvider timeProvider,
            ILogger<ArchiveGroupHandler> logger)
        {
            _groupRepository = groupRepository;
            _timeProvider = timeProvider;
            _logger = logger;
        }

        public async Task<Result<GroupDetailResponse>> HandleAsync(
            Guid groupId,
            Guid teacherId,
            CancellationToken cancellationToken = default)
        {
            var group = await _groupRepository.GetOwnedAsync(groupId, teacherId, cancellationToken);

            if (group is null)
            {
                return Result<GroupDetailResponse>.Failure(GroupErrors.NotFound());
            }

            if (group.ArchivedAt is null)
            {
                // PostgreSQL keeps microseconds: the response shows exactly the time that later reads return.
                var archivedAt = _timeProvider.GetUtcNow().ToDatabasePrecision();
                var auditEvent = AuditEvents.GroupArchived(teacherId, group, archivedAt);

                if (await _groupRepository.ArchiveAsync(group.Id, archivedAt, auditEvent, cancellationToken))
                {
                    group.ArchivedAt = archivedAt;

                    _logger.LogInformation("Group archived. GroupId: {GroupId}, TeacherId: {TeacherId}", group.Id, teacherId);
                }
                else
                {
                    // A concurrent request archived it a moment earlier: show the time it kept.
                    group = await _groupRepository.GetOwnedAsync(groupId, teacherId, cancellationToken);

                    if (group is null)
                    {
                        return Result<GroupDetailResponse>.Failure(GroupErrors.NotFound());
                    }
                }
            }

            var students = await _groupRepository.GetStudentsAsync(group.Id, cancellationToken);

            return Result<GroupDetailResponse>.Success(group.ToGroupDetailResponse(students));
        }
    }
}
