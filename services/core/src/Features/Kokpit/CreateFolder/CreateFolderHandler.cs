using QuestClass.Core.Common.Persistence;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Groups.Shared;
using QuestClass.Core.Features.Kokpit.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Kokpit.CreateFolder
{
    /// <summary>The caller makes a folder, with some of their groups in it.</summary>
    public sealed class CreateFolderHandler
    {
        private readonly IGroupFolderRepository _folderRepository;
        private readonly IGroupRepository _groupRepository;
        private readonly TimeProvider _timeProvider;

        public CreateFolderHandler(
            IGroupFolderRepository folderRepository,
            IGroupRepository groupRepository,
            TimeProvider timeProvider)
        {
            _folderRepository = folderRepository;
            _groupRepository = groupRepository;
            _timeProvider = timeProvider;
        }

        public async Task<Result<FolderResponse>> HandleAsync(
            KokpitCaller caller,
            CreateFolderRequest request,
            CancellationToken cancellationToken = default)
        {
            var name = request.Name!.Trim();
            var groupIds = (request.GroupIds ?? []).Distinct().ToList();
            var groupNames = await _groupRepository.GetNamesOfCallerAsync(caller.Id, caller.Role, cancellationToken);

            return await _folderRepository.ChangeAsync(
                caller.Id,
                async () =>
                {
                    var folders = await _folderRepository.GetAllAsync(caller.Id, cancellationToken);

                    if (FolderRules.IsNameTaken(name, folders))
                    {
                        return Result<FolderResponse>.Failure(KokpitErrors.FolderNameTaken());
                    }

                    if (!groupIds.All(groupNames.ContainsKey))
                    {
                        return Result<FolderResponse>.Failure(GroupErrors.RosterNotFound());
                    }

                    if (folders.Count >= GroupFolder.MaxPerUser)
                    {
                        return Result<FolderResponse>.Failure(KokpitErrors.TooManyFolders());
                    }

                    var folder = new GroupFolder
                    {
                        OwnerId = caller.Id,
                        Name = name,
                        Color = request.Color!,
                        CreatedAt = _timeProvider.GetUtcNow().ToDatabasePrecision()
                    };
                    _folderRepository.Add(folder);

                    var placed = (await _folderRepository.GetGroupsAsync(caller.Id, cancellationToken))
                        .ToDictionary(item => item.GroupId);
                    var inside = new List<FolderGroup>();

                    foreach (var groupId in groupIds)
                    {
                        if (placed.TryGetValue(groupId, out var item))
                        {
                            item.FolderId = folder.Id;
                            item.Position = inside.Count;
                        }
                        else
                        {
                            item = new FolderGroup
                            {
                                OwnerId = caller.Id,
                                GroupId = groupId,
                                FolderId = folder.Id,
                                Position = inside.Count
                            };
                            _folderRepository.AddGroup(item);
                        }

                        inside.Add(item);
                    }

                    return Result<FolderResponse>.Success(folder.ToResponse(inside, groupNames));
                },
                cancellationToken);
        }
    }
}
