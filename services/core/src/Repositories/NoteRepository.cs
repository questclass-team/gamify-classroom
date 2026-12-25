using Microsoft.EntityFrameworkCore;
using QuestClass.Core.Common.Persistence;
using QuestClass.Core.Entities;

namespace QuestClass.Core.Repositories
{
    public sealed class NoteRepository : INoteRepository
    {
        private readonly CoreDbContext _dbContext;

        public NoteRepository(CoreDbContext dbContext)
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

        public async Task<IReadOnlyList<Note>> GetAllAsync(Guid ownerId, CancellationToken cancellationToken = default)
        {
            return await _dbContext.Notes
                .AsNoTracking()
                .Where(note => note.OwnerId == ownerId)
                .OrderBy(note => note.CreatedAt)
                .ThenBy(note => note.Id)
                .ToListAsync(cancellationToken);
        }

        public Task<int> CountAsync(Guid ownerId, CancellationToken cancellationToken = default)
        {
            return _dbContext.Notes.CountAsync(note => note.OwnerId == ownerId, cancellationToken);
        }

        public Task<Note?> GetAsync(Guid ownerId, Guid noteId, CancellationToken cancellationToken = default)
        {
            return _dbContext.Notes
                .SingleOrDefaultAsync(note => note.Id == noteId && note.OwnerId == ownerId, cancellationToken);
        }

        public void Add(Note note)
        {
            _dbContext.Notes.Add(note);
        }

        public void Remove(Note note)
        {
            _dbContext.Notes.Remove(note);
        }
    }
}
