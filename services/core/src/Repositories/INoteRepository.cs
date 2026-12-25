using QuestClass.Core.Entities;

namespace QuestClass.Core.Repositories
{
    /// <summary>Personal notes. Every method is scoped to their owner, so nobody reaches someone else's note.</summary>
    public interface INoteRepository
    {
        /// <summary>
        /// Changes the owner's notes in one transaction that holds the owner's lock; what <paramref name="change"/>
        /// loads, adds or removes through this repository is saved once it returns. May run again after a lost
        /// connection.
        /// </summary>
        Task<TResult> ChangeAsync<TResult>(
            Guid ownerId,
            Func<Task<TResult>> change,
            CancellationToken cancellationToken = default);

        /// <summary>The owner's notes in the order they were made.</summary>
        Task<IReadOnlyList<Note>> GetAllAsync(Guid ownerId, CancellationToken cancellationToken = default);

        Task<int> CountAsync(Guid ownerId, CancellationToken cancellationToken = default);

        /// <summary>The note (tracked for changes), or null when it is not the owner's.</summary>
        Task<Note?> GetAsync(Guid ownerId, Guid noteId, CancellationToken cancellationToken = default);

        /// <summary>Adds the note (within <see cref="ChangeAsync"/>).</summary>
        void Add(Note note);

        /// <summary>Deletes the note (within <see cref="ChangeAsync"/>).</summary>
        void Remove(Note note);
    }
}
