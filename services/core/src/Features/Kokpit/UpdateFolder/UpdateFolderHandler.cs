using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Kokpit.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Kokpit.UpdateFolder
{
    /// <summary>The caller renames or recolors one of their folders.</summary>
    public sealed class UpdateFolderHandler
    {
        private readonly IGroupFolderRepository _folderRepository;
        private readonly IGroupRepository _groupRepository;

        public UpdateFolderHandler(
            IGroupFolderRepository folderRepository,
            IGroupRepository groupRepository)
        {
            _folderRepository = folderRepository;
            _groupRepository = groupRepository;
        }

        public async Task<Result<FolderResponse>> HandleAsync(
            KokpitCaller caller,
            Guid folderId,
            UpdateFolderRequest request,
            CancellationToken cancellationToken = default)
        {
            var groupNames = await _groupRepository.GetNamesOfCallerAsync(caller.Id, caller.Role, cancellationToken);

            return await _folderRepository.ChangeAsync(
                caller.Id,
                async () =>
                {
                    var folders = await _folderRepository.GetAllAsync(caller.Id, cancellationToken);
                    var folder = folders.SingleOrDefault(item => item.Id == folderId);

                    if (folder is null)
                    {
                        return Result<FolderResponse>.Failure(KokpitErrors.FolderNotFound());
                    }

                    var name = request.Name.IsSet ? request.Name.Value!.Trim() : folder.Name;

                    if (FolderRules.IsNameTaken(name, folders, exceptId: folder.Id))
                    {
                        return Result<FolderResponse>.Failure(KokpitErrors.FolderNameTaken());
                    }

                    folder.Name = name;
                    folder.Color = request.Color.IsSet ? request.Color.Value! : folder.Color;
                    var groups = await _folderRepository.GetGroupsAsync(caller.Id, cancellationToken);

                    return Result<FolderResponse>.Success(folder.ToResponse(groups, groupNames));
                },
                cancellationToken);
        }
    }
}
