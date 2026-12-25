using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Kokpit.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Kokpit.RemoveGroupFromFolder
{
    /// <summary>The caller takes a group out of a folder.</summary>
    public sealed class RemoveGroupFromFolderHandler
    {
        private readonly IGroupFolderRepository _folderRepository;

        public RemoveGroupFromFolderHandler(IGroupFolderRepository folderRepository)
        {
            _folderRepository = folderRepository;
        }

        public Task<Result> HandleAsync(
            KokpitCaller caller,
            Guid folderId,
            Guid groupId,
            CancellationToken cancellationToken = default)
        {
            return _folderRepository.ChangeAsync(
                caller.Id,
                async () =>
                {
                    var folders = await _folderRepository.GetAllAsync(caller.Id, cancellationToken);

                    if (folders.All(folder => folder.Id != folderId))
                    {
                        return Result.Failure(KokpitErrors.FolderNotFound());
                    }

                    var item = (await _folderRepository.GetGroupsAsync(caller.Id, cancellationToken))
                        .SingleOrDefault(candidate => candidate.GroupId == groupId && candidate.FolderId == folderId);

                    if (item is null)
                    {
                        return Result.Failure(KokpitErrors.GroupNotInFolder());
                    }

                    _folderRepository.RemoveGroup(item);

                    return Result.Success();
                },
                cancellationToken);
        }
    }
}
