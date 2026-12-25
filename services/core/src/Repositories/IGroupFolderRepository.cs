using QuestClass.Core.Entities;

namespace QuestClass.Core.Repositories
{
    /// <summary>
    /// Personal folders of groups. Every method is scoped to their owner, so nobody reaches someone else's folder.
    /// </summary>
    public interface IGroupFolderRepository
    {
        /// <summary>
        /// Changes the owner's folders in one transaction that holds the owner's lock; what <paramref name="change"/>
        /// loads, adds or removes through this repository is saved once it returns. May run again after a lost
        /// connection.
        /// </summary>
        Task<TResult> ChangeAsync<TResult>(
            Guid ownerId,
            Func<Task<TResult>> change,
            CancellationToken cancellationToken = default);

        /// <summary>The owner's folders in the order they were made (tracked for changes).</summary>
        Task<IReadOnlyList<GroupFolder>> GetAllAsync(Guid ownerId, CancellationToken cancellationToken = default);

        /// <summary>Which groups are in the owner's folders, in the order they were put in (tracked for changes).</summary>
        Task<IReadOnlyList<FolderGroup>> GetGroupsAsync(Guid ownerId, CancellationToken cancellationToken = default);

        /// <summary>Adds the folder (within <see cref="ChangeAsync"/>).</summary>
        void Add(GroupFolder folder);

        /// <summary>Deletes the folder; the database takes its groups out (within <see cref="ChangeAsync"/>).</summary>
        void Remove(GroupFolder folder);

        /// <summary>Puts a group that is in no folder into one (within <see cref="ChangeAsync"/>).</summary>
        void AddGroup(FolderGroup item);

        /// <summary>Takes a group out of its folder (within <see cref="ChangeAsync"/>).</summary>
        void RemoveGroup(FolderGroup item);
    }
}
