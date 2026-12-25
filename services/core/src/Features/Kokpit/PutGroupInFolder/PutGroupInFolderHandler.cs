using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Groups.Shared;
using QuestClass.Core.Features.Kokpit.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Kokpit.PutGroupInFolder
{
    /// <summary>The caller puts a group into a folder, taking it out of the one it was in.</summary>
    public sealed class PutGroupInFolderHandler
    {
        private readonly IGroupFolderRepository _folderRepository;
        private readonly IGroupRepository _groupRepository;

        public PutGroupInFolderHandler(
            IGroupFolderRepository folderRepository,
            IGroupRepository groupRepository)
        {
            _folderRepository = folderRepository;
            _groupRepository = groupRepository;
        }

        public async Task<Result> HandleAsync(
            KokpitCaller caller,
            Guid folderId,
            Guid groupId,
            CancellationToken cancellationToken = default)
        {
            var groupNames = await _groupRepository.GetNamesOfCallerAsync(caller.Id, caller.Role, cancellationToken);

            return await _folderRepository.ChangeAsync(
                caller.Id,
                async () =>
                {
                    var folders = await _folderRepository.GetAllAsync(caller.Id, cancellationToken);

                    if (folders.All(folder => folder.Id != folderId))
                    {
                        return Result.Failure(KokpitErrors.FolderNotFound());
                    }

                    if (!groupNames.ContainsKey(groupId))
                    {
                        return Result.Failure(GroupErrors.RosterNotFound());
                    }

                    var groups = await _folderRepository.GetGroupsAsync(caller.Id, cancellationToken);
                    var item = groups.SingleOrDefault(candidate => candidate.GroupId == groupId);
                    var position = FolderRules.NextPosition(folderId, groups);

                    if (item is null)
                    {
                        _folderRepository.AddGroup(new FolderGroup
                        {
                            OwnerId = caller.Id,
                            GroupId = groupId,
                            FolderId = folderId,
                            Position = position
                        });
                    }
                    else if (item.FolderId != folderId)
                    {
                        item.FolderId = folderId;
                        item.Position = position;
                    }

                    return Result.Success();
                },
                cancellationToken);
        }
    }
}
