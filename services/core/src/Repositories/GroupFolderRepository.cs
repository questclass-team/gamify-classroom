using Microsoft.EntityFrameworkCore;
using QuestClass.Core.Common.Persistence;
using QuestClass.Core.Entities;

namespace QuestClass.Core.Repositories
{
    public sealed class GroupFolderRepository : IGroupFolderRepository
    {
        private readonly CoreDbContext _dbContext;

        public GroupFolderRepository(CoreDbContext dbContext)
        {
            _dbContext = dbContext;
        }

        public Task<TResult> ChangeAsync<TResult>(
            Guid ownerId,
            Func<Task<TResult>> change,
            CancellationToken cancellationToken = default)
        {
            return _dbContext.InUserTransactionAsync(ownerId, change, cancellationToken);
        }

        public async Task<IReadOnlyList<GroupFolder>> GetAllAsync(
            Guid ownerId,
            CancellationToken cancellationToken = default)
        {
            return await _dbContext.GroupFolders
                .Where(folder => folder.OwnerId == ownerId)
                .OrderBy(folder => folder.CreatedAt)
                .ThenBy(folder => folder.Id)
                .ToListAsync(cancellationToken);
        }

        public async Task<IReadOnlyList<FolderGroup>> GetGroupsAsync(
            Guid ownerId,
            CancellationToken cancellationToken = default)
        {
            return await _dbContext.FolderGroups
                .Where(item => item.OwnerId == ownerId)
                .OrderBy(item => item.Position)
                .ToListAsync(cancellationToken);
        }

        public void Add(GroupFolder folder)
        {
            _dbContext.GroupFolders.Add(folder);
        }

        public void Remove(GroupFolder folder)
        {
            _dbContext.GroupFolders.Remove(folder);
        }

        public void AddGroup(FolderGroup item)
        {
            _dbContext.FolderGroups.Add(item);
        }

        public void RemoveGroup(FolderGroup item)
        {
            _dbContext.FolderGroups.Remove(item);
        }
    }
}
