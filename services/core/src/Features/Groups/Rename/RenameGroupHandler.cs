using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Groups.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Groups.Rename
{
    /// <summary>Renames one of the calling teacher's active groups (FR-06); an archived group keeps its name.</summary>
    public sealed class RenameGroupHandler
    {
        private readonly IGroupRepository _groupRepository;
        private readonly ILogger<RenameGroupHandler> _logger;

        public RenameGroupHandler(IGroupRepository groupRepository, ILogger<RenameGroupHandler> logger)
        {
            _groupRepository = groupRepository;
            _logger = logger;
        }

        public async Task<Result<GroupDetailResponse>> HandleAsync(
            Guid groupId,
            Guid teacherId,
            RenameGroupRequest request,
            CancellationToken cancellationToken = default)
        {
            var group = await _groupRepository.GetOwnedAsync(groupId, teacherId, cancellationToken);

            if (group is null)
            {
                return Result<GroupDetailResponse>.Failure(GroupErrors.NotFound());
            }

            if (group.ArchivedAt is not null)
            {
                return Result<GroupDetailResponse>.Failure(GroupErrors.Archived());
            }

            var name = request.Name.Trim();

            if (name != group.Name)
            {
                if (!await _groupRepository.TryRenameAsync(group.Id, name, cancellationToken))
                {
                    // Archived between the read above and the update.
                    return Result<GroupDetailResponse>.Failure(GroupErrors.Archived());
                }

                group.Name = name;

                _logger.LogInformation("Group renamed. GroupId: {GroupId}, TeacherId: {TeacherId}", group.Id, teacherId);
            }

            var students = await _groupRepository.GetStudentsAsync(group.Id, cancellationToken);

            return Result<GroupDetailResponse>.Success(group.ToGroupDetailResponse(students));
        }
    }
}
