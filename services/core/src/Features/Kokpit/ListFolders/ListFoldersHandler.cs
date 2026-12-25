using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Kokpit.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Kokpit.ListFolders
{
    /// <summary>The caller's own folders, in the order they were made.</summary>
    public sealed class ListFoldersHandler
    {
        private readonly IGroupFolderRepository _folderRepository;
        private readonly IGroupRepository _groupRepository;

        public ListFoldersHandler(
            IGroupFolderRepository folderRepository,
            IGroupRepository groupRepository)
        {
            _folderRepository = folderRepository;
            _groupRepository = groupRepository;
        }

        public async Task<Result<IReadOnlyList<FolderResponse>>> HandleAsync(
            KokpitCaller caller,
            CancellationToken cancellationToken = default)
        {
            var folders = await _folderRepository.GetAllAsync(caller.Id, cancellationToken);
            var groups = await _folderRepository.GetGroupsAsync(caller.Id, cancellationToken);
            var groupNames = await _groupRepository.GetNamesOfCallerAsync(caller.Id, caller.Role, cancellationToken);

            return Result<IReadOnlyList<FolderResponse>>.Success(
                folders.Select(folder => folder.ToResponse(groups, groupNames)).ToList());
        }
    }
}
