using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Kokpit.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Kokpit.DeleteFolder
{
    /// <summary>The caller deletes a folder; its groups go back outside every folder.</summary>
    public sealed class DeleteFolderHandler
    {
        private readonly IGroupFolderRepository _folderRepository;

        public DeleteFolderHandler(IGroupFolderRepository folderRepository)
        {
            _folderRepository = folderRepository;
        }

        public Task<Result> HandleAsync(
            KokpitCaller caller,
            Guid folderId,
            CancellationToken cancellationToken = default)
        {
            return _folderRepository.ChangeAsync(
                caller.Id,
                async () =>
                {
                    var folders = await _folderRepository.GetAllAsync(caller.Id, cancellationToken);
                    var folder = folders.SingleOrDefault(item => item.Id == folderId);

                    if (folder is null)
                    {
                        return Result.Failure(KokpitErrors.FolderNotFound());
                    }

                    _folderRepository.Remove(folder);

                    return Result.Success();
                },
                cancellationToken);
        }
    }
}
